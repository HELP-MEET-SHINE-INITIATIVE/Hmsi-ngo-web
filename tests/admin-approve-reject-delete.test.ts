import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeSupabase, type Row } from './helpers/fakeSupabase';
import { createAdminSession } from '../lib/adminSession';

const storageRemoved: string[] = [];
const sentEmails: Array<Record<string, unknown>> = [];
const galleryOrder: string[] = [];
let mockAdmin: any = null;

vi.mock('../lib/supabaseAdmin', () => ({
  getSupabaseAdmin: () => mockAdmin,
  getSupabaseStorageBucket: () => 'fundraiser-images',
  hasSupabaseConfig: () => Boolean(mockAdmin),
}));

vi.mock('../lib/approvedContacts', () => ({
  syncApprovedContact: vi.fn().mockResolvedValue(undefined),
  blockApprovedContact: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../lib/onboarding', () => ({
  createOnboardingInvitation: vi.fn().mockResolvedValue({ invitationId: 'inv-1', token: 'tok-1' }),
}));

vi.mock('../lib/hmsiNotifications', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/hmsiNotifications')>();
  return {
    ...actual,
    sendHmsiNotification: vi.fn(async (payload: Record<string, unknown>) => {
      sentEmails.push(payload);
      return { sent: true };
    }),
    workerWelcomeTemplate: () => ({ html: '<p>Welcome</p>', text: 'Welcome' }),
  };
});

vi.mock('../lib/newsletterAccess', () => ({
  getNewsletterViewerPayload: () => ({ email: 'admin@hmsi.org.ng', role: 'admin' }),
  getNewsletterViewer: vi.fn(async () => ({ email: 'admin@hmsi.org.ng', role: 'admin' })),
}));

const ORIGIN = 'https://www.hmsi.org.ng';
let adminCookie = '';

function makeDb(tables: Record<string, Row[]>) {
  const db = fakeSupabase(tables);
  const baseFrom = db.client.from;
  db.client.from = (name: string) => {
    const query = baseFrom(name);
    const originalNot = (column: string, operator: string, value: unknown) => {
      if (operator === 'in' && typeof value === 'string') {
        const items = value
          .replace(/^\(|\)$/g, '')
          .split(',')
          .map((item) => item.trim().replace(/^"|"$/g, ''));
        return query.neq(column, items[0] ?? '__none__');
      }
      return query;
    };
    query.not = originalNot;
    query.upsert = (row: Row) => {
      if (db.broken.has(name)) return Promise.resolve({ data: null, error: { message: `${name} is unavailable`, code: '42P01' } });
      const table = (tables[name] ||= []);
      table.push({ ...row });
      return Promise.resolve({ data: row, error: null });
    };
    const origUpdate = query.update;
    query.update = (values: Row) => {
      if (name === 'outreach_gallery_images' && values.is_deleted === true) galleryOrder.push('db_soft_delete');
      return origUpdate(values);
    };
    return query;
  };
  db.client.storage = {
    from: () => ({
      remove: async (paths: string[]) => {
        galleryOrder.push('storage_remove');
        storageRemoved.push(...paths);
        return { error: null };
      },
    }),
  };
  return db;
}

function req(url: string, init: RequestInit & { sameOrigin?: boolean } = {}) {
  const headers = new Headers(init.headers);
  headers.set('cookie', adminCookie);
  headers.set('origin', init.sameOrigin === false ? 'https://evil.example' : ORIGIN);
  if (init.body && !headers.has('content-type')) headers.set('content-type', 'application/json');
  return new Request(url, { ...init, headers });
}

beforeEach(() => {
  vi.stubEnv('HMSI_ADMIN_EMAIL', 'admin@hmsi.org.ng');
  vi.stubEnv('HMSI_ADMIN_PASSWORD', 'test-password-123');
  vi.stubEnv('HMSI_ADMIN_SESSION_SECRET', 'test-secret-for-vitest-only');
  adminCookie = `hmsi_admin_session=${createAdminSession('admin@hmsi.org.ng')}`;
  storageRemoved.length = 0;
  sentEmails.length = 0;
  galleryOrder.length = 0;
  mockAdmin = null;
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('Opportunity applications approve/reject/delete', () => {
  it('approves pending once, blocks cross-origin and re-review, and refuses deleting approved records', async () => {
    const db = makeDb({
      opportunity_applications: [
        { id: 'app-1', opportunity_id: 'opp-1', applicant_name: 'Ada', applicant_email: 'ada@example.com', applicant_role: 'volunteer', status: 'pending' },
        { id: 'app-2', opportunity_id: 'opp-1', applicant_name: 'Obi', applicant_email: 'obi@example.com', applicant_role: 'worker', status: 'rejected' },
      ],
    });
    mockAdmin = db.client;
    const { PATCH, DELETE } = await import('../app/api/admin/opportunity-applications/[id]/route');

    const cross = await PATCH(req(`${ORIGIN}/api/admin/opportunity-applications/app-1`, { method: 'PATCH', sameOrigin: false, body: JSON.stringify({ status: 'approved' }) }), { params: Promise.resolve({ id: 'app-1' }) });
    expect(cross.status).toBe(403);
    expect(cross.headers.get('cache-control')).toBe('no-store');

    const badJson = await PATCH(req(`${ORIGIN}/api/admin/opportunity-applications/app-1`, { method: 'PATCH', body: '{not-json' }), { params: Promise.resolve({ id: 'app-1' }) });
    expect(badJson.status).toBe(400);

    const approve = await PATCH(req(`${ORIGIN}/api/admin/opportunity-applications/app-1`, { method: 'PATCH', body: JSON.stringify({ status: 'approved' }) }), { params: Promise.resolve({ id: 'app-1' }) });
    expect(approve.status).toBe(200);
    const approveJson = await approve.json();
    expect(approveJson.application.status).toBe('approved');
    expect(approveJson.application.reviewed_by).toBe('admin@hmsi.org.ng');
    expect(approveJson.notification.sent).toBe(true);
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].to).toEqual(['ada@example.com']);
    expect(approve.headers.get('cache-control')).toBe('no-store');

    const reReject = await PATCH(req(`${ORIGIN}/api/admin/opportunity-applications/app-1`, { method: 'PATCH', body: JSON.stringify({ status: 'rejected' }) }), { params: Promise.resolve({ id: 'app-1' }) });
    expect(reReject.status).toBe(409);

    const delApproved = await DELETE(req(`${ORIGIN}/api/admin/opportunity-applications/app-1`, { method: 'DELETE' }), { params: Promise.resolve({ id: 'app-1' }) });
    expect(delApproved.status).toBe(409);

    const delRejected = await DELETE(req(`${ORIGIN}/api/admin/opportunity-applications/app-2`, { method: 'DELETE' }), { params: Promise.resolve({ id: 'app-2' }) });
    expect(delRejected.status).toBe(200);
    expect((await delRejected.json()).archived).toBe(true);
    expect(db.tables.archived_applications).toHaveLength(1);
    expect(db.tables.archived_applications[0].source_id).toBe('app-2');
    expect(db.tables.admin_action_events.map((event) => event.action)).toEqual(['approved', 'deleted']);
    expect(db.tables.opportunity_applications.map((row) => row.id)).toEqual(['app-1']);

    const delMissing = await DELETE(req(`${ORIGIN}/api/admin/opportunity-applications/missing`, { method: 'DELETE' }), { params: Promise.resolve({ id: 'missing' }) });
    expect(delMissing.status).toBe(404);
  });

  it('rejects pending with optional reviewer note and notifies applicant', async () => {
    const db = makeDb({
      opportunities: [{ id: 'opp-1', title: 'Youth Mentorship', status: 'open' }],
      opportunity_applications: [
        { id: 'app-9', opportunity_id: 'opp-1', applicant_name: 'Chidi', applicant_email: 'chidi@example.com', applicant_role: 'volunteer', status: 'pending' },
      ],
    });
    mockAdmin = db.client;
    const { PATCH } = await import('../app/api/admin/opportunity-applications/[id]/route');
    const res = await PATCH(req(`${ORIGIN}/api/admin/opportunity-applications/app-9`, { method: 'PATCH', body: JSON.stringify({ status: 'rejected', reason: 'Positions filled for December.' }) }), { params: Promise.resolve({ id: 'app-9' }) });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.application.rejection_reason).toBe('Positions filled for December.');
    expect(sentEmails).toHaveLength(1);
    expect(String(sentEmails[0].text)).toContain('Positions filled for December.');
    expect(String(sentEmails[0].text)).toContain('Youth Mentorship');
  });

  it('archives the full record, and deletes nothing when the archive copy cannot be saved', async () => {
    const db = makeDb({
      opportunity_applications: [
        { id: 'app-3', opportunity_id: 'opp-1', applicant_name: 'Ngozi', applicant_email: 'ngozi@example.com', applicant_role: 'volunteer', status: 'rejected', rejection_reason: 'Role filled.' },
      ],
      volunteer_applications: [
        { id: 'vol-3', name: 'Tunde', email: 'tunde@example.com', applicant_role: 'volunteer', status: 'rejected', account_status: 'active', message: 'I can help at weekends.' },
      ],
    });
    db.broken.add('archived_applications');
    mockAdmin = db.client;
    const opportunityRoute = await import('../app/api/admin/opportunity-applications/[id]/route');
    const volunteerRoute = await import('../app/api/admin/volunteers/[id]/route');
    const deleteBoth = () => Promise.all([
      opportunityRoute.DELETE(req(`${ORIGIN}/api/admin/opportunity-applications/app-3`, { method: 'DELETE' }), { params: Promise.resolve({ id: 'app-3' }) }),
      volunteerRoute.DELETE(req(`${ORIGIN}/api/admin/volunteers/vol-3`, { method: 'DELETE' }), { params: Promise.resolve({ id: 'vol-3' }) }),
    ]);

    for (const res of await deleteBoth()) {
      expect(res.status).toBe(503);
      expect((await res.json()).error).toContain('nothing was deleted');
    }
    expect(db.tables.opportunity_applications).toHaveLength(1);
    expect(db.tables.volunteer_applications).toHaveLength(1);
    expect(db.tables.admin_action_events ?? []).toHaveLength(0);

    db.broken.delete('archived_applications');
    for (const res of await deleteBoth()) expect(res.status).toBe(200);
    expect(db.tables.opportunity_applications).toHaveLength(0);
    expect(db.tables.volunteer_applications).toHaveLength(0);
    const snapshots = Object.fromEntries(db.tables.archived_applications.map((row) => [row.source_id, row.snapshot]));
    expect(snapshots['app-3'].rejection_reason).toBe('Role filled.');
    expect(snapshots['vol-3'].message).toBe('I can help at weekends.');
  });

  it('soft-deletes gallery DB row before removing storage object', async () => {
    const db = makeDb({
      outreach_gallery_images: [
        { id: 'img-1', story_id: 'story-1', storage_path: 'outreach-gallery/story-1/photo.webp', is_deleted: false },
      ],
    });
    mockAdmin = db.client;
    const { DELETE } = await import('../app/api/admin/gallery/route');
    const res = await DELETE(req(`${ORIGIN}/api/admin/gallery`, { method: 'DELETE', body: JSON.stringify({ imageId: 'img-1' }) }));
    expect(res.status).toBe(200);
    expect(galleryOrder).toEqual(['db_soft_delete', 'storage_remove']);
    expect(db.tables.outreach_gallery_images[0].is_deleted).toBe(true);
    expect(storageRemoved).toEqual(['outreach-gallery/story-1/photo.webp']);
  });
});

describe('Opportunities create/close/delete', () => {
  it('validates origin and image scheme, updates status, and deletes with image cleanup', async () => {
    const db = makeDb({
      opportunities: [
        { id: 'opp-1', title: 'Community Clinic', status: 'open', image_path: 'publisher-images/opp-1.jpg' },
      ],
    });
    mockAdmin = db.client;
    const { POST } = await import('../app/api/admin/opportunities/route');
    const { PATCH, DELETE } = await import('../app/api/admin/opportunities/[id]/route');

    const badUrl = await POST(req(`${ORIGIN}/api/admin/opportunities`, {
      method: 'POST',
      body: JSON.stringify({
        title: 'Clinic Drive',
        description: 'Help run a weekend outreach clinic.',
        audience: 'volunteer',
        location: 'Benin City',
        startsAt: '2026-12-30T09:00:00Z',
        image_url: 'javascript:alert(1)',
      }),
    }));
    expect(badUrl.status).toBe(400);

    const close = await PATCH(req(`${ORIGIN}/api/admin/opportunities/opp-1`, { method: 'PATCH', body: JSON.stringify({ status: 'closed' }) }), { params: Promise.resolve({ id: 'opp-1' }) });
    expect(close.status).toBe(200);
    expect((await close.json()).opportunity.status).toBe('closed');

    const del = await DELETE(req(`${ORIGIN}/api/admin/opportunities/opp-1`, { method: 'DELETE' }), { params: Promise.resolve({ id: 'opp-1' }) });
    expect(del.status).toBe(200);
    expect(storageRemoved).toEqual(['publisher-images/opp-1.jpg']);
    expect(db.tables.opportunities).toHaveLength(0);
  });
});

describe('Volunteers, fundraisers, sponsorships, and assignments guards', () => {
  it('prevents re-reviewing and deleting approved volunteer applications', async () => {
    const db = makeDb({
      volunteer_applications: [
        { id: 'vol-1', name: 'Grace', email: 'grace@example.com', applicant_role: 'volunteer', status: 'approved', account_status: 'active' },
        { id: 'vol-2', name: 'Paul', email: 'paul@example.com', applicant_role: 'volunteer', status: 'rejected', account_status: 'active' },
      ],
    });
    mockAdmin = db.client;
    const { PATCH, DELETE } = await import('../app/api/admin/volunteers/[id]/route');

    const reReject = await PATCH(req(`${ORIGIN}/api/admin/volunteers/vol-1`, { method: 'PATCH', body: JSON.stringify({ status: 'rejected' }) }), { params: Promise.resolve({ id: 'vol-1' }) });
    expect(reReject.status).toBe(409);

    const delApproved = await DELETE(req(`${ORIGIN}/api/admin/volunteers/vol-1`, { method: 'DELETE' }), { params: Promise.resolve({ id: 'vol-1' }) });
    expect(delApproved.status).toBe(409);

    const delRejected = await DELETE(req(`${ORIGIN}/api/admin/volunteers/vol-2`, { method: 'DELETE' }), { params: Promise.resolve({ id: 'vol-2' }) });
    expect(delRejected.status).toBe(200);
  });

  it('keeps fundraiser reject non-destructive and leaves permanent removal on DELETE', async () => {
    const db = makeDb({
      fundraisers: [
        { id: 'fund-1', title: 'Medical Relief', status: 'pending', image_path: 'fundraiser-images/fund-1.jpg' },
      ],
    });
    mockAdmin = db.client;
    const { PATCH, DELETE } = await import('../app/api/admin/fundraisers/[id]/route');

    const reject = await PATCH(req(`${ORIGIN}/api/admin/fundraisers/fund-1`, { method: 'PATCH', body: JSON.stringify({ status: 'rejected' }) }), { params: Promise.resolve({ id: 'fund-1' }) });
    expect(reject.status).toBe(200);
    expect(db.tables.fundraisers).toHaveLength(1);
    expect(db.tables.fundraisers[0].status).toBe('rejected');
    expect(storageRemoved).toHaveLength(0);

    const del = await DELETE(req(`${ORIGIN}/api/admin/fundraisers/fund-1`, { method: 'DELETE' }), { params: Promise.resolve({ id: 'fund-1' }) });
    expect(del.status).toBe(200);
    expect(db.tables.fundraisers).toHaveLength(0);
    expect(storageRemoved).toEqual(['fundraiser-images/fund-1.jpg']);
  });

  it('hardens sponsorship review dates, transitions, and paid/active delete protection', async () => {
    const db = makeDb({
      sponsorship_requests: [
        { id: 'sp-1', status: 'paid' },
        { id: 'sp-2', status: 'rejected' },
        { id: 'sp-3', status: 'expired', payment_reference: 'ref-sp-3', paid_at: '2026-11-01T09:00:00Z' },
        { id: 'sp-4', status: 'expired', payment_reference: null, paid_at: null },
      ],
    });
    mockAdmin = db.client;
    const { PATCH, DELETE } = await import('../app/api/admin/sponsorships/route');

    const cross = await PATCH(req(`${ORIGIN}/api/admin/sponsorships`, { method: 'PATCH', sameOrigin: false, body: JSON.stringify({ id: 'sp-1', status: 'active' }) }));
    expect(cross.status).toBe(403);

    const badDate = await PATCH(req(`${ORIGIN}/api/admin/sponsorships`, { method: 'PATCH', body: JSON.stringify({ id: 'sp-1', status: 'active', starts_at: 'not-a-date' }) }));
    expect(badDate.status).toBe(400);

    const badTransition = await PATCH(req(`${ORIGIN}/api/admin/sponsorships`, { method: 'PATCH', body: JSON.stringify({ id: 'sp-1', status: 'rejected' }) }));
    expect(badTransition.status).toBe(409);

    const delPaid = await DELETE(req(`${ORIGIN}/api/admin/sponsorships`, { method: 'DELETE', body: JSON.stringify({ id: 'sp-1' }) }));
    expect(delPaid.status).toBe(409);

    const delExpiredPaid = await DELETE(req(`${ORIGIN}/api/admin/sponsorships`, { method: 'DELETE', body: JSON.stringify({ id: 'sp-3' }) }));
    expect(delExpiredPaid.status).toBe(409);
    expect(db.tables.sponsorship_requests.some((row) => row.id === 'sp-3')).toBe(true);

    const delExpiredUnpaid = await DELETE(req(`${ORIGIN}/api/admin/sponsorships`, { method: 'DELETE', body: JSON.stringify({ id: 'sp-4' }) }));
    expect(delExpiredUnpaid.status).toBe(200);

    const delRejected = await DELETE(req(`${ORIGIN}/api/admin/sponsorships`, { method: 'DELETE', body: JSON.stringify({ id: 'sp-2' }) }));
    expect(delRejected.status).toBe(200);
  });

  it('returns 404 when deleting missing assignments or volunteer assignments, and rejects cross-origin enrollment/gallery mutations', async () => {
    mockAdmin = makeDb({ work_assignments: [], volunteer_assignments: [] }).client;
    const { DELETE: deleteAssignment } = await import('../app/api/admin/assignments/route');
    const { DELETE: deleteVolAssignment } = await import('../app/api/admin/volunteer-assignments/route');
    const { PATCH: patchEnrollment } = await import('../app/api/admin/school/enrollment-requests/route');
    const { DELETE: deleteGallery } = await import('../app/api/admin/gallery/route');

    const aRes = await deleteAssignment(req(`${ORIGIN}/api/admin/assignments`, { method: 'DELETE', body: JSON.stringify({ id: 'missing-id' }) }));
    expect(aRes.status).toBe(404);

    const vRes = await deleteVolAssignment(req(`${ORIGIN}/api/admin/volunteer-assignments`, { method: 'DELETE', body: JSON.stringify({ id: '00000000-0000-4000-8000-000000000001' }) }));
    expect(vRes.status).toBe(404);

    const eRes = await patchEnrollment(req(`${ORIGIN}/api/admin/school/enrollment-requests`, { method: 'PATCH', sameOrigin: false, body: JSON.stringify({ id: 'req-1', action: 'approve' }) }));
    expect(eRes.status).toBe(403);
    expect(eRes.headers.get('cache-control')).toBe('no-store');

    const gRes = await deleteGallery(req(`${ORIGIN}/api/admin/gallery`, { method: 'DELETE', sameOrigin: false, body: JSON.stringify({ imageId: 'img-1' }) }));
    expect(gRes.status).toBe(403);
    expect(gRes.headers.get('cache-control')).toBe('no-store');
  });
});
