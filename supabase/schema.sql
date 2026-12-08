-- KITWRAP database schema
-- Run this in Supabase SQL Editor for a new project.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 60),
  last_alert_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.emergency_contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) <= 60),
  telegram_chat_id text not null check (telegram_chat_id ~ '^-?[0-9]{5,20}$'),
  created_at timestamptz not null default now()
);

create index if not exists emergency_contacts_user_id_idx on public.emergency_contacts(user_id);

create table if not exists public.alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  alert_type text not null check (alert_type in ('SOS','FALL','HR_HIGH','HR_LOW','HR_IRREGULAR','HR_REPORT','LOCATION')),
  bpm integer check (bpm is null or (bpm between 1 and 250)),
  latitude double precision check (latitude is null or (latitude between -90 and 90)),
  longitude double precision check (longitude is null or (longitude between -180 and 180)),
  sent_count integer not null default 0,
  failed_count integer not null default 0,
  demo boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists alerts_user_created_idx on public.alerts(user_id, created_at desc);

alter table public.profiles enable row level security;
alter table public.emergency_contacts enable row level security;
alter table public.alerts enable row level security;

-- RLS ensures a signed-in user can only access their own records.
drop policy if exists "Users manage own profile" on public.profiles;
create policy "Users manage own profile" on public.profiles
  for all to authenticated using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "Users manage own contacts" on public.emergency_contacts;
create policy "Users manage own contacts" on public.emergency_contacts
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users read own alerts" on public.alerts;
create policy "Users read own alerts" on public.alerts
  for select to authenticated using (auth.uid() = user_id);

-- No client-side insert/update/delete policies for alerts: alerts are created by
-- authenticated server API routes after validating the user's access token.

-- ---------------------------------------------------------------------------
-- Website contact form log (written only by the /api/contact server route).
-- RLS is enabled with NO policies, so browsers (anon/authenticated) can neither
-- read nor write it; only the service-role key used server-side can.
-- ---------------------------------------------------------------------------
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

-- Table privileges (required on projects that don't auto-grant Data API access).
grant usage on schema public to service_role, authenticated;
grant select, insert, update, delete on public.profiles, public.emergency_contacts, public.alerts, public.contact_messages to service_role;
grant select, insert, update, delete on public.profiles, public.emergency_contacts to authenticated;
grant select on public.alerts to authenticated;
