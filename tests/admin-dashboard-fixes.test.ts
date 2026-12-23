import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeSupabase } from './helpers/fakeSupabase';

const mocks = vi.hoisted(() => ({
  supabase: null as unknown,
  syncApprovedContact: vi.fn(async () => undefined),
  blockApprovedContact: vi.fn(async () => undefined),
}));

vi.mock('../lib/supabaseAdmin', () => ({
  getSupabaseAdmin: () => mocks.supabase,
  getSupabaseStorageBucket: () => 'test-bucket',
}));

vi.mock('../lib/approvedContacts', () => ({
  syncApprovedContact: mocks.syncApprovedContact,
  blockApprovedContact: mocks.blockApprovedContact,
}));

import { createAdminSession } from '../lib/adminSession';
import { formatNigeriaDateTime, localInputToIso, toLocalDateTimeInput } from '../lib/volunteerAssignments';
import { assignmentEmail } from '../lib/portalEmail';
import { memberTaskTemplate, volunteerAssignmentTemplate } from '../lib/hmsiNotifications';
import { GET as getOverview } from '../app/api/admin/overview/route';
import { PATCH as patchModeration } from '../app/api/admin/moderation/route';
import { POST as postAssignment, PATCH as patchAssignment } from '../app/api/admin/assignments/route';
import { POST as postWorker } from '../app/api/admin/workers/route';
import { PATCH as patchWorker } from '../app/api/admin/workers/[id]/route';
import { PATCH as patchFundraiser, DELETE as deleteFundraiser } from '../app/api/admin/fundraisers/[id]/route';

function adminReq(path: string, init: { method?: string; body?: unknown; rawBody?: string; origin?: string } = {}) {
  const headers = new Headers({
    cookie: `hmsi_admin_session=${createAdminSession('admin@hmsi.test')}`,
    origin: init.origin || 'https://hmsi.test',
  });
  let body: string | undefined;
  if (init.rawBody !== undefined) {
    headers.set('content-type', 'application/json');
    body = init.rawBody;
  } else if (init.body !== undefined) {
    headers.set('content-type', 'application/json');
    body = JSON.stringify(init.body);
  }
  return new Request(`https://hmsi.test${path}`, { method: init.method || 'POST', headers, body });
}

describe('admin dashboard fixes', () => {
  beforeEach(() => {
    vi.stubEnv('HMSI_ADMIN_EMAIL', 'admin@hmsi.test');
    vi.stubEnv('HMSI_ADMIN_PASSWORD', 'a-long-admin-password');
    vi.stubEnv('HMSI_ADMIN_SESSION_SECRET', 'test-secret-for-admin-dashboard-fixes');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocks.syncApprovedContact.mockClear();
    mocks.blockApprovedContact.mockClear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('formats due dates in Africa/Lagos time instead of raw ISO strings', () => {
    const iso = '2026-12-25T09:00:00.000Z';
    expect(formatNigeriaDateTime(iso)).toContain('10:00');
    expect(formatNigeriaDateTime(iso)).toContain('WAT');
    expect(localInputToIso('')).toBeNull();
    expect(localInputToIso('not-a-date')).toBe('not-a-date');
    expect(toLocalDateTimeInput('not-a-date')).toBe('');

    const roundTrip = toLocalDateTimeInput(iso);
    expect(roundTrip).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    expect(localInputToIso(roundTrip)).toBe(iso);

    const workerMail = assignmentEmail({
      workerName: 'Ada',
      assignmentTitle: 'Field check',
      assignmentDescription: 'Verify clinic supply delivery.',
      dueAt: iso,
      memberNumber: 'HMSI-001',
      activated: true,
    });
    expect(workerMail.text).not.toContain(iso);
    expect(workerMail.text).toContain('WAT');
    expect(workerMail.html).not.toContain(iso);

    const volunteerMail = volunteerAssignmentTemplate({ name: 'Ada', title: 'Outreach', priority: 'high', dueAt: iso, dashboardUrl: 'https://www.hmsi.org.ng/dashboard' });
    expect(volunteerMail.text).toContain('10:00');
    expect(volunteerMail.text).toContain('WAT');

    const memberMail = memberTaskTemplate({ name: 'Ada', title: 'Share brief', priority: 'low', dueAt: iso, dashboardUrl: 'https://www.hmsi.org.ng/portal/my-tasks' });
    expect(memberMail.text).toContain('10:00');
    expect(memberMail.text).toContain('WAT');
  });

  it('preserves dismissed report history and keeps pending reports unchanged if deletion fails', async () => {
    const db = fakeSupabase({
      role_room_messages: [{ id: 'm1', room_role: 'volunteer', author_auth_user_id: 'u1', author_name: 'Ada', content: 'Hi', created_at: '2026-12-01T10:00:00Z' }],
      role_room_message_reports: [{ id: 'r1', message_id: 'm1', status: 'dismissed', reviewed_by: 'other@hmsi.test' }],
    });
    mocks.supabase = db.client;

    const removed = await patchModeration(adminReq('/api/admin/moderation', { method: 'PATCH', body: { action: 'remove_message', messageId: 'm1' } }));
    expect(removed.status).toBe(200);
    expect(removed.headers.get('cache-control')).toBe('no-store');
    expect(db.tables.role_room_messages).toHaveLength(0);
    expect(db.tables.role_room_message_reports.find((row) => row.id === 'r1')?.status).toBe('dismissed');
    expect(db.tables.role_room_message_reports.find((row) => row.status === 'removed')?.reporter_name).toBe('HMSI Admin');

    // Simulate delete failure on a pending-reported message
    db.tables.role_room_messages.push({ id: 'm2', room_role: 'volunteer', author_auth_user_id: 'u2', author_name: 'Bola', content: 'Text', created_at: '2026-12-02T10:00:00Z' });
    db.tables.role_room_message_reports.push({ id: 'r2', message_id: 'm2', status: 'pending' });
    const origFrom = db.client.from;
    mocks.supabase = {
      ...db.client,
      from: (table: string) => {
        const q = origFrom(table);
        if (table === 'role_room_messages') {
          q.delete = () => ({ eq: async () => ({ error: { message: 'delete boom' } }) });
        }
        return q;
      },
    };
    const failed = await patchModeration(adminReq('/api/admin/moderation', { method: 'PATCH', body: { action: 'remove_message', messageId: 'm2' } }));
    expect(failed.status).toBe(503);
    expect(db.tables.role_room_message_reports.find((row) => row.id === 'r2')?.status).toBe('pending');
  });

  it('returns 400 instead of 500 for invalid dueAt on assignments POST and PATCH', async () => {
    mocks.supabase = fakeSupabase({}).client;

    const create = await postAssignment(adminReq('/api/admin/assignments', {
      method: 'POST',
      body: { title: 'T', description: 'D', kind: 'job', workerId: 'w1', dueAt: 'not-a-date' },
    }));
    expect(create.status).toBe(400);
    expect(create.headers.get('cache-control')).toBe('no-store');

    const update = await patchAssignment(adminReq('/api/admin/assignments', {
      method: 'PATCH',
      body: { id: 'a1', title: 'T', description: 'D', kind: 'job', status: 'assigned', workerId: 'w1', dueAt: 'invalid' },
    }));
    expect(update.status).toBe(400);
    expect(update.headers.get('cache-control')).toBe('no-store');
  });

  it('hardens workers POST validation, origin check, and duplicate 409 response', async () => {
    const db = fakeSupabase({ workers: [] });
    mocks.supabase = db.client;

    expect((await postWorker(adminReq('/api/admin/workers', { origin: 'https://evil.test', body: { name: 'A', email: 'a@b.co', phone: '1' } }))).status).toBe(403);
    expect((await postWorker(adminReq('/api/admin/workers', { rawBody: '{bad' }))).status).toBe(400);
    expect((await postWorker(adminReq('/api/admin/workers', { body: { name: 'A', email: 'not-an-email', phone: '123' } }))).status).toBe(400);

    const origFrom = db.client.from;
    mocks.supabase = {
      ...db.client,
      from: (table: string) => {
        const q = origFrom(table);
        if (table === 'workers') {
          q.insert = () => ({ select: () => ({ single: async () => ({ data: null, error: { code: '23505', message: 'duplicate' } }) }) });
        }
        return q;
      },
    };
    const dup = await postWorker(adminReq('/api/admin/workers', { body: { name: 'Ada', email: 'ada@hmsi.org.ng', phone: '0800' } }));
    expect(dup.status).toBe(409);
    expect(dup.headers.get('cache-control')).toBe('no-store');
  });

  it('hardens workers/[id] PATCH with origin check, 404, and contact sync/block', async () => {
    const db = fakeSupabase({ workers: [{ id: 'w1', name: 'Ada', email: 'ada@hmsi.org.ng', phone: '0800', role: 'worker', status: 'active' }] });
    mocks.supabase = db.client;

    expect((await patchWorker(adminReq('/api/admin/workers/w1', { method: 'PATCH', origin: 'https://evil.test', body: { status: 'inactive' } }), { params: Promise.resolve({ id: 'w1' }) })).status).toBe(403);
    expect((await patchWorker(adminReq('/api/admin/workers/w1', { method: 'PATCH', rawBody: '{bad' }), { params: Promise.resolve({ id: 'w1' }) })).status).toBe(400);
    expect((await patchWorker(adminReq('/api/admin/workers/missing', { method: 'PATCH', body: { status: 'inactive' } }), { params: Promise.resolve({ id: 'missing' }) })).status).toBe(404);

    const banned = await patchWorker(adminReq('/api/admin/workers/w1', { method: 'PATCH', body: { status: 'inactive' } }), { params: Promise.resolve({ id: 'w1' }) });
    expect(banned.status).toBe(200);
    expect(banned.headers.get('cache-control')).toBe('no-store');
    expect(mocks.blockApprovedContact).toHaveBeenCalledWith(db.client, 'worker', 'ada@hmsi.org.ng');

    const restored = await patchWorker(adminReq('/api/admin/workers/w1', { method: 'PATCH', body: { status: 'active' } }), { params: Promise.resolve({ id: 'w1' }) });
    expect(restored.status).toBe(200);
    expect(mocks.syncApprovedContact).toHaveBeenCalledTimes(1);
  });

  it('hardens fundraisers/[id] against cross-origin mutations, unsafe image URLs, and raw delete errors', async () => {
    const db = fakeSupabase({ fundraisers: [{ id: 'f1', title: 'Relief fund', image_path: null, image_url: '/images/outreach-1.png' }] });
    mocks.supabase = db.client;

    expect((await patchFundraiser(adminReq('/api/admin/fundraisers/f1', { method: 'PATCH', origin: 'https://evil.test', body: { title: 'Updated' } }), { params: Promise.resolve({ id: 'f1' }) })).status).toBe(403);
    expect((await deleteFundraiser(adminReq('/api/admin/fundraisers/f1', { method: 'DELETE', origin: 'https://evil.test' }), { params: Promise.resolve({ id: 'f1' }) })).status).toBe(403);

    const jsUrl = await patchFundraiser(adminReq('/api/admin/fundraisers/f1', { method: 'PATCH', body: { imageUrl: 'javascript:alert(1)' } }), { params: Promise.resolve({ id: 'f1' }) });
    expect(jsUrl.status).toBe(400);
    expect(jsUrl.headers.get('cache-control')).toBe('no-store');

    const protocolRel = await patchFundraiser(adminReq('/api/admin/fundraisers/f1', { method: 'PATCH', body: { imageUrl: '//evil.test/x.png' } }), { params: Promise.resolve({ id: 'f1' }) });
    expect(protocolRel.status).toBe(400);

    mocks.supabase = fakeSupabase({}, {}, new Set(['fundraisers'])).client;
    const delFail = await deleteFundraiser(adminReq('/api/admin/fundraisers/f1', { method: 'DELETE' }), { params: Promise.resolve({ id: 'f1' }) });
    expect(delFail.status).toBe(500);
    const body = await delFail.json();
    expect(body.error).not.toContain('unavailable');
  });

  it('sets no-store, hides raw DB errors, and falls back when applicant_role is absent on overview', async () => {
    const db = fakeSupabase({
      fundraisers: [],
      volunteer_applications: [{ id: 'v1', name: 'Ada', status: 'pending', applicant_role: 'volunteer' }],
      workers: [],
      work_assignments: [],
    });
    const origFrom = db.client.from;
    mocks.supabase = {
      ...db.client,
      from: (table: string) => {
        const q = origFrom(table);
        if (table === 'volunteer_applications') {
          const origSelect = q.select;
          q.select = (cols?: string) => {
            if (cols?.includes('applicant_role')) {
              return { order: async () => ({ data: null, error: { message: 'column applicant_role does not exist' } }) };
            }
            return origSelect(cols);
          };
        }
        return q;
      },
    };
    const res = await getOverview(adminReq('/api/admin/overview', { method: 'GET' }));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const data = await res.json();
    expect(data.volunteers).toHaveLength(1);
    expect(data.migrationWarnings.some((w: string) => w.includes('applicant roles'))).toBe(true);

    mocks.supabase = fakeSupabase({}, {}, new Set(['workers'])).client;
    const errRes = await getOverview(adminReq('/api/admin/overview', { method: 'GET' }));
    expect(errRes.status).toBe(503);
    expect(errRes.headers.get('cache-control')).toBe('no-store');
    const errBody = await errRes.json();
    expect(errBody.error).not.toContain('workers is unavailable');
  });
});
