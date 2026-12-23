/** Browser helpers for portal requests that outlive the one-hour access token. */

type PortalRefresh<Profile> = { status: number; profile: Profile | null };
let refreshing: Promise<PortalRefresh<any>> | null = null;

/**
 * Renews the portal session. Callers share one request, because refresh tokens can only be
 * used once: two renewals at the same time could sign the user out.
 */
export function renewPortalSession<Profile = unknown>(): Promise<PortalRefresh<Profile>> {
  refreshing ??= fetch('/api/portal/auth/refresh', { method: 'POST', credentials: 'include', cache: 'no-store' })
    .then(async (response) => ({ status: response.status, profile: response.ok ? (await response.json()).profile : null }))
    .finally(() => { refreshing = null; });
  return refreshing;
}

/** Fetches a portal route, renewing the session and trying once more if it has expired. A 401 result means the user must sign in again. */
export async function portalFetch(url: string, init: RequestInit = {}) {
  const options: RequestInit = { cache: 'no-store', credentials: 'include', ...init };
  const response = await fetch(url, options);
  if (response.status !== 401) return response;
  const renewed = await renewPortalSession();
  if (renewed.status === 401) return response;
  if (renewed.status !== 200) throw new Error('We could not renew your session just now. Please try again shortly.');
  return fetch(url, options);
}
