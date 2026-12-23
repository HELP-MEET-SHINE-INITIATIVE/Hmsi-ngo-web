'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { renewPortalSession } from '../lib/portalFetch';

/** Only ever send the browser back to a page on this site. */
function safeDestination(to: string) {
  return to.startsWith('/') && !to.startsWith('//') ? to : '/portal';
}

/**
 * Shown by protected portal pages when the one-hour access token has expired but the
 * seven-day refresh token in the portal cookie is still valid. Exchanges it for a fresh
 * session (POST /api/portal/auth/refresh sets the new cookie) and returns to the page the
 * person asked for, instead of bouncing them to the sign-in form.
 *
 * No portal data is rendered here — every API route still checks the fresh access token.
 * A definite rejection (401) means the session really is over, so it goes to /login. A
 * temporary failure (503) keeps the cookie and offers a retry rather than signing out.
 */
export default function PortalSessionRestore({ to = '/portal' }: { to?: string }) {
  const router = useRouter();
  const destination = safeDestination(to);
  const [unavailable, setUnavailable] = useState(false);

  const restore = useCallback(async () => {
    setUnavailable(false);
    try {
      const renewed = await renewPortalSession();
      if (renewed.status === 200) {
        router.replace(destination);
        router.refresh();
      } else if (renewed.status === 503) {
        setUnavailable(true);
      } else {
        router.replace('/login');
      }
    } catch {
      setUnavailable(true);
    }
  }, [destination, router]);

  useEffect(() => { void restore(); }, [restore]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f6f4ef] px-6 py-16">
      <div className="w-full max-w-md rounded-3xl border border-[#d9d6ce] bg-white p-8 text-center shadow-[0_24px_70px_rgba(23,34,30,0.08)]">
        {unavailable ? (
          <>
            <h1 className="text-2xl font-black tracking-tight text-[#17221e]">We could not restore your session</h1>
            <p className="mt-3 text-sm leading-6 text-[#66716a]">Your sign-in is still saved on this device. This is usually a brief connection problem — please try again in a moment.</p>
            <button type="button" onClick={() => void restore()} className="mt-6 w-full rounded-full bg-[#17221e] py-3.5 text-sm font-black uppercase tracking-widest text-white transition-colors hover:bg-[#1e5b49]">Try again</button>
            <p className="mt-4 text-sm text-[#66716a]">Or <Link href="/login" className="font-bold text-[#1e5b49] hover:underline">sign in again</Link></p>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-black tracking-tight text-[#17221e]">Restoring your HMSI session…</h1>
            <p className="mt-3 text-sm leading-6 text-[#66716a]">Your sign-in is still valid on this device. We are refreshing it and taking you back to your portal.</p>
          </>
        )}
      </div>
    </main>
  );
}
