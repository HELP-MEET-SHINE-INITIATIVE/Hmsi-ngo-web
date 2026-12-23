import { NextResponse } from 'next/server';
import { getAdminEmailFromCookie } from '../../../../lib/adminSession';
import { recordAdminAction } from '../../../../lib/adminAudit';
import { hasSameOrigin } from '../../../../lib/editorialAdmin';
import { getSupabaseAdmin } from '../../../../lib/supabaseAdmin';

export const runtime = 'nodejs';
const NO_STORE = { 'Cache-Control': 'no-store' };
const ALLOWED_STATUSES = new Set(['approved', 'rejected', 'active', 'expired']);
const PROTECTED_DELETE_STATUSES = new Set(['paid', 'active']);

function isAdmin(request: Request) { return Boolean(getAdminEmailFromCookie(request.headers.get('cookie'))); }

function parseOptionalIsoDate(value: unknown): { ok: true; value: string | null } | { ok: false } {
  if (value === null || value === undefined || value === '') return { ok: true, value: null };
  if (typeof value !== 'string') return { ok: false };
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) return { ok: false };
  return { ok: true, value: new Date(parsed).toISOString() };
}

export async function GET(request: Request) {
  if (!isAdmin(request)) return NextResponse.json({ error: 'Admin authentication required.' }, { status: 401, headers: NO_STORE });
  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ error: 'Supabase is not configured on the server.' }, { status: 503, headers: NO_STORE });
  const result = await admin.from('sponsorship_requests').select('id,requester_name,requester_email,organisation_name,title,description,target_url,creative_url,budget_ngn,status,admin_note,payment_reference,reviewed_by,reviewed_at,paid_at,starts_at,ends_at,created_at').order('created_at', { ascending: false }).limit(200);
  if (result.error) return NextResponse.json({ error: 'Sponsorship requests are temporarily unavailable.' }, { status: 503, headers: NO_STORE });
  return NextResponse.json({ sponsorships: result.data || [] }, { headers: NO_STORE });
}

export async function PATCH(request: Request) {
  if (!isAdmin(request)) return NextResponse.json({ error: 'Admin authentication required.' }, { status: 401, headers: NO_STORE });
  if (!hasSameOrigin(request)) return NextResponse.json({ error: 'Cross-site sponsorship updates are not allowed.' }, { status: 403, headers: NO_STORE });
  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ error: 'Supabase is not configured on the server.' }, { status: 503, headers: NO_STORE });
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'A valid JSON sponsorship review is required.' }, { status: 400, headers: NO_STORE });
  const id = typeof (body as Record<string, unknown>).id === 'string' ? String((body as Record<string, unknown>).id).trim() : '';
  const status = typeof (body as Record<string, unknown>).status === 'string' ? String((body as Record<string, unknown>).status).trim().toLowerCase() : '';
  const adminNote = typeof (body as Record<string, unknown>).admin_note === 'string' ? String((body as Record<string, unknown>).admin_note).trim().slice(0, 2000) : null;
  const startsParsed = parseOptionalIsoDate((body as Record<string, unknown>).starts_at);
  const endsParsed = parseOptionalIsoDate((body as Record<string, unknown>).ends_at);
  if (!startsParsed.ok || !endsParsed.ok) return NextResponse.json({ error: 'Enter valid start and end dates.' }, { status: 400, headers: NO_STORE });
  const startsAt = startsParsed.value;
  const endsAt = endsParsed.value;
  if (!id || !ALLOWED_STATUSES.has(status)) return NextResponse.json({ error: 'A sponsorship id and valid review status are required.' }, { status: 400, headers: NO_STORE });
  if (startsAt && endsAt && new Date(startsAt).getTime() >= new Date(endsAt).getTime()) return NextResponse.json({ error: 'End time must be later than start time.' }, { status: 400, headers: NO_STORE });

  const existing = await admin.from('sponsorship_requests').select('id,status,payment_reference').eq('id', id).maybeSingle();
  if (existing.error) return NextResponse.json({ error: 'Sponsorship request could not be loaded.' }, { status: 503, headers: NO_STORE });
  if (!existing.data) return NextResponse.json({ error: 'Sponsorship request not found.' }, { status: 404, headers: NO_STORE });
  if ((status === 'approved' || status === 'rejected') && existing.data.status !== 'pending') {
    return NextResponse.json({ error: 'Only pending sponsorship requests can be approved or rejected.' }, { status: 409, headers: NO_STORE });
  }
  if (status === 'active' && existing.data.status !== 'paid') {
    return NextResponse.json({ error: 'A sponsorship can only be activated after verified payment.' }, { status: 409, headers: NO_STORE });
  }
  if (status === 'expired' && !['active', 'approved'].includes(existing.data.status)) {
    return NextResponse.json({ error: 'Only approved or active sponsorships can be marked expired.' }, { status: 409, headers: NO_STORE });
  }

  const adminEmail = getAdminEmailFromCookie(request.headers.get('cookie')) || 'admin';
  const update = await admin
    .from('sponsorship_requests')
    .update({ status, admin_note: adminNote, reviewed_by: adminEmail, reviewed_at: new Date().toISOString(), starts_at: startsAt, ends_at: endsAt, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('status', existing.data.status)
    .select('id,status,reviewed_by,reviewed_at,starts_at,ends_at')
    .maybeSingle();
  if (update.error) { console.error('[Admin Sponsorships] Failed to update:', update.error); return NextResponse.json({ error: 'The sponsorship review could not be saved.' }, { status: 503, headers: NO_STORE }); }
  if (!update.data) return NextResponse.json({ error: 'This sponsorship request was updated concurrently. Refresh and try again.' }, { status: 409, headers: NO_STORE });
  await recordAdminAction(admin, {
    actorEmail: adminEmail,
    entityType: 'sponsorship_request',
    entityId: id,
    action: status === 'active' ? 'activated' : status === 'approved' ? 'approved' : status === 'rejected' ? 'rejected' : 'expired',
    previousStatus: existing.data.status,
    nextStatus: status,
    note: adminNote,
  });
  return NextResponse.json({ sponsorship: update.data }, { headers: NO_STORE });
}

export async function DELETE(request: Request) {
  const adminEmail = getAdminEmailFromCookie(request.headers.get('cookie'));
  if (!adminEmail) return NextResponse.json({ error: 'Admin authentication required.' }, { status: 401, headers: NO_STORE });
  if (!hasSameOrigin(request)) return NextResponse.json({ error: 'Cross-site sponsorship deletion is not allowed.' }, { status: 403, headers: NO_STORE });
  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ error: 'Supabase is not configured on the server.' }, { status: 503, headers: NO_STORE });
  const body = await request.json().catch(() => null);
  const id = body && typeof body === 'object' && typeof (body as { id?: unknown }).id === 'string' ? (body as { id: string }).id.trim() : '';
  if (!id) return NextResponse.json({ error: 'A sponsorship id is required.' }, { status: 400, headers: NO_STORE });
  const existing = await admin.from('sponsorship_requests').select('id,status,payment_reference,paid_at').eq('id', id).maybeSingle();
  if (existing.error) return NextResponse.json({ error: 'Sponsorship request could not be loaded.' }, { status: 503, headers: NO_STORE });
  if (!existing.data) return NextResponse.json({ error: 'Sponsorship request not found.' }, { status: 404, headers: NO_STORE });
  if (PROTECTED_DELETE_STATUSES.has(existing.data.status) || existing.data.payment_reference || existing.data.paid_at) {
    return NextResponse.json({ error: 'Paid or active sponsorships cannot be deleted for financial audit safety.' }, { status: 409, headers: NO_STORE });
  }
  const deleted = await admin
    .from('sponsorship_requests')
    .delete()
    .eq('id', id)
    .not('status', 'in', '("paid","active")')
    .select('id')
    .maybeSingle();
  if (deleted.error) return NextResponse.json({ error: 'The sponsorship request could not be deleted.' }, { status: 503, headers: NO_STORE });
  if (!deleted.data) return NextResponse.json({ error: 'This sponsorship request could not be deleted.' }, { status: 409, headers: NO_STORE });
  await recordAdminAction(admin, {
    actorEmail: adminEmail,
    entityType: 'sponsorship_request',
    entityId: id,
    action: 'deleted',
    previousStatus: existing.data.status,
  });
  return NextResponse.json({ deleted: true, id: deleted.data.id }, { headers: NO_STORE });
}
