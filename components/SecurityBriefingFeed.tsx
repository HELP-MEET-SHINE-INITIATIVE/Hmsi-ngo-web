'use client';

import Link from 'next/link';
import { ArrowRight, CalendarDays, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { PublicNewsArticle } from '../lib/publicContent';
import { isSecurityBriefingCategory, SECURITY_BRIEFING_QUERY } from '../lib/securityBriefing';

type Briefing = Pick<PublicNewsArticle, 'id' | 'headline' | 'summary' | 'category' | 'published_at' | 'created_at'>;
const REFRESH_MS = 60 * 1000;

function briefingDate(article: Briefing) {
  const value = article.published_at || article.created_at;
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function PublishedDate({ article }: { article: Briefing }) {
  const date = briefingDate(article);
  if (!date) return null;
  return <span className="inline-flex items-center gap-1.5"><CalendarDays size={13} aria-hidden="true" /><time dateTime={date.toISOString()}>{date.toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Lagos' })}</time></span>;
}

export default function SecurityBriefingFeed({ variant = 'homepage', initialArticles }: { variant?: 'homepage' | 'page'; initialArticles?: Briefing[] }) {
  const [articles, setArticles] = useState<Briefing[]>(initialArticles || []);
  const [loading, setLoading] = useState(initialArticles === undefined);
  const [error, setError] = useState(false);
  const homepage = variant === 'homepage';

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const load = async () => {
      try {
        const response = await fetch(`/api/news?scope=public&category=${SECURITY_BRIEFING_QUERY}&limit=${homepage ? 1 : 20}`, { cache: 'no-store', signal: controller.signal });
        const result = await response.json();
        if (!response.ok || !Array.isArray(result.articles)) throw new Error('Security briefings are temporarily unavailable.');
        if (result.setupRequired) {
          if (active) setError(false);
          return;
        }
        const published = (result.articles as Briefing[]).filter((article) => article && isSecurityBriefingCategory(article.category));
        if (active) {
          setArticles(published);
          setError(false);
        }
      } catch {
        if (active && !controller.signal.aborted) setError(true);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    const timer = homepage ? window.setInterval(load, REFRESH_MS) : undefined;
    return () => {
      active = false;
      controller.abort();
      if (timer !== undefined) window.clearInterval(timer);
    };
  }, [homepage]);

  const latest = articles[0];
  const emptyMessage = loading ? 'Published security updates will appear here when available.' : error ? 'Security briefings are temporarily unavailable. Please check back soon.' : 'No published security briefings are available right now. Check back for updates.';

  if (homepage) {
    return <section id="security-briefing" aria-labelledby="homepage-security-briefing" className="scroll-mt-6 border-b border-[#d9d6ce] bg-[#e9f0e9]">
      <div className="mx-auto grid max-w-[1440px] gap-5 px-5 py-7 sm:px-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)_auto] lg:items-center lg:gap-8 lg:px-12">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#1e5b49] text-white"><ShieldCheck size={23} aria-hidden="true" /></span>
          <div><p className="text-[10px] font-black uppercase tracking-[0.18em] text-[#1e5b49]">Public safety updates</p><h2 id="homepage-security-briefing" className="mt-1 text-xl font-black tracking-tight text-[#17221e] sm:text-2xl">Security Briefing</h2></div>
        </div>
        <div className="min-h-12 min-w-0" aria-live="polite">
          {latest ? <Link href={`/news/${latest.id}`} className="group block rounded-lg text-sm font-bold text-[#17221e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1e5b49] focus-visible:ring-offset-4 focus-visible:ring-offset-[#e9f0e9]">
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-black uppercase tracking-widest text-[#1e5b49]"><span>Latest published briefing</span><PublishedDate article={latest} /></span>
            <span className="wrap-anywhere mt-1 line-clamp-2 block group-hover:underline">{latest.headline}</span>
          </Link> : <p className="text-sm leading-6 text-[#52645a]">{emptyMessage}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 lg:flex-col lg:items-start">
          <Link href="/security-briefing" className="group inline-flex min-h-11 w-fit items-center gap-2 whitespace-nowrap rounded-full bg-[#17221e] px-5 py-3 text-xs font-black uppercase tracking-widest text-white transition hover:bg-[#1e5b49] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1e5b49] focus-visible:ring-offset-4 focus-visible:ring-offset-[#e9f0e9]">View all briefings <ArrowRight size={15} aria-hidden="true" className="transition-transform group-hover:translate-x-1" /></Link>
          <Link href="/briefings/nigeria-2026" className="group inline-flex min-h-11 w-fit items-center gap-2 whitespace-nowrap rounded-full border border-[#1e5b49] px-5 py-3 text-xs font-black uppercase tracking-widest text-[#1e5b49] transition hover:bg-[#1e5b49] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1e5b49] focus-visible:ring-offset-4 focus-visible:ring-offset-[#e9f0e9]">Nigeria 2026 Briefing <ArrowRight size={15} aria-hidden="true" className="transition-transform group-hover:translate-x-1" /></Link>
        </div>
      </div>
    </section>;
  }

  return <div id="published-briefings" className="scroll-mt-24">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div><p className="text-xs font-black uppercase tracking-[0.22em] text-[#b56b3b]">Public newsroom</p><h2 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">Published briefings</h2></div>
      <Link href="/news" className="inline-flex w-fit items-center gap-2 rounded-lg text-sm font-bold text-[#1e5b49] underline decoration-[#1e5b49]/40 underline-offset-4 hover:decoration-[#1e5b49] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1e5b49] focus-visible:ring-offset-4">Browse all HMSI news <ArrowRight size={15} aria-hidden="true" /></Link>
    </div>
    {articles.length ? <>
      <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">{articles.map((article) => <article key={article.id} className="flex min-w-0 flex-col rounded-3xl border border-[#d9d6ce] bg-white p-6 sm:p-7">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[10px] font-black uppercase tracking-widest text-[#1e5b49]"><span className="rounded-full bg-[#e9f0e9] px-3 py-1.5">{article.category}</span><PublishedDate article={article} /></div>
        <h3 className="wrap-anywhere mt-5 text-2xl font-black leading-tight"><Link href={`/news/${article.id}`} className="rounded-sm hover:text-[#1e5b49] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1e5b49] focus-visible:ring-offset-4">{article.headline}</Link></h3>
        <p className="wrap-anywhere mt-3 text-sm leading-6 text-[#66716a]">{article.summary}</p>
        <Link href={`/news/${article.id}`} aria-label={`Read briefing: ${article.headline}`} className="mt-6 inline-flex w-fit items-center gap-2 rounded-lg text-xs font-black uppercase tracking-widest text-[#1e5b49] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1e5b49] focus-visible:ring-offset-4">Read briefing <ArrowRight size={15} aria-hidden="true" /></Link>
      </article>)}</div>
      {error && <p className="mt-5 text-sm text-[#66716a]" role="status">Could not refresh the briefings. The published updates shown above remain available.</p>}
    </> : <p className="mt-8 rounded-3xl border border-dashed border-[#d9d6ce] bg-white p-7 text-sm leading-6 text-[#66716a] sm:p-9" role={error ? 'status' : undefined} aria-live="polite">{emptyMessage}</p>}
  </div>;
}
