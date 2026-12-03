# Inbound email webhook hardening draft

This draft keeps the existing HMAC mechanism but changes the signed message from `raw_body` to `timestamp.event_id.raw_body`. It adds a 100 KB cap before the body is fully read and rejects stale or excessively future-dated webhook requests. The event ID is passed into the existing unique `inbox_messages.external_message_id` field as a fallback, giving retries an idempotent result without adding a new replay table or migration.

## 1. Add constants and bounded body reading

Extend `lib/inbox/normalizer.ts`:

```ts
export const MAX_INBOX_PAYLOAD_BYTES = 100_000;
export const EMAIL_WEBHOOK_MAX_CLOCK_SKEW_SECONDS = 300;

export async function readBodyWithinLimit(request: Request, maxBytes = MAX_INBOX_PAYLOAD_BYTES): Promise<string> {
  const declaredLength = Number(request.headers.get('content-length') || 0);
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    throw new Error('PAYLOAD_TOO_LARGE');
  }

  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) throw new Error('PAYLOAD_TOO_LARGE');
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(body);
}

export function parseWebhookTimestamp(value: string | null, nowMs = Date.now()): number {
  const seconds = Number(value || '');
  if (!Number.isInteger(seconds)) throw new Error('INVALID_WEBHOOK_TIMESTAMP');
  const difference = Math.abs(nowMs - seconds * 1000);
  if (difference > EMAIL_WEBHOOK_MAX_CLOCK_SKEW_SECONDS * 1000) {
    throw new Error('STALE_WEBHOOK_TIMESTAMP');
  }
  return seconds;
}

export function buildEmailWebhookSigningInput(timestamp: string, eventId: string, rawBody: string): string {
  return `${timestamp}.${eventId}.${rawBody}`;
}
```

Use byte counting rather than JavaScript string length so multibyte UTF-8 bodies cannot bypass the 100 KB limit. The `Content-Length` check is only an early rejection; the streaming counter remains authoritative because the header can be absent or inaccurate.

## 2. Update the inbound email route

Replace the current `request.text()` and raw-body HMAC section in `app/api/v1/inbox/webhooks/email/route.ts` with:

```ts
import {
  buildEmailWebhookSigningInput,
  deterministicThreadKey,
  normalizeIncoming,
  parseWebhookTimestamp,
  persistNormalized,
  readBodyWithinLimit,
  safeCompare,
} from '../../../../../../lib/inbox/normalizer';

function fail(error: string, status: number, code?: string) {
  return NextResponse.json(
    { error, ...(code ? { code } : {}) },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );
}

export async function POST(request: Request) {
  if (!hasSupabaseConfig()) return fail('The HMSI inbox is not configured yet.', 503, 'inbox_unavailable');

  const secret = process.env.INBOX_EMAIL_WEBHOOK_SECRET?.trim();
  if (!secret) return fail('The email webhook is not configured.', 503, 'webhook_unavailable');

  let raw: string;
  try {
    raw = await readBodyWithinLimit(request);
  } catch (error) {
    if (error instanceof Error && error.message === 'PAYLOAD_TOO_LARGE') {
      return fail('The email webhook payload is too large. Keep requests below 100 KB.', 413, 'payload_too_large');
    }
    return fail('The email webhook body could not be read.', 400, 'invalid_body');
  }

  const timestamp = request.headers.get('x-hmsi-email-timestamp');
  const eventId = request.headers.get('x-hmsi-email-event-id')?.trim() || '';
  if (!timestamp || !eventId || eventId.length > 200) {
    return fail('The email webhook timestamp and event ID are required.', 400, 'missing_replay_headers');
  }

  try {
    parseWebhookTimestamp(timestamp);
  } catch (error) {
    const code = error instanceof Error ? error.message : 'INVALID_WEBHOOK_TIMESTAMP';
    return fail(
      code === 'STALE_WEBHOOK_TIMESTAMP'
        ? 'The email webhook timestamp is outside the accepted window.'
        : 'The email webhook timestamp is invalid.',
      400,
      code.toLowerCase(),
    );
  }

  const supplied = request.headers.get('x-hmsi-email-signature') || '';
  const signingInput = buildEmailWebhookSigningInput(timestamp, eventId, raw);
  const expected = createHmac('sha256', secret).update(signingInput, 'utf8').digest('hex');
  if (!safeCompare(supplied, expected)) return fail('Invalid email webhook signature.', 401, 'invalid_signature');

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(raw);
  } catch {
    return fail('The email webhook payload must be valid JSON.', 400, 'invalid_json');
  }

  // Existing header extraction remains unchanged.
  const headers = (payload.headers && typeof payload.headers === 'object' ? payload.headers : {}) as Record<string, unknown>;
  const from = String(payload.from || payload.sender || headers.from || '').trim();
  const subject = String(payload.subject || headers.subject || '').trim();
  const messageId = String(payload.message_id || payload.messageId || headers['message-id'] || '').trim() || null;
  const inReplyTo = String(payload.in_reply_to || headers['in-reply-to'] || '').trim() || null;
  const references = String(payload.references || headers.references || '').trim() || null;
  const body = payload.text || payload.text_body || payload.body || payload.html || '';
  const admin = getSupabaseAdmin();
  if (!admin) return fail('The HMSI inbox is not configured yet.', 503, 'inbox_unavailable');

  try {
    const message = normalizeIncoming({
      senderName: payload.sender_name || from.split('@')[0] || 'Email sender',
      senderIdentifier: from.replace(/^.*<|>.*$/g, '').trim(),
      subject,
      body,
      // The provider message ID remains preferred; event ID is the idempotency fallback.
      externalMessageId: messageId || eventId,
      replyDestination: {
        email: from.replace(/^.*<|>.*$/g, '').trim(),
        preferred_channel: 'email',
      },
    }, {
      channelType: 'email',
      trustLevel: 'standard',
      rawPayload: {
        provider: payload.provider || null,
        webhook_event_id: eventId,
        webhook_timestamp: timestamp,
        headers: { from, subject, messageId, inReplyTo, references },
      },
    });
    const threadKey = deterministicThreadKey({
      channelType: 'email',
      senderIdentifier: message.senderIdentifier,
      externalMessageId: message.externalMessageId,
      inReplyTo,
      references,
    });
    const result = await persistNormalized(admin, message, threadKey);
    return NextResponse.json(
      { received: true, duplicate: result.duplicate, thread_id: result.thread.id },
      { status: result.duplicate ? 200 : 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return fail(error instanceof Error ? error.message : 'The email could not be accepted.', 400, 'invalid_message');
  }
}
```

The current route verifies HMAC before parsing JSON. The draft preserves that ordering and moves the size check before the body can be accepted for parsing or persistence.

## 3. Signing contract for email providers

Providers must send these headers:

```http
X-HMSI-Email-Timestamp: 1796208300
X-HMSI-Email-Event-ID: provider-event-123
X-HMSI-Email-Signature: <lowercase-hex-hmac>
```

The signed value is the exact UTF-8 request body prefixed with the timestamp and event ID:

```text
<timestamp>.<event_id>.<exact_raw_body>
```

Python example:

```python
import hashlib
import hmac

signing_input = f"{timestamp}.{event_id}.{raw_body}".encode("utf-8")
signature = hmac.new(
    INBOX_EMAIL_WEBHOOK_SECRET.encode("utf-8"),
    signing_input,
    hashlib.sha256,
).hexdigest()
```

The accepted timestamp window is ±300 seconds. The sender should generate a new event ID for every delivery event and reuse that event ID for transport retries.

## 4. Replay behavior

- A stale or future-dated request is rejected with `400`.
- A request with a missing timestamp or event ID is rejected with `400`.
- A bad signature is rejected with `401`.
- A same-event retry within the time window uses the event ID as the fallback external message ID and returns the existing duplicate behavior (`200` with `duplicate: true`).
- A new event ID is treated as a new delivery event, even if the body is identical. This avoids incorrectly dropping a legitimate provider event.

This draft relies on the existing unique constraint on `inbox_messages.external_message_id`. If the provider can supply a message ID and reuses it across distinct event deliveries, that provider message ID remains the preferred deduplication key.

## 5. Focused tests to add

Add pure tests to `tests/inbox-normalizer.test.ts`:

```ts
import {
  buildEmailWebhookSigningInput,
  parseWebhookTimestamp,
  readBodyWithinLimit,
} from '../lib/inbox/normalizer';

it('builds the deterministic email webhook signing input', () => {
  expect(buildEmailWebhookSigningInput('1700000000', 'evt-1', '{"ok":true}'))
    .toBe('1700000000.evt-1.{"ok":true}');
});

it('accepts timestamps inside the five-minute window', () => {
  expect(parseWebhookTimestamp('1700000000', 1700000000 * 1000)).toBe(1700000000);
});

it('rejects stale and future timestamps', () => {
  expect(() => parseWebhookTimestamp('1699999699', 1700000000 * 1000)).toThrow('STALE_WEBHOOK_TIMESTAMP');
  expect(() => parseWebhookTimestamp('1700000301', 1700000000 * 1000)).toThrow('STALE_WEBHOOK_TIMESTAMP');
});

it('rejects non-numeric timestamps', () => {
  expect(() => parseWebhookTimestamp('not-a-timestamp', 1700000000 * 1000)).toThrow('INVALID_WEBHOOK_TIMESTAMP');
});

it('reads a body at or below 100 KB and rejects larger bodies', async () => {
  const accepted = new Request('https://example.test', { method: 'POST', body: 'a'.repeat(100_000) });
  await expect(readBodyWithinLimit(accepted)).resolves.toHaveLength(100_000);

  const rejected = new Request('https://example.test', { method: 'POST', body: 'a'.repeat(100_001) });
  await expect(readBodyWithinLimit(rejected)).rejects.toThrow('PAYLOAD_TOO_LARGE');
});
```

Add route-level tests with mocked Supabase and environment configuration for:

1. A valid signature and current timestamp returning `201`.
2. A body larger than 100 KB returning `413` before JSON parsing.
3. A stale timestamp returning `400`.
4. A future timestamp beyond the window returning `400`.
5. A missing event ID returning `400`.
6. A signature computed over only the raw body returning `401`, confirming the contract change is enforced.
7. A valid same-event retry returning `200` with `duplicate: true`.
8. A valid new event ID with the same body being processed as a separate event.

## 6. Documentation updates required

Update `/developers` to include:

- `X-HMSI-Email-Timestamp`
- `X-HMSI-Email-Event-ID`
- `X-HMSI-Email-Signature`
- The `timestamp.event_id.raw_body` signing formula
- The ±300-second clock-skew window
- The 100 KB UTF-8 byte limit
- Retry guidance: reuse the event ID for transport retries
- The `201`/`200`/`400`/`401`/`413` response semantics

Because this changes the current email webhook signature input from raw-body-only to timestamp/event/body, it should be released as a versioned webhook contract or coordinated migration. A safe rollout is to add a short dual-verification period accepting the old signature only behind an explicitly temporary environment flag, then remove the fallback after all providers migrate.

## 7. Deployment and migration impact

No Supabase migration is required for this draft because the existing unique `inbox_messages.external_message_id` constraint provides the event-idempotency fallback. The change still requires:

- `INBOX_EMAIL_WEBHOOK_SECRET` to remain configured.
- Provider-side signing changes.
- Preview deployment verification using a synthetic email webhook.
- Tests for boundary sizes of 100,000 and 100,001 UTF-8 bytes.
- Production rollout only after the provider contract migration is confirmed.

## 8. Reviewed zero-downtime rollout sequence

The earlier guidance is directionally safe but should be made more explicit. Do not switch the provider and receiver contract in one deployment. Use an additive dual-verification release with an explicit version marker.

### Recommended wire formats

Keep the current format as legacy v1:

```http
X-HMSI-Email-Signature: <hmac_sha256_hex(raw_body)>
```

Add v2 without changing the existing secret initially:

```http
X-HMSI-Email-Signature-Version: 2
X-HMSI-Email-Timestamp: <unix_seconds>
X-HMSI-Email-Event-ID: <provider_event_id>
X-HMSI-Email-Signature: <hmac_sha256_hex(timestamp.event_id.raw_body)>
```

The receiver must select v2 only when the version header is exactly `2` and both v2 headers are present. It may use v1 only when the version header is absent and the v2 headers are absent. This prevents ambiguous fallback and makes metrics reliable.

### Ordered rollout

1. **Prepare observability first.** Add counters for `v2_accepted`, `v1_accepted`, `invalid_signature`, `stale_timestamp`, `missing_replay_headers`, `payload_too_large`, and duplicate event IDs. Do not log raw bodies, signatures, API keys, email addresses, or event IDs in full; use a short one-way diagnostic hash if correlation is required.
2. **Deploy receiver compatibility code.** Release code that enforces the 100 KB limit for both versions, prefers v2, and temporarily accepts v1 behind `INBOX_EMAIL_WEBHOOK_ACCEPT_V1=true`. Do not change `INBOX_EMAIL_WEBHOOK_SECRET` in this release.
3. **Run synthetic tests.** Exercise v1 acceptance, v2 acceptance, stale/future rejection, invalid signatures, boundary payloads, and same-event retry behavior in preview or an isolated staging environment.
4. **Confirm production readiness.** Verify the compatibility deployment is healthy and that `v1_accepted` telemetry is available before changing the provider.
5. **Switch the provider to v2.** Configure the provider to send the version header, timestamp, event ID, and v2 signature. Reuse the same event ID for transport retries. Keep provider retry behavior enabled during the transition.
6. **Observe the migration window.** Watch v2 acceptance, v1 fallback, signature failures, stale timestamps, 413 responses, duplicate responses, and inbox delivery latency. Investigate failures before disabling v1. Do not use a success rate based only on HTTP 2xx; a misconfigured provider may receive 401/400 responses while transport retries mask the problem.
7. **Disable legacy acceptance.** After all providers have sent v2 successfully for an agreed observation period and no v1 traffic remains, set `INBOX_EMAIL_WEBHOOK_ACCEPT_V1=false` and deploy. Keep the code path temporarily available for emergency rollback, but do not accept v1 by default.
8. **Remove v1 after the rollback window.** Once the operational rollback window has expired, remove the v1 verification code and legacy documentation in a separate change.

### Rollback behavior

If v2 delivery fails, rollback the receiver to the compatibility build or re-enable `INBOX_EMAIL_WEBHOOK_ACCEPT_V1=true`; do not roll back to a receiver that lacks the 100 KB limit. The provider can continue retrying v2 events, and the event ID preserves idempotent processing once the receiver is restored.

### Important implementation corrections

- Namespace the event-id fallback before storing it, for example `email:${providerName}:${eventId}`, to avoid collisions between providers or environments. Use the provider message ID when available, also with a stable namespace.
- Keep the HMAC secret unchanged during the format migration. Secret rotation should be a separate dual-secret migration with its own metrics and rollback plan.
- Enforce the body-size limit before signature verification and JSON parsing, but still read the bounded body when computing the signature. An early `Content-Length` rejection must not be the only protection because it can be absent or incorrect.
- Return generic 400/401/413 responses to senders and keep diagnostic details in protected server telemetry only.
- The existing unique `external_message_id` constraint is sufficient for event-idempotency only if the namespaced event ID is persisted consistently. If provider event IDs are not stable across retries, add a dedicated provider event ID contract or a replay ledger migration before rollout.

This sequence permits old and new senders to operate concurrently, avoids a downtime window, and leaves a controlled rollback path while the provider migration is observed.
