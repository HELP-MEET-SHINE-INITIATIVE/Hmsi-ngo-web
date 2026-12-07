import { NextResponse } from 'next/server';
import { getSupabaseAdmin, hasSupabaseConfig } from '../../../lib/supabaseAdmin';
import { hasSameOrigin } from '../../../lib/editorialAdmin';
import { getNewsletterViewer, getNewsletterViewerPayload } from '../../../lib/newsletterAccess';
import { isUuid } from '../../../lib/volunteerAssignments';

export const runtime = 'nodejs';

function cleanText(value: unknown, maxLength: number) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

async function getViewer(request: Request, admin: NonNullable<ReturnType<typeof getSupabaseAdmin>>) {
  return getNewsletterViewer(request, admin, getNewsletterViewerPayload(request));
}

async function recordEvent(admin: NonNullable<ReturnType<typeof getSupabaseAdmin>>, newsId: string, action: string, viewer: { email: string; role: 'admin' | 'worker' | 'volunteer' | 'member' }, reason?: string) {
  await admin.from('news_approval_events').insert({ news_id: newsId, action, actor_email: viewer.email, actor_role: viewer.role, reason: reason || null });
}

export async function GET(request: Request) {
  if (!hasSupabaseConfig()) return NextResponse.json({ articles: [], setupRequired: true });
  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ articles: [], setupRequired: true });

  const url = new URL(request.url);
  const requestedId = cleanText(url.searchParams.get('id'), 80);
  const requestedLimit = Number(url.searchParams.get('limit'));
  const limit = Number.isInteger(requestedLimit) && requestedLimit > 0 ? Math.min(requestedLimit, 100) : null;
  const viewer = await getViewer(request, admin);
  let query = admin
    .from('news_articles')
    .select('id,headline,summary,body,body_format,category,image_url,author_name,author_email,author_role,status,rejection_reason,approved_by,approved_at,published_at,source_name,source_url,source_urls,source_published_at,verification_status,verification_notes,verified_source_count,research_task_id,reviewed_at,created_at,updated_at')
    .order('published_at', { ascending: false, nullsFirst: false });

  if (requestedId) {
    query = query.eq('id', requestedId);
  }

  if (!viewer) {
    // Public readers must see only explicitly published records. Approved-but-unpublished
    // content remains private to the editorial workflow.
    query = query.eq('status', 'published');
  } else if (viewer.role !== 'admin') {
    query = query.eq('author_email', viewer.email);
  }

  if (!requestedId && limit) query = query.limit(limit);

  const { data, error } = await query;
  if (error) {
    console.error('[News] Failed to load articles:', error.message);
    return NextResponse.json({ error: 'News is temporarily unavailable.' }, { status: 503 });
  }

  return NextResponse.json({ articles: data || [], viewerRole: viewer?.role || 'public', setupRequired: false });
}

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: 'Cross-site news submissions are not allowed.' }, { status: 403 });
  if (!hasSupabaseConfig()) return NextResponse.json({ error: 'News publishing is not configured yet.' }, { status: 503 });
  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ error: 'News publishing is not configured yet.' }, { status: 503 });

  const viewer = await getViewer(request, admin);
  if (!viewer) return NextResponse.json({ error: 'Only the administrator and approved active HMSI members, workers, or volunteers can submit news.' }, { status: 403 });

  const payload = await request.json().catch(() => ({}));
  const headline = cleanText(payload.headline, 220);
  const summary = cleanText(payload.summary, 500);
  const body = cleanText(payload.body, 10000);
  const category = cleanText(payload.category, 100) || 'HMSI news';
  const imageUrl = cleanText(payload.image_url, 500) || null;

  if (headline.length < 8 || summary.length < 20 || body.length < 50) {
    return NextResponse.json({ error: 'Add a headline of at least 8 characters, a summary of at least 20 characters, and news copy of at least 50 characters.' }, { status: 400 });
  }

  const isAdmin = viewer.role === 'admin';
  if (isAdmin && !imageUrl) {
    return NextResponse.json({ error: 'Choose a primary news image before publishing. It will be used on the public headline card and article page.' }, { status: 400 });
  }
  const { data: article, error } = await admin.from('news_articles').insert({
    headline,
    summary,
    body,
    category,
    image_url: imageUrl,
    author_name: viewer.name,
    author_email: viewer.email,
    author_role: viewer.role,
    status: isAdmin ? 'published' : 'pending_admin_approval',
    verification_status: isAdmin ? 'admin_verified' : 'not_reviewed',
    approved_by: isAdmin ? viewer.email : null,
    approved_at: isAdmin ? new Date().toISOString() : null,
    reviewed_at: isAdmin ? new Date().toISOString() : null,
    published_at: isAdmin ? new Date().toISOString() : null,
  }).select('id,headline,status').single();

  if (error || !article) {
    console.error('[News] Failed to create article:', error?.message);
    return NextResponse.json({ error: 'Unable to submit this news article.' }, { status: 500 });
  }

  await recordEvent(admin, article.id, isAdmin ? 'published' : 'submitted', viewer);
  return NextResponse.json({ article, message: isAdmin ? 'News published.' : 'News submitted for administrator approval.' }, { status: 201 });
}

export async function PATCH(request: Request) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: 'Cross-site news review actions are not allowed.' }, { status: 403 });
  if (!hasSupabaseConfig()) return NextResponse.json({ error: 'News publishing is not configured yet.' }, { status: 503 });
  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ error: 'News publishing is not configured yet.' }, { status: 503 });

  const viewer = await getViewer(request, admin);
  if (!viewer || viewer.role !== 'admin') return NextResponse.json({ error: 'Only the administrator can approve, reject, or publish news.' }, { status: 403 });

  const payload = await request.json().catch(() => ({}));
  const id = cleanText(payload.id, 80);
  const action = payload.action === 'approve' || payload.action === 'reject' || payload.action === 'publish' || payload.action === 'save_image' ? payload.action : '';
  const reason = cleanText(payload.reason, 500);
  const suppliedImageUrl = cleanText(payload.image_url, 500) || null;
  if (!id || !isUuid(id) || !action) return NextResponse.json({ error: 'A valid news article and review action are required.' }, { status: 400 });
  if (action === 'reject' && reason.length < 3) return NextResponse.json({ error: 'Add a short reason when requesting changes or rejecting news.' }, { status: 400 });
  if (action === 'save_image' && !suppliedImageUrl) return NextResponse.json({ error: 'Choose a primary news image before saving.' }, { status: 400 });

  const { data: existing, error: lookupError } = await admin.from('news_articles').select('id,status,verification_status,image_url').eq('id', id).maybeSingle();
  if (lookupError || !existing) return NextResponse.json({ error: 'News article not found.' }, { status: 404 });
  if (existing.status === 'published' && action !== 'save_image' && action !== 'reject') return NextResponse.json({ error: 'Published news can only have its primary image updated or be permanently deleted.' }, { status: 409 });

  const isPublishing = action === 'publish';
  const isSavingImage = action === 'save_image';
  if (isPublishing && existing.status !== 'approved') return NextResponse.json({ error: 'Approve the news article before publishing it.' }, { status: 409 });
  const primaryImageUrl = suppliedImageUrl || existing.image_url || null;
  if (isPublishing && !primaryImageUrl) return NextResponse.json({ error: 'Add a primary news image before publishing. It will be used on the public headline card and article page.' }, { status: 400 });
  if (action === 'reject') {
    const { data: deleted, error: deleteError } = await admin.from('news_articles').delete().eq('id', id).select('id').maybeSingle();
    if (deleteError) {
      console.error('[News] Failed to permanently delete rejected article:', deleteError.message);
      return NextResponse.json({ error: 'Unable to permanently delete this news article.' }, { status: 500 });
    }
    if (!deleted) return NextResponse.json({ error: 'News article not found.' }, { status: 404 });
    return NextResponse.json({ deleted: true, id, message: 'News article permanently deleted.' });
  }

  const nextStatus = isPublishing ? 'published' : 'approved';

  const updates = isSavingImage ? {
    image_url: primaryImageUrl,
  } : {
    status: nextStatus,
    image_url: primaryImageUrl,
    rejection_reason: null,
    verification_status: 'admin_verified',
    approved_by: viewer.email,
    approved_at: new Date().toISOString(),
    reviewed_at: new Date().toISOString(),
    published_at: isPublishing ? new Date().toISOString() : null,
  };

  const { data: article, error } = await admin.from('news_articles').update(updates).eq('id', id).select('id,headline,status,image_url').single();

  if (error || !article) {
    console.error('[News] Failed to review article:', error?.message);
    return NextResponse.json({ error: 'Unable to update this news article.' }, { status: 500 });
  }

  await recordEvent(admin, id, isSavingImage ? 'primary_image_updated' : isPublishing ? 'published' : 'approved', viewer, reason);
  return NextResponse.json({ article, message: isSavingImage ? 'Primary news image saved. Public headline surfaces will use it.' : isPublishing ? 'News published with its primary image.' : 'News approved. Add or confirm the primary image, then publish it when it is ready.' });
}

export async function DELETE(request: Request) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: 'Cross-site news deletion is not allowed.' }, { status: 403 });
  if (!hasSupabaseConfig()) return NextResponse.json({ error: 'News publishing is not configured yet.' }, { status: 503 });
  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ error: 'News publishing is not configured yet.' }, { status: 503 });
  const viewer = await getViewer(request, admin);
  if (!viewer || viewer.role !== 'admin') return NextResponse.json({ error: 'Only the administrator can delete news.' }, { status: 403 });
  const payload = await request.json().catch(() => ({}));
  const id = cleanText(payload.id, 80);
  if (!isUuid(id)) return NextResponse.json({ error: 'A valid news article ID is required.' }, { status: 400 });
  const { data, error } = await admin.from('news_articles').delete().eq('id', id).select('id').maybeSingle();
  if (error) {
    console.error('[News] Failed to permanently delete article:', error.message);
    return NextResponse.json({ error: 'Unable to permanently delete this news article.' }, { status: 500 });
  }
  if (!data) return NextResponse.json({ error: 'News article not found.' }, { status: 404 });
  return NextResponse.json({ deleted: true, id, message: 'News article permanently deleted.' });
}
