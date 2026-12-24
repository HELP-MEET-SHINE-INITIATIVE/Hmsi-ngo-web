export const SECURITY_BRIEFING_CATEGORY = 'Security Briefing';
export const SECURITY_BRIEFING_QUERY = 'security-briefing';

// The publisher form uses the canonical label; these aliases also surface older public news.
export const SECURITY_BRIEFING_CATEGORIES = [
  SECURITY_BRIEFING_CATEGORY,
  'Security Briefings',
  'Security',
  'Security News',
  'Security Update',
  'Security Updates',
  'Security Advisory',
  'Security Advisories',
  'Security Alert',
  'Security Alerts',
  'Security & Safety',
  'Security and Safety',
  'Security & Safety Briefing',
  'Security and Safety Briefing',
] as const;

export const SECURITY_BRIEFING_CATEGORY_FILTER = SECURITY_BRIEFING_CATEGORIES
  .map((category) => `category.ilike.${category}`)
  .join(',');

export function isSecurityBriefingCategory(category: unknown): boolean {
  if (typeof category !== 'string') return false;
  const normalized = category.trim().toLowerCase().replace(/\s+/g, ' ');
  return SECURITY_BRIEFING_CATEGORIES.some((value) => value.toLowerCase() === normalized);
}
