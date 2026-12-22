// Replay scenarios: real historical Kp from GFZ Potsdam (CC BY 4.0).
import { esc } from './config.js';

export const SCENARIOS = [
  { id: 'may-2024', title: 'Gannon storm · 10–12 May 2024', note: 'G5 extreme, during peak corn planting' },
  { id: 'nov-2025', title: 'November superstorm · 11–13 Nov 2025', note: 'G4 severe. What if it had hit peanut digging?' },
];

export async function loadScenario(id) {
  const res = await fetch(`data/replay-${id}.json`);
  if (!res.ok) throw new Error(`Replay ${id}: HTTP ${res.status}`);
  const scenario = await res.json();
  scenario.blocks = scenario.blocks.map(b => ({ ...b, kind: 'observed' }));
  return scenario;
}

export function openReplayPicker(openSheet, onPick) {
  const body = openSheet('Replay a real storm', `
    <div class="stack">${SCENARIOS.map(s => `
      <button type="button" class="btn pick" data-id="${s.id}"><strong>${esc(s.title)}</strong><span>${esc(s.note)}</span></button>`).join('')}
    </div>
    <p class="fine">Kp from GFZ Potsdam, CC BY 4.0</p>`);
  body.querySelectorAll('[data-id]').forEach(b => b.addEventListener('click', () => onPick(b.dataset.id)));
}

/* ---------- playback: position is a fraction of a block, so time flows between readings ---------- */
export const advance = (pos, ms, count, blockMs) => Math.min(count, pos + Math.min(ms, 100) / blockMs);

/** Whole hours, so the clock ticks 10 am, 11 am, 12 pm. */
export function clockAt(blocks, pos) {
  const i = Math.min(blocks.length - 1, Math.floor(pos));
  return Date.parse(blocks[i].start) + Math.floor((pos - i) * 3 + 1e-6) * 3600e3;
}

/** The storm painted along the slider. */
export function statusTrack(timeline) {
  const pct = i => `${+((i / timeline.length) * 100).toFixed(2)}%`;
  const bands = [];
  timeline.forEach((b, i) => {
    if (b.status !== timeline[i - 1]?.status) bands.push([b.status, i, i + 1]);
    else bands.at(-1)[2] = i + 1;
  });
  return `linear-gradient(90deg, ${bands.map(([s, a, z]) => `var(--${s}) ${pct(a)} ${pct(z)}`).join(', ')})`;
}
