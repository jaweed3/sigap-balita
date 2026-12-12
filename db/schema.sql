-- Skema MVP Co-Pilot Kunjungan Rumah Balita Posyandu (PostgreSQL)
-- Sumber kebenaran untuk migrasi Drizzle. Data demo: seluruhnya sintetis.
-- Prinsip: semua data operasional dibatasi posyandu_id; tidak ada NIK di MVP.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Workspace & pengguna
-- ---------------------------------------------------------------------------
create table posyandus (
  id            uuid primary key default gen_random_uuid(),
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
  password_hash text not null,
  phone_pseudonym text,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (posyandu_id, username)
);

create table sessions (
  token      text primary key,
  user_id    uuid not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

-- Dedupe pesan WA masuk (redelivery Baileys tidak boleh tercatat dua kali)
create table wa_inbound (
  message_id  text primary key,
  posyandu_id uuid references posyandus(id) on delete cascade,
  phone       text not null,
  body        text not null,
  task_id     uuid,
  intent      text,
  created_at  timestamptz not null default now()
);

-- Memori percakapan bot WA per nomor ibu (balita yang sedang dipilih)
create table wa_conversations (
  phone       text primary key,
  posyandu_id uuid references posyandus(id) on delete cascade,
  child_id    uuid,
  updated_at  timestamptz not null default now()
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

-- ---------------------------------------------------------------------------
-- Anak, penimbangan, imunisasi (sumber: register Format 2 / kohort / e-PPGBM / ASIK)
-- ---------------------------------------------------------------------------
create table children (
  id                uuid primary key default gen_random_uuid(),
  posyandu_id       uuid not null references posyandus(id) on delete cascade,
  child_alias       text not null,               -- BAL-001 (bukan NIK)
  child_name        text not null,               -- nama operasional; demo: sintetis
  date_of_birth     date not null,
  sex               char(1) not null check (sex in ('L','P')),
  mother_name       text,
  mother_phone      text,                        -- nomor WA ibu (format kanonik 62…), opsional dari register
  health_history    text,                        -- opsional (issue #4): hanya bila memang tercatat
  allergies         text,                        -- opsional (issue #4)
  blood_type        text check (blood_type is null or blood_type in ('A','B','AB','O')),
  rt_rw             text not null,
  dasawisma         text,
  has_kia_book      boolean not null default false,
  birth_weight_kg   numeric(4,2) check (birth_weight_kg is null or birth_weight_kg > 0),
  status            text not null default 'ACTIVE' check (status in ('ACTIVE','MOVED','DECEASED')),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (posyandu_id, child_alias)
);

create table measurements (
  id                uuid primary key default gen_random_uuid(),
  posyandu_id       uuid not null references posyandus(id) on delete cascade,
  child_id          uuid not null references children(id) on delete cascade,
  import_run_id     uuid,                       -- FK ditambahkan setelah import_runs dibuat
  measured_date     date not null,
  period_label      text not null check (period_label ~ '^\d{4}-\d{2}$'),
  weight_kg         numeric(5,2) not null check (weight_kg > 0.3 and weight_kg < 40),
  height_cm         numeric(5,1) check (height_cm is null or (height_cm > 30 and height_cm < 140)),
  source            text not null default 'POSYANDU'
                    check (source in ('POSYANDU','ASIK','EPPGBM','MANUAL')),
  status_marker_from_source text check (status_marker_from_source is null or status_marker_from_source in ('NORMAL','BGM')),
  created_at        timestamptz not null default now(),
  unique (child_id, measured_date, source)
);
create index measurements_child_date_idx on measurements(child_id, measured_date desc);
create index measurements_posyandu_period_idx on measurements(posyandu_id, period_label);

create table immunizations (
  id            uuid primary key default gen_random_uuid(),
  posyandu_id   uuid not null references posyandus(id) on delete cascade,
  child_id      uuid not null references children(id) on delete cascade,
  import_run_id uuid,
  antigen       text not null,                  -- HB0, BCG, OPV1, DPT-HB-Hib1, MR1, dst.
  dose_status   text not null check (dose_status in ('GIVEN','DUE','MISSED')),
  date_given    date,
  due_date      date,
  place         text,
  created_at    timestamptz not null default now(),
  check (dose_status <> 'GIVEN' or date_given is not null),
  unique (child_id, antigen, due_date)
);
create index immunizations_child_status_idx on immunizations(child_id, dose_status);

-- ---------------------------------------------------------------------------
-- Pipeline impor
-- ---------------------------------------------------------------------------
create table import_runs (
  id              uuid primary key default gen_random_uuid(),
  posyandu_id     uuid not null references posyandus(id) on delete cascade,
  uploaded_by     uuid not null references users(id),
  period_label    text not null check (period_label ~ '^\d{4}-\d{2}$'),
  status          text not null default 'UPLOADED'
                  check (status in ('UPLOADED','VALIDATING','NEEDS_ATTENTION','IMPORTED','REJECTED')),
  files_meta      jsonb not null default '[]',  -- nama/hash/ukuran file; file mentah tidak disimpan
  accepted_count  int not null default 0,
  rejected_count  int not null default 0,
  confirmed_by    uuid references users(id),
  confirmed_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table import_row_errors (
  id              uuid primary key default gen_random_uuid(),
  import_run_id   uuid not null references import_runs(id) on delete cascade,
  source_file     text not null,
  row_number      int not null,
  raw_payload     jsonb not null default '{}',
  error_code      text not null,
  error_message   text not null,
  resolution_status text not null default 'OPEN' check (resolution_status in ('OPEN','SKIPPED','FIXED')),
  created_at      timestamptz not null default now()
);

alter table measurements add constraint measurements_import_run_fk
  foreign key (import_run_id) references import_runs(id) on delete set null;
alter table immunizations add constraint immunizations_import_run_fk
  foreign key (import_run_id) references import_runs(id) on delete set null;

-- ---------------------------------------------------------------------------
-- Agen, siklus pindaian, tugas, outcome, rujukan, pesan
-- ---------------------------------------------------------------------------
create table agent_runs (
  id                uuid primary key default gen_random_uuid(),
  posyandu_id       uuid not null references posyandus(id) on delete cascade,
  import_run_id     uuid references import_runs(id) on delete set null,
  scan_cycle_id     uuid,                       -- FK ditambahkan setelah scan_cycles
  triggered_by_type text not null default 'USER' check (triggered_by_type in ('USER','SYSTEM')),
  triggered_by_user_id uuid references users(id) on delete set null,
  status            text not null default 'QUEUED'
                    check (status in ('QUEUED','RUNNING','COMPLETED','FALLBACK_COMPLETED','FAILED')),
  mode              text check (mode is null or mode in ('LLM','DETERMINISTIC_FALLBACK')),
  provider          text,
  model             text,
  input_summary     jsonb not null default '{}',
  output_summary    jsonb not null default '{}',
  error_message     text,
  started_at        timestamptz,
  finished_at       timestamptz,
  created_at        timestamptz not null default now()
);

create table scan_cycles (
  id              uuid primary key default gen_random_uuid(),
  posyandu_id     uuid not null references posyandus(id) on delete cascade,
  import_run_id   uuid not null references import_runs(id),
  agent_run_id    uuid references agent_runs(id) on delete set null,
  period_label    text not null check (period_label ~ '^\d{4}-\d{2}$'),
  status          text not null default 'DRAFT'
                  check (status in ('DRAFT','PENDING_MIDWIFE_APPROVAL','APPROVED','DISPATCHED','CLOSED')),
  summary         jsonb not null default '{}',  -- S/K/D/N, D/S, N/D periode ini
  approved_by     uuid references users(id),
  approved_at     timestamptz,
  dispatched_at   timestamptz,
  closed_by       uuid references users(id),
  closed_at       timestamptz,
  created_at      timestamptz not null default now()
);
create unique index scan_cycles_one_per_import_idx on scan_cycles(import_run_id);
alter table agent_runs add constraint agent_runs_cycle_fk
  foreign key (scan_cycle_id) references scan_cycles(id) on delete set null;

create table tool_calls (
  id              uuid primary key default gen_random_uuid(),
  agent_run_id    uuid not null references agent_runs(id) on delete cascade,
  step_no         int not null,
  tool_name       text not null,
  status          text not null default 'STARTED'
                  check (status in ('STARTED','COMPLETED','FAILED','FALLBACK')),
  input_redacted  jsonb not null default '{}',
  output_summary  jsonb not null default '{}',
  duration_ms     int,
  created_at      timestamptz not null default now(),
  unique (agent_run_id, step_no)
);

create table visit_tasks (
  id                    uuid primary key default gen_random_uuid(),
  posyandu_id           uuid not null references posyandus(id) on delete cascade,
  cycle_id              uuid not null references scan_cycles(id) on delete cascade,
  child_id              uuid not null references children(id) on delete cascade,
  assigned_kader_id     uuid not null references users(id),
  reason_flags          jsonb not null default '[]',  -- [{code, detail, points}]
  priority_score        int not null default 0 check (priority_score between 0 and 100),
  status                text not null default 'DRAFT'
                        check (status in ('DRAFT','PENDING_MIDWIFE_APPROVAL','APPROVED','ASSIGNED','IN_PROGRESS','COMPLETED','RESCHEDULED','ESCALATED','CLOSED')),
  postponement_reason   text,
  approved_by           uuid references users(id),
  approved_at           timestamptz,
  assigned_at           timestamptz,
  started_at            timestamptz,
  completed_at          timestamptz,
  closed_by             uuid references users(id),
  closed_at             timestamptz,
  version               int not null default 1,       -- optimistic lock
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (cycle_id, child_id)
);
create index visit_tasks_kader_status_idx on visit_tasks(assigned_kader_id, status);
create index visit_tasks_cycle_status_idx on visit_tasks(cycle_id, status);

create table visit_outcomes (
  id               uuid primary key default gen_random_uuid(),
  task_id          uuid not null references visit_tasks(id) on delete cascade,  -- boleh >1 upaya: kunjungan ulang RESCHEDULED mencatat outcome baru
  posyandu_id      uuid not null references posyandus(id) on delete cascade,
  reported_by      uuid not null references users(id),
  outcome_code     text not null check (outcome_code in (
                     'VISITED_BRING_CHILD','VISITED_IMMUNIZATION_SCHEDULE','DANGER_SIGN',
                     'HOUSE_EMPTY','MOVED','REFUSED','CHILD_SICK','RESCHEDULE_PARENT_CHOICE')),
  notes            text,
  client_mutation_id text not null unique,            -- idempotency pengiriman offline kader
  reported_at      timestamptz not null default now(),
  created_at       timestamptz not null default now()
);

create table referrals (
  id              uuid primary key default gen_random_uuid(),
  posyandu_id     uuid not null references posyandus(id) on delete cascade,
  cycle_id        uuid references scan_cycles(id) on delete set null,
  child_id        uuid not null references children(id) on delete cascade,
  source_task_id  uuid references visit_tasks(id) on delete set null,
  reason          text not null,
  status          text not null default 'DRAFT'
                  check (status in ('DRAFT','PENDING_MIDWIFE_APPROVAL','APPROVED','SENT','RESOLVED','REJECTED')),
  decided_by      uuid references users(id),
  decided_at      timestamptz,
  sent_at         timestamptz,
  resolution_notes text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table messages (
  id                  uuid primary key default gen_random_uuid(),
  posyandu_id         uuid not null references posyandus(id) on delete cascade,
  task_id             uuid references visit_tasks(id) on delete cascade,
  referral_id         uuid references referrals(id) on delete cascade,
  recipient_type      text not null check (recipient_type in ('KADER','PARENT')),
  recipient_user_id   uuid references users(id) on delete set null,
  recipient_pseudonym text,
  channel             text not null default 'SIMULATED_WHATSAPP',
  template_code       text not null,
  rendered_body       text,               -- hanya untuk channel simulasi demo
  status              text not null default 'QUEUED'
                      check (status in ('QUEUED','SENT','SENT_SIMULATED','FAILED')),
  idempotency_key     text not null unique,
  reply_code          text,               -- jawaban demo orang tua: "1" / "2" / dst.
  sent_at             timestamptz,
  reply_at            timestamptz,
  reply_body          text,               -- kata-kata asli balasan ibu (verbatim)
  created_at          timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Audit (append-only di level aplikasi: tidak ada endpoint update/delete)
-- ---------------------------------------------------------------------------
create table audit_logs (
  id              uuid primary key default gen_random_uuid(),
  posyandu_id     uuid references posyandus(id) on delete cascade,
  actor_type      text not null check (actor_type in ('AI_AGENT','MIDWIFE','KADER','SYSTEM')),
  actor_id        uuid references users(id) on delete set null,
  entity_type     text not null,
  entity_id       uuid,
  action          text not null,
  tool_name       text,
  payload_snapshot jsonb not null default '{}',
  decision_reason text,
  created_at      timestamptz not null default now()
);
create index audit_logs_entity_idx on audit_logs(entity_type, entity_id);
create index audit_logs_posyandu_time_idx on audit_logs(posyandu_id, created_at desc);
