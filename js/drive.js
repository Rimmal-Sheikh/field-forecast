// The tractor crosses the field with the scroll: forward on the way down, backing up on the way up.

const clamp = n => Math.min(1, Math.max(0, n));

/** 0 when the field is half in view, 1 when half of it has gone under the top bar. */
export function scrollProgress(scroll, { top, height, view, bar }) {
  const middle = top + height / 2;
  const from = Math.max(0, middle - view);
  return clamp((scroll - from) / Math.max(1, middle - bar - from));
}

/** Where the tractor sits in the drawing: 270 tall, centred on x = 600, as wide as the screen allows. */
export function tractorX(progress, width, height) {
  const visible = width * (270 / height);
  const left = 600 - visible / 2;
  const from = left + Math.max(62, visible * 0.25), to = left + visible - 80;
  return from + (to - from) * progress;
}

/** How far off its line the sun pushes it at x: vertical drift and heading. */
export function wander(status, x) {
  const [size, wave, lean] = { caution: [3, 60, -1], park: [9, 34, -4] }[status] ?? [0, 1, 0];
  return { y: size * Math.sin(x / wave), turn: lean + size * 0.8 * Math.cos(x / wave) };
}

/** Put every tractor on the page where the scroll says it should be. */
export function placeTractor() {
  const field = document.getElementById('scene');
  if (!field || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = field.getBoundingClientRect();
  const bar = document.querySelector('.replay-bar')?.offsetHeight ?? 0;
  const progress = scrollProgress(scrollY, { top: box.top + scrollY, height: box.height, view: innerHeight, bar });
  const x = tractorX(progress, box.width, box.height);
  for (const svg of field.querySelectorAll('svg')) {
    const { y, turn } = wander(svg.dataset.status, x);
    svg.querySelector('.drive').setAttribute('transform', `translate(${x.toFixed(1)} ${(130 + y).toFixed(1)}) rotate(${turn.toFixed(1)} 60 90)`);
    for (const w of svg.querySelectorAll('.wheel')) {
      const { cx, cy, r } = w.dataset;
      w.setAttribute('transform', `rotate(${((x / r) * 57.2958).toFixed(1)} ${cx} ${cy})`);
    }
  }
}

export function followScroll() {
  let queued = false;
  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; placeTractor(); });
  };
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
}
