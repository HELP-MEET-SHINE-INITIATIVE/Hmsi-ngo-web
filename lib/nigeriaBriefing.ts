export const NIGERIA_BRIEFING_PATH = '/briefings/nigeria-2026';
export const NIGERIA_BRIEFING_TITLE = 'Nigeria 2026 Humanitarian Security & Food Security Briefing | Help-Meet Shine Initiative (HMSI)';
export const NIGERIA_BRIEFING_DESCRIPTION = 'Explore source-linked 2026 conflict, hunger and displacement snapshots, regional risk and safe-operation corridors, and Project Feed a Home in Edo State.';
export const NIGERIA_BRIEFING_PUBLISHED = '2026-12-24T00:00:00Z';

export type BriefingSource = { name: string; url: string; detail: string };
export type BriefingSnapshot = { id: string; value: string; secondary?: string; label: string; source: string; window: string; status: string; description: string; sources: BriefingSource[]; tone: 'red' | 'orange' | 'gold' | 'green' | 'navy' };

export const sources = {
  hapi: { name: 'HDX HAPI — Conflict Events', url: 'https://data.humdata.org/dataset/hdx-hapi-conflict-event', detail: 'OCHA Humanitarian API; ACLED conflict-event data.' },
  hapiSnapshot: { name: 'World Monitor — Nigeria HAPI snapshot', url: 'https://www.worldmonitor.app/crises/nigeria-security-crisis/', detail: 'December 2026 reference month; maintained snapshot published 21 December 2026.' },
  acaps: { name: 'ACAPS — Nigeria country analysis', url: 'https://www.acaps.org/en/countries/nigeria', detail: 'National lean-season projection for June–August 2026.' },
  ocha: { name: 'OCHA — BAY states situation report', url: 'https://www.unocha.org/publications/report/nigeria/nigeria-borno-adamawa-and-yobe-bay-states-situation-report-3-april-2026', detail: 'Published 3 April 2026; March report and June–September 2026 projection.' },
  iom: { name: 'IOM DTM — Nigeria displacement reports', url: 'https://dtm.iom.int/product-series/displacement-report-15', detail: 'Publisher report series; the exact round for the supplied 4.7M national figure was not independently confirmed.' },
  iomContext: { name: 'IOM — Nigeria Crisis Response Plan 2026–2028', url: 'https://crisisresponse.iom.int/response/nigeria-crisis-response-plan-2026-2028', detail: 'Reports 3.68M IDPs across 16 assessed states in Q1 2026; different coverage from the supplied national figure.' },
  basin: { name: 'UNHCR — Nigeria situation / IOM & NEMA data', url: 'https://data.unhcr.org/en/situations/nigeriasituation', detail: 'Nigeria component: 2,368,731 IDPs as of 1 November 2026; the wider basin total is different.' },
  iomBasin: { name: 'IOM DTM — Lake Chad Basin monthly dashboards', url: 'https://dtm.iom.int/report-product-series/lake-chad-basin-crisis-monthly-dashboard', detail: 'Regional dashboard series; use the country/component breakdown, not the four-country total.' },
  acled: { name: 'ACLED — 2026 Conflict Index spreadsheet', url: 'https://acleddata.com/system/files/2026-12/ACLED-Conflict-Index_2026.xlsx', detail: 'Primary 2026 index data; 12-month window 1 December 2025–30 November 2026.' },
  acledReport: { name: 'BBC — ACLED Nigeria report', url: 'https://www.bbc.co.uk/news/articles/crvg2yvdxqx8o', detail: 'Published 14 December 2026; corroborates the 12-month window and over 15,400 deaths.' },
  acledFigures: { name: 'PrimeTimes — ACLED figures and methodology', url: 'https://primetimes.com.ng/2026/12/nigeria-ranks-second-after-ukraine-among-conflict-zones-with-over-15400-lives-lost/', detail: 'Published 14 December 2026; reports 7,637 incidents and 15,402 deaths for the same window.' },
  boundaries: { name: 'Nigeria state boundaries — Yusuff Mustapha', url: 'https://github.com/dev-inately/nigeria-data', detail: 'MIT-licensed state geometry; simplified for this map. Boundaries do not imply endorsement.' },
} satisfies Record<string, BriefingSource>;

export const snapshots: BriefingSnapshot[] = [
  { id: 'conflict', value: '221', secondary: '403', label: 'Conflict events / fatalities', source: 'HAPI/HDX', window: 'December 2026', status: 'Dated snapshot', tone: 'red', description: '221 recorded conflict events and 403 fatalities in the December 2026 HAPI summary. The maintained snapshot was published on 21 December 2026; it is not a final month-end total.', sources: [sources.hapi, sources.hapiSnapshot] },
  { id: 'hunger', value: '34.7M', label: 'Facing acute hunger nationally', source: 'ACAPS', window: 'June–August 2026', status: 'Lean-season projection', tone: 'orange', description: 'National projection for people expected to experience Crisis (IPC Phase 3) or worse outcomes during the June–August 2026 lean season. This is a projection, not a December observation.', sources: [sources.acaps] },
  { id: 'bay', value: '5.8M', label: 'BAY region food pressure', source: 'OCHA', window: 'June–September 2026', status: 'Lean-season projection', tone: 'gold', description: 'Projected people facing Crisis (CH Phase 3) or worse in Borno, Adamawa and Yobe (BAY) during June–September 2026. The OCHA report was published on 3 April 2026 and covers 1–31 March 2026.', sources: [sources.ocha] },
  { id: 'national-idps', value: '4.7M', label: 'National internally displaced people', source: 'IOM DTM', window: '2026 • exact round unconfirmed', status: 'Supplied figure', tone: 'navy', description: '4.7M national IDPs is shown as supplied for 2026. The exact IOM DTM round and reference date were not independently confirmed; linked IOM material reports 3.68M across 16 assessed states in Q1 2026, which is different coverage and is not substituted here.', sources: [sources.iom, sources.iomContext] },
  { id: 'lake-chad', value: '2.37M', label: 'Lake Chad Basin / Nigeria component', source: 'IOM DTM / UNHCR', window: '1 November 2026', status: 'Nigeria component', tone: 'green', description: 'The linked UNHCR situation table attributes 2,368,731 IDPs to Nigeria (IOM/NEMA) as of 1 November 2026. This rounds to 2.37M and is the Nigeria component of the Lake Chad Basin situation, not the entire four-country basin total.', sources: [sources.basin, sources.iomBasin] },
];

export type RiskTier = 'high' | 'elevated' | 'localized' | 'safe';
export type RegionId = 'north-east' | 'north-west' | 'middle-belt' | 'south-south' | 'south-east' | 'edo';
export type BriefingRegion = { id: RegionId; name: string; short: string; tier: RiskTier; states: string[]; summary: string; impact: string; farming: string; sources: BriefingSource[]; label: [number, number] };

export const riskTiers: Record<RiskTier, { label: string; color: string; filter: string }> = {
  high: { label: 'High risk', color: '#C0392B', filter: 'High Risk (Insurgency/Banditry)' },
  elevated: { label: 'Elevated risk', color: '#E67E22', filter: 'Elevated Risk (Communal/Agri)' },
  localized: { label: 'Localized risk', color: '#F1C40F', filter: 'Localized Risk (Transit)' },
  safe: { label: 'Safe / lower-risk operations', color: '#2E5B47', filter: 'Safe / Lower-Risk Operations (Edo State Hub)' },
};

export const regions: BriefingRegion[] = [
  { id: 'north-east', name: 'North-East', short: 'North-East', tier: 'high', states: ['Adamawa', 'Bauchi', 'Borno', 'Gombe', 'Taraba', 'Yobe'], summary: 'Insurgency and repeated displacement concentrate humanitarian access pressures in the North-East.', impact: 'Displacement, protection risks and interrupted access to health, shelter and food assistance affect communities, particularly across Borno, Adamawa and Yobe (BAY).', farming: 'Movement restrictions and insecurity can disrupt planting, harvesting, market access and food transport; BAY food pressure is a separate projection, not a current December count.', sources: [sources.ocha, sources.acaps, sources.hapi], label: [501, 200] },
  { id: 'north-west', name: 'North-West', short: 'North-West', tier: 'high', states: ['Jigawa', 'Kaduna', 'Kano', 'Katsina', 'Kebbi', 'Sokoto', 'Zamfara'], summary: 'Banditry, kidnapping and attacks on rural communities create high operational risk in parts of the North-West.', impact: 'Displacement and restricted movement can separate households from services, livelihoods and markets; conditions vary within and between states.', farming: 'Farmland access, harvesting and transport may be interrupted by insecurity, raising costs and reducing household food availability.', sources: [sources.acaps, sources.iomContext, sources.acledFigures], label: [202, 181] },
  { id: 'middle-belt', name: 'Middle Belt', short: 'Middle Belt', tier: 'elevated', states: ['Benue', 'Federal Capital Territory', 'Kogi', 'Kwara', 'Nasarawa', 'Niger', 'Plateau'], summary: 'Communal, farmer–herder and other localized conflict pressures are shown as elevated risk in the Middle Belt / North-Central grouping.', impact: 'Community displacement and protection concerns can arise quickly; humanitarian access should be confirmed locally and not inferred from a regional label.', farming: 'Land and water competition, attacks on farming communities and disrupted transport can affect harvests and supply chains.', sources: [sources.acaps, sources.iomContext, sources.acledFigures], label: [326, 322] },
  { id: 'south-south', name: 'South-South & Coastal', short: 'South-South & Coastal', tier: 'localized', states: ['Akwa Ibom', 'Bayelsa', 'Cross River', 'Delta', 'Rivers', 'Ekiti', 'Lagos', 'Ogun', 'Ondo', 'Osun', 'Oyo'], summary: 'Localized transit, coastal access and community conditions are shown separately from the high-risk northern zones; this editorial grouping includes south-western states.', impact: 'Risks are not uniform: flooding, localized violence and transport disruptions can affect specific communities or routes. Edo is shown separately as the HMSI operations hub.', farming: 'Road and waterway access, flooding and market continuity can affect delivery and agricultural supply chains; local checks remain essential.', sources: [sources.acaps, sources.hapi], label: [310, 555] },
  { id: 'south-east', name: 'South-East', short: 'South-East', tier: 'localized', states: ['Abia', 'Anambra', 'Ebonyi', 'Enugu', 'Imo'], summary: 'Localized transit and community conditions are shown as a distinct South-East context.', impact: 'Localized security and transport disruptions can affect mobility and access; the tier is not a blanket safety assessment for every community.', farming: 'Route interruptions and market access constraints can affect movement of agricultural goods and household purchasing power.', sources: [sources.acaps, sources.hapi], label: [282, 469] },
  { id: 'edo', name: 'Edo State', short: 'Edo State', tier: 'safe', states: ['Edo'], summary: 'HMSI’s active local delivery zone and Project Feed a Home hub; shown as a safe / lower-risk operations focus, not a guarantee of safety.', impact: 'HMSI’s direct operational delivery is currently focused on Project Feed a Home in Edo State. The programme is separate from national humanitarian estimates.', farming: 'The local focus is household food access and community delivery; local route and partner checks remain necessary before movement.', sources: [{ name: 'HMSI — Project Feed a Home', url: `${NIGERIA_BRIEFING_PATH}#feed-a-home`, detail: 'Programme focus and tranche targets supplied for this briefing; no delivery totals are implied.' }], label: [111, 483] },
];

export const regionForState = (state: string): RegionId => regions.find((region) => region.states.includes(state))?.id || 'south-south';
export const regionById = (id: RegionId) => regions.find((region) => region.id === id)!;

export const conflictSeries = [
  { id: 'annual', label: '12-month ACLED context', window: '1 Dec 2025–30 Nov 2026', incidents: 7637, fatalities: 15402, color: '#1B144E', sources: [sources.acled, sources.acledFigures] },
  { id: 'december', label: 'December HAPI snapshot', window: 'December 2026 • snapshot 21 Dec', incidents: 221, fatalities: 403, color: '#C0392B', sources: [sources.hapi, sources.hapiSnapshot] },
] as const;

export const foodSeries = [
  { id: 'national-food', label: 'National acute hunger', value: 34.7, window: 'June–August 2026', source: 'ACAPS', color: '#E67E22' },
  { id: 'bay-food', label: 'BAY food pressure', value: 5.8, window: 'June–September 2026', source: 'OCHA', color: '#F1C40F' },
] as const;

export const displacementSeries = [
  { id: 'national-idps', label: 'National IDPs', value: 4.7, window: '2026 • exact round unconfirmed', source: 'IOM DTM', color: '#1B144E' },
  { id: 'lake-chad', label: 'Lake Chad / Nigeria component', value: 2.37, window: '1 November 2026', source: 'IOM / NEMA via UNHCR', color: '#2E5B47' },
] as const;

export const governanceDisclaimer = 'National figures reflect independent humanitarian snapshots across separate reference windows. HMSI’s direct operational delivery is currently focused on Project Feed a Home in Edo State.';
