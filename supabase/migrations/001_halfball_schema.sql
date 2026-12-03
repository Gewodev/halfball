-- =============================================================================
-- HalfBall v2.2 - Full PostgreSQL + Auth + RLS + Realtime Schema for Supabase
-- Compatible with organization: aqufzeugcaxjsqvdbfpw / Project: fceuhmmcbuityzxuwipr
-- =============================================================================

create extension if not exists pgcrypto;

-- 1. PLAYER PROFILES (Cuentas, monedas, XP, vestimenta, zapatos y poderes)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  email text,
  google_linked boolean not null default false,
  coins integer not null default 200 check (coins >= 0),
  xp integer not null default 0 check (xp >= 0),
  level integer not null default 1 check (level >= 1),
  wins integer not null default 0 check (wins >= 0),
  goals_scored integer not null default 0 check (goals_scored >= 0),
  outfit jsonb not null default '{"jerseyId":"royal_classic","shortsColor":"#1e293b","bootsId":"street_black","skinId":"warm","hairStyle":"classic","hairColor":"#1c1926"}'::jsonb,
  unlocked_jerseys text[] not null default array['royal_classic','crimson_pro','emerald_barrio']::text[],
  unlocked_boots text[] not null default array['street_black','classic_white']::text[],
  unlocked_powers text[] not null default array['lightning_dash']::text[],
  equipped_power_id text not null default 'lightning_dash',
  story_highest_unlocked integer not null default 1 check (story_highest_unlocked between 1 and 6),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. STORY MODE PHASE PROGRESS (6 Fases por cuenta)
create table if not exists public.story_progress (
  user_id uuid not null references public.profiles(id) on delete cascade,
  phase_id integer not null check (phase_id between 1 and 6),
  stars integer not null default 1 check (stars between 1 and 3),
  best_goal_diff integer not null default 0,
  completed_at timestamptz not null default now(),
  primary key (user_id, phase_id)
);

-- 3. REDEEMED PROMO CODES
create table if not exists public.redeemed_codes (
  user_id uuid not null references public.profiles(id) on delete cascade,
  code text not null,
  redeemed_at timestamptz not null default now(),
  primary key (user_id, code)
);

-- 4. MATCH HISTORY (Local, Historia y Multijugador hasta 10v10)
create table if not exists public.match_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  mode text not null,
  left_score integer not null default 0,
  right_score integer not null default 0,
  pitch_size text not null default 'NORMAL',
  players_count integer not null default 2,
  won boolean not null default false,
  created_at timestamptz not null default now()
);

-- 5. ACTIVE MULTIPLAYER SERVERS (Para listar salas Colyseus o Supabase Realtime)
create table if not exists public.active_servers (
  code text primary key check (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  host_id uuid not null references public.profiles(id) on delete cascade,
  host_name text not null,
  name text not null,
  transport text not null default 'colyseus' check (transport in ('colyseus', 'supabase')),
  ws_url text,
  status text not null default 'lobby' check (status in ('lobby', 'playing', 'finished')),
  player_count integer not null default 1 check (player_count between 1 and 20),
  max_players integer not null default 20 check (max_players between 2 and 20),
  mode_label text not null default 'CLÁSICO · GK ON',
  room_config jsonb not null default '{}'::jsonb,
  is_public boolean not null default true,
  updated_at timestamptz not null default now()
);

-- INDEXES
create index if not exists idx_profiles_ranking on public.profiles (wins desc, goals_scored desc, xp desc);
create index if not exists idx_active_servers_live on public.active_servers (is_public, status, updated_at desc);
create index if not exists idx_match_history_user on public.match_history (user_id, created_at desc);

-- AUTO-CREATE PROFILE ON AUTH SIGNUP (EMAIL OR GOOGLE OAUTH)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  base_name text;
  final_name text;
begin
  base_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'username'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'JUGADOR'
  );
  final_name := upper(left(regexp_replace(base_name, '[^a-zA-Z0-9_ ]', '', 'g'), 12));
  if length(final_name) < 2 then
    final_name := 'JUG' || substr(replace(new.id::text, '-', ''), 1, 5);
  end if;

  insert into public.profiles (id, username, email, google_linked)
  values (
    new.id,
    final_name || '_' || substr(replace(new.id::text, '-', ''), 1, 3),
    lower(new.email),
    coalesce((new.raw_app_meta_data ->> 'provider') = 'google', false)
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ROW LEVEL SECURITY (RLS)
alter table public.profiles enable row level security;
alter table public.story_progress enable row level security;
alter table public.redeemed_codes enable row level security;
alter table public.match_history enable row level security;
alter table public.active_servers enable row level security;

-- Profiles: public read for leaderboard, owner write
drop policy if exists "Profiles readable by all" on public.profiles;
create policy "Profiles readable by all" on public.profiles
  for select using (true);

drop policy if exists "Users insert own profile" on public.profiles;
create policy "Users insert own profile" on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- Story progress: owner read/write
drop policy if exists "Owner manages story progress" on public.story_progress;
create policy "Owner manages story progress" on public.story_progress
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Redeemed codes: owner read/write
drop policy if exists "Owner manages redeemed codes" on public.redeemed_codes;
create policy "Owner manages redeemed codes" on public.redeemed_codes
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Match history: owner read/insert
drop policy if exists "Users read own matches" on public.match_history;
create policy "Users read own matches" on public.match_history
  for select using (auth.uid() = user_id);

drop policy if exists "Users insert own matches" on public.match_history;
create policy "Users insert own matches" on public.match_history
  for insert with check (auth.uid() = user_id);

-- Active servers: anyone can read public/lobby servers; authenticated host writes/deletes own room
drop policy if exists "Public servers visible" on public.active_servers;
create policy "Public servers visible" on public.active_servers
  for select using (is_public = true or auth.uid() = host_id);

drop policy if exists "Host manages active server" on public.active_servers;
create policy "Host manages active server" on public.active_servers
  for all using (auth.uid() = host_id) with check (auth.uid() = host_id);
