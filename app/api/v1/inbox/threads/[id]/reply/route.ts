import { NextResponse } from 'next/server';
import { getAdminEmailFromCookie } from '../../../../../../../lib/adminSession';
import { hasSameOrigin } from '../../../../../../../lib/editorialAdmin';
import { getSupabaseAdmin } from '../../../../../../../lib/supabaseAdmin';
import { adapterFor } from '../../../../../../../lib/inbox/adapters';
import { assertSafeCallbackUrl, cleanText, signCallback } from '../../../../../../../lib/inbox/normalizer';
import { sendHmsiNotification } from '../../../../../../../lib/hmsiNotifications';
export const runtime = 'nodejs';
function fail(error: string, status = 400) { return NextResponse.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } }); }
function actor(request: Request) { return getAdminEmailFromCookie(request.headers.get('cookie')); }
function htmlEscape(value: string) { return value.replace(/[&<>'"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c] || c)); }
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const adminEmail = actor(request); if (!adminEmail) return fail('Admin authentication required.', 401); if (!hasSameOrigin(request)) return fail('Cross-site inbox replies are not allowed.', 403);
  const admin = getSupabaseAdmin(); if (!admin) return fail('The inbox database is not configured.', 503);
  const { id } = await context.params; const body = await request.json().catch(() => ({})); const replyMessage = cleanText(body.reply_message ?? body.body, 10000); if (!replyMessage) return fail('A reply message is required.');
  const thread = await admin.from('inbox_threads').select('id,channel_type,reply_destination,subject,sender_name,sender_identifier,status').eq('id', id).maybeSingle();
  if (thread.error) return fail('The inbox thread is temporarily unavailable.', 503); if (!thread.data) return fail('Inbox thread not found.', 404); if (thread.data.status === 'spam' || thread.data.status === 'archived') return fail('Archived or spam threads cannot receive replies.', 409);
  const messages = await admin.from('inbox_messages').select('id,external_message_id').eq('thread_id', id).order('created_at', { ascending: false }).limit(10);
  const destination = (thread.data.reply_destination || {}) as Record<string, unknown>;
  const outbound = await admin.from('inbox_messages').insert({ thread_id: id, direction: 'outbound', sender_name: 'Help Meet Shine Initiative', sender_identifier: adminEmail, body_text: replyMessage, raw_payload: { channel: thread.data.channel_type }, admin_user_id: adminEmail }).select('id,created_at').single();
  if (outbound.error || !outbound.data) return fail('The outbound reply could not be recorded.', 503);
  let delivery: { status: 'sent' | 'delivered' | 'failed'; destination: string; responseCode?: number; errorMessage?: string; messageId?: string | null };
  try {
    if ((thread.data.channel_type === 'email' || thread.data.channel_type === 'web_form') && typeof destination.email === 'string' && destination.email) {
      const latestExternal = messages.data?.find((item) => item.external_message_id)?.external_message_id || undefined;
      const subject = thread.data.subject ? (thread.data.subject.toLowerCase().startsWith('re:') ? thread.data.subject : `Re: ${thread.data.subject}`) : 'Reply from Help Meet Shine Initiative';
      const sent = await sendHmsiNotification({ sender: 'admin', to: [destination.email], subject, html: `<p>${htmlEscape(replyMessage).replace(/\n/g, '<br />')}</p>`, text: replyMessage, headers: latestExternal ? { 'In-Reply-To': latestExternal, References: latestExternal } : undefined, idempotencyKey: `hmsi-inbox-reply:${outbound.data.id}` });
      if (!sent.sent) throw new Error('HMSI email delivery is not configured.');
      delivery = { status: 'sent', destination: destination.email, messageId: sent.messageId };
    } else if (thread.data.channel_type === 'open_webhook' && typeof destination.callback_url === 'string') {
      const callbackUrl = await assertSafeCallbackUrl(destination.callback_url); const secret = typeof destination.webhook_secret === 'string' ? destination.webhook_secret : process.env.INBOX_WEBHOOK_SECRET?.trim(); if (!secret) throw new Error('The callback signing secret is not configured.');
      const payload = JSON.stringify({ thread_id: id, reply_message: replyMessage, sender: 'Help Meet Shine Initiative', timestamp: new Date().toISOString() }); const signature = signCallback(payload, secret); const response = await fetch(callbackUrl, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-HMSI-Signature': signature }, body: payload, signal: AbortSignal.timeout(10_000) }); if (!response.ok) throw new Error(`Callback returned HTTP ${response.status}.`); delivery = { status: 'delivered', destination: callbackUrl.toString(), responseCode: response.status };
    } else if (['whatsapp','social'].includes(thread.data.channel_type)) {
      const adapter = adapterFor(thread.data.channel_type); const result = await adapter.send({ destination: String(destination.whatsapp || destination.social || thread.data.sender_identifier), body: replyMessage, threadId: id }); if (!result.accepted) throw new Error(result.detail); delivery = { status: 'sent', destination: String(destination.whatsapp || destination.social || thread.data.sender_identifier) };
    } else throw new Error('No supported reply destination is configured for this thread.');
  } catch (error) { delivery = { status: 'failed', destination: String(destination.email || destination.callback_url || destination.whatsapp || destination.social || thread.data.sender_identifier), errorMessage: error instanceof Error ? error.message.slice(0, 500) : 'Delivery failed.' }; }
  await admin.from('inbox_delivery_logs').insert({ message_id: outbound.data.id, thread_id: id, channel_type: thread.data.channel_type, destination: delivery.destination, status: delivery.status, response_code: delivery.responseCode || null, error_message: delivery.errorMessage || null, attempt_count: 1 });
  if (delivery.status !== 'failed') await admin.from('inbox_threads').update({ status: 'replied', last_message_at: new Date().toISOString() }).eq('id', id);
  return NextResponse.json({ message: outbound.data, delivery }, { status: delivery.status === 'failed' ? 502 : 201 });
}
