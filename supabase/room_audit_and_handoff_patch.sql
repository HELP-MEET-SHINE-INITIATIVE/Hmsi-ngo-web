-- HMSI role rooms: moderation and pin audit trail, and worker assignment handoff notes.
-- Run in the Supabase SQL Editor before deploying the code that uses these tables.
-- Safe to re-run. Rollback: drop role_room_audit_events, and restore the previous
-- work_assignment_events_action_check without 'handoff'.

-- 1. Audit trail for room moderation decisions and notice pins.
create table if not exists public.role_room_audit_events (
  id uuid primary key default gen_random_uuid(),
  room_role text not null check (room_role in ('worker', 'volunteer', 'member')),
  action text not null check (action in ('notice_pinned', 'notice_unpinned', 'report_dismissed', 'report_removed', 'message_removed')),
  actor_email text not null,
  -- No foreign key: the record must outlive a removed message.
  message_id uuid,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists role_room_audit_events_room_created_idx
  on public.role_room_audit_events (room_role, created_at desc);

alter table public.role_room_audit_events enable row level security;
revoke all on table public.role_room_audit_events from anon, authenticated;

-- 2. Handoff notes: a worker-to-worker reassignment keeps its note on the assignment history.
alter table public.work_assignment_events drop constraint if exists work_assignment_events_action_check;
alter table public.work_assignment_events
  add constraint work_assignment_events_action_check
  check (action in ('created', 'accepted', 'submitted', 'approved', 'revisions_requested', 'cancelled', 'deleted', 'handoff'));
