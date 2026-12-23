import { afterEach, describe, expect, it, vi } from 'vitest';
import { portalFetch } from '../lib/portalFetch';

const REFRESH = '/api/portal/auth/refresh';
function server(room: number[], refresh: number) {
  const calls: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    calls.push(url);
    const status = url === REFRESH ? refresh : room.length > 1 ? room.shift()! : room[0];
    return new Response(JSON.stringify({ profile: { name: 'Ada' } }), { status });
  });
  return calls;
}
afterEach(() => vi.unstubAllGlobals());

describe('portalFetch', () => {
  it('renews an expired session and tries again', async () => {
    const calls = server([401, 200], 200);
    expect((await portalFetch('/room')).status).toBe(200);
    expect(calls).toEqual(['/room', REFRESH, '/room']);
  });

  it('returns the 401 when the session is over', async () => {
    const calls = server([401], 401);
    expect((await portalFetch('/room')).status).toBe(401);
    expect(calls).toEqual(['/room', REFRESH]);
  });

  it('does not report a sign-out when the renewal is only unavailable', async () => {
    server([401], 503);
    await expect(portalFetch('/room')).rejects.toThrow(/could not renew/);
  });

  it('shares one renewal between simultaneous requests', async () => {
    const calls = server([401, 401, 200], 200);
    const results = await Promise.all([portalFetch('/room'), portalFetch('/room')]);
    expect(results.map((result) => result.status)).toEqual([200, 200]);
    expect(calls.filter((url) => url === REFRESH)).toHaveLength(1);
  });

  it('leaves other errors alone', async () => {
    const calls = server([403], 200);
    expect((await portalFetch('/room')).status).toBe(403);
    expect(calls).toEqual(['/room']);
  });
});
