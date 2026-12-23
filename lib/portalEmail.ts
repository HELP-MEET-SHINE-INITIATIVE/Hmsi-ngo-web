import { HMSI_SENDERS, sendHmsiNotification } from './hmsiNotifications';
import { formatNigeriaDateTime } from './volunteerAssignments';

function escapeHtml(value: string) { return value.replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character] || character); }

export const OFFICIAL_PORTAL_FROM = HMSI_SENDERS.onboarding;

export async function sendPortalEmail(input: { to: string; subject: string; text: string; html?: string }) {
  return sendHmsiNotification({ sender: 'onboarding', to: [input.to], subject: input.subject, text: input.text, html: input.html || `<p>${escapeHtml(input.text).replace(/\n/g, '<br>')}</p>` });
}

function portalLink(path: string) { return `${(process.env.NEXT_PUBLIC_SITE_URL || 'https://www.hmsi.org.ng').replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`; }

export function assignmentEmail(input: { workerName: string; assignmentTitle: string; assignmentDescription: string; dueAt: string | null; memberNumber: string | null; activationCode?: string; activated: boolean; codeValidUntil?: string; setupLinkSent?: boolean }) {
  if (!input.memberNumber?.trim()) throw new Error('Worker ID number is required before sending an access email.');
  const idLine = `Your HMSI ID number: ${input.memberNumber.trim()}`;
  const due = formatNigeriaDateTime(input.dueAt);
  // One sentence on how to get in, shared by the plain-text and HTML versions.
  const access = (url: (path: string) => string) => {
    if (input.activated) return `Sign in at ${url('/login')}`;
    if (input.setupLinkSent) return `Set your portal password with the one-time link HMSI emailed you separately, then sign in at ${url('/login')}`;
    if (input.activationCode) return `Activate your portal at ${url('/portal-activate')} using your ID number and the temporary activation code included below. It replaces any earlier code and is valid for 7 days`;
    const until = input.codeValidUntil ? ` (valid until ${new Date(input.codeValidUntil).toLocaleDateString('en-NG', { dateStyle: 'medium', timeZone: 'Africa/Lagos' })})` : '';
    return `Activate your portal at ${url('/portal-activate')} using your ID number and the activation code HMSI already sent or gave you${until}. If you cannot find it, ask HMSI to resend your notice`;
  };
  const lines = [`Hello ${input.workerName},`, '', `A new HMSI ${input.assignmentTitle} assignment has been issued to your worker portal.`, '', input.assignmentDescription, due ? `Due: ${due}` : 'No due date was set.', '', idLine, `${access(portalLink)}.`, input.activationCode ? `Temporary activation code: ${input.activationCode}` : '', '', 'Never share your password or activation code. If this message was unexpected, contact HMSI through the official website.'];
  return { text: lines.filter((line, index) => line || index === 1).join('\n'), html: `<p>Hello ${escapeHtml(input.workerName)},</p><p>A new HMSI assignment has been issued to your worker portal.</p><p><strong>${escapeHtml(input.assignmentTitle)}</strong></p><p>${escapeHtml(input.assignmentDescription).replace(/\n/g, '<br>')}</p><p>${due ? `Due: ${escapeHtml(due)}` : 'No due date was set.'}</p><p><strong>Your HMSI ID number:</strong> ${escapeHtml(input.memberNumber.trim())}</p><p>${access((path) => `<a href="${portalLink(path)}">${portalLink(path)}</a>`)}.</p>${input.activationCode ? `<p><strong>Temporary activation code:</strong> ${escapeHtml(input.activationCode)}</p>` : ''}<p>Never share your password or activation code.</p>` };
}

export function accessNoticeEmail(input: { workerName: string; memberNumber: string; activated: boolean; activationCode?: string }) {
  if (!input.memberNumber.trim()) throw new Error('Worker ID number is required before sending an access email.');
  const idLine = `Your HMSI ID number: ${input.memberNumber.trim()}`;
  const text = [`Hello ${input.workerName},`, '', 'This is your HMSI portal access notice.', '', idLine, input.activated ? `Sign in at ${portalLink('/login')}.` : `Activate your portal at ${portalLink('/portal-activate')} using the temporary activation code below.`, input.activationCode ? `Temporary activation code: ${input.activationCode}` : '', '', 'Never share your password or activation code.'].filter(Boolean).join('\n');
  return { text, html: `<p>Hello ${escapeHtml(input.workerName)},</p><p>This is your HMSI portal access notice.</p><p><strong>Your HMSI ID number:</strong> ${escapeHtml(input.memberNumber.trim())}</p><p>${input.activated ? `Sign in at <a href="${portalLink('/login')}">${portalLink('/login')}</a>.` : `Activate your portal at <a href="${portalLink('/portal-activate')}">${portalLink('/portal-activate')}</a>.`}</p>${input.activationCode ? `<p><strong>Temporary activation code:</strong> ${escapeHtml(input.activationCode)}</p>` : ''}<p>Never share your password or activation code.</p>` };
}
