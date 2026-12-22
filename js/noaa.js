// Fetch and parse NOAA SWPC feeds. Order: fresh localStorage → network → any localStorage → data/cache → null.
import { FEEDS, FETCH_TIMEOUT_MS, ALERT_MAX_AGE_MS } from './config.js';

const toIsoZ = t => (/Z$|[+-]\d\d:\d\d$/.test(t) ? t : `${t.replace(' ', 'T')}Z`);
// Number(null) is 0, which would read as "Go". Missing must stay missing.
const num = v => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
const kindOf = v => (String(v ?? '').toLowerCase().startsWith('obs') ? 'observed' : 'predicted');

/** Accepts both NOAA layouts: array of objects (current) and header row + value rows (before ~31 Mar 2026). */
export function normaliseKpRows(raw) {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  let rows = raw;
  if (Array.isArray(raw[0])) {
    const [head, ...body] = raw;
    rows = body.map(r => Object.fromEntries(head.map((name, i) => [name, r[i]])));
  }
  return rows
    .filter(o => o && typeof o.time_tag === 'string')
    .map(o => ({ start: toIsoZ(o.time_tag), kp: num(o.kp ?? o.Kp), kind: kindOf(o.observed) }))
    .filter(b => !Number.isNaN(Date.parse(b.start)));
}

/** Newest usable row of the 1-minute Kp feed → { kp, time } or null. */
export function parseLiveKp(raw) {
  if (!Array.isArray(raw)) return null;
  return raw
    .filter(r => r && typeof r.time_tag === 'string')
    .map(r => ({ kp: num(r.estimated_kp ?? r.kp_index ?? r.kp), time: Date.parse(toIsoZ(r.time_tag)) }))
    .filter(r => r.kp != null && !Number.isNaN(r.time))
    .reduce((best, r) => (!best || r.time > best.time ? r : best), null);
}

/** Recent geomagnetic messages, newest first. NOAA's text is passed through untouched. */
export function parseAlerts(raw, now) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(a => a && typeof a.message === 'string' && typeof a.issue_datetime === 'string')
    .map(a => ({
      time: Date.parse(toIsoZ(a.issue_datetime)),
      message: a.message,
      headline: a.message.split(/\r?\n/).map(l => l.trim())
        .find(l => /^[A-Z ]*(WATCH|WARNING|ALERT|SUMMARY):/.test(l)) ?? '',
    }))
    // Test the headline: alerts about other hazards can mention "Geomagnetic Latitude" in the body.
    .filter(a => a.headline.includes('Geomagnetic') && now - a.time <= ALERT_MAX_AGE_MS)
    .sort((a, b) => b.time - a.time);
}

/** Forecast days → { 'YYYY-MM-DD' (UTC): G-level }. In the live feed key "1" is today. */
export function parseScales(raw) {
  const out = {};
  for (const key of ['1', '2', '3']) {
    const day = raw?.[key];
    if (day?.DateStamp) out[day.DateStamp] = num(day.G?.Scale) ?? 0;
  }
  return out;
}

const usable = {
  'kp-forecast': d => normaliseKpRows(d).some(b => b.kp != null),
  'noaa-scales': d => Object.keys(parseScales(d)).length > 0,
  alerts: Array.isArray,
  'kp-1m': d => parseLiveKp(d) != null,
};

async function fetchJson(url, fetchFn) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetchFn(url, { signal: ctl.signal, cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

// Reading the property itself throws when a browser blocks site data.
function browserStorage() {
  try { return globalThis.localStorage; } catch { return null; }
}

/** → { data, source: 'network'|'cache'|'bundled', fetchedAt: ms|null } or null when nothing is available. */
export async function getFeed(name, { fetchFn = (...a) => fetch(...a), storage = browserStorage(), now = Date.now() } = {}) {
  const key = `ff-cache-${name}`;
  let saved = null;
  try {
    const s = JSON.parse(storage.getItem(key));
    if (s && usable[name](s.data)) saved = s;
  } catch { /* storage blocked or corrupt: carry on without it */ }
  const age = saved ? now - saved.at : Infinity;
  if (age >= 0 && age < FEEDS[name].freshMs) return { data: saved.data, source: 'network', fetchedAt: saved.at };

  try {
    const data = await fetchJson(FEEDS[name].url, fetchFn);
    if (!usable[name](data)) throw new Error('unexpected NOAA format');
    try { storage.setItem(key, JSON.stringify({ at: now, data })); } catch { /* full or blocked */ }
    return { data, source: 'network', fetchedAt: now };
  } catch { /* fall through to saved copies */ }

  if (saved) return { data: saved.data, source: 'cache', fetchedAt: saved.at };
  try {
    const data = await fetchJson(`data/cache/${name}.json`, fetchFn);
    if (usable[name](data)) return { data, source: 'bundled', fetchedAt: null };
  } catch { /* nothing bundled */ }
  return null;
}
