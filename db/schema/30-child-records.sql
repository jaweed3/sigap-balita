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
  source        text not null default 'IMPORT',  -- MANUAL = ditandai bidan; impor tidak menimpa (UJI-02)
  edited_by_user_id uuid references users(id),
  edited_at     timestamptz,
  created_at    timestamptz not null default now(),
  check (dose_status <> 'GIVEN' or date_given is not null),
  unique (child_id, antigen, due_date)
);
create index immunizations_child_status_idx on immunizations(child_id, dose_status);

alter table measurements add constraint measurements_import_run_fk
  foreign key (import_run_id) references import_runs(id) on delete set null;
alter table immunizations add constraint immunizations_import_run_fk
  foreign key (import_run_id) references import_runs(id) on delete set null;

