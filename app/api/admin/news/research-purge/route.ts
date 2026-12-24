import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '../../../../../lib/supabaseAdmin';
import { getEditorialAdmin, hasSameOrigin } from '../../../../../lib/editorialAdmin';
import { recordAssistantAudit } from '../../../../../lib/hmsiAssistant';

export const runtime = 'nodejs';
export const maxDuration = 60;

export const PURGE_CONFIRMATION = 'DELETE_AI_GENERATED_NEWS';
const BATCH_SIZE = 100;
const MAX_BATCHES = 200;
// Statuses that are not live on the public site. Published items are only included when explicitly requested.
const NON_PUBLISHED_STATUSES = ['draft', 'pending_admin_approval', 'pending_editorial_review', 'revision_requested', 'approved', 'rejected', 'archived'];

function responseError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status, headers: { 'Cache-Control': 'no-store' } });
}

// "AI-generated" = drafts created by the research pipeline or by the operator assistant.
export const AI_GENERATED_FILTER = 'research_task_id.not.is.null,source_name.eq."HMSI Assistant research"';

type Options = { includePublished: boolean; createdBefore: string | null };

// Builds a chainable Supabase query for the AI-generated rows that the purge may remove.
function scopedQuery(admin: NonNullable<ReturnType<typeof getSupabaseAdmin>>, options: Options, select: string, count?: 'exact') {
  let query = count
    ? admin.from('news_articles').select(select, { count, head: true })
    : admin.from('news_articles').select(select);
  query = query.or(AI_GENERATED_FILTER).in('status', options.includePublished ? [...NON_PUBLISHED_STATUSES, 'published'] : NON_PUBLISHED_STATUSES);
  if (options.createdBefore) query = query.lt('created_at', options.createdBefore);
  return query;
}

export async function POST(request: Request) {
  const actor = getEditorialAdmin(request);
  if (!actor) return responseError('Admin authentication required.', 401);
  if (!hasSameOrigin(request)) return responseError('Cross-site purge requests are not allowed.', 403);

  const admin = getSupabaseAdmin();
  if (!admin) return responseError('Supabase is not configured on the server.', 503);

  const payload = await request.json().catch(() => ({}));
  const dryRun = payload.dryRun !== false;
  const options: Options = {
    includePublished: payload.includePublished === true,
    createdBefore: typeof payload.createdBefore === 'string' && !Number.isNaN(Date.parse(payload.createdBefore)) ? new Date(payload.createdBefore).toISOString() : null,
  };

  if (!dryRun && payload.confirm !== PURGE_CONFIRMATION) {
    return responseError(`Permanent deletion requires confirm: "${PURGE_CONFIRMATION}". Run a dry run first.`);
  }

  try {
    const counted = await scopedQuery(admin, options, 'id', 'exact');
    if (counted.error) throw counted.error;
    const matched = counted.count ?? 0;

    if (dryRun) {
      return NextResponse.json({ ok: true, dryRun: true, matched, options: { includePublished: options.includePublished, createdBefore: options.createdBefore } }, { headers: { 'Cache-Control': 'no-store' } });
    }

    let deleted = 0;
    for (let batch = 0; batch < MAX_BATCHES; batch += 1) {
      const { data: rows, error: lookupError } = await scopedQuery(admin, options, 'id').order('created_at', { ascending: true }).limit(BATCH_SIZE);
      if (lookupError) throw lookupError;
      if (!rows?.length) break;
      const ids = (rows as unknown as Array<{ id: string }>).map((row) => row.id);
      // news_approval_events rows are removed by the database cascade.
      const { data: removed, error: deleteError } = await admin.from('news_articles').delete().in('id', ids).select('id');
      if (deleteError) throw deleteError;
      deleted += removed?.length ?? 0;
    }

    await recordAssistantAudit({
      actorEmail: actor,
      action: 'news_ai_generated_purged',
      details: { deleted, includePublished: options.includePublished, createdBefore: options.createdBefore },
    });

    return NextResponse.json({ ok: true, dryRun: false, matched, deleted, message: `Permanently deleted ${deleted} AI-generated news record${deleted === 1 ? '' : 's'}.` }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
  } catch (cause) {
    console.error('[News purge] Failed:', cause instanceof Error ? cause.message : 'unknown');
    return responseError('AI-generated news purge failed. Check the database and retry the dry run before deleting again.', 500);
  }
}
