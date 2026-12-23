import { beforeEach, describe, expect, it, vi } from 'vitest';

const send = vi.fn();
vi.mock('../lib/resendRetryQueue', () => ({ sendResendEmailWithRetry: (...args: unknown[]) => send(...args) }));

import { hashCredentialCode } from '../lib/hmsiCredentials';
import {
  deliverTaskNotice,
  releaseHeldTaskNotices,
  resendTaskNotice,
  retryFailedTaskNotices,
  membersUnableToSignIn,
  sendMemberTaskNotice,
  sendWorkerTaskNotice,
  MAX_NOTICE_ATTEMPTS,
} from '../lib/taskNotices';

type Row = Record<string, any>;

/** The database check constraints on notification_status, which the fake enforces like Postgres does. */
const ALLOWED: Record<string, string[]> = {
  work_assignments: ['not_sent', 'sent', 'failed', 'not_configured'],
  volunteer_assignments: ['pending', 'sent', 'not_configured', 'failed'],
};

/** Just enough of the Supabase query builder for lib/taskNotices. */
function database(tables: Record<string, Row[]>) {
  let sequence = 0;
  const from = (name: string) => {
    const rows = (tables[name] ||= []);
    const filters: Array<(row: Row) => boolean> = [];
    let change: { insert?: Row; update?: Row } = {};
    let single = false;
    let sort: [string, boolean] | null = null;
    let limit = Infinity;
    const run = () => {
      const invalid = (row: Row) =>
        'notification_status' in row && ALLOWED[name] && !ALLOWED[name].includes(row.notification_status);
      let found: Row[];
      if (change.insert) {
        const row = { id: `new-${++sequence}`, created_at: new Date(Date.now() + sequence).toISOString(), ...change.insert };
        if (invalid(row)) return { data: null, error: { message: 'check constraint' } };
        rows.push(row);
        found = [row];
      } else {
        found = rows.filter((row) => filters.every((matches) => matches(row)));
        if (change.update) {
          if (invalid(change.update)) return { data: null, error: { message: 'check constraint' } };
          found.forEach((row) => Object.assign(row, change.update));
        }
      }
      if (sort) {
        const [column, ascending] = sort;
        found = [...found].sort((a, b) => String(a[column]).localeCompare(String(b[column])) * (ascending ? 1 : -1));
      }
      const data = found.slice(0, limit).map((row) => ({ ...row }));
      return { data: single ? data[0] || null : data, error: null };
    };
    const query: any = {
      select: () => query,
      insert: (row: Row) => ((change = { insert: row }), query),
      update: (row: Row) => ((change = { update: row }), query),
      eq: (column: string, value: unknown) => (filters.push((row) => row[column] === value), query),
      neq: (column: string, value: unknown) => (filters.push((row) => row[column] != null && row[column] !== value), query),
      in: (column: string, values: unknown[]) => (filters.push((row) => values.includes(row[column])), query),
      not: (column: string) => (filters.push((row) => row[column] != null), query),
      is: (column: string, value: null) => (filters.push((row) => (row[column] ?? null) === value), query),
      gt: (column: string, value: string) => (filters.push((row) => row[column] != null && row[column] > value), query),
      order: (column: string, options?: { ascending?: boolean }) => ((sort = [column, options?.ascending !== false]), query),
      limit: (count: number) => ((limit = count), query),
      single: () => ((single = true), query),
      maybeSingle: () => ((single = true), query),
      then: (resolve: (value: unknown) => unknown, reject?: (cause: unknown) => unknown) => Promise.resolve(run()).then(resolve, reject),
    };
    return query;
  };
  return { admin: { from } as any, tables };
}

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const delivered = () => send.mockResolvedValue({ ok: true, resendId: 'message-1' });
const rejected = () => send.mockResolvedValue({ ok: false, error: 'mailbox unavailable' });
const lastEmail = () => send.mock.calls.at(-1)![1] as { to: string[]; subject: string; text: string; idempotencyKey?: string };

const worker = { id: 'w1', name: 'Ada', email: 'ada@example.org', status: 'active', onboarding_status: 'completed', auth_user_id: null };
const job = {
  id: 't1',
  title: 'Visit clinic',
  description: 'Confirm the delivery.',
  due_at: null,
  status: 'assigned',
  is_deleted: false,
  assigned_worker_id: 'w1',
  notification_status: 'not_sent',
  notification_error: null,
};
const card = (over: Row = {}) => ({
  id: 'c1',
  holder_role: 'worker',
  holder_id: 'w1',
  member_number: 'HMSI-W-2026-AAAA0001',
  status: 'active',
  activated_at: null,
  activation_code_hash: hashCredentialCode('OLDCODE00001'),
  activation_code_expires_at: inDays(5),
  issued_at: inDays(-2),
  ...over,
});

beforeEach(() => {
  send.mockReset();
  delivered();
  process.env.RESEND_API_KEY = 'test-key';
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('worker assignment emails and ID cards', () => {
  const run = (tables: Record<string, Row[]>, options = {}) => {
    const db = database(tables);
    return sendWorkerTaskNotice(db.admin, job, worker, { actor: 'admin@example.org', actorRole: 'admin', ...options }).then((notice) => ({ notice, ...db }));
  };

  it('keeps the card, number and unexpired code of a worker who has not activated', async () => {
    const before = card();
    const { notice, tables } = await run({ work_assignments: [{ ...job }], hmsi_id_cards: [{ ...before }] });
    expect(notice.status).toBe('sent');
    expect(tables.hmsi_id_cards).toEqual([before]);
    expect(lastEmail().text).toContain(before.member_number);
    expect(lastEmail().text).toContain('activation code HMSI already sent or gave you');
    expect(lastEmail().text).not.toContain('Temporary activation code');
  });

  it('renews an expired code on the same card', async () => {
    const before = card({ activation_code_expires_at: inDays(-1) });
    const { tables } = await run({ work_assignments: [{ ...job }], hmsi_id_cards: [{ ...before }] });
    expect(tables.hmsi_id_cards).toHaveLength(1);
    expect(tables.hmsi_id_cards[0].member_number).toBe(before.member_number);
    expect(tables.hmsi_id_cards[0].status).toBe('active');
    expect(tables.hmsi_id_cards[0].activation_code_hash).not.toBe(before.activation_code_hash);
    const code = /Temporary activation code: ([A-F0-9]{12})/.exec(lastEmail().text)![1];
    expect(hashCredentialCode(code)).toBe(tables.hmsi_id_cards[0].activation_code_hash);
  });

  it('sends a new code when an administrator resends', async () => {
    const before = card();
    const db = database({ work_assignments: [{ ...job }], workers: [{ ...worker }], hmsi_id_cards: [{ ...before }] });
    const notice = await resendTaskNotice(db.admin, 'worker', 't1', 'admin@example.org');
    expect(notice?.status).toBe('sent');
    expect(db.tables.hmsi_id_cards[0].activation_code_hash).not.toBe(before.activation_code_hash);
    expect(lastEmail().text).toContain('Temporary activation code');
  });

  it('leaves an activated card alone', async () => {
    const before = card({ activated_at: inDays(-1) });
    const { tables } = await run({ work_assignments: [{ ...job }], hmsi_id_cards: [{ ...before }] });
    expect(tables.hmsi_id_cards).toEqual([before]);
    expect(lastEmail().text).toContain('Sign in at');
    expect(lastEmail().text).not.toContain('activation code HMSI');
  });

  it('expires a code that never arrived, then delivers a fresh one on retry', async () => {
    rejected();
    const db = database({ work_assignments: [{ ...job }], workers: [{ ...worker }], hmsi_id_cards: [] });
    const first = await sendWorkerTaskNotice(db.admin, job, worker, { actor: 'admin@example.org', actorRole: 'admin' });
    expect(first.status).toBe('failed');
    expect(db.tables.work_assignments[0]).toMatchObject({ notification_status: 'failed', notification_error: 'delivery_failed;attempts=1' });
    expect(new Date(db.tables.hmsi_id_cards[0].activation_code_expires_at).getTime()).toBeLessThanOrEqual(Date.now());

    delivered();
    expect(await retryFailedTaskNotices(db.admin)).toEqual({ retried: 1, sent: 1 });
    expect(db.tables.hmsi_id_cards).toHaveLength(1);
    expect(lastEmail().text).toContain('Temporary activation code');
    expect(db.tables.work_assignments[0]).toMatchObject({ notification_status: 'sent', notification_error: null });
  });

  it('releases a held job at onboarding completion without creating a code to compete with the setup link', async () => {
    const held = { ...job, notification_error: 'activation_required' };
    const db = database({ work_assignments: [held], workers: [{ ...worker }], hmsi_id_cards: [card({ activation_code_expires_at: inDays(-1) })] });
    const before = { ...db.tables.hmsi_id_cards[0] };
    await releaseHeldTaskNotices(db.admin, 'worker', 'w1', { setupLinkSent: true });
    await releaseHeldTaskNotices(db.admin, 'worker', 'w1', { setupLinkSent: true });
    expect(send).toHaveBeenCalledTimes(1);
    expect(lastEmail().text).toContain('one-time link HMSI emailed you separately');
    expect(db.tables.hmsi_id_cards).toEqual([before]);
  });

  it('keeps holding while onboarding is incomplete', async () => {
    const held = { ...job, notification_error: 'activation_required' };
    const db = database({ work_assignments: [held], workers: [{ ...worker, onboarding_status: 'in_progress' }], hmsi_id_cards: [] });
    await releaseHeldTaskNotices(db.admin, 'worker', 'w1');
    expect(send).not.toHaveBeenCalled();
    expect(db.tables.hmsi_id_cards).toEqual([]);
  });
});

describe('volunteer notices', () => {
  const volunteer = { id: 'v1', name: 'Bo', email: 'bo@example.org', status: 'approved', account_status: 'active', auth_user_id: null as string | null };
  const assignment = {
    id: 'a1',
    title: 'Community visit',
    priority: 'high',
    due_at: null,
    status: 'assigned',
    is_deleted: false,
    assigned_volunteer_id: 'v1',
    notification_status: 'pending',
    notification_error: 'activation_required',
  };

  it('sends a held notice exactly once, after the portal password is set', async () => {
    const db = database({ volunteer_assignments: [{ ...assignment }], volunteer_applications: [{ ...volunteer }] });
    await releaseHeldTaskNotices(db.admin, 'volunteer', 'v1');
    expect(send).not.toHaveBeenCalled();

    db.tables.volunteer_applications[0].auth_user_id = 'auth-1';
    await releaseHeldTaskNotices(db.admin, 'volunteer', 'v1');
    await releaseHeldTaskNotices(db.admin, 'volunteer', 'v1');
    expect(send).toHaveBeenCalledTimes(1);
    expect(lastEmail()).toMatchObject({ to: ['bo@example.org'], idempotencyKey: 'volunteer_assignment_a1' });
    expect(db.tables.volunteer_assignments[0]).toMatchObject({ notification_status: 'sent', notification_error: null });
    expect(db.tables.volunteer_assignment_events).toHaveLength(1);
    expect(db.tables.volunteer_assignment_events[0]).toMatchObject({ action: 'notified', actor_role: 'system' });
  });

  it('does not email closed or deleted assignments', async () => {
    for (const over of [{ status: 'cancelled' }, { status: 'completed' }, { is_deleted: true }]) {
      const db = database({ volunteer_assignments: [{ ...assignment, ...over }], volunteer_applications: [{ ...volunteer, auth_user_id: 'auth-1' }] });
      expect(await deliverTaskNotice(db.admin, 'volunteer', 'a1', { actor: 'system', actorRole: 'system' })).toBeNull();
    }
    expect(send).not.toHaveBeenCalled();
  });

  it('stops retrying after the attempt limit', async () => {
    rejected();
    const db = database({ volunteer_assignments: [{ ...assignment }], volunteer_applications: [{ ...volunteer, auth_user_id: 'auth-1' }] });
    await deliverTaskNotice(db.admin, 'volunteer', 'a1', { actor: 'admin@example.org', actorRole: 'admin' });
    for (let day = 0; day < 10; day += 1) await retryFailedTaskNotices(db.admin);
    expect(send).toHaveBeenCalledTimes(MAX_NOTICE_ATTEMPTS);
    expect(db.tables.volunteer_assignments[0].notification_error).toBe(`delivery_failed;attempts=${MAX_NOTICE_ATTEMPTS}`);
  });
});

describe('member notices', () => {
  const member = { id: 'm1', name: 'Chi', email: 'chi@example.org', status: 'active', auth_user_id: null as string | null };
  const task = { id: 'k1', title: 'Join outreach', priority: 'normal', due_at: null, status: 'assigned', is_deleted: false, assigned_member_id: 'm1' };
  const tables = () => ({ hmsi_member_tasks: [{ ...task }], hmsi_members: [{ ...member }], hmsi_id_cards: [] as Row[], hmsi_member_task_events: [] as Row[] });
  const options = { actor: 'admin@example.org', actorRole: 'admin' as const };

  it('holds the notice until the member can sign in', async () => {
    const db = database(tables());
    expect((await sendMemberTaskNotice(db.admin, task, member, options)).status).toBe('activation_required');
    expect(send).not.toHaveBeenCalled();

    db.tables.hmsi_members[0].auth_user_id = 'auth-2';
    await releaseHeldTaskNotices(db.admin, 'member', 'm1');
    await releaseHeldTaskNotices(db.admin, 'member', 'm1');
    expect(send).toHaveBeenCalledTimes(1);
    expect(lastEmail().text).toContain('/portal/member');
  });

  it('emails a member who only uses the ID card, pointing to that sign-in', async () => {
    const db = database(tables());
    db.tables.hmsi_id_cards.push(card({ holder_role: 'member', holder_id: 'm1', activated_at: inDays(-1) }));
    await releaseHeldTaskNotices(db.admin, 'member', 'm1');
    expect(lastEmail().text).toContain('/dashboard');
    expect(lastEmail().text).toContain('phone where you activated your HMSI ID card');
  });

  it('holds again once a card sign-in has lapsed, until a new card is activated', async () => {
    const db = database(tables());
    db.tables.hmsi_id_cards.push(card({ holder_role: 'member', holder_id: 'm1', activated_at: inDays(-31) }));
    expect((await sendMemberTaskNotice(db.admin, task, member, options)).status).toBe('activation_required');
    expect(send).not.toHaveBeenCalled();

    db.tables.hmsi_id_cards.push(card({ id: 'c2', holder_role: 'member', holder_id: 'm1', activated_at: inDays(0) }));
    await releaseHeldTaskNotices(db.admin, 'member', 'm1');
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('lists only the members who have no way to open a task', async () => {
    const people = ['password', 'card', 'lapsed', 'never'].map((id) => ({ ...member, id, auth_user_id: id === 'password' ? 'auth-2' : null }));
    const db = database({
      ...tables(),
      hmsi_members: people,
      hmsi_id_cards: [
        card({ holder_role: 'member', holder_id: 'card', activated_at: inDays(-29) }),
        card({ holder_role: 'member', holder_id: 'lapsed', activated_at: inDays(-31) }),
        card({ holder_role: 'member', holder_id: 'never', activated_at: null }),
      ],
    });
    expect([...(await membersUnableToSignIn(db.admin, people.map((person) => person.id)))].sort()).toEqual(['lapsed', 'never']);
  });

  it('retries a failed notice and then leaves it alone', async () => {
    rejected();
    const db = database({ ...tables(), hmsi_members: [{ ...member, auth_user_id: 'auth-2' }] });
    await sendMemberTaskNotice(db.admin, task, db.tables.hmsi_members[0] as typeof member, options);
    delivered();
    expect(await retryFailedTaskNotices(db.admin)).toEqual({ retried: 1, sent: 1 });
    expect(await retryFailedTaskNotices(db.admin)).toEqual({ retried: 0, sent: 0 });
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('stops retrying a member notice after the attempt limit', async () => {
    rejected();
    const db = database({ ...tables(), hmsi_members: [{ ...member, auth_user_id: 'auth-2' }] });
    await sendMemberTaskNotice(db.admin, task, db.tables.hmsi_members[0] as typeof member, options);
    for (let day = 0; day < 10; day += 1) await retryFailedTaskNotices(db.admin);
    expect(send).toHaveBeenCalledTimes(MAX_NOTICE_ATTEMPTS);
  });

  it('never fails the caller when email is down', async () => {
    send.mockRejectedValue(new Error('network down'));
    const db = database({ ...tables(), hmsi_members: [{ ...member, auth_user_id: 'auth-2' }] });
    await expect(releaseHeldTaskNotices(db.admin, 'member', 'm1')).resolves.toBeUndefined();
    expect(db.tables.hmsi_member_task_events[0]).toMatchObject({ action: 'notification_failed', note: 'failed' });
  });
});
