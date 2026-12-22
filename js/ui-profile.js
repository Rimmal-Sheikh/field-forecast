// Farm profile: one screen, four choices.
import { CROPS, TIER_NAMES, jobsFor, CORRECTIONS, COPY, esc, taskById, correctionById } from './config.js';
import { STATES, TIME_ZONES, stateByCode } from './states.js';
import { scene, sun, waves, wordmark } from './art.js';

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

const jobChips = (jobs, picked) => ['A', 'B', 'C'].map(tier => [tier, jobs.filter(t => t.tier === tier)])
  .filter(([, list]) => list.length)
  .map(([tier, list]) => `<h3>${TIER_NAMES[tier]}</h3>
    <div class="chips">${list.map(t => radio('task', t.id, t.label, t.id === picked, 'chip')).join('')}</div>`).join('');

export function renderProfile(root, { profile, onSave, onReplay, onForecast }) {
  const p = profile ?? {};
  root.innerHTML = `
    <div class="screen"><div id="hero" class="sky-go intro">
      <div class="wrap"><h1>${wordmark()}</h1><p>${esc(COPY.tagline)}</p>
        ${onForecast ? '<button class="btn" type="button" id="forecast">See my forecast</button>' : ''}
        <button class="${onForecast ? 'link' : 'btn'}" type="button" id="start">${onForecast ? 'Change my farm' : 'Set up my farm'}</button>
        <button class="link" type="button" id="just-looking">See the storm that stopped tractors</button></div>
      <div id="face">${waves('go')}${sun('go')}</div><div id="scene">${scene('go')}</div>
    </div></div>
    <form class="profile wrap" id="profile-form">
      <label><span class="q">Where's the farm?</span>
        <select name="state" required>
          <option value="">Pick a state</option>
          ${STATES.map(s => `<option value="${s.code}" ${s.code === p.state ? 'selected' : ''}>${s.name}</option>`).join('')}
        </select>
      </label>
      <fieldset><legend class="q">What's in the ground?</legend>
        <div class="chips">${CROPS.map(c => radio('crop', c, c, c === p.crop, 'chip')).join('')}</div>
      </fieldset>
      <fieldset id="job" ${p.crop ? '' : 'hidden'}><legend class="q">What's the job this week?</legend>
        <div id="jobs">${p.crop ? jobChips(jobsFor(p.crop, p.task), p.task) : ''}</div>
      </fieldset>
      <fieldset aria-describedby="corr-help"><legend class="q">What steers the tractor?</legend>
        <div class="chips">${CORRECTIONS.map(c => radio('correction', c.id, c.label, c.id === p.correction, 'chip')).join('')}</div>
        <p class="fine" id="corr-help">${esc(COPY.correctionHelp)}</p>
        <p class="note" id="waas-note" role="status" hidden>${esc(COPY.waasWarning)}</p>
      </fieldset>
      <details class="tz" ${p.tz ? 'open' : ''}><summary>Near a time zone line?</summary>
        <select name="tz" aria-label="Show times in"><option value="">My state's main time zone</option>
          ${TIME_ZONES.map(([id, n]) => `<option value="${id}" ${id === p.tz ? 'selected' : ''}>${n}</option>`).join('')}
        </select>
      </details>
      <button class="btn" type="submit">Show my forecast</button>
      ${onForecast ? '<button class="link" type="button" id="cancel">Never mind</button>' : ''}
    </form>`;

  const form = root.querySelector('form');
  const read = () => Object.fromEntries(new FormData(form));
  const checkWaas = () => {
    const f = read();
    form.querySelector('#waas-note').hidden = !(f.correction === 'waas' && taskById(f.task)?.tier === 'A');
  };
  form.addEventListener('change', e => {
    if (e.target.name === 'crop') { // new crop, new jobs; keep the picked job if it still fits
      form.querySelector('#jobs').innerHTML = jobChips(jobsFor(e.target.value), read().task);
      form.querySelector('#job').hidden = false;
    }
    checkWaas();
  });
  checkWaas();
  form.addEventListener('submit', e => { e.preventDefault(); onSave(read()); });
  root.querySelector('#start').addEventListener('click', () => form.scrollIntoView({
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
  }));
  root.querySelector('#just-looking').addEventListener('click', onReplay);
  form.querySelector('#cancel')?.addEventListener('click', onForecast);
  root.querySelector('#forecast')?.addEventListener('click', onForecast);
}
