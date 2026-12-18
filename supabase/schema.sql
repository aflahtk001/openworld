-- Optional Supabase schema for The Seven Kingdoms permanent world persistence.
-- Uses prefixed table names (`lanterns_*`) so it never collides with existing tables
-- in a shared Supabase project.
-- If SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are unset, server.js uses local
-- atomic JSON persistence in DATA_DIR.

create table if not exists lanterns_profiles (
  key text primary key,
  name text not null,
  avatar jsonb not null default '{"coat":"indigo","scarf":"crimson","hat":"straw"}'::jsonb,
  found jsonb not null default '[]'::jsonb,
  visited jsonb not null default '["King’s Landing"]'::jsonb,
  visits integer not null default 1,
  last_seen bigint not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists lanterns_world_state (
  id text primary key,
  shared_lanterns jsonb not null default '[]'::jsonb,
  banned_names jsonb not null default '[]'::jsonb,
  total_joins integer not null default 0,
  events_completed integer not null default 0,
  updated_at timestamptz not null default now()
);

insert into lanterns_world_state (id)
values ('main')
on conflict (id) do nothing;

create table if not exists lanterns_moderation_reports (
  id bigserial primary key,
  target_id text not null,
  target_name text,
  reporter_name text not null,
  reason text not null,
  details text not null default '',
  ts bigint not null,
  created_at timestamptz not null default now()
);

alter table lanterns_profiles enable row level security;
alter table lanterns_world_state enable row level security;
alter table lanterns_moderation_reports enable row level security;

grant all on table lanterns_profiles to service_role;
grant all on table lanterns_world_state to service_role;
grant all on table lanterns_moderation_reports to service_role;
grant usage, select on sequence lanterns_moderation_reports_id_seq to service_role;
