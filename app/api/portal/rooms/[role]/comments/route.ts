import { NextResponse } from 'next/server';
import { authorizeRoleRoom } from '../../../../../../lib/roleRooms';
import { getSupabaseAdmin } from '../../../../../../lib/supabaseAdmin';

export const runtime = 'nodejs';

const COMMENT_LIMIT = 1000;

export async function POST(request: Request, { params }: { params: Promise<{ role: string }> }) {
  const { role } = await params;
  const access = await authorizeRoleRoom(request, role);
  if ('error' in access) return access.error;

  const body = await request.json().catch(() => ({}));
  const messageId = typeof body.messageId === 'string' ? body.messageId.trim() : '';
  const content = typeof body.content === 'string' ? body.content.trim() : '';

  if (!messageId) return NextResponse.json({ error: 'A post ID is required.' }, { status: 400 });
  if (!content || content.length > COMMENT_LIMIT) {
    return NextResponse.json({ error: `Enter a comment between 1 and ${COMMENT_LIMIT.toLocaleString()} characters.` }, { status: 400 });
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

  const inserted = await admin
    .from('role_room_comments')
    .insert({
      message_id: messageId,
      room_role: access.role,
      author_auth_user_id: access.identity.authUserId,
      author_name: access.identity.name,
      content,
    })
    .select('id,message_id,author_name,content,created_at')
    .single();

  if (inserted.error) {
    return NextResponse.json({ error: 'Comments are not available yet. Run the room comments migration.' }, { status: 503 });
  }

  return NextResponse.json({ comment: inserted.data }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
}
