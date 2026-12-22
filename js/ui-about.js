// About, "How we decide", sources, and the mock alert sign-up.
import { COPY, G_LEVELS, LINKS, SOURCES, TIER_NAMES, TIER_TABLE, esc } from './config.js';
import { icon } from './ui-forecast.js';

const span = (from, to) => (from === to ? `G${from}` : `G${from}–G${to}`);

export function openAbout(openSheet) {
  openSheet('How we decide', `
    <p>Every 3 hours NOAA rates how disturbed Earth's magnetic field is, as a number called Kp. We turn that into Go, Caution or Park for your task.</p>
    <h3>Our rule</h3>
    <div class="scroll"><table>
      <thead><tr><th>Your task</th><th>${icon('go')} Go</th><th>${icon('caution')} Caution</th><th>${icon('park')} Park</th></tr></thead>
      <tbody>${Object.entries(TIER_TABLE).map(([t, r]) => `<tr><th>${TIER_NAMES[t]}</th>
        <td>${span(0, r.caution - 1)}</td><td>${span(r.caution, r.park - 1)}</td><td>${r.park === 5 ? 'G5' : `G${r.park}+`}</td></tr>`).join('')}</tbody>
    </table></div>
    <p class="note"><strong>${esc(COPY.heuristic)}</strong></p>
    <p>G0 means below NOAA's storm scale. Your GPS correction type changes the advice we show, not the rule.</p>
    <h3>Northern states</h3>
    <p>${esc(COPY.northern)}</p>
    <h3>NOAA's storm scale</h3>
    <div class="scroll"><table>
      <thead><tr><th>Level</th><th>Kp</th><th>Effect on satellite navigation, per NOAA</th><th>Days per 11-year cycle</th></tr></thead>
      <tbody>${G_LEVELS.map(l => `<tr><th>G${l.g} ${l.name}</th><td>${l.kp}</td><td>${l.impact}</td><td>${l.freq.replace(' days', '')}</td></tr>`).join('')}</tbody>
    </table></div>
    <h3>What this can't tell you</h3>
    <p>Kp is one number for the whole planet, every 3 hours. We can't give exact outage times or how many inches you'll be off. Treat this as a planning outlook.</p>
    <h3>Why we built it</h3>
    <p>${esc(COPY.problem)}</p>
    <h3>Sources</h3>
    <ul class="sources">${SOURCES.map(([name, url, what]) => `<li><a href="${url}" target="_blank" rel="noopener">${esc(name)}</a>${what ? `: ${esc(what)}` : ''}</li>`).join('')}</ul>
    <p class="fine">${esc(COPY.disclaimer)}</p>`);
}

export function openAlertsDemo(openSheet) {
  const body = openSheet('Get alerts', `
    <form class="stack" novalidate>
      <label class="field"><span>Phone or email</span><input type="text" autocomplete="off" placeholder="you@example.com"></label>
      <button class="btn primary" type="submit">Text me when a Park window is forecast for my task</button>
      <p class="note" role="status">${esc(COPY.alertsDemo)}</p>
    </form>`);
  body.querySelector('form').addEventListener('submit', e => {
    e.preventDefault();
    e.target.reset(); // nothing is read, stored or sent
    e.target.querySelector('[role=status]').textContent = `${COPY.alertsDemo} Nothing you typed was saved.`;
  });
}
