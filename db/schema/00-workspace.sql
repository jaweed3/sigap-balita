-- Skema MVP Co-Pilot Kunjungan Rumah Balita Posyandu (PostgreSQL)
-- Sumber kebenaran untuk migrasi Drizzle. Data demo: seluruhnya sintetis.
-- Prinsip: semua data operasional dibatasi posyandu_id; tidak ada NIK di MVP.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Workspace & pengguna
-- ---------------------------------------------------------------------------
create table posyandus (
  id            uuid primary key default gen_random_uuid(),
  kind          text not null default 'real' check (kind in ('real', 'demo')),
  name          text not null,
  village       text,
  puskesmas_name text,
  timezone      text not null default 'Asia/Jakarta',
  -- threshold scanner + bobot prioritas + template WA yang disetujui bidan
  scan_config   jsonb not null default '{"absent_months_trigger":1,"weekly_visit_capacity_per_kader":6,"weights":{"absent_current":20,"absent_streak":30,"weight_not_up":25,"immunization_missed":25,"age_under_12mo":10}}',
  message_templates jsonb not null default '{}',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table users (
  id            uuid primary key default gen_random_uuid(),
  posyandu_id   uuid not null references posyandus(id) on delete cascade,
  role          text not null check (role in ('BIDAN','KADER')),
  display_name  text not null,
  username      text not null,
  email         text,
  is_demo       boolean not null default false,
  password_hash text not null,
  must_change_password boolean not null default false,
  phone_pseudonym text,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (posyandu_id, username)
);

create unique index if not exists idx_users_email_lower
  on users (lower(email)) where email is not null;

create table sessions (
  token      text primary key,
  user_id    uuid not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create table kader_assignments (
  id            uuid primary key default gen_random_uuid(),
  posyandu_id   uuid not null references posyandus(id) on delete cascade,
  kader_user_id uuid not null references users(id) on delete cascade,
  rt_rw         text not null,
  dasawisma     text,
  is_primary    boolean not null default true,
  created_at    timestamptz not null default now(),
  unique (posyandu_id, kader_user_id, rt_rw, dasawisma)
);

