import { NextResponse } from 'next/server';
import { createHmac } from 'node:crypto';
import { getSupabaseAdmin, hasSupabaseConfig } from '../../../../../../lib/supabaseAdmin';
import { deterministicThreadKey, normalizeIncoming, persistNormalized, safeCompare } from '../../../../../../lib/inbox/normalizer';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
function fail(error: string, status: number) { return NextResponse.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } }); }
export async function POST(request: Request) {
  if (!hasSupabaseConfig()) return fail('The HMSI inbox is not configured yet.', 503);
  const secret = process.env.INBOX_EMAIL_WEBHOOK_SECRET?.trim();
  const raw = await request.text();
  if (!secret) return fail('The email webhook is not configured.', 503);
  const supplied = request.headers.get('x-hmsi-email-signature') || '';
  const expected = createHmac('sha256', secret).update(raw).digest('hex');
  if (!safeCompare(supplied, expected)) return fail('Invalid email webhook signature.', 401);
  let payload: Record<string, unknown>;
  try { payload = JSON.parse(raw); } catch { return fail('The email webhook payload must be valid JSON.', 400); }
  const headers = (payload.headers && typeof payload.headers === 'object' ? payload.headers : {}) as Record<string, unknown>;
  const from = String(payload.from || payload.sender || headers.from || '').trim();
  const subject = String(payload.subject || headers.subject || '').trim();
  const messageId = String(payload.message_id || payload.messageId || headers['message-id'] || '').trim() || null;
  const inReplyTo = String(payload.in_reply_to || headers['in-reply-to'] || '').trim() || null;
  const references = String(payload.references || headers.references || '').trim() || null;
  const body = payload.text || payload.text_body || payload.body || payload.html || '';
  const admin = getSupabaseAdmin();
  if (!admin) return fail('The HMSI inbox is not configured yet.', 503);
  try {
    const message = normalizeIncoming({ senderName: payload.sender_name || from.split('@')[0] || 'Email sender', senderIdentifier: from.replace(/^.*<|>.*$/g, '').trim(), subject, body, externalMessageId: messageId, replyDestination: { email: from.replace(/^.*<|>.*$/g, '').trim(), preferred_channel: 'email' } }, { channelType: 'email', trustLevel: 'standard', rawPayload: { provider: payload.provider || null, headers: { from, subject, messageId, inReplyTo, references } } });
    const threadKey = deterministicThreadKey({ channelType: 'email', senderIdentifier: message.senderIdentifier, externalMessageId: message.externalMessageId, inReplyTo, references });
    const result = await persistNormalized(admin, message, threadKey);
    return NextResponse.json({ received: true, duplicate: result.duplicate, thread_id: result.thread.id }, { status: result.duplicate ? 200 : 201, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { return fail(error instanceof Error ? error.message : 'The email could not be accepted.', 400); }
}
