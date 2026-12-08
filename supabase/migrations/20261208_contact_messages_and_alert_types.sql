-- Incremental migration for databases created from an earlier schema.sql.
-- Safe to run more than once; it does not drop or rewrite existing data.

-- 1. Allow the informational alert types used by the 3D demo.
alter table public.alerts drop constraint if exists alerts_alert_type_check;
alter table public.alerts add constraint alerts_alert_type_check
  check (alert_type in ('SOS','FALL','HR_HIGH','HR_LOW','HR_IRREGULAR','HR_REPORT','LOCATION'));

-- 2. Website contact-form log (server-only; RLS on, no policies).
create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  reference text not null,
  name text not null check (char_length(name) between 2 and 80),
  contact text check (contact is null or char_length(contact) <= 120),
  topic text not null default 'general',
  message text not null check (char_length(message) between 10 and 2000),
  ip_hash text not null,
  fingerprint text not null,
  status text not null check (status in ('sent','failed')),
  error text,
  created_at timestamptz not null default now()
);
create index if not exists contact_messages_ip_idx on public.contact_messages(ip_hash, created_at desc);
create index if not exists contact_messages_fp_idx on public.contact_messages(fingerprint, created_at desc);
alter table public.contact_messages enable row level security;

-- 3. Table privileges. Newer Supabase projects no longer grant Data API access
--    to tables automatically (symptom: error 42501 "permission denied for table").
--    The API uses the service role; signed-in users are still limited by RLS.
--    The anon role gets nothing: the browser never queries tables directly.
grant usage on schema public to service_role, authenticated;
grant select, insert, update, delete on public.profiles, public.emergency_contacts, public.alerts, public.contact_messages to service_role;
grant select, insert, update, delete on public.profiles, public.emergency_contacts to authenticated;
grant select on public.alerts to authenticated;
