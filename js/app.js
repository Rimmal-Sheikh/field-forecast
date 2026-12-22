// Boot, screens, and live/replay state.
import { COLORS, COPY, FEEDS, PLAY_STEP_MS, REFRESH_MS } from './config.js';
import { applyLive, blockStart, buildTimeline, mergeWindows, tierFor } from './decide.js';
import { getFeed, normaliseKpRows, parseAlerts, parseLiveKp, parseScales } from './noaa.js';
import { loadScenario, openReplayPicker } from './replay.js';
import { fmtClock, fmtTime, stateByCode } from './states.js';
import { openAbout, openAlertsDemo } from './ui-about.js';
import { openCheck } from './ui-check.js';
import { openCell, renderForecast, updateForecast } from './ui-forecast.js';
import { loadProfile, renderProfile, saveProfile } from './ui-profile.js';

for (const [name, value] of Object.entries(COLORS)) document.documentElement.style.setProperty(`--${name}`, value);

const root = document.getElementById('app');
const sheet = document.getElementById('sheet');
const state = {
  screen: 'profile',
  profile: loadProfile(),
  replay: null, // { scenario, profile, index, timer }
  feeds: null,  // { 'kp-forecast': result|null, … }
};

/* ---------- sheet ---------- */
function openSheet(title, html) {
  document.getElementById('sheet-title').textContent = title;
  const body = document.createElement('div'); // fresh element, so old listeners go away
  body.id = 'sheet-body';
  body.innerHTML = html;
  document.getElementById('sheet-body').replaceWith(body);
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
  return body;
}
document.getElementById('sheet-close').addEventListener('click', () => sheet.close());
sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); });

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

function replayView() {
  const { scenario, profile, index, timer } = state.replay;
  const v = baseView(profile, Date.parse(scenario.blocks[index].start));
  return { ...withTimeline(v, scenario.blocks), mode: 'replay', scenario, index, playing: Boolean(timer) };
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
function showForecast() {
  state.screen = 'forecast';
  renderForecast(root, view(), handlers);
  if (!state.replay) loadLive();
  scrollTo(0, 0);
}

function showProfile() {
  state.screen = 'profile';
  renderProfile(root, {
    profile: state.profile,
    onSave: p => { state.profile = p; saveProfile(p); showForecast(); },
    onReplay: () => startReplay('may-2024'),
    onCancel: state.profile ? showForecast : null,
  });
  scrollTo(0, 0);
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
  sheet.close();
  state.replay = { scenario, profile: { ...scenario.defaultProfile }, index: 0, timer: null };
  showForecast();
}
function stopPlaying() {
  if (!state.replay) return;
  clearInterval(state.replay.timer);
  state.replay.timer = null;
}
function step() {
  const r = state.replay;
  if (r.index < r.scenario.blocks.length - 1) r.index += 1;
  if (r.index === r.scenario.blocks.length - 1) stopPlaying();
  updateForecast(root, view());
}

const handlers = {
  gear: showProfile,
  replay: () => openReplayPicker(openSheet, startReplay),
  how: () => openAbout(openSheet),
  alerts: () => openAlertsDemo(openSheet),
  check: () => {
    refreshCheck = openCheck(openSheet, view());
    if (!state.replay) loadLive();
  },
  cell: start => openCell(openSheet, view(), start),
  exit: () => { stopPlaying(); state.replay = null; if (state.profile) showForecast(); else showProfile(); },
  scrub: i => { stopPlaying(); state.replay.index = i; updateForecast(root, view()); },
  play: () => {
    const r = state.replay;
    if (r.timer) stopPlaying();
    else {
      if (r.index === r.scenario.blocks.length - 1) r.index = 0;
      r.timer = setInterval(step, PLAY_STEP_MS);
    }
    updateForecast(root, view());
  },
  edit: change => {
    if (state.replay) Object.assign(state.replay.profile, change);
    else { state.profile = { ...state.profile, ...change }; saveProfile(state.profile); }
    updateForecast(root, view());
  },
};
root.addEventListener('click', e => { if (e.target.closest('[data-may]')) startReplay('may-2024'); });

if (state.profile) showForecast(); else showProfile();
