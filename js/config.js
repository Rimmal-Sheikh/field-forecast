// ALL thresholds, colours, copy and lists live here.

/* ---------- decision rules ---------- */
// Lowest Kp that counts as each NOAA G-level. Kp comes in thirds: 5- (4.667) is G1, 9- (8.667) is still G4.
export const KP_CUTOFFS = [[8.83, 5], [7.66, 4], [6.66, 3], [5.66, 2], [4.66, 1]];

// Lowest G-level that triggers each status, per task tier.
export const TIER_TABLE = {
  A: { caution: 1, park: 3 },
  B: { caution: 2, park: 4 },
  C: { caution: 3, park: 5 },
};
// Northern states use the next stricter tier. Tier A has none, so it adds Caution from Kp 4-.
export const NORTHERN_TIER = { A: 'A', B: 'A', C: 'B' };
export const NORTHERN_A_CAUTION_KP = 3.66;

export const TIER_NAMES = { A: 'Needs sub-inch accuracy', B: 'Planting and row work', C: 'Tolerant work' };

export const TASKS = [
  { id: 'peanut-planting', label: 'Peanut planting', tier: 'A' },
  { id: 'peanut-digging', label: 'Peanut digging', tier: 'A' },
  { id: 'strip-till', label: 'Strip-till or planting into strips', tier: 'A' },
  { id: 'cultivating', label: 'Cultivating between rows', tier: 'A' },
  { id: 'row-planting', label: 'Row-crop planting (corn, soy, cotton…)', short: 'Row-crop planting', tier: 'B' },
  { id: 'side-dress', label: 'Side-dressing / banded fertilizer', tier: 'B' },
  { id: 'harvest', label: 'Harvest', tier: 'B' },
  { id: 'broadcast-spray', label: 'Broadcast spraying', tier: 'C' },
  { id: 'spreading', label: 'Spreading', tier: 'C' },
  { id: 'tillage', label: 'Tillage', tier: 'C' },
  { id: 'drilling', label: 'Drilling / air seeding', tier: 'C' },
];
export const taskById = id => TASKS.find(t => t.id === id);
export const taskName = id => { const t = taskById(id); return t.short || t.label; };

export const CORRECTIONS = [
  { id: 'rtk', short: 'RTK', label: 'RTK (about 1 inch)' },
  { id: 'subscription', short: 'Subscription correction', label: 'Subscription correction, e.g. StarFire SF2/SF3, OmniSTAR (3–5 in)' },
  { id: 'waas', short: 'WAAS / basic GPS', label: 'Free WAAS / basic GPS (6–8 in pass-to-pass)' },
  { id: 'unsure', short: 'Correction not sure', label: "I'm not sure" },
];
export const correctionById = id => CORRECTIONS.find(c => c.id === id);

export const CROPS = ['Corn', 'Soybeans', 'Cotton', 'Peanuts', 'Wheat', 'Sorghum', 'Rice', 'Other'];

/* ---------- NOAA scale, from https://www.spaceweather.gov/noaa-scales-explanation ---------- */
export const G_LEVELS = [
  { g: 5, kp: '9', name: 'Extreme', impact: 'May be degraded for days', freq: '~4 days' },
  { g: 4, kp: '8, incl. 9-', name: 'Severe', impact: 'Degraded for hours', freq: '~60 days' },
  { g: 3, kp: '7', name: 'Strong', impact: 'Intermittent problems may occur', freq: '~130 days' },
  { g: 2, kp: '6', name: 'Moderate', impact: 'Not mentioned', freq: '~360 days' },
  { g: 1, kp: '5', name: 'Minor', impact: 'Not mentioned', freq: '~900 days' },
];
export const gName = g => (g ? `G${g} ${G_LEVELS.find(l => l.g === g).name.toLowerCase()}` : 'below storm level');

/* ---------- colours (applied as CSS variables at boot) ---------- */
export const COLORS = {
  go: '#15803d', 'go-bg': '#dcfce7',
  caution: '#b45309', 'caution-bg': '#fef3c7',
  park: '#b91c1c', 'park-bg': '#fee2e2',
  unknown: '#6b7280', 'unknown-bg': '#f3f4f6',
  bg: '#fafaf7', text: '#1c1917', border: '#e7e5e4',
};

/* ---------- data and timing ---------- */
const SWPC = 'https://services.swpc.noaa.gov';
const MIN = 60_000;
export const FEEDS = {
  'kp-forecast': { url: `${SWPC}/products/noaa-planetary-k-index-forecast.json`, freshMs: 15 * MIN },
  'noaa-scales': { url: `${SWPC}/products/noaa-scales.json`, freshMs: 15 * MIN },
  alerts: { url: `${SWPC}/products/alerts.json`, freshMs: 15 * MIN },
  // Shorter: this one answers "is it happening right now?"
  'kp-1m': { url: `${SWPC}/json/planetary_k_index_1m.json`, freshMs: 2 * MIN },
};
export const FETCH_TIMEOUT_MS = 6000;
export const LIVE_MAX_AGE_MS = 30 * MIN;      // older "live" readings are not treated as live
export const ALERT_MAX_AGE_MS = 72 * 60 * MIN;
export const REFRESH_MS = 5 * MIN;
export const PLAY_STEP_MS = 1500;

/* ---------- copy ---------- */
export const STATUS = {
  go: { word: 'GO', letter: 'G', name: 'Go', headline: 'Space weather is quiet. GPS should hold.' },
  caution: { word: 'CAUTION', letter: 'C', name: 'Caution', headline: 'Storm possible. Check your accuracy before precision work.' },
  park: { word: 'PARK', letter: 'P', name: 'Park', headline: 'Strong storm expected. Precision guidance is likely to drift.' },
  unknown: { word: 'NO DATA', letter: '–', name: 'No data', headline: 'No forecast data for this time.' },
};

export const ADVICE = {
  caution: {
    A: 'Avoid starting new AB lines. Save sub-inch work (peanuts, strip-till, cultivating) for a Go window.',
    B: 'Watch pass-to-pass accuracy closely. If rows start to wander, pause planting.',
    C: 'Fine to keep working. Expect small overlaps or skips.',
  },
  park: {
    A: 'Park sub-inch work. Rows planted now may not be where your guidance lines expect for months.',
    B: 'Consider pausing planting. Switch to work that tolerates GPS errors.',
    C: 'Errors may be large even for tolerant work. Steer by hand or wait it out.',
  },
};

const RTK_LINE = 'RTK is the most affected during storms.';
export const CORRECTION_ADVICE = {
  rtk: RTK_LINE,
  unsure: RTK_LINE,
  subscription: 'Subscription corrections can also degrade; check pass-to-pass accuracy.',
  waas: 'Basic WAAS accuracy will be worse than usual.',
};

export const OTHER_WORK = ['Equipment maintenance', 'Grain hauling', 'Scouting on foot'];

export const COPY = {
  waasWarning: 'This task normally needs RTK. Your results may already be imprecise on quiet days.',
  correctionHelp: "Not sure? Check your display or ask your dealer. We'll assume RTK to be safe.",
  outlook: 'A planning outlook, not a guarantee. Kp is a global 3-hour index.',
  replayAlerts: 'During this storm NOAA issued G-storm watches and warnings. See',
  replayHindsight: 'This replay uses Kp as measured. A forecast made before the storm would have been less certain.',
  noWindows: 'Clear: no Caution or Park windows in the forecast.',
  tolerantPark: 'Even tolerant work may see large errors. Steer by hand or wait.',
  strongerThanForecast: 'This storm is stronger than forecast, so it may last longer.',
  noForecast: 'No saved forecast yet.',
  sunYes: "It's probably the sun.",
  sunNo: 'Probably not the sun.',
  sunUnknown: "We can't tell right now.",
  rtkTip: 'If guidance is jumping, consider switching off RTK and using your fallback correction, as a John Deere dealer advised during the May 2024 storm. Expect reduced pass-to-pass accuracy.',
  alertsDemo: 'Demo only — no messages are sent.',
  heuristic: "These thresholds are our team's starting heuristic, anchored to NOAA's official descriptions. They are not a guarantee of GPS accuracy.",
  northern: "Farms in northern states (AK, ID, ME, MI, MN, MT, NH, ND, SD, VT, WA, WI) sit closer to the usual storm zone, so we shift one step stricter: tolerant work uses the planting row of this table, and planting uses the sub-inch row. Sub-inch work also gets Caution from Kp 4-, before NOAA's storm scale starts. This shift is our heuristic too, not a NOAA rule.",
  problem: 'Solar storms disturb the ionosphere and throw off the GPS that modern tractors steer by. The May 10–12, 2024 “Gannon” storm hit during corn planting and cost US farmers an estimated $500 million. Tractors stopped mid-field, and a John Deere dealer told customers to switch off RTK and said it was searching for a tool to warn them in advance. NOAA publishes forecasts, but in Kp numbers and G-levels that its own staff call confusing, and nothing tells a farmer “can I plant today, and for how long will I be stuck?”',
  disclaimer: 'Not affiliated with NOAA, John Deere or any equipment maker.',
};

export const LINKS = {
  swpc: 'https://www.swpc.noaa.gov',
  dealer: 'https://www.precisionfarmingdealer.com/articles/5954-geomagnetic-storms-affect-gps-signals-deere-dealer-warns-customers',
  rows: 'https://www.agriculturedive.com/news/geomagnetic-storm-scrambles-tractor-navigation-systems/716175/',
};

export const SOURCES = [
  ['NOAA Space Weather Prediction Center', LINKS.swpc, 'live Kp forecast, alerts and live Kp'],
  ['NOAA space weather scales', 'https://www.spaceweather.gov/noaa-scales-explanation', 'what G1 to G5 mean'],
  ['GFZ Potsdam Kp index', 'https://kp.gfz.de', 'historical Kp for the replays, CC BY 4.0'],
  ['Griffin et al., Impact of the Gannon Storm on corn production across the Midwestern USA', 'https://agmanager.info/sites/default/files/pdf/Gannon_Corn_03-05-25.pdf', ''],
  ['Farm Progress', 'https://farmprogress.com/planting/this-spring-s-solar-storm-could-cost-american-farms-500-million', 'the $500 million estimate'],
  ['Precision Farming Dealer', LINKS.dealer, "the dealer's advice to switch off RTK"],
  ['Agriculture Dive', LINKS.rows, 'why rows planted in a storm may not match guidance lines later'],
  ['University of Georgia Extension', 'https://precisionagirrigation.extension.uga.edu/2025/06/potential-impacts-of-solar-storms-on-gps-rtk-accuracy-and-operations', 'peanuts without sub-inch RTK carry a known 11% yield penalty'],
  ['Oklahoma State Extension', 'https://extension.okstate.edu/fact-sheets/selecting-the-proper-gps-guidance-system-for-your-operation', 'which jobs need which GPS correction'],
  ['Clemson Extension', 'https://clemson.edu/extension/precision-agriculture/docs/GPS_Basics.html', 'accuracy by correction type'],
  ['Space.com', 'https://www.space.com/astronomy/sun/how-the-sun-threatens-your-nuts-inside-the-usd100-million-solar-storm-peanut-problem', 'solar storms and peanuts'],
  ['US National Science Foundation', 'https://www.nsf.gov/geo/updates/space-weather-impacts-linked-aurora-brightness', 'GPS errors in the November 2025 storm'],
];

/** Escape text before putting it in an HTML template. */
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
