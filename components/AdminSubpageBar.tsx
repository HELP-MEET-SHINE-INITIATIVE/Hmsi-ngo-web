import Link from 'next/link';
import { ArrowLeft, Crown, LayoutDashboard } from 'lucide-react';

type AdminSubpageBarProps = {
  section: string;
  parent?: { label: string; href: string };
};

export default function AdminSubpageBar({ section, parent }: AdminSubpageBarProps) {
  return (
    <div className="sticky top-0 z-30 border-b border-[#243830] bg-[#13201b] text-white">
      <div className="mx-auto flex min-h-14 max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-2.5 text-sm">
          <Link
            href="/hmsi-control"
            className="inline-flex shrink-0 items-center gap-2 font-black tracking-tight text-white transition hover:text-[#e1ad45]"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#e1ad45] text-xs font-black text-[#13201b]">
              H
            </span>
            <span className="hidden sm:inline">HMSI Control</span>
          </Link>
          <span className="text-white/30" aria-hidden="true">/</span>
          {parent && (
            <>
              <Link
                href={parent.href}
                className="truncate text-xs font-bold text-white/75 transition hover:text-white"
              >
                {parent.label}
              </Link>
              <span className="text-white/30" aria-hidden="true">/</span>
            </>
          )}
          <span className="truncate text-xs font-black uppercase tracking-wider text-[#e1ad45]">
            {section}
          </span>
        </div>
        <nav aria-label="Admin navigation" className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/presidents-office"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-[11px] font-bold text-white/85 transition hover:border-white/35 hover:bg-white/10"
          >
            <Crown size={13} className="text-[#e1ad45]" />
            <span className="hidden md:inline">President’s Office</span>
            <span className="md:hidden">Office</span>
          </Link>
          <Link
            href="/hmsi-control"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1e5b49] px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-[#26705a]"
          >
            <ArrowLeft size={13} className="sm:hidden" />
            <LayoutDashboard size={13} className="hidden sm:inline" />
            <span>Control center</span>
          </Link>
        </nav>
      </div>
    </div>
  );
}
