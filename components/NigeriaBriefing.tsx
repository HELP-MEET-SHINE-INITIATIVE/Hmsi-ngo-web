"use client";

import Link from 'next/link';
import { useState } from 'react';
import { Activity, ArrowDown, ArrowRight, ArrowUpRight, BarChart3, Check, ChevronRight, CircleHelp, Compass, ExternalLink, FileText, HeartHandshake, Info, Layers3, MapPin, Rss, ShieldCheck, Sprout, UsersRound } from 'lucide-react';
import mapData from '../lib/nigeriaMapPaths.json';
import { conflictSeries, displacementSeries, foodSeries, governanceDisclaimer, regionById, regionForState, regions, riskTiers, snapshots, sources, type RegionId, type RiskTier } from '../lib/nigeriaBriefing';
import './nigeria-briefing.css';

const [mapX, mapY, mapWidth, mapHeight] = mapData.viewBox;
const [beninX, beninY] = mapData.beninCity;
const heroFocuses = [
  { id: 'risk', label: 'Risk & access', eyebrow: '01 / Security & access', title: 'Understand the operating landscape.', text: 'Explore conflict and access pressures across Nigeria, without treating every state alike.', href: '#risk-map', link: 'Explore the risk map', region: 'north-east' },
  { id: 'food', label: 'Food & displacement', eyebrow: '02 / Humanitarian needs', title: 'See the people behind the figures.', text: 'Compare separate hunger and displacement snapshots, with their dates and sources kept visible.', href: '#data-charts', link: 'Compare the data', region: 'middle-belt' },
  { id: 'edo', label: 'Edo operations', eyebrow: '03 / Local delivery', title: 'Local action starts in Edo.', text: 'Project Feed a Home is HMSI’s direct operational focus, with a clear household activation model.', href: '#feed-a-home', link: 'Explore Project Feed a Home', region: 'edo' },
] as const;

const statIcons = [Activity, Sprout, Layers3, UsersRound];
const statTargets = ['source-conflict', 'source-hunger', 'source-bay', 'source-displacement'];
const statAria = ['221 Conflict Events / 403 Fatalities — HAPI/HDX, December 2026. View source and date.', '34.7M Facing Acute Hunger — ACAPS, June–August 2026. View source and date.', '5.8M in BAY Region — OCHA, June–September 2026. View source and date.'];

function ExternalSource({ source, compact = false }: { source: { name: string; url: string; detail: string }; compact?: boolean }) {
  const external = source.url.startsWith('http');
  return <a className={`nb-source-link${compact ? ' nb-source-link--compact' : ''}`} href={source.url} target={external ? '_blank' : undefined} rel={external ? 'noopener noreferrer' : undefined}><span>{source.name}</span>{external ? <ExternalLink size={14} aria-hidden="true" /> : <ArrowUpRight size={14} aria-hidden="true" />}</a>;
}

function SectionHeading({ index, eyebrow, title, description }: { index: string; eyebrow: string; title: string; description?: string }) {
  return <div className="nb-section-heading"><div><p className="nb-eyebrow"><span>{index}</span> {eyebrow}</p><h2>{title}</h2></div>{description && <p>{description}</p>}</div>;
}

function Hero() {
  const [focus, setFocus] = useState<(typeof heroFocuses)[number]['id']>('risk');
  const current = heroFocuses.find((item) => item.id === focus)!;
  const currentRegion = regionById(current.region);

  return <section className="nb-hero" aria-labelledby="briefing-title">
    <div className="nb-hero-grid" aria-hidden="true" />
    <div className="nb-container nb-hero-inner">
      <div className="nb-hero-copy">
        <div className="nb-hero-kicker"><span><span className="nb-live-dot" /> HUMANITARIAN INTELLIGENCE</span><span className="nb-hero-divider" /> <span>NIGERIA / 2026</span></div>
        <h1 id="briefing-title">Nigeria 2026 <br /><em>Humanitarian</em> <br />Security &amp; Food<br className="nb-title-break" /> Security Briefing<span aria-hidden="true">.</span></h1>
        <p>Understand the risks. See the human impact. Support local action in Edo State.</p>
        <div className="nb-hero-actions"><a href="#risk-map" className="nb-button nb-button--gold">Explore the risk map <ArrowDown size={18} aria-hidden="true" /></a><Link href="/donate?amount=165000" className="nb-button nb-button--outline">Support a household <ArrowUpRight size={18} aria-hidden="true" /></Link></div>
        <div className="nb-hero-note"><ShieldCheck size={18} aria-hidden="true" /><span>Independent snapshots. Transparent sources. Local delivery.</span></div>
      </div>
      <div className="nb-hero-visual">
        <div className="nb-hero-visual-top"><span><Compass size={17} aria-hidden="true" /> NIGERIA / FIELD VIEW</span><span><span className="nb-live-dot" /> 2026 BRIEFING</span></div>
        <div className="nb-hero-map" aria-hidden="true">
          <svg viewBox={`${mapX} ${mapY} ${mapWidth} ${mapHeight}`} focusable="false">
            <defs><pattern id="hero-map-grid" width="34" height="34" patternUnits="userSpaceOnUse"><path d="M 34 0 L 0 0 0 34" fill="none" stroke="#fff" strokeOpacity=".07" strokeWidth="1" /></pattern></defs>
            <rect x="0" y="0" width={mapWidth} height={mapHeight} fill="url(#hero-map-grid)" />
            {mapData.states.map((state) => { const region = regionById(regionForState(state.name)); const active = region.id === currentRegion.id || (focus === 'risk' && region.tier === 'high'); return <path key={state.code} d={state.path} fill={active ? (region.id === 'edo' ? '#2E5B47' : riskTiers[region.tier].color) : '#352d68'} fillOpacity={active ? .85 : .72} stroke="#1B144E" strokeWidth="1.4" strokeLinejoin="round" />; })}
            <circle cx={beninX} cy={beninY} r="17" fill="none" stroke="#F4C64E" strokeWidth="1.5" opacity=".55" /><circle cx={beninX} cy={beninY} r="9" fill="none" stroke="#F4C64E" strokeWidth="2" /><circle cx={beninX} cy={beninY} r="4" fill="#F4C64E" />
            <path d={`M${beninX} ${beninY} L125 491 L58 491`} fill="none" stroke="#F4C64E" strokeWidth="1.4" strokeDasharray="3 3" />
            <text x="55" y="480" fill="#fff" fontSize="13" fontWeight="700">EDO / HMSI HUB</text>
          </svg>
          <span className="nb-hero-map-label"><MapPin size={15} aria-hidden="true" /> Edo State · Benin City</span>
        </div>
        <div className="nb-hero-tabs" role="group" aria-label="Choose a briefing focus">{heroFocuses.map((item) => <button key={item.id} type="button" aria-pressed={focus === item.id} onClick={() => setFocus(item.id)}>{item.label}</button>)}</div>
        <div className="nb-hero-insight" aria-live="polite"><p>{current.eyebrow}</p><h2>{current.title}</h2><p>{current.text}</p><a href={current.href}>{current.link} <ArrowRight size={15} aria-hidden="true" /></a></div>
      </div>
    </div>
    <div className="nb-container nb-hero-bottom"><span>HUMANITARIAN SECURITY <span>/</span> FOOD SECURITY <span>/</span> LOCAL RESPONSE</span><a href="#snapshot">Scroll to the briefing <ArrowDown size={16} aria-hidden="true" /></a></div>
  </section>;
}

function Stats() {
  return <section id="snapshot" className="nb-section nb-stats-section" aria-labelledby="snapshot-title"><div className="nb-container">
    <div className="nb-stats-heading"><div><p className="nb-eyebrow"><span>01</span> THE SNAPSHOT</p><h2 id="snapshot-title">A closer look at the numbers<span>.</span></h2></div><p>Four independent snapshots. Select any card to see the source, date and scope.</p></div>
    <div className="nb-stats-grid">
      {snapshots.slice(0, 3).map((snapshot, index) => { const Icon = statIcons[index]; return <a key={snapshot.id} className={`nb-stat nb-stat--${snapshot.tone}`} href={`#${statTargets[index]}`} aria-label={statAria[index]}>
        <div className="nb-stat-top"><span className="nb-stat-icon"><Icon size={22} strokeWidth={1.8} aria-hidden="true" /></span><ArrowUpRight size={21} aria-hidden="true" /></div>
        <div className="nb-stat-value">{snapshot.value}{snapshot.secondary && <><span>/</span>{snapshot.secondary}</>}</div>
        <p className="nb-stat-label">{index === 0 ? 'Conflict Events / Fatalities' : index === 1 ? 'Facing Acute Hunger' : 'in BAY Region'}</p>
        <p className="nb-stat-source">{snapshot.source}<span>•</span>{snapshot.window}</p><p className="nb-stat-bottom">{snapshot.status}<ChevronRight size={15} aria-hidden="true" /></p>
      </a>; })}
      <a className="nb-stat nb-stat--navy" href="#source-displacement" aria-label="4.7M National IDPs / 2.37M Lake Chad Basin — IOM DTM 2026. View source and date.">
        <div className="nb-stat-top"><span className="nb-stat-icon"><UsersRound size={22} strokeWidth={1.8} aria-hidden="true" /></span><ArrowUpRight size={21} aria-hidden="true" /></div>
        <div className="nb-stat-value nb-stat-value--displacement">4.7M<span>/</span>2.37M</div><p className="nb-stat-label">National IDPs / Lake Chad Basin</p><p className="nb-stat-source">IOM DTM<span>•</span>2026 / separate scopes</p><p className="nb-stat-bottom">Supplied / Nigeria component<ChevronRight size={15} aria-hidden="true" /></p>
      </a>
    </div>
    <p className="nb-disclaimer"><Info size={17} aria-hidden="true" /><span>{governanceDisclaimer}</span></p>
  </div></section>;
}

function RiskMap() {
  const [filter, setFilter] = useState<RiskTier | 'all'>('all');
  const [selected, setSelected] = useState<RegionId>('edo');
  const [hovered, setHovered] = useState<RegionId | null>(null);
  const active = regionById(hovered || selected);
  const isVisible = (id: RegionId) => filter === 'all' || regionById(id).tier === filter;

  const selectFilter = (tier: RiskTier | 'all') => {
    setFilter(tier); setHovered(null);
    if (tier !== 'all' && regionById(selected).tier !== tier) setSelected(regions.find((region) => region.tier === tier)!.id);
  };
  const selectRegion = (id: RegionId) => { if (!isVisible(id)) return; setSelected(id); setHovered(null); };

  return <section id="risk-map" className="nb-section nb-map-section" aria-labelledby="map-title"><div className="nb-container">
    <div className="nb-section-heading"><div><p className="nb-eyebrow"><span>02</span> REGIONAL RISK &amp; ACCESS</p><h2 id="map-title">One country. Different realities<span>.</span></h2></div><p>Hover or select a zone to explore humanitarian impacts, farming and supply-chain effects. These are broad operational groupings, not guarantees of safety.</p></div>
    <div className="nb-map-filters" role="group" aria-label="Filter risk zones"><button type="button" className={filter === 'all' ? 'nb-filter nb-filter--active' : 'nb-filter'} aria-pressed={filter === 'all'} onClick={() => selectFilter('all')}><Layers3 size={16} aria-hidden="true" />All Zones</button>{(Object.entries(riskTiers) as [RiskTier, typeof riskTiers[RiskTier]][]).map(([key, tier]) => <button key={key} type="button" className={filter === key ? 'nb-filter nb-filter--active' : 'nb-filter'} aria-pressed={filter === key} onClick={() => selectFilter(key)}><span className="nb-filter-dot" style={{ background: tier.color }} />{tier.filter}</button>)}</div>
    <div className="nb-map-card">
      <div className="nb-map-canvas"><div className="nb-map-canvas-top"><div><MapPin size={18} aria-hidden="true" /><span>NIGERIA / 36 STATES + FCT</span></div><span>STATE BOUNDARIES / INTERACTIVE</span></div>
        <svg className="nb-map-svg" viewBox={`${mapX} ${mapY} ${mapWidth} ${mapHeight}`} aria-label="Interactive Nigeria map; choose a zone below for accessible controls" role="group" onMouseLeave={() => setHovered(null)}>
          <defs><pattern id="nigeria-map-grid" width="34" height="34" patternUnits="userSpaceOnUse"><path d="M 34 0 L 0 0 0 34" fill="none" stroke="#1b144e" strokeOpacity=".065" strokeWidth="1" /></pattern></defs>
          <rect x="0" y="0" width={mapWidth} height={mapHeight} fill="url(#nigeria-map-grid)" />
          {mapData.states.map((state) => { const region = regionById(regionForState(state.name)); const visible = isVisible(region.id); const isActive = active.id === region.id; return <path key={state.code} d={state.path} fill={riskTiers[region.tier].color} fillOpacity={!visible ? .10 : isActive ? 1 : region.tier === 'high' ? .72 : .78} stroke={isActive ? '#1B144E' : '#fff'} strokeWidth={isActive ? 2.2 : 1.05} strokeLinejoin="round" className={visible ? 'nb-map-state' : 'nb-map-state nb-map-state--dim'} aria-label={`${state.name}: ${region.name}, ${riskTiers[region.tier].label}`} aria-disabled={!visible} role="button" tabIndex={-1} onMouseEnter={() => visible && setHovered(region.id)} onClick={() => selectRegion(region.id)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); selectRegion(region.id); } }}><title>{`${state.name} — ${region.name}`}</title></path>; })}
          <g aria-hidden="true" pointerEvents="none">{regions.map((region) => { const [x, y] = region.label; const visible = isVisible(region.id); const isActive = active.id === region.id; return <g key={region.id} opacity={visible ? 1 : .30}><text x={x} y={y} textAnchor="middle" className={`nb-map-label${isActive ? ' nb-map-label--active' : ''}${region.id === 'edo' ? ' nb-map-label--edo' : ''}`}>{region.short}</text></g>; })}
            <circle cx={beninX} cy={beninY} r="13" fill="none" stroke="#F4C64E" strokeWidth="1.6" /><circle cx={beninX} cy={beninY} r="6" fill="#F4C64E" stroke="#fff" strokeWidth="1.5" /><path d={`M${beninX} ${beninY} L143 477 L109 477`} fill="none" stroke="#2E5B47" strokeWidth="1.5" strokeDasharray="3 3" />
          </g>
        </svg>
        <div className="nb-map-legend" aria-label="Map legend">{(Object.entries(riskTiers) as [RiskTier, typeof riskTiers[RiskTier]][]).map(([key, tier]) => <span key={key}><i style={{ background: tier.color }} />{tier.label}</span>)}</div>
        <div className="nb-region-buttons" role="group" aria-label="Select a Nigeria region">{regions.map((region) => <button type="button" key={region.id} onClick={() => selectRegion(region.id)} disabled={!isVisible(region.id)} aria-pressed={selected === region.id} className={selected === region.id ? 'nb-region-button nb-region-button--active' : 'nb-region-button'}>{region.name}{selected === region.id && <Check size={14} aria-hidden="true" />}</button>)}</div>
        <p className="nb-map-credit">Boundaries: <ExternalSource source={sources.boundaries} compact /> · <a href="/licenses/nigeria-state-boundaries.txt" target="_blank" rel="noopener noreferrer">MIT license</a>. Risk groupings are HMSI’s editorial orientation.</p>
      </div>
      <aside className="nb-map-panel" aria-live="polite" aria-atomic="true"><div className="nb-panel-top"><span><i style={{ background: riskTiers[active.tier].color }} />{riskTiers[active.tier].label}</span><span>ZONE {String(regions.indexOf(active) + 1).padStart(2, '0')} / 06</span></div><h3>{active.name}<span>.</span></h3><p className="nb-panel-summary">{active.summary}</p><div className="nb-panel-item"><div><ShieldCheck size={19} aria-hidden="true" /><h4>Humanitarian impacts</h4></div><p>{active.impact}</p></div><div className="nb-panel-item"><div><Sprout size={19} aria-hidden="true" /><h4>Farming &amp; supply chains</h4></div><p>{active.farming}</p></div><div className="nb-panel-sources"><p>EXPLORE SOURCES</p>{active.sources.map((source) => <ExternalSource key={source.url} source={source} compact />)}</div>{active.id === 'edo' && <Link className="nb-panel-cta" href="/donate?amount=165000">Support a household in Edo <ArrowUpRight size={17} aria-hidden="true" /></Link>}</aside>
    </div>
  </div></section>;
}

function ConflictChart() {
  const [metric, setMetric] = useState<'both' | 'incidents' | 'fatalities'>('both');
  const max = 15402;
  const entries = conflictSeries.flatMap((series) => [
    { id: `${series.id}-incidents`, label: series.id === 'annual' ? 'ACLED 12-month · Incidents' : 'December HAPI · Events', value: series.incidents, metric: 'incidents', color: series.color, window: series.window, source: series.id === 'annual' ? 'ACLED' : 'HAPI / HDX' },
    { id: `${series.id}-fatalities`, label: series.id === 'annual' ? 'ACLED 12-month · Deaths' : 'December HAPI · Fatalities', value: series.fatalities, metric: 'fatalities', color: series.color, window: series.window, source: series.id === 'annual' ? 'ACLED' : 'HAPI / HDX' },
  ]).filter((entry) => metric === 'both' || entry.metric === metric);
  return <article className="nb-chart-card"><div className="nb-chart-header"><div><span className="nb-chart-icon"><Activity size={22} aria-hidden="true" /></span><div><p>CONFLICT &amp; VIOLENCE</p><h3>Different windows. Different scales<span>.</span></h3></div></div><BarChart3 size={23} aria-hidden="true" /></div><p className="nb-chart-description">Compare ACLED’s 12-month context with the separate December HAPI/HDX snapshot. The bars are not a trend and must not be added together.</p><div className="nb-chart-controls" role="group" aria-label="Conflict chart metric">{([['both', 'Both'], ['incidents', 'Incidents / events'], ['fatalities', 'Fatalities / deaths']] as const).map(([id, label]) => <button key={id} type="button" aria-pressed={metric === id} onClick={() => setMetric(id)}>{label}</button>)}</div><div className="nb-bars" aria-live="polite">{entries.map((entry) => <div key={entry.id} className="nb-bar"><div><span>{entry.label}</span><strong>{entry.value.toLocaleString('en-US')}</strong></div><div className="nb-bar-track"><i style={{ width: `${Math.max(1.1, (entry.value / max) * 100)}%`, background: entry.color }} /></div><p>{entry.window} · {entry.source}</p></div>)}</div><div className="nb-chart-footer"><CircleHelp size={16} aria-hidden="true" /><p>12 months: 1 Dec 2025–30 Nov 2026. December is a 21 Dec 2026 snapshot, not a complete month.</p></div><div className="nb-chart-links"><a href="#source-annual">ACLED sources <ArrowUpRight size={14} aria-hidden="true" /></a><a href="#source-conflict">HAPI sources <ArrowUpRight size={14} aria-hidden="true" /></a></div></article>;
}

function FoodChart() {
  const [view, setView] = useState<'both' | 'food' | 'displacement'>('both');
  const entries = [
    ...foodSeries.map((entry) => ({ ...entry, category: 'food' })),
    ...displacementSeries.map((entry) => ({ ...entry, category: 'displacement' })),
  ].filter((entry) => view === 'both' || entry.category === view);
  return <article className="nb-chart-card"><div className="nb-chart-header"><div><span className="nb-chart-icon nb-chart-icon--green"><Sprout size={22} aria-hidden="true" /></span><div><p>FOOD SECURITY &amp; DISPLACEMENT</p><h3>Needs are not interchangeable<span>.</span></h3></div></div><BarChart3 size={23} aria-hidden="true" /></div><p className="nb-chart-description">Food projections and displacement counts have different reference windows and coverage. The 4.7M figure is supplied and unverified; the 2.37M is the Nigeria component.</p><div className="nb-chart-controls" role="group" aria-label="Food and displacement chart category">{([['both', 'Both'], ['food', 'Food security'], ['displacement', 'Displacement']] as const).map(([id, label]) => <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}>{label}</button>)}</div><div className="nb-bars" aria-live="polite">{entries.map((entry) => <div key={entry.id} className="nb-bar"><div><span>{entry.label}</span><strong>{entry.value}M</strong></div><div className="nb-bar-track"><i style={{ width: `${(entry.value / 34.7) * 100}%`, background: entry.color }} /></div><p>{entry.window} · {entry.source}</p></div>)}</div><div className="nb-chart-footer"><CircleHelp size={16} aria-hidden="true" /><p>Units: millions of people. These are not additive. Edo household targets are shown separately below.</p></div><div className="nb-chart-links"><a href="#source-hunger">Food sources <ArrowUpRight size={14} aria-hidden="true" /></a><a href="#source-displacement">Displacement sources <ArrowUpRight size={14} aria-hidden="true" /></a></div></article>;
}

function Charts() {
  return <section id="data-charts" className="nb-section nb-charts-section" aria-labelledby="charts-title"><div className="nb-container"><div className="nb-section-heading"><div><p className="nb-eyebrow"><span>03</span> THE DATA / IN CONTEXT</p><h2 id="charts-title">Compare carefully. Act clearly<span>.</span></h2></div><p>Explore the data by metric or category. Every figure remains tied to its original scope; no single total is implied.</p></div><div className="nb-charts-grid"><ConflictChart /><FoodChart /></div></div></section>;
}

function Programme() {
  return <section id="feed-a-home" className="nb-section nb-programme-section" aria-labelledby="programme-title"><div className="nb-container"><div className="nb-programme"><div className="nb-programme-content"><p className="nb-eyebrow"><span>04</span> LOCAL ACTION / EDO STATE</p><h2 id="programme-title">Project Feed a Home<span>.</span></h2><p>HMSI’s direct operational delivery is focused on Edo State. Our rolling-tranche model turns support into a clear household activation target, not an assertion of national reach.</p><p className="nb-programme-model">₦45M for 150 households | ₦165,000 unit activation in Edo State</p><div className="nb-programme-actions"><Link href="/donate?amount=165000" className="nb-button nb-button--gold">Support a Household (₦165,000) <ArrowUpRight size={18} aria-hidden="true" /></Link><Link href="/volunteer" className="nb-button nb-button--outline">Volunteer with HMSI <ArrowUpRight size={18} aria-hidden="true" /></Link></div><div className="nb-programme-secondary"><a href="mailto:contact@hmsi.org.ng">Partner / Request Briefing PDF <ArrowUpRight size={16} aria-hidden="true" /></a><a href="/rss.xml">Subscribe via RSS <Rss size={16} aria-hidden="true" /></a></div></div><div className="nb-programme-metrics"><div><span><HeartHandshake size={21} aria-hidden="true" /> ROLLING TRANCHE TARGET</span><strong>₦45M<span>.</span></strong><p>for 150 households</p></div><div><span><UsersRound size={21} aria-hidden="true" /> UNIT ACTIVATION</span><strong>₦165,000<span>.</span></strong><p>per household in Edo State</p></div><p><MapPin size={17} aria-hidden="true" /><span>HMSI local delivery hub: <strong>Benin City, Edo State.</strong> Targets are not reported delivery totals.</span></p></div></div></div></section>;
}

function Sources() {
  return <section id="sources" className="nb-section nb-sources-section" aria-labelledby="sources-title"><div className="nb-container"><div className="nb-section-heading"><div><p className="nb-eyebrow"><span>05</span> TRANSPARENCY / SOURCES &amp; DATES</p><h2 id="sources-title">Trace every figure<span>.</span></h2></div><p>These are independent snapshots across separate reference windows, not a single synchronized dataset. Always check the original source.</p></div><div className="nb-source-grid">
      <article id="source-conflict" className="nb-source-card" tabIndex={-1}><div><span>01 / CONFLICT</span><span className="nb-source-badge nb-source-badge--red">December 2026</span></div><h3>221 conflict events / 403 fatalities</h3><p>{snapshots[0].description}</p><div>{snapshots[0].sources.map((source) => <ExternalSource key={source.url} source={source} />)}</div></article>
      <article id="source-hunger" className="nb-source-card" tabIndex={-1}><div><span>02 / NATIONAL HUNGER</span><span className="nb-source-badge nb-source-badge--orange">June–August 2026</span></div><h3>34.7M facing acute hunger</h3><p>{snapshots[1].description}</p><div>{snapshots[1].sources.map((source) => <ExternalSource key={source.url} source={source} />)}</div></article>
      <article id="source-bay" className="nb-source-card" tabIndex={-1}><div><span>03 / BAY FOOD PRESSURE</span><span className="nb-source-badge nb-source-badge--gold">June–September 2026</span></div><h3>5.8M in Borno, Adamawa &amp; Yobe</h3><p>{snapshots[2].description}</p><div>{snapshots[2].sources.map((source) => <ExternalSource key={source.url} source={source} />)}</div></article>
      <article id="source-displacement" className="nb-source-card" tabIndex={-1}><div><span>04 / DISPLACEMENT</span><span className="nb-source-badge nb-source-badge--navy">Separate scopes</span></div><h3>4.7M national / 2.37M Nigeria component</h3><p><strong>4.7M national IDPs:</strong> {snapshots[3].description}</p><p><strong>2.37M Lake Chad Basin / Nigeria component:</strong> {snapshots[4].description}</p><div>{snapshots[3].sources.concat(snapshots[4].sources).map((source) => <ExternalSource key={source.url} source={source} />)}</div></article>
      <article id="source-annual" className="nb-source-card nb-source-card--wide" tabIndex={-1}><div><span>05 / 12-MONTH ACLED CONTEXT</span><span className="nb-source-badge nb-source-badge--navy">1 Dec 2025–30 Nov 2026</span></div><h3>7,637 incidents / 15,402 deaths</h3><p>ACLED’s 12-month context is separate from the December HAPI snapshot. Figures are for conflict-related violence, including combatants; they are not a civilian-only total. The BBC confirms the window and over 15,400 deaths; PrimeTimes reports the exact 15,402.</p><div>{conflictSeries[0].sources.concat([sources.acledReport]).map((source) => <ExternalSource key={source.url} source={source} />)}</div></article>
    </div><div className="nb-source-note"><Info size={20} aria-hidden="true" /><div><strong>What these figures do and do not say.</strong><p>{governanceDisclaimer}</p></div></div><div className="nb-registration"><p><FileText size={18} aria-hidden="true" /> HMSI REGISTRATION &amp; CONTACT</p><p>CAC/IT/NO 125103 | SCUML SC 121406403 | SAM.gov UEI T9BAZ4LKK2E3 | NCAGE SUBT7 | contact@hmsi.org.ng</p></div></div></section>;
}

export default function NigeriaBriefing() {
  return <main className="nb-page"><Hero /><Stats /><RiskMap /><Charts /><Programme /><Sources /></main>;
}
