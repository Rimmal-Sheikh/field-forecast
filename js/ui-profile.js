// Farm profile: one screen, four choices.
import { CROPS, TASKS, TIER_NAMES, CORRECTIONS, COPY, esc, taskById, correctionById } from './config.js';
import { STATES, TIME_ZONES, stateByCode } from './states.js';
import { LOGO } from './ui-forecast.js';

const KEY = 'ff-profile';

export const isValidProfile = p => Boolean(p && stateByCode(p.state) && CROPS.includes(p.crop)
  && taskById(p.task) && correctionById(p.correction)
  && (!p.tz || TIME_ZONES.some(([id]) => id === p.tz)));

export function loadProfile() {
  try {
    const p = JSON.parse(localStorage.getItem(KEY));
    return isValidProfile(p) ? p : null;
  } catch { return null; }
}
export function saveProfile(p) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* private mode: lasts for this visit */ }
}

const radio = (name, value, label, checked, cls) => `
  <label class="${cls}"><input type="radio" name="${name}" value="${esc(value)}" required ${checked ? 'checked' : ''}><span>${esc(label)}</span></label>`;

export function renderProfile(root, { profile, onSave, onReplay, onCancel }) {
  const p = profile ?? {};
  root.innerHTML = `
    <form class="profile" id="profile-form">
      <header class="brand">${LOGO}<div><h1>Field Forecast</h1><p>Will GPS hold for the work you have planned?</p></div></header>

      <label class="field"><span class="q">State</span>
        <select name="state" required>
          <option value="">Choose your state</option>
          ${STATES.map(s => `<option value="${s.code}" ${s.code === p.state ? 'selected' : ''}>${s.name}</option>`).join('')}
        </select>
      </label>

      <fieldset><legend class="q">Crop</legend>
        <div class="chips">${CROPS.map(c => radio('crop', c, c, c === p.crop, 'chip')).join('')}</div>
      </fieldset>

      <fieldset><legend class="q">What are you doing this week?</legend>
        ${['A', 'B', 'C'].map(tier => `
          <h3 class="group">${TIER_NAMES[tier]}</h3>
          <div class="options">${TASKS.filter(t => t.tier === tier).map(t => radio('task', t.id, t.label, t.id === p.task, 'option')).join('')}</div>`).join('')}
      </fieldset>

      <fieldset aria-describedby="corr-help"><legend class="q">GPS correction</legend>
        <div class="options">${CORRECTIONS.map(c => radio('correction', c.id, c.label, c.id === p.correction, 'option')).join('')}</div>
        <p class="fine" id="corr-help">${esc(COPY.correctionHelp)}</p>
        <p class="note" id="waas-note" role="status" hidden>${esc(COPY.waasWarning)}</p>
      </fieldset>

      <details class="tz" ${p.tz ? 'open' : ''}><summary>Farm near a time zone line?</summary>
        <label class="field"><span>Show times in</span>
          <select name="tz"><option value="">My state's main time zone</option>
            ${TIME_ZONES.map(([id, n]) => `<option value="${id}" ${id === p.tz ? 'selected' : ''}>${n}</option>`).join('')}
          </select>
        </label>
      </details>

      <button class="btn primary" type="submit">Show my forecast</button>
      ${onCancel ? '<button class="btn" type="button" id="cancel">Back without saving</button>' : ''}
      <button class="link" type="button" id="just-looking">Just looking? Replay the May 2024 storm →</button>
      <p class="fine">Your choices stay on this device.</p>
    </form>`;

  const form = root.querySelector('form');
  const read = () => Object.fromEntries(new FormData(form));
  const checkWaas = () => {
    const f = read();
    form.querySelector('#waas-note').hidden = !(f.correction === 'waas' && taskById(f.task)?.tier === 'A');
  };
  form.addEventListener('change', checkWaas);
  checkWaas();
  form.addEventListener('submit', e => { e.preventDefault(); onSave(read()); });
  form.querySelector('#just-looking').addEventListener('click', onReplay);
  form.querySelector('#cancel')?.addEventListener('click', onCancel);
}
