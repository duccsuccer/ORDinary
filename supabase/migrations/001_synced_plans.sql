create table public.synced_plans (
  sync_id text primary key,
  ciphertext text not null,
  iv text not null,
  schema_version integer not null,
  revision integer not null default 1,
  updated_at timestamptz not null default now()
);

alter table public.synced_plans enable row level security;

revoke all on table public.synced_plans from public, anon, authenticated;
grant select, insert, update, delete on table public.synced_plans to service_role;
