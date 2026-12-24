import { NextResponse } from 'next/server';
import { authorizeRoleRoom } from '../../../../../../lib/roleRooms';
import { getSupabaseAdmin } from '../../../../../../lib/supabaseAdmin';

export const runtime = 'nodejs';

const ALLOWED_REACTIONS = ['helpful', 'love', 'celebrate', 'insightful'] as const;
type ReactionType = (typeof ALLOWED_REACTIONS)[number];

export async function POST(request: Request, { params }: { params: Promise<{ role: string }> }) {
  const { role } = await params;
  const access = await authorizeRoleRoom(request, role);
  if ('error' in access) return access.error;

  const body = await request.json().catch(() => ({}));
  const messageId = typeof body.messageId === 'string' ? body.messageId.trim() : '';
  const reaction = typeof body.reaction === 'string' ? body.reaction.trim() : '';

  if (!messageId) return NextResponse.json({ error: 'A post ID is required.' }, { status: 400 });
  if (!ALLOWED_REACTIONS.includes(reaction as ReactionType)) {
    return NextResponse.json({ error: 'Unsupported reaction type.' }, { status: 400 });
  }

  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ error: 'Room service is unavailable.' }, { status: 503 });

  const message = await admin
    .from('role_room_messages')
    .select('id')
    .eq('id', messageId)
    .eq('room_role', access.role)
    .maybeSingle();
  if (message.error) return NextResponse.json({ error: 'Room service is unavailable.' }, { status: 503 });
  if (!message.data) return NextResponse.json({ error: 'Post not found in this room.' }, { status: 404 });

  const existing = await admin
    .from('role_room_reactions')
    .select('id')
    .eq('message_id', messageId)
    .eq('user_auth_user_id', access.identity.authUserId)
    .eq('reaction', reaction)
    .maybeSingle();

  if (existing.error) {
    return NextResponse.json({ error: 'Reactions are not available yet. Run the room reactions migration.' }, { status: 503 });
  }

  let active = false;
  if (existing.data) {
    const removed = await admin.from('role_room_reactions').delete().eq('id', existing.data.id);
    if (removed.error) return NextResponse.json({ error: 'Could not update reaction.' }, { status: 503 });
    active = false;
  } else {
    const inserted = await admin.from('role_room_reactions').insert({
      message_id: messageId,
      room_role: access.role,
      user_auth_user_id: access.identity.authUserId,
      reaction,
    });
    if (inserted.error) return NextResponse.json({ error: 'Could not save reaction.' }, { status: 503 });
    active = true;
  }

  const all = await admin.from('role_room_reactions').select('reaction').eq('message_id', messageId);
  const counts: Record<string, number> = {};
  for (const row of all.data || []) {
    counts[row.reaction] = (counts[row.reaction] || 0) + 1;
  }

  return NextResponse.json({ messageId, reaction, active, counts }, { headers: { 'Cache-Control': 'no-store' } });
}
