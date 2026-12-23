import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { createHash, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from './supabaseAdmin';

const COOKIE_NAME = 'hmsi_portal_session';
/** Non-secret hint so client code can tell a returning signed-in browser from an anonymous one. */
export const PORTAL_HINT_COOKIE_NAME = 'hmsi_portal_signed_in';
const MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

/** Supabase or the database could not be reached, or is not configured. Never a wrong-password verdict. */
export class PortalAuthUnavailableError extends Error {
  constructor(message = 'Portal sign-in is temporarily unavailable.') {
    super(message);
    this.name = 'PortalAuthUnavailableError';
  }
}
const IDENTITY_CACHE_MS = 60_000;
const IDENTITY_CACHE_LIMIT = 500;
export type PortalRole = 'worker' | 'volunteer' | 'member';
export type PublisherRole = 'community_publisher' | 'humanitarian_activist' | 'independent_field_reporter';
export type PortalIdentity = { authUserId: string; profileId: string; email: string; name: string; role: PortalRole; publisherRole: PublisherRole | null; profilePhotoPath: string | null; profilePhotoUrl: string | null };

type PortalCookie = { accessToken: string; refreshToken?: string; exp: number };

function getPublicClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

function cookieSecret() { return process.env.PORTAL_SESSION_SECRET?.trim() || process.env.HMSI_ADMIN_SESSION_SECRET?.trim() || ''; }
function encodeCookie(value: PortalCookie) { return Buffer.from(JSON.stringify(value)).toString('base64url'); }
function decodeCookie(value: string): PortalCookie | null { try { const parsed = JSON.parse(Buffer.from(value, 'base64url').toString()) as PortalCookie; return parsed.accessToken && parsed.exp > Math.floor(Date.now() / 1000) ? parsed : null; } catch { return null; } }
function digest(value: string) { return createHash('sha256').update(value.trim().toUpperCase()).digest(); }
export function hashPortalCode(value: string) { return digest(value).toString('hex'); }
export function getPortalCookieName() { return COOKIE_NAME; }

function readPortalCookie(request: Request): PortalCookie | null {
  const raw = request.headers.get('cookie')?.match(new RegExp(`(?:^|;\\s*)${COOKIE_NAME}=([^;]+)`))?.[1];
  return raw ? decodeCookie(raw) : null;
}

/**
 * The browser still holds an unexpired portal cookie with a refresh token, so an expired
 * access token (Supabase access tokens last about an hour) can be exchanged for a fresh one
 * through /api/portal/auth/refresh instead of sending the person back to sign in.
 */
export function hasRenewablePortalSession(request: Request) {
  return Boolean(readPortalCookie(request)?.refreshToken);
}

export function attachPortalSession(response: NextResponse, accessToken: string, refreshToken?: string) {
  if (!cookieSecret()) throw new Error('PORTAL_SESSION_SECRET is not configured on the HMSI server.');
  const options = { secure: process.env.NODE_ENV === 'production', sameSite: 'lax' as const, maxAge: MAX_AGE_SECONDS, path: '/' };
  response.cookies.set(COOKIE_NAME, encodeCookie({ accessToken, refreshToken, exp: Math.floor(Date.now() / 1000) + MAX_AGE_SECONDS }), { ...options, httpOnly: true });
  response.cookies.set(PORTAL_HINT_COOKIE_NAME, '1', options);
  return response;
}
export function clearPortalSession(response: NextResponse) {
  const options = { secure: process.env.NODE_ENV === 'production', sameSite: 'lax' as const, maxAge: 0, path: '/' };
  response.cookies.set(COOKIE_NAME, '', { ...options, httpOnly: true });
  response.cookies.set(PORTAL_HINT_COOKIE_NAME, '', options);
  return response;
}

async function findIdentity(user: User): Promise<PortalIdentity | null> {
  const admin = getSupabaseAdmin();
  if (!admin || !user.email) return null;
  const email = user.email.trim().toLowerCase();
  const worker = await admin.from('workers').select('id,name,email,status,onboarding_status,auth_user_id,profile_photo_path,profile_photo_url').eq('auth_user_id', user.id).eq('email', email).maybeSingle();
  if (worker.data && worker.data.status === 'active' && worker.data.onboarding_status === 'completed') return { authUserId: user.id, profileId: worker.data.id, email, name: worker.data.name, role: 'worker', publisherRole: null, profilePhotoPath: worker.data.profile_photo_path, profilePhotoUrl: worker.data.profile_photo_url };
  const volunteer = await admin.from('volunteer_applications').select('id,name,email,status,account_status,applicant_role,publisher_role,auth_user_id,profile_photo_path,profile_photo_url').eq('auth_user_id', user.id).eq('email', email).maybeSingle();
  if (volunteer.data && volunteer.data.status === 'approved' && volunteer.data.account_status === 'active' && volunteer.data.applicant_role === 'volunteer') return { authUserId: user.id, profileId: volunteer.data.id, email, name: volunteer.data.name, role: 'volunteer', publisherRole: volunteer.data.publisher_role as PublisherRole | null, profilePhotoPath: volunteer.data.profile_photo_path, profilePhotoUrl: volunteer.data.profile_photo_url };
  const member = await admin.from('hmsi_members').select('id,name,email,status,auth_user_id,profile_photo_path,profile_photo_url').eq('auth_user_id', user.id).eq('email', email).maybeSingle();
  if (member.data && member.data.status === 'active') return { authUserId: user.id, profileId: member.data.id, email, name: member.data.name, role: 'member', publisherRole: null, profilePhotoPath: member.data.profile_photo_path, profilePhotoUrl: member.data.profile_photo_url };
  // A failed lookup is not proof that the person has no access.
  if (worker.error || volunteer.error || member.error) throw new PortalAuthUnavailableError('Portal profile lookup failed.');
  return null;
}

const identityCache = new Map<string, { identity: PortalIdentity; expiresAt: number }>();

function tokenExpiry(accessToken: string) {
  try { return Number(JSON.parse(Buffer.from(accessToken.split('.')[1], 'base64url').toString()).exp) * 1000 || 0; } catch { return 0; }
}

function rememberIdentity(key: string, identity: PortalIdentity, accessToken: string) {
  identityCache.delete(key);
  if (identityCache.size >= IDENTITY_CACHE_LIMIT) identityCache.delete(identityCache.keys().next().value as string);
  identityCache.set(key, { identity, expiresAt: Math.min(Date.now() + IDENTITY_CACHE_MS, tokenExpiry(accessToken)) });
}

/**
 * The signed-in portal user, checked against Supabase Auth and their current HMSI record.
 *
 * `allowCached` accepts a check made up to a minute ago by this server instance. Use it only
 * for reads that repeat often, such as room polling: a suspended user keeps that read until the
 * cached check expires. Anything that writes must leave it off.
 */
export async function getPortalIdentity(request: Request, { allowCached = false } = {}): Promise<PortalIdentity | null> {
  const cookie = readPortalCookie(request);
  if (!cookie) return null;
  const admin = getSupabaseAdmin();
  if (!admin) return null;
  const key = createHash('sha256').update(cookie.accessToken).digest('hex');
  const cached = identityCache.get(key);
  if (allowCached && cached && cached.expiresAt > Date.now()) return cached.identity;
  const { data: authData } = await admin.auth.getUser(cookie.accessToken);
  const identity = authData.user ? await findIdentity(authData.user).catch(() => null) : null;
  if (identity) rememberIdentity(key, identity, cookie.accessToken);
  else identityCache.delete(key);
  return identity;
}

export async function signInPortal(email: string, password: string) {
  const client = getPublicClient();
  if (!client) throw new PortalAuthUnavailableError('Supabase Auth is not configured on the HMSI server.');
  const result = await client.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
  // A rate limit or an outage is not a wrong password: report it as unavailable, not as a credential failure.
  if (result.error && (result.error.status === 429 || result.error.status >= 500)) throw new PortalAuthUnavailableError('Supabase Auth is temporarily unavailable.');
  if (result.error || !result.data.session || !result.data.user) throw new Error('Invalid portal credentials.');
  const identity = await findIdentity(result.data.user);
  if (!identity) throw new Error('This account is not approved or has no active HMSI portal access.');
  return { identity, accessToken: result.data.session.access_token, refreshToken: result.data.session.refresh_token };
}

export async function refreshPortalSession(request: Request) {
  const cookie = readPortalCookie(request);
  if (!cookie?.refreshToken) return null;
  const client = getPublicClient();
  if (!client) throw new PortalAuthUnavailableError('Supabase Auth is not configured on the HMSI server.');
  const restored = await client.auth.setSession({ access_token: cookie.accessToken, refresh_token: cookie.refreshToken });
  // Only a definite rejection ends the session. An outage or a rate limit must not sign the user out.
  const status = restored.error?.status;
  if (restored.error && (!status || status >= 500 || status === 429)) throw new PortalAuthUnavailableError('Supabase Auth could not refresh the portal session.');
  if (restored.error || !restored.data.session || !restored.data.user) return null;
  const identity = await findIdentity(restored.data.user);
  if (!identity) return null;
  return { identity, accessToken: restored.data.session.access_token, refreshToken: restored.data.session.refresh_token };
}

export async function resolvePortalEmail(identifier: string) {
  const normalized = identifier.trim().toUpperCase();
  if (!normalized) return null;
  if (normalized.includes('@')) return identifier.trim().toLowerCase();
  if (!/^HMSI-[WVM]-\d{4}-[A-F0-9]{8}$/.test(normalized)) return null;
  const admin = getSupabaseAdmin();
  if (!admin) throw new PortalAuthUnavailableError('Supabase Auth is not configured on the HMSI server.');
  const card = await admin.from('hmsi_id_cards').select('holder_email').eq('member_number', normalized).eq('status', 'active').maybeSingle();
  if (card.error || !card.data?.holder_email) return null;
  return card.data.holder_email.trim().toLowerCase();
}

export function getRecoveryRedirect(siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.hmsi.org.ng') {
  const url = new URL(siteUrl);
  const allowedHosts = new Set(['hmsi.org.ng', 'www.hmsi.org.ng']);
  if (url.protocol !== 'https:' || !allowedHosts.has(url.hostname)) throw new Error('Invalid HMSI recovery URL configuration.');
  return `${url.origin}/reset-password`;
}

export async function requestPortalPasswordReset(email: string, redirectTo: string) {
  const client = getPublicClient();
  if (!client) throw new Error('Supabase Auth is not configured on the HMSI server.');
  const redirect = new URL(redirectTo);
  const allowedHosts = new Set(['hmsi.org.ng', 'www.hmsi.org.ng']);
  if (redirect.protocol !== 'https:' || !allowedHosts.has(redirect.hostname) || redirect.pathname !== '/reset-password' || redirect.search || redirect.hash) throw new Error('Invalid HMSI recovery redirect.');
  await client.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: redirect.toString() });
}

export function activationCodeMatches(supplied: string, expectedHash: string) {
  const actual = digest(supplied);
  const expected = Buffer.from(expectedHash, 'hex');
  return expected.length === actual.length && timingSafeEqual(actual, expected);
}
