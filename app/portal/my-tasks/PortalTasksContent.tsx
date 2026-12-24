'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock3,
  FileUp,
  Hash,
  LogOut,
  Menu,
  MessageCircle,
  PlayCircle,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import WorkspaceOpportunities from '../../../components/WorkspaceOpportunities';
import { portalFetch, renewPortalSession } from '../../../lib/portalFetch';

type Role = 'worker' | 'volunteer' | 'member';
type ChannelId = 'my-jobs' | 'how-it-works' | 'opportunities';
type Assignment = {
  id: string;
  title: string;
  description: string;
  kind: string;
  priority?: string | null;
  status: string;
  due_at: string | null;
  proof_required?: boolean;
  proof_count?: number;
  completion_note?: string | null;
  review_note?: string | null;
  created_at: string;
  updated_at: string;
};
type Payload = { identity: { name: string; role: Role }; assignments: Assignment[]; message: string | null };

const roleConfig: Record<
  Role,
  {
    title: string;
    eyebrow: string;
    intro: string;
    roomLink: string;
    roomLabel: string;
    taskLabel: string;
    opportunityLabel: string;
    accent: string;
    short: string;
    serverColor: string;
  }
> = {
  worker: {
    title: 'Worker operations workspace',
    eyebrow: 'Field operations',
    intro: 'Review your verified work queue, coordinate safely, and submit completed work to HMSI administration for approval.',
    roomLink: '/worker-room',
    roomLabel: 'Worker Operations Room',
    taskLabel: 'My assigned jobs',
    opportunityLabel: 'Worker opportunities',
    accent: 'Operational assignments',
    short: 'W',
    serverColor: 'bg-[#1e5b49]',
  },
  volunteer: {
    title: 'Volunteer workspace',
    eyebrow: 'Community contribution',
    intro: 'Review assigned community work, coordinate safely, and submit private supporting material directly against the task for HMSI review.',
    roomLink: '/volunteer-room',
    roomLabel: 'Volunteer Community Room',
    taskLabel: 'My assigned jobs',
    opportunityLabel: 'Volunteer opportunities',
    accent: 'Volunteer pathways',
    short: 'V',
    serverColor: 'bg-[#2a6f5b]',
  },
  member: {
    title: 'Member workspace',
    eyebrow: 'Advocacy and participation',
    intro: 'Follow your member action list, submit a completion note for review, and use your approved HMSI participation tools.',
    roomLink: '/member-room',
    roomLabel: 'HMSI Member Lounge',
    taskLabel: 'My member action list',
    opportunityLabel: 'Member pathways',
    accent: 'Member actions',
    short: 'M',
    serverColor: 'bg-[#b56b3b]',
  },
};

function statusLabel(status: string) {
  return status.replaceAll('_', ' ');
}

function formatDue(value: string | null) {
  if (!value) return 'No due date set';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Due date unavailable'
    : `Due ${date.toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Lagos' })} WAT`;
}

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || 'H';
}

export default function PortalTasksContent({ expectedRole }: { expectedRole: Role }) {
  const router = useRouter();
  const [payload, setPayload] = useState<Payload | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [proofUrls, setProofUrls] = useState<Record<string, string>>({});
  const [activeChannel, setActiveChannel] = useState<ChannelId>('my-jobs');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const load = async () => {
    try {
      const response = await portalFetch('/api/portal/tasks');
      const data = await response.json().catch(() => ({}));
      if (response.status === 401) {
        router.replace('/login');
        return;
      }
      if (!response.ok) throw new Error(data.error || 'Your tasks are temporarily unavailable.');
      if (data.identity?.role !== expectedRole) {
        router.replace('/portal');
        return;
      }
      setPayload(data);
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Your tasks are temporarily unavailable.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    const refreshTimer = window.setInterval(() => void load(), 300_000);
    const sessionTimer = window.setInterval(() => {
      void renewPortalSession().catch(() => undefined);
    }, 600_000);
    return () => {
      window.clearInterval(refreshTimer);
      window.clearInterval(sessionTimer);
    };
  }, [expectedRole, router]);

  async function signOut() {
    await fetch('/api/portal/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => undefined);
    router.replace('/login');
  }

  async function updateTask(id: string, status: 'in_progress' | 'submitted') {
    setUpdatingId(id);
    setError('');
    setNotice('');
    try {
      const response = await portalFetch('/api/portal/tasks', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status, completion_note: notes[id] || undefined }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.task) throw new Error(data.error || 'This task could not be updated.');
      setPayload((current) =>
        current
          ? {
              ...current,
              assignments: current.assignments.map((assignment) =>
                assignment.id === id ? { ...assignment, ...data.task } : assignment
              ),
            }
          : current
      );
      setNotice(
        status === 'submitted'
          ? 'Your work was submitted for HMSI administrator approval.'
          : 'Job accepted. You can now complete the required steps.'
      );
      if (status === 'submitted') setNotes((current) => ({ ...current, [id]: '' }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'This task could not be updated.');
    } finally {
      setUpdatingId(null);
    }
  }

  async function submitVolunteerProof(assignment: Assignment) {
    const proofUrl = (proofUrls[assignment.id] || '').trim();
    setUpdatingId(assignment.id);
    setError('');
    setNotice('');
    try {
      const response = await portalFetch('/api/portal/volunteer-proofs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assignmentId: assignment.id, proofUrl, note: notes[assignment.id] || undefined }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.task) throw new Error(data.error || 'This proof could not be submitted.');
      setPayload((current) =>
        current
          ? {
              ...current,
              assignments: current.assignments.map((item) =>
                item.id === assignment.id ? { ...item, ...data.task, proof_count: (item.proof_count || 0) + 1 } : item
              ),
            }
          : current
      );
      setProofUrls((current) => ({ ...current, [assignment.id]: '' }));
      setNotes((current) => ({ ...current, [assignment.id]: '' }));
      setNotice('Your private proof link was submitted for HMSI review.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'This proof could not be submitted.');
    } finally {
      setUpdatingId(null);
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#313338] px-6 text-[#b5bac1]">
        Loading your HMSI workspace…
      </main>
    );
  }

  if (error && !payload) {
    return (
      <main className="min-h-screen bg-[#313338] px-6 py-16 text-[#f2f3f5]">
        <div className="mx-auto max-w-xl rounded-2xl border border-red-500/30 bg-[#2b2d31] p-8">
          <h1 className="text-2xl font-black text-red-400">Workspace unavailable</h1>
          <p className="mt-3 text-sm leading-6 text-[#b5bac1]">{error}</p>
          <Link href="/login" className="mt-6 inline-block font-bold text-[#23a55a] underline">
            Return to sign in
          </Link>
        </div>
      </main>
    );
  }

  const role = payload?.identity.role || expectedRole;
  const config = roleConfig[role];
  const assignments = payload?.assignments || [];
  const openCount = assignments.filter((assignment) =>
    ['assigned', 'in_progress', 'revisions_requested'].includes(assignment.status)
  ).length;

  const channelMeta: Record<ChannelId, { label: string; topic: string }> = {
    'my-jobs': { label: 'my-jobs', topic: config.intro },
    'how-it-works': { label: 'how-it-works', topic: 'Step-by-step workflow and workspace summary' },
    opportunities: { label: 'opportunities', topic: `Browse approved ${config.opportunityLabel.toLowerCase()}` },
  };

  const selectChannel = (channel: ChannelId) => {
    setActiveChannel(channel);
    setMobileMenuOpen(false);
  };

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col bg-[#2b2d31] text-[#949ba4]">
      {/* Server Header */}
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-[#1e1f22] px-4">
        <div className="min-w-0">
          <p className="truncate text-sm font-black text-[#f2f3f5]">HMSI {role[0].toUpperCase() + role.slice(1)}</p>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="rounded p-1 text-[#b5bac1] hover:bg-[#3f4147] lg:hidden"
          aria-label="Close channel menu"
        >
          <X size={18} />
        </button>
      </div>

      {/* Channels List */}
      <nav aria-label="Workspace menu" className="flex-1 space-y-5 overflow-y-auto px-2 py-4">
        <div>
          <p className="px-2 text-[11px] font-bold uppercase tracking-wider text-[#949ba4]">Workspace</p>
          <div className="mt-1 space-y-0.5">
            {(['my-jobs', 'how-it-works', 'opportunities'] as ChannelId[]).map((channel) => {
              const active = activeChannel === channel;
              return (
                <button
                  key={channel}
                  type="button"
                  onClick={() => selectChannel(channel)}
                  className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-sm font-medium transition ${
                    active ? 'bg-[#404249] text-[#f2f3f5]' : 'text-[#949ba4] hover:bg-[#35373c] hover:text-[#dbdee1]'
                  }`}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <Hash size={17} className="shrink-0 opacity-80" />
                    <span className="truncate">{channel}</span>
                  </span>
                  {channel === 'my-jobs' && openCount > 0 && (
                    <span className="rounded-full bg-[#da373c] px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                      {openCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="px-2 text-[11px] font-bold uppercase tracking-wider text-[#949ba4]">Community</p>
          <div className="mt-1 space-y-0.5">
            <Link
              href={config.roomLink}
              className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium text-[#949ba4] transition hover:bg-[#35373c] hover:text-[#dbdee1]"
            >
              <MessageCircle size={16} className="shrink-0 opacity-80" />
              <span className="truncate">{role}-room</span>
            </Link>
            <Link
              href="/portal/submissions"
              className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium text-[#949ba4] transition hover:bg-[#35373c] hover:text-[#dbdee1]"
            >
              <FileUp size={16} className="shrink-0 opacity-80" />
              <span className="truncate">submit-proof</span>
            </Link>
          </div>
        </div>
      </nav>

      {/* Discord-style bottom user bar */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[#1e1f22] bg-[#232428] px-2.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="relative shrink-0">
            <div className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-black text-white ${config.serverColor}`}>
              {initials(payload?.identity.name || 'H')}
            </div>
            <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[#232428] bg-[#23a55a]" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-[#f2f3f5]">{payload?.identity.name}</p>
            <p className="truncate text-[11px] capitalize text-[#949ba4]">{role}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={signOut}
          title="Sign out"
          aria-label="Sign out"
          className="shrink-0 rounded-md p-1.5 text-[#b5bac1] transition hover:bg-[#35373c] hover:text-red-400"
        >
          <LogOut size={16} />
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#313338] text-[#f2f3f5]">
      {/* Leftmost Discord Server Rail */}
      <aside className="hidden w-[72px] shrink-0 flex-col items-center gap-3 bg-[#1e1f22] py-3 md:flex">
        <div
          title={config.title}
          className={`relative flex h-12 w-12 items-center justify-center rounded-2xl text-sm font-black text-white shadow-md ${config.serverColor}`}
        >
          <span className="absolute -left-3 h-8 w-1 rounded-r-full bg-white" />
          {config.short}
        </div>
        <div className="h-[2px] w-8 rounded-full bg-[#35363c]" />
        <Link
          href={config.roomLink}
          title={config.roomLabel}
          aria-label={config.roomLabel}
          className="flex h-12 w-12 items-center justify-center rounded-[24px] bg-[#313338] text-[#23a55a] transition hover:rounded-2xl hover:bg-[#23a55a] hover:text-white"
        >
          <Users size={20} />
        </Link>
        <Link
          href="/portal/submissions"
          title="Submit proof"
          aria-label="Submit proof"
          className="flex h-12 w-12 items-center justify-center rounded-[24px] bg-[#313338] text-[#b5bac1] transition hover:rounded-2xl hover:bg-[#1e5b49] hover:text-white"
        >
          <FileUp size={20} />
        </Link>
      </aside>

      {/* Desktop Channel Sidebar */}
      <aside className="hidden w-60 shrink-0 lg:block">{renderSidebarContent()}</aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/60" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative z-10 w-64 max-w-[85vw]">{renderSidebarContent()}</div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex min-w-0 flex-1 flex-col bg-[#313338]">
        {/* Channel Top Bar */}
        <header className="sticky top-0 z-20 flex h-12 shrink-0 items-center justify-between gap-3 border-b border-[#1e1f22] bg-[#313338] px-4 shadow-sm">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded p-1.5 text-[#b5bac1] hover:bg-[#3f4147] lg:hidden"
              aria-label="Open channel menu"
            >
              <Menu size={20} />
            </button>
            <Hash size={20} className="shrink-0 text-[#949ba4]" />
            <h1 className="truncate text-sm font-black text-[#f2f3f5] sm:text-base">{channelMeta[activeChannel].label}</h1>
            <span className="hidden h-5 w-px bg-[#4e5058] sm:inline-block" />
            <p className="hidden truncate text-xs text-[#949ba4] sm:block">{channelMeta[activeChannel].topic}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#2b2d31] px-2.5 py-1 text-xs font-bold text-[#dbdee1]">
              <ClipboardList size={13} className="text-[#23a55a]" /> {openCount} open
            </span>
            <Link
              href={config.roomLink}
              className="hidden items-center gap-1.5 rounded-md bg-[#1e5b49] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#174a3b] sm:inline-flex"
            >
              <MessageCircle size={13} /> Room
            </Link>
          </div>
        </header>

        {/* Channel Body */}
        <div className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-6 sm:px-6">
          {/* Welcome Banner */}
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#3f4147] bg-[#2b2d31] p-5 sm:flex-row sm:items-center">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#e1ad45]">HMSI portal · {config.eyebrow}</p>
              <h2 className="mt-1 text-xl font-black tracking-tight text-[#f2f3f5] sm:text-2xl">
                Welcome, {payload?.identity.name}
              </h2>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href={config.roomLink}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#1e5b49] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#174a3b]"
              >
                <MessageCircle size={14} /> Open {role} room
              </Link>
              <Link
                href="/portal/submissions"
                className="inline-flex items-center gap-1.5 rounded-md border border-[#4e5058] bg-[#313338] px-3.5 py-2 text-xs font-bold text-[#dbdee1] hover:bg-[#3f4147]"
              >
                <FileUp size={14} /> Submit proof
              </Link>
            </div>
          </div>

          {error && (
            <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
              {error}
            </p>
          )}
          {notice && (
            <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-300">
              {notice}
            </p>
          )}

          {/* #my-jobs */}
          {activeChannel === 'my-jobs' && (
            <section id="jobs" className="space-y-4">
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-widest text-[#e1ad45]">{config.accent}</p>
                  <h2 className="mt-1 text-2xl font-black text-[#f2f3f5]">{config.taskLabel}</h2>
                  <p className="mt-1 text-sm text-[#949ba4]">Only work assigned to your approved role is shown here.</p>
                </div>
              </div>

              {payload?.message && (
                <div className="rounded-lg border border-[#e1ad45]/30 bg-[#e1ad45]/10 p-4 text-sm leading-6 text-[#f6d992]">
                  <ShieldCheck className="mr-2 inline" size={16} />
                  {payload.message}
                </div>
              )}

              {assignments.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#4e5058] bg-[#2b2d31] p-10 text-center">
                  <ClipboardCheck className="mx-auto text-[#23a55a]" size={30} />
                  <h3 className="mt-4 text-lg font-black text-[#f2f3f5]">No assigned jobs yet</h3>
                  <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[#949ba4]">
                    Use the #opportunities channel and your role room while HMSI administration reviews or assigns work.
                  </p>
                  <button
                    type="button"
                    onClick={() => selectChannel('opportunities')}
                    className="mt-5 inline-flex items-center gap-2 rounded-md bg-[#1e5b49] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#174a3b]"
                  >
                    View opportunities <ArrowRight size={14} />
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {assignments.map((assignment) => (
                    <TaskCard
                      key={assignment.id}
                      assignment={assignment}
                      role={role}
                      expanded={expandedId === assignment.id}
                      updating={updatingId === assignment.id}
                      note={notes[assignment.id] || ''}
                      proofUrl={proofUrls[assignment.id] || ''}
                      onToggle={() => setExpandedId(expandedId === assignment.id ? null : assignment.id)}
                      onNote={(value) => setNotes((current) => ({ ...current, [assignment.id]: value }))}
                      onProof={(value) => setProofUrls((current) => ({ ...current, [assignment.id]: value }))}
                      onStart={() => void updateTask(assignment.id, 'in_progress')}
                      onSubmit={() => void updateTask(assignment.id, 'submitted')}
                      onSubmitProof={() => void submitVolunteerProof(assignment)}
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* #how-it-works */}
          {activeChannel === 'how-it-works' && (
            <section id="how-it-works" className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
              <div className="rounded-xl border border-[#3f4147] bg-[#1e1f22] p-6 text-white">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#e1ad45]">Your next steps</p>
                <h2 className="mt-2 max-w-2xl text-2xl font-black tracking-tight">
                  A simpler way to accept, do, submit, and approve work.
                </h2>
                <div className="mt-6 grid gap-4 sm:grid-cols-2">
                  {[
                    ['01', 'Open the job', 'Read the full brief, outcome, priority, and due date before you begin.'],
                    ['02', 'Accept and act', 'Use the action button to mark your job in progress and follow the instructions.'],
                    ['03', 'Submit proof', 'Share a private Drive link only when the job requires evidence.'],
                    ['04', 'Administrator review', 'Submit a clear completion note. Only HMSI administration can approve work as complete.'],
                  ].map(([number, title, copy]) => (
                    <div key={number} className="border-t border-white/15 pt-3">
                      <span className="text-xs font-black text-[#e1ad45]">{number}</span>
                      <p className="mt-1 font-bold text-[#f2f3f5]">{title}</p>
                      <p className="mt-1 text-xs leading-5 text-[#949ba4]">{copy}</p>
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-xl border border-[#3f4147] bg-[#2b2d31] p-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-widest text-[#e1ad45]">Workspace summary</p>
                    <h2 className="mt-1.5 text-xl font-black text-[#f2f3f5]">Ready when you are</h2>
                  </div>
                  <Sparkles className="text-[#e1ad45]" />
                </div>
                <div className="mt-6 grid grid-cols-2 gap-3">
                  <div className="rounded-lg bg-[#313338] p-4">
                    <p className="text-2xl font-black text-[#23a55a]">{openCount}</p>
                    <p className="mt-1 text-xs font-medium text-[#949ba4]">Open jobs</p>
                  </div>
                  <div className="rounded-lg bg-[#313338] p-4">
                    <p className="text-2xl font-black text-[#f2f3f5]">{assignments.length}</p>
                    <p className="mt-1 text-xs font-medium text-[#949ba4]">Total jobs</p>
                  </div>
                </div>
                <Link
                  href={config.roomLink}
                  className="mt-5 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#23a55a] hover:underline"
                >
                  Open {config.roomLabel} <ArrowRight size={14} />
                </Link>
              </div>
            </section>
          )}

          {/* #opportunities */}
          {activeChannel === 'opportunities' && (
            <section id="opportunities" className="rounded-xl bg-[#f6f4ef] p-4 text-[#17221e] sm:p-6">
              {role === 'worker' || role === 'volunteer' ? (
                <WorkspaceOpportunities viewerRole={role} />
              ) : (
                <div>
                  <p className="text-xs font-black uppercase tracking-widest text-[#b56b3b]">{config.opportunityLabel}</p>
                  <h2 className="mt-2 text-2xl font-black">Explore approved HMSI pathways</h2>
                  <p className="mt-2 max-w-2xl text-sm leading-6 text-[#66716a]">
                    Browse current opportunities and review eligibility. Administrator review remains required.
                  </p>
                  <Link
                    href="/opportunities"
                    className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#1e5b49] px-5 py-3 text-xs font-black uppercase tracking-widest text-white"
                  >
                    Browse opportunities <ArrowRight size={14} />
                  </Link>
                </div>
              )}
            </section>
          )}
        </div>
      </main>
    </div>
  );
}

function TaskCard({
  assignment,
  role,
  expanded,
  updating,
  note,
  proofUrl,
  onToggle,
  onNote,
  onProof,
  onStart,
  onSubmit,
  onSubmitProof,
}: {
  assignment: Assignment;
  role: Role;
  expanded: boolean;
  updating: boolean;
  note: string;
  proofUrl: string;
  onToggle: () => void;
  onNote: (value: string) => void;
  onProof: (value: string) => void;
  onStart: () => void;
  onSubmit: () => void;
  onSubmitProof: () => void;
}) {
  const terminal = ['completed', 'cancelled', 'rejected'].includes(assignment.status);
  const awaitingReview = assignment.status === 'submitted';
  const canResume = assignment.status === 'assigned' || (role === 'volunteer' && assignment.status === 'revisions_requested');
  const requiresProof = role === 'volunteer' && Boolean(assignment.proof_required);

  return (
    <article className="rounded-xl border border-[#3f4147] bg-[#2b2d31] p-5 transition hover:border-[#4e5058]">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap gap-2 text-[10px] font-bold uppercase tracking-widest">
            <span className="rounded bg-[#1e5b49]/30 px-2.5 py-1 text-[#6ee7b7]">{assignment.kind}</span>
            {assignment.priority && <span className="rounded bg-[#e1ad45]/20 px-2.5 py-1 text-[#f6d992]">{assignment.priority}</span>}
            <span
              className={`rounded px-2.5 py-1 ${
                terminal
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : awaitingReview
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'bg-[#3f4147] text-[#dbdee1]'
              }`}
            >
              {statusLabel(assignment.status)}
            </span>
          </div>
          <h3 className="mt-3 text-lg font-black text-[#f2f3f5] sm:text-xl">{assignment.title}</h3>
          <p className={`mt-1.5 max-w-3xl text-sm leading-6 text-[#b5bac1] ${expanded ? '' : 'line-clamp-3'}`}>
            {assignment.description}
          </p>
          {assignment.due_at && (
            <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#949ba4]">
              <Clock3 size={13} /> {formatDue(assignment.due_at)}
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-bold ${
              terminal ? 'text-[#23a55a]' : awaitingReview ? 'text-[#f0b232]' : 'text-[#e1ad45]'
            }`}
          >
            {terminal ? <CheckCircle2 size={18} /> : awaitingReview ? <ShieldCheck size={18} /> : <Clock3 size={18} />}
            {terminal ? 'Closed' : awaitingReview ? 'Awaiting approval' : 'Action needed'}
          </span>
          <button
            type="button"
            aria-expanded={expanded}
            onClick={onToggle}
            className="rounded-md border border-[#4e5058] bg-[#313338] px-3 py-1.5 text-xs font-bold text-[#dbdee1] hover:bg-[#3f4147]"
          >
            {expanded ? 'Hide details' : 'View full job'}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="mt-5 grid gap-3 border-t border-[#3f4147] pt-4 md:grid-cols-2">
          <div className="rounded-lg bg-[#313338] p-4">
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#e1ad45]">Required outcome</p>
            <p className="mt-1.5 text-sm leading-6 text-[#dbdee1]">
              Complete the actions in the job brief and report a clear result through the approved HMSI route.
            </p>
          </div>
          <div className="rounded-lg bg-[#313338] p-4">
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#e1ad45]">Evidence and review</p>
            <p className="mt-1.5 text-sm leading-6 text-[#dbdee1]">
              {requiresProof
                ? 'A private Google Drive or Docs link is required before you send this task for review.'
                : 'A clear completion note is required before you send this task for review.'}
            </p>
            {assignment.proof_count ? (
              <p className="mt-2.5 text-xs font-bold text-[#23a55a]">
                {assignment.proof_count} private proof link{assignment.proof_count === 1 ? '' : 's'} submitted
              </p>
            ) : null}
            {assignment.review_note ? (
              <p className="mt-2.5 rounded bg-[#2b2d31] p-2.5 text-xs leading-5 text-[#f6d992]">
                <strong>HMSI review:</strong> {assignment.review_note}
              </p>
            ) : null}
          </div>
        </div>
      )}

      {!terminal && !awaitingReview && (
        <div className="mt-4 flex flex-col gap-3 border-t border-[#3f4147] pt-4 sm:flex-row sm:flex-wrap sm:items-start">
          {canResume && (
            <button
              disabled={updating}
              onClick={onStart}
              className="inline-flex items-center justify-center gap-2 rounded-md bg-[#1e5b49] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#174a3b] disabled:opacity-50"
            >
              <PlayCircle size={15} /> {assignment.status === 'revisions_requested' ? 'Revise and resume job' : 'Accept and start job'}
            </button>
          )}
          {assignment.status === 'in_progress' && (
            <div className="min-w-0 flex-1">
              <label className="block text-[11px] font-bold uppercase tracking-widest text-[#949ba4]" htmlFor={`completion-${assignment.id}`}>
                {requiresProof ? 'Private Google Drive or Docs link' : 'Completion note'}
              </label>
              {requiresProof && (
                <input
                  id={`proof-${assignment.id}`}
                  type="url"
                  value={proofUrl}
                  onChange={(event) => onProof(event.target.value)}
                  placeholder="https://drive.google.com/..."
                  className="mt-2 w-full rounded-lg border border-[#4e5058] bg-[#1e1f22] p-3 text-sm text-[#f2f3f5] placeholder-[#6d6f78] outline-none focus:ring-2 focus:ring-[#23a55a]"
                />
              )}
              <textarea
                id={`completion-${assignment.id}`}
                value={note}
                onChange={(event) => onNote(event.target.value)}
                maxLength={4000}
                rows={3}
                className="mt-2 w-full rounded-lg border border-[#4e5058] bg-[#1e1f22] p-3 text-sm text-[#f2f3f5] placeholder-[#6d6f78] outline-none focus:ring-2 focus:ring-[#23a55a]"
                placeholder={requiresProof ? 'Optional note for the administrator' : 'Describe what you completed for administrator review.'}
              />
              <button
                disabled={updating || (requiresProof ? !proofUrl.trim() : !note.trim())}
                onClick={requiresProof ? onSubmitProof : onSubmit}
                className="mt-3 inline-flex items-center gap-2 rounded-md bg-[#23a55a] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#1d8e4b] disabled:opacity-50"
              >
                {requiresProof ? <FileUp size={15} /> : <Send size={15} />}
                {requiresProof ? 'Submit proof for review' : 'Submit for approval'}
              </button>
            </div>
          )}
        </div>
      )}

      {(terminal || awaitingReview) && (
        <p className="mt-4 border-t border-[#3f4147] pt-3.5 text-sm font-bold text-[#23a55a]">
          <CheckCircle2 className="mr-2 inline" size={16} />
          {assignment.status === 'completed'
            ? 'HMSI has approved this completed work.'
            : assignment.status === 'submitted'
              ? 'This job has been submitted and is awaiting HMSI review.'
              : 'This job is closed. Review the HMSI note for any next step.'}
        </p>
      )}
    </article>
  );
}
