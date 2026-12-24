'use client';

import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Flag,
  Heart,
  Info,
  Lightbulb,
  MessageSquare,
  RefreshCw,
  Send,
  Shield,
  Sparkles,
  ThumbsUp,
  Users,
} from 'lucide-react';
import { portalFetch } from '../lib/portalFetch';

type Role = 'worker' | 'volunteer' | 'member';
type ReactionType = 'helpful' | 'love' | 'celebrate' | 'insightful';
type CommentItem = { id: string; message_id: string; author_name: string; content: string; created_at: string };
type Message = {
  id: string;
  author_name: string;
  content: string;
  created_at: string;
  reaction_counts?: Record<string, number>;
  my_reactions?: string[];
  comments?: CommentItem[];
};

const REACTIONS: Array<{ id: ReactionType; label: string; activeClass: string }> = [
  { id: 'helpful', label: 'Helpful', activeClass: 'bg-[#e9f0e9] text-[#1e5b49] border-[#1e5b49]/30' },
  { id: 'love', label: 'Support', activeClass: 'bg-rose-50 text-rose-700 border-rose-200' },
  { id: 'celebrate', label: 'Celebrate', activeClass: 'bg-amber-50 text-amber-700 border-amber-200' },
  { id: 'insightful', label: 'Insightful', activeClass: 'bg-sky-50 text-sky-700 border-sky-200' },
];

function ReactionIcon({ id, active }: { id: ReactionType; active: boolean }) {
  if (id === 'helpful') return <ThumbsUp size={13} className={active ? 'fill-current' : ''} />;
  if (id === 'love') return <Heart size={13} className={active ? 'fill-current' : ''} />;
  if (id === 'celebrate') return <Sparkles size={13} />;
  return <Lightbulb size={13} />;
}

const meta: Record<Role, { title: string; badge: string; description: string; placeholder: string; accent: string }> = {
  worker: {
    title: 'Worker Operations & Daily Activities',
    badge: 'Worker Group',
    description: 'Private operational group for active HMSI workers to post field updates, coordinate daily tasks, and share progress.',
    placeholder: 'Share an operational update or field activity…',
    accent: 'bg-[#1e5b49]',
  },
  volunteer: {
    title: 'Volunteer Community Room',
    badge: 'Volunteer Group',
    description: 'Private community group for active HMSI volunteers to connect, post updates, and collaborate on outreach.',
    placeholder: 'Share a volunteer update or outreach moment…',
    accent: 'bg-[#2a6f5b]',
  },
  member: {
    title: 'HMSI Member Lounge',
    badge: 'Member Group',
    description: 'Private lounge for active HMSI members to discuss initiatives, share news, and support community programs.',
    placeholder: 'Share something with fellow HMSI members…',
    accent: 'bg-[#b56b3b]',
  },
};

const post = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || 'H';
}

function relativeTime(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return date.toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' });
}

export default function RoleRoom({ role }: { role: Role }) {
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
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [commentBusyId, setCommentBusyId] = useState<string | null>(null);
  const [reactionBusyKey, setReactionBusyKey] = useState<string | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);

  const info = meta[role];

  const load = useCallback(async () => {
    const response = await portalFetch(`/api/portal/rooms/${role}`);
    if (response.status === 401) {
      setSignedOut(true);
      return;
    }
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'The room is unavailable.');
    setMessages(data.messages || []);
    setLoadError('');
  }, [role]);

  useEffect(() => {
    if (signedOut) return;
    void load().catch((cause) => setLoadError(cause instanceof Error ? cause.message : 'The room is unavailable.'));
    const timer = window.setInterval(() => void load().catch(() => undefined), 15_000);
    return () => window.clearInterval(timer);
  }, [load, signedOut]);

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!content.trim()) return;
    setSending(true);
    setError('');
    setNotice('');
    try {
      const response = await portalFetch(`/api/portal/rooms/${role}`, post({ content }));
      if (response.status === 401) {
        setSignedOut(true);
        return;
      }
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'The message could not be sent.');
      setMessages((current) => [data.message, ...current]);
      setContent('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The message could not be sent.');
    } finally {
      setSending(false);
    }
  }

  async function report(event: FormEvent) {
    event.preventDefault();
    setReporting(true);
    setError('');
    setNotice('');
    try {
      const response = await portalFetch(`/api/portal/rooms/${role}/reports`, post({ messageId: reportingId, reason }));
      if (response.status === 401) {
        setSignedOut(true);
        return;
      }
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'The report could not be sent.');
      setReportingId(null);
      setReason('');
      setNotice('Thank you. HMSI administrators will review this message.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The report could not be sent.');
    } finally {
      setReporting(false);
    }
  }

  async function toggleReaction(message: Message, reaction: ReactionType) {
    if (signedOut) return;
    const key = `${message.id}:${reaction}`;
    if (reactionBusyKey === key) return;
    setReactionBusyKey(key);
    setError('');

    const beforeMessages = messages;
    const alreadyActive = (message.my_reactions || []).includes(reaction);

    // Optimistic update
    setMessages((current) =>
      current.map((item) => {
        if (item.id !== message.id) return item;
        const prevCounts = { ...(item.reaction_counts || {}) };
        const prevMine = new Set(item.my_reactions || []);
        if (alreadyActive) {
          prevMine.delete(reaction);
          prevCounts[reaction] = Math.max(0, (prevCounts[reaction] || 0) - 1);
          if (prevCounts[reaction] === 0) delete prevCounts[reaction];
        } else {
          prevMine.add(reaction);
          prevCounts[reaction] = (prevCounts[reaction] || 0) + 1;
        }
        return { ...item, reaction_counts: prevCounts, my_reactions: Array.from(prevMine) };
      })
    );

    try {
      const response = await portalFetch(`/api/portal/rooms/${role}/reactions`, post({ messageId: message.id, reaction }));
      if (response.status === 401) {
        setSignedOut(true);
        return;
      }
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Could not update reaction.');
      setMessages((current) =>
        current.map((item) => {
          if (item.id !== message.id) return item;
          const nextMine = new Set(item.my_reactions || []);
          if (data.active) nextMine.add(reaction);
          else nextMine.delete(reaction);
          return { ...item, reaction_counts: data.counts || {}, my_reactions: Array.from(nextMine) };
        })
      );
    } catch (cause) {
      setMessages(beforeMessages);
      setError(cause instanceof Error ? cause.message : 'Could not update reaction.');
    } finally {
      setReactionBusyKey(null);
    }
  }

  async function submitComment(messageId: string, event?: FormEvent) {
    event?.preventDefault();
    const draft = (commentDrafts[messageId] || '').trim();
    if (!draft || signedOut) return;
    setCommentBusyId(messageId);
    setError('');
    try {
      const response = await portalFetch(`/api/portal/rooms/${role}/comments`, post({ messageId, content: draft }));
      if (response.status === 401) {
        setSignedOut(true);
        return;
      }
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Could not post comment.');
      setMessages((current) =>
        current.map((item) =>
          item.id === messageId ? { ...item, comments: [...(item.comments || []), data.comment] } : item
        )
      );
      setCommentDrafts((current) => ({ ...current, [messageId]: '' }));
      setOpenComments((current) => ({ ...current, [messageId]: true }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not post comment.');
    } finally {
      setCommentBusyId(null);
    }
  }

  function handleReply(authorName: string) {
    const mention = `@${authorName} `;
    setContent((current) => (current.startsWith(mention) ? current : `${mention}${current}`));
    composerRef.current?.focus();
    composerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  const orderedMessages = [...messages].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  return (
    <div className="min-h-screen bg-[#f0f2f5] text-[#1c1e21]">
      {/* Sticky top bar */}
      <header className="sticky top-0 z-30 border-b border-[#dadde1] bg-white shadow-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white ${info.accent}`}>
              <Users size={20} />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-black text-[#1c1e21] sm:text-base">{info.title}</p>
              <p className="flex items-center gap-1.5 text-xs text-[#65676b]">
                <Shield size={12} /> Private · {info.badge}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => void load().catch((cause) => setLoadError(cause instanceof Error ? cause.message : 'The room is unavailable.'))}
              className="hidden items-center gap-1.5 rounded-full bg-[#e4e6eb] px-3 py-2 text-xs font-bold text-[#1c1e21] hover:bg-[#d8dadf] sm:inline-flex"
            >
              <RefreshCw size={14} /> Refresh
            </button>
            <Link
              href="/portal"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#1e5b49] px-4 py-2 text-xs font-bold text-white hover:bg-[#174a3b]"
            >
              <ArrowLeft size={14} /> My workspace
            </Link>
          </div>
        </div>
      </header>

      {/* Group banner */}
      <div className="border-b border-[#dadde1] bg-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className={`mt-4 flex flex-col justify-between gap-4 rounded-2xl p-6 text-white sm:flex-row sm:items-end ${info.accent}`}>
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider">
                <Shield size={12} /> Active HMSI portal
              </span>
              <h1 className="mt-3 text-2xl font-black tracking-tight sm:text-3xl">{info.title}</h1>
              <p className="mt-1.5 max-w-2xl text-sm text-white/85">{info.description}</p>
            </div>
            <div className="shrink-0 rounded-xl bg-black/15 px-4 py-2 text-xs font-bold">
              {messages.length} {messages.length === 1 ? 'post' : 'posts'} in feed
            </div>
          </div>
          <div className="flex items-center gap-2 py-2 text-sm font-bold text-[#65676b]">
            <span className="border-b-2 border-[#1e5b49] px-3 py-2 text-[#1e5b49]">Discussion</span>
            <Link href="/portal/submissions" className="rounded-lg px-3 py-2 hover:bg-[#f0f2f5]">Submit proof</Link>
            <Link href="/portal" className="rounded-lg px-3 py-2 hover:bg-[#f0f2f5]">Dashboard</Link>
          </div>
        </div>
      </div>

      {/* Main 3-column Facebook-style layout */}
      <main className="mx-auto grid max-w-6xl gap-5 px-4 py-6 sm:px-6 lg:grid-cols-[240px_minmax(0,1fr)_280px]">
        {/* Left rail */}
        <aside className="hidden lg:block">
          <div className="sticky top-20 space-y-3 rounded-2xl border border-[#dadde1] bg-white p-4 shadow-sm">
            <p className="px-2 text-xs font-bold uppercase tracking-wider text-[#65676b]">Quick links</p>
            <nav className="space-y-1 text-sm font-semibold">
              <a href="#feed" className="flex items-center gap-2.5 rounded-xl bg-[#e9f0e9] px-3 py-2.5 text-[#1e5b49]">
                <MessageSquare size={16} /> Group feed
              </a>
              <Link href="/portal" className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[#1c1e21] hover:bg-[#f0f2f5]">
                <ArrowLeft size={16} /> My workspace
              </Link>
              <Link href="/portal/submissions" className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[#1c1e21] hover:bg-[#f0f2f5]">
                <Shield size={16} /> Submit proof
              </Link>
            </nav>
          </div>
        </aside>

        {/* Center feed column */}
        <section id="feed" className="min-w-0 space-y-4">
          {signedOut && (
            <p role="alert" className="rounded-2xl border border-[#e1ad45]/40 bg-[#fff8e8] p-4 text-sm text-[#7a5b16] shadow-sm">
              Your session has ended.{' '}
              <Link href="/login" className="font-black underline">
                Sign in again
              </Link>{' '}
              to keep using this room.
            </p>
          )}
          {!signedOut && (error || loadError) && (
            <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 shadow-sm">
              {error || loadError}
            </p>
          )}
          {notice && (
            <p role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 shadow-sm">
              {notice}
            </p>
          )}

          {/* Composer card */}
          <form onSubmit={send} className="rounded-2xl border border-[#dadde1] bg-white p-4 shadow-sm">
            <div className="flex items-start gap-3">
              <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-black text-white ${info.accent}`}>
                H
              </div>
              <div className="min-w-0 flex-1">
                <label className="sr-only" htmlFor="room-message">
                  Create a post
                </label>
                <textarea
                  ref={composerRef}
                  id="room-message"
                  value={content}
                  onChange={(event) => setContent(event.target.value)}
                  maxLength={2000}
                  rows={3}
                  disabled={signedOut}
                  className="w-full resize-none rounded-2xl bg-[#f0f2f5] px-4 py-3 text-sm text-[#1c1e21] placeholder-[#65676b] outline-none focus:bg-white focus:ring-2 focus:ring-[#1e5b49]"
                  placeholder={info.placeholder}
                />
                <div className="mt-3 flex items-center justify-between gap-3 border-t border-[#e4e6eb] pt-3">
                  <span className="text-xs font-medium text-[#65676b]">{content.length}/2000</span>
                  <button
                    disabled={sending || signedOut || !content.trim()}
                    className="inline-flex items-center gap-2 rounded-full bg-[#1e5b49] px-5 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#174a3b] disabled:opacity-50"
                  >
                    <Send size={14} /> {sending ? 'Posting…' : 'Post'}
                  </button>
                </div>
              </div>
            </div>
          </form>

          {/* Feed posts */}
          {orderedMessages.length === 0 ? (
            <div className="rounded-2xl border border-[#dadde1] bg-white p-10 text-center shadow-sm">
              <MessageSquare size={30} className="mx-auto text-[#65676b]" />
              <p className="mt-3 text-base font-bold text-[#1c1e21]">No posts yet</p>
              <p className="mt-1 text-sm text-[#65676b]">Be the first to share an update with this group.</p>
            </div>
          ) : (
            orderedMessages.map((message) => {
              const counts = message.reaction_counts || {};
              const mine = message.my_reactions || [];
              const comments = message.comments || [];
              const commentsExpanded = Boolean(openComments[message.id]);
              return (
                <article key={message.id} className="rounded-2xl border border-[#dadde1] bg-white shadow-sm">
                  <div className="p-4">
                    {/* Post header */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e4e6eb] text-xs font-black text-[#1c1e21]">
                          {initials(message.author_name)}
                        </div>
                        <div className="min-w-0">
                          <strong className="block truncate text-sm font-bold text-[#1c1e21]">{message.author_name}</strong>
                          <time className="block text-xs text-[#65676b]" title={new Date(message.created_at).toLocaleString('en-NG')}>
                            {relativeTime(message.created_at)} · {info.badge}
                          </time>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={signedOut}
                        onClick={() => {
                          setReportingId(reportingId === message.id ? null : message.id);
                          setReason('');
                        }}
                        aria-expanded={reportingId === message.id}
                        aria-label={`Report message from ${message.author_name}`}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-semibold text-[#65676b] hover:bg-[#f0f2f5] hover:text-red-700 disabled:opacity-50"
                      >
                        <Flag size={13} /> {reportingId === message.id ? 'Cancel' : 'Report'}
                      </button>
                    </div>

                    {/* Post content */}
                    <p className="mt-3 whitespace-pre-wrap wrap-anywhere text-[15px] leading-6 text-[#1c1e21]">{message.content}</p>

                    {/* Report form */}
                    {reportingId === message.id && (
                      <form onSubmit={report} className="mt-4 rounded-xl border border-red-100 bg-red-50/70 p-4">
                        <label htmlFor="report-reason" className="block text-xs font-bold text-red-900">
                          What is wrong with this message?
                        </label>
                        <input
                          id="report-reason"
                          required
                          minLength={3}
                          maxLength={500}
                          autoFocus
                          value={reason}
                          onChange={(event) => setReason(event.target.value)}
                          className="mt-2 w-full rounded-xl border border-red-200 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-red-400"
                        />
                        <button
                          disabled={reporting}
                          className="mt-3 rounded-full bg-red-700 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white disabled:opacity-50"
                        >
                          {reporting ? 'Sending…' : 'Send report'}
                        </button>
                      </form>
                    )}
                  </div>

                  {/* Reaction pills */}
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-[#e4e6eb] px-4 py-2">
                    {REACTIONS.map((item) => {
                      const active = mine.includes(item.id);
                      const count = counts[item.id] || 0;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={signedOut || reactionBusyKey === `${message.id}:${item.id}`}
                          onClick={() => void toggleReaction(message, item.id)}
                          aria-pressed={active}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition disabled:opacity-50 ${
                            active
                              ? item.activeClass
                              : 'border-[#e4e6eb] bg-[#f8f9fa] text-[#65676b] hover:bg-[#e4e6eb]'
                          }`}
                        >
                          <ReactionIcon id={item.id} active={active} />
                          <span>{item.label}</span>
                          {count > 0 && <span className="font-bold">{count}</span>}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => setOpenComments((current) => ({ ...current, [message.id]: !current[message.id] }))}
                      className="ml-auto inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold text-[#65676b] hover:bg-[#f0f2f5]"
                    >
                      <MessageSquare size={14} />
                      <span>{comments.length > 0 ? `${comments.length} ${comments.length === 1 ? 'Comment' : 'Comments'}` : 'Comment'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={signedOut}
                      onClick={() => handleReply(message.author_name)}
                      className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-[#65676b] hover:bg-[#f0f2f5] disabled:opacity-50"
                    >
                      Mention
                    </button>
                  </div>

                  {/* Threaded comments drawer */}
                  {commentsExpanded && (
                    <div className="space-y-3 border-t border-[#e4e6eb] bg-[#f7f8fa] px-4 py-3 rounded-b-2xl">
                      {comments.length > 0 && (
                        <ul className="space-y-2.5">
                          {comments.map((comment) => (
                            <li key={comment.id} className="flex items-start gap-2.5">
                              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#e4e6eb] text-[10px] font-black text-[#1c1e21]">
                                {initials(comment.author_name)}
                              </div>
                              <div className="min-w-0 flex-1 rounded-2xl bg-white px-3.5 py-2 shadow-sm border border-[#e4e6eb]">
                                <div className="flex items-baseline justify-between gap-2">
                                  <span className="text-xs font-bold text-[#1c1e21]">{comment.author_name}</span>
                                  <time className="text-[10px] text-[#65676b]">{relativeTime(comment.created_at)}</time>
                                </div>
                                <p className="mt-0.5 whitespace-pre-wrap wrap-anywhere text-xs leading-5 text-[#1c1e21]">
                                  {comment.content}
                                </p>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}

                      <form onSubmit={(event) => void submitComment(message.id, event)} className="flex items-end gap-2">
                        <textarea
                          rows={1}
                          value={commentDrafts[message.id] || ''}
                          onChange={(event) => setCommentDrafts((current) => ({ ...current, [message.id]: event.target.value }))}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' && !event.shiftKey) {
                              event.preventDefault();
                              void submitComment(message.id);
                            }
                          }}
                          maxLength={1000}
                          disabled={signedOut || commentBusyId === message.id}
                          placeholder="Write a comment… (Enter to post)"
                          aria-label={`Write a comment on ${message.author_name}'s post`}
                          className="min-h-[38px] flex-1 resize-none rounded-2xl border border-[#dadde1] bg-white px-3.5 py-2 text-xs text-[#1c1e21] placeholder-[#65676b] outline-none focus:ring-2 focus:ring-[#1e5b49]"
                        />
                        <button
                          type="submit"
                          disabled={signedOut || commentBusyId === message.id || !(commentDrafts[message.id] || '').trim()}
                          className="inline-flex h-[38px] shrink-0 items-center justify-center rounded-full bg-[#1e5b49] px-3.5 text-xs font-bold text-white hover:bg-[#174a3b] disabled:opacity-50"
                        >
                          <Send size={13} />
                        </button>
                      </form>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </section>

        {/* Right rail */}
        <aside className="hidden lg:block">
          <div className="sticky top-20 space-y-4">
            <div className="rounded-2xl border border-[#dadde1] bg-white p-4 shadow-sm">
              <h2 className="flex items-center gap-2 text-sm font-black text-[#1c1e21]">
                <Info size={16} className="text-[#1e5b49]" /> About this group
              </h2>
              <p className="mt-2 text-xs leading-5 text-[#65676b]">
                Only active users with the matching role can read or send messages here. HMSI administrators can read and remove messages.
              </p>
              <div className="mt-4 space-y-2 border-t border-[#e4e6eb] pt-3 text-xs text-[#65676b]">
                <p className="flex items-center gap-2 font-semibold text-[#1c1e21]">
                  <Shield size={14} className="text-[#1e5b49]" /> Private · Role-restricted
                </p>
                <p className="flex items-center gap-2 font-semibold text-[#1c1e21]">
                  <RefreshCw size={14} className="text-[#1e5b49]" /> Auto-refreshes every 15s
                </p>
              </div>
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
