'use client';

import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, Calendar, ImageOff, Newspaper } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { PublicNewsArticle as NewsArticle } from '../lib/publicContent';

export default function NewsPageContent({ initialArticles }: { initialArticles?: NewsArticle[] }) {
  const [articles, setArticles] = useState<NewsArticle[]>(initialArticles || []);
  const [isLoading, setIsLoading] = useState(!initialArticles);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/news?scope=public', { cache: 'no-store' })
      .then(async (response) => {
        const rawBody = await response.text();
        let result: { articles?: NewsArticle[]; error?: string } = {};
        if (rawBody.trim()) {
          try {
            result = JSON.parse(rawBody) as { articles?: NewsArticle[]; error?: string };
          } catch {
            throw new Error('News is temporarily unavailable.');
          }
        }
        if (!response.ok) throw new Error(result.error || 'News is temporarily unavailable.');
        setArticles(Array.isArray(result.articles) ? result.articles : []);
      })
      .catch(() => setError('News is temporarily unavailable.'))
      .finally(() => setIsLoading(false));
  }, []);

  return <main className="min-h-screen bg-[#f6f4ef] text-[#17221e]">
    <section className="bg-[#17221e] px-6 py-20 text-white sm:py-28"><div className="mx-auto max-w-7xl"><p className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-[0.22em] text-[#e1ad45]"><Newspaper size={15} aria-hidden="true" /> HMSI newsroom</p><h1 className="mt-5 max-w-4xl text-5xl font-black leading-[0.98] tracking-[-0.05em] max-[22.5rem]:text-4xl sm:text-7xl">News from the work, the people, and the communities.</h1><p className="mt-7 max-w-2xl text-lg leading-8 text-white/75">Read published HMSI updates, field reports, community information, and opportunities to learn about the organization’s programmes.</p></div></section>
    <section className="mx-auto max-w-7xl px-6 py-16 sm:py-24">{isLoading ? <div className="rounded-3xl bg-white p-12 text-center text-[#66716a]">Loading HMSI news…</div> : error && articles.length === 0 ? <div className="rounded-3xl border border-red-100 bg-red-50 p-6 text-sm text-red-700" role="alert">{error}</div> : articles.length === 0 ? <div className="rounded-3xl border border-dashed border-[#d9d6ce] bg-white p-12 text-center text-[#66716a]">No published news yet. Check back soon for the latest HMSI updates.</div> : <div className="grid gap-7 md:grid-cols-2 lg:grid-cols-3">{articles.map((article, index) => <Link key={article.id} href={`/news/${article.id}`} className={`group overflow-hidden rounded-3xl border border-[#d9d6ce] bg-white shadow-sm transition hover:-translate-y-1 hover:border-[#1e5b49] hover:shadow-xl focus:outline-none focus:ring-2 focus:ring-[#1e5b49] focus:ring-offset-4 ${index === 0 ? 'md:col-span-2 lg:col-span-2' : ''}`}><div className="relative h-60 overflow-hidden bg-[#17221e] sm:h-64">{article.image_url ? <Image src={article.image_url} alt={`Main image for ${article.headline}`} fill sizes="(max-width: 768px) 100vw, 50vw" className="object-cover transition duration-700 group-hover:scale-105" /> : <div className="flex h-full items-center justify-center bg-[#264c40] text-white/70"><ImageOff size={42} aria-hidden="true" /></div>}<div className="absolute inset-0 bg-gradient-to-t from-[#17221e]/65 via-transparent to-transparent" /><span className="absolute left-5 top-5 rounded-full bg-[#e1ad45] px-3 py-1.5 text-[10px] font-black uppercase tracking-widest text-[#17221e]">{article.category}</span><span className="absolute bottom-5 left-5 inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-white/90"><ImagePlusLabel /> Primary image</span></div><div className="p-6 sm:p-7"><div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-[#66716a]"><Calendar size={13} aria-hidden="true" /> {new Date(article.published_at || article.created_at).toLocaleDateString('en-NG', { timeZone: 'Africa/Lagos' })}</div><h2 className="wrap-anywhere mt-3 text-2xl font-black leading-tight transition-colors group-hover:text-[#1e5b49] sm:text-3xl">{article.headline}</h2><p className="wrap-anywhere mt-3 text-sm leading-6 text-[#66716a]">{article.summary}</p><span className="mt-6 inline-flex items-center gap-2 text-xs font-black uppercase tracking-widest text-[#1e5b49]">Read the full update <ArrowRight size={15} aria-hidden="true" /></span></div></Link>)}</div>}</section>
  </main>;
}

function ImagePlusLabel() {
  return <span className="h-1.5 w-1.5 rounded-full bg-[#e1ad45]" aria-hidden="true" />;
}
