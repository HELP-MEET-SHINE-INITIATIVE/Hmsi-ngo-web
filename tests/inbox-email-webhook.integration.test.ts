import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  persist: vi.fn(),
  capturedMessages: [] as Array<Record<string, unknown>>,
}));

vi.mock('../lib/supabaseAdmin', () => ({
  getSupabaseAdmin: vi.fn(() => ({ mocked: true })),
  hasSupabaseConfig: vi.fn(() => true),
}));

vi.mock('../lib/inbox/normalizer', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/inbox/normalizer')>();
  return {
    ...actual,
    persistNormalized: state.persist,
  };
});

import { POST } from '../app/api/v1/inbox/webhooks/email/route';

const SECRET = 'test-email-webhook-secret';
const BODY = JSON.stringify({
  provider: 'mailgun',
  from: 'sender@example.org',
  subject: 'Community coordination',
  text: 'Please contact our operations team.',
});

function signature(input: string) {
  return createHmac('sha256', SECRET).update(input, 'utf8').digest('hex');
}

function request(body: string, headers: Record<string, string> = {}) {
  return new Request('https://hmsi.example/api/v1/inbox/webhooks/email', {
    method: 'POST',
    body,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

async function json(response: Response) {
  return response.json() as Promise<Record<string, unknown>>;
}

describe('inbound email webhook integration', () => {
  beforeEach(() => {
    process.env.INBOX_EMAIL_WEBHOOK_SECRET = SECRET;
    process.env.INBOX_EMAIL_WEBHOOK_ACCEPT_V1 = 'true';
    state.capturedMessages.length = 0;
    state.persist.mockReset();
    state.persist.mockImplementation(async (_admin: unknown, message: Record<string, unknown>) => {
      state.capturedMessages.push(message);
      return { thread: { id: 'thread-1' }, message: null, duplicate: false };
    });
  });

  afterEach(() => {
    delete process.env.INBOX_EMAIL_WEBHOOK_SECRET;
    delete process.env.INBOX_EMAIL_WEBHOOK_ACCEPT_V1;
  });

  it('accepts a valid legacy v1 raw-body signature during migration', async () => {
    const response = await POST(request(BODY, {
      'x-hmsi-email-signature': signature(BODY),
    }));

    expect(response.status).toBe(201);
    expect(await json(response)).toMatchObject({ received: true, duplicate: false, thread_id: 'thread-1' });
    expect(state.capturedMessages[0]).toMatchObject({ externalMessageId: null, channelType: 'email' });
  });

  it('accepts a valid v2 signature and persists the event-id fallback', async () => {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const eventId = 'provider-event-1';
    const signingInput = `${timestamp}.${eventId}.${BODY}`;
    const response = await POST(request(BODY, {
      'x-hmsi-email-signature-version': '2',
      'x-hmsi-email-timestamp': timestamp,
      'x-hmsi-email-event-id': eventId,
      'x-hmsi-email-signature': signature(signingInput),
    }));

    expect(response.status).toBe(201);
    expect(await json(response)).toMatchObject({ received: true, duplicate: false, thread_id: 'thread-1' });
    expect(state.capturedMessages[0]).toMatchObject({ externalMessageId: 'email:mailgun:event:provider-event-1' });
  });

  it('rejects a signature calculated over only the v2 raw body', async () => {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const response = await POST(request(BODY, {
      'x-hmsi-email-signature-version': '2',
      'x-hmsi-email-timestamp': timestamp,
      'x-hmsi-email-event-id': 'provider-event-wrong-signature',
      'x-hmsi-email-signature': signature(BODY),
    }));

    expect(response.status).toBe(401);
    expect(await json(response)).toMatchObject({ code: 'invalid_signature' });
    expect(state.persist).not.toHaveBeenCalled();
  });

  it('rejects stale and future v2 timestamps before persistence', async () => {
    for (const timestamp of [String(Math.floor(Date.now() / 1000) - 301), String(Math.floor(Date.now() / 1000) + 301)]) {
      const eventId = `stale-event-${timestamp}`;
      const response = await POST(request(BODY, {
        'x-hmsi-email-signature-version': '2',
        'x-hmsi-email-timestamp': timestamp,
        'x-hmsi-email-event-id': eventId,
        'x-hmsi-email-signature': signature(`${timestamp}.${eventId}.${BODY}`),
      }));
      expect(response.status).toBe(400);
      expect(await json(response)).toMatchObject({ code: 'stale_webhook_timestamp' });
    }
    expect(state.persist).not.toHaveBeenCalled();
  });

  it('rejects missing or ambiguous v2 replay headers', async () => {
    const response = await POST(request(BODY, {
      'x-hmsi-email-timestamp': String(Math.floor(Date.now() / 1000)),
      'x-hmsi-email-signature': signature(BODY),
    }));

    expect(response.status).toBe(400);
    expect(await json(response)).toMatchObject({ code: 'missing_replay_headers' });
    expect(state.persist).not.toHaveBeenCalled();
  });

  it('rejects a body above 100 KB before parsing or persistence', async () => {
    const oversizedBody = 'x'.repeat(100_001);
    const response = await POST(request(oversizedBody, {
      'x-hmsi-email-signature': signature(oversizedBody),
    }));

    expect(response.status).toBe(413);
    expect(await json(response)).toMatchObject({ code: 'payload_too_large' });
    expect(state.persist).not.toHaveBeenCalled();
  });

  it('accepts a valid JSON body exactly at the 100 KB boundary', async () => {
    const base = JSON.stringify({ from: 'sender@example.org', text: '' });
    const exactBody = JSON.stringify({ from: 'sender@example.org', text: 'x'.repeat(100_000 - base.length) });
    expect(new TextEncoder().encode(exactBody).byteLength).toBe(100_000);
    const response = await POST(request(exactBody, {
      'x-hmsi-email-signature': signature(exactBody),
    }));

    expect(response.status).toBe(201);
    expect(state.persist).toHaveBeenCalledTimes(1);
  });

  it('supports disabling legacy v1 after providers migrate', async () => {
    process.env.INBOX_EMAIL_WEBHOOK_ACCEPT_V1 = 'false';
    const response = await POST(request(BODY, {
      'x-hmsi-email-signature': signature(BODY),
    }));

    expect(response.status).toBe(401);
    expect(await json(response)).toMatchObject({ code: 'legacy_signature_disabled' });
    expect(state.persist).not.toHaveBeenCalled();
  });

  it('returns duplicate success for a same-event retry', async () => {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const eventId = 'provider-retry-event';
    const headers = {
      'x-hmsi-email-signature-version': '2',
      'x-hmsi-email-timestamp': timestamp,
      'x-hmsi-email-event-id': eventId,
      'x-hmsi-email-signature': signature(`${timestamp}.${eventId}.${BODY}`),
    };
    state.persist.mockImplementationOnce(async () => ({ thread: { id: 'thread-1' }, message: null, duplicate: false }));
    state.persist.mockImplementationOnce(async () => ({ thread: { id: 'thread-1' }, message: null, duplicate: true }));

    expect((await POST(request(BODY, headers))).status).toBe(201);
    const retry = await POST(request(BODY, headers));
    expect(retry.status).toBe(200);
    expect(await json(retry)).toMatchObject({ received: true, duplicate: true, thread_id: 'thread-1' });
  });
});
