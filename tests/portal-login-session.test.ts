import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeSupabase } from './helpers/fakeSupabase';

const state = vi.hoisted(() => ({ client: null as any, publicAuth: null as any }));
vi.mock('../lib/supabaseAdmin', () => ({ getSupabaseAdmin: () => state.client }));
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ auth: state.publicAuth }) }));

import { POST as login } from '../app/api/portal/auth/login/route';
import { hasRenewablePortalSession, PORTAL_HINT_COOKIE_NAME } from '../lib/portalAuth';

let db: ReturnType<typeof fakeSupabase>;

const portalValue = (extra: Record<string, unknown> = {}) => Buffer.from(JSON.stringify({
  accessToken: 'expired-access-token',
  refreshToken: 'refresh-token',
  exp: Math.floor(Date.now() / 1000) + 3600,
  ...extra,
})).toString('base64url');
const requestWith = (cookie?: string) => new Request('https://hmsi.test/portal', {
  headers: cookie ? { cookie: `hmsi_portal_session=${cookie}` } : {},
});
const loginRequest = (body: unknown) => new Request('https://hmsi.test/api/portal/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});
const adaUser = { id: 'auth-ada', email: 'ada@x.test' };
const signedIn = { data: { session: { access_token: 'access-token', refresh_token: 'refresh-token' }, user: adaUser }, error: null };

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://supabase.test');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon');
  vi.stubEnv('PORTAL_SESSION_SECRET', 'portal-test-secret-portal-test-secret');
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  db = fakeSupabase({
    workers: [],
    volunteer_applications: [{ id: 'v1', name: 'Ada', email: 'ada@x.test', status: 'approved', account_status: 'active', applicant_role: 'volunteer', auth_user_id: 'auth-ada' }],
    hmsi_members: [],
    hmsi_id_cards: [],
  });
  state.client = db.client;
  state.publicAuth = {
    signInWithPassword: vi.fn(),
    setSession: vi.fn(),
    resetPasswordForEmail: vi.fn(),
  };
});
afterEach(() => { vi.unstubAllEnvs(); });

describe('hasRenewablePortalSession', () => {
  it('is true when the portal cookie is unexpired and holds a refresh token, even with an expired access token', () => {
    expect(hasRenewablePortalSession(requestWith(portalValue()))).toBe(true);
  });

  it('is false without a refresh token, after the cookie itself expires, or with no usable cookie', () => {
    expect(hasRenewablePortalSession(requestWith(portalValue({ refreshToken: undefined })))).toBe(false);
    expect(hasRenewablePortalSession(requestWith(portalValue({ exp: Math.floor(Date.now() / 1000) - 10 })))).toBe(false);
    expect(hasRenewablePortalSession(requestWith('not-a-portal-cookie'))).toBe(false);
    expect(hasRenewablePortalSession(requestWith())).toBe(false);
    expect(hasRenewablePortalSession(new Request('https://hmsi.test/portal', { headers: { cookie: 'other=1' } }))).toBe(false);
  });
});

describe('POST /api/portal/auth/login', () => {
  it('signs in an approved volunteer and sets the session and hint cookies', async () => {
    state.publicAuth.signInWithPassword.mockResolvedValue(signedIn);
    const response = await login(loginRequest({ identifier: 'Ada@X.Test', password: 'correct-password' }));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ user: { email: 'ada@x.test', role: 'volunteer' } });
    const setCookie = response.headers.get('set-cookie') || '';
    expect(setCookie).toContain('hmsi_portal_session=');
    expect(setCookie).toContain(`${PORTAL_HINT_COOKIE_NAME}=1`);
    expect(state.publicAuth.signInWithPassword).toHaveBeenCalledWith({ email: 'ada@x.test', password: 'correct-password' });
  });

  it('reports a wrong password as invalid credentials', async () => {
    state.publicAuth.signInWithPassword.mockResolvedValue({ data: { session: null, user: null }, error: { status: 401, message: 'Invalid login credentials' } });
    const response = await login(loginRequest({ identifier: 'ada@x.test', password: 'wrong-password' }));
    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: 'Invalid portal credentials.' });
  });

  it('does not call a rate limit or a Supabase outage a wrong password', async () => {
    for (const status of [429, 500, 503]) {
      state.publicAuth.signInWithPassword.mockResolvedValue({ data: { session: null, user: null }, error: { status, message: 'unavailable' } });
      const response = await login(loginRequest({ identifier: 'ada@x.test', password: 'correct-password' }));
      expect(response.status).toBe(503);
      await expect(response.json()).resolves.toEqual({ error: 'Portal sign-in is temporarily unavailable.' });
    }
  });

  it('reports a failed profile lookup after authentication as unavailable, not as invalid credentials', async () => {
    state.publicAuth.signInWithPassword.mockResolvedValue(signedIn);
    db.broken.add('volunteer_applications');
    const response = await login(loginRequest({ identifier: 'ada@x.test', password: 'correct-password' }));
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({ error: 'Portal sign-in is temporarily unavailable.' });
  });
});
