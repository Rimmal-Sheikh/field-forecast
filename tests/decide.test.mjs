// Run with: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  kpToG, tierFor, statusFor, buildTimeline, mergeWindows, nextChange, applyLive, blockStart,
} from '../js/decide.js';
import {
  normaliseKpRows, parseAlerts, parseLiveKp, parseScales, getFeed,
} from '../js/noaa.js';
import { buildDayRows, changeText } from '../js/ui-forecast.js';
import { checkAnswer } from '../js/ui-check.js';
import { ADVICE, COPY, CORRECTION_ADVICE, CROPS, jobsFor } from '../js/config.js';
import { advance, clockAt, statusTrack } from '../js/replay.js';
import { shouldDismiss, springStep } from '../js/sheet.js';
import { scrollProgress, tractorX, wander } from '../js/drive.js';
import { rowPath } from '../js/art.js';
import { isValidProfile } from '../js/ui-profile.js';
import { STATES, fmtTime, zoneAbbr } from '../js/states.js';

const load = id => JSON.parse(readFileSync(new URL(`../data/replay-${id}.json`, import.meta.url)));
const may = load('may-2024').blocks;
const nov = load('nov-2025').blocks;
const iso = s => s.replace('.000Z', 'Z');
const pick = w => ({ start: iso(w.start), end: iso(w.end), hours: w.hours, worst: w.worst });

/* ---------- kpToG ---------- */
test('kpToG follows NOAA thirds, including 5- as G1 and 9- as G4', () => {
  const cases = [[4.333, 0], [4.667, 1], [5.333, 1], [5.667, 2], [6.333, 2], [6.667, 3],
    [7.333, 3], [7.667, 4], [8.667, 4], [9.0, 5]];
  for (const [kp, g] of cases) assert.equal(kpToG(kp), g, `kp ${kp}`);
});
test('kpToG handles two-decimal NOAA values and missing values', () => {
  assert.equal(kpToG(4.67), 1);
  assert.equal(kpToG(8.67), 4);
  assert.equal(kpToG(null), null);
  assert.equal(kpToG(NaN), null);
});

/* ---------- statusFor ---------- */
const statuses = (tier, northern, cases) => {
  for (const [kp, s] of cases) assert.equal(statusFor(kp, tier, northern), s, `${tier} kp ${kp}`);
};
test('tier A thresholds', () => statuses('A', false,
  [[4.0, 'go'], [4.667, 'caution'], [6.333, 'caution'], [7.0, 'park']]));
test('tier B thresholds', () => statuses('B', false,
  [[5.333, 'go'], [5.667, 'caution'], [7.333, 'caution'], [7.667, 'park']]));
test('tier C thresholds', () => statuses('C', false,
  [[6.333, 'go'], [6.667, 'caution'], [8.667, 'caution'], [9.0, 'park']]));
test('northern states are one step stricter', () => {
  statuses('C', true, [[5.667, 'caution'], [7.667, 'park']]);
  statuses('B', true, [[4.0, 'go'], [6.667, 'park']]);
  statuses('A', true, [[3.333, 'go'], [3.667, 'caution']]);
});
test('missing Kp is unknown, never go', () => assert.equal(statusFor(null, 'B'), 'unknown'));
test('tierFor maps a task to its tier', () => {
  assert.equal(tierFor('peanut-digging'), 'A');
  assert.equal(tierFor('row-planting'), 'B');
  assert.equal(tierFor('broadcast-spray'), 'C');
});

/* ---------- windows ---------- */
test('May 2024, tier B: 39 h park window then 3 h caution', () => {
  const w = mergeWindows(buildTimeline(may, 'B', false));
  assert.deepEqual(w.map(pick), [
    { start: '2024-05-10T15:00:00Z', end: '2024-05-12T06:00:00Z', hours: 39, worst: 'park' },
    { start: '2024-05-12T21:00:00Z', end: '2024-05-13T00:00:00Z', hours: 3, worst: 'caution' },
  ]);
  assert.equal(w[0].peakKp, 9);
  assert.equal(w[0].peakG, 5);
  assert.equal(w[0].parkHours, 33);
  assert.equal(w[0].cautionHours, 6);
});
test('May 2024, tier A', () => {
  assert.deepEqual(mergeWindows(buildTimeline(may, 'A', false)).map(pick), [
    { start: '2024-05-10T15:00:00Z', end: '2024-05-12T06:00:00Z', hours: 39, worst: 'park' },
    { start: '2024-05-12T21:00:00Z', end: '2024-05-13T00:00:00Z', hours: 3, worst: 'caution' },
  ]);
});
test('May 2024, tier C: shorter window', () => {
  assert.deepEqual(mergeWindows(buildTimeline(may, 'C', false)).map(pick), [
    { start: '2024-05-10T15:00:00Z', end: '2024-05-12T00:00:00Z', hours: 33, worst: 'park' },
    { start: '2024-05-12T03:00:00Z', end: '2024-05-12T06:00:00Z', hours: 3, worst: 'caution' },
  ]);
});
test('November 2025, tier A: exactly four windows', () => {
  const w = mergeWindows(buildTimeline(nov, 'A', false));
  assert.deepEqual(w.map(pick), [
    { start: '2025-11-12T00:00:00Z', end: '2025-11-12T15:00:00Z', hours: 15, worst: 'park' },
    { start: '2025-11-12T18:00:00Z', end: '2025-11-12T21:00:00Z', hours: 3, worst: 'caution' },
    { start: '2025-11-13T00:00:00Z', end: '2025-11-13T09:00:00Z', hours: 9, worst: 'park' },
    { start: '2025-11-13T12:00:00Z', end: '2025-11-13T15:00:00Z', hours: 3, worst: 'caution' },
  ]);
  assert.deepEqual(w.map(x => x.peakKp), [8.667, 5.667, 7.333, 4.667]);
  assert.equal(w[0].peakG, 4);
  assert.equal(w[0].parkHours, 12);
  assert.equal(w[2].parkHours, 6);
});
test('a missing block between two park blocks splits the window', () => {
  const w = mergeWindows(buildTimeline([
    { start: '2024-05-10T00:00:00Z', kp: 9 },
    { start: '2024-05-10T06:00:00Z', kp: 9 },
  ], 'B', false));
  assert.equal(w.length, 2);
});
test('buildTimeline sorts and removes duplicate starts', () => {
  const t = buildTimeline([
    { start: '2024-05-10T03:00:00Z', kp: 2 },
    { start: '2024-05-10T00:00:00Z', kp: 1 },
    { start: '2024-05-10T03:00:00Z', kp: 3 },
  ], 'B', false);
  assert.deepEqual(t.map(b => b.kp), [1, 3]);
  assert.equal(iso(t[1].end), '2024-05-10T06:00:00Z');
});

/* ---------- next change ---------- */
const T = s => Date.parse(s);
test('nextChange from Go gives the whole coming window', () => {
  const n = nextChange(buildTimeline(may, 'B', false), T('2024-05-10T00:00:00Z'));
  assert.deepEqual([n.status, iso(n.start), n.hours, n.worst], ['park', '2024-05-10T15:00:00Z', 39, 'park']);
});
test('nextChange inside a window gives the next different status and when it clears', () => {
  const n = nextChange(buildTimeline(may, 'B', false), T('2024-05-11T00:00:00Z'));
  assert.deepEqual([n.status, iso(n.start), n.hours, iso(n.clears)],
    ['caution', '2024-05-12T00:00:00Z', 6, '2024-05-12T06:00:00Z']);
});
test('nextChange is null when nothing changes before the data ends', () => {
  assert.equal(nextChange(buildTimeline(may, 'B', false), T('2024-05-12T21:00:00Z')), null);
});
test('nextChange reports a data gap instead of skipping over it', () => {
  const n = nextChange(buildTimeline([
    { start: '2024-05-10T00:00:00Z', kp: 1 },
    { start: '2024-05-10T06:00:00Z', kp: 9 },
  ], 'B', false), T('2024-05-10T00:00:00Z'));
  assert.deepEqual([n.status, iso(n.start)], ['unknown', '2024-05-10T03:00:00Z']);
});

/* ---------- live override ---------- */
const now = T('2026-12-22T07:40:00Z');
const cur = { start: '2026-12-22T06:00:00Z', kp: 2.33, kind: 'predicted' };
test('blockStart floors to the UTC 3-hour block', () =>
  assert.equal(iso(new Date(blockStart(now)).toISOString()), '2026-12-22T06:00:00Z'));
test('higher live Kp overrides the current block and flags a storm', () => {
  const r = applyLive([cur], now, { kp: 6.33, time: T('2026-12-22T07:36:00Z') });
  assert.equal(r.stormNow, true);
  assert.equal(r.blocks[0].kp, 6.33);
  assert.equal(r.blocks[0].kind, 'live');
});
test('lower live Kp never downgrades the forecast', () => {
  const r = applyLive([{ ...cur, kp: 7 }], now, { kp: 2, time: now });
  assert.equal(r.stormNow, false);
  assert.equal(r.blocks[0].kp, 7);
});
test('a stale live reading is ignored', () => {
  const r = applyLive([cur], now, { kp: 9, time: now - 3 * 3600e3 });
  assert.equal(r.stormNow, false);
  assert.equal(r.blocks[0].kp, 2.33);
});

/* ---------- NOAA parsers ---------- */
test('header-row and object layouts parse identically', () => {
  const a = normaliseKpRows([
    ['time_tag', 'kp', 'observed', 'noaa_scale'],
    ['2024-05-10 00:00:00', '4.67', 'observed', null],
    ['2024-05-10 03:00:00', '5.00', 'predicted', 'G1'],
  ]);
  const b = normaliseKpRows([
    { time_tag: '2024-05-10T00:00:00', kp: 4.67, observed: 'observed', noaa_scale: null },
    { time_tag: '2024-05-10T03:00:00', kp: 5.0, observed: 'predicted', noaa_scale: 'G1' },
  ]);
  assert.deepEqual(a, b);
  assert.equal(a.length, 2);
  assert.equal(a[0].kind, 'observed');
});
test('time_tag without Z is UTC', () => {
  const [r] = normaliseKpRows([{ time_tag: '2024-05-10T00:00:00', kp: 1, observed: 'observed' }]);
  assert.equal(Date.parse(r.start), Date.UTC(2024, 4, 10));
});
test('a null kp stays missing rather than becoming 0', () => {
  const [r] = normaliseKpRows([{ time_tag: '2024-05-10T00:00:00', kp: null, observed: 'predicted' }]);
  assert.equal(r.kp, null);
  assert.equal(statusFor(r.kp, 'C'), 'unknown');
});
test('parseAlerts keeps recent geomagnetic headlines, newest first', () => {
  const mk = (t, head, tail = '') => ({ product_id: 'X', issue_datetime: t, message: `Serial Number: 1\r\n\r\n${head} \nmore\n${tail}` });
  const r = parseAlerts([
    mk('2026-12-21 05:00:00.000', 'WARNING: Geomagnetic K-index of 4 expected'),
    mk('2026-12-22 05:38:54.130', 'WATCH: Geomagnetic Storm Category G1 Predicted'),
    mk('2026-12-22 06:00:00.000', 'ALERT: Proton Event', 'poleward of 60 degrees Geomagnetic Latitude'),
    mk('2026-12-10 05:00:00.000', 'WATCH: Geomagnetic Storm Category G4 Predicted'),
  ], now);
  assert.deepEqual(r.map(a => a.headline), [
    'WATCH: Geomagnetic Storm Category G1 Predicted',
    'WARNING: Geomagnetic K-index of 4 expected',
  ]);
  assert.equal(new Date(r[0].time).toISOString(), '2026-12-22T05:38:54.130Z');
});
test('parseLiveKp takes the newest row and prefers estimated_kp', () => {
  const r = parseLiveKp([
    { time_tag: '2026-12-22T07:28:00', kp_index: 5, estimated_kp: 5.33, kp: '5P' },
    { time_tag: '2026-12-22T07:27:00', kp_index: 0, estimated_kp: 0.33, kp: '0P' },
  ]);
  assert.deepEqual(r, { kp: 5.33, time: T('2026-12-22T07:28:00Z') });
  assert.equal(parseLiveKp([]), null);
});
test('parseScales maps forecast days by date and tolerates null scales', () => {
  const r = parseScales({
    '0': { DateStamp: '2026-12-22', G: { Scale: '3', Text: 'strong' } },
    '1': { DateStamp: '2026-12-22', G: { Scale: '0', Text: 'none' } },
    '2': { DateStamp: '2026-12-23', G: { Scale: '1', Text: 'minor' } },
    '3': { DateStamp: '2026-12-24', G: { Scale: null, Text: null } },
  });
  assert.deepEqual(r, { '2026-12-22': 0, '2026-12-23': 1, '2026-12-24': 0 });
});

/* ---------- caching and fallbacks ---------- */
const good = [{ time_tag: '2026-12-22T06:00:00', kp: 2, observed: 'predicted' }];
const store = (init = {}) => { const m = { ...init }; return { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, m }; };
const reply = body => ({ ok: true, json: async () => body });
const web = routes => { const calls = []; const f = async url => { calls.push(url); const k = Object.keys(routes).find(p => url.includes(p)); if (!k) throw new Error('offline'); return reply(routes[k]); }; f.calls = calls; return f; };

test('getFeed stores a network result and reuses it while fresh', async () => {
  const storage = store(); const fetchFn = web({ 'swpc.noaa.gov': good });
  const a = await getFeed('kp-forecast', { fetchFn, storage, now });
  const b = await getFeed('kp-forecast', { fetchFn, storage, now: now + 60e3 });
  assert.equal(a.source, 'network');
  assert.equal(a.fetchedAt, now);
  assert.equal(b.fetchedAt, now);
  assert.equal(fetchFn.calls.length, 1);
});
test('getFeed falls back to an old localStorage copy with its original time', async () => {
  const old = now - 9 * 3600e3;
  const storage = store({ 'ff-cache-kp-forecast': JSON.stringify({ at: old, data: good }) });
  const r = await getFeed('kp-forecast', { fetchFn: web({}), storage, now });
  assert.deepEqual([r.source, r.fetchedAt], ['cache', old]);
});
test('getFeed falls back to the bundled file, then to null', async () => {
  const r = await getFeed('kp-forecast', { fetchFn: web({ 'data/cache/': good }), storage: store(), now });
  assert.equal(r.source, 'bundled');
  assert.equal(await getFeed('kp-forecast', { fetchFn: web({}), storage: store(), now }), null);
});
test('an empty NOAA response does not overwrite a good saved copy', async () => {
  const storage = store({ 'ff-cache-kp-forecast': JSON.stringify({ at: 1, data: good }) });
  const r = await getFeed('kp-forecast', { fetchFn: web({ 'swpc.noaa.gov': [] }), storage, now });
  assert.equal(r.source, 'cache');
});

/* ---------- local-time layout ---------- */
test('fifty states, all with working time zones', () => {
  assert.equal(STATES.length, 50);
  for (const s of STATES) assert.ok(zoneAbbr(now, s.tz), s.code);
});
test('May 2024 window renders as Fri 10 am to Sun 1 am in CDT', () => {
  assert.equal(fmtTime('2024-05-10T15:00:00Z', 'America/Chicago'), 'Fri 10 am');
  assert.equal(fmtTime('2024-05-12T06:00:00Z', 'America/Chicago'), 'Sun 1 am');
  assert.equal(zoneAbbr(T('2024-05-10T15:00:00Z'), 'America/Chicago'), 'CDT');
});
test('day rows use the local start day and mark gaps', () => {
  const t = buildTimeline(may.filter(b => b.start !== '2024-05-10T18:00:00Z'), 'B', false);
  const rows = buildDayRows(t, 'America/Chicago');
  assert.deepEqual(rows.map(r => r.date), ['2024-05-09', '2024-05-10', '2024-05-11', '2024-05-12']);
  assert.deepEqual(rows[1].cells.map(c => c.label), ['1a', '4a', '7a', '10a', '1p', '4p', '7p', '10p']);
  assert.equal(rows[1].cells[4].status, 'unknown');
  assert.deepEqual(rows[0].cells.map(c => c.col), [6, 7]);
});
test('day rows never stack two blocks in one column when clocks change', () => {
  const blocks = Array.from({ length: 24 }, (_, i) => ({ start: new Date(Date.UTC(2026, 9, 31) + i * 108e5).toISOString(), kp: 1 }));
  for (const s of STATES) {
    for (const row of buildDayRows(buildTimeline(blocks, 'B', false), s.tz)) {
      assert.equal(new Set(row.cells.map(c => c.col)).size, row.cells.length, s.code);
    }
  }
});

/* ---------- wording ---------- */
const say = (tier, at) => {
  const timeline = buildTimeline(may, tier, false);
  return changeText({ timeline, now: T(at), tz: 'America/Chicago' });
};
test('changeText before, during and after the storm', () => {
  assert.equal(say('B', '2024-05-10T12:00:00Z'), 'Park from 10 am Fri, about 39 h');
  assert.equal(say('B', '2024-05-11T00:00:00Z'), 'Caution from 7 pm Sat, about 6 h. Clear around 1 am Sun.');
  assert.equal(say('B', '2024-05-12T03:00:00Z'), 'Go from 1 am Sun');
  assert.equal(say('B', '2024-05-12T21:00:00Z'), 'Lasts through 7 pm Sun, maybe longer.');
  assert.equal(say('C', '2024-05-12T06:00:00Z'), 'No Caution or Park through 7 pm Sun.');
});
test('changeText says when a window starts as Caution and turns to Park', () => {
  const timeline = buildTimeline([1, 6, 8].map((kp, i) => ({ start: `2024-05-10T0${i * 3}:00:00Z`, kp })), 'B', false);
  assert.equal(changeText({ timeline, now: T('2024-05-10T00:00:00Z'), tz: 'UTC' }),
    'Caution from 3 am Fri, then Park, about 6 h in all');
});
test('"Is it me or the sun?" blames the sun only when the task is at Caution or worse', () => {
  assert.equal(checkAnswer(9, 'B', false), 'sun');
  assert.equal(checkAnswer(2, 'B', false), 'not-sun');
  assert.equal(checkAnswer(5, 'C', false), 'not-sun');
  assert.equal(checkAnswer(null, 'B', false), 'unknown');
});
test('changeText does not promise an early all-clear when live Kp beats the forecast', () => {
  const timeline = buildTimeline([7, 2].map((kp, i) => ({ start: `2024-05-10T0${i * 3}:00:00Z`, kp })), 'B', false);
  assert.equal(changeText({ timeline, now: T('2024-05-10T00:00:00Z'), tz: 'UTC', stormNow: true }),
    'Go from 3 am Fri, if the storm eases as forecast. It’s running stronger.');
});

/* ---------- robustness ---------- */
test('getFeed still works when the browser blocks localStorage', async () => {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('SecurityError'); } });
  try {
    const r = await getFeed('kp-forecast', { fetchFn: web({ 'swpc.noaa.gov': good }), now });
    assert.equal(r.source, 'network');
  } finally {
    if (before) Object.defineProperty(globalThis, 'localStorage', before); else delete globalThis.localStorage;
  }
});
test('a saved profile with an unknown time zone or task is rejected', () => {
  const p = { state: 'NE', crop: 'Corn', task: 'harvest', correction: 'rtk' };
  assert.equal(isValidProfile(p), true);
  assert.equal(isValidProfile({ ...p, tz: 'America/Denver' }), true);
  assert.equal(isValidProfile({ ...p, tz: 'Mars/Base' }), false);
  assert.equal(isValidProfile({ ...p, task: 'nope' }), false);
});

/* ---------- rows as pictures ---------- */
const nums = d => d.match(/-?\d+(\.\d+)?/g).map(Number);
test('rows are straight for Go, bend for Caution and tangle for Park', () => {
  const spread = st => { const n = nums(rowPath(st, 0, 40, 20)); const ys = n.filter((_, i) => i % 2); return Math.max(...ys) - Math.min(...ys); };
  assert.equal(spread('go'), 0);
  assert.ok(spread('caution') > 0);
  assert.ok(spread('park') > spread('caution'));
});
test('every row leaves a cell where it entered, so neighbours join up', () => {
  for (const st of ['go', 'caution', 'park']) for (const i of [0, 1, 2]) {
    const n = nums(rowPath(st, 0, 40, 20, i));
    assert.deepEqual([n[0], n[1], n.at(-2), n.at(-1)], [0, 20, 40, 20], st);
  }
});

/* ---------- jobs follow the crop ---------- */
const ids = crop => jobsFor(crop).map(t => t.id);
test('each crop only offers jobs that suit it', () => {
  assert.ok(ids('Peanuts').includes('peanut-digging'));
  for (const c of CROPS.filter(c => !['Peanuts', 'Other'].includes(c))) assert.ok(!ids(c).some(id => id.startsWith('peanut')), c);
  assert.deepEqual(ids('Wheat'), ['harvest', 'broadcast-spray', 'spreading', 'tillage', 'drilling']);
  assert.ok(ids('Corn').includes('row-planting') && !ids('Corn').includes('drilling'));
  assert.ok(!ids('Peanuts').includes('row-planting'));
});
test('Other offers every job, and both replay profiles use a job their crop offers', () => {
  assert.equal(ids('Other').length, 11);
  for (const id of ['may-2024', 'nov-2025']) {
    const p = load(id).defaultProfile;
    assert.ok(ids(p.crop).includes(p.task), id);
  }
});
test('an already saved job is kept in the list even if the crop would not offer it', () => {
  assert.ok(jobsFor('Wheat', 'cultivating').some(t => t.id === 'cultivating'));
});

/* ---------- sheet physics ---------- */
test('a flick dismisses the sheet from a short drag, and a flick back up keeps it', () => {
  assert.equal(shouldDismiss(60, 900, 600), true);
  assert.equal(shouldDismiss(60, 0, 600), false);
  assert.equal(shouldDismiss(400, -900, 600), false);
});
test('the spring settles on its target without overshooting', () => {
  let s = { y: 500, v: 0 }, min = 500;
  for (let i = 0; i < 90; i++) { s = springStep(s, 0, 1 / 60); min = Math.min(min, s.y); }
  assert.ok(Math.abs(s.y) < 0.5 && min > -1);
});

/* ---------- replay playback ---------- */
test('playback glides between blocks and stops exactly at the end', () => {
  assert.equal(advance(2, 100, 10, 400), 2.25);
  assert.equal(advance(9.9, 100, 10, 400), 10);
  assert.equal(advance(0, 60_000, 10, 400), 0.25); // a stalled tab must not skip the storm
});
test('the replay clock moves hour by hour and ends when the data ends', () => {
  const t = pos => new Date(clockAt(may, pos)).toISOString();
  const start = Date.parse(may[0].start);
  assert.equal(clockAt(may, 0), start);
  assert.equal(clockAt(may, 1.5) - start, 4 * 3600e3);
  assert.equal(t(may.length), new Date(Date.parse(may.at(-1).start) + 3 * 3600e3).toISOString());
});
test('the slider track is one hard-edged band per run of status', () => {
  const g = statusTrack([{ status: 'go' }, { status: 'go' }, { status: 'park' }, { status: 'go' }]);
  assert.equal(g, 'linear-gradient(90deg, var(--go) 0% 50%, var(--park) 50% 75%, var(--go) 75% 100%)');
});

/* ---------- wording ---------- */
test('copy avoids "a, not b" lines and em dashes', () => {
  const { heuristic, ...copy } = COPY; // the heuristic sentence is fixed by the spec
  for (const line of [...Object.values(copy), ...Object.values(ADVICE).flatMap(Object.values), ...Object.values(CORRECTION_ADVICE)]) {
    assert.doesNotMatch(line, /, not |—|\bnot (just|only)\b|rather than/i);
  }
  assert.match(COPY.outlook, /^[A-Z].* .*\.$/);
});

/* ---------- tractor follows the scroll ---------- */
test('the drive starts once the field is half in view, ends as it leaves, and reverses', () => {
  const page = { top: 700, height: 270, view: 800, bar: 0 };
  assert.equal(scrollProgress(0, page), 0);
  assert.equal(scrollProgress(35, page), 0);
  assert.equal(scrollProgress(435, page), 0.5);
  assert.equal(scrollProgress(5000, page), 1);
  assert.equal(scrollProgress(0, { ...page, top: 300 }), 0); // field already in view at the top of the page
});
test('the tractor stays inside the visible part of the field on phone and desktop', () => {
  for (const [w, h, left, right] of [[390, 270, 405, 795], [1280, 290, 0, 1200]]) {
    const a = tractorX(0, w, h), b = tractorX(1, w, h);
    assert.ok(a > left + 56 && b > a + 200 && b < right, `${w}: ${a} to ${b}`);
  }
});
test('on a very wide window the tractor still starts near the left and ends near the right', () => {
  const at = p => (tractorX(p, 1920, 300) - 600) * (300 / 270) + 960; // to screen pixels
  assert.ok(at(0) > 0 && at(0) < 1920 * 0.3 && at(1) > 1920 * 0.85 && at(1) < 1920);
});
test('it holds its line on Go and wanders more in Park than in Caution', () => {
  const spread = s => { const ys = Array.from({ length: 200 }, (_, i) => wander(s, i * 5).y); return Math.max(...ys) - Math.min(...ys); };
  assert.equal(spread('go'), 0);
  assert.ok(spread('caution') > 0 && spread('park') > spread('caution'));
});
