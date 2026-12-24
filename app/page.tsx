"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import Footer from "../components/Footer";
import { SiteHeader } from "../components/Navbar";
import FundraiserCard from "../components/FundraiserCard";
import type { Fundraiser } from "../lib/fundraisers";
import OpportunityFlash from "../components/OpportunityFlash";
import HomepageVolunteerOpportunities from "../components/HomepageVolunteerOpportunities";
import NewsFlash from "../components/NewsFlash";
import FundraiserFlash from "../components/FundraiserFlash";
import FieldStoryFlash from "../components/FieldStoryFlash";
import HomepageFeaturedStoryCard from "../components/HomepageFeaturedStoryCard";
import HomepageFieldStoryFeed from "../components/HomepageFieldStoryFeed";
import HomepageHelpCta from "../components/HomepageHelpCta";
import SecurityBriefingFeed from "../components/SecurityBriefingFeed";
import FundraisingGrowthHub from "../components/FundraisingGrowthHub";
import MicroDonationFastTrack from "../components/MicroDonationFastTrack";
import RecentSupportersTicker from "../components/RecentSupportersTicker";
import VolunteerPublisherBanner from "../components/VolunteerPublisherBanner";
import AwardRecognition from "../components/AwardRecognition";
import KeepHashTargetInView from "../components/KeepHashTargetInView";
import { LAUNCH_CAMPAIGN_ID } from "../lib/launchSeed";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronRight,
  Globe2,
  HeartHandshake,
  Mail,
  Play,
  ShieldCheck,
  Sparkles,
  Users,
  HelpCircle,
  Info,
  CheckCircle2,
  Globe
} from "lucide-react";

const waysToHelp = [
  {
    icon: HeartHandshake,
    number: "01",
    title: "Donate to HMSI",
    text: "Donate to HMSI’s stated humanitarian and community programmes.",
    href: "/donate",
  },
  {
    icon: Users,
    number: "02",
    title: "Volunteer with HMSI",
    text: "Review current volunteer roles and submit an application.",
    href: "/volunteer",
  },
  {
    icon: Globe2,
    number: "03",
    title: "Partnership enquiries",
    text: "Contact HMSI about a defined programme or institutional partnership.",
    href: "/partnerships",
  },
  {
    icon: Sparkles,
    number: "04",
    title:       "Share HMSI information",
    text:       "Help more people find information about HMSI programmes.",
    href: "/contact",
  },
];

const storyCards = [
  {
    quote:
      "The support did not stop at a food package. We were listened to, respected and given a path forward.",
    name: "Amina, community member",
    place: "Northern Nigeria",
    image: "/images/outreach-4.png",
  },
  {
    quote:
      "I came to volunteer for one weekend. I stayed because I saw how much changes when people work side by side.",
    name: "Daniel, HMSI volunteer",
    place: "Lagos, Nigeria",
    image: "/images/outreach-7.png",
  },
];

function ImpactCounter({ target, suffix = "" }: { target: number; suffix?: string }) {
  // Start at the real figure so the page's own HTML, which search engines read, does not say 0.
  const [value, setValue] = useState(target);

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion) return;

    let current = 0;
    const step = Math.max(1, Math.ceil(target / 36));
    const timer = window.setInterval(() => {
      current = Math.min(target, current + step);
      setValue(current);
      if (current >= target) window.clearInterval(timer);
    }, 32);

    return () => window.clearInterval(timer);
  }, [target]);

  return (
    <span>
      {target < 10000 ? value : value.toLocaleString('en-NG')}
      {suffix}
    </span>
  );
}

export default function Home() {
  const [subscribed, setSubscribed] = useState(false);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterError, setNewsletterError] = useState('');
  const [newsletterBusy, setNewsletterBusy] = useState(false);
  const [approvedFundraisers, setApprovedFundraisers] = useState<Fundraiser[]>([]);

  useEffect(() => {
    let isMounted = true;
    fetch('/api/fundraisers', { cache: 'no-store' })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Fundraisers are temporarily unavailable.');
        if (isMounted) setApprovedFundraisers(result.fundraisers || []);
      })
      .catch(() => undefined);
    return () => {
      isMounted = false;
    };
  }, []);

  const topImpactFundraisers = [...approvedFundraisers]
    .sort((first, second) => second.raisedAmount - first.raisedAmount || new Date(second.createdAt).getTime() - new Date(first.createdAt).getTime())
    .slice(0, 3);
  const launchCampaign = approvedFundraisers.find((fundraiser) => fundraiser.id === LAUNCH_CAMPAIGN_ID);

  const handleNewsletterSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setNewsletterBusy(true);
    setNewsletterError('');
    try {
      const response = await fetch('/api/newsletter/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: newsletterEmail }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Newsletter signup is temporarily unavailable.');
      setSubscribed(true);
      setNewsletterEmail('');
    } catch (error) {
      setNewsletterError(error instanceof Error ? error.message : 'Newsletter signup is temporarily unavailable.');
    } finally {
      setNewsletterBusy(false);
    }
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    'itemListElement': [
      {
        '@type': 'ListItem',
        'position': 1,
        'name': 'Home',
        'item': 'https://www.hmsi.org.ng',
      },
    ],
  };

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    'mainEntity': [
      {
        '@type': 'Question',
        'name': 'How do I get financial help from HMSI?',
        'acceptedAnswer': {
          '@type': 'Answer',
          'text': 'You can get help by clicking the "Get Help Now" button and submitting a fundraiser request. Our team will verify your request and once approved, it will be live for donors to support.',
        },
      },
      {
        '@type': 'Question',
        'name': 'Is it free to post a help request?',
        'acceptedAnswer': {
          '@type': 'Answer',
          'text': 'Yes, HMSI is a non-profit platform. We do not charge any fees for posting help requests or receiving donations.',
        },
      },
      {
        '@type': 'Question',
        'name': 'How are donations processed?',
        'acceptedAnswer': {
          '@type': 'Answer',
          'text': 'All donations are processed securely through Paystack. Funds are then disbursed directly to the verified cause or service provider (e.g., hospital for medical bills).',
        },
      },
    ],
  };

  return (
    <main className="min-h-screen bg-[#f6f4ef] text-[#17221e] selection:bg-[#e1ad45] selection:text-[#17221e]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-[#17221e] focus:px-5 focus:py-3 focus:text-sm focus:font-bold focus:text-white"
      >
        Skip to content
      </a>

      <SiteHeader tone="overlay" />
      <KeepHashTargetInView />

      <section className="relative isolate min-h-[720px] overflow-hidden bg-[#17221e] text-white lg:min-h-[790px]">
        <Image
          src="/images/outreach-1.png"
          alt="HMSI volunteers delivering support in a local community"
          fill
          priority
          sizes="100vw"
          className="h-full w-full object-cover object-center opacity-65"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#17221e] via-[#17221e]/75 to-[#17221e]/10" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#17221e] via-transparent to-[#17221e]/30" />
        <div className="relative mx-auto flex min-h-[720px] max-w-[1440px] items-end px-5 pb-16 pt-36 sm:px-8 lg:min-h-[790px] lg:px-12 lg:pb-24 short-desktop:pt-28">
          <div className="@container w-full max-w-3xl">
            <div className="mb-6 flex flex-wrap items-center gap-x-5 gap-y-3">
              <p className="flex items-center gap-3 text-xs font-black uppercase tracking-[0.25em] text-[#e1ad45]">
                <span className="h-px w-10 bg-[#e1ad45]" /> Humanitarian news & action
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Link href="/security-briefing" className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#e1ad45]/60 px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.12em] text-[#e1ad45] transition hover:border-white hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#17221e]">
                  <ShieldCheck size={14} aria-hidden="true" /> Security Briefing <ArrowRight size={13} aria-hidden="true" />
                </Link>
                <Link href="/briefings/nigeria-2026" className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#e1ad45] bg-[#e1ad45] px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.12em] text-[#17221e] transition hover:border-white hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#17221e]">
                  Nigeria 2026 Briefing <ArrowRight size={13} aria-hidden="true" />
                </Link>
              </div>
            </div>
            {/* Fluid size: follows the column width so "Support community" stays on one line, and is capped by
                screen height so short laptop screens keep the buttons close. */}
            <h1 className="text-balance text-[length:clamp(1.875rem,min(10cqi,10vh),5rem)] font-black leading-[0.98] tracking-[-0.045em]">
              <span className="block">Donate. Volunteer.</span>{' '}
              <span className="block text-[#e1ad45]">Support community programmes.</span>
            </h1>
            <p className="mt-8 max-w-xl text-lg leading-8 text-white/80 sm:text-xl short-desktop:mt-6">
              Help Meet Shine Initiative (HMSI) is a Nigerian nonprofit based in Benin City, Edo State. Our name expresses how we work: we walk alongside people and communities, help their potential become visible, and organize that support as a lasting social-impact initiative. <Link href="/about" className="font-bold text-[#e1ad45] underline decoration-[#e1ad45]/50 underline-offset-4 transition hover:text-white">Learn what HMSI means</Link>.
            </p>
            <div className="mt-10 flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center short-desktop:mt-7">
              <Link href="/donate" className="group inline-flex shrink-0 items-center justify-center gap-3 whitespace-nowrap rounded-full bg-[#e1ad45] px-7 py-4 text-sm font-black uppercase tracking-[0.15em] text-[#17221e] transition hover:bg-white">
                Donate to HMSI <ArrowUpRight size={18} className="transition-transform group-hover:translate-x-1 group-hover:-translate-y-1" />
              </Link>
              <Link href="/fundraise" className="inline-flex shrink-0 items-center justify-center gap-3 whitespace-nowrap rounded-full border border-white/40 px-7 py-4 text-sm font-bold text-white transition hover:border-white hover:bg-white/10">
                Support a verified cause <ArrowRight size={17} />
              </Link>
              <Link href="/volunteer" className="inline-flex shrink-0 items-center justify-center gap-3 whitespace-nowrap rounded-full border border-[#e1ad45]/70 px-7 py-4 text-sm font-bold text-[#e1ad45] transition hover:border-[#e1ad45] hover:bg-[#e1ad45]/10">
                Volunteer with HMSI <Users size={17} />
              </Link>
              <Link href="/school" className="inline-flex shrink-0 items-center justify-center gap-3 whitespace-nowrap rounded-full border border-white/30 px-7 py-4 text-sm font-bold text-white transition hover:border-white hover:bg-white/10">
                Explore HMSI School <ArrowRight size={17} />
              </Link>
            </div>
          </div>

          <div className="absolute bottom-10 right-6 hidden w-72 rounded-2xl border border-white/20 bg-white/10 p-5 backdrop-blur-md xl:block">
            <div className="mb-5 flex items-center justify-between text-[10px] font-black uppercase tracking-[0.2em] text-white/70">
              <span>Field note / 01</span><span className="text-[#e1ad45]">Live</span>
            </div>
                  <p className="text-xl font-bold leading-snug">Published HMSI programme information.</p>
            <div className="mt-5 flex items-center gap-3 text-xs text-white/70">
              <span className="h-2 w-2 rounded-full bg-[#e1ad45]" /> HMSI programme information
            </div>
          </div>
        </div>
      </section>

      <SecurityBriefingFeed />
      <HomepageHelpCta />
      <OpportunityFlash />
      <HomepageVolunteerOpportunities />
      <FundraiserFlash />
      <FundraisingGrowthHub />
      <FieldStoryFlash />
      <NewsFlash />

      <div className="border-b border-[#d9d6ce] bg-[#f6f4ef]">
        <div className="mx-auto grid max-w-[1440px] grid-cols-2 divide-x divide-[#d9d6ce] sm:grid-cols-4">
          {[
            ["2019", "incorporated in Nigeria"],
            ["100+", "HMSI-reported field-team figure"],
            ["SDG 1 & 2", "core development focus"],
            ["Nigeria + Africa", "community service reach"],
          ].map(([value, label]) => (
            <div key={label} className="px-4 py-6 text-center sm:px-8 sm:py-8">
              <p className="text-2xl font-black tracking-tight text-[#1e5b49] sm:text-3xl">{value}</p>
              <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.15em] text-[#6c766f]">{label}</p>
            </div>
          ))}
        </div>
      </div>

      <section id="start-here" aria-labelledby="start-here-heading" className="border-b border-[#d9d6ce] bg-white py-20 sm:py-24">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
          <div className="max-w-3xl">
            <p className="text-xs font-black uppercase tracking-[0.25em] text-[#b56b3b]">Choose your next step</p>
            <h2 id="start-here-heading" className="mt-4 text-4xl font-black tracking-[-0.04em] text-[#17221e] sm:text-6xl">Find the clearest way to help.</h2>
            <p className="mt-5 max-w-2xl text-lg leading-8 text-[#66716a]">Whether you want to donate to NGO work, support a verified person or cause, volunteer your skills, or partner with HMSI, start here.</p>
          </div>
          <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {[
              { href: '/donate', label: 'Donate to NGO work', text: 'Give securely to HMSI’s humanitarian mission across Nigeria and Africa.', action: 'Make a donation' },
              { href: '/fundraise', label: 'Support a verified cause', text: 'Browse fundraising requests and choose a need you want to help solve.', action: 'Browse causes' },
              { href: '/fundraising-growth', label: 'Grow a campaign', text: 'Help an approved HMSI campaign reach donors through responsible outreach.', action: 'Join the growth team' },
              { href: '/volunteer', label: 'Volunteer with HMSI', text: 'Bring your time, skills, and local knowledge to community-led work.', action: 'Become a volunteer' },
            ].map((pathway) => (
              <Link key={pathway.href} href={pathway.href} className="group rounded-[28px] border border-[#d9d6ce] bg-[#f6f4ef] p-7 transition hover:-translate-y-1 hover:border-[#1e5b49] hover:bg-[#e9f0e9] hover:shadow-xl hover:shadow-[#1e5b49]/10">
                <h3 className="text-xl font-black tracking-tight text-[#17221e]">{pathway.label}</h3>
                <p className="mt-3 min-h-[72px] text-sm leading-6 text-[#66716a]">{pathway.text}</p>
                <span className="mt-6 inline-flex items-center gap-2 text-xs font-black uppercase tracking-widest text-[#1e5b49]">{pathway.action} <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" /></span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section id="membership" className="border-b border-[#d9d6ce] bg-[#17221e] py-20 text-white sm:py-24"><div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12"><div className="grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:items-end"><div><p className="text-xs font-black uppercase tracking-[0.22em] text-[#e1ad45]">Why join HMSI</p><h2 className="mt-4 text-4xl font-black tracking-[-0.04em] sm:text-5xl">A practical place to learn, contribute, and connect.</h2><p className="mt-5 max-w-xl text-base leading-7 text-white/70">Approved members can participate in a moderated member room, receive clearly defined tasks when an administrator allocates them, and use HMSI learning and service resources.</p><Link href="/member-apply" className="mt-7 inline-flex items-center gap-2 rounded-full bg-[#e1ad45] px-5 py-3 text-xs font-black uppercase tracking-widest text-[#17221e]">Request membership <ArrowRight size={15} /></Link></div><div className="grid gap-4 sm:grid-cols-2"><div className="rounded-3xl border border-white/15 bg-white/10 p-6"><ShieldCheck className="text-[#e1ad45]" size={22} /><h3 className="mt-4 text-lg font-black">Moderated community</h3><p className="mt-2 text-sm leading-6 text-white/65">Share respectful questions and service ideas in a safer member-only room.</p></div><div className="rounded-3xl border border-white/15 bg-white/10 p-6"><CheckCircle2 className="text-[#e1ad45]" size={22} /><h3 className="mt-4 text-lg font-black">Clear participation</h3><p className="mt-2 text-sm leading-6 text-white/65">See only tasks assigned to you and submit updates for administrator review.</p></div><div className="rounded-3xl border border-white/15 bg-white/10 p-6"><BookOpen className="text-[#e1ad45]" size={22} /><h3 className="mt-4 text-lg font-black">HMSI school access</h3><p className="mt-2 text-sm leading-6 text-white/65">Explore human-rights and humanitarian-service learning pathways.</p></div><div className="rounded-3xl border border-white/15 bg-white/10 p-6"><Users className="text-[#e1ad45]" size={22} /><h3 className="mt-4 text-lg font-black">Role clarity</h3><p className="mt-2 text-sm leading-6 text-white/65">Membership does not guarantee employment, paid work, stipends, or placement.</p></div></div></div></div></section>

      <div id="main-content">
        {/* HOW IT WORKS SECTION */}
        <section className="py-24 px-6 bg-white border-b border-[#d9d6ce]">
          <div className="max-w-7xl mx-auto">
            <div className="text-center mb-20">
              <p className="text-[#b56b3b] text-xs font-black uppercase tracking-[0.25em] mb-4">The Process</p>
              <h2 className="text-4xl md:text-6xl font-black tracking-tight text-[#17221e]">How It Works</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-12">
              {[
                {
                  step: "01",
                  title: "Submit Your Need",
                  desc: "Tell us your story. Whether it's medical bills, education support, or emergency housing, we are here to listen.",
                  icon: Info
                },
                {
                  step: "02",
                  title: "Verification",
                  desc: "Our field team verifies every request to ensure transparency and build trust with our global donor community.",
                  icon: ShieldCheck
                },
                {
                  step: "03",
                  title: "Receive Support",
                  desc: "Once approved, your fundraiser goes live. Donations are collected securely and disbursed directly to solve the problem.",
                  icon: CheckCircle2
                }
              ].map((item, i) => (
                <div key={i} className="relative p-10 rounded-[40px] bg-[#f6f4ef] border border-[#d9d6ce] group hover:border-[#1e5b49] transition-all">
                  <div className="text-6xl font-black text-[#1e5b49]/10 absolute top-8 right-10 group-hover:text-[#1e5b49]/20 transition-colors">{item.step}</div>
                  <item.icon size={40} className="text-[#e1ad45] mb-8" />
                  <h3 className="text-2xl font-black mb-4">{item.title}</h3>
                  <p className="text-[#66716a] leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
            <div className="mt-16 text-center">
              <Link href="/fundraise/create" className="inline-flex items-center gap-2 text-[#1e5b49] font-black uppercase tracking-widest text-sm hover:underline">
                Start your help request today <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        </section>

        <section id="impact" className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12 lg:py-28">
          <div className="grid gap-12 lg:grid-cols-2 lg:items-end">
            <div>
              <p className="mb-4 text-xs font-black uppercase tracking-[0.22em] text-[#b56b3b]">Measurable outcomes</p>
              <h2 className="max-w-xl text-4xl font-black leading-[1.02] tracking-[-0.04em] text-[#17221e] sm:text-6xl">Programme figures reported by HMSI.</h2>
            </div>
            <p className="max-w-xl text-lg leading-8 text-[#66716a] lg:justify-self-end">This section presents figures reported by HMSI. Each figure should be read with its reporting period, methodology, and supporting records.</p>
          </div>
          <div className="mt-16 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {[
              [48000, "+", "HMSI-reported people supported"],
              [12, "+", "active community programmes"],
              [100, "+", "HMSI-reported field team"],
              [2020, "", "award-winning service"],
            ].map(([target, suffix, label]) => (
              <div key={label as string} className="rounded-[40px] border border-[#d9d6ce] bg-white p-10 text-center">
                <p className="text-5xl font-black tracking-[-0.06em] text-[#1e5b49] sm:text-6xl"><ImpactCounter target={target as number} suffix={suffix as string} /></p>
                <p className="mt-4 text-xs font-black uppercase tracking-widest text-[#66716a]">{label as string}</p>
              </div>
            ))}
          </div>
        </section>

        <AwardRecognition />

        {topImpactFundraisers.length > 0 && <section id="top-impact-fundraisers" className="border-y border-[#d9d6ce] bg-[#f6f4ef]">
          <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12 lg:py-24">
            <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
              <div>
                <p className="mb-4 text-xs font-black uppercase tracking-[0.22em] text-[#b56b3b]">Fundraising progress</p>
                <h2 className="text-4xl font-black tracking-[-0.04em] sm:text-6xl">Approved causes with the highest recorded progress.</h2>
                <p className="mt-4 max-w-2xl text-base leading-7 text-[#66716a]">This section lists approved fundraisers ordered by their recorded progress. Review each campaign page before donating.</p>
              </div>
              <Link href="/impact" className="group inline-flex items-center gap-2 text-sm font-black uppercase tracking-[0.13em] text-[#1e5b49]">See top impact causes <ArrowRight size={17} className="transition-transform group-hover:translate-x-1" /></Link>
            </div>
            <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">{topImpactFundraisers.map((fundraiser, index) => <FundraiserCard key={fundraiser.id} fundraiser={fundraiser} rankLabel={`#${index + 1} top raised`} />)}</div>
          </div>
        </section>}


        <MicroDonationFastTrack campaign={launchCampaign} />
        <RecentSupportersTicker />

        <section id="stories" className="border-y border-[#d9d6ce] bg-white">
          <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12 lg:py-28">
            <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
              <div>
                <p className="mb-4 text-xs font-black uppercase tracking-[0.22em] text-[#b56b3b]">HMSI field information</p>
                <h2 className="text-4xl font-black tracking-[-0.04em] sm:text-6xl">Field stories and updates.</h2>
              </div>
              <Link href="/stories" aria-label="Explore all featured field stories" className="group inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-1 py-2 text-sm font-black uppercase tracking-[0.13em] text-[#1e5b49] transition hover:text-[#b56b3b] focus:outline-none focus:ring-2 focus:ring-[#1e5b49] focus:ring-offset-4">Explore field stories <ArrowRight size={17} className="transition-transform group-hover:translate-x-1" /></Link>
            </div>

            <div className="mt-12 grid gap-6 lg:grid-cols-[1.35fr_0.65fr]">
              <HomepageFeaturedStoryCard />

              <HomepageFieldStoryFeed />
            </div>
            <VolunteerPublisherBanner />
          </div>
        </section>

        {/* FAQ SECTION */}
        <section className="py-24 px-6 bg-[#e9f0e9]">
          <div className="max-w-4xl mx-auto">
            <div className="text-center mb-16">
              <p className="text-[#b56b3b] text-xs font-black uppercase tracking-[0.25em] mb-4">Common Questions</p>
              <h2 className="text-4xl md:text-5xl font-black tracking-tight text-[#17221e]">Frequently Asked Questions</h2>
            </div>
            <div className="space-y-6">
              {[
                {
                  q: "How do I get financial help from HMSI?",
                  a: "You can get help by clicking the 'Get Help Now' button and submitting a fundraiser request. Our team will verify your request and once approved, it will be live for donors to support."
                },
                {
                  q: "Is it free to post a help request?",
                  a: "Yes, HMSI is a non-profit platform and does not charge a fee to post a help request. Donations are processed through Paystack and handled according to the verified campaign or programme arrangements shown on the relevant donation page."
                },
                {
                  q: "How are donations processed?",
                  a: "Donations are processed through Paystack and handled according to the verified campaign or programme arrangements shown on the relevant donation page."
                },
                {
                  q: "Can I volunteer for HMSI?",
                  a: "Yes. Visit the Volunteer page to review current roles and submit an application. Applications are reviewed according to HMSI’s published process."
                }
              ].map((faq, i) => (
                <div key={i} className="bg-white p-8 rounded-[32px] border border-[#d9d6ce]">
                  <h3 className="text-lg font-black mb-4 flex items-center gap-3">
                    <HelpCircle size={20} className="text-[#e1ad45]" /> {faq.q}
                  </h3>
                  <p className="text-[#66716a] leading-relaxed pl-8">{faq.a}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="ways-to-help" className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12 lg:py-28">
          <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:items-center">
            <div>
              <p className="mb-5 text-xs font-black uppercase tracking-[0.22em] text-[#b56b3b]">Ways to participate</p>
              <h2 className="text-4xl font-black leading-[1.02] tracking-[-0.04em] text-[#17221e] sm:text-6xl">Ways to participate in HMSI work.</h2>
              <p className="mt-8 max-w-lg text-lg leading-8 text-[#66716a]">Visitors can donate, volunteer, share information, or contact HMSI about a partnership.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {waysToHelp.map((way) => (
                <Link key={way.title} href={way.href} className="group relative overflow-hidden rounded-[32px] border border-[#d9d6ce] bg-white p-8 transition hover:border-[#1e5b49] hover:shadow-xl hover:shadow-[#1e5b49]/5">
                  <div className="mb-6 flex items-center justify-between">
                    <div className="rounded-2xl bg-[#f6f4ef] p-3 text-[#1e5b49] transition group-hover:bg-[#1e5b49] group-hover:text-white">
                      <way.icon size={24} />
                    </div>
                    <span className="text-xs font-black text-[#d9d6ce]">{way.number}</span>
                  </div>
                  <h3 className="text-xl font-black tracking-tight">{way.title}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-[#66716a]">{way.text}</p>
                  <div className="mt-8 flex items-center gap-2 text-xs font-black uppercase tracking-widest text-[#1e5b49]">
                    Learn more <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" />
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-[#17221e] py-20 text-white">
          <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
            <div className="flex flex-col items-center justify-between gap-10 rounded-[48px] bg-[#1e5b49] p-10 sm:p-16 lg:flex-row lg:p-20">
              <div className="max-w-xl text-center lg:text-left">
                <h2 className="text-4xl font-black leading-tight tracking-[-0.03em] sm:text-5xl">Receive HMSI programme updates.</h2>
                <p className="mt-6 text-lg text-white/70">Subscribe for published field updates and information about ways to participate.</p>
              </div>
              <div className="w-full max-w-md">
                {subscribed ? (
                  <div className="rounded-3xl bg-white/10 p-8 text-center backdrop-blur-md">
                    <Check className="mx-auto mb-4 text-[#e1ad45]" size={40} />
                    <p className="text-xl font-bold">Thank you for joining us!</p>
                    <p className="mt-2 text-sm text-white/60">You are now part of the HMSI community.</p>
                  </div>
                ) : (
                  <form onSubmit={handleNewsletterSubmit} className="flex flex-col gap-3 sm:flex-row">
                    <input
                      type="email"
                      required
                      value={newsletterEmail}
                      onChange={(event) => setNewsletterEmail(event.target.value)}
                      placeholder="Email address"
                      className="flex-1 rounded-full border border-white/20 bg-white/10 px-6 py-4 text-sm font-medium text-white outline-none backdrop-blur-md transition focus:border-[#e1ad45] focus:bg-white/20"
                    />
                    <button disabled={newsletterBusy} type="submit" className="rounded-full bg-[#e1ad45] px-8 py-4 text-sm font-black uppercase tracking-widest text-[#17221e] transition hover:bg-white disabled:cursor-wait disabled:opacity-60">{newsletterBusy ? 'Joining…' : 'Join'}</button>
                  </form>
                )}
                {newsletterError && <p className="mt-3 text-sm font-bold text-[#ffd2c8]" role="alert">{newsletterError}</p>}
                <p className="mt-4 text-center text-[10px] font-bold uppercase tracking-widest text-white/40 lg:text-left">You can unsubscribe at any time.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12 lg:py-28">
          <div className="mb-16 text-center">
            <p className="mb-4 text-xs font-black uppercase tracking-[0.22em] text-[#b56b3b]">Transparency and accountability</p>
            <h2 className="text-4xl font-black tracking-[-0.04em] sm:text-6xl">Governance and public information.</h2>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { title: "Where the money goes", text: "Donations are processed through Paystack, and campaign pages explain the intended use of funds. HMSI maintains records for responsible stewardship.", icon: ShieldCheck },
              { title: "Evidence-led accountability", text: "Programme reports, budgets, monitoring data and supporting documents are maintained for institutional due diligence; selected materials can be requested.", icon: Mail },
              { title: "Community engagement", text: "HMSI states that it works with local leaders when planning and delivering programmes.", icon: Users },
            ].map((item) => (
              <div key={item.title} className="rounded-[40px] border border-[#d9d6ce] bg-white p-10 text-center">
                <div className="mx-auto mb-8 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#e9f0e9] text-[#1e5b49]">
                  <item.icon size={32} />
                </div>
                <h3 className="text-xl font-black tracking-tight">{item.title}</h3>
                <p className="mt-4 text-sm leading-relaxed text-[#66716a]">{item.text}</p>
              </div>
            ))}
          </div>
          <div className="mt-10 text-center"><Link href="/transparency" className="inline-flex items-center gap-2 rounded-full border border-[#1e5b49] px-4 sm:px-5 py-3 text-xs font-black uppercase tracking-wide sm:tracking-widest text-[#1e5b49] transition hover:bg-[#e9f0e9]">Review governance information <ArrowRight size={15} /></Link></div>
        </section>
      </div>

      <Footer />
    </main>
  );
}
