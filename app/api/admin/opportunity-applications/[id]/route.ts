import { NextResponse } from 'next/server';
import { getAdminEmailFromCookie } from '../../../../../lib/adminSession';
import { archiveRejectedBeforeDelete, isMissingColumnError, recordAdminAction } from '../../../../../lib/adminAudit';
import { hasSameOrigin } from '../../../../../lib/editorialAdmin';
import { opportunityReviewTemplate, sendHmsiNotification } from '../../../../../lib/hmsiNotifications';
import { getSupabaseAdmin } from '../../../../../lib/supabaseAdmin';

export const runtime = 'nodejs';
const NO_STORE = { 'Cache-Control': 'no-store' };
const REVIEW_STATUSES = new Set(['approved', 'rejected']);

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const adminEmail = getAdminEmailFromCookie(request.headers.get('cookie'));
  if (!adminEmail) {
    return NextResponse.json({ error: 'Admin authentication required.' }, { status: 401, headers: NO_STORE });
  }
  if (!hasSameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-site application updates are not allowed.' }, { status: 403, headers: NO_STORE });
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
    const payload = body as { status?: unknown; reason?: unknown };
    const status = String(payload.status || '').trim().toLowerCase();
    const reason = typeof payload.reason === 'string' ? payload.reason.trim().slice(0, 500) : '';
    if (!REVIEW_STATUSES.has(status)) {
      return NextResponse.json({ error: 'Choose approved or rejected.' }, { status: 400, headers: NO_STORE });
    }

    const { data: existing, error: lookupError } = await admin
      .from('opportunity_applications')
      .select('id,opportunity_id,applicant_name,applicant_email,applicant_role,status')
      .eq('id', id)
      .maybeSingle();
    if (lookupError) throw lookupError;
    if (!existing) {
      return NextResponse.json({ error: 'Application was not found.' }, { status: 404, headers: NO_STORE });
    }
    if (existing.status !== 'pending') {
      return NextResponse.json({ error: 'This application has already been reviewed.' }, { status: 409, headers: NO_STORE });
    }

    const nowIso = new Date().toISOString();
    const baseSelect = 'id,opportunity_id,applicant_name,applicant_email,applicant_role,status,reviewed_at';
    const richUpdate = {
      status,
      reviewed_at: nowIso,
      reviewed_by: adminEmail,
      rejection_reason: status === 'rejected' && reason ? reason : null,
    };

    let updated = await admin
      .from('opportunity_applications')
      .update(richUpdate)
      .eq('id', id)
      .eq('status', 'pending')
      .select(`${baseSelect},reviewed_by,rejection_reason`)
      .maybeSingle();

    if (isMissingColumnError(updated.error)) {
      updated = await admin
        .from('opportunity_applications')
        .update({ status, reviewed_at: nowIso })
        .eq('id', id)
        .eq('status', 'pending')
        .select(baseSelect)
        .maybeSingle() as typeof updated;
    }

    if (updated.error) throw updated.error;
    if (!updated.data) {
      return NextResponse.json({ error: 'This application has already been reviewed.' }, { status: 409, headers: NO_STORE });
    }

    await recordAdminAction(admin, {
      actorEmail: adminEmail,
      entityType: 'opportunity_application',
      entityId: id,
      action: status === 'approved' ? 'approved' : 'rejected',
      previousStatus: 'pending',
      nextStatus: status,
      note: status === 'rejected' && reason ? reason : null,
      metadata: { opportunityId: existing.opportunity_id, role: existing.applicant_role },
    });

    let notification: { sent: boolean; reason?: string; error?: string } = { sent: false, reason: 'missing_email' };
    if (existing.applicant_email) {
      const opportunity = await admin
        .from('opportunities')
        .select('title')
        .eq('id', existing.opportunity_id)
        .maybeSingle();
      const opportunityTitle = opportunity.data?.title || 'HMSI opportunity';
      const role = existing.applicant_role === 'worker' ? 'worker' : 'volunteer';
      const emailContent = opportunityReviewTemplate({
        name: existing.applicant_name || 'Applicant',
        opportunityTitle,
        role,
        status: status as 'approved' | 'rejected',
        reason: status === 'rejected' && reason ? reason : null,
      });
      try {
        const result = await sendHmsiNotification({
          sender: 'notifications',
          to: [existing.applicant_email],
          subject: status === 'approved'
            ? `Your HMSI application for ${opportunityTitle} was approved`
            : `Update on your HMSI application for ${opportunityTitle}`,
          ...emailContent,
          idempotencyKey: `opportunity_review_${id}_${status}`,
        });
        notification = result.sent ? { sent: true } : { sent: false, reason: result.reason };
      } catch (mailError) {
        notification = { sent: false, error: mailError instanceof Error ? mailError.message : 'delivery unavailable' };
      }
    }

    return NextResponse.json({ application: updated.data, notification }, { headers: NO_STORE });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown database error';
    console.error('[Admin] Failed to review opportunity application:', message);
    return NextResponse.json({ error: 'We could not review this application right now.' }, { status: 500, headers: NO_STORE });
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
    return NextResponse.json({ error: 'Cross-site application deletion is not allowed.' }, { status: 403, headers: NO_STORE });
  }
  const admin = getSupabaseAdmin();
  if (!admin) {
    return NextResponse.json({ error: 'Supabase is not configured on the server.' }, { status: 503, headers: NO_STORE });
  }

  try {
    const { id } = await params;
    const { data: existing, error: lookupError } = await admin
      .from('opportunity_applications')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (lookupError) throw lookupError;
    if (!existing) {
      return NextResponse.json({ error: 'Application was not found.' }, { status: 404, headers: NO_STORE });
    }
    if (existing.status === 'approved') {
      return NextResponse.json({ error: 'Approved applications are retained for audit history and cannot be deleted here.' }, { status: 409, headers: NO_STORE });
    }

    if (!await archiveRejectedBeforeDelete(admin, 'opportunity_applications', existing)) {
      return NextResponse.json({ error: 'The 30-day archive copy could not be saved, so nothing was deleted. Please try again.' }, { status: 503, headers: NO_STORE });
    }

    const { data: deleted, error: deleteError } = await admin
      .from('opportunity_applications')
      .delete()
      .eq('id', id)
      .neq('status', 'approved')
      .select('id')
      .maybeSingle();
    if (deleteError) throw deleteError;
    if (!deleted) {
      return NextResponse.json({ error: 'Application could not be deleted or was already approved.' }, { status: 409, headers: NO_STORE });
    }

    await recordAdminAction(admin, {
      actorEmail: adminEmail,
      entityType: 'opportunity_application',
      entityId: id,
      action: 'deleted',
      previousStatus: existing.status,
      metadata: {
        opportunityId: existing.opportunity_id,
        archivedForRetention: existing.status === 'rejected',
      },
    });

    return NextResponse.json(
      { deleted: true, id: deleted.id, archived: existing.status === 'rejected' },
      { headers: NO_STORE },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown database error';
    console.error('[Admin] Failed to delete opportunity application:', message);
    return NextResponse.json({ error: 'We could not delete this application right now.' }, { status: 500, headers: NO_STORE });
  }
}
