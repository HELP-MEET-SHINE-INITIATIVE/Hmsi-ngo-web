import { NextResponse } from 'next/server';
import { createHmac } from 'node:crypto';
import { getSupabaseAdmin, hasSupabaseConfig } from '../../../../../../lib/supabaseAdmin';
import {
  buildEmailWebhookSigningInput,
  deterministicThreadKey,
  normalizeIncoming,
  parseWebhookTimestamp,
  persistNormalized,
  readBodyWithinLimit,
  safeCompare,
} from '../../../../../../lib/inbox/normalizer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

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

  const version = request.headers.get('x-hmsi-email-signature-version')?.trim() || '';
  const timestamp = request.headers.get('x-hmsi-email-timestamp')?.trim() || '';
  const eventId = request.headers.get('x-hmsi-email-event-id')?.trim() || '';
  const hasV2Headers = Boolean(timestamp || eventId);
  const acceptV1 = process.env.INBOX_EMAIL_WEBHOOK_ACCEPT_V1 !== 'false';

  if (version && version !== '2') return fail('Unsupported email webhook signature version.', 400, 'unsupported_signature_version');
  if (version === '2' || hasV2Headers) {
    if (version !== '2' || !timestamp || !eventId || eventId.length > 200) {
      return fail('The email webhook v2 timestamp, version, and event ID are required.', 400, 'missing_replay_headers');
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
  } else if (!acceptV1) {
    return fail('Legacy email webhook signatures are no longer accepted.', 401, 'legacy_signature_disabled');
  }

  const supplied = request.headers.get('x-hmsi-email-signature') || '';
  const signingInput = version === '2' ? buildEmailWebhookSigningInput(timestamp, eventId, raw) : raw;
  const expected = createHmac('sha256', secret).update(signingInput, 'utf8').digest('hex');
  if (!safeCompare(supplied, expected)) return fail('Invalid email webhook signature.', 401, 'invalid_signature');

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(raw);
  } catch {
    return fail('The email webhook payload must be valid JSON.', 400, 'invalid_json');
  }

  const headers = (payload.headers && typeof payload.headers === 'object' ? payload.headers : {}) as Record<string, unknown>;
  const from = String(payload.from || payload.sender || headers.from || '').trim();
  const subject = String(payload.subject || headers.subject || '').trim();
  const messageId = String(payload.message_id || payload.messageId || headers['message-id'] || '').trim() || null;
  const inReplyTo = String(payload.in_reply_to || headers['in-reply-to'] || '').trim() || null;
  const references = String(payload.references || headers.references || '').trim() || null;
  const body = payload.text || payload.text_body || payload.body || payload.html || '';
  const provider = String(payload.provider || 'email').trim().toLowerCase().slice(0, 80) || 'email';
  const admin = getSupabaseAdmin();
  if (!admin) return fail('The HMSI inbox is not configured yet.', 503, 'inbox_unavailable');

  try {
    const externalMessageId = version === '2'
      ? messageId || `email:${provider}:event:${eventId}`
      : messageId;
    const message = normalizeIncoming({
      senderName: payload.sender_name || from.split('@')[0] || 'Email sender',
      senderIdentifier: from.replace(/^.*<|>.*$/g, '').trim(),
      subject,
      body,
      externalMessageId,
      replyDestination: {
        email: from.replace(/^.*<|>.*$/g, '').trim(),
        preferred_channel: 'email',
      },
    }, {
      channelType: 'email',
      trustLevel: 'standard',
      rawPayload: {
        provider,
        webhook_signature_version: version || '1',
        webhook_event_id: version === '2' ? eventId : null,
        webhook_timestamp: version === '2' ? timestamp : null,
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
