"use client";

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { ArrowUpRight, ChevronDown, LayoutDashboard, LogOut, Menu, UserRound, X } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { type ReactNode, useEffect, useRef, useState } from 'react';

// Every public destination, grouped so the header never needs more than four navigation items.
const links = [
  {
    title: 'Mission',
    items: [
      { href: '/about', label: 'About us' },
      { href: '/#impact', label: 'Our impact' },
      { href: '/impact', label: 'Top impact' },
      { href: '/news', label: 'News' },
      { href: '/security-briefing', label: 'Security Briefing' },
      { href: '/briefings/nigeria-2026', label: 'Nigeria 2026 Briefing' },
      { href: '/stories', label: 'Field Stories' },
    ],
  },
  {
    title: 'Programmes',
    items: [
      { href: '/projects', label: 'Projects' },
      { href: '/school', label: 'HMSI School' },
      { href: '/fundraise', label: 'Support a cause' },
      { href: '/get-help', label: 'Get help' },
    ],
  },
  {
    title: 'Get Involved',
    items: [
      { href: '/#start-here', label: 'How to help' },
      { href: '/volunteer', label: 'Volunteer' },
      { href: '/member-apply', label: 'Join HMSI' },
      { href: '/worker-apply', label: 'Work with HMSI' },
      { href: '/opportunities', label: 'Opportunities' },
      { href: '/fundraising-growth', label: 'Grow a campaign' },
      { href: '/partnerships', label: 'Partner with us' },
    ],
  },
  {
    title: 'Transparency',
    items: [
      { href: '/transparency', label: 'Transparency' },
      { href: '/safeguarding', label: 'Safeguarding' },
      { href: '/certificates/verify', label: 'Verify certificate' },
      { href: '/privacy', label: 'Privacy notice' },
    ],
  },
];

// Account actions live in one menu, which keeps the desktop header at six items.
const guestLinks = [
  { href: '/login', label: 'Log in' },
  { href: '/signup', label: 'Sign up' },
];
const memberLinks = [{ href: '/dashboard', label: 'Dashboard' }];

function Dropdown({ name, open, onToggle, trigger, triggerLabel, triggerClassName, align = 'left', children }: {
  name: string;
  open: boolean;
  onToggle: () => void;
  trigger: ReactNode;
  triggerLabel?: string;
  triggerClassName: string;
  align?: 'left' | 'right';
  children: ReactNode;
}) {
  const panelId = `nav-menu-${name.toLowerCase().replace(/\s+/g, '-')}`;
  return (
    <div className="relative shrink-0" data-menu={name}>
      <button type="button" className={triggerClassName} aria-label={triggerLabel} aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={onToggle}>
        {trigger}
      </button>
      {open && (
        <ul id={panelId} className={`absolute top-full z-10 mt-2 w-56 rounded-2xl border border-[#d9d6ce] bg-white p-2 text-[#17221e] shadow-xl ${align === 'right' ? 'right-0' : 'left-0'}`}>
          {children}
        </ul>
      )}
    </div>
  );
}

// `overlay` sits transparently on the homepage hero; `solid` is the sticky header used everywhere else.
export function SiteHeader({ tone = 'solid' }: { tone?: 'solid' | 'overlay' }) {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  // Only one dropdown or the drawer can be open at a time.
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const headerRef = useRef<HTMLElement>(null);
  const overlay = tone === 'overlay';
  const drawerOpen = openMenu === 'drawer';

  useEffect(() => {
    setOpenMenu(null);
  }, [pathname]);

  useEffect(() => {
    if (!openMenu) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      headerRef.current?.querySelector<HTMLButtonElement>('button[aria-expanded="true"]')?.focus();
      setOpenMenu(null);
    };
    const closeWhenOutside = (event: Event) => {
      const parts = headerRef.current?.querySelectorAll(`[data-menu="${openMenu}"]`);
      if (!Array.from(parts ?? []).some((part) => part.contains(event.target as Node))) setOpenMenu(null);
    };
    document.addEventListener('keydown', closeOnEscape);
    document.addEventListener('pointerdown', closeWhenOutside);
    document.addEventListener('focusin', closeWhenOutside);
    return () => {
      document.removeEventListener('keydown', closeOnEscape);
      document.removeEventListener('pointerdown', closeWhenOutside);
      document.removeEventListener('focusin', closeWhenOutside);
    };
  }, [openMenu]);

  const toggle = (name: string) => setOpenMenu((current) => (current === name ? null : name));
  const close = () => setOpenMenu(null);
  const ring = `focus-visible:outline-none focus-visible:ring-2 ${overlay ? 'focus-visible:ring-white' : 'focus-visible:ring-[#1e5b49]'}`;
  const hover = overlay ? 'hover:bg-white/10' : 'hover:bg-[#e9f0e9]';
  const pill = `shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 py-3 text-xs font-black uppercase tracking-[0.13em] transition ${ring}`;

  const menuLink = (link: { href: string; label: string }, className = 'px-4') => (
    <li key={link.href}>
      <Link href={link.href} aria-current={pathname === link.href ? 'page' : undefined} onClick={close} className={`block min-h-11 whitespace-nowrap rounded-xl py-2.5 text-sm font-bold transition-colors hover:bg-[#e9f0e9] hover:text-[#1e5b49] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1e5b49] aria-[current=page]:text-[#1e5b49] ${className}`}>
        {link.label}
      </Link>
    </li>
  );

  return (
    <header
      ref={headerRef}
      // While the drawer is open it sits above the cookie banner, so its last links stay reachable.
      className={`${drawerOpen ? 'z-[90] flex max-h-dvh flex-col' : 'z-50'} border-b ${overlay ? `absolute inset-x-0 top-0 border-white/15 text-white ${drawerOpen ? 'bg-[#17221e]' : ''}` : 'sticky top-0 border-[#d9d6ce] bg-[#f6f4ef]/95 text-[#17221e] backdrop-blur-xl'}`}
    >
      <div className={`mx-auto flex w-full max-w-[1440px] shrink-0 flex-wrap items-center justify-between gap-3 px-5 sm:px-8 lg:px-12 ${overlay ? 'py-5' : 'py-4'}`}>
        <Link href="/" className={`group flex shrink-0 items-center gap-3 rounded-xl ${ring}`} aria-label="HMSI home">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#272178] shadow-sm transition-transform duration-200 group-hover:scale-105"><Image src="/logo.png" alt="HMSI logo" width={48} height={48} priority className="h-full w-full object-cover" /></span>
          {overlay ? (
            // The full name is hidden on small desktops, where the menu needs the room.
            <span className="hidden whitespace-nowrap border-l border-white/30 pl-3 text-[11px] font-bold uppercase leading-tight tracking-[0.2em] sm:block desktop:hidden xl:block">
              Help-Meet Shine
              <br />
              Initiative
            </span>
          ) : (
            <span className="hidden text-xs font-black uppercase tracking-[0.18em] min-[360px]:inline">HMSI</span>
          )}
        </Link>

        <nav className="hidden items-center gap-1 desktop:flex xl:gap-3" aria-label="Primary navigation">
          {links.map((group) => (
            <Dropdown
              key={group.title}
              name={group.title}
              open={openMenu === group.title}
              onToggle={() => toggle(group.title)}
              triggerClassName={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3 py-2 text-sm font-bold transition-colors ${hover} ${ring} ${group.items.some((link) => link.href === pathname) ? (overlay ? 'text-[#e1ad45]' : 'text-[#1e5b49]') : ''}`}
              trigger={<>{group.title}<ChevronDown size={15} aria-hidden="true" className={`transition-transform ${openMenu === group.title ? 'rotate-180' : ''}`} /></>}
            >
              {group.items.map((link) => menuLink(link))}
            </Dropdown>
          ))}
        </nav>

        <div className="flex flex-wrap items-center justify-end gap-2 max-desktop:ml-auto sm:gap-3">
          <div className="hidden desktop:block">
            <Dropdown
              name="Account"
              open={openMenu === 'Account'}
              onToggle={() => toggle('Account')}
              triggerClassName={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border p-2.5 text-xs font-black uppercase tracking-[0.13em] transition-colors xl:px-4 ${hover} ${ring} ${overlay ? 'border-white/35' : 'border-[#d9d6ce]'}`}
              trigger={<><UserRound size={19} aria-hidden="true" /><span className="sr-only xl:not-sr-only">Account</span></>}
              align="right"
            >
              {(user ? memberLinks : guestLinks).map((link) => menuLink(link))}
              {user && (
                <li>
                  <button type="button" onClick={() => { close(); logout(); }} className="block w-full whitespace-nowrap rounded-xl px-4 py-2.5 text-left text-sm font-bold text-red-700 transition-colors hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red-700">Log out</button>
                </li>
              )}
            </Dropdown>
          </div>
          <Link href="/donate" className={`inline-flex sm:px-5 ${pill} ${overlay ? 'bg-[#e1ad45] text-[#17221e] shadow-lg shadow-black/10 hover:bg-white' : 'bg-[#17221e] text-white hover:bg-[#1e5b49]'}`}>
            Donate now <ArrowUpRight size={15} aria-hidden="true" className="hidden sm:block" />
          </Link>
          <button
            type="button"
            data-menu="drawer"
            onClick={() => toggle('drawer')}
            className={`shrink-0 rounded-full border p-2.5 transition-colors desktop:hidden ${hover} ${ring} ${overlay ? 'border-white/30' : 'border-transparent'}`}
            aria-label={drawerOpen ? 'Close site menu' : 'Open site menu'}
            aria-expanded={drawerOpen}
            aria-controls={drawerOpen ? 'site-menu' : undefined}
          >
            {drawerOpen ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {drawerOpen && (
        <div id="site-menu" data-menu="drawer" className="min-h-0 overflow-y-auto overscroll-contain border-t border-[#d9d6ce] bg-white text-[#17221e] shadow-xl desktop:hidden">
          <nav className="mx-auto grid max-w-3xl grid-cols-2 gap-x-3 gap-y-6 px-5 py-6 sm:px-8" aria-label="Mobile site navigation">
            {links.map((group) => (
              <div key={group.title}>
                <p className="text-[11px] font-black uppercase tracking-[0.18em] text-[#b56b3b]">{group.title}</p>
                <ul className="mt-2">{group.items.map((link) => menuLink(link, '-mx-2 px-2'))}</ul>
              </div>
            ))}
          </nav>
          <div className="mx-auto flex max-w-3xl flex-wrap gap-3 border-t border-[#d9d6ce] px-5 py-5 sm:px-8">
            {user ? (
              <>
                <Link href="/dashboard" onClick={close} className={`inline-flex ${pill} bg-[#e9f0e9] text-[#1e5b49]`}><LayoutDashboard size={14} aria-hidden="true" /> Dashboard</Link>
                <button type="button" onClick={() => { close(); logout(); }} className={`inline-flex ${pill} border border-red-200 text-red-700`}><LogOut size={14} aria-hidden="true" /> Log out</button>
              </>
            ) : (
              <>
                <Link href="/login" onClick={close} className={`inline-flex ${pill} border border-[#d9d6ce]`}>Log in</Link>
                <Link href="/signup" onClick={close} className={`inline-flex ${pill} bg-[#1e5b49] text-white`}>Sign up</Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

export default function Navbar() {
  const pathname = usePathname();

  // The homepage renders its own overlay header, and the private admin workspace
  // owns its own protected navigation.
  if (pathname === '/' || pathname === '/hmsi-control') return null;

  return <SiteHeader />;
}
