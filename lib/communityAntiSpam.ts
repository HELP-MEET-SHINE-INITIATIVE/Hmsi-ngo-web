import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';

const MINUTE_LIMIT = 3;
const HOURLY_LIMIT = 30;
export function normalizeCommunityContent(content: string) { return content.replace(/\s+/g, ' ').trim(); }
export function communityContentHash(content: string) { return createHash('sha256').update(normalizeCommunityContent(content).toLowerCase()).digest('hex'); }

type AntiSpamResult = { allowed: true } | { allowed: false; error: string; status: number };

/** Limits how often one author can post across the role rooms, and blocks repeats within an hour. */
export async function checkRoomAntiSpam(admin: SupabaseClient, authorId: string, content: string): Promise<AntiSpamResult> {
  const now = Date.now();
  const recent = await admin.from('role_room_messages').select('content,created_at').eq('author_auth_user_id', authorId).gte('created_at', new Date(now - 60 * 60 * 1000).toISOString()).order('created_at', { ascending: false }).limit(HOURLY_LIMIT);
  if (recent.error) return { allowed: false, error: 'Anti-spam protection is temporarily unavailable.', status: 503 };
  const messages = recent.data || [];
  if (messages.filter((message) => new Date(message.created_at).getTime() > now - 60 * 1000).length >= MINUTE_LIMIT) return { allowed: false, error: 'Please wait a minute before posting again.', status: 429 };
  if (messages.length >= HOURLY_LIMIT) return { allowed: false, error: 'The hourly room posting limit has been reached. Please try again later.', status: 429 };
  const hash = communityContentHash(content);
  if (messages.some((message) => communityContentHash(message.content) === hash)) return { allowed: false, error: 'The same content was recently posted. Please add a meaningful update instead.', status: 409 };
  return { allowed: true };
}
