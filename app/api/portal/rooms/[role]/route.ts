import { NextResponse } from 'next/server';
import { checkRoomAntiSpam } from '../../../../../lib/communityAntiSpam';
import { authorBadge, authorizeRoleRoom, isRoomTopic, ROOM_MESSAGE_LIMIT, ROOM_PIN_LIMIT } from '../../../../../lib/roleRooms';
import { getSupabaseAdmin } from '../../../../../lib/supabaseAdmin';

export const runtime = 'nodejs';

const MESSAGE_FIELDS = 'id,author_auth_user_id,author_name,content,created_at,topic,pinned_at';
const SETUP_HINT = 'Run supabase/role_room_threads_patch.sql in the Supabase SQL Editor.';

type RoomMessageRow = { id: string; author_auth_user_id: string; author_name: string; content: string; created_at: string; topic: string; pinned_at: string | null };

// The author ID is used only to pick the badge and is never returned to the browser.
function toClient(row: RoomMessageRow, room: Parameters<typeof authorBadge>[1]) {
  const { author_auth_user_id, pinned_at, ...message } = row;
  return { ...message, pinned: Boolean(pinned_at), author_badge: authorBadge(author_auth_user_id, room) };
}

export async function GET(request: Request, { params }: { params: Promise<{ role: string }> }) {
  const { role } = await params;
  // Open rooms poll this every 5 seconds while visible.
  const access = await authorizeRoleRoom(request, role, { allowCached: true });
  if ('error' in access) return access.error;
  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ error: 'Room service is unavailable.' }, { status: 503 });

  const [messagesResult, pinnedResult] = await Promise.all([
    admin.from('role_room_messages').select(MESSAGE_FIELDS).eq('room_role', access.role).order('created_at', { ascending: false }).limit(100),
    admin.from('role_room_messages').select(MESSAGE_FIELDS).eq('room_role', access.role).not('pinned_at', 'is', null).order('pinned_at', { ascending: false }).limit(ROOM_PIN_LIMIT),
  ]);
  if (messagesResult.error || pinnedResult.error) {
    console.error('[Rooms] Failed to load messages:', (messagesResult.error || pinnedResult.error)?.message);
    return NextResponse.json({ error: `Room messages are unavailable. ${SETUP_HINT}` }, { status: 503 });
  }

  const baseMessages = ((messagesResult.data || []) as RoomMessageRow[]).reverse().map((row) => toClient(row, access.role));
  const messageIds = baseMessages.map((msg) => msg.id);

  const reactionCounts: Record<string, Record<string, number>> = {};
  const myReactions: Record<string, string[]> = {};
  const commentsByMessage: Record<string, Array<{ id: string; message_id: string; author_name: string; content: string; created_at: string }>> = {};

  if (messageIds.length > 0) {
    const [reactionsResult, commentsResult] = await Promise.all([
      admin.from('role_room_reactions').select('message_id,user_auth_user_id,reaction').in('message_id', messageIds),
      admin.from('role_room_comments').select('id,message_id,author_name,content,created_at').in('message_id', messageIds).order('created_at', { ascending: true }).limit(500),
    ]);

    if (!reactionsResult.error && reactionsResult.data) {
      for (const row of reactionsResult.data) {
        if (!reactionCounts[row.message_id]) reactionCounts[row.message_id] = {};
        reactionCounts[row.message_id][row.reaction] = (reactionCounts[row.message_id][row.reaction] || 0) + 1;
        if (row.user_auth_user_id === access.identity.authUserId) {
          if (!myReactions[row.message_id]) myReactions[row.message_id] = [];
          myReactions[row.message_id].push(row.reaction);
        }
      }
    }

    if (!commentsResult.error && commentsResult.data) {
      for (const comment of commentsResult.data) {
        if (!commentsByMessage[comment.message_id]) commentsByMessage[comment.message_id] = [];
        commentsByMessage[comment.message_id].push(comment);
      }
    }
  }

  const messages = baseMessages.map((msg) => ({
    ...msg,
    reaction_counts: reactionCounts[msg.id] || {},
    my_reactions: myReactions[msg.id] || [],
    comments: commentsByMessage[msg.id] || [],
  }));

  return NextResponse.json(
    {
      room: access.role,
      pinned: (pinnedResult.data || []).map((row) => toClient(row as RoomMessageRow, access.role)),
      messages,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(request: Request, { params }: { params: Promise<{ role: string }> }) {
  const { role } = await params;
  const access = await authorizeRoleRoom(request, role);
  if ('error' in access) return access.error;
  const body = await request.json().catch(() => ({}));
  const content = typeof body.content === 'string' ? body.content.trim() : '';
  if (!content || content.length > ROOM_MESSAGE_LIMIT) return NextResponse.json({ error: 'Enter a message between 1 and 2,000 characters.' }, { status: 400 });
  const topic = isRoomTopic(body.topic) ? body.topic : 'general';
  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ error: 'Room service is unavailable.' }, { status: 503 });
  const spam = await checkRoomAntiSpam(admin, access.identity.authUserId, content);
  if ('error' in spam) return NextResponse.json({ error: spam.error }, { status: spam.status });
  const inserted = await admin
    .from('role_room_messages')
    .insert({ room_role: access.role, author_auth_user_id: access.identity.authUserId, author_name: access.identity.name, content, topic })
    .select(MESSAGE_FIELDS)
    .single();
  if (inserted.error) return NextResponse.json({ error: 'The message could not be sent.' }, { status: 503 });
  return NextResponse.json(
    { message: { ...toClient(inserted.data as RoomMessageRow, access.role), reaction_counts: {}, my_reactions: [], comments: [] } },
    { status: 201 }
  );
}
