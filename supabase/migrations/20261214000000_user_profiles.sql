create table public.user_profiles (
  user_id text primary key,
  username text not null check (username ~ '^[A-Za-z0-9_]{3,20}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.user_profiles enable row level security;

create policy "Users can read their own profile"
  on public.user_profiles
  for select
  to authenticated
  using (user_id = coalesce(auth.jwt() ->> 'sub', ''));

create policy "Users can create their own profile"
  on public.user_profiles
  for insert
  to authenticated
  with check (user_id = coalesce(auth.jwt() ->> 'sub', ''));

create policy "Users can update their own profile"
  on public.user_profiles
  for update
  to authenticated
  using (user_id = coalesce(auth.jwt() ->> 'sub', ''))
  with check (user_id = coalesce(auth.jwt() ->> 'sub', ''));

grant select, insert, update on public.user_profiles to authenticated;
