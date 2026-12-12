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

