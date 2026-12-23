-- HMSI opportunity review tracking, soft-archive columns, and admin action audit log.
-- Additive and service-role-only; RLS remains enabled with no browser policies.

alter table public.opportunity_applications
  add column if not exists reviewed_by varchar(320),
  add column if not exists rejection_reason text;

alter table public.opportunities
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by varchar(320);

create table if not exists public.admin_action_events (
  id uuid primary key default gen_random_uuid(),
  actor_email varchar(320) not null,
  entity_type text not null check (entity_type in ('opportunity', 'opportunity_application', 'volunteer_application', 'sponsorship_request')),
  entity_id text not null,
  action text not null check (action in ('created', 'approved', 'rejected', 'status_changed', 'activated', 'expired', 'deleted')),
  previous_status text,
  next_status text,
  note text,
  metadata jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists admin_action_events_entity_created_idx
  on public.admin_action_events (entity_type, entity_id, created_at desc);

alter table public.admin_action_events enable row level security;
revoke all on table public.admin_action_events from public, anon, authenticated;
