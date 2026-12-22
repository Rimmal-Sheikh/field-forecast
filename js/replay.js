// Replay scenarios: real historical Kp from GFZ Potsdam (CC BY 4.0).
import { esc } from './config.js';

export const SCENARIOS = [
  { id: 'may-2024', title: 'Gannon storm · 10–12 May 2024', note: 'G5 extreme, during peak corn planting' },
  { id: 'nov-2025', title: 'November superstorm · 11–13 Nov 2025', note: 'G4 severe, shown as if it hit peanut digging' },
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
    <p>See what the plan would have looked like, using Kp as it was measured.</p>
    <div class="stack">${SCENARIOS.map(s => `
      <button type="button" class="btn pick" data-id="${s.id}"><strong>${esc(s.title)}</strong><span>${esc(s.note)}</span></button>`).join('')}
    </div>
    <p class="fine">Data: GFZ Potsdam Kp index (CC BY 4.0).</p>`);
  body.querySelectorAll('[data-id]').forEach(b => b.addEventListener('click', () => onPick(b.dataset.id)));
}
