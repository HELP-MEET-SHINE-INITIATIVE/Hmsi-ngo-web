import { NextResponse } from 'next/server';
import { getAdminEmailFromCookie } from '../../../../../lib/adminSession';
import { archiveRejectedBeforeDelete, recordAdminAction } from '../../../../../lib/adminAudit';
import { getSupabaseAdmin } from '../../../../../lib/supabaseAdmin';
import { createOnboardingInvitation } from '../../../../../lib/onboarding';
import { sendHmsiNotification, workerWelcomeTemplate } from '../../../../../lib/hmsiNotifications';
import { hasSameOrigin } from '../../../../../lib/editorialAdmin';
import { blockApprovedContact, syncApprovedContact } from '../../../../../lib/approvedContacts';

export const runtime = 'nodejs';
const NO_STORE = { 'Cache-Control': 'no-store' };
const ALLOWED_STATUSES = new Set(['pending', 'approved', 'rejected']);
const PUBLISHER_ROLES = new Set(['community_publisher', 'humanitarian_activist', 'independent_field_reporter']);

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!getAdminEmailFromCookie(request.headers.get('cookie'))) {
    return NextResponse.json({ error: 'Admin authentication required.' }, { status: 401, headers: NO_STORE });
  }
  if (!hasSameOrigin(request)) return NextResponse.json({ error: 'Cross-site volunteer updates are not allowed.' }, { status: 403, headers: NO_STORE });

  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ error: 'Supabase is not configured on the server.' }, { status: 503, headers: NO_STORE });

  try {
    const { id } = await params;
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400, headers: NO_STORE });
    const accessStatus = body.accessStatus === 'banned' || body.accessStatus === 'active' ? body.accessStatus : null;
    const status = String(body.status || '').toLowerCase();
    const publisherRole = body.publisherRole === null || body.publisherRole === '' ? null : PUBLISHER_ROLES.has(body.publisherRole) ? body.publisherRole : undefined;
    if (!accessStatus && !ALLOWED_STATUSES.has(status) && publisherRole === undefined) return NextResponse.json({ error: 'Invalid volunteer update.' }, { status: 400, headers: NO_STORE });

    const { data: application, error: applicationError } = await admin
      .from('volunteer_applications')
      .select('id,name,email,phone,location,applicant_role,status,account_status,publisher_role')
      .eq('id', id)
      .maybeSingle();
    if (applicationError) throw applicationError;
    if (!application) return NextResponse.json({ error: 'This application was not found.' }, { status: 404, headers: NO_STORE });

    const canManagePublisherRole = publisherRole !== undefined && application.applicant_role === 'volunteer' && (status === 'approved' || application.status === 'approved') && (accessStatus === 'active' || application.account_status === 'active');
    if (publisherRole !== undefined && !canManagePublisherRole) return NextResponse.json({ error: 'Publisher pathways can be assigned only to approved active volunteer accounts.' }, { status: 409, headers: NO_STORE });
    if (!accessStatus && publisherRole === undefined && ALLOWED_STATUSES.has(status) && status !== 'pending' && application.status !== 'pending') {
      return NextResponse.json({ error: 'This application has already been reviewed.' }, { status: 409, headers: NO_STORE });
    }
    const updateValues: Record<string, unknown> = {};
    if (accessStatus) updateValues.account_status = accessStatus;
    if (ALLOWED_STATUSES.has(status)) { updateValues.status = status; updateValues.reviewed_at = new Date().toISOString(); }
    if (publisherRole !== undefined) updateValues.publisher_role = publisherRole;
    let query = admin
      .from('volunteer_applications')
      .update(updateValues)
      .eq('id', id);
    if (!accessStatus && publisherRole === undefined && (status === 'approved' || status === 'rejected')) {
      query = query.eq('status', 'pending');
    }
    const { data, error } = await query
      .select('id,status,account_status,applicant_role,publisher_role')
      .maybeSingle();

    if (error) throw error;
    if (!data) return NextResponse.json({ error: 'This application has already been reviewed.' }, { status: 409, headers: NO_STORE });

    let workerId: string | null = null;
    if (!accessStatus && status === 'approved' && application.applicant_role === 'worker') {
      const { data: worker, error: workerError } = await admin.from('workers').upsert({ name: application.name, email: application.email, phone: application.phone, location: application.location || null, role: 'worker', status: 'active', onboarding_status: 'not_started', ads_manager_enabled: false, assignments_manager_enabled: false }, { onConflict: 'email' }).select('id').single();
      if (workerError) throw workerError;
      workerId = worker.id;
    }

    const contactRole = data.applicant_role === 'worker' ? 'worker' : 'volunteer';
    if (data.status === 'approved' && data.account_status === 'active') {
      await syncApprovedContact(admin, {
        role: contactRole,
        sourceId: contactRole === 'worker' && workerId ? workerId : application.id,
        name: application.name,
        email: application.email,
      });
    } else if (accessStatus === 'banned' || status === 'rejected') {
      await blockApprovedContact(admin, contactRole, application.email);
    }

    let onboarding: { emailSent: boolean; onboardingUrl: string | null; error?: string } | null = null;
    if (!accessStatus && status === 'approved') {
      const invitation = await createOnboardingInvitation({ applicationId: application.id, workerId, email: application.email, role: application.applicant_role === 'worker' ? 'worker' : 'volunteer' });
      const baseUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim() || 'https://www.hmsi.org.ng';
      const onboardingUrl = `${baseUrl}/onboarding?token=${encodeURIComponent(invitation.token)}`;
      const resendApiKey = process.env.RESEND_API_KEY?.trim();
      let emailSent = false;
      let emailError = '';
      if (resendApiKey) {
        try {
          const emailContent = workerWelcomeTemplate({ name: application.name, role: invitation.role, dashboardUrl: onboardingUrl });
          const emailResult = await sendHmsiNotification({ sender: 'onboarding', to: [invitation.email], subject: 'Welcome to HMSI — complete your onboarding', ...emailContent, idempotencyKey: `onboarding_invitation_${invitation.invitationId}` });
          emailSent = emailResult.sent;
        } catch (dispatchError) {
          emailError = dispatchError instanceof Error ? dispatchError.message : 'Onboarding invitation email could not be delivered.';
        }
      } else {
        emailError = 'Onboarding email delivery is not configured.';
      }
      onboarding = { emailSent, onboardingUrl, error: emailError || undefined };
    }

    const adminEmail = getAdminEmailFromCookie(request.headers.get('cookie')) || 'admin';
    if (status === 'approved' || status === 'rejected') {
      await recordAdminAction(admin, {
        actorEmail: adminEmail,
        entityType: 'volunteer_application',
        entityId: id,
        action: status === 'approved' ? 'approved' : 'rejected',
        previousStatus: application.status,
        nextStatus: status,
        metadata: { role: application.applicant_role, workerCreated: Boolean(workerId) },
      });
    }

    return NextResponse.json({ volunteer: data, workerCreated: Boolean(workerId), onboarding }, { headers: NO_STORE });
  } catch (error) {
    console.error('[Admin] Failed to update volunteer application:', error);
    return NextResponse.json({ error: 'We could not update this application.' }, { status: 500, headers: NO_STORE });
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
    return NextResponse.json({ error: 'Cross-site volunteer deletion is not allowed.' }, { status: 403, headers: NO_STORE });
  }
  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ error: 'Supabase is not configured on the server.' }, { status: 503, headers: NO_STORE });

  try {
    const { id } = await params;
    const { data: existing, error: lookupError } = await admin
      .from('volunteer_applications')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (lookupError) throw lookupError;
    if (!existing) return NextResponse.json({ error: 'This application was not found.' }, { status: 404, headers: NO_STORE });
    if (existing.status === 'approved') {
      return NextResponse.json({ error: 'Approved accounts cannot be deleted here. Use the 30-day recovery removal tool instead.' }, { status: 409, headers: NO_STORE });
    }
    if (!await archiveRejectedBeforeDelete(admin, 'volunteer_applications', existing)) {
      return NextResponse.json({ error: 'The 30-day archive copy could not be saved, so nothing was deleted. Please try again.' }, { status: 503, headers: NO_STORE });
    }
    const { data: deleted, error: deleteError } = await admin
      .from('volunteer_applications')
      .delete()
      .eq('id', id)
      .neq('status', 'approved')
      .select('id')
      .maybeSingle();
    if (deleteError) throw deleteError;
    if (!deleted) return NextResponse.json({ error: 'Application could not be deleted or was already approved.' }, { status: 409, headers: NO_STORE });
    await recordAdminAction(admin, {
      actorEmail: adminEmail,
      entityType: 'volunteer_application',
      entityId: id,
      action: 'deleted',
      previousStatus: existing.status,
      metadata: {
        role: existing.applicant_role,
        archivedForRetention: existing.status === 'rejected',
      },
    });
    return NextResponse.json(
      { deleted: true, id: deleted.id, archived: existing.status === 'rejected' },
      { headers: NO_STORE },
    );
  } catch (error) {
    console.error('[Admin] Failed to delete volunteer application:', error);
    return NextResponse.json({ error: 'We could not delete this application.' }, { status: 500, headers: NO_STORE });
  }
}
