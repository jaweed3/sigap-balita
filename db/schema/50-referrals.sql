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

