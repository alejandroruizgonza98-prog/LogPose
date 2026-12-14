-- Log Pose · esquema de Supabase
-- Pégalo entero en Supabase → SQL Editor → Run.
-- Cada tripulación se identifica por su CÓDIGO secreto. La app envía el código en la cabecera
-- "x-crew"; la base de datos guarda solo su hash SHA-256 y las reglas (RLS) dejan leer y escribir
-- únicamente las filas cuyo hash coincide. Sin el código no se ve nada.

create extension if not exists pgcrypto with schema extensions;

create or replace function public.crew_hash() returns text
language sql stable as $$
  select encode(extensions.digest(coalesce(current_setting('request.headers', true)::json->>'x-crew', ''), 'sha256'), 'hex')
$$;

create table if not exists public.players (
  id text primary key,
  crew text not null,
  name text not null check (char_length(name) between 1 and 30),
  emoji text not null default '🏴‍☠️',
  color text not null default '#c0392b',
  leader_code text not null default '',
  leader_name text not null default '',
  leader_colors text[] not null default '{}',
  deck text not null default '',
  photo text not null default '' check (char_length(photo) <= 60000),
  updated_at timestamptz not null default now()
);

create table if not exists public.events (
  id text primary key,
  crew text not null,
  name text not null check (char_length(name) between 1 and 60),
  date date not null,
  city text not null default '',
  rounds int not null default 0 check (rounds between 0 and 20),
  mins int not null default 35 check (mins between 5 and 120),
  updated_at timestamptz not null default now()
);

create table if not exists public.matches (
  id text primary key,
  crew text not null,
  event_id text not null references public.events(id) on delete cascade,
  player_id text not null references public.players(id) on delete cascade,
  round int not null default 0 check (round between 0 and 20),
  stage text not null default '',
  result text not null check (result in ('W','L','D')),
  went_first boolean,
  my_leader_code text not null default '',
  my_leader_name text not null default '',
  my_colors text[] not null default '{}',
  opp_leader_code text not null default '',
  opp_leader_name text not null default '',
  opp_colors text[] not null default '{}',
  opp_name text not null default '',
  notes text not null default '' check (char_length(notes) <= 400),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.misplays (
  id text primary key,
  crew text not null,
  player_id text not null references public.players(id) on delete cascade,
  event_id text references public.events(id) on delete set null,
  round int not null default 0,
  text text not null check (char_length(text) between 1 and 400),
  reported_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.misplay_votes (
  id text primary key,            -- "<misplay_id>:<voter_id>", un voto por persona
  crew text not null,
  misplay_id text not null references public.misplays(id) on delete cascade,
  voter_id text not null references public.players(id) on delete cascade,
  score int not null check (score between 1 and 5),
  updated_at timestamptz not null default now()
);

create index if not exists players_crew on public.players(crew);
create index if not exists events_crew on public.events(crew);
create index if not exists matches_crew on public.matches(crew);
create index if not exists misplays_crew on public.misplays(crew);
create index if not exists votes_crew on public.misplay_votes(crew);

do $$
declare t text;
begin
  foreach t in array array['players','events','matches','misplays','misplay_votes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists crew_rw on public.%I', t);
    execute format('create policy crew_rw on public.%I for all to anon, authenticated using (crew = public.crew_hash()) with check (crew = public.crew_hash())', t);
  end loop;
end $$;

-- v2: foto de cada pirata (para proyectos creados con la versión anterior)
alter table public.players add column if not exists photo text not null default '' check (char_length(photo) <= 60000);

-- v3: rival registrado, partidas emparejadas e hitos (top / campeón)
alter table public.matches add column if not exists opp_player_id text references public.players(id) on delete set null;
alter table public.matches add column if not exists pair_id text not null default '';
create table if not exists public.awards (
  id text primary key, crew text not null,
  player_id text not null references public.players(id) on delete cascade,
  event_id text references public.events(id) on delete cascade,
  kind text not null default 'top' check (kind in ('top','win','custom')),
  text text not null default '' check (char_length(text) <= 80),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.awards enable row level security;
drop policy if exists crew_rw on public.awards;
create policy crew_rw on public.awards for all to anon, authenticated using (crew = (select public.crew_hash())) with check (crew = (select public.crew_hash()));

-- v4: reacciones a los comentarios de las rondas
create table if not exists public.note_votes (
  id text primary key, crew text not null,
  match_id text not null references public.matches(id) on delete cascade,
  voter_id text not null references public.players(id) on delete cascade,
  emoji text not null check (emoji in ('👍','😂','🔥','🤡','💀')),
  updated_at timestamptz not null default now()
);
alter table public.note_votes enable row level security;
drop policy if exists crew_rw on public.note_votes;
create policy crew_rw on public.note_votes for all to anon, authenticated using (crew = (select public.crew_hash())) with check (crew = (select public.crew_hash()));

-- v5: dado ganado/perdido en cada ronda
alter table public.matches add column if not exists won_die boolean;

-- v6: administradores (PIN) e imágenes de insignias. El PIN se guarda como hash:
--   insert into public.crew_admins (crew, pin_hash) values (encode(extensions.digest('<código>','sha256'),'hex'), encode(extensions.digest('<PIN>','sha256'),'hex'));
create table if not exists public.crew_admins (crew text primary key, pin_hash text not null);
alter table public.crew_admins enable row level security;
revoke all on public.crew_admins from anon, authenticated;
create or replace function public.is_crew_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.crew_admins a where a.crew = public.crew_hash()
    and a.pin_hash = encode(extensions.digest(coalesce(current_setting('request.headers', true)::json->>'x-admin', ''), 'sha256'), 'hex'))
$$;
create table if not exists public.badge_images (
  id text primary key, crew text not null, badge text not null check (char_length(badge) <= 60),
  image text not null check (char_length(image) <= 90000 and image like 'data:image/%'), updated_at timestamptz not null default now()
);
alter table public.badge_images enable row level security;
create policy bi_read on public.badge_images for select to anon, authenticated using (crew = (select public.crew_hash()));
create policy bi_insert on public.badge_images for insert to anon, authenticated with check (crew = (select public.crew_hash()) and (select public.is_crew_admin()));
create policy bi_update on public.badge_images for update to anon, authenticated using (crew = (select public.crew_hash()) and (select public.is_crew_admin())) with check (crew = (select public.crew_hash()) and (select public.is_crew_admin()));
create policy bi_delete on public.badge_images for delete to anon, authenticated using (crew = (select public.crew_hash()) and (select public.is_crew_admin()));
