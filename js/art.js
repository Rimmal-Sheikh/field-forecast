// Every drawing in the app. One idea: a calm sun means straight rows, an angry sun bends them.

const INK = '#2a1430';
const f = n => +n.toFixed(1);

/** One planted row crossing from x to x+w at height y. Straight, wavy or tangled. */
export function rowPath(status, x, w, y, i = 0) {
  const steps = status === 'go' || status === 'unknown' ? 1 : status === 'caution' ? 14 : 54;
  const pts = [];
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    let dx = 0, dy = 0;
    if (status === 'caution') dy = 3.4 * Math.sin(2 * Math.PI * t);
    if (status === 'park') {
      const loops = 1 + (i * 7 % 3), size = 5 + (i * 5 % 4); // uneven coils, like a dropped rope
      dx = size * 1.3 * Math.sin(2 * Math.PI * loops * t) - 5 * Math.sin(2 * Math.PI * t);
      dy = (i % 2 ? -size : size) * (1 - Math.cos(2 * Math.PI * loops * t));
    }
    pts.push(`${f(x + t * w + dx)} ${f(y + dy)}`);
  }
  return `M${pts.join('L')}`;
}

/** Texture for one timeline cell. Rows run edge to edge so neighbouring cells read as one field. */
export const cellRows = (status, n = 0) => status === 'unknown' ? ''
  : `<svg viewBox="0 0 40 52" preserveAspectRatio="none" aria-hidden="true"><path d="${[8, 20, 32, 44].map((y, i) => rowPath(status, 0, 40, y, i + n * 3)).join('')}"/></svg>`;

/* ---------- the sun ---------- */
const MOODS = {
  go: {
    fill: '#ffd23f', rays: [12, 74, 90],
    face: '<path d="M-27-8q8-10 16 0M11-8q8-10 16 0M-20 15q20 20 40 0"/>',
  },
  caution: {
    fill: '#ff7a2f', rays: [16, 72, 98],
    face: `<path d="M-30-24l20 4M10-26q10-6 20 0M-14 20q16-6 28 2"/><g fill="#fff"><circle cx="-19" cy="-6" r="10"/><circle cx="19" cy="-6" r="10"/></g><g fill="${INK}" stroke="none"><circle cx="-14" cy="-4" r="4.6"/><circle cx="24" cy="-4" r="4.6"/></g>`,
  },
  park: {
    fill: '#f0412e', rays: null,
    face: `<path d="M-34-26l24 12M34-26l-24 12"/><g fill="#fff"><circle cx="-18" cy="-4" r="8.5"/><circle cx="18" cy="-4" r="8.5"/></g><g fill="${INK}" stroke="none"><circle cx="-16" cy="-3" r="4"/><circle cx="16" cy="-3" r="4"/></g><path d="M-24 17h48v15h-48z" fill="#fff"/><path d="M-12 17v15M0 17v15M12 17v15M-24 24.5h48"/>`,
  },
};
MOODS.unknown = { ...MOODS.go, fill: '#c9c4cf', face: '<path d="M-24-6h12M12-6h12M-12 18h24"/>' };

export function sun(mood, cls = 'sun') {
  const m = MOODS[mood];
  let rays = '';
  if (m.rays) {
    const [n, r1, r2] = m.rays;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 2 * Math.PI, far = mood === 'caution' && i % 2 ? r2 + 12 : r2;
      rays += `M${f(Math.cos(a) * r1)} ${f(Math.sin(a) * r1)}L${f(Math.cos(a) * far)} ${f(Math.sin(a) * far)}`;
    }
    rays = `<path d="${rays}" stroke="${m.fill}" stroke-width="11" stroke-linecap="round" fill="none"/>`;
  } else { // flares
    const p = [];
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * 2 * Math.PI, r = i % 2 ? 70 : [116, 94, 106][(i / 2) % 3];
      p.push(`${f(Math.cos(a) * r)} ${f(Math.sin(a) * r)}`);
    }
    rays = `<path d="M${p.join('L')}z" fill="#ff9a2f"/>`;
  }
  return `<svg class="${cls}" viewBox="-120 -120 240 240" aria-hidden="true"><g class="rays">${rays}</g>
    <circle r="60" fill="${m.fill}"/><g fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${m.face}</g></svg>`;
}

/* ---------- the field ---------- */
// Wheel treads turn with the distance driven (js/drive.js).
const tread = (cx, cy, r, ring, width, dash) => `<circle class="wheel" data-cx="${cx}" data-cy="${cy}" data-r="${r}" cx="${cx}" cy="${cy}" r="${ring}" stroke-width="${width}" stroke-dasharray="${dash}"/>`;
const TRACTOR = `
  <path d="M-2 62h-44" stroke="${INK}" stroke-width="6"/>
  <g fill="#ff7a2f"><path d="M-54 34h18l-4 24h-10zM-32 34h18l-4 24h-10z"/></g><path d="M-56 30h22v6h-22zM-34 30h22v6h-22z" fill="#fff4d6"/>
  <g fill="${INK}"><circle cx="-45" cy="80" r="12"/><circle cx="-23" cy="80" r="12"/></g><g fill="#c9c4cf"><circle cx="-45" cy="80" r="4.5"/><circle cx="-23" cy="80" r="4.5"/></g>
  <path d="M8 34h44l8-30h38v36h34q10 0 10 10v22H8z" fill="#12968f"/>
  <path d="M100 40h34q10 0 10 10v6H96z" fill="#3fc0b4"/><path d="M104 60h26M104 66h26" stroke="#0b6a68" stroke-width="3"/><circle cx="140" cy="60" r="4" fill="#fff4d6"/>
  <path d="M62 12h28v26H55z" fill="#d8f3ff"/><path d="M8 34q22-14 44 4l-4 8H8z" fill="#0b6a68"/>
  <path d="M72 38V28a7 7 0 0 1 14 0v10z" fill="#ff7a2f"/><circle cx="79" cy="19" r="6.5" fill="#e8b08a"/><path d="M72 17q1-7 8-7 6 0 7 5h6v3H72z" fill="#f0412e"/>
  <path d="M118 40V20" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>
  <path d="M66 4h26q0-9-13-9T66 4z" fill="#ffd23f"/>
  <g fill="${INK}"><circle cx="34" cy="66" r="30"/><circle cx="122" cy="76" r="20"/></g>
  <g fill="none" stroke="#54395c">${tread(34, 66, 30, 25, 5, '6 7')}${tread(122, 76, 20, 16, 5, '5 5')}</g>
  <g fill="#ffd23f"><circle cx="34" cy="66" r="13"/><circle cx="122" cy="76" r="8.5"/></g>`;

// What the GPS dome is hearing: tidy arcs, or noise.
const SIGNAL = {
  go: '<path d="M71-14q8-7 16 0M65-23q14-12 28 0"/>',
  caution: '<path d="M71-14q8-7 16 0M65-23q4-6 8-3M84-28q6 0 9 5"/>',
  park: '<path d="M60-14l9-12 6 10 9-16 5 14 10-9"/>',
  unknown: '',
};

/* ---------- the sun's mood, rippling across the whole sky ---------- */
const RIPPLE = { go: '#a9e2fb', caution: '#ffd768', park: '#40185f', unknown: '#e8e5eb' };
export function waves(status) {
  let d = '';
  for (let r = 170, n = 0; r < 1250; r += 92, n++) {
    const pts = [];
    const steps = status === 'park' ? 56 : 120;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * 2 * Math.PI;
      const bend = { go: 0, unknown: 0, caution: 12 * Math.sin(11 * a + n), park: i % 2 ? 20 + r * .045 : -20 - r * .045 }[status];
      pts.push(`${f(Math.cos(a) * (r + bend))} ${f(Math.sin(a) * (r + bend))}`);
    }
    d += `M${pts.join('L')}z`;
  }
  return `<svg class="waves" viewBox="-1200 -1200 2400 2400" aria-hidden="true"><path d="${d}" fill="none" stroke="${RIPPLE[status]}" stroke-width="${status === 'park' ? 34 : 44}" stroke-linejoin="miter"/></svg>`;
}

/* ---------- the farm ---------- */
const LAND = { // far hill, near hill, buildings, trim, windows
  go: ['#7cc9b4', '#3f9f72', '#d8432f', '#fff4d6', '#7a1f1c'],
  caution: ['#f7a531', '#dd7424', '#a8321f', '#ffe9b0', '#6b1c14'],
  park: ['#47207a', '#260b42', '#150426', '#3a1658', '#ffd23f'],
  unknown: ['#bdb6c4', '#a199aa', '#857b8f', '#dcd8e0', '#5d5267'],
};
const farmstead = ([, , wall, trim, win]) => `
  <path d="M0 0v-34l10-16 20-10 20 10 10 16V0z" fill="${wall}"/><path d="M-3-33l11-19 22-11 22 11 11 19" fill="none" stroke="${trim}" stroke-width="4" stroke-linejoin="round"/>
  <path d="M20 0v-24h20V0z" fill="${win}"/><path d="M20-24L40 0M40-24L20 0M20 0v-24h20V0" fill="none" stroke="${trim}" stroke-width="2.5"/><path d="M25-46h10v10H25z" fill="${win}"/>
  <path d="M68 0v-62a12 12 0 0 1 24 0V0z" fill="${trim}"/><path d="M68-62a12 12 0 0 1 24 0z" fill="${wall}"/><path d="M68-46h24M68-30h24M68-14h24" stroke="${wall}" stroke-width="2"/>`;
const windmill = c => `<path d="M-9 4L0-62 9 4M-6-18H6M-4-38H4" fill="none" stroke="${c}" stroke-width="3"/><g transform="translate(0 -64)"><g class="mill">${[0, 45, 90, 135, 180, 225, 270, 315]
  .map(a => `<path d="M-3-5L-5-21H5L3-5z" fill="${c}" transform="rotate(${a})"/>`).join('')}</g></g>`;
const tree = (x, y, k, c) => `<path transform="translate(${x} ${y}) scale(${k})" d="M-2 4v-12q-15 0-14-12 1-8 8-9 2-10 10-9 9 0 9 9 7 2 6 10-1 11-13 11V4z" fill="${c}"/>`;
const cloud = (x, y, k) => `<path transform="translate(${x} ${y}) scale(${k})" d="M0 0q-4-16 14-17 6-18 26-13 12-14 28-1 16-3 19 13 16 0 15 18z" fill="#fff"/>`;

// The land is drawn 1200 wide and mirrored on both sides, so it fills any window without stretching.
// The viewBox is a thin middle slice: height sets the scale, and the rest spills out to both sides.
const mirrored = (id, body) => `<g id="${id}">${body}</g><use href="#${id}" transform="scale(-1 1)"/><use href="#${id}" transform="translate(2400) scale(-1 1)"/>`;

let scenes = 0;
export function scene(status) {
  const id = `land${scenes++}`; // two scenes overlap during a fade, so ids must differ
  const land = LAND[status];
  const lean = { go: 0, unknown: 0, caution: 12, park: 38 }[status];
  // Rows grow toward the viewer: [height on the page, size]
  const rows = [[156, .72], [182, .92], [214, 1.18], [252, 1.5]].map(([y, k], r) => {
    let line = '', plants = '';
    const step = 44 * k;
    for (let x = 0, n = 0; x < 1200; x += step, n++) {
      line += rowPath(status, x, step, y, r + n);
      if (x + step / 2 < 1200) plants += `<path transform="translate(${f(x + step / 2)} ${y}) rotate(${(n + r) % 2 ? lean : -lean}) scale(${k})" d="M0 2V-9M0-7q-10 1-11-8 10-1 11 8zM0-9q9 0 10-9-10 0-10 9z"/>`;
    }
    return `<path d="${line}" fill="none" stroke="#3c1a18" stroke-width="${f(8 * k)}" stroke-linecap="round" stroke-linejoin="round"/><g fill="#8fdc4f" stroke="#8fdc4f" stroke-width="2.5">${plants}</g>`;
  });
  const sky = {
    go: cloud(446, 34, .62) + cloud(930, 22, .9) + cloud(-260, 40, .9) + cloud(1390, 34, .7),
    caution: '', unknown: '',
    park: `<g class="aurora">${mirrored(`${id}s`, '<path d="M0 52Q180-20 380 38T800 16t420 20V160H0z" fill="#35e0a1"/><path d="M0 78Q220 22 430 66T850 50t370 14V160H0z" fill="#ff4fa3"/>')}</g>`,
  }[status];
  return `<svg data-status="${status}" viewBox="550 0 100 270" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
    ${sky}
    ${mirrored(`${id}h`, `<path d="M0 104Q150 62 330 98T640 92Q820 50 980 88T1200 80V170H0z" fill="${land[0]}"/>`)}
    <g transform="translate(884 88) scale(.8)">${windmill(land[2])}</g>
    ${mirrored(`${id}n`, `<path d="M0 128Q220 92 460 112T860 126Q1040 92 1200 116V170H0z" fill="${land[1]}"/>`)}
    ${tree(414, 114, .95, land[1])}${tree(1000, 112, 1.1, land[1])}${tree(1026, 112, .8, land[1])}
    <g transform="translate(440 116)">${farmstead(land)}</g>${tree(552, 119, .8, land[1])}
    ${mirrored(`${id}f`, `<path d="M0 136Q300 120 600 132T1200 126V271H0z" fill="#5a2d22"/>
    <path d="M0 136Q300 120 600 132T1200 126V134Q900 140 600 140T0 145z" fill="#8a4a2f"/>
    ${rows.slice(0, 3).join('')}`)}
    <g class="drive" transform="translate(634 130) rotate(${{ go: 0, unknown: 0, caution: -3, park: -11 }[status]} 60 90)"><g class="tractor">${TRACTOR}
      <g class="signal" fill="none" stroke="${status === 'park' ? '#ffd23f' : INK}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round">${SIGNAL[status]}</g></g></g>
    ${mirrored(`${id}r`, rows[3])}
  </svg>`;
}

/* ---------- wordmark: starts on the row, drifts off it ---------- */
const DRIFT = [[0, 0], [0, 0], [-1, 1], [2, -2], [-4, 3], [6, -4], [-8, 5], [12, -3]];
export const wordmark = () => `<span class="wm" aria-hidden="true"><span>FIELD</span> <span>${[...'FORECAST']
  .map((c, i) => `<i style="transform:translateY(${DRIFT[i][1]}%) rotate(${DRIFT[i][0]}deg)">${c}</i>`).join('')}</span></span><span class="sr">Field Forecast</span>`;
