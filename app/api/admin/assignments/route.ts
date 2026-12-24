import { NextResponse } from 'next/server';
import { getAdminEmailFromCookie } from '../../../../lib/adminSession';
import { getSupabaseAdmin } from '../../../../lib/supabaseAdmin';
import { hasSameOrigin } from '../../../../lib/editorialAdmin';
import { noticeMessage, resendTaskNotice, sendWorkerTaskNotice } from '../../../../lib/taskNotices';
import { normalizeOptionalDate } from '../../../../lib/volunteerAssignments';

export const runtime = 'nodejs';
const ALLOWED_KINDS = new Set(['assistance', 'job']);
const ALLOWED_STATUSES = new Set(['assigned', 'in_progress', 'submitted', 'completed', 'cancelled']);
const NO_STORE = { 'Cache-Control': 'no-store' };
function error(message: string, status = 400) { return NextResponse.json({ error: message }, { status, headers: NO_STORE }); }
function adminEmail(request: Request) { return getAdminEmailFromCookie(request.headers.get('cookie')); }

const assignmentSelect = 'id,title,description,kind,status,assigned_worker_id,fundraiser_id,due_at,completion_note,review_note,submitted_at,completed_at,reviewed_at,reviewed_by,created_at,updated_at,admin_note,notification_status,notification_sent_at,notification_error';

export async function GET(request: Request) {
  const actor = adminEmail(request);
  if (!actor) return error('Admin authentication required.', 401);
  const admin = getSupabaseAdmin();
  if (!admin) return error('Supabase is not configured on the server.', 503);
  try {
    const assignments = await admin.from('work_assignments').select(assignmentSelect).eq('is_deleted', false).order('created_at', { ascending: false });
    if (assignments.error) throw assignments.error;
    const workers = await admin.from('workers').select('id,name,email,phone,location,status,onboarding_status,auth_user_id').eq('status', 'active').is('removal_requested_at', null).order('name').limit(500);
    if (workers.error) throw workers.error;
    const workerById = new Map((workers.data || []).map((worker) => [worker.id, worker]));
    return NextResponse.json({ assignments: (assignments.data || []).map((item) => ({ ...item, assigned_worker_name: workerById.get(item.assigned_worker_id)?.name || null, assigned_worker_email: workerById.get(item.assigned_worker_id)?.email || null })), workers: workers.data || [] }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (cause) {
    console.error('[Admin] Failed to load assignments:', cause instanceof Error ? cause.message : 'unknown');
    return error('Assignments could not be loaded.', 503);
  }
}

export async function POST(request: Request) {
  const actor = adminEmail(request);
  if (!actor) return error('Admin authentication required.', 401);
  if (!hasSameOrigin(request)) return error('Cross-site assignment changes are not allowed.', 403);
  const admin = getSupabaseAdmin();
  if (!admin) return error('Supabase is not configured on the server.', 503);
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') return error('Invalid JSON request body.');
    const title = String(body.title || '').trim();
    const description = String(body.description || '').trim();
    const kind = String(body.kind || '').toLowerCase();
    const workerId = String(body.workerId || '').trim();
    const fundraiserId = String(body.fundraiserId || '').trim() || null;
    const dueAt = normalizeOptionalDate(body.dueAt);
    const idempotencyKey = String(request.headers.get('idempotency-key') || body.idempotencyKey || '').trim().slice(0, 180) || null;
    if (!title || !description || !workerId || !ALLOWED_KINDS.has(kind)) return error('Title, description, type, and worker are required.');
    if (body.dueAt && !dueAt) return error('Due date is invalid.');
    const worker = await admin.from('workers').select('id,name,email,role,status,onboarding_status,auth_user_id').eq('id', workerId).maybeSingle();
    if (worker.error) throw worker.error;
    if (!worker.data || worker.data.status !== 'active') return error('Choose an active worker.');

    if (idempotencyKey) {
      const existing = await admin.from('work_assignments').select('id,title,description,kind,status,assigned_worker_id,fundraiser_id,due_at,created_at,notification_status,notification_message_id,notification_sent_at').eq('idempotency_key', idempotencyKey).maybeSingle();
      if (existing.error) throw existing.error;
      if (existing.data) return NextResponse.json({ assignment: existing.data, notification: { sent: existing.data.notification_status === 'sent', status: existing.data.notification_status, messageId: existing.data.notification_message_id } }, { status: 200, headers: NO_STORE });
    }

    const inserted = await admin.from('work_assignments').insert({ title, description, kind, assigned_worker_id: workerId, fundraiser_id: fundraiserId, due_at: dueAt, status: 'assigned', idempotency_key: idempotencyKey, is_deleted: false }).select('id,title,description,kind,status,assigned_worker_id,fundraiser_id,due_at,created_at,notification_status,notification_message_id,notification_sent_at').single();
    if (inserted.error || !inserted.data) {
      if (idempotencyKey) {
        const retry = await admin.from('work_assignments').select('id,title,description,kind,status,assigned_worker_id,fundraiser_id,due_at,created_at,notification_status,notification_message_id,notification_sent_at').eq('idempotency_key', idempotencyKey).maybeSingle();
        if (retry.data) return NextResponse.json({ assignment: retry.data, notification: { sent: retry.data.notification_status === 'sent', status: retry.data.notification_status, messageId: retry.data.notification_message_id } }, { status: 200, headers: NO_STORE });
      }
      throw inserted.error || new Error('Assignment was not created.');
    }
    const creationAudit = await admin.from('work_assignment_events').insert({ assignment_id: inserted.data.id, actor_role: 'admin', actor_key: actor, action: 'created' });
    if (creationAudit.error) console.warn('[Admin] Worker-assignment creation audit event was not recorded.');

    if (worker.data.onboarding_status !== 'completed') {
      const notification = { sent: false, status: 'activation_required', messageId: null };
      await admin.from('work_assignments').update({ notification_status: 'not_sent', notification_message_id: null, notification_sent_at: null, notification_error: 'activation_required' }).eq('id', inserted.data.id);
      return NextResponse.json({ assignment: { ...inserted.data, notification_status: 'not_sent' }, notification }, { status: 201, headers: NO_STORE });
    }

    // An existing ID card is reused, so earlier activation codes keep working until they expire.
    const notification = await sendWorkerTaskNotice(admin, inserted.data, worker.data, { actor, actorRole: 'admin' });
    return NextResponse.json({ assignment: { ...inserted.data, notification_status: notification.status, notification_message_id: notification.messageId }, notification }, { status: 201, headers: NO_STORE });
  } catch (cause) {
    console.error('[Admin] Failed to create assignment:', cause instanceof Error ? cause.message : 'unknown');
    return error('We could not create this assignment.', 500);
  }
}

export async function PATCH(request: Request) {
  const actor = adminEmail(request);
  if (!actor) return error('Admin authentication required.', 401);
  if (!hasSameOrigin(request)) return error('Cross-site assignment changes are not allowed.', 403);
  const admin = getSupabaseAdmin();
  if (!admin) return error('Supabase is not configured on the server.', 503);
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') return error('Invalid JSON request body.');
    const id = String(body.id || '').trim();
    if (body.action === 'resend_notice') {
      const notification = await resendTaskNotice(admin, 'worker', id, actor);
      if (!notification) return error('This job is closed or its worker is no longer active.', 409);
      return NextResponse.json({ notification, message: noticeMessage(notification, 'worker') }, { headers: NO_STORE });
    }
    const title = String(body.title || '').trim();
    const description = String(body.description || '').trim();
    const kind = String(body.kind || '').toLowerCase();
    const status = String(body.status || '').toLowerCase();
    const workerId = String(body.workerId || '').trim();
    const dueAt = normalizeOptionalDate(body.dueAt);
    if (!id || !title || !description || !workerId || !ALLOWED_KINDS.has(kind) || !ALLOWED_STATUSES.has(status)) return error('Assignment, title, description, type, worker, and valid status are required.');
    if (body.dueAt && !dueAt) return error('Due date is invalid.');
    const current = await admin.from('work_assignments').select('id,status,assigned_worker_id').eq('id', id).eq('is_deleted', false).maybeSingle();
    if (current.error || !current.data) return error('Assignment was not found.', 404);
    const reviewNote = String(body.reviewNote || body.adminNote || '').trim().slice(0, 4000) || null;
    const handoffNote = String(body.handoffNote || '').trim().slice(0, 1000) || null;
    if (current.data.status === 'submitted' && !['submitted', 'completed', 'cancelled'].includes(status)) return error('Submitted work can only remain submitted, be approved, or be cancelled.', 409);
    if (status === 'completed' && current.data.status !== 'submitted') return error('A worker must submit the job before the administrator can approve it.', 409);
    if ((status === 'completed' || status === 'cancelled') && !reviewNote) return error('Add an administrator review note before approving or cancelling a job.');
    const worker = await admin.from('workers').select('id,status,onboarding_status').eq('id', workerId).maybeSingle();
    if (worker.error) throw worker.error;
    if (!worker.data || worker.data.status !== 'active') return error('Choose an active worker.', 409);
    const now = new Date().toISOString();
    // A new assignee has not been emailed, so the old worker's delivery record must not carry over.
    const resetNotice = current.data.assigned_worker_id === workerId ? {} : { notification_status: 'not_sent', notification_message_id: null, notification_sent_at: null, notification_error: worker.data.onboarding_status === 'completed' ? null : 'activation_required' };
    const updated = await admin.from('work_assignments').update({ ...resetNotice, title, description, kind, status, assigned_worker_id: workerId, due_at: dueAt, admin_note: reviewNote, review_note: reviewNote, completed_at: status === 'completed' ? now : null, reviewed_at: ['completed', 'cancelled'].includes(status) ? now : null, reviewed_by: ['completed', 'cancelled'].includes(status) ? actor : null, updated_at: now }).eq('id', id).eq('is_deleted', false).select(assignmentSelect).single();
    if (updated.error) throw updated.error;
    const action = status === 'completed' ? 'approved' : status === 'cancelled' ? 'cancelled' : 'accepted';
    const auditEvent = await admin.from('work_assignment_events').insert({ assignment_id: id, actor_role: 'admin', actor_key: actor, action, note: reviewNote });
    if (auditEvent.error) console.warn('[Admin] Assignment audit event was not recorded.');
    if (current.data.assigned_worker_id !== workerId) {
      // A reassignment keeps its handoff note on the assignment history, where the new worker can read it.
      const handoff = await admin.from('work_assignment_events').insert({ assignment_id: id, actor_role: 'admin', actor_key: actor, action: 'handoff', note: handoffNote });
      if (handoff.error) console.warn('[Admin] Handoff note was not recorded.');
    }
    return NextResponse.json({ assignment: updated.data }, { headers: NO_STORE });
  } catch (cause) {
    console.error('[Admin] Failed to update assignment:', cause instanceof Error ? cause.message : 'unknown');
    return error('We could not update this assignment.', 500);
  }
}

export async function DELETE(request: Request) {
  const actor = adminEmail(request);
  if (!actor) return error('Admin authentication required.', 401);
  if (!hasSameOrigin(request)) return error('Cross-site assignment changes are not allowed.', 403);
  const admin = getSupabaseAdmin();
  if (!admin) return error('Supabase is not configured on the server.', 503);
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') return error('Invalid JSON request body.');
    const id = String(body.id || '').trim();
    if (!id) return error('Assignment is required.');
    const deleted = await admin.from('work_assignments').update({ is_deleted: true, deleted_at: new Date().toISOString(), deleted_by: actor, updated_at: new Date().toISOString() }).eq('id', id).eq('is_deleted', false).select('id,is_deleted,deleted_at').maybeSingle();
    if (deleted.error) throw deleted.error;
    if (!deleted.data) return error('Assignment was not found or was already removed.', 404);
    const audit = await admin.from('work_assignment_events').insert({ assignment_id: id, actor_role: 'admin', actor_key: actor, action: 'deleted' });
    if (audit.error) console.warn('[Admin] Assignment deletion audit event was not recorded.');
    return NextResponse.json({ assignment: deleted.data, message: 'Assignment moved to recovery.' }, { headers: NO_STORE });
  } catch (cause) {
    console.error('[Admin] Failed to remove assignment:', cause instanceof Error ? cause.message : 'unknown');
    return error('We could not remove this assignment.', 500);
  }
}
