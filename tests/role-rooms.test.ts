import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { accessToken, fakeSupabase, portalCookie } from './helpers/fakeSupabase';

const state = vi.hoisted(() => ({ client: null as any, setSession: null as any }));
vi.mock('../lib/supabaseAdmin', () => ({ getSupabaseAdmin: () => state.client }));
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ auth: { setSession: (...args: unknown[]) => state.setSession(...args) } }) }));

import { GET as readModeration, PATCH as moderate } from '../app/api/admin/moderation/route';
import { POST as refresh } from '../app/api/portal/auth/refresh/route';
import { POST as reportMessage } from '../app/api/portal/rooms/[role]/reports/route';
import { GET as readRoom, POST as postRoom } from '../app/api/portal/rooms/[role]/route';
import { createAdminSession } from '../lib/adminSession';
import { ADMIN_ROOM_ACCESS_HEADER, ADMIN_ROOM_ACCESS_VALUE } from '../lib/roomAccess';

let db: ReturnType<typeof fakeSupabase>;
let ada: string;
let wale: string;
let run = 0;

const context = (role: string) => ({ params: Promise.resolve({ role }) });
const send = (cookie: string, url: string, body?: unknown, method = 'POST', headers: Record<string, string> = {}) =>
  new Request(`https://hmsi.test${url}`, { method, headers: { cookie, 'Content-Type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined });
const post = (token: string, content: string, role = 'volunteer') => postRoom(send(portalCookie(token), `/api/portal/rooms/${role}`, { content }), context(role));
const read = (token: string, role = 'volunteer') => readRoom(send(portalCookie(token), `/api/portal/rooms/${role}`, undefined, 'GET'), context(role));
const report = (token: string, messageId: string, role = 'volunteer', reason = 'Abusive') => reportMessage(send(portalCookie(token), `/api/portal/rooms/${role}/reports`, { messageId, reason }), context(role));
const adminCookie = () => `hmsi_admin_session=${createAdminSession('admin@x.test')}`;
const adminPatch = (body: unknown, headers = {}) => moderate(send(adminCookie(), '/api/admin/moderation', body, 'PATCH', headers));
const adminRoomHeaders = { [ADMIN_ROOM_ACCESS_HEADER]: ADMIN_ROOM_ACCESS_VALUE };
const adminRead = (role = 'volunteer') => readRoom(send(adminCookie(), `/api/portal/rooms/${role}`, undefined, 'GET', adminRoomHeaders), context(role));
const adminPost = (role: string, content: string) => postRoom(send(adminCookie(), `/api/portal/rooms/${role}`, { content }, 'POST', adminRoomHeaders), context(role));
const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const message = (id: string, extra = {}) => ({ id, room_role: 'volunteer', author_auth_user_id: 'auth-ada', author_name: 'Ada', content: `Message ${id}`, created_at: minutesAgo(5), ...extra });

beforeEach(() => {
  vi.stubEnv('HMSI_ADMIN_EMAIL', 'admin@x.test');
  vi.stubEnv('HMSI_ADMIN_PASSWORD', 'a-long-admin-password');
  vi.stubEnv('HMSI_ADMIN_SESSION_SECRET', 'admin-secret-admin-secret-admin-secret');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://supabase.test');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon');
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  run += 1;
  ada = accessToken(`ada-${run}`);
  wale = accessToken(`wale-${run}`);
  db = fakeSupabase({
    volunteer_applications: [{ id: 'v1', name: 'Ada', email: 'ada@x.test', status: 'approved', account_status: 'active', applicant_role: 'volunteer', auth_user_id: 'auth-ada' }],
    workers: [{ id: 'w1', name: 'Wale', email: 'wale@x.test', status: 'active', onboarding_status: 'completed', auth_user_id: 'auth-wale' }],
    hmsi_members: [], role_room_messages: [], role_room_message_reports: [],
  }, { [ada]: { id: 'auth-ada', email: 'ada@x.test' }, [wale]: { id: 'auth-wale', email: 'wale@x.test' } });
  state.client = db.client;
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

describe('posting limits', () => {
  it('allows three posts a minute, then asks the author to wait', async () => {
    for (const text of ['One', 'Two', 'Three']) expect((await post(ada, text)).status).toBe(201);
    expect((await post(ada, 'Four')).status).toBe(429);
    expect(db.tables.role_room_messages).toHaveLength(3);
  });

  it('allows thirty posts an hour and does not count older ones', async () => {
    db.tables.role_room_messages.push(...Array.from({ length: 29 }, (_, i) => message(`m${i}`)), ...Array.from({ length: 10 }, (_, i) => message(`old${i}`, { created_at: minutesAgo(61) })));
    expect((await post(ada, 'The thirtieth')).status).toBe(201);
    expect((await post(ada, 'The thirty-first')).status).toBe(429);
  });

  it('refuses a repeat within the hour, ignoring case and spacing', async () => {
    expect((await post(ada, 'Food drive at noon')).status).toBe(201);
    expect((await post(ada, '  food   DRIVE at noon ')).status).toBe(409);
  });

  it('counts each author separately', async () => {
    db.tables.role_room_messages.push(...['a', 'b', 'c'].map((id) => message(id, { created_at: minutesAgo(0) })));
    expect((await post(wale, 'Message a', 'worker')).status).toBe(201);
  });

  it('does not post when the limit cannot be checked', async () => {
    db.broken.add('role_room_messages');
    expect((await post(ada, 'Hello')).status).toBe(503);
  });
});

describe('room access', () => {
  it('needs a session with the matching role', async () => {
    expect((await read(accessToken('stranger'))).status).toBe(401);
    expect((await read(ada, 'worker')).status).toBe(403);
    expect((await post(ada, 'Hi', 'worker')).status).toBe(403);
    expect((await read(ada, 'board')).status).toBe(404);
  });

  it('allows a validated administrator to read and post in every role room as HMSI Admin', async () => {
    for (const role of ['volunteer', 'worker', 'member']) {
      expect((await adminRead(role)).status).toBe(200);
      expect((await adminPost(role, `Administrator update for ${role}`)).status).toBe(201);
    }
    expect(db.tables.role_room_messages).toHaveLength(3);
    expect(db.tables.role_room_messages.map((row) => row.room_role).sort()).toEqual(['member', 'volunteer', 'worker']);
    expect(db.tables.role_room_messages.every((row) => row.author_name === 'HMSI Admin' && row.author_auth_user_id === '00000000-0000-0000-0000-000000000000')).toBe(true);
  });

  it('does not accept a forged administrator session', async () => {
    const response = await readRoom(send('hmsi_admin_session=forged', '/api/portal/rooms/worker', undefined, 'GET'), context('worker'));
    expect(response.status).toBe(401);
  });

  it('does not fall back to a portal identity for an expired admin room session', async () => {
    const cookie = `hmsi_admin_session=forged; ${portalCookie(ada)}`;
    const readResponse = await readRoom(send(cookie, '/api/portal/rooms/volunteer', undefined, 'GET', adminRoomHeaders), context('volunteer'));
    expect(readResponse.status).toBe(401);
    const postResponse = await postRoom(send(cookie, '/api/portal/rooms/volunteer', { content: 'Must not be posted as a portal user' }, 'POST', adminRoomHeaders), context('volunteer'));
    expect(postResponse.status).toBe(401);
    expect(db.tables.role_room_messages).toHaveLength(0);
    // An ordinary portal request without the admin-room marker keeps its exact role check.
    expect((await read(ada)).status).toBe(200);
  });

  it('reuses a sign-in check for polling, for at most a minute', async () => {
    vi.useFakeTimers({ now: Date.now(), toFake: ['Date'] });
    for (let i = 0; i < 4; i += 1) expect((await read(ada)).status).toBe(200);
    expect(db.calls.getUser).toBe(1);
    vi.setSystemTime(Date.now() + 61_000);
    await read(ada);
    expect(db.calls.getUser).toBe(2);
  });

  it('never lets a banned volunteer post on a cached check, and ends their reads too', async () => {
    expect((await read(ada)).status).toBe(200);
    db.tables.volunteer_applications[0].account_status = 'banned';
    expect((await post(ada, 'Still here')).status).toBe(401);
    expect((await read(ada)).status).toBe(401);
  });

  it('does not keep a check past the access token\'s own expiry', async () => {
    vi.useFakeTimers({ now: Date.now(), toFake: ['Date'] });
    const short = accessToken(`short-${run}`, 10);
    db.users[short] = { id: 'auth-ada', email: 'ada@x.test' };
    expect((await read(short)).status).toBe(200);
    vi.setSystemTime(Date.now() + 11_000);
    delete db.users[short];
    expect((await read(short)).status).toBe(401);
  });
});

describe('session refresh', () => {
  const renew = () => refresh(send(portalCookie(ada), '/api/portal/auth/refresh'));

  it('keeps the session cookie when Supabase is down or limiting requests', async () => {
    for (const status of [undefined, 0, 429, 500, 503]) {
      state.setSession = async () => ({ data: { session: null, user: null }, error: { status, message: 'down' } });
      const response = await renew();
      expect(response.status).toBe(503);
      expect(response.headers.get('set-cookie')).toBeNull();
    }
  });

  it('keeps the session cookie when the profile lookup fails', async () => {
    state.setSession = async () => ({ data: { session: { access_token: 'new', refresh_token: 'new' }, user: { id: 'auth-ada', email: 'ada@x.test' } }, error: null });
    db.broken.add('volunteer_applications');
    const response = await renew();
    expect(response.status).toBe(503);
    expect(response.headers.get('set-cookie')).toBeNull();
  });

  it('signs the user out when Supabase rejects the refresh token', async () => {
    state.setSession = async () => ({ data: { session: null, user: null }, error: { status: 400, message: 'Invalid Refresh Token' } });
    const response = await renew();
    expect(response.status).toBe(401);
    expect(response.headers.get('set-cookie')).toContain('hmsi_portal_session=;');
  });
});

describe('reports and moderation', () => {
  beforeEach(() => { db.tables.role_room_messages.push(message('m1')); });

  it('records one report per person and keeps a copy of the message', async () => {
    expect((await report(ada, 'm1')).status).toBe(201);
    expect((await report(ada, 'm1')).status).toBe(200);
    expect(db.tables.role_room_message_reports).toHaveLength(1);
    expect(db.tables.role_room_message_reports[0]).toMatchObject({ message_content: 'Message m1', reporter_name: 'Ada', status: 'pending' });
  });

  it('refuses reports from people outside the room, or without a reason', async () => {
    expect((await report(wale, 'm1')).status).toBe(403);
    expect((await report(wale, 'm1', 'worker')).status).toBe(404);
    expect((await report(ada, 'm1', 'volunteer', 'x')).status).toBe(400);
  });

  it('uses moderation rather than user reports for administrators', async () => {
    const response = await reportMessage(send(adminCookie(), '/api/portal/rooms/volunteer/reports', { messageId: 'm1', reason: 'Admin review' }), context('volunteer'));
    expect(response.status).toBe(403);
    expect(db.tables.role_room_message_reports).toHaveLength(0);
  });

  it('only lets an administrator on this site moderate', async () => {
    const body = { action: 'remove_message', messageId: 'm1' };
    expect((await moderate(send(portalCookie(ada), '/api/admin/moderation', body, 'PATCH'))).status).toBe(401);
    expect((await readModeration(send(portalCookie(ada), '/api/admin/moderation', undefined, 'GET'))).status).toBe(401);
    expect((await adminPatch(body, { origin: 'https://evil.test' })).status).toBe(403);
    expect(db.tables.role_room_messages).toHaveLength(1);
  });

  it('removes a reported message and closes its reports', async () => {
    await report(ada, 'm1');
    expect((await adminPatch({ action: 'remove_message', messageId: 'm1' })).status).toBe(200);
    expect(db.tables.role_room_messages).toHaveLength(0);
    expect(db.tables.role_room_message_reports).toHaveLength(1);
    expect(db.tables.role_room_message_reports[0]).toMatchObject({ status: 'removed', reviewed_by: 'admin@x.test' });
  });

  it('removes an unreported message and records who did it', async () => {
    expect((await adminPatch({ action: 'remove_message', messageId: 'm1' })).status).toBe(200);
    expect(db.tables.role_room_messages).toHaveLength(0);
    expect(db.tables.role_room_message_reports[0]).toMatchObject({ message_content: 'Message m1', status: 'removed', reviewed_by: 'admin@x.test' });
    expect((await adminPatch({ action: 'remove_message', messageId: 'm1' })).status).toBe(200);
    expect((await adminPatch({ action: 'remove_message', messageId: 'never' })).status).toBe(404);
  });

  it('keeps the message when the removal cannot be recorded', async () => {
    db.broken.add('role_room_message_reports');
    expect((await adminPatch({ action: 'remove_message', messageId: 'm1' })).status).toBe(503);
    expect(db.tables.role_room_messages).toHaveLength(1);
    const response = await readModeration(send(`hmsi_admin_session=${createAdminSession('admin@x.test')}`, '/api/admin/moderation?room=volunteer', undefined, 'GET'));
    expect(await response.json()).toMatchObject({ messages: [{ id: 'm1' }], reports: [], setupWarning: expect.stringContaining('role_room_moderation_patch.sql') });
  });

  it('dismisses a report and leaves the message in the room', async () => {
    await report(ada, 'm1');
    const reportId = db.tables.role_room_message_reports[0].id;
    expect((await adminPatch({ action: 'dismiss_report', reportId })).status).toBe(200);
    expect((await adminPatch({ action: 'dismiss_report', reportId })).status).toBe(409);
    expect(db.tables.role_room_messages).toHaveLength(1);
  });
});
