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
  absence_reason   text check (absence_reason is null or absence_reason in (
                     'WORK','DISTANCE_NO_ESCORT','CHILD_SICK_OR_SLEEP','FORGOT_SCHEDULE',
                     'THOUGHT_COMPLETE','SERVICE_EXPERIENCE','OTHER')),
  promised_date    date,                               -- janji datang/kunjungan ulang dari outcome kader
  client_mutation_id text not null unique,            -- idempotency pengiriman offline kader
  reported_at      timestamptz not null default now(),
  created_at       timestamptz not null default now()
);

