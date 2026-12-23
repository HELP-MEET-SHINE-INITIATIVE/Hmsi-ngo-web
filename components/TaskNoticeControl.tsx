'use client';

import { useState } from 'react';
import { Mail } from 'lucide-react';

type Props = {
  endpoint: string;
  taskId: string;
  status?: string | null;
  sentAt?: string | null;
  /** What the notice is waiting for, when the assignee cannot open the task yet. */
  heldUntil?: string | null;
  canResend: boolean;
};

/** The state of one task's email notice, with a resend button while the task is open. */
export default function TaskNoticeControl({ endpoint, taskId, status, sentAt, heldUntil, canResend }: Props) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ message: string; status?: string } | null>(null);
  const current = result?.status || (sentAt ? 'sent' : status);
  const label =
    current === 'sent'
      ? `sent${sentAt && !result?.status ? ` ${new Date(sentAt).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' })}` : ''}`
      : current === 'activation_required' || heldUntil
        ? `held until ${heldUntil || 'the assignee can sign in'}`
        : current === 'failed'
          ? 'failed'
          : current === 'not_configured'
            ? 'not sent, email is not configured'
            : 'not sent yet';

  async function resend() {
    setBusy(true);
    setResult(null);
    try {
      const response = await fetch(endpoint, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: taskId, action: 'resend_notice' }),
      });
      const body = await response.json().catch(() => ({}));
      setResult({ message: body.message || body.error || 'The notice could not be resent.', status: body.notification?.status });
    } catch {
      setResult({ message: 'The notice could not be resent.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-[#66716a]">
      <span className="inline-flex items-center gap-2 font-bold">
        <Mail size={14} className="shrink-0" /> Email notice: {label}
      </span>
      {canResend && (
        <button
          type="button"
          onClick={() => void resend()}
          disabled={busy}
          className="rounded-full border border-[#d9d6ce] px-3 py-1.5 text-[10px] font-black uppercase tracking-widest text-[#1e5b49] disabled:opacity-50"
        >
          {busy ? 'Sending…' : 'Resend notice'}
        </button>
      )}
      {result && (
        <span role="status" className="basis-full">
          {result.message}
        </span>
      )}
    </div>
  );
}
