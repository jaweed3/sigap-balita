CREATE TABLE IF NOT EXISTS children (
  id TEXT PRIMARY KEY,
  posyandu_id TEXT NOT NULL REFERENCES posyandus(id) ON DELETE CASCADE,
  child_alias TEXT NOT NULL,
  child_name TEXT NOT NULL,
  date_of_birth TEXT NOT NULL,
  sex TEXT NOT NULL CHECK (sex IN ('L','P')),
  mother_name TEXT,
  mother_phone TEXT,
  -- Field kesehatan OPSIONAL (issue #4): hanya diisi bila memang tercatat/diperiksa.
  health_history TEXT,
  allergies TEXT,
  blood_type TEXT CHECK (blood_type IS NULL OR blood_type IN ('A','B','AB','O')),
  pending_register_json TEXT,
  pending_register_at TEXT,
  rt_rw TEXT NOT NULL,
  dasawisma TEXT,
  has_kia_book INTEGER NOT NULL DEFAULT 0,
  birth_weight_kg REAL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','MOVED','DECEASED')),
  -- Provenans edit profil (UJI-02): MANUAL = diubah bidan/kader di aplikasi;
  -- impor ulang tidak menimpa profil MANUAL (konflik dicatat, bukan ditimpa).
  profile_source TEXT NOT NULL DEFAULT 'IMPORT',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (posyandu_id, child_alias)
);

