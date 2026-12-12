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
