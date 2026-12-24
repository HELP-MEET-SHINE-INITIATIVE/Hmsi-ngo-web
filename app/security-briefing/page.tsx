import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import Footer from '../../components/Footer';
import JsonLd from '../../components/JsonLd';
import SecurityBriefingFeed from '../../components/SecurityBriefingFeed';
import { getPublishedSecurityBriefings, orUndefined } from '../../lib/publicContent';
import { breadcrumbSchema, pageMetadata } from '../../lib/seo';

export const revalidate = 60;

export const metadata: Metadata = pageMetadata({
  title: 'Security Briefing',
  description: 'Read published security briefings and public safety information from Help Meet Shine Initiative, with links to safeguarding and general news.',
  path: '/security-briefing',
});

export default async function SecurityBriefingPage() {
  const articles = await orUndefined(getPublishedSecurityBriefings());

  return <div className="min-h-screen bg-[#f6f4ef] text-[#17221e]">
    <JsonLd data={breadcrumbSchema({ name: 'Security Briefing', path: '/security-briefing' })} />
    <main>
      <section className="bg-[#17221e] px-5 py-16 text-white sm:px-8 sm:py-24 lg:px-12">
        <div className="mx-auto max-w-[1200px]">
          <Link href="/" className="inline-flex items-center gap-2 rounded-lg text-sm font-bold text-white/75 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e1ad45] focus-visible:ring-offset-4 focus-visible:ring-offset-[#17221e]">Back to homepage <ArrowRight size={16} aria-hidden="true" /></Link>
          <p className="mt-12 inline-flex items-center gap-2 text-xs font-black uppercase tracking-[0.22em] text-[#e1ad45]"><ShieldCheck size={18} aria-hidden="true" /> Public safety updates</p>
          <h1 className="mt-5 max-w-4xl text-5xl font-black leading-[0.98] tracking-[-0.05em] max-[22.5rem]:text-4xl sm:text-7xl">Security Briefing</h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-white/75">Read public security updates published by HMSI. Check dates and sources before acting, and avoid sharing unverified reports or personal details.</p>
          <a href="#published-briefings" className="mt-8 inline-flex items-center gap-2 rounded-full bg-[#e1ad45] px-6 py-3 text-xs font-black uppercase tracking-widest text-[#17221e] transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-4 focus-visible:ring-offset-[#17221e]">View published briefings <ArrowRight size={15} aria-hidden="true" /></a>
        </div>
      </section>
      <section className="mx-auto max-w-[1200px] px-5 py-12 sm:px-8 sm:py-20 lg:px-12">
        <SecurityBriefingFeed variant="page" initialArticles={articles} />
        <aside aria-labelledby="security-briefing-safety" className="mt-12 rounded-3xl border border-[#e1ad45]/50 bg-[#fff7df] p-6 sm:p-9">
          <h2 id="security-briefing-safety" className="text-xl font-black text-[#17221e]">If someone is in immediate danger</h2>
          <p className="mt-3 max-w-3xl text-sm leading-7 text-[#5b4a22]">This page is not an emergency service. Contact local emergency services or an appropriate professional authority first. For safeguarding concerns involving HMSI activity, use the private reporting information on our safeguarding page.</p>
          <Link href="/safeguarding" className="mt-5 inline-flex items-center gap-2 rounded-lg text-sm font-black text-[#1e5b49] underline decoration-[#1e5b49]/40 underline-offset-4 hover:decoration-[#1e5b49] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1e5b49] focus-visible:ring-offset-4">Read HMSI safeguarding guidance <ArrowRight size={15} aria-hidden="true" /></Link>
        </aside>
      </section>
    </main>
    <Footer />
  </div>;
}
