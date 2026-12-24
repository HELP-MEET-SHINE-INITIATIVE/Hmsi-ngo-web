import { describe, expect, it, vi } from 'vitest';
import { ADMIN_ROOM_AUTHOR_ID, authorBadge } from '../lib/roleRooms';

const VOLUNTEER_ID = '11111111-2222-4333-8444-555555555555';

const rows = [
  { id: 'm1', author_auth_user_id: VOLUNTEER_ID, author_name: 'Ada', content: 'Hello', created_at: '2026-12-01T10:00:00Z' },
  { id: 'm2', author_auth_user_id: ADMIN_ROOM_AUTHOR_ID, author_name: 'HMSI Admin', content: 'Notice', created_at: '2026-12-01T11:00:00Z' },
];

vi.mock('../lib/roleRooms', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/roleRooms')>();
  return {
    ...actual,
    authorizeRoleRoom: vi.fn(async () => ({ role: 'volunteer', isAdmin: false, identity: { authUserId: VOLUNTEER_ID, name: 'Ada' } })),
  };
});

vi.mock('../lib/communityAntiSpam', () => ({ checkRoomAntiSpam: vi.fn(async () => ({ ok: true })) }));

const chain: any = {
  select: () => chain, eq: () => chain, not: () => chain, order: () => chain,
  limit: async () => ({ data: [...rows].reverse(), error: null }),
};
vi.mock('../lib/supabaseAdmin', () => ({ getSupabaseAdmin: () => ({ from: () => chain }) }));

describe('room author badges', () => {
  it('maps the admin author to HMSI Admin and portal authors to the room role', () => {
    expect(authorBadge(ADMIN_ROOM_AUTHOR_ID, 'volunteer')).toBe('admin');
    expect(authorBadge(VOLUNTEER_ID, 'volunteer')).toBe('volunteer');
  });

  it('returns badges on room messages without exposing author IDs', async () => {
    const { GET } = await import('../app/api/portal/rooms/[role]/route');
    const response = await GET(new Request('https://example.org/api/portal/rooms/volunteer'), { params: Promise.resolve({ role: 'volunteer' }) });
    const body = await response.json();
    expect(body.messages.map((message: any) => message.author_badge)).toEqual(['volunteer', 'admin']);
    expect(JSON.stringify(body)).not.toContain(VOLUNTEER_ID);
    expect(JSON.stringify(body)).not.toContain('author_auth_user_id');
  });

  it('refuses pinning by portal users', async () => {
    const { PATCH } = await import('../app/api/portal/rooms/[role]/pins/route');
    const response = await PATCH(new Request('https://example.org/api/portal/rooms/volunteer/pins', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messageId: 'm1', pinned: true }) }), { params: Promise.resolve({ role: 'volunteer' }) });
    expect(response.status).toBe(403);
  });
});
