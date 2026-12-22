// "Is it me or the sun?"
import { COPY, LINKS, esc, gName, taskName } from './config.js';
import { isLiveFresh, kpToG, statusFor } from './decide.js';
import { fmtClock, fmtTime } from './states.js';
import { fmtKp, icon, setHTML } from './ui-forecast.js';

const LOG_KEY = 'ff-log';
const TITLE = 'Is it me or the sun?';

export function checkAnswer(kp, tier, northern) {
  const s = statusFor(kp, tier, northern);
  if (s === 'unknown') return 'unknown';
  return s === 'go' ? 'not-sun' : 'sun';
}

function reading(v) {
  if (v.mode === 'replay') return { kp: v.current.kp, name: 'replay Kp', when: `measured ${fmtTime(v.now, v.tz)}, GFZ Potsdam` };
  if (isLiveFresh(v.live, v.now)) {
    const min = Math.max(0, Math.round((v.now - v.live.time) / 60000));
    return { kp: v.live.kp, name: 'live Kp', when: `NOAA, ${fmtClock(v.live.time, v.tz)} (${min} min ago)` };
  }
  return { kp: v.current?.kp ?? null, name: 'forecast Kp', when: `NOAA forecast ${v.fetchedText}. No live reading available` };
}

const readLog = () => { try { const l = JSON.parse(localStorage.getItem(LOG_KEY)); return Array.isArray(l) ? l : []; } catch { return []; } };

function html(v) {
  const r = reading(v);
  const g = kpToG(r.kp);
  const answer = checkAnswer(r.kp, v.tier, v.northern);
  const inline = r.kp == null ? '' : `${r.name} ${fmtKp(r.kp)}${g ? `, ${gName(g)}` : ''}`;
  const yours = 'Check your receiver, correction subscription, base station or cellular link.';
  const text = {
    sun: [COPY.sunYes, `Space weather is disturbing GPS ${v.mode === 'replay' ? 'at this point in the storm' : 'right now'} (${inline}). This isn't your equipment.`],
    'not-sun': [COPY.sunNo, g
      ? `There is some space weather (${inline}), but normally not enough to trouble ${taskName(v.profile.task).toLowerCase()}. ${yours}`
      : `Space weather is quiet (${inline}). ${yours}`],
    unknown: [COPY.sunUnknown, `There is no Kp reading for this moment. ${yours}`],
  }[answer];
  const usesRtk = ['rtk', 'unsure'].includes(v.profile.correction);
  const alert = v.alerts?.[0];
  const log = readLog();
  return `
    <p class="answer ${{ sun: 'park', 'not-sun': 'go', unknown: 'unknown' }[answer]}">${text[0]}</p>
    <p>${esc(text[1])}</p>
    ${answer === 'sun' && usesRtk ? `<p class="note">${esc(COPY.rtkTip)} <a href="${LINKS.dealer}" target="_blank" rel="noopener">Source: Precision Farming Dealer</a></p>` : ''}
    ${r.kp == null ? '' : `<p class="fine">Kp ${fmtKp(r.kp)} (${gName(g)}) · ${esc(r.when)}</p>`}
    ${alert ? `<p class="fine">Latest NOAA geomagnetic message: ${esc(alert.headline)} (issued ${fmtClock(alert.time, v.tz)})</p>` : ''}
    <p class="fine">Kp is a global index. It can't rule out a local problem.</p>
    ${v.mode === 'live' ? `<button type="button" class="btn" data-log>Log this GPS problem</button>
      ${log.length ? `<h3>Your log</h3><ul class="log">${log.slice(-5).reverse().map(l => `<li>${fmtClock(l.t, v.tz)}: GPS problem observed${l.kp == null ? '' : `, Kp ${fmtKp(l.kp)}`}</li>`).join('')}</ul>` : ''}` : ''}`;
}

export function openCheck(openSheet, v) {
  const body = openSheet(TITLE, '<div data-check></div>');
  const el = body.querySelector('[data-check]');
  let current = v;
  setHTML(el, html(v));
  el.addEventListener('click', e => {
    if (!e.target.closest('[data-log]')) return;
    try { localStorage.setItem(LOG_KEY, JSON.stringify([...readLog(), { t: Date.now(), kp: reading(current).kp }].slice(-100))); } catch { return; }
    setHTML(el, html(current));
    el.querySelector('[data-log]').textContent = 'Logged on this device ✓';
  });
  return next => { current = next; if (el.isConnected) setHTML(el, html(next)); };
}
