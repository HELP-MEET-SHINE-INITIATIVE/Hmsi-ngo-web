import { beforeEach, describe, expect, it, vi } from 'vitest';
import { accessToken, fakeSupabase, portalCookie } from './helpers/fakeSupabase';

const state = vi.hoisted(() => ({ client: null as any }));
vi.mock('../lib/supabaseAdmin', () => ({ getSupabaseAdmin: () => state.client }));

import { createMemberSession } from '../lib/memberSession';
import { getMessageViewer } from '../lib/messageAccess';
import { getNewsletterViewer } from '../lib/newsletterAccess';

const token = { volunteer: accessToken('volunteer'), other: accessToken('other'), worker: accessToken('worker') };
let db: ReturnType<typeof fakeSupabase>;

const request = (cookie?: string) => new Request('https://hmsi.test/api/newsletter', { headers: cookie ? { cookie } : {} });
const card = (id: string, role: 'worker' | 'volunteer' | 'member', email: string) => `hmsi_member_session=${createMemberSession(id, role, email)}`;
const asVolunteer = (cookie?: string, email = 'ada@x.test') => getNewsletterViewer(request(cookie), db.client, { email, role: 'volunteer' });
const asWorker = (cookie?: string, email = 'wale@x.test') => getMessageViewer(request(cookie), db.client, { email, role: 'worker' });

beforeEach(() => {
  vi.stubEnv('WORKER_SESSION_SECRET', 'test-secret-test-secret-test-secret');
  db = fakeSupabase({
    volunteer_applications: [
      { id: 'v1', name: 'Ada', email: 'ada@x.test', status: 'approved', account_status: 'active', applicant_role: 'volunteer', auth_user_id: 'auth-ada' },
      { id: 'v2', name: 'Obi', email: 'obi@x.test', status: 'approved', account_status: 'active', applicant_role: 'volunteer', auth_user_id: 'auth-obi' },
    ],
    workers: [{ id: 'w1', name: 'Wale', email: 'wale@x.test', status: 'active', onboarding_status: 'completed', auth_user_id: 'auth-wale' }],
    hmsi_members: [],
  }, {
    [token.volunteer]: { id: 'auth-ada', email: 'ada@x.test' },
    [token.other]: { id: 'auth-obi', email: 'obi@x.test' },
    [token.worker]: { id: 'auth-wale', email: 'wale@x.test' },
  });
  state.client = db.client;
});

describe('volunteer access to newsletters, stories and news', () => {
  it('refuses an approved volunteer email sent without a session', async () => {
    expect(await asVolunteer()).toBeNull();
  });

  it('refuses one volunteer using another volunteer\'s email', async () => {
    expect(await asVolunteer(portalCookie(token.other))).toBeNull();
    expect(await asVolunteer(card('v2', 'volunteer', 'obi@x.test'))).toBeNull();
  });

  it('refuses wildcard emails', async () => {
    expect(await asVolunteer(undefined, '%')).toBeNull();
    expect(await asVolunteer(portalCookie(token.volunteer), '%')).toBeNull();
    expect(await asVolunteer(portalCookie(token.volunteer), 'ada@x_test')).toBeNull();
  });

  it('refuses a session for another role, a forged card and an unknown token', async () => {
    expect(await asVolunteer(card('v1', 'member', 'ada@x.test'))).toBeNull();
    expect(await asVolunteer(`${card('v1', 'volunteer', 'ada@x.test').split('.')[0]}.forged`)).toBeNull();
    expect(await asVolunteer(portalCookie(accessToken('stranger')))).toBeNull();
  });

  it('accepts the volunteer\'s own portal or ID-card session', async () => {
    const ada = { email: 'ada@x.test', name: 'Ada', role: 'volunteer' };
    expect(await asVolunteer(portalCookie(token.volunteer))).toEqual(ada);
    expect(await asVolunteer(card('v1', 'volunteer', 'ada@x.test'), 'ADA@x.test ')).toEqual(ada);
  });

  it('refuses a banned volunteer whose ID-card session is still valid', async () => {
    db.tables.volunteer_applications[0].account_status = 'banned';
    expect(await asVolunteer(card('v1', 'volunteer', 'ada@x.test'))).toBeNull();
  });
});

describe('worker access to contact messages', () => {
  it('refuses an active worker email sent without that worker\'s session', async () => {
    expect(await asWorker()).toBeNull();
    expect(await asWorker(undefined, '%')).toBeNull();
    expect(await asWorker(portalCookie(token.volunteer))).toBeNull();
  });

  it('accepts the worker\'s own session until the worker is made inactive', async () => {
    const wale = { email: 'wale@x.test', name: 'Wale', role: 'worker' };
    expect(await asWorker(portalCookie(token.worker))).toEqual(wale);
    expect(await asWorker(card('w1', 'worker', 'wale@x.test'))).toEqual(wale);
    db.tables.workers[0].status = 'inactive';
    expect(await asWorker(card('w1', 'worker', 'wale@x.test'))).toBeNull();
  });
});
