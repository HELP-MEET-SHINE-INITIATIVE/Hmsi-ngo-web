'use client';
import { useCallback, useEffect, useState } from 'react';

type Room = 'worker' | 'volunteer' | 'member';
type RoomMessage = { id: string; author_name: string; content: string; created_at: string };
type Report = { id: string; message_id: string; room_role: Room; message_author_name: string; message_content: string; reporter_name: string; reason: string; created_at: string };
const ROOMS: Array<{ id: Room; label: string }> = [{ id: 'worker', label: 'Worker room' }, { id: 'volunteer', label: 'Volunteer room' }, { id: 'member', label: 'Member lounge' }];
const roomLabel = (room: Room) => ROOMS.find((item) => item.id === room)?.label;
const when = (value: string) => new Date(value).toLocaleString('en-NG');
const pill = 'rounded-full px-3 py-2 text-[10px] font-black uppercase tracking-widest disabled:opacity-50';

const AUDIT_LABELS: Record<string, string> = { notice_pinned: 'Notice pinned', notice_unpinned: 'Notice unpinned', report_dismissed: 'Report dismissed', report_removed: 'Report closed with removal', message_removed: 'Message removed' };

export default function ModerationPanel() {
  const [room, setRoom] = useState<Room>('worker');
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [auditEvents, setAuditEvents] = useState<Array<{ id: string; action: string; actor_email: string; created_at: string }>>([]);
  const [setupWarning, setSetupWarning] = useState('');
  const [people, setPeople] = useState<{ workers: any[]; volunteers: any[] }>({ workers: [], volunteers: [] });
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadRoom = useCallback(async () => {
    const response = await fetch(`/api/admin/moderation?room=${room}`, { cache: 'no-store' });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Room messages are unavailable.');
    setMessages(result.messages || []); setReports(result.reports || []); setAuditEvents(result.auditEvents || []); setSetupWarning(result.setupWarning || '');
  }, [room]);
  const loadPeople = useCallback(async () => {
    const response = await fetch('/api/admin/overview', { cache: 'no-store' });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Worker and volunteer records are unavailable.');
    setPeople({ workers: result.workers || [], volunteers: result.volunteers || [] });
  }, []);
  useEffect(() => { loadRoom().catch((cause) => setError(cause.message)); }, [loadRoom]);
  useEffect(() => { loadPeople().catch((cause) => setError(cause.message)); }, [loadPeople]);

  const patch = async (url: string, body: unknown, done: string, reload: () => Promise<void>) => {
    setBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch(url, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'The action failed.');
      setNotice(done);
      await reload();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'The action failed.'); } finally { setBusy(false); }
  };
  const removeMessage = (messageId: string, author: string) => {
    if (!window.confirm(`Remove this message from ${author}? Everyone in the room will stop seeing it.`)) return;
    void patch('/api/admin/moderation', { action: 'remove_message', messageId }, 'Message removed.', loadRoom);
  };
  const dismissReport = (reportId: string) => void patch('/api/admin/moderation', { action: 'dismiss_report', reportId }, 'Report dismissed. The message stays in the room.', loadRoom);
  const setAccess = (kind: 'worker' | 'volunteer', id: string, status: string) => void patch(`/api/admin/${kind}s/${id}`, { status, ...(kind === 'volunteer' ? { accessStatus: status } : {}) }, 'Access updated.', loadPeople);

  return (
    <div className="space-y-6">
      <div><h2 className="text-2xl font-black">Moderation and access</h2><p className="mt-2 text-sm text-[#66716a]">Review reported messages, remove harmful ones, and suspend or restore access.</p></div>
      {(error || notice) && <p role={error ? 'alert' : 'status'} className={`rounded-2xl p-4 text-sm ${error ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}>{error || notice}</p>}
      {setupWarning && <p className="rounded-2xl bg-[#fff8e8] p-4 text-sm text-[#7a5b16]">{setupWarning}</p>}

      <section className="rounded-3xl border border-[#d9d6ce] bg-white p-6">
        <h3 className="text-lg font-black">Reported messages</h3>
        {reports.length === 0 ? <p className="mt-3 text-sm text-[#66716a]">No reports to review.</p> : reports.map((report) => (
          <div key={report.id} className="mt-4 rounded-2xl bg-[#f6f4ef] p-4">
            <p className="text-sm font-black wrap-anywhere">{report.reason}</p>
            <p className="mt-1 text-xs text-[#66716a] wrap-anywhere">Reported by {report.reporter_name} · {roomLabel(report.room_role)} · {when(report.created_at)}</p>
            <p className="mt-3 whitespace-pre-wrap wrap-anywhere border-l-2 border-[#d9d6ce] pl-3 text-sm"><strong>{report.message_author_name}:</strong> {report.message_content}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button disabled={busy} onClick={() => removeMessage(report.message_id, report.message_author_name)} className={`${pill} bg-red-600 text-white`}>Remove message</button>
              <button disabled={busy} onClick={() => dismissReport(report.id)} className={`${pill} border`}>Dismiss</button>
            </div>
          </div>
        ))}
      </section>

      <section className="rounded-3xl border border-[#d9d6ce] bg-white p-6">
        <h3 className="text-lg font-black">Moderation log</h3>
        <p className="mt-1 text-xs text-[#66716a]">Recent pins, removals and dismissals in the selected room. Messages are not copied here.</p>
        {auditEvents.length === 0 ? <p className="mt-3 text-sm text-[#66716a]">No moderation actions recorded for this room yet.</p> : (
          <ul className="mt-3 divide-y divide-[#ece8df] text-sm">
            {auditEvents.map((event) => <li key={event.id} className="flex flex-wrap justify-between gap-2 py-2"><span className="font-bold">{AUDIT_LABELS[event.action] || event.action}</span><span className="text-xs text-[#66716a]">{event.actor_email} · {when(event.created_at)}</span></li>)}
          </ul>
        )}
      </section>

      <section className="rounded-3xl border border-[#d9d6ce] bg-white p-6">
        <h3 className="text-lg font-black">Room messages</h3>
        <div className="mt-3 flex flex-wrap gap-2">{ROOMS.map((item) => <button key={item.id} onClick={() => setRoom(item.id)} aria-pressed={room === item.id} className={`${pill} ${room === item.id ? 'bg-[#1e5b49] text-white' : 'border'}`}>{item.label}</button>)}</div>
        <div className="mt-4 max-h-[32rem] overflow-y-auto">
          {messages.length === 0 ? <p className="text-sm text-[#66716a]">No messages in this room.</p> : messages.map((message) => (
            <div key={message.id} className="flex items-start justify-between gap-4 border-b border-[#ece8df] py-3 last:border-0">
              <div className="min-w-0"><p className="text-sm font-black wrap-anywhere">{message.author_name} <span className="text-xs font-normal text-[#66716a]">{when(message.created_at)}</span></p><p className="mt-1 whitespace-pre-wrap wrap-anywhere text-sm">{message.content}</p></div>
              <button disabled={busy} onClick={() => removeMessage(message.id, message.author_name)} className={`${pill} shrink-0 border border-red-200 text-red-700`}>Remove</button>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-6 md:grid-cols-2">
        <div className="rounded-3xl border border-[#d9d6ce] bg-white p-6"><h3 className="text-lg font-black">Workers</h3>{people.workers.map((worker) => <div key={worker.id} className="mt-3 flex items-center justify-between gap-2 text-sm"><span>{worker.name} <small className="text-[#66716a]">({worker.status})</small></span><button disabled={busy} onClick={() => setAccess('worker', worker.id, worker.status === 'active' ? 'inactive' : 'active')} className="rounded-full border px-3 py-1 text-[10px] font-black uppercase">{worker.status === 'active' ? 'Ban' : 'Restore'}</button></div>)}</div>
        <div className="rounded-3xl border border-[#d9d6ce] bg-white p-6"><h3 className="text-lg font-black">Volunteers</h3>{people.volunteers.filter((volunteer) => volunteer.status === 'approved' && volunteer.applicant_role !== 'worker').map((volunteer) => <div key={volunteer.id} className="mt-3 flex items-center justify-between gap-2 text-sm"><span>{volunteer.name} <small className="text-[#66716a]">({volunteer.account_status || 'active'})</small></span><button disabled={busy} onClick={() => setAccess('volunteer', volunteer.id, volunteer.account_status === 'banned' ? 'active' : 'banned')} className="rounded-full border px-3 py-1 text-[10px] font-black uppercase">{volunteer.account_status === 'banned' ? 'Restore' : 'Ban'}</button></div>)}</div>
      </section>
    </div>
  );
}
