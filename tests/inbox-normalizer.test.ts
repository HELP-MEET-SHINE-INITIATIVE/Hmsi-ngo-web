import { describe, expect, it } from 'vitest';
import { allowRate, buildEmailWebhookSigningInput, deterministicThreadKey, normalizeIncoming, parseWebhookTimestamp, readBodyWithinLimit, signCallback } from '../lib/inbox/normalizer';

describe('inbox normalizer', () => {
  it('removes executable markup and normalizes a message', () => {
    const result = normalizeIncoming({ senderName: ' Partner ', senderIdentifier: 'PARTNER@example.org', body: '<script>alert(1)</script><p>Hello&nbsp;HMSI</p>' }, { channelType: 'open_webhook', trustLevel: 'standard' });
    expect(result.senderName).toBe('Partner');
    expect(result.senderIdentifier).toBe('partner@example.org');
    expect(result.bodyText).toContain('Hello HMSI');
    expect(result.bodyText).not.toContain('<script>');
  });
  it('uses stable keys for email replies and sender fallbacks', () => {
    expect(deterministicThreadKey({ channelType: 'email', senderIdentifier: 'a@example.org', inReplyTo: '<message-1>' })).toBe(deterministicThreadKey({ channelType: 'email', senderIdentifier: 'other@example.org', inReplyTo: '<message-1>' }));
    expect(deterministicThreadKey({ channelType: 'web_form', senderIdentifier: 'a@example.org' })).toHaveLength(64);
  });
  it('enforces a bounded rate window', () => {
    const key = `test-${Date.now()}-${Math.random()}`;
    expect(allowRate(key, 2, 60_000)).toBe(true);
    expect(allowRate(key, 2, 60_000)).toBe(true);
    expect(allowRate(key, 2, 60_000)).toBe(false);
  });
  it('creates the documented callback signature', () => {
    expect(signCallback('{"ok":true}', 'secret')).toMatch(/^[a-f0-9]{64}$/);
  });
  it('builds the versioned email webhook signing input', () => {
    expect(buildEmailWebhookSigningInput('1700000000', 'evt-1', '{"ok":true}')).toBe('1700000000.evt-1.{"ok":true}');
  });
  it('accepts timestamps inside the five-minute clock-skew window', () => {
    expect(parseWebhookTimestamp('1700000000', 1700000000 * 1000)).toBe(1700000000);
  });
  it('rejects stale, future, and malformed webhook timestamps', () => {
    expect(() => parseWebhookTimestamp('1699999699', 1700000000 * 1000)).toThrow('STALE_WEBHOOK_TIMESTAMP');
    expect(() => parseWebhookTimestamp('1700000301', 1700000000 * 1000)).toThrow('STALE_WEBHOOK_TIMESTAMP');
    expect(() => parseWebhookTimestamp('not-a-timestamp', 1700000000 * 1000)).toThrow('INVALID_WEBHOOK_TIMESTAMP');
  });
  it('enforces the 100 KB UTF-8 body limit', async () => {
    const accepted = new Request('https://example.test', { method: 'POST', body: 'a'.repeat(100_000) });
    await expect(readBodyWithinLimit(accepted)).resolves.toHaveLength(100_000);
    const rejected = new Request('https://example.test', { method: 'POST', body: 'a'.repeat(100_001) });
    await expect(readBodyWithinLimit(rejected)).rejects.toThrow('PAYLOAD_TOO_LARGE');
  });
});
