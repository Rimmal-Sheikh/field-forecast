// Main forecast screen: today card, 3-day timeline, windows list.
import {
  STATUS, ADVICE, CORRECTION_ADVICE, COPY, LINKS, CORRECTIONS, OTHER_WORK, TIER_NAMES,
  esc, gName, jobsFor, taskName,
} from './config.js';
import { BLOCK, HOUR, blockStart, nextChange, statusFor } from './decide.js';
import { timeParts, fmtTime, fmtHour, fmtClock, zoneAbbr, stateByCode } from './states.js';
import { cellRows, scene, sun, waves, wordmark } from './art.js';
import { placeTractor } from './drive.js';
import { clockAt, statusTrack } from './replay.js';

const shape = {
  go: '<circle cx="12" cy="12" r="11" fill="currentColor"/><path d="M6.5 12.5l3.7 3.7 7.3-8" fill="none" stroke="var(--cut)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
  caution: '<path d="M12 1.5L23.5 22H.5z" fill="currentColor"/><path d="M12 9v6" stroke="var(--cut)" stroke-width="2.6" stroke-linecap="round"/><circle cx="12" cy="18.6" r="1.5" fill="var(--cut)"/>',
  park: '<path d="M7.4 1h9.2L23 7.4v9.2L16.6 23H7.4L1 16.6V7.4z" fill="currentColor"/><path d="M6.5 12h11" stroke="var(--cut)" stroke-width="3.2" stroke-linecap="round"/>',
  unknown: '<circle cx="12" cy="12" r="11" fill="currentColor"/><path d="M7.5 12h9" stroke="var(--cut)" stroke-width="2.6" stroke-linecap="round"/>',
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
    return `Lasts through ${end}, maybe longer.`;
  }
  const name = STATUS[n.status].name;
  const from = `${name} from ${hourDay(n.start, tz)}`;
  if (stormNow) return `${from}, if the storm eases as forecast. ${COPY.strongerThanForecast}`;
  if (n.status === 'go' || n.status === 'unknown') return from;
  if (n.worst && n.worst !== n.status) return `${from}, then ${STATUS[n.worst].name}, about ${n.hours} h in all`;
  if (n.clears) return `${from}, about ${n.hours} h. Clear around ${hourDay(n.clears, tz)}.`;
  return `${from}, about ${n.hours} h`;
}

const range = (b, tz) => `${fmtTime(b.start, tz)}–${fmtHour(b.end, tz)}`.replaceAll(' ', '\u00a0');
const kindText = { observed: 'observed', predicted: 'predicted', live: 'live reading' };
const link = (url, text) => `<a href="${url}" target="_blank" rel="noopener">${esc(text)}</a>`;

/* ---------- pieces ---------- */
const statusOf = v => v.current?.status ?? 'unknown';

function sourceLine(v) {
  const b = v.current;
  const kp = b?.kp == null ? '' : `${b.kind === 'live' ? 'Live ' : ''}Kp ${fmtKp(b.kp)}${b.g ? `, ${gName(b.g)}` : ''} · `;
  if (v.mode === 'replay') return `${kp}GFZ Potsdam, measured ${range(b, v.tz)}`;
  if (b?.kind === 'live') return `${kp}NOAA, ${fmtClock(v.live.time, v.tz)} · forecast ${v.fetchedText}`;
  return `${kp}NOAA, ${v.fetchedText}`;
}

function todayHtml(v) {
  const status = statusOf(v);
  const s = STATUS[status];
  const storm = status === 'caution' || status === 'park';
  const change = changeText(v);
  return `
    ${v.stormNow ? '<p class="storm-now">Storm happening now, stronger than forecast</p>' : ''}
    <p class="word ${status}">${s.word}</p>
    <p class="headline">${esc(s.headline)}</p>
    ${storm ? `<p class="advice">${esc(ADVICE[status][v.tier])} ${esc(CORRECTION_ADVICE[v.profile.correction])}</p>` : ''}
    ${v.tier === 'A' && v.profile.correction === 'waas' ? `<p class="advice">${esc(COPY.waasWarning)}</p>` : ''}
    ${change ? `<p class="next">${esc(change)}</p>` : ''}
    <p class="source">${esc(sourceLine(v))}</p>`;
}

function cellHtml(c, v, at, first) {
  const t = Date.parse(c.start);
  const s = STATUS[c.status];
  const p = timeParts(t, v.tz);
  const day = new Date(`${localDate(t, v.tz)}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
  const label = c.kp == null
    ? `${day} ${p.hour} ${p.dayPeriod}, no data`
    : `${day} ${fmtHour(c.start, v.tz).toUpperCase()} to ${fmtHour(c.end, v.tz).toUpperCase()}, ${s.name}, Kp ${fmtKp(c.kp)}, ${gName(c.g)}, ${kindText[c.kind]}`;
  const now = t === at;
  return `<button type="button" class="cell ${c.status}${t < at ? ' past' : ''}${now ? ' now' : ''}" data-start="${c.start}" style="grid-column:${c.col + 1}"
    tabindex="${now ? 0 : -1}" ${now ? 'aria-current="time"' : ''} aria-label="${esc(label)}">${cellRows(c.status, c.col)}${first ? `<b>${s.word}</b>` : ''}</button>`;
}

function timelineHtml(v) {
  const at = blockStart(v.now);
  const rows = buildDayRows(v.timeline, v.tz).filter(r => v.mode === 'replay' || r.date >= localDate(v.now, v.tz));
  const hours = []; // hour labels already on screen, by column
  return rows.map(r => {
    const g = v.scales?.[r.date];
    // Show hours once, and again only if a clock change moves them.
    const fresh = r.cells.some(c => hours[c.col] !== c.label);
    r.cells.forEach(c => { hours[c.col] = c.label; });
    return `<div class="day"><h3>${r.title}${g ? `<span>NOAA: ${gName(g)} from ${fmtTime(`${r.date}T00:00:00Z`, v.tz)}</span>` : ''}</h3>
      ${fresh ? `<div class="hours" aria-hidden="true">${r.cells.map(c => `<span style="grid-column:${c.col + 1}">${c.label}</span>`).join('')}</div>` : ''}
      <div class="cells">${r.cells.map((c, i) => cellHtml(c, v, at, c.status !== r.cells[i - 1]?.status)).join('')}</div></div>`;
  }).join('');
}

function windowsHtml(v) {
  if (!v.windows.length) return `<p class="clear">${esc(COPY.noWindows)}</p>`;
  const dataEnd = v.timeline.at(-1).end;
  return `<ul class="windows">${v.windows.map(w => {
    const ongoing = Date.parse(w.start) <= v.now;
    const left = Math.max(1, Math.round((Date.parse(w.end) - v.now) / HOUR));
    const mixed = w.parkHours && w.cautionHours ? `Park ${w.parkHours} h, Caution ${w.cautionHours} h` : '';
    const detail = [mixed, `peak Kp ${fmtKp(w.peakKp)}${w.peakG ? `, ${gName(w.peakG)}` : ''}`, ongoing && `${left} h to go`,
      (w.end === dataEnd || (ongoing && v.stormNow)) && 'could run longer'].filter(Boolean).join(' · ');
    return `<li class="window ${w.worst}">
      <p class="len"><strong>${w.hours}</strong> hours</p>
      <div><p class="tag">${icon(w.worst)}${STATUS[w.worst].word}</p>
      <p class="when">${fmtTime(w.start, v.tz)} → ${fmtTime(w.end, v.tz)}</p>
      <p class="detail">${detail}</p></div>
    </li>`;
  }).join('')}</ul>`;
}

function insteadHtml(v) {
  const w = v.windows[0];
  if (w?.worst !== 'park') return '';
  const tolerantParks = statusFor(w.peakKp, 'C', v.northern) === 'park';
  const jobs = v.tier === 'C' ? OTHER_WORK : [...jobsFor(v.profile.crop).filter(t => t.tier === 'C').map(t => t.label), ...OTHER_WORK];
  return `<section class="instead"><h2>Do this instead</h2>
    <ul>${jobs.map(j => `<li>${esc(j)}</li>`).join('')}</ul>
    ${v.tier === 'C' ? `<p>${esc(COPY.tolerantPark)}</p>` : tolerantParks ? '<p>At the peak, steer by hand even for these.</p>' : ''}
  </section>`;
}

function noticeHtml(v) {
  if (v.mode === 'replay') {
    return `<p class="story">${esc(v.scenario.story)}</p>
      <p class="fine">${esc(COPY.replayAlerts)} ${link(LINKS.swpc, 'swpc.noaa.gov')}. ${esc(COPY.replayHindsight)}</p>`;
  }
  const a = v.alerts?.[0];
  return `${v.offlineText ? `<p class="offline" role="status">${esc(v.offlineText)}</p>` : ''}
    ${a ? `<details class="alert"><summary><strong>${esc(a.headline)}</strong> <span>NOAA, ${fmtClock(a.time, v.tz)}</span></summary>
      <pre>${esc(a.message)}</pre><p>${link(LINKS.swpc, 'swpc.noaa.gov')}</p></details>` : ''}`;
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

const option = (id, label, value) => `<option value="${id}" ${id === value ? 'selected' : ''}>${esc(label)}</option>`;

export function renderForecast(root, v, on) {
  const { profile: p } = v;
  const replay = v.mode === 'replay';
  const jobs = jobsFor(p.crop, p.task);
  const place = stateByCode(p.state).name;
  root.innerHTML = `
    ${replay ? `<div class="replay-bar" role="region" aria-label="Replay controls"><div class="wrap">
      <p><b>REPLAY</b> ${esc(v.scenario.title)}</p><button type="button" class="link" id="exit">Exit</button>
      <div class="scrub"><button type="button" id="play">Play</button>
        <input type="range" id="scrub" min="0" max="${v.scenario.blocks.length}" step="any" aria-label="Replay time">
        <output id="scrub-time" for="scrub"></output></div></div></div>` : ''}
    <div class="screen">${replay ? '' : '<div id="notice"></div>'}
    <div id="hero">
      <div class="wrap">
        <header class="bar"><h1><a class="home" href="#home" title="Home">${wordmark()}<span class="sr">, home</span></a></h1></header>
        <div class="ask">
          <p><select id="task" aria-label="Task">${['A', 'B', 'C'].map(t => [t, jobs.filter(x => x.tier === t)]).filter(([, list]) => list.length).map(([t, list]) => `<optgroup label="${TIER_NAMES[t]}">${list.map(x => option(x.id, x.short || x.label, p.task)).join('')}</optgroup>`).join('')}</select>
          with <select id="correction" aria-label="GPS correction">${CORRECTIONS.map(c => option(c.id, c.short, p.correction)).join('')}</select>
          in ${replay ? `<b>${place}</b>` : `<button type="button" id="gear" aria-label="${place}. Edit farm profile">${place}</button>`}</p>
          <div id="face"></div>
        </div>
        <section id="today" class="today" aria-live="polite" aria-label="Status"></section>
        <div id="empty" hidden></div>
      </div>
      <div id="scene"></div>
    </div></div>
    <div id="body">
      <section class="soil"><div class="wrap"><h2 id="tl-title">${replay ? 'The storm' : 'Next 3 days'} <small id="zone"></small></h2>
        <div id="timeline" role="group" aria-labelledby="tl-title"></div></div></section>
      <div class="wrap below">
        <section><h2>How long?</h2><div id="windows"></div></section>
        <div id="instead"></div>
        ${replay ? '<div id="notice"></div>' : ''}
      </div>
    </div>
    <div class="wrap foot">
      <button type="button" class="btn check" id="check">${sun('caution', 'mini')}Is it me or the sun?</button>
      <nav><button type="button" class="link" id="replay">Replay a real storm</button>
        <button type="button" class="link" id="how">How we decide</button>
        <button type="button" class="link" id="alerts">Get alerts</button></nav>
      <p class="fine">${esc(COPY.outlook)}</p>
    </div>`;

  const $ = id => root.querySelector(`#${id}`);
  for (const id of ['gear', 'check', 'replay', 'how', 'alerts', 'exit', 'play']) $(id)?.addEventListener('click', on[id]);
  $('task').addEventListener('change', e => on.edit({ task: e.target.value }));
  $('correction').addEventListener('change', e => on.edit({ correction: e.target.value }));
  $('scrub')?.addEventListener('input', e => on.scrub(Number(e.target.value)));
  $('scrub')?.addEventListener('keydown', e => { // arrows step one reading at a time
    const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
    if (!by) return;
    e.preventDefault();
    const at = Number(e.target.value);
    on.scrub(Math.min(v.scenario.blocks.length - 1, Math.max(0, by > 0 ? Math.floor(at) + 1 : Math.ceil(at) - 1)));
  });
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

/** Swap a drawing by fading the old one off the top. Does nothing if the status is unchanged. */
function swapArt(el, status, html) {
  if (el.dataset.status === status) return;
  el.dataset.status = status;
  const next = document.createElement('div');
  next.className = 'art';
  next.innerHTML = html;
  for (const old of [...el.children]) {
    old.classList.add('out');
    setTimeout(() => old.remove(), 420);
  }
  el.prepend(next);
}

/** The parts of a replay that move every frame. */
export function moveReplay(root, { scenario, pos, tz }) {
  const { blocks } = scenario;
  const scrub = root.querySelector('#scrub');
  scrub.value = pos;
  const time = fmtTime(clockAt(blocks, pos), tz);
  const out = root.querySelector('#scrub-time');
  if (out.textContent !== time) out.textContent = time;
  root.querySelector('#timeline').style.setProperty('--at', pos - Math.min(blocks.length - 1, Math.floor(pos)));
}

export function reserveToday(root, views) {
  root.style.setProperty('--bar', `${root.querySelector('.replay-bar').offsetHeight}px`);
  const today = root.querySelector('#today');
  const probe = today.cloneNode(false);
  probe.removeAttribute('id');
  probe.removeAttribute('aria-live');
  probe.className = 'today';
  probe.style.cssText = `position:absolute;visibility:hidden;width:${today.offsetWidth}px`;
  today.after(probe);
  let tallest = 0;
  for (const html of new Set(views.map(todayHtml))) {
    probe.innerHTML = html;
    tallest = Math.max(tallest, probe.offsetHeight);
  }
  probe.remove();
  today.style.minHeight = `${tallest}px`;
}

export function updateForecast(root, v) {
  const $ = id => root.querySelector(`#${id}`);
  const status = v.empty ? 'unknown' : statusOf(v);
  $('hero').className = `sky-${status}`;
  swapArt($('face'), status, waves(status) + sun(status));
  swapArt($('scene'), status, scene(status));
  placeTractor();
  $('zone').textContent = zoneAbbr(v.now, v.tz);
  setHTML($('notice'), noticeHtml(v));

  if (v.mode === 'replay') {
    moveReplay(root, v);
    $('scrub').style.setProperty('--track', statusTrack(v.timeline));
    $('scrub').setAttribute('aria-valuetext', `${fmtTime(v.now, v.tz)}, ${STATUS[status].name}`);
    $('timeline').classList.add('replaying');
    $('today').setAttribute('aria-live', v.playing ? 'off' : 'polite'); // stay quiet while it plays
    $('play').textContent = v.playing ? 'Pause' : 'Play';
  }

  $('body').hidden = $('today').hidden = Boolean(v.empty);
  $('empty').hidden = !v.empty;
  if (v.empty) {
    setHTML($('empty'), v.empty === 'loading' ? '<p class="headline">Asking NOAA…</p>'
      : `<p class="headline">${esc(v.empty)}</p><button type="button" class="btn" data-may>Show the May 2024 storm replay instead</button>`);
    return;
  }
  setHTML($('today'), todayHtml(v));
  setHTML($('timeline'), timelineHtml(v));
  setHTML($('windows'), windowsHtml(v));
  setHTML($('instead'), insteadHtml(v));
}

export function openCell(openSheet, v, start) {
  const rows = buildDayRows(v.timeline, v.tz);
  const c = rows.flatMap(r => r.cells).find(x => x.start === start);
  if (!c) return;
  const s = STATUS[c.status];
  const source = v.mode === 'replay' ? 'GFZ Potsdam, historical' : `NOAA, ${v.fetchedText}`;
  openSheet(range(c, v.tz), c.kp == null ? `<p>${esc(s.headline)}</p>` : `
    <p class="answer ${c.status}">${icon(c.status)}${s.word}</p>
    <p>${kpText(c.kp)}${c.g ? `, ${gName(c.g)}` : ''}, ${kindText[c.kind]}</p>
    <p class="fine">${esc(source)}</p>`);
}
