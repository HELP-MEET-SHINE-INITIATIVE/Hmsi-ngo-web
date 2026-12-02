-- HMSI Open Omnichannel Communication Gateway & Admin Inbox
-- Additive migration. Apply after the existing HMSI schema. Rollback: drop the four tables
-- in reverse dependency order only after confirming no inbox records are required.

create table if not exists public.inbox_threads (
  id uuid primary key default gen_random_uuid(),
  thread_key text not null,
  channel_type text not null check (channel_type in ('open_webhook','email','web_form','whatsapp','social','custom')),
  trust_level text not null default 'unverified_external' check (trust_level in ('verified_partner','standard','unverified_external')),
  sender_name text not null default 'Unknown sender' check (char_length(sender_name) between 1 and 200),
  sender_identifier text not null check (char_length(sender_identifier) between 1 and 320),
  reply_destination jsonb not null default '{}'::jsonb,
  subject text check (subject is null or char_length(subject) <= 240),
  status text not null default 'unread' check (status in ('unread','open','replied','spam','archived')),
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (thread_key)
);

create table if not exists public.inbox_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.inbox_threads(id) on delete cascade,
  direction text not null check (direction in ('inbound','outbound')),
  sender_name text not null default 'Unknown sender',
  sender_identifier text not null default 'unknown',
  body_text text not null check (char_length(body_text) between 1 and 100000),
  raw_payload jsonb not null default '{}'::jsonb,
  external_message_id text,
  admin_user_id text,
  created_at timestamptz not null default now(),
  unique (external_message_id)
);

create table if not exists public.partner_api_keys (
  id uuid primary key default gen_random_uuid(),
  partner_name text not null check (char_length(partner_name) between 2 and 160),
  organization_domain text check (organization_domain is null or char_length(organization_domain) <= 255),
  key_prefix text not null unique,
  key_hash text not null unique check (key_hash ~ '^[a-f0-9]{64}$'),
  webhook_secret text not null,
  is_active boolean not null default true,
  created_by text not null,
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.inbox_delivery_logs (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.inbox_messages(id) on delete cascade,
  thread_id uuid not null references public.inbox_threads(id) on delete cascade,
  channel_type text not null check (channel_type in ('open_webhook','email','web_form','whatsapp','social','custom')),
  destination text not null check (char_length(destination) <= 2000),
  status text not null check (status in ('sent','delivered','failed')),
  response_code integer,
  error_message text check (error_message is null or char_length(error_message) <= 500),
  attempt_count integer not null default 1 check (attempt_count between 1 and 20),
  created_at timestamptz not null default now()
);

create index if not exists inbox_threads_status_last_message_idx on public.inbox_threads(status, last_message_at desc);
create index if not exists inbox_threads_channel_idx on public.inbox_threads(channel_type, last_message_at desc);
create index if not exists inbox_threads_trust_idx on public.inbox_threads(trust_level, last_message_at desc);
create index if not exists inbox_messages_thread_created_idx on public.inbox_messages(thread_id, created_at asc);
create index if not exists inbox_delivery_logs_message_idx on public.inbox_delivery_logs(message_id, created_at desc);
create index if not exists partner_api_keys_active_prefix_idx on public.partner_api_keys(is_active, key_prefix);

alter table public.inbox_threads enable row level security;
alter table public.inbox_messages enable row level security;
alter table public.partner_api_keys enable row level security;
alter table public.inbox_delivery_logs enable row level security;

-- The application uses the server-only Supabase service role after checking the
-- signed HMSI admin cookie. No browser or Supabase-authenticated client receives
-- inbox access by default.
drop policy if exists inbox_threads_deny_client on public.inbox_threads;
create policy inbox_threads_deny_client on public.inbox_threads for all to anon, authenticated using (false) with check (false);
drop policy if exists inbox_messages_deny_client on public.inbox_messages;
create policy inbox_messages_deny_client on public.inbox_messages for all to anon, authenticated using (false) with check (false);
drop policy if exists partner_api_keys_deny_client on public.partner_api_keys;
create policy partner_api_keys_deny_client on public.partner_api_keys for all to anon, authenticated using (false) with check (false);
drop policy if exists inbox_delivery_logs_deny_client on public.inbox_delivery_logs;
create policy inbox_delivery_logs_deny_client on public.inbox_delivery_logs for all to anon, authenticated using (false) with check (false);

comment on table public.inbox_threads is 'Private HMSI omnichannel conversation threads; server-side admin/service-role access only.';
comment on table public.inbox_messages is 'Private HMSI normalized inbound and outbound message records.';
comment on table public.partner_api_keys is 'Hashed partner credentials; raw API keys are never stored.';
comment on table public.inbox_delivery_logs is 'Private outbound delivery audit trail.';
