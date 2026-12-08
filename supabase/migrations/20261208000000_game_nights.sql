create extension if not exists pgcrypto;

create table public.game_nights (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 80),
  join_code text not null unique check (join_code ~ '^[A-Z]{4}$'),
  host_user_id text not null,
  created_at timestamptz not null default now()
);

create table public.game_night_members (
  game_night_id uuid not null references public.game_nights(id) on delete cascade,
  user_id text not null,
  role text not null default 'player' check (role in ('host', 'player')),
  joined_at timestamptz not null default now(),
  primary key (game_night_id, user_id)
);

create table public.family_profiles (
  id uuid primary key default gen_random_uuid(),
  game_night_id uuid not null references public.game_nights(id) on delete cascade,
  display_name text not null check (char_length(trim(display_name)) between 1 and 32),
  is_active boolean not null default true,
  created_by text not null,
  created_at timestamptz not null default now()
);

create table public.game_night_games (
  game_night_id uuid not null references public.game_nights(id) on delete cascade,
  game_slug text not null,
  enabled_variations text[] not null default '{}',
  added_by text not null,
  added_at timestamptz not null default now(),
  primary key (game_night_id, game_slug)
);

create table public.house_rules (
  id uuid primary key default gen_random_uuid(),
  game_night_id uuid not null references public.game_nights(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 100),
  body text not null check (char_length(trim(body)) between 1 and 5000),
  game_slug text,
  created_by text not null,
  created_at timestamptz not null default now()
);

create table public.custom_games (
  id uuid primary key default gen_random_uuid(),
  game_night_id uuid not null references public.game_nights(id) on delete cascade,
  slug text not null,
  game_data jsonb not null check (jsonb_typeof(game_data) = 'object'),
  created_by text not null,
  created_at timestamptz not null default now(),
  unique (game_night_id, slug)
);

create table public.game_night_inventory (
  id uuid primary key default gen_random_uuid(),
  game_night_id uuid not null references public.game_nights(id) on delete cascade,
  game_slug text not null,
  name text not null check (char_length(trim(name)) between 1 and 120),
  description text not null default '',
  image_url text,
  created_by text not null,
  created_at timestamptz not null default now()
);

create table public.match_logs (
  id uuid primary key default gen_random_uuid(),
  game_night_id uuid not null references public.game_nights(id) on delete cascade,
  game_slug text not null,
  game_title text not null,
  mode_id text not null,
  mode_name text not null,
  strategy text not null check (strategy in ('points', 'winner')),
  score_direction text check (score_direction in ('highest', 'lowest')),
  variation text,
  note text,
  source text not null check (source in ('live', 'offline')),
  origin_session_id text,
  recorded_by text not null,
  played_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.match_players (
  id uuid primary key default gen_random_uuid(),
  match_log_id uuid not null references public.match_logs(id) on delete cascade,
  family_profile_id uuid references public.family_profiles(id) on delete set null,
  player_name text not null check (char_length(trim(player_name)) between 1 and 32),
  score integer,
  is_winner boolean not null default false,
  is_account_holder boolean not null default false,
  ordinal smallint not null check (ordinal between 1 and 8),
  created_by text not null,
  created_at timestamptz not null default now(),
  unique (match_log_id, ordinal)
);

create table public.catalog_state (
  id text primary key check (id = 'global'),
  catalog jsonb not null check (jsonb_typeof(catalog) = 'object'),
  updated_by text not null,
  updated_at timestamptz not null default now()
);

create index game_night_members_user_id_idx on public.game_night_members(user_id);
create index family_profiles_game_night_idx on public.family_profiles(game_night_id);
create index match_logs_game_night_played_at_idx on public.match_logs(game_night_id, played_at desc);
create index match_logs_leaderboard_idx on public.match_logs(game_slug, mode_id);
create unique index match_logs_origin_session_unique_idx
  on public.match_logs(game_night_id, origin_session_id)
  where origin_session_id is not null;
create index match_players_profile_idx on public.match_players(family_profile_id);

create or replace function public.current_game_night_user_id()
returns text
language sql
stable
as $$
  select coalesce(auth.jwt() ->> 'sub', '');
$$;

create or replace function public.is_game_night_member(target_game_night_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.game_night_members m
    where m.game_night_id = target_game_night_id
      and m.user_id = public.current_game_night_user_id()
  );
$$;

create or replace function public.is_game_night_host(target_game_night_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.game_night_members m
    where m.game_night_id = target_game_night_id
      and m.user_id = public.current_game_night_user_id()
      and m.role = 'host'
  );
$$;

create or replace function public.create_game_night(p_name text)
returns public.game_nights
language plpgsql
security definer
set search_path = public
as $$
declare
  created public.game_nights;
  candidate_code text;
  attempt integer;
begin
  if public.current_game_night_user_id() = '' then
    raise exception 'Sign in is required to create a Game Night';
  end if;
  if p_name is null or char_length(trim(p_name)) not between 1 and 80 then
    raise exception 'Game Night name must be between 1 and 80 characters';
  end if;

  for attempt in 1..20 loop
    select string_agg(substr('ABCDEFGHIJKLMNOPQRSTUVWXYZ', (floor(random() * 26)::integer + 1), 1), '')
      into candidate_code
      from generate_series(1, 4);
    begin
      insert into public.game_nights (name, join_code, host_user_id)
      values (trim(p_name), candidate_code, public.current_game_night_user_id())
      returning * into created;
      exit;
    exception when unique_violation then
      if attempt = 20 then
        raise exception 'Could not allocate a unique join code. Please retry.';
      end if;
    end;
  end loop;

  insert into public.game_night_members (game_night_id, user_id, role)
  values (created.id, public.current_game_night_user_id(), 'host');
  return created;
end;
$$;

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
  on conflict (game_night_id, user_id) do nothing;
  return joined;
end;
$$;

create or replace function public.global_game_leaderboard(
  p_game_slug text,
  p_mode_id text,
  p_limit integer default 25
)
returns table (
  family_profile_id uuid,
  profile_name text,
  game_night_name text,
  games_played bigint,
  wins bigint,
  score integer
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if public.current_game_night_user_id() = '' then
    raise exception 'Sign in is required to view leaderboards';
  end if;

  return query
  select
    fp.id,
    fp.display_name,
    gn.name,
    count(distinct ml.id),
    count(*) filter (where mp.is_winner),
    case
      when bool_or(ml.score_direction = 'lowest') then min(mp.score)
      else max(mp.score)
    end
  from public.match_players mp
  join public.match_logs ml on ml.id = mp.match_log_id
  join public.family_profiles fp on fp.id = mp.family_profile_id
  join public.game_nights gn on gn.id = ml.game_night_id
  where ml.game_slug = p_game_slug
    and ml.mode_id = p_mode_id
  group by fp.id, fp.display_name, gn.name
  order by count(*) filter (where mp.is_winner) desc,
    case when bool_or(ml.score_direction = 'lowest') then min(mp.score) end asc nulls last,
    case when not bool_or(ml.score_direction = 'lowest') then max(mp.score) end desc nulls last
  limit greatest(1, least(coalesce(p_limit, 25), 100));
end;
$$;

alter table public.game_nights enable row level security;
alter table public.game_night_members enable row level security;
alter table public.family_profiles enable row level security;
alter table public.game_night_games enable row level security;
alter table public.house_rules enable row level security;
alter table public.custom_games enable row level security;
alter table public.game_night_inventory enable row level security;
alter table public.match_logs enable row level security;
alter table public.match_players enable row level security;
alter table public.catalog_state enable row level security;

create policy "anyone can read global catalog" on public.catalog_state
  for select using (true);
create policy "catalog admins can write global catalog" on public.catalog_state
  for all using ((auth.jwt() -> 'app_metadata' ->> 'catalog_admin') = 'true')
  with check (
    (auth.jwt() -> 'app_metadata' ->> 'catalog_admin') = 'true'
    and updated_by = public.current_game_night_user_id()
  );

create policy "members read their game nights" on public.game_nights
  for select using (public.is_game_night_member(id));
create policy "hosts update their game nights" on public.game_nights
  for update using (public.is_game_night_host(id))
  with check (public.is_game_night_host(id));

create policy "members read membership" on public.game_night_members
  for select using (public.is_game_night_member(game_night_id));

create policy "members read family profiles" on public.family_profiles
  for select using (public.is_game_night_member(game_night_id));
create policy "hosts manage family profiles" on public.family_profiles
  for all using (public.is_game_night_host(game_night_id))
  with check (public.is_game_night_host(game_night_id) and created_by = public.current_game_night_user_id());

create policy "members read enabled games" on public.game_night_games
  for select using (public.is_game_night_member(game_night_id));
create policy "hosts manage enabled games" on public.game_night_games
  for all using (public.is_game_night_host(game_night_id))
  with check (public.is_game_night_host(game_night_id) and added_by = public.current_game_night_user_id());

create policy "members read house rules" on public.house_rules
  for select using (public.is_game_night_member(game_night_id));
create policy "hosts manage house rules" on public.house_rules
  for all using (public.is_game_night_host(game_night_id))
  with check (public.is_game_night_host(game_night_id) and created_by = public.current_game_night_user_id());

create policy "members read local games" on public.custom_games
  for select using (public.is_game_night_member(game_night_id));
create policy "hosts manage local games" on public.custom_games
  for all using (public.is_game_night_host(game_night_id))
  with check (public.is_game_night_host(game_night_id) and created_by = public.current_game_night_user_id());

create policy "members read inventory" on public.game_night_inventory
  for select using (public.is_game_night_member(game_night_id));
create policy "hosts manage inventory" on public.game_night_inventory
  for all using (public.is_game_night_host(game_night_id))
  with check (public.is_game_night_host(game_night_id) and created_by = public.current_game_night_user_id());

create policy "members read match logs" on public.match_logs
  for select using (public.is_game_night_member(game_night_id));
create policy "members add their match logs" on public.match_logs
  for insert with check (
    public.is_game_night_member(game_night_id)
    and recorded_by = public.current_game_night_user_id()
  );
create policy "authors or hosts update match logs" on public.match_logs
  for update using (recorded_by = public.current_game_night_user_id() or public.is_game_night_host(game_night_id))
  with check (recorded_by = public.current_game_night_user_id() or public.is_game_night_host(game_night_id));
create policy "authors or hosts delete match logs" on public.match_logs
  for delete using (recorded_by = public.current_game_night_user_id() or public.is_game_night_host(game_night_id));

create policy "members read match players" on public.match_players
  for select using (
    exists (
      select 1 from public.match_logs ml
      where ml.id = match_log_id
        and public.is_game_night_member(ml.game_night_id)
    )
  );
create policy "members add match players" on public.match_players
  for insert with check (
    created_by = public.current_game_night_user_id()
    and exists (
      select 1 from public.match_logs ml
      where ml.id = match_log_id
        and ml.recorded_by = public.current_game_night_user_id()
        and public.is_game_night_member(ml.game_night_id)
    )
    and (
      match_players.family_profile_id is null
      or exists (
        select 1
        from public.family_profiles fp
        join public.match_logs ml on ml.game_night_id = fp.game_night_id
        where fp.id = match_players.family_profile_id
          and ml.id = match_players.match_log_id
      )
    )
  );
create policy "authors or hosts update match players" on public.match_players
  for update using (
    created_by = public.current_game_night_user_id()
    or exists (
      select 1 from public.match_logs ml
      where ml.id = match_log_id
        and public.is_game_night_host(ml.game_night_id)
    )
  )
  with check (
    (
      created_by = public.current_game_night_user_id()
      or exists (
        select 1 from public.match_logs ml
        where ml.id = match_log_id
          and public.is_game_night_host(ml.game_night_id)
      )
    )
    and (
      match_players.family_profile_id is null
      or exists (
        select 1
        from public.family_profiles fp
        join public.match_logs ml on ml.game_night_id = fp.game_night_id
        where fp.id = match_players.family_profile_id
          and ml.id = match_players.match_log_id
      )
    )
  );
create policy "authors or hosts delete match players" on public.match_players
  for delete using (
    created_by = public.current_game_night_user_id()
    or exists (
      select 1 from public.match_logs ml
      where ml.id = match_log_id
        and public.is_game_night_host(ml.game_night_id)
    )
  );

grant execute on function public.create_game_night(text) to authenticated;
grant execute on function public.join_game_night(text) to authenticated;
grant execute on function public.global_game_leaderboard(text, text, integer) to authenticated;
revoke all on function public.create_game_night(text) from public;
revoke all on function public.join_game_night(text) from public;
revoke all on function public.global_game_leaderboard(text, text, integer) from public;
grant select on public.catalog_state to anon, authenticated;
grant insert, update on public.catalog_state to authenticated;

insert into storage.buckets (id, name, public)
values ('game-night-assets', 'game-night-assets', true)
on conflict (id) do nothing;

create policy "public reads game night images" on storage.objects
  for select using (bucket_id = 'game-night-assets');
create policy "hosts upload game night images" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'game-night-assets'
    and (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    and public.is_game_night_host(((storage.foldername(name))[1])::uuid)
  );
create policy "hosts update game night images" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'game-night-assets'
    and (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    and public.is_game_night_host(((storage.foldername(name))[1])::uuid)
  )
  with check (
    bucket_id = 'game-night-assets'
    and (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    and public.is_game_night_host(((storage.foldername(name))[1])::uuid)
  );
create policy "hosts delete game night images" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'game-night-assets'
    and (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    and public.is_game_night_host(((storage.foldername(name))[1])::uuid)
  );
