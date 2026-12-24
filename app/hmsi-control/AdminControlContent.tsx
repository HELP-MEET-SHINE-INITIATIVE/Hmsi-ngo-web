'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import {
  AlertCircle,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Bot,
  Briefcase,
  Calendar,
  Check,
  ChevronRight,
  ClipboardList,
  ClipboardPlus,
  Copy,
  Crown,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  GraduationCap,
  HeartHandshake,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  MessageSquareWarning,
  Newspaper,
  RefreshCw,
  Rss,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import MessageInbox from '../../components/MessageInbox';
import NewsletterStudio from '../../components/NewsletterStudio';
import FeaturedStoryStudio from '../../components/FeaturedStoryStudio';
import NewsroomStudio from '../../components/NewsroomStudio';
import FundraiserAdminManager from '../../components/FundraiserAdminManager';
import OptionalImageUpload from '../../components/OptionalImageUpload';
import ModerationPanel from '../../components/ModerationPanel';
import AdminPromotionLinks from '../../components/AdminPromotionLinks';
import AdminCampaignLinks from '../../components/AdminCampaignLinks';
import TrafficAnalyticsPanel from '../../components/TrafficAnalyticsPanel';
import TrainingAnalyticsPanel from '../../components/TrainingAnalyticsPanel';
import SponsorshipRequestsPanel from '../../components/SponsorshipRequestsPanel';
import HmsiAssistantPanel from '../../components/HmsiAssistantPanel';
import SchoolAdminPanel from '../../components/SchoolAdminPanel';
import MemberAdminPanel from '../../components/MemberAdminPanel';
import DonationsLedger from '../../components/DonationsLedger';
import { formatNigeriaDateTime, localInputToIso } from '../../lib/volunteerAssignments';

type AdminData = {
  fundraisers: Array<any>;
  volunteers: Array<any>;
  workers: Array<{ id: string; name: string; email: string; phone: string; role?: string; status: string; onboarding_status?: 'not_started' | 'invited' | 'in_progress' | 'completed'; created_at: string }>;
  assignments: Array<any>;
  opportunities: Array<any>;
  opportunityApplications: Array<any>;
};

type AdminView =
  | 'overview'
  | 'analytics'
  | 'training'
  | 'fundraisers'
  | 'volunteers'
  | 'opportunities'
  | 'donations'
  | 'messages'
  | 'newsletter'
  | 'stories'
  | 'news'
  | 'moderation'
  | 'assignments'
  | 'sponsorships'
  | 'assistant'
  | 'school'
  | 'members';

type NavItem = { id: AdminView; label: string; subtitle: string; icon: LucideIcon; group: 'command' | 'operations' | 'comms'; badge?: number };
type WorkspaceLink = { href: string; label: string; group: string };
type ApplicationFilter = 'all' | 'pending' | 'volunteer' | 'worker' | 'approved' | 'rejected';

const ADMIN_VIEWS = new Set<AdminView>([
  'overview',
  'analytics',
  'training',
  'fundraisers',
  'volunteers',
  'opportunities',
  'donations',
  'messages',
  'newsletter',
  'stories',
  'news',
  'moderation',
  'assignments',
  'sponsorships',
  'assistant',
  'school',
  'members',
]);

const emptyData: AdminData = { fundraisers: [], volunteers: [], workers: [], assignments: [], opportunities: [], opportunityApplications: [] };

const WORKSPACE_LINK_GROUPS: Array<{ title: string; links: WorkspaceLink[] }> = [
  {
    title: 'Executive',
    links: [
      { href: '/admin/presidents-office', label: "President’s Office", group: 'Executive' },
      { href: '/admin/governance', label: 'Governance', group: 'Executive' },
    ],
  },
  {
    title: 'People & operations',
    links: [
      { href: '/admin/applications', label: 'Application Inbox', group: 'People & operations' },
      { href: '/admin/assignments', label: 'Job Assignments', group: 'People & operations' },
      { href: '/admin/volunteer-assignments', label: 'Volunteer Assignments', group: 'People & operations' },
      { href: '/admin/directory', label: 'Worker Directory', group: 'People & operations' },
      { href: '/admin/volunteer-directory', label: 'Volunteer Directory', group: 'People & operations' },
      { href: '/admin/member-directory', label: 'Member Directory', group: 'People & operations' },
    ],
  },
  {
    title: 'Role rooms · admin access',
    links: [
      { href: '/volunteer-room', label: 'Volunteer Room', group: 'Role rooms · admin access' },
      { href: '/worker-room', label: 'Worker Room', group: 'Role rooms · admin access' },
      { href: '/member-room', label: 'Member Room', group: 'Role rooms · admin access' },
    ],
  },
  {
    title: 'Editorial & finance',
    links: [
      { href: '/admin/donations', label: 'Donations Ledger', group: 'Editorial & finance' },
      { href: '/admin/editorial', label: 'Editorial Queue', group: 'Editorial & finance' },
      { href: '/admin/articles', label: 'Content Management', group: 'Editorial & finance' },
      { href: '/admin/publishers', label: 'Publisher Pathways', group: 'Editorial & finance' },
    ],
  },
  {
    title: 'Tools & intake',
    links: [
      { href: '/admin/templates', label: 'Outreach Templates', group: 'Tools & intake' },
      { href: '/admin/gallery', label: 'Outreach Gallery', group: 'Tools & intake' },
      { href: '/admin/intake-routing', label: 'Drive Intake Routing', group: 'Tools & intake' },
      { href: '/admin/system-check', label: 'System Check', group: 'Tools & intake' },
    ],
  },
];

const VIEW_TITLES: Record<AdminView, { label: string; subtitle: string }> = {
  overview: { label: 'Overview', subtitle: 'Live review queues, key metrics, and operational shortcuts' },
  analytics: { label: 'Traffic analytics', subtitle: 'Pageviews, referrers, and campaign performance' },
  training: { label: 'Training & safety', subtitle: 'Safeguarding surveys and training telemetry' },
  fundraisers: { label: 'Fundraisers & campaigns', subtitle: 'Approve, edit, archive, and manage fundraising appeals' },
  volunteers: { label: 'Applications', subtitle: 'Review volunteer and worker applications and onboarding access' },
  opportunities: { label: 'Opportunities', subtitle: 'Publish openings and review incoming applicants' },
  donations: { label: 'Donations', subtitle: 'Protected ledger, receipts, and acknowledgement status' },
  messages: { label: 'Messages', subtitle: 'Contact inbox and official admin replies' },
  newsletter: { label: 'Newsletter', subtitle: 'Subscribers, drafts, and dispatch approvals' },
  stories: { label: 'Featured stories', subtitle: 'Homepage story submissions and publication approvals' },
  news: { label: 'Newsroom', subtitle: 'Editorial drafts, research, and published dispatches' },
  moderation: { label: 'Moderation', subtitle: 'Reported room messages and role access controls' },
  sponsorships: { label: 'Sponsored placements', subtitle: 'Partner placement requests and verification' },
  assistant: { label: 'HMSI Assistant', subtitle: 'Knowledge documents, operator tasks, and audit trail' },
  school: { label: 'Human Rights School', subtitle: 'Enrollments, assessments, ID cards, and certificates' },
  members: { label: 'Members & tasks', subtitle: 'Member onboarding, ID cards, task allocation, and reviews' },
  assignments: { label: 'Create assignment', subtitle: 'Add workers and issue jobs with automatic notice handling' },
};

const GROUP_LABELS: Record<NavItem['group'], string> = {
  command: 'Command',
  operations: 'Operations & queue',
  comms: 'Editorial & safety',
};

const STATUS_BADGE: Record<string, string> = {
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  approved: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  active: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  completed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  submitted: 'bg-amber-50 text-amber-800 border-amber-200',
  in_progress: 'bg-sky-50 text-sky-800 border-sky-200',
  assigned: 'bg-[#f6f4ef] text-[#17221e] border-[#d9d6ce]',
  rejected: 'bg-red-50 text-red-700 border-red-200',
  cancelled: 'bg-red-50 text-red-700 border-red-200',
};

function badgeClass(status: string) {
  return STATUS_BADGE[status] || 'bg-[#f6f4ef] text-[#66716a] border-[#d9d6ce]';
}

export default function AdminControlContent() {
  const [sessionChecked, setSessionChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [data, setData] = useState<AdminData>(emptyData);
  const [activeView, setActiveView] = useState<AdminView>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [navSearch, setNavSearch] = useState('');
  const [applicationFilter, setApplicationFilter] = useState<ApplicationFilter>('all');
  const [applicationQuery, setApplicationQuery] = useState('');
  const [opportunityAppFilter, setOpportunityAppFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [opportunityAppQuery, setOpportunityAppQuery] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [workerForm, setWorkerForm] = useState({ name: '', email: '', phone: '' });
  const [assignmentForm, setAssignmentForm] = useState({ title: '', description: '', kind: 'assistance', workerId: '', fundraiserId: '', dueAt: '' });
  const [opportunityForm, setOpportunityForm] = useState({ title: '', description: '', audience: 'volunteer', location: 'Nigeria and Africa', image_url: '', image_path: '', startsAt: '', endsAt: '', category: 'general', eligibility_note: '', requires_hmsi_certificate: false, member_visible: false, work_mode: 'on_site' });
  const [isBusy, setIsBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [migrationWarnings, setMigrationWarnings] = useState<string[]>([]);
  const [configurationRequired, setConfigurationRequired] = useState(false);
  const [messageUnreadCount, setMessageUnreadCount] = useState(0);

  const pendingFundraisers = useMemo(() => data.fundraisers.filter((item) => item.status === 'pending'), [data.fundraisers]);
  const pendingVolunteers = useMemo(() => data.volunteers.filter((item) => item.status === 'pending'), [data.volunteers]);
  const pendingWorkerApplications = useMemo(() => pendingVolunteers.filter((item) => item.applicant_role === 'worker'), [pendingVolunteers]);
  const pendingVolunteerApplications = useMemo(() => pendingVolunteers.filter((item) => item.applicant_role !== 'worker'), [pendingVolunteers]);
  const pendingOpportunityApplications = useMemo(() => data.opportunityApplications.filter((item) => item.status === 'pending'), [data.opportunityApplications]);
  const activeWorkersCount = useMemo(() => data.workers.filter((worker) => worker.status === 'active').length, [data.workers]);
  const openAssignmentsCount = useMemo(() => data.assignments.filter((assignment) => !['completed', 'cancelled'].includes(assignment.status)).length, [data.assignments]);
  const totalPendingDecisions = pendingFundraisers.length + pendingVolunteers.length + pendingOpportunityApplications.length + messageUnreadCount;
  const workerById = useMemo(() => new Map(data.workers.map((worker) => [worker.id, worker])), [data.workers]);

  const filteredVolunteers = useMemo(() => {
    const q = applicationQuery.trim().toLowerCase();
    return data.volunteers.filter((volunteer) => {
      const role = volunteer.applicant_role || 'volunteer';
      const matchesTab =
        applicationFilter === 'all' ||
        (applicationFilter === 'pending' && volunteer.status === 'pending') ||
        (applicationFilter === 'approved' && volunteer.status === 'approved') ||
        (applicationFilter === 'rejected' && volunteer.status === 'rejected') ||
        (applicationFilter === 'worker' && role === 'worker') ||
        (applicationFilter === 'volunteer' && role !== 'worker');
      const matchesQuery = !q || `${volunteer.name || ''} ${volunteer.email || ''} ${volunteer.interest || ''} ${volunteer.message || ''}`.toLowerCase().includes(q);
      return matchesTab && matchesQuery;
    });
  }, [applicationFilter, applicationQuery, data.volunteers]);

  const filteredOpportunityApplications = useMemo(() => {
    const q = opportunityAppQuery.trim().toLowerCase();
    return data.opportunityApplications.filter((application) => {
      const title = data.opportunities.find((opportunity) => opportunity.id === application.opportunity_id)?.title || '';
      const matchesTab = opportunityAppFilter === 'all' || application.status === opportunityAppFilter;
      const matchesQuery = !q || `${application.applicant_name || ''} ${application.applicant_email || ''} ${application.applicant_role || ''} ${title}`.toLowerCase().includes(q);
      return matchesTab && matchesQuery;
    });
  }, [data.opportunities, data.opportunityApplications, opportunityAppFilter, opportunityAppQuery]);

  const loadOverview = useCallback(async () => {
    const response = await fetch('/api/admin/overview', { cache: 'no-store' });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401) {
        setAuthenticated(false);
        setData(emptyData);
        throw new Error(result.error || 'Your admin session expired. Please sign in again.');
      }
      const message = result.error || 'Admin data is temporarily unavailable.';
      if (response.status === 503 && message.toLowerCase().includes('supabase')) setConfigurationRequired(true);
      throw new Error(message);
    }
    setConfigurationRequired(false);
    setData(result);
    fetch('/api/messages', { cache: 'no-store' })
      .then((messageResponse) => messageResponse.ok ? messageResponse.json().catch(() => null) : null)
      .then((messageResult) => { if (messageResult) setMessageUnreadCount(Number(messageResult.unreadCount || 0)); })
      .catch(() => undefined);
    setMigrationWarnings(Array.isArray(result.migrationWarnings) ? result.migrationWarnings : []);
  }, []);

  const navigateView = useCallback((view: AdminView, opts?: { applicationFilter?: ApplicationFilter }) => {
    setActiveView(view);
    if (opts?.applicationFilter) setApplicationFilter(opts.applicationFilter);
    setSidebarOpen(false);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (view === 'overview') url.searchParams.delete('view');
      else url.searchParams.set('view', view);
      if (view !== 'assignments') url.searchParams.delete('assign_worker');
      window.history.replaceState({}, '', `${url.pathname}${url.search}`);
    }
  }, []);

  useEffect(() => {
    fetch('/api/admin/session', { cache: 'no-store' })
      .then((response) => response.json().catch(() => ({})))
      .then(async (result) => {
        if (result.authenticated) {
          setAuthenticated(true);
          await loadOverview();
        }
      })
      .catch((sessionError) => {
        const message = sessionError instanceof Error ? sessionError.message : 'Unable to load the admin workspace.';
        setError(message);
        if (message.toLowerCase().includes('supabase')) setConfigurationRequired(true);
      })
      .finally(() => setSessionChecked(true));
  }, [loadOverview]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedView = params.get('view') as AdminView | null;
    const selectedWorkerId = params.get('assign_worker');
    if (selectedWorkerId) {
      setAssignmentForm((current) => current.workerId === selectedWorkerId ? current : { ...current, workerId: selectedWorkerId });
      setActiveView('assignments');
      return;
    }
    if (requestedView && ADMIN_VIEWS.has(requestedView)) {
      setActiveView(requestedView);
    }
  }, []);

  useEffect(() => {
    if (!sidebarOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSidebarOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sidebarOpen]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setError('');
    try {
      await loadOverview();
      setNotice('Dashboard refreshed.');
    } catch (refreshError) {
      setError(refreshError instanceof Error ? refreshError.message : 'Unable to refresh dashboard data.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setIsBusy(true);
    try {
      const response = await fetch('/api/admin/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Invalid admin credentials.');
      setAuthenticated(true);
      setPassword('');
      await loadOverview();
    } catch (loginError) {
      const message = loginError instanceof Error ? loginError.message : 'Unable to sign in.';
      setError(message);
      if (message.toLowerCase().includes('supabase')) setConfigurationRequired(true);
    } finally {
      setIsBusy(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/admin/session', { method: 'DELETE' }).catch(() => undefined);
    setAuthenticated(false);
    setData(emptyData);
    setNotice('');
    setError('');
    setSidebarOpen(false);
  };

  const updateRecord = async (url: string, body: Record<string, string>, successMessage = 'Update saved.') => {
    setError('');
    setNotice('');
    setIsBusy(true);
    try {
      const response = await fetch(url, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Unable to update this record.');
      await loadOverview();
      if (url.includes('/volunteers/') && body.status === 'approved' && result.onboarding) {
        setNotice(
          result.onboarding.emailSent
            ? `${successMessage} Onboarding invitation email sent.`
            : `${successMessage} Note: onboarding email was not sent (${result.onboarding.error || 'delivery unavailable'}).`
        );
      } else {
        setNotice(successMessage);
      }
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Unable to update this record.');
    } finally {
      setIsBusy(false);
    }
  };

  const addWorker = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    setIsBusy(true);
    try {
      const response = await fetch('/api/admin/workers', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(workerForm) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Unable to add worker.');
      setWorkerForm({ name: '', email: '', phone: '' });
      await loadOverview();
      setNotice('Worker added to the directory.');
    } catch (workerError) {
      setError(workerError instanceof Error ? workerError.message : 'Unable to add worker.');
    } finally {
      setIsBusy(false);
    }
  };

  const createOpportunity = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    setIsBusy(true);
    try {
      const payload = {
        ...opportunityForm,
        startsAt: localInputToIso(opportunityForm.startsAt) || '',
        endsAt: opportunityForm.endsAt ? localInputToIso(opportunityForm.endsAt) || '' : '',
      };
      const response = await fetch('/api/admin/opportunities', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Unable to create opportunity.');
      setOpportunityForm({ title: '', description: '', audience: 'volunteer', location: 'Nigeria and Africa', image_url: '', image_path: '', startsAt: '', endsAt: '', category: 'general', eligibility_note: '', requires_hmsi_certificate: false, member_visible: false, work_mode: 'on_site' });
      await loadOverview();
      setNotice('Opportunity published for applications.');
    } catch (opportunityError) {
      setError(opportunityError instanceof Error ? opportunityError.message : 'Unable to create opportunity.');
    } finally {
      setIsBusy(false);
    }
  };

  const reviewOpportunityApplication = async (id: string, status: 'approved' | 'rejected', applicantName?: string) => {
    let reason = '';
    if (status === 'rejected') {
      const promptResult = window.prompt(
        `Reject ${applicantName ? `${applicantName}’s` : 'this'} opportunity application? Add an optional reviewer note to include in their email (leave blank for none):`,
        '',
      );
      if (promptResult === null) return;
      reason = promptResult.trim().slice(0, 500);
    }
    setError('');
    setNotice('');
    setIsBusy(true);
    try {
      const response = await fetch(`/api/admin/opportunity-applications/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reason ? { status, reason } : { status }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Unable to review this application.');
      await loadOverview();
      const emailNote = result.notification?.sent
        ? ' Applicant email sent.'
        : result.notification?.reason === 'email_not_configured'
          ? ' Email notifications are not configured.'
          : result.notification?.error
            ? ` Applicant email was not sent (${result.notification.error}).`
            : '';
      setNotice(`Opportunity application ${status}.${emailNote}`);
    } catch (applicationError) {
      setError(applicationError instanceof Error ? applicationError.message : 'Unable to review this application.');
    } finally {
      setIsBusy(false);
    }
  };

  const deleteOpportunityApplication = async (id: string, applicantName: string) => {
    if (!window.confirm(`Remove ${applicantName}’s opportunity application from the active list? Rejected records are snapshotted into the 30-day archive first. Approved applications cannot be deleted here.`)) return;
    setError('');
    setNotice('');
    setIsBusy(true);
    try {
      const response = await fetch(`/api/admin/opportunity-applications/${id}`, { method: 'DELETE' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Unable to delete this application.');
      await loadOverview();
      setNotice(result.archived ? 'Opportunity application removed (30-day archive snapshot saved).' : 'Opportunity application deleted.');
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete this application.');
    } finally {
      setIsBusy(false);
    }
  };

  const updateOpportunityStatus = async (id: string, status: 'open' | 'closed' | 'draft') => {
    setError('');
    setNotice('');
    setIsBusy(true);
    try {
      const response = await fetch(`/api/admin/opportunities/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Unable to update opportunity status.');
      await loadOverview();
      setNotice(`Opportunity marked ${status}.`);
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Unable to update opportunity status.');
    } finally {
      setIsBusy(false);
    }
  };

  const deleteOpportunity = async (id: string, title: string, applicationCount: number) => {
    if (applicationCount > 0) {
      const typed = window.prompt(
        `This opportunity has ${applicationCount} linked application${applicationCount === 1 ? '' : 's'} that will be permanently cascade-deleted.\n\nConsider clicking “Close” instead to keep history.\n\nType the exact title to confirm deletion:\n${title}`,
        '',
      );
      if (typed !== title) {
        if (typed !== null) setError('Title did not match. Opportunity was not deleted.');
        return;
      }
    } else if (!window.confirm(`Delete “${title}” permanently? Consider closing it instead to preserve history.`)) {
      return;
    }
    setError('');
    setNotice('');
    setIsBusy(true);
    try {
      const response = await fetch(`/api/admin/opportunities/${id}`, { method: 'DELETE' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Unable to delete opportunity.');
      await loadOverview();
      setNotice('Opportunity deleted.');
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete opportunity.');
    } finally {
      setIsBusy(false);
    }
  };

  const deleteVolunteerApplication = async (id: string, name: string) => {
    if (!window.confirm(`Remove ${name}’s application from the active list? Rejected records are snapshotted into the 30-day archive first. Approved accounts must be removed via the 30-day recovery tool.`)) return;
    setError('');
    setNotice('');
    setIsBusy(true);
    try {
      const response = await fetch(`/api/admin/volunteers/${id}`, { method: 'DELETE' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Unable to delete application.');
      await loadOverview();
      setNotice('Application deleted.');
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete application.');
    } finally {
      setIsBusy(false);
    }
  };

  const createAssignment = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    setIsBusy(true);
    try {
      const response = await fetch('/api/admin/assignments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...assignmentForm, dueAt: localInputToIso(assignmentForm.dueAt) }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Unable to create assignment.');
      setAssignmentForm({ title: '', description: '', kind: 'assistance', workerId: '', fundraiserId: '', dueAt: '' });
      await loadOverview();
      const emailOutcome: Record<string, string> = {
        sent: 'The worker was emailed.',
        activation_required: 'The email is held and will be sent when the worker finishes onboarding.',
        failed: 'The email failed; it will be retried, or use Resend notice on the job assignments page.',
        not_configured: 'No email was sent because email is not configured.',
      };
      setNotice(`Assignment created and added to the worker queue. ${emailOutcome[result.notification?.status] || ''}`.trim());
    } catch (assignmentError) {
      setError(assignmentError instanceof Error ? assignmentError.message : 'Unable to create assignment.');
    } finally {
      setIsBusy(false);
    }
  };

  const navItems: NavItem[] = useMemo(() => [
    { id: 'overview', label: 'Overview', subtitle: VIEW_TITLES.overview.subtitle, icon: LayoutDashboard, group: 'command' },
    { id: 'analytics', label: 'Traffic analytics', subtitle: VIEW_TITLES.analytics.subtitle, icon: BarChart3, group: 'command' },
    { id: 'training', label: 'Training & safety', subtitle: VIEW_TITLES.training.subtitle, icon: ShieldAlert, group: 'command' },
    { id: 'assistant', label: 'HMSI Assistant', subtitle: VIEW_TITLES.assistant.subtitle, icon: Bot, group: 'command' },
    { id: 'volunteers', label: 'Applications', subtitle: VIEW_TITLES.volunteers.subtitle, icon: Users, group: 'operations', badge: pendingVolunteers.length },
    { id: 'fundraisers', label: 'Fundraisers & campaigns', subtitle: VIEW_TITLES.fundraisers.subtitle, icon: HeartHandshake, group: 'operations', badge: pendingFundraisers.length },
    { id: 'opportunities', label: 'Opportunities', subtitle: VIEW_TITLES.opportunities.subtitle, icon: Briefcase, group: 'operations', badge: pendingOpportunityApplications.length },
    { id: 'assignments', label: 'Create assignment', subtitle: VIEW_TITLES.assignments.subtitle, icon: ClipboardPlus, group: 'operations' },
    { id: 'donations', label: 'Donations', subtitle: VIEW_TITLES.donations.subtitle, icon: Wallet, group: 'operations' },
    { id: 'members', label: 'Members & tasks', subtitle: VIEW_TITLES.members.subtitle, icon: UserPlus, group: 'operations' },
    { id: 'school', label: 'Human Rights School', subtitle: VIEW_TITLES.school.subtitle, icon: GraduationCap, group: 'operations' },
    { id: 'sponsorships', label: 'Sponsored placements', subtitle: VIEW_TITLES.sponsorships.subtitle, icon: Sparkles, group: 'operations' },
    { id: 'messages', label: 'Messages', subtitle: VIEW_TITLES.messages.subtitle, icon: Mail, group: 'comms', badge: messageUnreadCount },
    { id: 'newsletter', label: 'Newsletter', subtitle: VIEW_TITLES.newsletter.subtitle, icon: Newspaper, group: 'comms' },
    { id: 'stories', label: 'Featured stories', subtitle: VIEW_TITLES.stories.subtitle, icon: BookOpen, group: 'comms' },
    { id: 'news', label: 'Newsroom', subtitle: VIEW_TITLES.news.subtitle, icon: Rss, group: 'comms' },
    { id: 'moderation', label: 'Moderation', subtitle: VIEW_TITLES.moderation.subtitle, icon: MessageSquareWarning, group: 'comms' },
  ], [messageUnreadCount, pendingFundraisers.length, pendingOpportunityApplications.length, pendingVolunteers.length]);

  const normalizedSearch = navSearch.trim().toLowerCase();
  const visibleNavItems = useMemo(
    () => (normalizedSearch ? navItems.filter((item) => `${item.label} ${item.subtitle}`.toLowerCase().includes(normalizedSearch)) : navItems),
    [navItems, normalizedSearch]
  );
  const visibleLinkGroups = useMemo(
    () =>
      WORKSPACE_LINK_GROUPS.map((group) => ({
        ...group,
        links: normalizedSearch ? group.links.filter((link) => `${link.label} ${group.title}`.toLowerCase().includes(normalizedSearch)) : group.links,
      })).filter((group) => group.links.length > 0),
    [normalizedSearch]
  );

  if (!sessionChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f6f4ef] px-6 text-sm font-medium text-[#66716a]">
        <RefreshCw className="mr-3 animate-spin text-[#1e5b49]" size={18} />
        Checking secure admin session…
      </div>
    );
  }

  if (!authenticated) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#13201b] px-6 py-12">
        <div className="w-full max-w-md rounded-3xl border border-[#243830] bg-white p-8 shadow-2xl md:p-10">
          <div className="mb-8 flex items-center justify-between">
            <Link href="/" className="flex items-center gap-3 text-[#17221e] transition hover:opacity-80">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#e1ad45] text-xl font-black text-[#13201b]">H</span>
              <div>
                <p className="text-sm font-black tracking-tight">Help Meet Shine</p>
                <p className="text-[11px] font-semibold uppercase tracking-widest text-[#b56b3b]">Private Admin</p>
              </div>
            </Link>
            <ShieldCheck className="text-[#1e5b49]" size={26} />
          </div>
          <h1 className="text-2xl font-black tracking-tight text-[#17221e]">Sign in to Control Center</h1>
          <p className="mt-2 text-sm leading-6 text-[#66716a]">Manage applications, campaigns, assignments, donations, and editorial dispatches from one workspace.</p>
          {error && (
            <div className="mt-5 flex gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700" role="alert">
              <AlertCircle size={18} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div>
              <label htmlFor="admin-email" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#17221e]">Admin email</label>
              <input id="admin-email" type="email" required autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="admin@hmsi.org.ng" className="w-full rounded-xl border border-[#d9d6ce] bg-[#f6f4ef] px-4 py-3 text-sm outline-none transition focus:border-[#1e5b49] focus:bg-white focus:ring-2 focus:ring-[#1e5b49]/15" />
            </div>
            <div>
              <label htmlFor="admin-password" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#17221e]">Password</label>
              <div className="relative">
                <input id="admin-password" type={showPassword ? 'text' : 'password'} required autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className="w-full rounded-xl border border-[#d9d6ce] bg-[#f6f4ef] px-4 py-3 pr-11 text-sm outline-none transition focus:border-[#1e5b49] focus:bg-white focus:ring-2 focus:ring-[#1e5b49]/15" />
                <button type="button" onClick={() => setShowPassword((current) => !current)} aria-label={showPassword ? 'Hide password' : 'Show password'} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#66716a] hover:bg-white hover:text-[#17221e]">
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>
            <button type="submit" disabled={isBusy} className="mt-2 w-full rounded-xl bg-[#1e5b49] py-3.5 text-sm font-black uppercase tracking-widest text-white transition hover:bg-[#17221e] disabled:opacity-60">
              {isBusy ? 'Signing in…' : 'Secure sign in'}
            </button>
          </form>
          <div className="mt-6 flex items-center justify-between border-t border-[#ece8df] pt-5 text-xs text-[#66716a]">
            <span>Protected HTTP-only session</span>
            <Link href="/" className="font-bold text-[#1e5b49] hover:underline">Back to website</Link>
          </div>
        </div>
      </main>
    );
  }

  if (configurationRequired) {
    return (
      <ConfigurationRequired
        onRetry={() => {
          setError('');
          loadOverview().catch((retryError) => setError(retryError instanceof Error ? retryError.message : 'Supabase is still unavailable.'));
        }}
        onLogout={handleLogout}
      />
    );
  }

  const currentMeta = VIEW_TITLES[activeView];

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#13201b] text-white">
      <div className="flex items-center justify-between border-b border-[#243830] px-5 py-4">
        <button type="button" onClick={() => navigateView('overview')} className="flex items-center gap-3 text-left">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#e1ad45] text-base font-black text-[#13201b]">H</span>
          <div className="min-w-0">
            <p className="truncate text-sm font-black tracking-tight text-white">HMSI Control</p>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#e1ad45]">Operations Console</p>
          </div>
        </button>
        <button type="button" onClick={() => setSidebarOpen(false)} aria-label="Close navigation menu" className="rounded-lg p-1.5 text-white/70 hover:bg-white/10 hover:text-white lg:hidden">
          <X size={18} />
        </button>
      </div>

      <div className="px-4 py-3">
        <label className="flex items-center gap-2 rounded-xl border border-[#2a4037] bg-[#1a2c25] px-3 py-2 text-xs text-white/80 focus-within:border-[#e1ad45]">
          <Search size={14} className="shrink-0 text-white/45" />
          <span className="sr-only">Filter admin tools and pages</span>
          <input
            value={navSearch}
            onChange={(event) => setNavSearch(event.target.value)}
            placeholder="Search tools & pages…"
            className="min-w-0 flex-1 bg-transparent text-xs text-white placeholder:text-white/40 outline-none"
          />
          {navSearch && (
            <button type="button" onClick={() => setNavSearch('')} aria-label="Clear sidebar search" className="text-white/50 hover:text-white">
              <X size={13} />
            </button>
          )}
        </label>
      </div>

      <nav aria-label="Admin sections" className="flex-1 space-y-5 overflow-y-auto px-3 pb-6">
        {(['command', 'operations', 'comms'] as const).map((group) => {
          const items = visibleNavItems.filter((item) => item.group === group);
          if (!items.length) return null;
          return (
            <div key={group}>
              <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-white/40">{GROUP_LABELS[group]}</p>
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon;
                  const active = activeView === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigateView(item.id)}
                      aria-current={active ? 'page' : undefined}
                      className={`group flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-[13px] font-semibold transition ${
                        active ? 'bg-[#1e5b49] text-white shadow-sm' : 'text-white/75 hover:bg-white/[0.07] hover:text-white'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Icon size={16} className={`shrink-0 ${active ? 'text-[#e1ad45]' : 'text-white/50 group-hover:text-white/80'}`} />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {typeof item.badge === 'number' && item.badge > 0 && (
                        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-black tabular-nums ${active ? 'bg-[#e1ad45] text-[#13201b]' : 'bg-[#e1ad45]/20 text-[#f3ca6d]'}`}>
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}

        {visibleLinkGroups.length > 0 && (
          <div className="space-y-4 border-t border-[#243830] pt-4">
            {visibleLinkGroups.map((group) => (
              <div key={group.title}>
                <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-white/40">{group.title}</p>
                <div className="space-y-0.5">
                  {group.links.map((link) => (
                    <Link
                      key={link.href}
                      href={link.href}
                      onClick={() => setSidebarOpen(false)}
                      className="group flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-[13px] font-medium text-white/70 transition hover:bg-white/[0.07] hover:text-white"
                    >
                      <span className="truncate">{link.label}</span>
                      <ArrowUpRight size={13} className="shrink-0 text-white/30 transition group-hover:text-[#e1ad45]" />
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {visibleNavItems.length === 0 && visibleLinkGroups.length === 0 && (
          <p className="px-3 py-6 text-center text-xs text-white/45">No matching tools or pages.</p>
        )}
      </nav>

      <div className="space-y-2 border-t border-[#243830] p-3">
        <div className="grid grid-cols-2 gap-1.5">
          <Link href="/dashboard" className="rounded-lg bg-white/[0.06] px-2.5 py-2 text-center text-[11px] font-bold text-white/80 transition hover:bg-white/15 hover:text-white">Volunteer view</Link>
          <Link href="/worker-dashboard" className="rounded-lg bg-white/[0.06] px-2.5 py-2 text-center text-[11px] font-bold text-white/80 transition hover:bg-white/15 hover:text-white">Worker view</Link>
        </div>
        <button type="button" onClick={handleLogout} className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 px-3 py-2.5 text-xs font-bold text-white/85 transition hover:border-red-400/50 hover:bg-red-500/15 hover:text-red-200">
          <LogOut size={14} /> Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f6f4ef] text-[#17221e] lg:grid lg:grid-cols-[264px_minmax(0,1fr)]">
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:sticky lg:top-0 lg:block lg:h-screen">{sidebarContent}</aside>

      {/* Mobile slide-over sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Admin navigation menu">
          <button type="button" aria-label="Close navigation backdrop" onClick={() => setSidebarOpen(false)} className="fixed inset-0 bg-[#0d1713]/65 backdrop-blur-[1px]" />
          <div className="relative z-10 h-full w-[280px] max-w-[85vw] shadow-2xl">{sidebarContent}</div>
        </div>
      )}

      <div className="min-w-0">
        {/* Sticky top utility bar */}
        <header className="sticky top-0 z-30 border-b border-[#e2dfd7] bg-white/95 backdrop-blur">
          <div className="flex min-h-16 items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open admin menu"
                className="relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#d9d6ce] bg-[#f6f4ef] text-[#17221e] hover:border-[#1e5b49] lg:hidden"
              >
                <Menu size={18} />
                {totalPendingDecisions > 0 && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#b56b3b]" />}
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="truncate text-lg font-black tracking-tight text-[#17221e] sm:text-xl">{currentMeta.label}</h1>
                  {totalPendingDecisions > 0 && activeView === 'overview' && (
                    <span className="hidden rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-black text-amber-900 tabular-nums sm:inline-flex">
                      {totalPendingDecisions} pending
                    </span>
                  )}
                </div>
                <p className="hidden truncate text-xs text-[#66716a] sm:block">{currentMeta.subtitle}</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => void handleRefresh()}
                disabled={refreshing}
                aria-label="Refresh dashboard"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#d9d6ce] bg-white px-3 text-xs font-bold text-[#17221e] transition hover:border-[#1e5b49] hover:text-[#1e5b49] disabled:opacity-60"
              >
                <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
                <span className="hidden sm:inline">Refresh</span>
              </button>
              <Link
                href="/admin/presidents-office"
                className="hidden h-9 items-center gap-1.5 rounded-xl bg-[#e9f0e9] px-3 text-xs font-bold text-[#1e5b49] transition hover:bg-[#1e5b49] hover:text-white md:inline-flex"
              >
                <Crown size={14} />
                <span>President’s Office</span>
              </Link>
              <Link
                href="/"
                target="_blank"
                rel="noreferrer"
                className="hidden h-9 items-center gap-1.5 rounded-xl border border-[#d9d6ce] px-3 text-xs font-bold text-[#66716a] transition hover:border-[#17221e] hover:text-[#17221e] sm:inline-flex"
              >
                <span>View site</span>
                <ExternalLink size={13} />
              </Link>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1360px] space-y-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {migrationWarnings.length > 0 && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900" role="status">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                <div>
                  <p className="font-black uppercase tracking-wider text-xs">Database setup needed</p>
                  <p className="mt-1.5 leading-6">The admin workspace is working, but some publishing sections are waiting for their Supabase migration. Run the listed SQL file(s) in Supabase SQL Editor, then tap Check setup again.</p>
                  <ul className="mt-3 list-disc space-y-1 pl-5 text-xs font-semibold">
                    {migrationWarnings.map((warning) => <li key={warning}>{warning}</li>)}
                  </ul>
                  <div className="mt-4 flex flex-wrap gap-4 text-xs font-bold">
                    {migrationWarnings.some((warning) => warning.includes('newsroom')) && <a href="https://github.com/HELP-MEET-SHINE-INITIATIVE/Hmsi-ngo-web/blob/main/supabase/newsroom_patch.sql" target="_blank" rel="noreferrer" className="text-[#1e5b49] underline">Open newsroom SQL migration</a>}
                    {migrationWarnings.some((warning) => warning.includes('role_opportunities')) && <a href="https://github.com/HELP-MEET-SHINE-INITIATIVE/Hmsi-ngo-web/blob/main/supabase/role_opportunities_community_patch.sql" target="_blank" rel="noreferrer" className="text-[#1e5b49] underline">Open opportunities SQL migration</a>}
                    {migrationWarnings.some((warning) => warning.includes('fundraiser_campaigns')) && <a href="https://github.com/HELP-MEET-SHINE-INITIATIVE/Hmsi-ngo-web/blob/main/supabase/fundraiser_campaigns_patch.sql" target="_blank" rel="noreferrer" className="text-[#1e5b49] underline">Open campaign SQL migration</a>}
                  </div>
                </div>
                <button type="button" onClick={() => void handleRefresh()} className="shrink-0 rounded-xl bg-[#1e5b49] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#17221e]">
                  Check setup again
                </button>
              </div>
            </div>
          )}

          {(error || notice) && (
            <div role={error ? 'alert' : 'status'} className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3.5 text-sm ${error ? 'border-red-200 bg-red-50 text-red-700' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>
              <span className="font-medium leading-6">{error || notice}</span>
              <button type="button" onClick={() => { setError(''); setNotice(''); }} aria-label="Dismiss notification" className="shrink-0 rounded-lg p-1 opacity-70 hover:bg-black/5 hover:opacity-100">
                <X size={16} />
              </button>
            </div>
          )}

          {activeView === 'overview' && (
            <div className="space-y-6">
              {/* Executive welcome & primary action strip */}
              <section className="flex flex-col justify-between gap-4 rounded-2xl bg-[#13201b] p-6 text-white sm:flex-row sm:items-center">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#e1ad45]">Command overview</p>
                  <h2 className="mt-1.5 text-xl font-black tracking-tight sm:text-2xl">
                    {totalPendingDecisions > 0
                      ? `${totalPendingDecisions} item${totalPendingDecisions === 1 ? '' : 's'} waiting for review`
                      : 'All review queues are up to date'}
                  </h2>
                  <p className="mt-1.5 text-sm text-white/70">
                    {activeWorkersCount} active worker{activeWorkersCount === 1 ? '' : 's'} · {openAssignmentsCount} open job assignment{openAssignmentsCount === 1 ? '' : 's'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => navigateView('volunteers', { applicationFilter: 'pending' })} className="rounded-xl bg-[#e1ad45] px-4 py-2.5 text-xs font-black uppercase tracking-wider text-[#13201b] transition hover:bg-[#efc367]">
                    Review applications
                  </button>
                  <button type="button" onClick={() => navigateView('fundraisers')} className="rounded-xl border border-white/20 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-white/10">
                    Fundraisers
                  </button>
                  <Link href="/admin/assignments" className="rounded-xl border border-white/20 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-white/10">
                    Job assignments
                  </Link>
                </div>
              </section>

              {/* 6-Card KPI Grid */}
              <div className="grid grid-cols-2 gap-3.5 md:grid-cols-3 2xl:grid-cols-6">
                <StatCard label="Pending fundraisers" value={pendingFundraisers.length} icon={HeartHandshake} alert={pendingFundraisers.length > 0} onClick={() => navigateView('fundraisers')} />
                <StatCard label="Pending volunteers" value={pendingVolunteerApplications.length} icon={Users} alert={pendingVolunteerApplications.length > 0} onClick={() => navigateView('volunteers', { applicationFilter: 'volunteer' })} />
                <StatCard label="Pending workers" value={pendingWorkerApplications.length} icon={UserPlus} alert={pendingWorkerApplications.length > 0} onClick={() => navigateView('volunteers', { applicationFilter: 'worker' })} />
                <StatCard label="Opportunity apps" value={pendingOpportunityApplications.length} icon={Briefcase} alert={pendingOpportunityApplications.length > 0} onClick={() => navigateView('opportunities')} />
                <StatCard label="Active workers" value={activeWorkersCount} icon={ShieldCheck} href="/admin/directory" />
                <StatCard label="Open assignments" value={openAssignmentsCount} icon={ClipboardList} href="/admin/assignments" />
              </div>

              {/* Action Queue + Compliance & Shortcuts */}
              <div className="grid gap-6 xl:grid-cols-[1.35fr_1fr]">
                <section className="rounded-2xl border border-[#e2dfd7] bg-white p-6">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-black tracking-tight">Action queue</h2>
                      <p className="mt-0.5 text-xs text-[#66716a]">Open a queue directly to review, approve, or respond.</p>
                    </div>
                    <span className="rounded-full bg-[#f6f4ef] px-3 py-1 text-[11px] font-bold text-[#66716a] tabular-nums">{totalPendingDecisions} total</span>
                  </div>
                  <div className="mt-5 divide-y divide-[#f0ece3]">
                    <QueueRow icon={HeartHandshake} title="Fundraising approvals" description="New help requests & campaign appeals" count={pendingFundraisers.length} onClick={() => navigateView('fundraisers')} />
                    <QueueRow icon={Users} title="Volunteer applications" description="Approve volunteers to begin onboarding" count={pendingVolunteerApplications.length} onClick={() => navigateView('volunteers', { applicationFilter: 'volunteer' })} />
                    <QueueRow icon={UserPlus} title="Worker applications" description="Create active worker directory records" count={pendingWorkerApplications.length} onClick={() => navigateView('volunteers', { applicationFilter: 'worker' })} />
                    <QueueRow icon={Briefcase} title="Opportunity applications" description="Position & role requests awaiting review" count={pendingOpportunityApplications.length} onClick={() => navigateView('opportunities')} />
                    <QueueRow icon={Mail} title="Unread messages" description="Contact submissions needing an admin reply" count={messageUnreadCount} onClick={() => navigateView('messages')} />
                  </div>
                </section>

                <div className="space-y-6">
                  <OrganizationTaxPanel />
                  <section className="rounded-2xl border border-[#e2dfd7] bg-white p-6">
                    <h2 className="text-base font-black tracking-tight">Quick workspaces</h2>
                    <p className="mt-0.5 text-xs text-[#66716a]">Dedicated admin registers and review desks.</p>
                    <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <ShortcutLink href="/admin/presidents-office" label="President’s Office" />
                      <ShortcutLink href="/admin/governance" label="Governance" />
                      <ShortcutLink href="/admin/applications" label="Application Inbox" />
                      <ShortcutLink href="/admin/volunteer-assignments" label="Volunteer Assignments" />
                      <ShortcutLink href="/admin/editorial" label="Editorial Queue" />
                      <ShortcutLink href="/admin/donations" label="Donations Ledger" />
                      <ShortcutLink href="/admin/articles" label="Content Management" />
                      <ShortcutLink href="/admin/system-check" label="System Check" />
                    </div>
                  </section>
                </div>
              </div>

              <AdminCampaignLinks campaigns={data.fundraisers.filter((fundraiser) => fundraiser.status === 'active')} />
              <AdminPromotionLinks />
            </div>
          )}

          {activeView === 'analytics' && <TrafficAnalyticsPanel />}

          {activeView === 'training' && <TrainingAnalyticsPanel />}

          {activeView === 'fundraisers' && <FundraiserAdminManager fundraisers={data.fundraisers} onRefresh={loadOverview} />}

          {activeView === 'volunteers' && (
            <div className="space-y-5">
              <SectionHeading
                title="Volunteer & worker applications"
                subtitle="Approve volunteers or approve worker applications. Approving a worker application creates or updates the active worker directory record."
              />
              <div className="rounded-2xl border border-[#e1ad45]/40 bg-[#fff8e8] p-4 text-sm leading-6 text-[#7a5b16]">
                Worker applications are marked <strong>worker</strong>. Select <strong>Approve worker</strong> to create the worker record used for assignments and worker-room access.
              </div>
              <div className="flex flex-col gap-3 rounded-2xl border border-[#e2dfd7] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap gap-1.5">
                  {([
                    { id: 'all', label: `All (${data.volunteers.length})` },
                    { id: 'pending', label: `Pending (${pendingVolunteers.length})` },
                    { id: 'volunteer', label: 'Volunteers' },
                    { id: 'worker', label: 'Workers' },
                    { id: 'approved', label: 'Approved' },
                    { id: 'rejected', label: 'Rejected' },
                  ] as const).map((pill) => (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setApplicationFilter(pill.id)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                        applicationFilter === pill.id ? 'bg-[#1e5b49] text-white' : 'bg-[#f6f4ef] text-[#66716a] hover:bg-[#e9f0e9] hover:text-[#1e5b49]'
                      }`}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>
                <label className="flex min-w-0 items-center gap-2 rounded-xl border border-[#d9d6ce] bg-[#f6f4ef] px-3 py-2 sm:w-64">
                  <Search size={15} className="shrink-0 text-[#66716a]" />
                  <span className="sr-only">Search applications</span>
                  <input value={applicationQuery} onChange={(event) => setApplicationQuery(event.target.value)} placeholder="Search name, email, skill…" className="min-w-0 flex-1 bg-transparent text-xs outline-none" />
                </label>
              </div>
              {filteredVolunteers.length === 0 ? (
                <Empty text="No applications match this filter." />
              ) : (
                <div className="space-y-3">
                  {filteredVolunteers.map((volunteer) => (
                    <article key={volunteer.id} className="rounded-2xl border border-[#e2dfd7] bg-white p-5 sm:p-6">
                      <div className="flex flex-col justify-between gap-4 md:flex-row">
                        <div className="min-w-0">
                          <div className="mb-2 flex flex-wrap items-center gap-2">
                            <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider ${badgeClass(volunteer.status)}`}>{volunteer.status}</span>
                            <span className="rounded-full bg-[#e9f0e9] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#1e5b49]">{volunteer.applicant_role || 'volunteer'}</span>
                            <span className="text-xs font-bold text-[#b56b3b]">{volunteer.interest}</span>
                          </div>
                          <h3 className="text-lg font-black">{volunteer.name}</h3>
                          <p className="mt-0.5 break-all text-sm text-[#66716a]">{volunteer.email} · {volunteer.phone}</p>
                          <p className="mt-3 max-w-2xl text-sm leading-6 text-[#17221e]">{volunteer.message}</p>
                        </div>
                        <div className="flex shrink-0 flex-wrap items-start gap-2">
                          {volunteer.status === 'pending' ? (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => updateRecord(`/api/admin/volunteers/${volunteer.id}`, { status: 'approved' }, volunteer.applicant_role === 'worker' ? 'Worker application approved. Active worker record is ready.' : 'Volunteer application approved.')}
                                className="rounded-xl bg-[#1e5b49] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#17221e] disabled:opacity-50"
                              >
                                {volunteer.applicant_role === 'worker' ? 'Approve worker' : 'Approve volunteer'}
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  if (!window.confirm(`Reject ${volunteer.name}’s ${volunteer.applicant_role === 'worker' ? 'worker' : 'volunteer'} application?`)) return;
                                  void updateRecord(`/api/admin/volunteers/${volunteer.id}`, { status: 'rejected' }, volunteer.applicant_role === 'worker' ? 'Worker application rejected.' : 'Volunteer application rejected.');
                                }}
                                className="rounded-xl border border-red-200 px-4 py-2 text-xs font-bold uppercase tracking-wider text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                              >
                                Reject
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => deleteVolunteerApplication(volunteer.id, volunteer.name)}
                                className="rounded-xl border border-[#d9d6ce] px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-[#66716a] transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                              >
                                Delete
                              </button>
                            </>
                          ) : (
                            <>
                              <span className={`rounded-full border px-3.5 py-1.5 text-[11px] font-black uppercase tracking-wider ${badgeClass(volunteer.status)}`}>
                                {volunteer.status === 'approved' ? 'Approved' : 'Rejected'}
                              </span>
                              {volunteer.status === 'rejected' && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => deleteVolunteerApplication(volunteer.id, volunteer.name)}
                                  className="rounded-xl border border-red-200 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                                >
                                  Delete
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeView === 'opportunities' && (
            <div className="space-y-6">
              <SectionHeading title="Opportunities and positions" subtitle="Publish volunteer opportunities, worker positions, or shared roles. Every application stays pending until an admin reviews it." />
              <form onSubmit={createOpportunity} className="grid gap-4 rounded-2xl border border-[#e2dfd7] bg-white p-6 md:grid-cols-2">
                <input required placeholder="Opportunity title" value={opportunityForm.title} onChange={(event) => setOpportunityForm({ ...opportunityForm, title: event.target.value })} className="min-w-0 w-full rounded-xl bg-[#f6f4ef] px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-[#1e5b49] md:col-span-2" />
                <textarea required rows={4} placeholder="Describe the position and responsibilities" value={opportunityForm.description} onChange={(event) => setOpportunityForm({ ...opportunityForm, description: event.target.value })} className="min-w-0 w-full resize-none rounded-xl bg-[#f6f4ef] px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-[#1e5b49] md:col-span-2" />
                <select value={opportunityForm.category} onChange={(event) => setOpportunityForm({ ...opportunityForm, category: event.target.value })} className="min-w-0 w-full rounded-xl bg-[#f6f4ef] px-4 py-3 text-sm outline-none">
                  <option value="general">General opening</option>
                  <option value="core_studies">Core studies</option>
                  <option value="leadership">Leadership pathway</option>
                </select>
                <input placeholder="Eligibility guidance (required for leadership)" value={opportunityForm.eligibility_note} onChange={(event) => setOpportunityForm({ ...opportunityForm, eligibility_note: event.target.value })} className="min-w-0 w-full rounded-xl bg-[#f6f4ef] px-4 py-3 text-sm outline-none" />
                <label className="flex items-center gap-3 rounded-xl bg-[#f6f4ef] px-4 py-3 text-xs font-bold text-[#66716a] md:col-span-2">
                  <input type="checkbox" checked={opportunityForm.member_visible} onChange={(event) => setOpportunityForm({ ...opportunityForm, member_visible: event.target.checked })} />
                  Show this opening to approved members
                </label>
                <label className="flex items-center gap-3 rounded-xl bg-[#f6f4ef] px-4 py-3 text-xs font-bold text-[#66716a] md:col-span-2">
                  <input type="checkbox" checked={opportunityForm.requires_hmsi_certificate} onChange={(event) => setOpportunityForm({ ...opportunityForm, requires_hmsi_certificate: event.target.checked })} />
                  Require a valid HMSI school completion certificate
                </label>
                <select value={opportunityForm.work_mode} onChange={(event) => setOpportunityForm({ ...opportunityForm, work_mode: event.target.value })} className="min-w-0 w-full rounded-xl bg-[#f6f4ef] px-4 py-3 text-sm outline-none">
                  <option value="remote">Remote work</option>
                  <option value="hybrid">Hybrid</option>
                  <option value="on_site">On-site</option>
                </select>
                <select value={opportunityForm.audience} onChange={(event) => setOpportunityForm({ ...opportunityForm, audience: event.target.value })} className="min-w-0 w-full rounded-xl bg-[#f6f4ef] px-4 py-3 text-sm outline-none">
                  <option value="volunteer">Volunteer position</option>
                  <option value="worker">Worker position</option>
                  <option value="both">Volunteer + worker</option>
                </select>
                <input required placeholder="Location" value={opportunityForm.location} onChange={(event) => setOpportunityForm({ ...opportunityForm, location: event.target.value })} className="min-w-0 w-full rounded-xl bg-[#f6f4ef] px-4 py-3 text-sm outline-none md:col-span-2" />
                <div className="md:col-span-2">
                  <OptionalImageUpload viewer={{ email: 'admin', role: 'admin' }} value={opportunityForm.image_url} onChange={(imageUrl, imagePath) => setOpportunityForm({ ...opportunityForm, image_url: imageUrl, image_path: imagePath || '' })} />
                </div>
                <label className="min-w-0 text-xs font-bold uppercase tracking-wider text-[#66716a]">
                  Starts
                  <input required type="datetime-local" value={opportunityForm.startsAt} onChange={(event) => setOpportunityForm({ ...opportunityForm, startsAt: event.target.value })} className="mt-1.5 w-full rounded-xl bg-[#f6f4ef] px-4 py-3 text-sm font-normal normal-case tracking-normal outline-none" />
                </label>
                <label className="min-w-0 text-xs font-bold uppercase tracking-wider text-[#66716a]">
                  Ends (optional)
                  <input type="datetime-local" value={opportunityForm.endsAt} onChange={(event) => setOpportunityForm({ ...opportunityForm, endsAt: event.target.value })} className="mt-1.5 w-full rounded-xl bg-[#f6f4ef] px-4 py-3 text-sm font-normal normal-case tracking-normal outline-none" />
                </label>
                <button disabled={isBusy} className="rounded-xl bg-[#1e5b49] py-3 text-xs font-black uppercase tracking-widest text-white transition hover:bg-[#17221e] disabled:opacity-50 md:col-span-2">
                  Publish opportunity
                </button>
              </form>
              <div className="grid gap-4 md:grid-cols-2">
                {data.opportunities.map((opportunity) => {
                  const linkedCount = data.opportunityApplications.filter((item) => item.opportunity_id === opportunity.id).length;
                  return (
                    <article key={opportunity.id} className="flex flex-col justify-between rounded-2xl border border-[#e2dfd7] bg-white p-5">
                      <div>
                        <div className="flex items-center justify-between gap-3">
                          <span className="rounded-full bg-[#f7eadf] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#b56b3b]">{opportunity.audience}</span>
                          <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider ${badgeClass(opportunity.status)}`}>{opportunity.status}</span>
                        </div>
                        <h3 className="mt-3 text-lg font-black">{opportunity.title}</h3>
                        <p className="mt-2 text-sm leading-6 text-[#66716a]">{opportunity.description}</p>
                        <p className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold text-[#66716a]">
                          <Calendar size={14} className="text-[#1e5b49]" />
                          {formatNigeriaDateTime(opportunity.starts_at) || 'Date pending'} · {opportunity.location}
                          {opportunity.work_mode === 'remote' && <span className="rounded-full bg-[#e9f0e9] px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#1e5b49]">Remote work</span>}
                        </p>
                      </div>
                      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#f0ece3] pt-3">
                        <span className="mr-auto text-xs font-semibold text-[#66716a]">{linkedCount} application{linkedCount === 1 ? '' : 's'}</span>
                        {opportunity.status === 'open' ? (
                          <button type="button" disabled={isBusy} onClick={() => updateOpportunityStatus(opportunity.id, 'closed')} className="rounded-xl border border-[#d9d6ce] px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-[#66716a] transition hover:border-[#17221e] hover:text-[#17221e] disabled:opacity-50">Close</button>
                        ) : (
                          <button type="button" disabled={isBusy} onClick={() => updateOpportunityStatus(opportunity.id, 'open')} className="rounded-xl bg-[#1e5b49] px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#17221e] disabled:opacity-50">Reopen</button>
                        )}
                        <button type="button" disabled={isBusy} onClick={() => deleteOpportunity(opportunity.id, opportunity.title, linkedCount)} className="rounded-xl border border-red-200 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-red-600 transition hover:bg-red-50 disabled:opacity-50">Delete</button>
                      </div>
                    </article>
                  );
                })}
              </div>
              <div className="space-y-3">
                <div className="flex flex-col gap-1">
                  <h3 className="text-lg font-black">Opportunity applications</h3>
                  <p className="text-xs leading-5 text-[#66716a]">Approving an opportunity application records the decision for this posting; it does not automatically create a worker or volunteer portal account. Approved records are kept for retention history.</p>
                </div>
                <div className="flex flex-col gap-3 rounded-2xl border border-[#e2dfd7] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap gap-1.5">
                    {([
                      { id: 'all', label: `All (${data.opportunityApplications.length})` },
                      { id: 'pending', label: `Pending (${pendingOpportunityApplications.length})` },
                      { id: 'approved', label: 'Approved' },
                      { id: 'rejected', label: 'Rejected' },
                    ] as const).map((pill) => (
                      <button
                        key={pill.id}
                        type="button"
                        onClick={() => setOpportunityAppFilter(pill.id)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                          opportunityAppFilter === pill.id ? 'bg-[#1e5b49] text-white' : 'bg-[#f6f4ef] text-[#66716a] hover:bg-[#e9f0e9] hover:text-[#1e5b49]'
                        }`}
                      >
                        {pill.label}
                      </button>
                    ))}
                  </div>
                  <label className="flex min-w-0 items-center gap-2 rounded-xl border border-[#d9d6ce] bg-[#f6f4ef] px-3 py-2 sm:w-64">
                    <Search size={15} className="shrink-0 text-[#66716a]" />
                    <span className="sr-only">Search opportunity applications</span>
                    <input value={opportunityAppQuery} onChange={(event) => setOpportunityAppQuery(event.target.value)} placeholder="Search applicant or role…" className="min-w-0 flex-1 bg-transparent text-xs outline-none" />
                  </label>
                </div>
                {filteredOpportunityApplications.length === 0 ? (
                  <Empty text={data.opportunityApplications.length === 0 ? 'No opportunity applications yet.' : 'No opportunity applications match this filter.'} />
                ) : (
                  filteredOpportunityApplications.map((application) => (
                    <article key={application.id} className="rounded-2xl border border-[#e2dfd7] bg-white p-5">
                      <div className="flex flex-col justify-between gap-4 md:flex-row">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider ${badgeClass(application.status)}`}>{application.status}</span>
                            <span className="rounded-full bg-[#e9f0e9] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#1e5b49]">{application.applicant_role}</span>
                          </div>
                          <h4 className="mt-2.5 text-lg font-black">{application.applicant_name}</h4>
                          <p className="mt-0.5 break-all text-sm text-[#66716a]">{application.applicant_email} · {application.applicant_phone}</p>
                          <p className="mt-1.5 text-xs font-bold text-[#b56b3b]">{data.opportunities.find((opportunity) => opportunity.id === application.opportunity_id)?.title || 'Opportunity'}</p>
                          {(application.reviewed_by || application.rejection_reason) && (
                            <p className="mt-1.5 text-xs leading-5 text-[#66716a]">
                              {application.reviewed_by && <span>Reviewed by <strong className="text-[#17221e]">{application.reviewed_by}</strong>{application.reviewed_at ? ` · ${formatNigeriaDateTime(application.reviewed_at)}` : ''}</span>}
                              {application.rejection_reason && <span className="block text-red-700">Note: {application.rejection_reason}</span>}
                            </p>
                          )}
                        </div>
                        <div className="flex shrink-0 flex-wrap items-start gap-2">
                          {application.status === 'pending' ? (
                            <>
                              <button type="button" disabled={isBusy} onClick={() => reviewOpportunityApplication(application.id, 'approved', application.applicant_name)} className="rounded-xl bg-[#1e5b49] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#17221e] disabled:opacity-50">Approve</button>
                              <button type="button" disabled={isBusy} onClick={() => reviewOpportunityApplication(application.id, 'rejected', application.applicant_name)} className="rounded-xl border border-red-200 px-4 py-2 text-xs font-bold uppercase tracking-wider text-red-600 hover:bg-red-50 disabled:opacity-50">Reject</button>
                              <button type="button" disabled={isBusy} onClick={() => deleteOpportunityApplication(application.id, application.applicant_name)} className="rounded-xl border border-[#d9d6ce] px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-[#66716a] transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-50">Delete</button>
                            </>
                          ) : (
                            <>
                              <span className={`rounded-full border px-3.5 py-1.5 text-[11px] font-black uppercase tracking-wider ${badgeClass(application.status)}`}>
                                {application.status === 'approved' ? 'Approved' : 'Rejected'}
                              </span>
                              {application.status === 'rejected' && (
                                <button type="button" disabled={isBusy} onClick={() => deleteOpportunityApplication(application.id, application.applicant_name)} className="rounded-xl border border-red-200 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-red-600 transition hover:bg-red-50 disabled:opacity-50">Delete</button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    </article>
                  ))
                )}
              </div>
            </div>
          )}

          {activeView === 'donations' && <DonationsLedger />}

          {activeView === 'messages' && <MessageInbox viewer={{ role: 'admin' }} onUnreadChange={setMessageUnreadCount} />}

          {activeView === 'newsletter' && <NewsletterStudio viewer={{ email: 'admin', name: 'HMSI Admin', role: 'admin' }} />}

          {activeView === 'stories' && <FeaturedStoryStudio viewer={{ email: 'admin', name: 'HMSI Admin', role: 'admin' }} />}

          {activeView === 'news' && <NewsroomStudio viewer={{ email: 'admin', name: 'HMSI Admin', role: 'admin' }} />}

          {activeView === 'moderation' && <ModerationPanel />}

          {activeView === 'sponsorships' && <SponsorshipRequestsPanel />}

          {activeView === 'assistant' && <HmsiAssistantPanel />}

          {activeView === 'school' && <SchoolAdminPanel workers={data.workers} volunteers={data.volunteers} />}

          {activeView === 'members' && <MemberAdminPanel />}

          {activeView === 'assignments' && (
            <div className="space-y-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <SectionHeading title="Workers & assignments" subtitle="Add a worker or assign assistance/job tasks with a clear brief and due date." />
                <div className="flex flex-wrap gap-2">
                  <Link href="/admin/assignments" className="inline-flex items-center gap-1.5 rounded-xl bg-[#17221e] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#1e5b49]">
                    Full job register <ArrowUpRight size={14} />
                  </Link>
                  <Link href="/admin/volunteer-assignments" className="inline-flex items-center gap-1.5 rounded-xl border border-[#d9d6ce] bg-white px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[#1e5b49] hover:border-[#1e5b49]">
                    Volunteer assignments
                  </Link>
                </div>
              </div>

              <div className="grid gap-6 xl:grid-cols-2">
                <form onSubmit={addWorker} className="space-y-4 rounded-2xl border border-[#e2dfd7] bg-white p-6">
                  <div className="flex items-center gap-2"><UserPlus size={20} className="text-[#b56b3b]" /><h2 className="text-lg font-black">Add worker</h2></div>
                  <input required placeholder="Full name" value={workerForm.name} onChange={(event) => setWorkerForm({ ...workerForm, name: event.target.value })} className="w-full rounded-xl bg-[#f6f4ef] px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-[#1e5b49]" />
                  <input required type="email" placeholder="Email" value={workerForm.email} onChange={(event) => setWorkerForm({ ...workerForm, email: event.target.value })} className="w-full rounded-xl bg-[#f6f4ef] px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-[#1e5b49]" />
                  <input required placeholder="Phone" value={workerForm.phone} onChange={(event) => setWorkerForm({ ...workerForm, phone: event.target.value })} className="w-full rounded-xl bg-[#f6f4ef] px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-[#1e5b49]" />
                  <button disabled={isBusy} className="w-full rounded-xl bg-[#17221e] py-3 text-xs font-black uppercase tracking-widest text-white transition hover:bg-[#1e5b49] disabled:opacity-50">Add to worker directory</button>
                </form>

                <form onSubmit={createAssignment} className="space-y-4 rounded-2xl border border-[#e2dfd7] bg-white p-6">
                  <div className="flex items-center gap-2"><ClipboardList size={20} className="text-[#1e5b49]" /><h2 className="text-lg font-black">Create assignment</h2></div>
                  <input required placeholder="Assignment title" value={assignmentForm.title} onChange={(event) => setAssignmentForm({ ...assignmentForm, title: event.target.value })} className="w-full rounded-xl bg-[#f6f4ef] px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-[#1e5b49]" />
                  <textarea required rows={3} placeholder="What needs to be done?" value={assignmentForm.description} onChange={(event) => setAssignmentForm({ ...assignmentForm, description: event.target.value })} className="w-full resize-none rounded-xl bg-[#f6f4ef] px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-[#1e5b49]" />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <select value={assignmentForm.kind} onChange={(event) => setAssignmentForm({ ...assignmentForm, kind: event.target.value })} className="min-w-0 w-full rounded-xl bg-[#f6f4ef] px-4 py-3 text-sm outline-none">
                      <option value="assistance">Assistance</option>
                      <option value="job">Job</option>
                    </select>
                    <select required value={assignmentForm.workerId} onChange={(event) => setAssignmentForm({ ...assignmentForm, workerId: event.target.value })} className="min-w-0 w-full rounded-xl bg-[#f6f4ef] px-4 py-3 text-sm outline-none">
                      <option value="">Assign to active worker…</option>
                      {data.workers.filter((worker) => worker.status === 'active').map((worker) => (
                        <option key={worker.id} value={worker.id}>{worker.name} · {worker.email} · {worker.onboarding_status === 'completed' ? 'portal ready' : 'activation pending'}</option>
                      ))}
                    </select>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <select value={assignmentForm.fundraiserId} onChange={(event) => setAssignmentForm({ ...assignmentForm, fundraiserId: event.target.value })} className="min-w-0 w-full rounded-xl bg-[#f6f4ef] px-4 py-3 text-sm outline-none">
                      <option value="">Link to fundraiser (optional)</option>
                      {data.fundraisers.map((fundraiser) => <option key={fundraiser.id} value={fundraiser.id}>{fundraiser.title}</option>)}
                    </select>
                    <input type="datetime-local" value={assignmentForm.dueAt} onChange={(event) => setAssignmentForm({ ...assignmentForm, dueAt: event.target.value })} className="min-w-0 w-full rounded-xl bg-[#f6f4ef] px-4 py-3 text-sm outline-none" />
                  </div>
                  <button disabled={isBusy || activeWorkersCount === 0} className="w-full rounded-xl bg-[#1e5b49] py-3 text-xs font-black uppercase tracking-widest text-white transition hover:bg-[#17221e] disabled:opacity-50">Create assignment</button>
                  <p className="text-xs leading-5 text-[#66716a]">Every active worker can receive an assignment. If activation is pending, the assignment and task email are held securely until onboarding is completed.</p>
                </form>
              </div>

              <section className="rounded-2xl border border-[#e2dfd7] bg-white p-6">
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                  <div className="flex items-center gap-2"><Users size={19} className="text-[#1e5b49]" /><h2 className="text-lg font-black">Worker directory</h2></div>
                  <Link href="/admin/directory" className="text-xs font-bold text-[#1e5b49] hover:underline">Open full directory →</Link>
                </div>
                <p className="mt-1.5 text-xs leading-5 text-[#66716a]">Approved worker records are synchronized here with their contact details and onboarding state. Active workers can receive assignments immediately; if onboarding is still pending, the task email is held securely until they finish onboarding.</p>
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  {data.workers.length === 0 ? (
                    <div className="md:col-span-2"><Empty text="No worker directory records yet." /></div>
                  ) : (
                    data.workers.map((worker) => (
                      <div key={worker.id} className="rounded-xl border border-[#ece8df] bg-[#f6f4ef] p-4">
                        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                          <div className="min-w-0">
                            <p className="font-black">{worker.name}</p>
                            <p className="mt-0.5 break-all text-xs text-[#66716a]">{worker.email} · {worker.phone}</p>
                          </div>
                          <div className="flex shrink-0 flex-wrap gap-1.5 text-[10px] font-black uppercase tracking-wider">
                            <span className={`rounded-full border px-2.5 py-0.5 ${badgeClass(worker.status)}`}>{worker.status}</span>
                            <span className="rounded-full bg-white px-2.5 py-0.5 text-[#b56b3b]">{worker.onboarding_status || 'unknown'}</span>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </section>

              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-black">Recent assignments ({data.assignments.length})</h2>
                  <Link href="/admin/assignments" className="text-xs font-bold text-[#1e5b49] hover:underline">Manage, approve & delete →</Link>
                </div>
                {data.assignments.length === 0 ? (
                  <Empty text="No assignments created yet." />
                ) : (
                  <div className="grid gap-4 md:grid-cols-2">
                    {data.assignments.map((assignment) => {
                      const worker = workerById.get(assignment.assigned_worker_id);
                      return (
                        <article key={assignment.id} className="flex flex-col justify-between rounded-2xl border border-[#e2dfd7] bg-white p-5">
                          <div>
                            <div className="flex items-center justify-between gap-3">
                              <span className="rounded-full bg-[#f7eadf] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#b56b3b]">{assignment.kind}</span>
                              <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider ${badgeClass(assignment.status)}`}>{String(assignment.status).replaceAll('_', ' ')}</span>
                            </div>
                            <h3 className="mt-3 font-black">{assignment.title}</h3>
                            <p className="mt-1.5 text-sm leading-6 text-[#66716a]">{assignment.description}</p>
                            <div className="mt-3 space-y-1 border-t border-[#f0ece3] pt-3 text-xs text-[#66716a]">
                              <p><strong className="text-[#17221e]">Assigned to:</strong> {worker ? `${worker.name} (${worker.email})` : 'Worker record unavailable'}</p>
                              <p><strong className="text-[#17221e]">Due:</strong> {assignment.due_at ? formatNigeriaDateTime(assignment.due_at) : 'No due date set'}</p>
                            </div>
                          </div>
                          <Link
                            href="/admin/assignments"
                            className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#d9d6ce] bg-[#f6f4ef] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[#1e5b49] transition hover:border-[#1e5b49] hover:bg-[#e9f0e9]"
                          >
                            Review & update status <ChevronRight size={14} />
                          </Link>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

function StatCard({ label, value, icon: Icon, alert, onClick, href }: { label: string; value: number; icon: LucideIcon; alert?: boolean; onClick?: () => void; href?: string }) {
  const inner = (
    <div className={`group flex h-full flex-col justify-between rounded-2xl border bg-white p-4 transition ${alert ? 'border-amber-200 hover:border-amber-400' : 'border-[#e2dfd7] hover:border-[#1e5b49]'}`}>
      <div className="flex items-center justify-between gap-2">
        <span className={`inline-flex h-9 w-9 items-center justify-center rounded-xl ${alert ? 'bg-amber-50 text-amber-700' : 'bg-[#e9f0e9] text-[#1e5b49]'}`}>
          <Icon size={17} />
        </span>
        <ChevronRight size={14} className="text-[#c5c2b9] transition group-hover:translate-x-0.5 group-hover:text-[#1e5b49]" />
      </div>
      <div className="mt-4">
        <p className={`text-2xl font-black tabular-nums ${alert ? 'text-amber-800' : 'text-[#17221e]'}`}>{value}</p>
        <p className="mt-1 text-[11px] font-bold text-[#66716a]">{label}</p>
      </div>
    </div>
  );
  if (href) return <Link href={href} className="block h-full">{inner}</Link>;
  return <button type="button" onClick={onClick} className="block h-full w-full text-left">{inner}</button>;
}

function QueueRow({ icon: Icon, title, description, count, onClick }: { icon: LucideIcon; title: string; description: string; count: number; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="group flex w-full items-center justify-between gap-3 py-3.5 text-left transition first:pt-0 last:pb-0 hover:bg-[#faf9f6]">
      <div className="flex min-w-0 items-center gap-3">
        <span className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${count > 0 ? 'bg-amber-50 text-amber-700' : 'bg-[#f6f4ef] text-[#66716a]'}`}>
          <Icon size={17} />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-[#17221e] group-hover:text-[#1e5b49]">{title}</p>
          <p className="truncate text-xs text-[#66716a]">{description}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-black tabular-nums ${count > 0 ? 'bg-[#e1ad45] text-[#13201b]' : 'bg-[#f6f4ef] text-[#66716a]'}`}>{count}</span>
        <ChevronRight size={15} className="text-[#c5c2b9] group-hover:text-[#1e5b49]" />
      </div>
    </button>
  );
}

function ShortcutLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="group flex items-center justify-between gap-2 rounded-xl border border-[#ece8df] bg-[#f6f4ef] px-3.5 py-2.5 text-xs font-bold text-[#17221e] transition hover:border-[#1e5b49] hover:bg-[#e9f0e9] hover:text-[#1e5b49]">
      <span className="truncate">{label}</span>
      <ArrowUpRight size={13} className="shrink-0 text-[#66716a] group-hover:text-[#1e5b49]" />
    </Link>
  );
}

function SectionHeading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div>
      <h2 className="text-2xl font-black tracking-tight">{title}</h2>
      <p className="mt-1 text-sm text-[#66716a]">{subtitle}</p>
    </div>
  );
}

function OrganizationTaxPanel() {
  const [copied, setCopied] = useState(false);
  const tin = '2621241776765';
  const copyTin = async () => {
    try {
      await navigator.clipboard.writeText(tin);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Copy HMSI TIN:', tin);
    }
  };
  return (
    <section className="rounded-2xl border border-[#1e5b49]/20 bg-[#e9f0e9] p-5" aria-labelledby="organization-tax-heading">
      <div className="flex items-start gap-3">
        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1e5b49] text-white">
          <FileText size={17} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-black uppercase tracking-[0.16em] text-[#b56b3b]">Organization record</p>
          <h2 id="organization-tax-heading" className="mt-0.5 text-base font-black text-[#17221e]">Verified tax information</h2>
          <p className="mt-1 text-xs leading-5 text-[#495750]">Approved value for donor receipts, banking, and compliance records.</p>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1e5b49]/15 bg-white px-3 py-2">
            <span className="text-xs font-bold text-[#17221e]">TIN: <span className="font-mono text-[#1e5b49]">{tin}</span></span>
            <button type="button" onClick={copyTin} className="inline-flex items-center gap-1 rounded-lg bg-[#e9f0e9] px-2.5 py-1 text-[11px] font-bold text-[#1e5b49] hover:bg-[#1e5b49] hover:text-white">
              {copied ? <Check size={12} /> : <Copy size={12} />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

function ConfigurationRequired({ onRetry, onLogout }: { onRetry: () => void; onLogout: () => void }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f6f4ef] px-6 py-12">
      <div className="w-full max-w-2xl rounded-3xl border border-[#f0caca] bg-white p-8 shadow-xl md:p-10">
        <p className="mb-3 text-xs font-black uppercase tracking-[0.18em] text-red-600">Admin connection required</p>
        <h1 className="text-3xl font-black tracking-tight text-[#17221e]">Supabase is not configured on the server.</h1>
        <p className="mt-4 leading-7 text-[#66716a]">Your admin login is valid, but the dashboard cannot read its fundraiser, volunteer, worker, and assignment data yet. No empty counts are being shown because they could be mistaken for real records.</p>
        <ol className="mt-6 list-decimal space-y-3 pl-5 text-sm leading-6 text-[#17221e]">
          <li>Add <code className="rounded bg-[#f6f4ef] px-1.5 py-0.5">NEXT_PUBLIC_SUPABASE_URL</code> (or <code className="rounded bg-[#f6f4ef] px-1.5 py-0.5">SUPABASE_URL</code>) and <code className="rounded bg-[#f6f4ef] px-1.5 py-0.5">SUPABASE_SERVICE_ROLE_KEY</code> (or <code className="rounded bg-[#f6f4ef] px-1.5 py-0.5">SUPABASE_SECRET_KEY</code>) to the live hosting environment.</li>
          <li>Run <code className="rounded bg-[#f6f4ef] px-1.5 py-0.5">supabase/schema.sql</code> in the Supabase SQL Editor.</li>
          <li>For the private donation ledger, run <code className="rounded bg-[#f6f4ef] px-1.5 py-0.5">supabase/donations_patch.sql</code> and add server-only <code className="rounded bg-[#f6f4ef] px-1.5 py-0.5">PAYSTACK_SECRET_KEY</code>.</li>
          <li>For contact inbox notifications and replies, run <code className="rounded bg-[#f6f4ef] px-1.5 py-0.5">supabase/messaging_patch.sql</code>.</li>
          <li>For newsletter subscribers and approvals, run <code className="rounded bg-[#f6f4ef] px-1.5 py-0.5">supabase/newsletter_patch.sql</code>. Add server-only <code className="rounded bg-[#f6f4ef] px-1.5 py-0.5">RESEND_API_KEY</code> and a verified <code className="rounded bg-[#f6f4ef] px-1.5 py-0.5">RESEND_FROM_EMAIL</code> before sending.</li>
          <li>For homepage featured stories, run <code className="rounded bg-[#f6f4ef] px-1.5 py-0.5">supabase/featured_stories_patch.sql</code>. Approved workers and volunteers can submit stories, while administrators approve and publish them.</li>
          <li>For newsroom submissions and approvals, run <code className="rounded bg-[#f6f4ef] px-1.5 py-0.5">supabase/newsroom_patch.sql</code>. Approved workers and volunteers can submit news, while administrators approve and publish it.</li>
          <li>For fundraiser completion controls, run <code className="rounded bg-[#f6f4ef] px-1.5 py-0.5">supabase/fundraiser_management_patch.sql</code> so completed records can be hidden from public pages.</li>
          <li>Redeploy the website, then return to this page and try again.</li>
        </ol>
        <div className="mt-8 flex flex-wrap gap-3">
          <button type="button" onClick={onRetry} className="rounded-xl bg-[#1e5b49] px-5 py-3 text-xs font-black uppercase tracking-widest text-white">Try again</button>
          <button type="button" onClick={onLogout} className="rounded-xl border border-[#d9d6ce] px-5 py-3 text-xs font-black uppercase tracking-widest text-[#66716a]">Sign out</button>
        </div>
      </div>
    </main>
  );
}

function Empty({ text }: { text: string }) {
  return <div className="rounded-2xl border border-dashed border-[#d9d6ce] bg-white p-10 text-center text-sm text-[#66716a]">{text}</div>;
}
