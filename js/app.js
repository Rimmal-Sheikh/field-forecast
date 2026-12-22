// Boot, screens, and live/replay state.
import { COLORS, COPY, FEEDS, PLAY_BLOCK_MS, REFRESH_MS } from './config.js';
import { applyLive, blockStart, buildTimeline, mergeWindows, tierFor } from './decide.js';
import { getFeed, normaliseKpRows, parseAlerts, parseLiveKp, parseScales } from './noaa.js';
import { advance, loadScenario, openReplayPicker } from './replay.js';
import { fmtClock, fmtTime, stateByCode } from './states.js';
import { followScroll, placeTractor } from './drive.js';
import { createSheet } from './sheet.js';
import { openAbout, openAlertsDemo } from './ui-about.js';
import { openCheck } from './ui-check.js';
import { moveReplay, openCell, renderForecast, reserveToday, updateForecast } from './ui-forecast.js';
import { loadProfile, renderProfile, saveProfile } from './ui-profile.js';

for (const [name, value] of Object.entries(COLORS)) document.documentElement.style.setProperty(`--${name}`, value);

const root = document.getElementById('app');
const sheet = document.getElementById('sheet');
const { open: showSheet, close: closeSheet } = createSheet(sheet);
document.addEventListener('touchstart', () => {}, { passive: true }); // iOS only shows :active with a listener
const state = {
  screen: 'profile',
  profile: loadProfile(),
  replay: null, // { scenario, profile, pos, playing }; pos counts blocks and can sit between two
  feeds: null,  // { 'kp-forecast': result|null, … }
};

/* ---------- sheet ---------- */
function openSheet(title, html) {
  document.getElementById('sheet-title').textContent = title;
  const body = document.createElement('div'); // fresh element, so old listeners go away
  body.id = 'sheet-body';
  body.innerHTML = html;
  document.getElementById('sheet-body').replaceWith(body);
  showSheet();
  sheet.scrollTop = 0;
  return body;
}
document.getElementById('sheet-close').addEventListener('click', closeSheet);
sheet.addEventListener('click', e => { if (e.target === sheet) closeSheet(); });

/* ---------- view model ---------- */
function baseView(profile, now) {
  const place = stateByCode(profile.state);
  return { profile, now, tz: profile.tz || place.tz, northern: place.northern, tier: tierFor(profile.task) };
}
function withTimeline(v, blocks) {
  const timeline = buildTimeline(blocks, v.tier, v.northern);
  const at = blockStart(v.now);
  return {
    ...v,
    timeline,
    current: timeline.find(b => Date.parse(b.start) === at) ?? null,
    windows: mergeWindows(timeline).filter(w => Date.parse(w.end) > v.now),
  };
}

const blockAt = ({ scenario, pos }) => Math.min(scenario.blocks.length - 1, Math.floor(pos));
function replayView() {
  const { scenario, profile, pos, playing } = state.replay;
  const index = blockAt(state.replay);
  const v = baseView(profile, Date.parse(scenario.blocks[index].start));
  return { ...withTimeline(v, scenario.blocks), mode: 'replay', scenario, index, pos, playing };
}

function liveView() {
  const now = Date.now();
  const v = { ...baseView(state.profile, now), mode: 'live' };
  if (!state.feeds) return { ...v, empty: 'loading' };

  const feed = state.feeds['kp-forecast'];
  const live = parseLiveKp(state.feeds['kp-1m']?.data);
  const alerts = parseAlerts(state.feeds.alerts?.data, now);
  const rows = normaliseKpRows(feed?.data);
  const lastStart = Math.max(...rows.map(b => Date.parse(b.start)));
  if (!feed || lastStart < blockStart(now)) {
    const ended = feed ? ` The last saved one ended ${fmtTime(lastStart, v.tz)}.` : '';
    return { ...v, live, alerts, empty: `We couldn't reach NOAA just now. ${feed ? 'No current forecast is saved.' : COPY.noForecast}${ended}`, fetchedText: 'unavailable' };
  }

  // The bundled copy has no fetch time, so say how recent its measurements are instead.
  const observed = rows.filter(b => b.kind === 'observed').map(b => Date.parse(b.start) + 3 * 3600e3);
  const fetchedText = feed.fetchedAt
    ? `fetched ${fmtClock(feed.fetchedAt, v.tz, now)}`
    : `from a saved copy, measured through ${fmtClock(Math.max(Date.parse(rows[0].start), ...observed), v.tz, now)}`;
  const offlineText = feed.source === 'network' ? ''
    : `We couldn't reach NOAA just now. Showing the last forecast ${feed.fetchedAt ? `from ${fmtClock(feed.fetchedAt, v.tz, now)}` : fetchedText}.`;
  const { blocks, stormNow } = applyLive(rows, now, live);
  return {
    ...withTimeline(v, blocks), live, alerts, stormNow, fetchedText, offlineText,
    scales: parseScales(state.feeds['noaa-scales']?.data),
  };
}
const view = () => (state.replay ? replayView() : liveView());

/* ---------- live data ---------- */
let loading = null;
let refreshCheck = null; // set while the "me or the sun" sheet is open
function loadLive() {
  loading ??= Promise.all(Object.keys(FEEDS).map(async name => [name, await getFeed(name)]))
    .then(pairs => { state.feeds = Object.fromEntries(pairs); })
    .finally(() => {
      loading = null;
      if (state.screen === 'forecast' && !state.replay) {
        const v = view();
        updateForecast(root, v);
        if (sheet.open) refreshCheck?.(v);
      }
    });
  return loading;
}
const refreshIfVisible = () => { if (!document.hidden && state.screen === 'forecast' && !state.replay) loadLive(); };
setInterval(refreshIfVisible, REFRESH_MS);
document.addEventListener('visibilitychange', refreshIfVisible);

/* ---------- screens ---------- */
// The poster lives at #home, so the browser's Back button works as well as the logo.
const HOME = '#home';
history.scrollRestoration = 'manual';

function showForecast() {
  if (location.hash === HOME) history.pushState(null, '', location.pathname + location.search);
  state.screen = 'forecast';
  renderForecast(root, view(), handlers);
  if (state.replay) steadyLayout();
  else loadLive();
  scrollTo(0, 0);
}

function showHome() {
  stopPlaying();
  state.replay = null;
  closeSheet();
  if (location.hash !== HOME) history.replaceState(null, '', HOME);
  showProfile();
}
addEventListener('hashchange', () => { if (location.hash === HOME || !state.profile) showHome(); else leaveReplay(); });

function showProfile({ edit = false } = {}) {
  state.screen = 'profile';
  renderProfile(root, {
    profile: state.profile,
    onSave: p => { state.profile = p; saveProfile(p); showForecast(); },
    onReplay: () => startReplay('may-2024'),
    onForecast: state.profile ? showForecast : null,
  });
  if (edit) document.getElementById('profile-form').scrollIntoView(); // skip the poster
  else scrollTo(0, 0);
  placeTractor();
}

/* ---------- replay ---------- */
async function startReplay(id) {
  let scenario;
  try {
    scenario = await loadScenario(id);
  } catch {
    openSheet('Replay unavailable', '<p>The replay file could not be loaded. Check your connection and try again.</p>');
    return;
  }
  stopPlaying();
  closeSheet();
  state.replay = { scenario, profile: { ...scenario.defaultProfile }, pos: 0, playing: false };
  showForecast();
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) play();
}
function leaveReplay() { stopPlaying(); state.replay = null; if (state.profile) showForecast(); else showHome(); }
function stopPlaying() { if (state.replay) state.replay.playing = false; }

function play() {
  const r = state.replay;
  const count = r.scenario.blocks.length;
  if (r.pos >= count) r.pos = 0;
  r.playing = true;
  updateForecast(root, view());
  let last = performance.now();
  const tick = now => {
    if (state.replay !== r || !r.playing) return;
    const before = blockAt(r);
    r.pos = advance(r.pos, Math.max(0, now - last), count, PLAY_BLOCK_MS);
    last = now;
    if (r.pos >= count) r.playing = false;
    // Repaint the page only when a new reading starts; the clock and playhead move every frame.
    if (blockAt(r) !== before || !r.playing) updateForecast(root, view());
    else moveReplay(root, replayClock(r));
    if (r.playing) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
const replayClock = r => ({ scenario: r.scenario, pos: r.pos, tz: r.profile.tz || stateByCode(r.profile.state).tz });

// Hold room for the longest status text, so the page stays put while a storm plays.
function steadyLayout() {
  const r = state.replay;
  if (!r || state.screen !== 'forecast') return;
  const pos = r.pos;
  const views = r.scenario.blocks.map((_, i) => { r.pos = i; return replayView(); });
  r.pos = pos;
  reserveToday(root, views);
}
addEventListener('resize', steadyLayout);
document.fonts?.addEventListener('loadingdone', steadyLayout);

const handlers = {
  gear: () => showProfile({ edit: true }),
  replay: () => openReplayPicker(openSheet, startReplay),
  how: () => openAbout(openSheet),
  alerts: () => openAlertsDemo(openSheet),
  check: () => {
    refreshCheck = openCheck(openSheet, view());
    if (!state.replay) loadLive();
  },
  cell: start => openCell(openSheet, view(), start),
  exit: leaveReplay,
  scrub: pos => {
    stopPlaying();
    state.replay.pos = pos;
    updateForecast(root, view());
  },
  play: () => {
    if (!state.replay.playing) { play(); return; }
    stopPlaying();
    updateForecast(root, view());
  },
  edit: change => {
    if (state.replay) Object.assign(state.replay.profile, change);
    else { state.profile = { ...state.profile, ...change }; saveProfile(state.profile); }
    updateForecast(root, view());
    if (state.replay) steadyLayout();
  },
};
root.addEventListener('click', e => { if (e.target.closest('[data-may]')) startReplay('may-2024'); });

followScroll();
if (state.profile && location.hash !== HOME) showForecast(); else showHome();
