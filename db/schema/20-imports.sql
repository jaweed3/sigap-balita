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
  inserted        int not null default 0,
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

create table import_rows (
  id              uuid primary key default gen_random_uuid(),
  import_run_id   uuid not null references import_runs(id) on delete cascade,
  source_file     text not null,
  row_number      int not null,
  payload         jsonb not null default '{}',
  verdict         text not null check (verdict in ('ACCEPTED','REJECTED','DUPLICATE')),
  error_code      text,
  error_message   text,
  created_at      timestamptz not null default now()
);
create index import_rows_run_file_idx on import_rows(import_run_id, source_file, row_number);

