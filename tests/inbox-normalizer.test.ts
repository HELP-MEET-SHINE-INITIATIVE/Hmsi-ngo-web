import { describe, expect, it } from 'vitest';
import { allowRate, deterministicThreadKey, normalizeIncoming, signCallback } from '../lib/inbox/normalizer';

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
});
