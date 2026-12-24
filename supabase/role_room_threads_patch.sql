-- HMSI role rooms: topic threads and pinned announcements.
-- Run in the Supabase SQL Editor before deploying the room code that uses these columns.
-- Safe to re-run. Existing messages become 'general' and are not pinned.
-- Rollback: drop the constraint, index and the three columns below.

alter table public.role_room_messages
  add column if not exists topic text not null default 'general',
  add column if not exists pinned_at timestamptz,
  add column if not exists pinned_by text;

alter table public.role_room_messages drop constraint if exists role_room_messages_topic_check;
alter table public.role_room_messages
  add constraint role_room_messages_topic_check check (topic in ('general', 'field_teams', 'training', 'questions'));

create index if not exists role_room_messages_pinned_idx
  on public.role_room_messages (room_role, pinned_at desc) where pinned_at is not null;
