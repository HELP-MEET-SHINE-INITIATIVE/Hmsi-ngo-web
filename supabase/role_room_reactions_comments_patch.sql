-- HMSI role-room reactions and threaded comments.
-- The service role is the only application writer; RLS remains enabled for direct clients.

create table if not exists public.role_room_reactions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.role_room_messages(id) on delete cascade,
  room_role text not null check (room_role in ('worker', 'volunteer', 'member')),
  user_auth_user_id uuid not null,
  reaction text not null check (reaction in ('helpful', 'love', 'celebrate', 'insightful')),
  created_at timestamptz not null default now(),
  unique (message_id, user_auth_user_id, reaction)
);

create table if not exists public.role_room_comments (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.role_room_messages(id) on delete cascade,
  room_role text not null check (room_role in ('worker', 'volunteer', 'member')),
  author_auth_user_id uuid not null,
  author_name text not null,
  content text not null check (char_length(content) between 1 and 1000),
  created_at timestamptz not null default now()
);

create index if not exists role_room_reactions_message_idx on public.role_room_reactions(message_id);
create index if not exists role_room_comments_message_created_idx on public.role_room_comments(message_id, created_at asc);

alter table public.role_room_reactions enable row level security;
alter table public.role_room_comments enable row level security;
