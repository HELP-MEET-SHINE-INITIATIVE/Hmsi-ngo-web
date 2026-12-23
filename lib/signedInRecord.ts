import { getMemberSessionFromCookie } from './memberSession';
import { getPortalIdentity } from './portalAuth';

/**
 * The record id of the person signed in with this role and email, or null.
 *
 * The email and role in a request only say who the browser claims to be. This checks
 * that claim against a portal sign-in or a signed ID-card session. Look the person up
 * by the returned id, never by the claimed email.
 */
export async function getSignedInRecordId(request: Request, role: 'worker' | 'volunteer', claimedEmail: string): Promise<string | null> {
  const email = claimedEmail.trim().toLowerCase();
  if (!email) return null;

  const identity = await getPortalIdentity(request);
  if (identity?.role === role && identity.email.toLowerCase() === email) return identity.profileId;

  const card = getMemberSessionFromCookie(request.headers.get('cookie'));
  if (card?.holderRole === role && card.email.toLowerCase() === email) return card.holderId;

  return null;
}
