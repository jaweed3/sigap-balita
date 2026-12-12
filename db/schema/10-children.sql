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
  profile_source    text not null default 'IMPORT',  -- MANUAL = diubah manual; impor tidak menimpa (UJI-02)
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (posyandu_id, child_alias)
);

