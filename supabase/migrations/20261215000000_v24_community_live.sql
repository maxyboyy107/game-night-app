alter table public.game_night_members
  add column if not exists hidden_at timestamptz;

create or replace function public.join_game_night(p_join_code text)
returns public.game_nights
language plpgsql
security definer
set search_path = public
as $$
declare
  joined public.game_nights;
  normalized_code text := upper(trim(coalesce(p_join_code, '')));
begin
  if public.current_game_night_user_id() = '' then
    raise exception 'Sign in is required to join a Game Night';
  end if;
  if normalized_code !~ '^[A-Z]{4}$' then
    raise exception 'Join code must be four letters';
  end if;

  select * into joined
  from public.game_nights
  where join_code = normalized_code;
  if not found then
    raise exception 'No Game Night matches that code';
  end if;

  insert into public.game_night_members (game_night_id, user_id, role)
  values (joined.id, public.current_game_night_user_id(), 'player')
  on conflict (game_night_id, user_id)
  do update set hidden_at = null;
  return joined;
end;
$$;

create or replace function public.hide_game_night(p_game_night_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.game_night_members
  set hidden_at = now()
  where game_night_id = p_game_night_id
    and user_id = public.current_game_night_user_id()
    and role = 'player';
  if not found then
    raise exception 'Only a member can hide this Game Night';
  end if;
end;
$$;

create or replace function public.leave_game_night(p_game_night_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.game_night_members
  where game_night_id = p_game_night_id
    and user_id = public.current_game_night_user_id()
    and role = 'player';
  if not found then
    raise exception 'Only a member can leave this Game Night';
  end if;
end;
$$;

create or replace function public.delete_game_night(p_game_night_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.game_nights
  where id = p_game_night_id
    and host_user_id = public.current_game_night_user_id()
    and public.is_game_night_host(id);
  if not found then
    raise exception 'Only the host can delete this Game Night';
  end if;
end;
$$;

revoke all on function public.hide_game_night(uuid) from public;
revoke all on function public.leave_game_night(uuid) from public;
revoke all on function public.delete_game_night(uuid) from public;
grant execute on function public.hide_game_night(uuid) to authenticated;
grant execute on function public.leave_game_night(uuid) to authenticated;
grant execute on function public.delete_game_night(uuid) to authenticated;
grant execute on function public.join_game_night(text) to authenticated;

create table public.live_game_sessions (
  id text primary key check (char_length(id) between 1 and 100),
  game_night_id uuid not null references public.game_nights(id) on delete cascade,
  host_user_id text not null,
  game_slug text not null,
  game_title text not null,
  mode_name text not null,
  score_direction text check (score_direction in ('highest', 'lowest')),
  players jsonb not null check (jsonb_typeof(players) = 'array'),
  started_at timestamptz not null,
  updated_at timestamptz not null default now(),
  is_live boolean not null default true
);

create index live_game_sessions_night_updated_idx
  on public.live_game_sessions(game_night_id, updated_at desc);

alter table public.live_game_sessions enable row level security;

create policy "members can view Game Night live sessions"
  on public.live_game_sessions
  for select
  to authenticated
  using (public.is_game_night_member(game_night_id));

create policy "members can publish their live sessions"
  on public.live_game_sessions
  for insert
  to authenticated
  with check (
    host_user_id = public.current_game_night_user_id()
    and public.is_game_night_member(game_night_id)
  );

create policy "session owners can update live sessions"
  on public.live_game_sessions
  for update
  to authenticated
  using (
    host_user_id = public.current_game_night_user_id()
    and public.is_game_night_member(game_night_id)
  )
  with check (
    host_user_id = public.current_game_night_user_id()
    and public.is_game_night_member(game_night_id)
  );

grant select, insert, update on public.live_game_sessions to authenticated;

create or replace function public.is_catalog_admin()
returns boolean
language sql
stable
as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'catalog_admin', 'false') = 'true';
$$;

grant execute on function public.is_catalog_admin() to authenticated;

create table public.feedback_posts (
  id uuid primary key default gen_random_uuid(),
  post_type text not null check (post_type in ('feedback', 'edit_suggestion')),
  title text not null check (char_length(trim(title)) between 1 and 160),
  body text not null check (char_length(trim(body)) between 1 and 8000),
  game_slug text,
  section_title text,
  author_user_id text not null,
  author_name text not null,
  created_at timestamptz not null default now(),
  check (post_type <> 'edit_suggestion' or game_slug is not null)
);

create index feedback_posts_created_idx on public.feedback_posts(created_at desc);
create index feedback_posts_game_slug_idx on public.feedback_posts(game_slug);

create table public.feedback_replies (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.feedback_posts(id) on delete cascade,
  author_user_id text not null,
  author_name text not null,
  body text not null check (char_length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);

create index feedback_replies_post_created_idx
  on public.feedback_replies(post_id, created_at);

create table public.app_notifications (
  id uuid primary key default gen_random_uuid(),
  audience text not null check (audience in ('admin', 'user')),
  recipient_user_id text,
  post_id uuid references public.feedback_posts(id) on delete cascade,
  message text not null,
  href text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  check (
    (audience = 'admin' and recipient_user_id is null)
    or (audience = 'user' and recipient_user_id is not null)
  )
);

create index app_notifications_admin_unread_idx
  on public.app_notifications(created_at desc)
  where audience = 'admin' and read_at is null;
create index app_notifications_user_unread_idx
  on public.app_notifications(recipient_user_id, created_at desc)
  where audience = 'user' and read_at is null;

create or replace function public.set_feedback_author()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.author_user_id := public.current_game_night_user_id();
  select username into new.author_name
  from public.user_profiles
  where user_id = new.author_user_id;
  new.author_name := coalesce(
    new.author_name,
    auth.jwt() -> 'user_metadata' ->> 'username',
    'Player'
  );
  return new;
end;
$$;

create trigger set_feedback_post_author
  before insert on public.feedback_posts
  for each row execute function public.set_feedback_author();

create trigger set_feedback_reply_author
  before insert on public.feedback_replies
  for each row execute function public.set_feedback_author();

create or replace function public.notify_feedback_post()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.app_notifications (audience, post_id, message, href)
  values (
    'admin',
    new.id,
    case
      when new.post_type = 'edit_suggestion' then 'New suggested edit: ' || new.title
      else 'New feedback post: ' || new.title
    end,
    '/feedback?post=' || new.id::text
  );
  return new;
end;
$$;

create trigger notify_feedback_post_insert
  after insert on public.feedback_posts
  for each row execute function public.notify_feedback_post();

create or replace function public.notify_feedback_reply()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  post_author text;
  post_title text;
begin
  select author_user_id, title into post_author, post_title
  from public.feedback_posts
  where id = new.post_id;

  if post_author is not null and post_author <> new.author_user_id then
    insert into public.app_notifications (
      audience,
      recipient_user_id,
      post_id,
      message,
      href
    )
    values (
      'user',
      post_author,
      new.post_id,
      'An admin replied to your post: ' || post_title,
      '/feedback?post=' || new.post_id::text
    );
  end if;
  return new;
end;
$$;

create trigger notify_feedback_reply_insert
  after insert on public.feedback_replies
  for each row execute function public.notify_feedback_reply();

alter table public.feedback_posts enable row level security;
alter table public.feedback_replies enable row level security;
alter table public.app_notifications enable row level security;

create policy "signed-in users can read feedback posts"
  on public.feedback_posts
  for select
  to authenticated
  using (true);

create policy "users can create feedback posts"
  on public.feedback_posts
  for insert
  to authenticated
  with check (
    author_user_id = public.current_game_night_user_id()
    and char_length(trim(title)) between 1 and 160
    and char_length(trim(body)) between 1 and 8000
  );

create policy "signed-in users can read feedback replies"
  on public.feedback_replies
  for select
  to authenticated
  using (true);

create policy "catalog admins can reply to feedback"
  on public.feedback_replies
  for insert
  to authenticated
  with check (
    public.is_catalog_admin()
    and author_user_id = public.current_game_night_user_id()
    and char_length(trim(body)) between 1 and 4000
  );

create policy "users and admins can read their notifications"
  on public.app_notifications
  for select
  to authenticated
  using (
    (audience = 'admin' and public.is_catalog_admin())
    or (
      audience = 'user'
      and recipient_user_id = public.current_game_night_user_id()
    )
  );

create policy "users and admins can mark their notifications read"
  on public.app_notifications
  for update
  to authenticated
  using (
    (audience = 'admin' and public.is_catalog_admin())
    or (
      audience = 'user'
      and recipient_user_id = public.current_game_night_user_id()
    )
  )
  with check (
    (audience = 'admin' and public.is_catalog_admin())
    or (
      audience = 'user'
      and recipient_user_id = public.current_game_night_user_id()
    )
  );

grant select, insert on public.feedback_posts to authenticated;
grant select, insert on public.feedback_replies to authenticated;
grant select on public.app_notifications to authenticated;
grant update (read_at) on public.app_notifications to authenticated;
