import { NextResponse } from 'next/server';
import { getSupabaseAdmin, hasSupabaseConfig } from '../../../../../lib/supabaseAdmin';
import { allowRate, deterministicThreadKey, getClientKey, normalizeIncoming, payloadWithinLimit, persistNormalized } from '../../../../../lib/inbox/normalizer';
export const runtime = 'nodejs';
function fail(error: string, status: number) { return NextResponse.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } }); }
export async function POST(request: Request) {
  if (!hasSupabaseConfig()) return fail('The contact gateway is not configured yet. Please email contact@hmsi.org.ng.', 503);
  if (!payloadWithinLimit(request)) return fail('Your message is too large. Please keep it below 100 KB.', 413);
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  if (!body) return fail('Please send a valid contact form.', 400);
  if (String(body.website || '').trim()) return NextResponse.json({ ok: true }, { status: 202 });
  const preferred = ['email','whatsapp','web_session'].includes(String(body.preferred_channel)) ? String(body.preferred_channel) : 'email';
  const sender = String(body.email || body.phone || '').trim().toLowerCase();
  if (!allowRate(getClientKey(request, sender), 5, 10 * 60_000)) return fail('Too many contact attempts. Please try again later.', 429);
  const admin = getSupabaseAdmin();
  if (!admin) return fail('The contact gateway is not configured yet.', 503);
  try {
    const message = normalizeIncoming({ senderName: body.name, senderIdentifier: sender, body: body.message, subject: body.subject || 'Website contact enquiry', replyDestination: { email: String(body.email || '').trim().toLowerCase(), whatsapp: String(body.phone || '').trim(), preferred_channel: preferred } }, { channelType: 'web_form', trustLevel: 'standard', rawPayload: { source: 'public_web_contact', preferred_channel: preferred } });
    const result = await persistNormalized(admin, message, deterministicThreadKey({ channelType: 'web_form', senderIdentifier: message.senderIdentifier }));
    return NextResponse.json({ ok: true, duplicate: result.duplicate, thread_id: result.thread.id }, { status: result.duplicate ? 200 : 201 });
  } catch (error) { return fail(error instanceof Error ? error.message : 'We could not send your message.', 400); }
}
