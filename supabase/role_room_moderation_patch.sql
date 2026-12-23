-- HMSI role-room reports and moderation records.
-- Apply after retention_role_rooms_patch.sql. Safe to run more than once.
--
-- Members, volunteers, and workers can report a message in their own room, and
-- administrators can remove messages from /hmsi-control. Until this file is applied,
-- rooms keep working but reports and removals return an error.
--
-- Existing messages are not changed. To roll back, drop role_room_message_reports,
-- which also deletes the moderation history.

create table if not exists public.role_room_message_reports (
  id uuid primary key default gen_random_uuid(),
  -- No foreign key: the record must outlive the message it describes.
  message_id uuid not null,
  room_role text not null check (room_role in ('worker', 'volunteer', 'member')),
  message_author_auth_user_id uuid not null,
  message_author_name text not null,
  message_content text not null,
  message_created_at timestamptz not null,
  -- Empty when an administrator removed a message nobody had reported.
  reporter_auth_user_id uuid,
  reporter_name text not null,
  reason text not null check (char_length(reason) between 3 and 500),
  status text not null default 'pending' check (status in ('pending', 'removed', 'dismissed')),
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (message_id, reporter_auth_user_id)
);

create index if not exists role_room_message_reports_pending_idx on public.role_room_message_reports (created_at desc) where status = 'pending';
-- Supports the per-author posting limit.
create index if not exists role_room_messages_author_created_idx on public.role_room_messages (author_auth_user_id, created_at desc);

-- Only the server's service role may read or write these records.
alter table public.role_room_message_reports enable row level security;
revoke all on table public.role_room_message_reports from anon, authenticated;
