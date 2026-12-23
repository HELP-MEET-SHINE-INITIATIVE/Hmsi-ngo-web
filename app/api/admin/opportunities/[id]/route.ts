import { NextResponse } from 'next/server';
import { getAdminEmailFromCookie } from '../../../../../lib/adminSession';
import { isMissingColumnError, recordAdminAction } from '../../../../../lib/adminAudit';
import { hasSameOrigin } from '../../../../../lib/editorialAdmin';
import { getSupabaseAdmin, getSupabaseStorageBucket } from '../../../../../lib/supabaseAdmin';

export const runtime = 'nodejs';
const NO_STORE = { 'Cache-Control': 'no-store' };
const ALLOWED_STATUSES = new Set(['draft', 'open', 'closed']);

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const adminEmail = getAdminEmailFromCookie(request.headers.get('cookie'));
  if (!adminEmail) {
    return NextResponse.json({ error: 'Admin authentication required.' }, { status: 401, headers: NO_STORE });
  }
  if (!hasSameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-site opportunity updates are not allowed.' }, { status: 403, headers: NO_STORE });
  }
  const admin = getSupabaseAdmin();
  if (!admin) {
    return NextResponse.json({ error: 'Supabase is not configured on the server.' }, { status: 503, headers: NO_STORE });
  }

  try {
    const { id } = await params;
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400, headers: NO_STORE });
    }
    const status = String((body as { status?: unknown }).status || '').trim().toLowerCase();
    if (!ALLOWED_STATUSES.has(status)) {
      return NextResponse.json({ error: 'Choose draft, open, or closed.' }, { status: 400, headers: NO_STORE });
    }

    const existing = await admin.from('opportunities').select('id,status').eq('id', id).maybeSingle();
    if (existing.error) throw existing.error;
    if (!existing.data) {
      return NextResponse.json({ error: 'Opportunity was not found.' }, { status: 404, headers: NO_STORE });
    }

    const nowIso = new Date().toISOString();
    const richUpdate = status === 'closed'
      ? { status, archived_at: nowIso, archived_by: adminEmail }
      : { status, archived_at: null, archived_by: null };

    let updated = await admin
      .from('opportunities')
      .update(richUpdate)
      .eq('id', id)
      .select('id,status')
      .maybeSingle();

    if (isMissingColumnError(updated.error)) {
      updated = await admin
        .from('opportunities')
        .update({ status })
        .eq('id', id)
        .select('id,status')
        .maybeSingle();
    }

    if (updated.error) throw updated.error;
    if (!updated.data) {
      return NextResponse.json({ error: 'Opportunity was not found.' }, { status: 404, headers: NO_STORE });
    }

    await recordAdminAction(admin, {
      actorEmail: adminEmail,
      entityType: 'opportunity',
      entityId: id,
      action: 'status_changed',
      previousStatus: existing.data.status,
      nextStatus: status,
    });

    return NextResponse.json({ opportunity: updated.data }, { headers: NO_STORE });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown database error';
    console.error('[Admin] Failed to update opportunity:', message);
    return NextResponse.json({ error: 'We could not update this opportunity right now.' }, { status: 500, headers: NO_STORE });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const adminEmail = getAdminEmailFromCookie(request.headers.get('cookie'));
  if (!adminEmail) {
    return NextResponse.json({ error: 'Admin authentication required.' }, { status: 401, headers: NO_STORE });
  }
  if (!hasSameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-site opportunity deletion is not allowed.' }, { status: 403, headers: NO_STORE });
  }
  const admin = getSupabaseAdmin();
  if (!admin) {
    return NextResponse.json({ error: 'Supabase is not configured on the server.' }, { status: 503, headers: NO_STORE });
  }

  try {
    const { id } = await params;
    const { data: existing, error: lookupError } = await admin
      .from('opportunities')
      .select('id,status,image_path')
      .eq('id', id)
      .maybeSingle();
    if (lookupError) throw lookupError;
    if (!existing) {
      return NextResponse.json({ error: 'Opportunity was not found.' }, { status: 404, headers: NO_STORE });
    }

    const linked = await admin.from('opportunity_applications').select('id').eq('opportunity_id', id);
    const linkedApplicationCount = Array.isArray(linked.data) ? linked.data.length : 0;

    const { data: deleted, error: deleteError } = await admin
      .from('opportunities')
      .delete()
      .eq('id', id)
      .select('id')
      .maybeSingle();
    if (deleteError) throw deleteError;
    if (!deleted) {
      return NextResponse.json({ error: 'Opportunity was not found.' }, { status: 404, headers: NO_STORE });
    }

    if (existing.image_path) {
      const { error: storageError } = await admin.storage.from(getSupabaseStorageBucket()).remove([existing.image_path]);
      if (storageError) console.warn('[Admin] Opportunity image cleanup failed:', storageError.message);
    }

    await recordAdminAction(admin, {
      actorEmail: adminEmail,
      entityType: 'opportunity',
      entityId: id,
      action: 'deleted',
      previousStatus: existing.status,
      metadata: { linkedApplicationCount },
    });

    return NextResponse.json({ deleted: true, id: deleted.id, linkedApplicationCount }, { headers: NO_STORE });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown database error';
    console.error('[Admin] Failed to delete opportunity:', message);
    return NextResponse.json({ error: 'We could not delete this opportunity right now.' }, { status: 500, headers: NO_STORE });
  }
}
