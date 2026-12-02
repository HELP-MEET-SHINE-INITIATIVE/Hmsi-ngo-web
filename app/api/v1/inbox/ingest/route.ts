import { NextResponse } from 'next/server';
import { getSupabaseAdmin, hasSupabaseConfig } from '../../../../../lib/supabaseAdmin';
import { allowRate, cleanText, deterministicThreadKey, getClientKey, normalizeIncoming, payloadWithinLimit, persistNormalized, resolvePartner } from '../../../../../lib/inbox/normalizer';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
function fail(error: string, status: number, code?: string) { return NextResponse.json({ error, ...(code ? { code } : {}) }, { status, headers: { 'Cache-Control': 'no-store' } }); }
export async function POST(request: Request) {
  if (!hasSupabaseConfig()) return fail('The HMSI inbox is not configured yet.', 503, 'inbox_unavailable');
  if (!payloadWithinLimit(request)) return fail('The message payload is too large. Keep requests below 100 KB.', 413, 'payload_too_large');
  const admin = getSupabaseAdmin();
  if (!admin) return fail('The HMSI inbox is not configured yet.', 503, 'inbox_unavailable');
  const partner = await resolvePartner(admin, request.headers.get('authorization'));
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return fail('Send a valid JSON object.', 400, 'invalid_json'); }
  const channelType = ['open_webhook','email','web_form','whatsapp','social','custom'].includes(String(body.channel_type)) ? String(body.channel_type) as any : 'open_webhook';
  const senderIdentifier = cleanText(body.sender_identifier ?? body.senderIdentifier ?? body.email ?? body.phone, 320);
  if (!partner && !allowRate(getClientKey(request, senderIdentifier), 10, 60_000)) return fail('Too many messages from this source. Please try again shortly.', 429, 'rate_limited');
  try {
    const message = normalizeIncoming(body, { channelType, trustLevel: partner ? 'verified_partner' : 'unverified_external', rawPayload: body });
    const threadKey = deterministicThreadKey({ channelType, senderIdentifier: message.senderIdentifier, externalMessageId: message.externalMessageId, inReplyTo: cleanText(body.in_reply_to, 500), references: cleanText(body.references, 2000) });
    const result = await persistNormalized(admin, message, threadKey);
    return NextResponse.json({ accepted: true, duplicate: result.duplicate, thread_id: result.thread.id, trust_level: message.trustLevel }, { status: result.duplicate ? 200 : 201, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return fail(error instanceof Error ? error.message : 'The message could not be accepted.', 400, 'invalid_message');
  }
}
