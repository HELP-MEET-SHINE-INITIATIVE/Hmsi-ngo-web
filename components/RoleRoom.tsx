'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { portalFetch } from '../lib/portalFetch';
import { ADMIN_ROOM_ACCESS_HEADER, ADMIN_ROOM_ACCESS_VALUE } from '../lib/roomAccess';

type Role = 'worker' | 'volunteer' | 'member';
type Badge = 'admin' | 'worker' | 'volunteer' | 'member';
type Message = { id: string; author_name: string; content: string; created_at: string; topic: string; pinned: boolean; author_badge?: Badge };
// Keep in step with ROOM_TOPICS in lib/roleRooms.ts (that module is server-only).
const topics: Array<{ id: string; label: string }> = [{ id: 'general', label: 'General' }, { id: 'field_teams', label: 'Field teams' }, { id: 'training', label: 'Training' }, { id: 'questions', label: 'Questions' }];
const topicLabel: Record<string, string> = Object.fromEntries(topics.map((topic) => [topic.id, topic.label]));
type MyReport = { id: string; status: 'pending' | 'removed' | 'dismissed'; reason: string; created_at: string; reviewed_at: string | null };
const badgeLabel: Record<Badge, string> = { admin: 'HMSI Admin', worker: 'Worker', volunteer: 'Volunteer', member: 'Member' };
const outcomeLabel: Record<MyReport['status'], string> = { pending: 'Under review', removed: 'Reviewed: the message was removed', dismissed: 'Reviewed: no action was needed' };
const title: Record<Role, string> = { worker: 'Worker Operations & Daily Activities', volunteer: 'Volunteer Community Room', member: 'HMSI Member Lounge' };
const post = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export default function RoleRoom({ role, isAdmin = false }: { role: Role; isAdmin?: boolean }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [content, setContent] = useState('');
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [sending, setSending] = useState(false);
  const [signedOut, setSignedOut] = useState(false);
  const [reportingId, setReportingId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [reporting, setReporting] = useState(false);
  const [reports, setReports] = useState<MyReport[]>([]);
  const [pinned, setPinned] = useState<Message[]>([]);
  const [topicFilter, setTopicFilter] = useState('all');
  const [composeTopic, setComposeTopic] = useState('general');
  const visibleMessages = topicFilter === 'all' ? messages : messages.filter((message) => message.topic === topicFilter);
  // Unread state is kept per device. Sending a message counts as reading the room.
  const [lastRead, setLastRead] = useState<string | null>(null);
  const lastReadKey = `hmsi-room-last-read-${role}`;
  const unreadCount = lastRead ? messages.filter((message) => message.created_at > lastRead).length : 0;
  const markRead = useCallback(() => {
    const now = new Date().toISOString();
    try { window.localStorage.setItem(lastReadKey, now); } catch { /* storage may be blocked; the count stays until the next read */ }
    setLastRead(now);
  }, [lastReadKey]);
  useEffect(() => {
    let stored: string | null = null;
    try { stored = window.localStorage.getItem(lastReadKey); } catch { stored = null; }
    // First visit on this device: start from now, so the room does not show its whole history as unread.
    if (!stored) { markRead(); return; }
    setLastRead(stored);
  }, [lastReadKey, markRead]);

  const roomFetch = useCallback((url: string, init: RequestInit = {}) => {
    if (!isAdmin) return portalFetch(url, init);
    const headers = new Headers(init.headers);
    headers.set(ADMIN_ROOM_ACCESS_HEADER, ADMIN_ROOM_ACCESS_VALUE);
    return fetch(url, { ...init, cache: 'no-store', credentials: 'include', headers });
  }, [isAdmin]);

  const load = useCallback(async () => {
    const response = await roomFetch(`/api/portal/rooms/${role}`);
    if (response.status === 401) { setSignedOut(true); return; }
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'The room is unavailable.');
    setMessages(data.messages || []); setPinned(data.pinned || []); setLoadError('');
    if (!isAdmin) {
      // Report outcomes are shown to the reporter only; reviewer and reported-person details are not returned.
      const reportResponse = await roomFetch(`/api/portal/rooms/${role}/reports`).catch(() => null);
      if (reportResponse?.ok) setReports((await reportResponse.json()).reports || []);
    }
  }, [role, roomFetch, isAdmin]);

  useEffect(() => {
    if (signedOut) return;
    void load().catch((cause) => setLoadError(cause instanceof Error ? cause.message : 'The room is unavailable.'));
    // Refresh every 5 seconds while the tab is visible, and as soon as it becomes visible again.
    const refresh = () => { if (document.visibilityState === 'visible') void load().catch(() => undefined); };
    const timer = window.setInterval(refresh, 5_000);
    document.addEventListener('visibilitychange', refresh);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
  }, [load, signedOut]);

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!content.trim()) return;
    setSending(true); setError(''); setNotice('');
    try {
      const response = await roomFetch(`/api/portal/rooms/${role}`, post({ content, topic: composeTopic }));
      if (response.status === 401) { setSignedOut(true); return; }
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'The message could not be sent.');
      setMessages((current) => [...current, data.message]); setContent(''); markRead();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'The message could not be sent.'); } finally { setSending(false); }
  }

  async function setPin(message: Message, pin: boolean) {
    setError(''); setNotice('');
    const response = await roomFetch(`/api/portal/rooms/${role}/pins`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messageId: message.id, pinned: pin }) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) { setError(data.error || 'The notice could not be updated.'); return; }
    setNotice(pin ? 'Notice pinned at the top of the room.' : 'Notice unpinned.');
    await load().catch(() => undefined);
  }

  async function report(event: FormEvent) {
    event.preventDefault();
    setReporting(true); setError(''); setNotice('');
    try {
      const response = await roomFetch(`/api/portal/rooms/${role}/reports`, post({ messageId: reportingId, reason }));
      if (response.status === 401) { setSignedOut(true); return; }
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'The report could not be sent.');
      setReportingId(null); setReason(''); setNotice('Thank you. HMSI administrators will review this message and the outcome will appear under Your reports.'); void load().catch(() => undefined);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'The report could not be sent.'); } finally { setReporting(false); }
  }

  return (
    <main className="min-h-screen bg-[#f6f4ef] px-6 py-10 text-[#17221e]">
      <div className="mx-auto max-w-3xl">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.2em] text-[#b56b3b]">{isAdmin ? 'Administrator room access' : 'Active HMSI portal'}</p>
            <h1 className="mt-2 text-4xl font-black">{title[role]}</h1>
            <p className="mt-3 text-sm leading-6 text-[#66716a]">{isAdmin ? 'You are viewing this room as HMSI Admin. Messages you send are attributed to HMSI Admin. Use moderation to remove messages or review reports.' : 'Only active users with the matching role can read or send messages here. HMSI administrators can also read the room, post as HMSI Admin, and remove messages. Messages refresh while this page is open.'}</p>
          </div>
          {isAdmin ? <Link href="/hmsi-control?view=moderation" className="inline-flex shrink-0 self-start rounded-full border border-[#d9d6ce] px-4 py-2 text-xs font-black uppercase tracking-widest text-[#1e5b49]">Admin moderation</Link> : <Link href="/portal" className="inline-flex shrink-0 self-start rounded-full border border-[#d9d6ce] px-4 py-2 text-xs font-black uppercase tracking-widest text-[#1e5b49]">My workspace</Link>}
        </div>
        <section aria-label="Room conduct charter" className="mt-6 rounded-3xl border border-[#e1ad45]/40 bg-[#fff8e8] p-5 text-sm leading-6 text-[#17221e]">
          <p className="text-xs font-black uppercase tracking-[0.18em] text-[#b56b3b]">Room conduct</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Be respectful and keep messages relevant to HMSI work.</li>
            <li>Do not share donor, beneficiary, staff, or volunteer personal details, or any passwords or keys.</li>
            <li>Use Report on any message that breaks these rules. HMSI administrators review every report.</li>
            <li>For safeguarding concerns about a child or vulnerable person, use the <Link href="/safeguarding" className="font-black underline">safeguarding</Link> page instead of this room.</li>
          </ul>
        </section>
        {signedOut && <p role="alert" className="mt-5 rounded-2xl border border-[#e1ad45]/40 bg-[#fff8e8] p-4 text-sm text-[#7a5b16]">Your session has ended. <Link href={isAdmin ? '/hmsi-control' : '/login'} className="font-black underline">{isAdmin ? 'Sign in to admin control' : 'Sign in again'}</Link> to keep using this room.</p>}
        {!signedOut && (error || loadError) && <p role="alert" className="mt-5 rounded-2xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">{error || loadError}</p>}
        {notice && <p role="status" className="mt-5 rounded-2xl border border-emerald-100 bg-emerald-50 p-4 text-sm text-emerald-700">{notice}</p>}
        {unreadCount > 0 && (
          <div role="status" className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#e9f0e9] p-4 text-sm font-bold text-[#1e5b49]">
            <span>{unreadCount} new message{unreadCount === 1 ? '' : 's'} since you last read this room</span>
            <button type="button" onClick={markRead} className="rounded-full border border-[#1e5b49] px-4 py-2 text-xs font-black uppercase tracking-widest text-[#1e5b49]">Mark as read</button>
          </div>
        )}
        {pinned.length > 0 && (
          <section aria-label="Pinned announcements" className="mt-8 space-y-3 rounded-3xl border border-[#1e5b49]/30 bg-[#e9f0e9] p-5">
            <p className="text-xs font-black uppercase tracking-[0.18em] text-[#1e5b49]">Pinned announcements</p>
            {pinned.map((message) => (
              <article key={`pin-${message.id}`} className="rounded-2xl bg-white p-4">
                <div className="flex items-start justify-between gap-3"><strong className="text-sm wrap-anywhere">{message.author_name}</strong>{isAdmin && <button type="button" onClick={() => void setPin(message, false)} className="shrink-0 rounded-full px-2 py-1 text-xs font-bold text-[#66716a] underline-offset-2 hover:underline">Unpin</button>}</div>
                <p className="mt-1 whitespace-pre-wrap wrap-anywhere text-sm leading-6">{message.content}</p>
                <time className="mt-2 block text-xs text-[#66716a]">{new Date(message.created_at).toLocaleString('en-NG')}</time>
              </article>
            ))}
          </section>
        )}
        <div role="group" aria-label="Filter by topic" className="mt-8 flex flex-wrap gap-2">
          {[{ id: 'all', label: 'All topics' }, ...topics].map((topic) => (
            <button key={topic.id} type="button" aria-pressed={topicFilter === topic.id} onClick={() => setTopicFilter(topic.id)} className={`rounded-full px-4 py-2 text-xs font-black uppercase tracking-widest ${topicFilter === topic.id ? 'bg-[#1e5b49] text-white' : 'border border-[#d9d6ce] bg-white text-[#1e5b49]'}`}>{topic.label}</button>
          ))}
        </div>
        <section className="mt-3 space-y-3 rounded-3xl border border-[#d9d6ce] bg-white p-5">
          {visibleMessages.length === 0 ? <p className="text-sm text-[#66716a]">{messages.length === 0 ? 'No messages have been posted yet.' : 'No messages in this topic yet.'}</p> : visibleMessages.map((message) => (
            <article key={message.id} className="border-b border-[#ece8df] pb-3 last:border-0">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <strong className="min-w-0 text-sm wrap-anywhere">{message.author_name}</strong>
                  {message.author_badge && <span className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-widest ${message.author_badge === 'admin' ? 'bg-[#1e5b49] text-white' : 'bg-[#e9f0e9] text-[#1e5b49]'}`}>{badgeLabel[message.author_badge]}</span>}
                </div>
                {isAdmin && <button type="button" onClick={() => void setPin(message, !message.pinned)} className="shrink-0 rounded-full px-2 py-1 text-xs font-bold text-[#1e5b49] underline-offset-2 hover:underline">{message.pinned ? 'Unpin' : 'Pin'}</button>}
                {!isAdmin && <button type="button" disabled={signedOut} onClick={() => { setReportingId(reportingId === message.id ? null : message.id); setReason(''); }} aria-expanded={reportingId === message.id} aria-label={`Report message from ${message.author_name}`} className="shrink-0 rounded-full px-2 py-1 text-xs font-bold text-[#66716a] underline-offset-2 hover:text-red-700 hover:underline disabled:opacity-50">{reportingId === message.id ? 'Cancel' : 'Report'}</button>}
              </div>
              <p className="mt-1 whitespace-pre-wrap wrap-anywhere text-sm leading-6">{message.content}</p>
              <p className="mt-2 text-xs text-[#66716a]"><time>{new Date(message.created_at).toLocaleString('en-NG')}</time> · <span className="font-bold text-[#1e5b49]">{topicLabel[message.topic] || 'General'}</span></p>
              {!isAdmin && reportingId === message.id && (
                <form onSubmit={report} className="mt-3 rounded-2xl bg-[#f6f4ef] p-4">
                  <label htmlFor="report-reason" className="block text-xs font-black">What is wrong with this message?</label>
                  <input id="report-reason" required minLength={3} maxLength={500} autoFocus value={reason} onChange={(event) => setReason(event.target.value)} className="mt-2 w-full rounded-xl border border-[#d9d6ce] bg-white p-3 text-sm" />
                  <button disabled={reporting} className="mt-3 rounded-full bg-red-700 px-4 py-2 text-xs font-black uppercase tracking-widest text-white disabled:opacity-50">{reporting ? 'Sending…' : 'Send report'}</button>
                </form>
              )}
            </article>
          ))}
        </section>
        {!isAdmin && reports.length > 0 && (
          <section aria-label="Your report outcomes" className="mt-5 rounded-3xl border border-[#d9d6ce] bg-white p-5">
            <p className="text-sm font-black">Your reports</p>
            <ul className="mt-3 space-y-2 text-sm">
              {reports.map((report) => (
                <li key={report.id} className="rounded-2xl bg-[#f6f4ef] p-3">
                  <span className="font-black">{outcomeLabel[report.status]}</span>
                  <span className="block text-xs text-[#66716a]">Reported {new Date(report.created_at).toLocaleString('en-NG')}{report.reviewed_at ? ` · reviewed ${new Date(report.reviewed_at).toLocaleString('en-NG')}` : ''}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <form onSubmit={send} className="mt-5 rounded-3xl border border-[#d9d6ce] bg-white p-5">
          <label className="block text-sm font-black" htmlFor="room-message">{isAdmin ? 'Message as HMSI Admin' : 'Message'}</label>
          <label className="mt-3 block text-xs font-black" htmlFor="room-topic">Topic</label>
          <select id="room-topic" value={composeTopic} onChange={(event) => setComposeTopic(event.target.value)} className="mt-2 rounded-xl border border-[#d9d6ce] bg-white p-2 text-sm">
            {topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.label}</option>)}
          </select>
          <textarea id="room-message" value={content} onChange={(event) => setContent(event.target.value)} maxLength={2000} rows={4} className="mt-2 w-full rounded-2xl border border-[#d9d6ce] p-3" placeholder={isAdmin ? 'Share an administrator update…' : 'Share a relevant daily update…'} />
          <button disabled={sending || signedOut} className="mt-3 rounded-full bg-[#1e5b49] px-5 py-3 text-xs font-black uppercase tracking-widest text-white disabled:opacity-50">{sending ? 'Sending…' : isAdmin ? 'Post as HMSI Admin' : 'Send message'}</button>
        </form>
      </div>
    </main>
  );
}
