// The bottom sheet: springs in, follows the finger, and can be caught or thrown mid-flight.

const RESPONSE = 0.3; // seconds, critically damped
const W = (2 * Math.PI) / RESPONSE;

/** One exact step of a critically damped spring, so slow frames can't blow it up. */
export function springStep({ y, v }, target, dt) {
  const x = y - target, c = v + W * x, e = Math.exp(-W * dt);
  return { y: target + (x + c * dt) * e, v: (v - W * c * dt) * e };
}

/** Would this drag come to rest past halfway? (px, px/s, px) */
export const shouldDismiss = (y, v, height) => y + (v / 1000) * 0.998 / (1 - 0.998) > height / 2;

const rubberband = (over, size) => (over * size * 0.55) / (size + 0.55 * over);

export function createSheet(el) {
  const head = el.querySelector('.sheet-head');
  const plain = () => document.hidden || matchMedia('(prefers-reduced-motion: reduce), (min-width: 800px)').matches;
  let s = { y: 0, v: 0 }, frame = 0, drag = null;

  const paint = () => {
    el.style.transform = s.y ? `translateY(${s.y}px)` : '';
    el.style.setProperty('--dim', Math.min(1, Math.max(0, 1 - s.y / (el.offsetHeight || 1))));
  };
  const stop = () => { cancelAnimationFrame(frame); frame = 0; };
  function settle(closing) {
    stop();
    const finish = () => {
      s = { y: 0, v: 0 };
      if (closing) el.close();
      paint();
    };
    if (plain()) return finish();
    let last = performance.now();
    const tick = now => {
      const target = closing ? el.offsetHeight : 0;
      s = springStep(s, target, Math.min(0.064, Math.max(0, now - last) / 1000));
      last = now;
      if (closing ? s.y >= target - 1 : Math.abs(s.y) < 0.5 && Math.abs(s.v) < 10) return finish();
      paint();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }

  function open() {
    if (!el.open) {
      el.showModal();
      s = { y: plain() ? 0 : el.offsetHeight, v: 0 };
      paint();
    }
    settle(false);
  }
  const close = () => { if (el.open) settle(true); };

  head.addEventListener('pointerdown', e => {
    if (e.button || e.target.closest('button') || matchMedia('(min-width: 800px)').matches) return;
    stop();
    head.setPointerCapture(e.pointerId);
    drag = { grab: e.clientY - s.y, trail: [[e.timeStamp, e.clientY]] };
  });
  head.addEventListener('pointermove', e => {
    if (!drag) return;
    const y = e.clientY - drag.grab;
    s = { y: y < 0 ? -rubberband(-y, el.offsetHeight) : y, v: 0 };
    drag.trail = [...drag.trail.filter(([t]) => e.timeStamp - t < 80), [e.timeStamp, e.clientY]];
    paint();
  });
  const release = e => {
    if (!drag) return;
    const [t0, y0] = drag.trail[0];
    const dt = e.timeStamp - t0;
    s.v = e.type === 'pointerup' && dt > 0 && dt < 120 ? ((e.clientY - y0) / dt) * 1000 : 0;
    drag = null;
    settle(shouldDismiss(s.y, s.v, el.offsetHeight));
  };
  head.addEventListener('pointerup', release);
  head.addEventListener('pointercancel', release);
  el.addEventListener('cancel', e => { e.preventDefault(); close(); });
  el.addEventListener('close', () => { stop(); drag = null; s = { y: 0, v: 0 }; });
  return { open, close };
}
