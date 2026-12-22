// Main forecast screen: today card, 3-day timeline, windows list.
import {
  STATUS, ADVICE, CORRECTION_ADVICE, COPY, LINKS, TASKS, CORRECTIONS, OTHER_WORK, TIER_NAMES,
  esc, gName, taskName, correctionById,
} from './config.js';
import { BLOCK, HOUR, blockStart, nextChange, statusFor } from './decide.js';
import { timeParts, fmtTime, fmtHour, fmtClock, zoneAbbr, stateByCode } from './states.js';

export const LOGO = `<svg class="logo" viewBox="0 0 64 64" width="48" height="48" aria-hidden="true">
  <circle cx="40" cy="24" r="13" fill="#d97706"/>
  <path d="M40 3v5M40 40v3M61 24h-5M55 9l-4 4M25 9l4 4" stroke="#d97706" stroke-width="3" stroke-linecap="round"/>
  <path d="M10 28h17l4 12h17a4 4 0 0 1 4 4v8H8V40h2z" fill="#1c1917"/><path d="M14 32h10l3 8H14z" fill="#fafaf7"/>
  <path d="M43 40v-9" stroke="#1c1917" stroke-width="3" stroke-linecap="round"/>
  <circle cx="18" cy="50" r="10" fill="#1c1917" stroke="#fafaf7" stroke-width="2"/><circle cx="18" cy="50" r="3.5" fill="#fafaf7"/>
  <circle cx="46" cy="54" r="6.5" fill="#1c1917" stroke="#fafaf7" stroke-width="2"/><circle cx="46" cy="54" r="2" fill="#fafaf7"/></svg>`;

const shape = {
  go: '<circle cx="12" cy="12" r="11" fill="currentColor"/><path d="M6.5 12.5l3.7 3.7 7.3-8" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
  caution: '<path d="M12 1.5L23.5 22H.5z" fill="currentColor"/><path d="M12 9v6" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/><circle cx="12" cy="18.6" r="1.5" fill="#fff"/>',
  park: '<path d="M7.4 1h9.2L23 7.4v9.2L16.6 23H7.4L1 16.6V7.4z" fill="currentColor"/><path d="M6.5 12h11" stroke="#fff" stroke-width="3.2" stroke-linecap="round"/>',
  unknown: '<circle cx="12" cy="12" r="11" fill="currentColor"/><path d="M7.5 12h9" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>',
};
export const icon = status => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${shape[status]}</svg>`;
export const fmtKp = kp => Number(kp).toFixed(1);
export const kpText = kp => (kp == null ? 'No Kp value' : `Kp ${fmtKp(kp)}`);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const localDate = (t, tz) => {
  const p = timeParts(t, tz);
  return `${p.year}-${String(MONTHS.indexOf(p.month) + 1).padStart(2, '0')}-${p.day.padStart(2, '0')}`;
};

/** Group blocks by the local day they start in, filling gaps with "unknown" cells. */
export function buildDayRows(timeline, tz) {
  if (!timeline.length) return [];
  const byStart = new Map(timeline.map(b => [Date.parse(b.start), b]));
  const rows = [];
  for (let t = Date.parse(timeline[0].start); t <= Date.parse(timeline.at(-1).start); t += BLOCK) {
    const p = timeParts(t, tz);
    const date = localDate(t, tz);
    let row = rows.at(-1);
    if (row?.date !== date) rows.push(row = { date, title: `${p.weekday}, ${p.month} ${p.day}`, cells: [] });
    const block = byStart.get(t)
      ?? { start: new Date(t).toISOString(), end: new Date(t + BLOCK).toISOString(), kp: null, g: null, status: 'unknown' };
    // Clock changes can put two starts in one 3-hour column; push the later one along.
    const col = Math.max(Math.floor(p.hour24 / 3), (row.cells.at(-1)?.col ?? -1) + 1);
    row.cells.push({ ...block, col, label: `${p.hour}${p.ap[0]}` });
  }
  return rows;
}

const hourDay = (t, tz) => `${fmtHour(t, tz)} ${timeParts(t, tz).weekday}`;

export function changeText({ timeline, now, tz, stormNow }) {
  const n = nextChange(timeline, now);
  const at = blockStart(now);
  const current = timeline.find(b => Date.parse(b.start) === at)?.status ?? 'unknown';
  if (!n) {
    const end = timeline.length ? hourDay(timeline.at(-1).end, tz) : null;
    if (current === 'go') return `No Caution or Park through ${end}.`;
    if (current === 'unknown') return '';
    return `Runs to the end of the data (${end}). It may last longer.`;
  }
  const name = STATUS[n.status].name;
  const from = `Next change: ${name} from ${hourDay(n.start, tz)}`;
  if (stormNow) return `${from}. ${COPY.strongerThanForecast}`;
  if (n.status === 'go' || n.status === 'unknown') return from;
  if (n.worst && n.worst !== n.status) return `${from}, then ${STATUS[n.worst].name}. About ${n.hours} h in all`;
  if (n.clears) return `${from}, about ${n.hours} h. Clear from about ${hourDay(n.clears, tz)}.`;
  return `${from}, about ${n.hours} h`;
}

const range = (b, tz) => `${fmtTime(b.start, tz)}–${fmtHour(b.end, tz)}`;
const kindText = { observed: 'observed', predicted: 'predicted', live: 'live reading' };
const link = (url, text) => `<a href="${url}" target="_blank" rel="noopener">${esc(text)}</a>`;

/* ---------- pieces ---------- */
function sourceLine(v) {
  const b = v.current;
  const kp = b?.kp == null ? '' : `${b.kind === 'live' ? 'Live ' : ''}Kp ${fmtKp(b.kp)} (${gName(b.g)}) · `;
  if (v.mode === 'replay') return `${kp}measured ${range(b, v.tz)} · Replay data: GFZ Potsdam`;
  if (b?.kind === 'live') return `${kp}NOAA reading at ${fmtClock(v.live.time, v.tz)} · forecast ${v.fetchedText}`;
  return `${kp}NOAA forecast ${v.fetchedText}`;
}

function todayHtml(v) {
  const status = v.current?.status ?? 'unknown';
  const s = STATUS[status];
  const storm = status === 'caution' || status === 'park';
  const change = changeText(v);
  const when = v.mode === 'replay' ? `Replay time: ${fmtTime(v.now, v.tz)}` : 'Right now';
  return `<div class="today ${status}">
    ${v.stormNow ? '<p class="storm-now">Storm happening now: live Kp is above the forecast</p>' : ''}
    <p class="for">${when} · ${esc(taskName(v.profile.task))}</p>
    <p class="word">${icon(status)}<span>${s.word}</span></p>
    <p class="headline">${esc(s.headline)}</p>
    ${storm ? `<p>${esc(ADVICE[status][v.tier])}</p><p>${esc(CORRECTION_ADVICE[v.profile.correction])}</p>` : ''}
    ${v.tier === 'A' && v.profile.correction === 'waas' ? `<p class="note">${esc(COPY.waasWarning)}</p>` : ''}
    ${change ? `<p class="next">${esc(change)}</p>` : ''}
    <p class="fine">${esc(sourceLine(v))}</p>
    <p class="fine">${esc(COPY.outlook)}</p>
  </div>`;
}

function cellHtml(c, v, at) {
  const t = Date.parse(c.start);
  const s = STATUS[c.status];
  const p = timeParts(t, v.tz);
  const day = new Date(`${localDate(t, v.tz)}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
  const label = c.kp == null
    ? `${day} ${p.hour} ${p.dayPeriod}, no data`
    : `${day} ${fmtHour(c.start, v.tz).toUpperCase()} to ${fmtHour(c.end, v.tz).toUpperCase()}, ${s.name}, Kp ${fmtKp(c.kp)}, ${gName(c.g)}, ${kindText[c.kind]}`;
  const now = t === at;
  return `<div class="slot" style="grid-column:${c.col + 1}">
    <span class="hr" aria-hidden="true">${c.label}</span>
    <button type="button" class="cell ${c.status}${t < at ? ' past' : ''}${now ? ' now' : ''}" data-start="${c.start}"
      tabindex="${now ? 0 : -1}" ${now ? 'aria-current="time"' : ''} aria-label="${esc(label)}">${s.letter}</button></div>`;
}

function timelineHtml(v) {
  const at = blockStart(v.now);
  const rows = buildDayRows(v.timeline, v.tz).filter(r => v.mode === 'replay' || r.date >= localDate(v.now, v.tz));
  const hasGap = rows.some(r => r.cells.some(c => c.status === 'unknown'));
  return rows.map(r => {
    const g = v.scales?.[r.date];
    return `<div class="day"><h3>${r.title}${g ? `<span class="badge">NOAA: ${gName(g)} storm expected, 24 h from ${fmtTime(`${r.date}T00:00:00Z`, v.tz)}</span>` : ''}</h3>
      <div class="cells">${r.cells.map(c => cellHtml(c, v, at)).join('')}</div></div>`;
  }).join('') + `<p class="legend"><span><i class="cell go">G</i> Go</span><span><i class="cell caution">C</i> Caution</span><span><i class="cell park">P</i> Park</span>${hasGap ? '<span><i class="cell unknown">–</i> No data</span>' : ''}</p>
    <p class="fine">Each box is 3 hours, labeled with its start. Tap one for details. ${v.mode === 'replay' ? 'Data: GFZ Potsdam, measured Kp.' : `Data: NOAA, ${esc(v.fetchedText)}.`}</p>`;
}

function windowsHtml(v) {
  if (!v.windows.length) return `<p class="clear">${icon('go')}<span>${v.mode === 'replay' ? 'Clear: no Caution or Park windows in the rest of this replay.' : esc(COPY.noWindows)}</span></p>`;
  const dataEnd = v.timeline.at(-1).end;
  return `<ul class="windows">${v.windows.map(w => {
    const parts = [w.parkHours && `Park ${w.parkHours} h`, w.cautionHours && `Caution ${w.cautionHours} h`].filter(Boolean);
    const ongoing = Date.parse(w.start) <= v.now;
    const left = Math.round((Date.parse(w.end) - v.now) / HOUR);
    return `<li class="window ${w.worst}">
      <p class="tag">${icon(w.worst)} ${STATUS[w.worst].word}${ongoing ? ' <span>window, under way</span>' : ''}</p>
      <p class="len"><strong>${w.hours}</strong> hours</p>
      <p class="when">${fmtTime(w.start, v.tz)} → ${fmtTime(w.end, v.tz)}</p>
      <p class="detail">${parts.join(', ')} · peak Kp ${fmtKp(w.peakKp)} (${gName(w.peakG)})${ongoing ? ` · about ${Math.max(left, 1)} h left` : ''}</p>
      ${ongoing && v.stormNow ? `<p class="detail">${esc(COPY.strongerThanForecast)}</p>` : ''}
      ${w.end === dataEnd ? '<p class="detail">The data ends here, so it may last longer.</p>' : ''}
    </li>`;
  }).join('')}</ul>`;
}

function insteadHtml(v) {
  const w = v.windows[0];
  if (w?.worst !== 'park') return '';
  const tolerantParks = statusFor(w.peakKp, 'C', v.northern) === 'park';
  const jobs = v.tier === 'C' ? OTHER_WORK : [...TASKS.filter(t => t.tier === 'C').map(t => t.label), ...OTHER_WORK];
  return `<section class="instead"><h2>During Park, do this instead</h2>
    ${v.tier === 'C' ? `<p>${esc(COPY.tolerantPark)}</p>` : ''}
    <ul>${jobs.map(j => `<li>${esc(j)}</li>`).join('')}</ul>
    ${v.tier !== 'C' && tolerantParks ? `<p class="fine">At this storm's peak, even spraying, spreading, tillage and drilling may see large errors. Steer by hand then.</p>` : ''}
  </section>`;
}

function noticeHtml(v) {
  if (v.mode === 'replay') {
    return `<div class="alert"><p>${esc(v.scenario.story)}</p>
      <p class="fine">${esc(COPY.replayAlerts)} ${link(LINKS.swpc, 'swpc.noaa.gov')}. ${esc(COPY.replayHindsight)}</p></div>`;
  }
  const a = v.alerts?.[0];
  return `${v.offlineText ? `<p class="note" role="status">${esc(v.offlineText)}</p>` : ''}
    ${a ? `<div class="alert"><p><strong>${esc(a.headline)}</strong></p>
      <p class="fine">NOAA, issued ${fmtClock(a.time, v.tz)} · ${link(LINKS.swpc, 'swpc.noaa.gov')}</p>
      <details><summary>Full NOAA message</summary><pre>${esc(a.message)}</pre></details></div>` : ''}`;
}

/* ---------- screen ---------- */
// Only touch the DOM when content changed, so focus, open details and screen readers are left alone.
const shown = new WeakMap();
export function setHTML(el, html) {
  if (shown.get(el) === html) return false;
  shown.set(el, html);
  el.innerHTML = html;
  return true;
}

const select = (id, label, items, value) => `<label><span>${label}</span><select id="${id}">${items}</select></label>`;
const option = (id, label, value) => `<option value="${id}" ${id === value ? 'selected' : ''}>${esc(label)}</option>`;

export function renderForecast(root, v, on) {
  const { profile: p } = v;
  root.innerHTML = `
    <div class="forecast">
      ${v.mode === 'replay' ? `<div class="replay-bar" role="region" aria-label="Replay controls">
        <div class="replay-head"><p><strong>REPLAY</strong> · ${esc(v.scenario.title)} · real data from GFZ Potsdam</p><button type="button" class="link" id="exit">Exit replay</button></div>
        <div class="scrub"><button type="button" class="btn" id="play">Play</button>
          <input type="range" id="scrub" min="0" max="${v.scenario.blocks.length - 1}" step="1" aria-label="Replay time">
          <output id="scrub-time" for="scrub"></output></div></div>` : ''}
      <header class="brand">${LOGO}<div><h1>Field Forecast</h1><p id="zone"></p></div>
        ${v.mode === 'live' ? `<button type="button" class="icon-btn" id="gear" aria-label="Edit farm profile">
          <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="6.2"/><circle cx="12" cy="12" r="2.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/></svg></button>` : ''}
      </header>
      <p class="summary" id="summary"></p>
      <div class="pickers">
        ${select('task', 'Task', ['A', 'B', 'C'].map(t => `<optgroup label="${TIER_NAMES[t]}">${TASKS.filter(x => x.tier === t).map(x => option(x.id, x.label, p.task)).join('')}</optgroup>`).join(''))}
        ${select('correction', 'GPS correction', CORRECTIONS.map(c => option(c.id, c.label, p.correction)).join(''))}
      </div>
      ${v.mode === 'live' ? '<div id="notice"></div>' : ''}
      <div id="body" class="columns">
        <div class="col">
          <section id="today" aria-live="polite" aria-label="Status"></section>
          ${v.mode === 'replay' ? '<div id="notice"></div>' : ''}
          <div id="instead" class="wide-only"></div>
        </div>
        <div class="col">
          <section><h2 id="tl-title">${v.mode === 'replay' ? 'Storm timeline' : 'Next 3 days'}</h2><div id="timeline" role="group" aria-labelledby="tl-title"></div></section>
          <section><h2>How long?</h2><div id="windows"></div></section>
          <div id="instead-narrow" class="narrow-only"></div>
        </div>
      </div>
      <div id="empty" class="empty" hidden></div>
      <button type="button" class="btn primary check" id="check">Is it me or the sun?</button>
      <div class="actions">
        <button type="button" class="btn" id="replay">Replay a real storm</button>
        <button type="button" class="btn" id="how">How we decide</button>
        <button type="button" class="btn" id="alerts">Get alerts</button>
      </div>
    </div>`;

  const $ = id => root.querySelector(`#${id}`);
  for (const id of ['gear', 'check', 'replay', 'how', 'alerts', 'exit', 'play']) $(id)?.addEventListener('click', on[id]);
  $('task').addEventListener('change', e => on.edit({ task: e.target.value }));
  $('correction').addEventListener('change', e => on.edit({ correction: e.target.value }));
  $('scrub')?.addEventListener('input', e => on.scrub(Number(e.target.value)));
  $('timeline').addEventListener('click', e => { const c = e.target.closest('button.cell'); if (c) on.cell(c.dataset.start); });
  $('timeline').addEventListener('keydown', moveInTimeline);
  updateForecast(root, v);
}

function moveInTimeline(e) {
  const cells = [...e.currentTarget.querySelectorAll('button.cell')];
  const i = cells.indexOf(e.target);
  if (i < 0) return;
  const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  let next = step && cells[i + step];
  if (e.key === 'Home') next = cells[0];
  if (e.key === 'End') next = cells.at(-1);
  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    const days = [...e.currentTarget.querySelectorAll('.day')];
    const day = days[days.indexOf(e.target.closest('.day')) + (e.key === 'ArrowDown' ? 1 : -1)];
    const x = e.target.offsetLeft;
    next = day && [...day.querySelectorAll('button.cell')].sort((a, b) => Math.abs(a.offsetLeft - x) - Math.abs(b.offsetLeft - x))[0];
  }
  if (!next) return;
  e.preventDefault();
  cells.forEach(c => { c.tabIndex = -1; });
  next.tabIndex = 0;
  next.focus();
}

export function updateForecast(root, v) {
  const $ = id => root.querySelector(`#${id}`);
  const p = v.profile;
  $('zone').textContent = `Times in ${zoneAbbr(v.now, v.tz)}`;
  $('summary').textContent = [stateByCode(p.state).name, p.crop, taskName(p.task), correctionById(p.correction).short].join(' · ');
  setHTML($('notice'), noticeHtml(v));

  if (v.mode === 'replay') {
    $('scrub').value = v.index;
    $('scrub').setAttribute('aria-valuetext', fmtTime(v.now, v.tz));
    $('scrub-time').textContent = fmtTime(v.now, v.tz);
    $('play').textContent = v.playing ? 'Pause' : 'Play';
  }

  $('body').hidden = Boolean(v.empty);
  $('empty').hidden = !v.empty;
  if (v.empty) {
    setHTML($('empty'), v.empty === 'loading' ? '<p>Getting the NOAA forecast…</p>'
      : `<p class="headline">${esc(v.empty)}</p><button type="button" class="btn primary" data-may>Show the May 2024 storm replay instead</button>`);
    return;
  }
  setHTML($('today'), todayHtml(v));
  setHTML($('timeline'), timelineHtml(v));
  setHTML($('windows'), windowsHtml(v));
  setHTML($('instead'), insteadHtml(v));
  setHTML($('instead-narrow'), insteadHtml(v));
}

export function openCell(openSheet, v, start) {
  const rows = buildDayRows(v.timeline, v.tz);
  const c = rows.flatMap(r => r.cells).find(x => x.start === start);
  if (!c) return;
  const s = STATUS[c.status];
  const source = v.mode === 'replay' ? 'GFZ Potsdam, historical' : `NOAA, ${v.fetchedText}`;
  openSheet(range(c, v.tz), c.kp == null ? `<p>${esc(s.headline)}</p>` : `
    <p class="answer ${c.status}">${icon(c.status)} ${s.word} for ${esc(taskName(v.profile.task).toLowerCase())}</p>
    <p>${kpText(c.kp)} · ${gName(c.g)} · ${kindText[c.kind]}</p>
    <p class="fine">Source: ${esc(source)}</p>`);
}
