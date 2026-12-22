// About, "How we decide", sources, and the mock alert sign-up.
import { COPY, G_LEVELS, LINKS, SOURCES, TIER_NAMES, TIER_TABLE, esc } from './config.js';
import { icon } from './ui-forecast.js';

const span = (from, to) => (from === to ? `G${from}` : `G${from}–G${to}`);

export function openAbout(openSheet) {
  openSheet('How we decide', `
    <p>NOAA scores solar storms from G1 to G5. How much that matters depends on the job.</p>
    <div class="scroll"><table>
      <thead><tr><th>Your task</th><th>${icon('go')} Go</th><th>${icon('caution')} Caution</th><th>${icon('park')} Park</th></tr></thead>
      <tbody>${Object.entries(TIER_TABLE).map(([t, r]) => `<tr><th>${TIER_NAMES[t]}</th>
        <td>${span(0, r.caution - 1)}</td><td>${span(r.caution, r.park - 1)}</td><td>${r.park === 5 ? 'G5' : `G${r.park}+`}</td></tr>`).join('')}</tbody>
    </table></div>
    <p class="note">${esc(COPY.heuristic)}</p>
    <h3>Up north</h3>
    <p>${esc(COPY.northern)}</p>
    <h3>NOAA's storm scale</h3>
    <div class="scroll"><table>
      <thead><tr><th>Level</th><th>Kp</th><th>GPS effect, per NOAA</th><th>Days in 11 years</th></tr></thead>
      <tbody>${G_LEVELS.map(l => `<tr><th>G${l.g} ${l.name}</th><td>${l.kp}</td><td>${l.impact}</td><td>${l.freq.replace(' days', '')}</td></tr>`).join('')}</tbody>
    </table></div>
    <p>The Kp behind it is one number for the whole planet, every 3 hours. It can't tell you exact outage times or how many inches you'll be off.</p>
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
