import { createCredentialCode, createMemberNumber, hashCredentialCode } from './hmsiCredentials';
import { memberTaskTemplate, sendHmsiNotification, volunteerAssignmentTemplate } from './hmsiNotifications';
import { MAX_AGE_SECONDS as CARD_SIGN_IN_SECONDS } from './memberSession';
import { assignmentEmail, sendPortalEmail } from './portalEmail';
import type { getSupabaseAdmin } from './supabaseAdmin';

/**
 * Task notice emails for workers, volunteers and members: sending, holding them until the person can
 * sign in, resending, and retrying failures. Only existing columns are used, so no SQL migration is needed.
 *
 * Worker and volunteer outcomes are stored on the assignment row. Member tasks have no notification
 * columns, so their outcomes are stored in hmsi_member_task_events.
 */

type Admin = NonNullable<ReturnType<typeof getSupabaseAdmin>>;
export type TaskRole = 'worker' | 'volunteer' | 'member';
export type Notice = { sent: boolean; status: 'sent' | 'failed' | 'not_configured' | 'activation_required'; messageId: string | null };
type NoticeOptions = {
  actor: string;
  actorRole: 'admin' | 'system';
  /** An administrator's resend: a worker who has not activated gets a fresh code that replaces the old one. */
  newCode?: boolean;
  /** Onboarding has just emailed this worker a password link, so no activation code is needed. */
  setupLinkSent?: boolean;
  previousAttempts?: number;
  idempotencyKey?: string;
};
type WorkerTask = { id: string; title: string; description: string; due_at: string | null };
type Worker = { id: string; name: string; email: string; role?: string | null; auth_user_id?: string | null };
type PriorityTask = { id: string; title: string; priority: string; due_at: string | null };
type Volunteer = { name: string; email: string };
type Member = { id: string; name: string; email: string; auth_user_id?: string | null };
type TaskRow = WorkerTask & PriorityTask & { assigned_worker_id: string; assigned_volunteer_id: string; assigned_member_id: string };

/** The first send plus three retries. */
export const MAX_NOTICE_ATTEMPTS = 4;
const BATCH = 25;
const FAILED = 'delivery_failed;attempts=';
const HELD: Notice = { sent: false, status: 'activation_required', messageId: null };
const TABLE = { worker: 'work_assignments', volunteer: 'volunteer_assignments', member: 'hmsi_member_tasks' } as const;
const ASSIGNEE = { worker: 'assigned_worker_id', volunteer: 'assigned_volunteer_id', member: 'assigned_member_id' } as const;
const OPEN_STATUSES: Record<TaskRole, string[]> = {
  worker: ['assigned', 'in_progress'],
  volunteer: ['assigned', 'in_progress', 'revisions_requested'],
  member: ['assigned', 'in_progress'],
};

export function noticeKey(role: TaskRole, taskId: string) {
  return role === 'volunteer' ? `volunteer_assignment_${taskId}` : `${role}_task_${taskId}`;
}

export function noticeMessage(notice: Notice, role: TaskRole) {
  if (notice.status === 'sent') return 'The notice was emailed.';
  if (notice.status === 'not_configured') return 'No email was sent: email is not configured on the server.';
  if (notice.status === 'failed') return 'The email failed. It will be retried automatically, or you can use Resend notice.';
  const waiting = {
    worker: 'the worker finishes onboarding',
    volunteer: 'the volunteer sets up their portal password',
    member: 'the member sets up a portal password or activates an ID card',
  }[role];
  return `No email yet: it will be sent when ${waiting}.`;
}

function siteUrl(path: string) {
  return `${(process.env.NEXT_PUBLIC_SITE_URL?.trim() || 'https://www.hmsi.org.ng').replace(/\/+$/, '')}${path}`;
}

function logFailure(context: string, cause: unknown) {
  const message = cause instanceof Error ? cause.message : (cause as { message?: string } | null)?.message;
  console.error(`[TaskNotices] ${context}:`, message || 'unknown');
}

async function attempt(context: string, send: () => Promise<{ sent: boolean; messageId?: string | null }>): Promise<Notice> {
  try {
    const result = await send();
    return result.sent
      ? { sent: true, status: 'sent', messageId: result.messageId ?? null }
      : { sent: false, status: 'not_configured', messageId: null };
  } catch (cause) {
    logFailure(context, cause);
    return { sent: false, status: 'failed', messageId: null };
  }
}

/** Records the outcome on a worker or volunteer assignment; a failure also records how many sends have failed. */
async function saveOutcome(admin: Admin, role: 'worker' | 'volunteer', taskId: string, notice: Notice, options: NoticeOptions) {
  const saved = await admin
    .from(TABLE[role])
    .update({
      notification_status: notice.status,
      notification_message_id: notice.messageId,
      notification_sent_at: notice.sent ? new Date().toISOString() : null,
      notification_error: notice.status === 'failed' ? `${FAILED}${(options.previousAttempts || 0) + 1}` : null,
    })
    .eq('id', taskId);
  if (saved.error) logFailure('Notice outcome was not saved', saved.error);
}

/**
 * The worker's ID number and, only when one is needed, an activation code. An active card is never
 * replaced, so the ID number and any unexpired code survive later tasks.
 */
async function workerAccess(admin: Admin, worker: Worker, options: NoticeOptions) {
  const card = await admin
    .from('hmsi_id_cards')
    .select('id,member_number,activated_at,activation_code_expires_at')
    .eq('holder_role', 'worker')
    .eq('holder_id', worker.id)
    .eq('status', 'active')
    .order('issued_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (card.error) throw card.error;
  const activated = Boolean(worker.auth_user_id || card.data?.activated_at);
  const needsCode = !activated && !options.setupLinkSent;
  const activationCode = createCredentialCode();
  const codeColumns = {
    activation_code_hash: hashCredentialCode(activationCode),
    activation_code_expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
  };
  if (card.data) {
    const details = { cardId: card.data.id as string, memberNumber: card.data.member_number as string, activated };
    if (!needsCode) return details;
    const validUntil = card.data.activation_code_expires_at as string;
    // Onboarding creates cards with a one-minute code that is never sent, so a code about to expire is renewed.
    if (!options.newCode && new Date(validUntil).getTime() > Date.now() + 60 * 60 * 1000) return { ...details, codeValidUntil: validUntil };
    const renewed = await admin.from('hmsi_id_cards').update(codeColumns).eq('id', card.data.id);
    if (renewed.error) throw renewed.error;
    return { ...details, activationCode };
  }
  const memberNumber = createMemberNumber('worker');
  const issued = await admin
    .from('hmsi_id_cards')
    .insert({
      holder_role: 'worker',
      holder_id: worker.id,
      holder_name: worker.name,
      holder_email: worker.email.trim().toLowerCase(),
      member_number: memberNumber,
      role_display: worker.role === 'coordinator' ? 'HMSI Worker Coordinator' : 'HMSI Worker',
      ...codeColumns,
      // A code that is not going to be emailed must not look usable to the next notice.
      ...(needsCode ? {} : { activation_code_expires_at: new Date().toISOString() }),
      status: 'active',
      issued_by: options.actor,
    })
    .select('id')
    .single();
  if (issued.error) throw issued.error;
  return { cardId: issued.data.id as string, memberNumber, activated, ...(needsCode ? { activationCode } : {}) };
}

export async function sendWorkerTaskNotice(admin: Admin, task: WorkerTask, worker: Worker, options: NoticeOptions) {
  let access: Awaited<ReturnType<typeof workerAccess>> | undefined;
  const notice = await attempt('Worker notice failed', async () => {
    access = await workerAccess(admin, worker, options);
    const content = assignmentEmail({
      ...access,
      workerName: worker.name,
      assignmentTitle: task.title,
      assignmentDescription: task.description,
      dueAt: task.due_at,
      setupLinkSent: options.setupLinkSent,
    });
    return sendPortalEmail({ to: worker.email, subject: `New HMSI assignment: ${task.title}`, ...content });
  });
  // A code that never reached the worker is expired, so the next notice or retry carries a fresh one.
  if (!notice.sent && access && 'activationCode' in access) {
    await admin.from('hmsi_id_cards').update({ activation_code_expires_at: new Date().toISOString() }).eq('id', access.cardId);
  }
  await saveOutcome(admin, 'worker', task.id, notice, options);
  return notice;
}

export async function sendVolunteerTaskNotice(admin: Admin, task: PriorityTask, volunteer: Volunteer, options: NoticeOptions) {
  const notice = await attempt('Volunteer notice failed', () =>
    sendHmsiNotification({
      sender: 'onboarding',
      to: [volunteer.email],
      subject: `New HMSI volunteer assignment: ${task.title}`,
      ...volunteerAssignmentTemplate({
        name: volunteer.name,
        title: task.title,
        priority: task.priority,
        dueAt: task.due_at,
        dashboardUrl: siteUrl('/portal/my-tasks'),
      }),
      idempotencyKey: options.idempotencyKey,
    }),
  );
  await saveOutcome(admin, 'volunteer', task.id, notice, options);
  const event = await admin.from('volunteer_assignment_events').insert({
    assignment_id: task.id,
    actor_role: options.actorRole,
    actor_key: options.actor,
    action: notice.sent ? 'notified' : 'notification_failed',
    metadata: { delivery_status: notice.status },
  });
  if (event.error) console.warn('[TaskNotices] Volunteer notice event was not recorded.');
  return notice;
}

/**
 * The members among these who can still open tasks with an ID-card sign-in. It starts when the card is
 * activated and ends when the session does, because a used activation code cannot be used again.
 */
async function cardSignedInMembers(admin: Admin, memberIds: string[]) {
  const cards = await admin
    .from('hmsi_id_cards')
    .select('holder_id')
    .eq('holder_role', 'member')
    .eq('status', 'active')
    .gt('activated_at', new Date(Date.now() - CARD_SIGN_IN_SECONDS * 1000).toISOString())
    .in('holder_id', memberIds);
  if (cards.error) logFailure('Member ID cards could not be checked', cards.error);
  return new Set((cards.data || []).map((card) => card.holder_id as string));
}

/** The members among these who cannot open a task yet: no portal password and no current ID-card sign-in. */
export async function membersUnableToSignIn(admin: Admin, memberIds: string[]) {
  const unable = new Set<string>();
  const ids = [...new Set(memberIds)];
  for (let start = 0; start < ids.length; start += 100) {
    const members = await admin.from('hmsi_members').select('id').in('id', ids.slice(start, start + 100)).is('auth_user_id', null);
    if (members.error) throw members.error;
    const passwordless = (members.data || []).map((member) => member.id as string);
    if (!passwordless.length) continue;
    const signedIn = await cardSignedInMembers(admin, passwordless);
    for (const id of passwordless) if (!signedIn.has(id)) unable.add(id);
  }
  return unable;
}

export async function sendMemberTaskNotice(admin: Admin, task: PriorityTask, member: Member, options: NoticeOptions) {
  if (!member.auth_user_id && !(await cardSignedInMembers(admin, [member.id])).has(member.id)) return HELD;
  const notice = await attempt('Member notice failed', () =>
    sendHmsiNotification({
      sender: 'onboarding',
      to: [member.email],
      subject: `New HMSI member task: ${task.title}`,
      ...memberTaskTemplate({
        name: member.name,
        title: task.title,
        priority: task.priority,
        dueAt: task.due_at,
        dashboardUrl: siteUrl(member.auth_user_id ? '/portal/member' : '/dashboard'),
        cardOnly: !member.auth_user_id,
      }),
      idempotencyKey: options.idempotencyKey,
    }),
  );
  const event = await admin.from('hmsi_member_task_events').insert({
    task_id: task.id,
    actor_email: options.actor,
    actor_role: options.actorRole,
    action: notice.sent ? 'notified' : 'notification_failed',
    note: notice.status,
  });
  if (event.error) console.warn('[TaskNotices] Member notice event was not recorded.');
  return notice;
}

/** For each member task with a notice event: the last successful send and the failures since then. */
export async function memberNoticeHistory(admin: Admin, taskIds: string[]) {
  const history = new Map<string, { sentAt: string | null; failures: number }>();
  // In batches, because the IDs travel in the request URL.
  for (let start = 0; start < taskIds.length; start += 100) {
    const events = await admin
      .from('hmsi_member_task_events')
      .select('task_id,action,created_at')
      .in('task_id', taskIds.slice(start, start + 100))
      .in('action', ['notified', 'notification_failed'])
      .order('created_at', { ascending: true });
    if (events.error) throw events.error;
    for (const event of events.data || []) {
      const entry = history.get(event.task_id) || { sentAt: null, failures: 0 };
      history.set(
        event.task_id,
        event.action === 'notified' ? { sentAt: event.created_at, failures: 0 } : { ...entry, failures: entry.failures + 1 },
      );
    }
  }
  return history;
}

/**
 * Emails one open task to its current assignee, or reports that the notice has to wait for them.
 * Returns null when the task is closed or deleted, or the person is no longer active.
 */
export async function deliverTaskNotice(admin: Admin, role: TaskRole, taskId: string, options: NoticeOptions): Promise<Notice | null> {
  const columns: string = `id,title,due_at,${role === 'worker' ? 'description' : 'priority'},${ASSIGNEE[role]}`;
  const loaded = await admin
    .from(TABLE[role])
    .select(columns)
    .eq('id', taskId)
    .eq('is_deleted', false)
    .in('status', OPEN_STATUSES[role])
    .maybeSingle();
  if (loaded.error) throw loaded.error;
  const task = loaded.data as unknown as TaskRow | null;
  if (!task) return null;

  if (role === 'worker') {
    const worker = await admin
      .from('workers')
      .select('id,name,email,role,status,onboarding_status,auth_user_id')
      .eq('id', task.assigned_worker_id)
      .maybeSingle();
    if (worker.error) throw worker.error;
    if (worker.data?.status !== 'active') return null;
    return worker.data.onboarding_status === 'completed' ? sendWorkerTaskNotice(admin, task, worker.data, options) : HELD;
  }
  if (role === 'volunteer') {
    const volunteer = await admin
      .from('volunteer_applications')
      .select('id,name,email,status,account_status,auth_user_id')
      .eq('id', task.assigned_volunteer_id)
      .maybeSingle();
    if (volunteer.error) throw volunteer.error;
    if (volunteer.data?.status !== 'approved' || volunteer.data.account_status !== 'active') return null;
    return volunteer.data.auth_user_id ? sendVolunteerTaskNotice(admin, task, volunteer.data, options) : HELD;
  }
  const member = await admin
    .from('hmsi_members')
    .select('id,name,email,status,auth_user_id')
    .eq('id', task.assigned_member_id)
    .maybeSingle();
  if (member.error) throw member.error;
  if (member.data?.status !== 'active') return null;
  return sendMemberTaskNotice(admin, task, member.data, options);
}

/** An administrator's "Resend notice". */
export function resendTaskNotice(admin: Admin, role: TaskRole, taskId: string, actor: string) {
  return deliverTaskNotice(admin, role, taskId, {
    actor,
    actorRole: 'admin',
    newCode: true,
    idempotencyKey: `${noticeKey(role, taskId)}_resend_${Date.now()}`,
  });
}

/**
 * Sends the notices that were waiting for this person to be able to sign in. Safe to call more than once,
 * and never throws: onboarding and account setup must not fail because an email did.
 */
export async function releaseHeldTaskNotices(
  admin: Admin,
  role: string,
  profileId: string | null | undefined,
  { setupLinkSent }: { setupLinkSent?: boolean } = {},
) {
  if (!profileId || (role !== 'worker' && role !== 'volunteer' && role !== 'member')) return;
  try {
    let query = admin
      .from(TABLE[role])
      .select('id')
      .eq(ASSIGNEE[role], profileId)
      .eq('is_deleted', false)
      .in('status', OPEN_STATUSES[role]);
    // Held: a worker's row says so, a volunteer's was never sent, and a member's has no notice event.
    if (role === 'worker') query = query.eq('notification_status', 'not_sent').eq('notification_error', 'activation_required');
    if (role === 'volunteer') query = query.neq('notification_status', 'sent');
    const waiting = await query.limit(BATCH);
    if (waiting.error) throw waiting.error;
    let ids = (waiting.data || []).map((task) => task.id as string);
    if (role === 'member') {
      const history = await memberNoticeHistory(admin, ids);
      ids = ids.filter((id) => !history.has(id));
    }
    for (const id of ids) {
      await deliverTaskNotice(admin, role, id, { actor: 'system', actorRole: 'system', setupLinkSent, idempotencyKey: noticeKey(role, id) });
    }
  } catch (cause) {
    logFailure('Held notices were not released', cause);
  }
}

async function failedNotices(admin: Admin) {
  const found: Array<{ role: TaskRole; id: string; attempts: number }> = [];
  const retryable = Array.from({ length: MAX_NOTICE_ATTEMPTS - 1 }, (_, index) => `${FAILED}${index + 1}`);
  for (const role of ['worker', 'volunteer'] as const) {
    const rows = await admin
      .from(TABLE[role])
      .select('id,notification_error')
      .eq('is_deleted', false)
      .in('status', OPEN_STATUSES[role])
      .eq('notification_status', 'failed')
      .in('notification_error', retryable)
      .limit(BATCH);
    if (rows.error) logFailure(`Failed ${role} notices could not be listed`, rows.error);
    for (const row of rows.data || []) found.push({ role, id: row.id, attempts: Number(row.notification_error.slice(FAILED.length)) });
  }
  const failures = await admin
    .from('hmsi_member_task_events')
    .select('task_id')
    .eq('action', 'notification_failed')
    .order('created_at', { ascending: false })
    .limit(100);
  if (failures.error) logFailure('Failed member notices could not be listed', failures.error);
  const ids = [...new Set((failures.data || []).map((event) => event.task_id as string))];
  const history = await memberNoticeHistory(admin, ids);
  for (const id of ids) {
    const attempts = history.get(id)?.failures || 0;
    if (attempts > 0 && attempts < MAX_NOTICE_ATTEMPTS) found.push({ role: 'member', id, attempts });
  }
  return found;
}

/** Retries failed notices, at most MAX_NOTICE_ATTEMPTS sends per task. Never throws. */
export async function retryFailedTaskNotices(admin: Admin) {
  const summary = { retried: 0, sent: 0 };
  if (!process.env.RESEND_API_KEY?.trim()) return summary;
  try {
    for (const { role, id, attempts } of await failedNotices(admin)) {
      try {
        const notice = await deliverTaskNotice(admin, role, id, {
          actor: 'system',
          actorRole: 'system',
          previousAttempts: attempts,
          idempotencyKey: `${noticeKey(role, id)}_retry_${attempts}`,
        });
        if (!notice || notice.status === 'activation_required') continue;
        summary.retried += 1;
        if (notice.sent) summary.sent += 1;
      } catch (cause) {
        logFailure(`A ${role} notice could not be retried`, cause);
      }
    }
  } catch (cause) {
    logFailure('Failed notices could not be retried', cause);
  }
  return summary;
}
