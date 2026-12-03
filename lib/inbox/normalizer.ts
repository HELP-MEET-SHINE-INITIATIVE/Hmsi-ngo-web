import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import type { SupabaseClient } from '@supabase/supabase-js';

export type ChannelType = 'open_webhook' | 'email' | 'web_form' | 'whatsapp' | 'social' | 'custom';
export type TrustLevel = 'verified_partner' | 'standard' | 'unverified_external';
export type ReplyDestination = { email?: string; callback_url?: string; webhook_secret?: string; whatsapp?: string; social?: string; preferred_channel?: string };
export type NormalizedMessage = {
  channelType: ChannelType;
  trustLevel: TrustLevel;
  senderName: string;
  senderIdentifier: string;
  subject: string | null;
  bodyText: string;
  replyDestination: ReplyDestination;
  externalMessageId: string | null;
  rawPayload: Record<string, unknown>;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MAX_INBOX_PAYLOAD_BYTES = 100_000;
export const EMAIL_WEBHOOK_MAX_CLOCK_SKEW_SECONDS = 300;
const MAX_BODY = MAX_INBOX_PAYLOAD_BYTES;
const MAX_PAYLOAD = MAX_INBOX_PAYLOAD_BYTES;
const buckets = new Map<string, { started: number; count: number }>();

export function cleanText(value: unknown, max: number): string {
  return String(value ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max);
}
export function sanitizeHtmlToText(value: unknown): string {
  return cleanText(String(value ?? '').replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/&(?:nbsp|#160);/gi, ' ').replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;/gi, '"').replace(/&#39;/gi, "'"), MAX_BODY).replace(/[ \t]+/g, ' ').replace(/\n\s*\n\s*\n/g, '\n\n');
}
export function isValidEmail(value: string) { return value.length <= 320 && EMAIL.test(value); }
export function requestSize(request: Request): number { return Number(request.headers.get('content-length') || 0); }
export async function readBodyWithinLimit(request: Request, maxBytes = MAX_INBOX_PAYLOAD_BYTES): Promise<string> {
  const declaredLength = Number(request.headers.get('content-length') || 0);
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) throw new Error('PAYLOAD_TOO_LARGE');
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
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error('PAYLOAD_TOO_LARGE');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(body);
}
export function parseWebhookTimestamp(value: string | null, nowMs = Date.now()): number {
  if (!value || !/^\d+$/.test(value)) throw new Error('INVALID_WEBHOOK_TIMESTAMP');
  const seconds = Number(value);
  if (!Number.isSafeInteger(seconds)) throw new Error('INVALID_WEBHOOK_TIMESTAMP');
  if (Math.abs(nowMs - seconds * 1000) > EMAIL_WEBHOOK_MAX_CLOCK_SKEW_SECONDS * 1000) throw new Error('STALE_WEBHOOK_TIMESTAMP');
  return seconds;
}
export function buildEmailWebhookSigningInput(timestamp: string, eventId: string, rawBody: string): string {
  return `${timestamp}.${eventId}.${rawBody}`;
}
export function allowRate(key: string, limit = 20, windowMs = 60_000): boolean {
  const now = Date.now();
  const current = buckets.get(key);
  if (!current || now - current.started >= windowMs) { buckets.set(key, { started: now, count: 1 }); return true; }
  if (current.count >= limit) return false;
  current.count += 1;
  return true;
}
export function getClientKey(request: Request, senderIdentifier = ''): string {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return `${forwarded || request.headers.get('x-real-ip') || 'unknown'}:${senderIdentifier.slice(0, 120).toLowerCase()}`;
}
export function deterministicThreadKey(input: { channelType: ChannelType; senderIdentifier: string; externalMessageId?: string | null; inReplyTo?: string | null; references?: string | null }) {
  const basis = input.inReplyTo?.trim() || input.references?.trim() || input.externalMessageId?.trim() || `${input.channelType}:${input.senderIdentifier.trim().toLowerCase()}`;
  return createHash('sha256').update(basis).digest('hex');
}
export function normalizeIncoming(input: Record<string, unknown>, options: { channelType: ChannelType; trustLevel: TrustLevel; rawPayload?: Record<string, unknown> }): NormalizedMessage {
  const senderName = cleanText(input.senderName ?? input.sender_name ?? input.fromName ?? 'Unknown sender', 200) || 'Unknown sender';
  const senderIdentifier = cleanText(input.senderIdentifier ?? input.sender_identifier ?? input.from ?? input.email ?? input.phone, 320).toLowerCase();
  const bodyText = sanitizeHtmlToText(input.bodyText ?? input.body_text ?? input.text ?? input.html ?? input.body ?? input.message);
  if (!senderIdentifier || !bodyText) throw new Error('A sender and non-empty message body are required.');
  if (options.channelType === 'email' && !isValidEmail(senderIdentifier)) throw new Error('A valid sender email is required.');
  const subject = cleanText(input.subject, 240) || null;
  const destination = (input.replyDestination ?? input.reply_destination ?? {}) as ReplyDestination;
  if (destination.email && !isValidEmail(cleanText(destination.email, 320))) throw new Error('The reply email address is invalid.');
  return { channelType: options.channelType, trustLevel: options.trustLevel, senderName, senderIdentifier, subject, bodyText, replyDestination: destination, externalMessageId: cleanText(input.externalMessageId ?? input.external_message_id ?? input.messageId, 500) || null, rawPayload: options.rawPayload || {} };
}
export async function resolvePartner(admin: SupabaseClient, authorization: string | null) {
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() || '';
  if (!token || token.length < 20 || token.length > 300) return null;
  const hash = createHash('sha256').update(token).digest('hex');
  const result = await admin.from('partner_api_keys').select('id,partner_name,key_prefix,webhook_secret,is_active').eq('key_hash', hash).eq('is_active', true).maybeSingle();
  if (result.error || !result.data) return null;
  await admin.from('partner_api_keys').update({ last_used_at: new Date().toISOString() }).eq('id', result.data.id);
  return result.data;
}
export async function persistNormalized(admin: SupabaseClient, message: NormalizedMessage, threadKey: string) {
  const threadResult = await admin.from('inbox_threads').upsert({ thread_key: threadKey, channel_type: message.channelType, trust_level: message.trustLevel, sender_name: message.senderName, sender_identifier: message.senderIdentifier, reply_destination: message.replyDestination, subject: message.subject, status: 'unread', last_message_at: new Date().toISOString() }, { onConflict: 'thread_key' }).select('id,thread_key').single();
  if (threadResult.error || !threadResult.data) throw new Error('The inbox thread could not be saved.');
  const insert = await admin.from('inbox_messages').insert({ thread_id: threadResult.data.id, direction: 'inbound', sender_name: message.senderName, sender_identifier: message.senderIdentifier, body_text: message.bodyText, raw_payload: message.rawPayload, external_message_id: message.externalMessageId }).select('id,thread_id,created_at').single();
  if (insert.error) {
    if (insert.error.code === '23505' && message.externalMessageId) return { thread: threadResult.data, message: null, duplicate: true };
    throw new Error('The inbox message could not be saved.');
  }
  return { thread: threadResult.data, message: insert.data, duplicate: false };
}
function isPrivateIp(address: string) {
  if (net.isIPv4(address)) { const [a, b] = address.split('.').map(Number); return a === 10 || a === 127 || a === 169 && b === 254 || a === 192 && b === 168 || a === 172 && b >= 16 && b <= 31 || a === 0; }
  if (net.isIPv6(address)) { const normalized = address.toLowerCase(); return normalized === '::1' || normalized.startsWith('fc') || normalized.startsWith('fd') || normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb'); }
  return true;
}
export async function assertSafeCallbackUrl(value: unknown): Promise<URL> {
  const url = new URL(cleanText(value, 2000));
  if (url.protocol !== 'https:' || url.username || url.password || url.port === '80' || url.port === '21') throw new Error('Callback URL must use HTTPS without credentials or unsafe ports.');
  if (url.hostname === 'localhost' || url.hostname.endsWith('.localhost') || net.isIP(url.hostname) && isPrivateIp(url.hostname)) throw new Error('Callback URL points to a private or local network.');
  const addresses = await dns.lookup(url.hostname, { all: true });
  if (!addresses.length || addresses.some((entry) => isPrivateIp(entry.address))) throw new Error('Callback URL resolves to a private or local network.');
  return url;
}
export function signCallback(payload: string, secret: string) { return createHmac('sha256', secret).update(payload).digest('hex'); }
export function safeCompare(left: string, right: string) { const a = Buffer.from(left); const b = Buffer.from(right); return a.length === b.length && timingSafeEqual(a, b); }
export function payloadWithinLimit(request: Request) { return requestSize(request) <= MAX_PAYLOAD; }
