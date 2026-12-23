import type { Metadata } from 'next';
import Link from 'next/link';
import Footer from '../components/Footer';

export const metadata: Metadata = { title: 'Page not found', alternates: { canonical: null } };

const destinations = [
  { href: '/fundraise', label: 'Support a cause' },
  { href: '/get-help', label: 'Get help' },
  { href: '/volunteer', label: 'Volunteer' },
  { href: '/stories', label: 'Field stories' },
  { href: '/contact', label: 'Contact HMSI' },
];

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#f6f4ef] text-[#17221e]">
      <main className="mx-auto max-w-3xl px-6 py-24 sm:py-32">
        <h1 className="text-4xl font-black leading-tight tracking-tight sm:text-6xl">We couldn’t find that page.</h1>
        <p className="mt-6 text-lg leading-8 text-[#66716a]">The link may be old, or the campaign or story may have closed. Here are some places to go next.</p>
        <nav aria-label="Suggested pages" className="mt-10 flex flex-wrap gap-3">
          <Link href="/" className="rounded-full bg-[#1e5b49] px-6 py-3 text-xs font-black uppercase tracking-widest text-white transition hover:bg-[#17221e] focus:outline-none focus:ring-2 focus:ring-[#1e5b49] focus:ring-offset-2">Go to homepage</Link>
          {destinations.map((item) => (
            <Link key={item.href} href={item.href} className="rounded-full border border-[#d9d6ce] bg-white px-6 py-3 text-xs font-black uppercase tracking-widest transition hover:border-[#1e5b49] hover:text-[#1e5b49] focus:outline-none focus:ring-2 focus:ring-[#1e5b49] focus:ring-offset-2">{item.label}</Link>
          ))}
        </nav>
      </main>
      <Footer />
    </div>
  );
}
