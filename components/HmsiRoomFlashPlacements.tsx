'use client';

import { ArrowRight, BellRing, Megaphone } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

// Rooms show sponsored placements only. Opportunities, fundraising, news, and field updates are not shown here.
type Placement = { id: string; label: string; title: string; description: string; href: string; external?: boolean };

const REFRESH_MS = 45_000;
const ROTATION_MS = 12_000;

async function readJson(path: string) {
  const response = await fetch(path, { cache: 'no-store' });
  if (!response.ok) return {};
  return response.json();
}

export default function HmsiRoomFlashPlacements() {
  const [placements, setPlacements] = useState<Placement[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);

  const load = useCallback(async () => {
    const sponsorResult = await readJson('/api/sponsorships');
    const sponsors: Placement[] = (sponsorResult.sponsorships || []).map((item: any) => ({
      id: `sponsor-${item.id}`,
      label: `Sponsored placement · ${item.organisation_name || 'Partner'}`,
      title: item.title,
      description: item.description,
      href: item.target_url,
      external: true,
    }));
    setPlacements(sponsors);
  }, []);

  useEffect(() => { load().catch(() => undefined); const timer = window.setInterval(() => { load().catch(() => undefined); }, REFRESH_MS); return () => window.clearInterval(timer); }, [load]);
  useEffect(() => { setActiveIndex((current) => placements.length ? current % placements.length : 0); if (placements.length < 2) return; const timer = window.setInterval(() => setActiveIndex((current) => (current + 1) % placements.length), ROTATION_MS); return () => window.clearInterval(timer); }, [placements.length]);

  if (!placements.length) return null;
  const item = placements[activeIndex] || placements[0];
  const content = <><div className="flex min-w-0 items-start gap-3"><div className="mt-1 shrink-0 rounded-full bg-white/15 p-2"><Megaphone size={16} aria-hidden="true" /></div><div className="min-w-0"><p className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.18em] text-white/75"><BellRing size={12} aria-hidden="true" /> {item.label}</p><p className="mt-1 truncate text-base font-black sm:text-lg" aria-live="polite">{item.title}</p><p className="mt-1 line-clamp-2 text-xs leading-5 text-white/80 sm:text-sm">{item.description}</p></div></div><span className="inline-flex shrink-0 items-center gap-2 rounded-full bg-white px-4 py-2 text-[10px] font-black uppercase tracking-widest text-[#17221e]">View <ArrowRight size={14} /></span></>;
  return <section aria-label="HMSI sponsored room placements" className="bg-[#7a5b16] text-white"><div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-5 py-4 sm:px-8 lg:px-12"><a href={item.href} target="_blank" rel="noopener noreferrer sponsored" className="flex min-w-0 flex-1 items-center justify-between gap-4 focus:outline-none focus:ring-2 focus:ring-[#e1ad45]">{content}</a></div></section>;
}
