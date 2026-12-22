// PURE decision functions: no DOM, no network, no clock. All cut-offs come from config.js.
import {
  KP_CUTOFFS, TIER_TABLE, NORTHERN_TIER, NORTHERN_A_CAUTION_KP, LIVE_MAX_AGE_MS, taskById,
} from './config.js';

export const HOUR = 3_600_000;
export const BLOCK = 3 * HOUR;
const isStorm = s => s === 'caution' || s === 'park';
const iso = ms => new Date(ms).toISOString();

export function kpToG(kp) {
  if (kp == null || Number.isNaN(kp)) return null;
  const hit = KP_CUTOFFS.find(([min]) => kp >= min);
  return hit ? hit[1] : 0;
}

export const tierFor = taskId => taskById(taskId).tier;

export function statusFor(kp, tier, northern = false) {
  const g = kpToG(kp);
  if (g == null) return 'unknown';
  const row = TIER_TABLE[northern ? NORTHERN_TIER[tier] : tier];
  if (g >= row.park) return 'park';
  if (g >= row.caution) return 'caution';
  if (northern && tier === 'A' && kp >= NORTHERN_A_CAUTION_KP) return 'caution';
  return 'go';
}

/** Start (ms) of the UTC 3-hour block containing t. */
export const blockStart = t => Math.floor(t / BLOCK) * BLOCK;

export function buildTimeline(blocks, tier, northern = false) {
  const byStart = new Map(blocks.map(b => [Date.parse(b.start), b]));
  return [...byStart].sort(([a], [b]) => a - b).map(([ms, b]) => ({
    start: iso(ms), end: iso(ms + BLOCK), kp: b.kp, g: kpToG(b.kp),
    status: statusFor(b.kp, tier, northern), kind: b.kind,
  }));
}

/** Merge touching Caution/Park blocks. A missing block breaks a window. */
export function mergeWindows(timeline) {
  const windows = [];
  let w = null;
  for (const b of timeline) {
    if (!isStorm(b.status)) { w = null; continue; }
    if (!w || w.end !== b.start) {
      w = { start: b.start, end: b.start, hours: 0, parkHours: 0, cautionHours: 0, peakKp: b.kp, peakG: b.g, worst: 'caution' };
      windows.push(w);
    }
    const h = (Date.parse(b.end) - Date.parse(b.start)) / HOUR;
    w.end = b.end;
    w.hours += h;
    w[`${b.status}Hours`] += h;
    if (b.status === 'park') w.worst = 'park';
    if (b.kp > w.peakKp) { w.peakKp = b.kp; w.peakG = b.g; }
  }
  return windows;
}

/**
 * First status change after the block containing `now`, or null if none before the data ends.
 * → { status, start, hours, worst?, clears? }
 *   entering a storm: hours and worst describe the whole window
 *   already in one:   hours is the length of the next status; clears is when the window ends
 */
export function nextChange(timeline, now) {
  const at = blockStart(now);
  const byStart = new Map(timeline.map(b => [Date.parse(b.start), b]));
  const statusAt = t => byStart.get(t)?.status ?? 'unknown';
  const last = timeline.length ? Date.parse(timeline.at(-1).start) : -Infinity;
  const from = statusAt(at);
  let t = at + BLOCK;
  while (t <= last && statusAt(t) === from) t += BLOCK;
  if (t > last) return null;

  const status = statusAt(t);
  const windows = mergeWindows(timeline);
  const covering = ms => windows.find(w => Date.parse(w.start) <= ms && ms < Date.parse(w.end));
  if (isStorm(status) && !isStorm(from)) {
    const w = covering(t);
    return { status, start: iso(t), hours: w.hours, worst: w.worst };
  }
  let end = t;
  while (end <= last && statusAt(end) === status) end += BLOCK;
  const change = { status, start: iso(t), hours: (end - t) / HOUR };
  const clears = isStorm(from) && covering(at)?.end;
  if (clears && Date.parse(clears) <= last) change.clears = clears;
  return change;
}

export const isLiveFresh = (live, now) => Boolean(live) && Math.abs(now - live.time) <= LIVE_MAX_AGE_MS;

/**
 * Use the live reading for the current block when it is a higher G-level than forecast,
 * or when NOAA's forecast has no entry for the current block.
 */
export function applyLive(blocks, now, live) {
  if (!isLiveFresh(live, now)) return { blocks, stormNow: false };
  const at = blockStart(now);
  const forecastG = kpToG(blocks.find(b => Date.parse(b.start) === at)?.kp);
  const liveG = kpToG(live.kp);
  if (forecastG != null && liveG <= forecastG) return { blocks, stormNow: false };
  return {
    blocks: [...blocks.filter(b => Date.parse(b.start) !== at), { start: iso(at), kp: live.kp, kind: 'live' }],
    stormNow: liveG > (forecastG ?? 0),
  };
}
