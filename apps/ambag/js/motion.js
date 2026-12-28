// Motion between redraws. The page is rebuilt on every change, so this compares keyed elements before
// and after, and animates only what moved, arrived or changed value. Off when reduced motion is on.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const OUT = 'cubic-bezier(.2,.8,.2,1)', SPRING = 'cubic-bezier(.3,1.7,.5,1)';
const all = (root, sel) => [...root.querySelectorAll(sel)];
const run = (el, frames, ms, easing = OUT, delay = 0) => el.animate(frames, { duration: ms, easing, delay, fill: 'backwards' });

export function remember(root) {
  const seen = { spots: new Map(), pops: new Set(), values: new Map(), on: new Set() };
  if (calm.matches) return seen;
  for (const el of all(root, '[data-key]')) seen.spots.set(el.dataset.key, el.getBoundingClientRect());
  for (const el of all(root, '[data-pop]')) seen.pops.add(el.dataset.pop);
  for (const el of all(root, '[data-n]')) seen.values.set(el.dataset.v, +el.dataset.n);
  for (const el of all(root, '[data-on]')) seen.on.add(el.dataset.on);
  return seen;
}

/** `fresh` is true when a different bill opened: it prints out instead of comparing. */
export function play(root, seen, format, fresh) {
  if (calm.matches) return;
  if (fresh) {
    all(root, '.paper').forEach(p => run(p, [{ clipPath: 'inset(0 0 100% 0)', transform: 'translateY(-14px)' }, { clipPath: 'inset(0 0 0 0)', transform: 'none' }], 520));
    all(root, '.results > *, .pitch > *').forEach((el, i) => run(el, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], 300, OUT, Math.min(i, 8) * 40));
    return;
  }
  // Measure everything before animating anything.
  const spots = all(root, '[data-key]').map(el => [el, el.getBoundingClientRect(), seen.spots.get(el.dataset.key)]);
  let n = 0;
  for (const [el, now, was] of spots) {
    if (!was) run(el, [{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }], 280, OUT, Math.min(n++, 12) * 45);
    else if (Math.abs(was.left - now.left) + Math.abs(was.top - now.top) > 1) run(el, [{ transform: `translate(${was.left - now.left}px,${was.top - now.top}px)` }, { transform: 'none' }], 280);
  }
  for (const el of all(root, '[data-pop]')) if (!seen.pops.has(el.dataset.pop)) run(el, [{ transform: 'scale(.3)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], 300, SPRING);
  for (const el of all(root, '[data-on]')) if (!seen.on.has(el.dataset.on)) run(el, [{ clipPath: 'inset(0 50% 0 50%)' }, { clipPath: 'inset(0 0 0 0)' }], 200);
  for (const el of all(root, '[data-n]')) { const was = seen.values.get(el.dataset.v); if (was != null && was !== +el.dataset.n) count(el, was, +el.dataset.n, format); }
}

/** Roll an amount from its old value to its new one, always landing on the exact text. */
function count(el, from, to, format) {
  const end = el.textContent, start = performance.now(), ms = 380;
  const tick = t => {
    if (!el.isConnected) return;
    const k = Math.min(1, Math.max(0, (t - start) / ms));
    el.textContent = k === 1 ? end : format(Math.round(from + (to - from) * (1 - (1 - k) ** 3)));
    if (k < 1) requestAnimationFrame(tick);
  };
  tick(start);
}

/** Slide an element away and close the gap it leaves. Resolves once it is safe to remove. */
export async function leave(el, sideways) {
  if (!el || calm.matches) return;
  const box = el.getBoundingClientRect(), size = sideways ? 'width' : 'height';
  el.style.overflow = 'hidden'; el.style.pointerEvents = 'none';
  const slide = el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: sideways ? 'scale(.7)' : 'translateX(36px)' }], { duration: 170, easing: 'ease-in', fill: 'forwards' });
  const close = el.animate([{ [size]: box[size] + 'px', [sideways ? 'minWidth' : 'minHeight']: 0 }, { [size]: 0, [sideways ? 'minWidth' : 'minHeight']: 0 }], { duration: 170, delay: 110, easing: OUT, fill: 'both' });
  await Promise.allSettled([slide.finished, close.finished]);
}

const WAIT = 3200, PAUSE = 450;
/**
 * A delete button that hesitates. The first press asks and starts a countdown; the second, after a short
 * pause so a double-click can't slip through, returns true. Waiting, moving on or pressing Escape calls it off.
 */
export function sure(button) {
  if (button.dataset.armed) {
    if (performance.now() - button.dataset.armed < PAUSE) return false;
    button.disarm(); return true;
  }
  const label = button.innerHTML, name = button.getAttribute('aria-label');
  button.style.minWidth = button.offsetWidth + 'px';
  button.dataset.armed = performance.now(); button.style.setProperty('--wait', WAIT + 'ms');
  button.textContent = 'Tap again to delete'; button.removeAttribute('aria-label'); button.classList.add('armed');
  if (!calm.matches) button.animate([0, -5, 5, -3, 3, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 340, easing: 'ease-out' });
  const away = e => { if (!button.contains(e.target)) button.disarm(); };
  const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); button.disarm(); } };
  const timer = setTimeout(() => button.disarm(), WAIT);
  button.disarm = () => {
    clearTimeout(timer); removeEventListener('pointerdown', away, true); removeEventListener('keydown', key, true);
    delete button.dataset.armed; button.classList.remove('armed'); button.innerHTML = label; button.style.minWidth = ''; if (name) button.setAttribute('aria-label', name);
  };
  addEventListener('pointerdown', away, true); addEventListener('keydown', key, true);
  return false;
}
