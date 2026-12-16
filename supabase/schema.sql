-- Optional Supabase schema for Veil of Lanterns permanent world persistence.
-- If SUPABASE_URL and SUPABASE_KEY are unset, server.js uses local atomic JSON persistence in DATA_DIR.

create table if not exists profiles (
  key text primary key,
  name text not null,
  avatar jsonb not null default '{"coat":"indigo","scarf":"crimson","hat":"straw"}'::jsonb,
  found jsonb not null default '[]'::jsonb,
  visited jsonb not null default '["Sakura Bay"]'::jsonb,
  visits integer not null default 1,
  last_seen bigint not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists world_state (
  id text primary key,
  shared_lanterns jsonb not null default '[]'::jsonb,
  banned_names jsonb not null default '[]'::jsonb,
  total_joins integer not null default 0,
  events_completed integer not null default 0,
  updated_at timestamptz not null default now()
);

insert into world_state (id)
values ('main')
on conflict (id) do nothing;

create table if not exists moderation_reports (
  id bigserial primary key,
  target_id text not null,
  target_name text,
  reporter_name text not null,
  reason text not null,
  details text not null default '',
  ts bigint not null,
  created_at timestamptz not null default now()
);
