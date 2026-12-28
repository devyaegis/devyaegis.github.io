import { h, icon } from '../dom.js';
export { h, icon };
/** Set by the phone app, where forms and answers live on the phone itself. */
export const PHONE = globalThis.anyoPhone;
export const $ = s => document.querySelector(s);

export async function api(method, url, body, opts = {}) {
  let r;
  try { r = await fetch('/api' + url, { method, headers: opts.headers || (body ? { 'Content-Type': 'application/json' } : {}), body: opts.headers ? body : body && JSON.stringify(body), keepalive: opts.keepalive }); }
  catch { throw new Error('Can’t reach the server. Check that Anyo is running.'); }
  const out = await r.json().catch(() => ({}));
  if (r.status === 401) location.reload();
  if (!r.ok) throw new Error(out.error || 'Something went wrong.');
  return out;
}
export const uploadAsset = file => {
  // Browsers often leave font files untyped.
  const type = file.type && !/octet-stream|x-font|application\/font/.test(file.type) ? file.type : { woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', otf: 'font/otf' }[file.name.split('.').pop().toLowerCase()] || file.type;
  return api('POST', '/assets', file, { headers: { 'Content-Type': type || 'application/octet-stream', 'X-Name': encodeURIComponent(file.name) } });
};

let timer;
export function toast(text, action, fn) {
  const box = $('#toast'); clearTimeout(timer);
  box.replaceChildren(text, ...(action ? [h('button', { onclick: () => { box.replaceChildren(); fn(); } }, action)] : []));
  timer = setTimeout(() => box.replaceChildren(), action ? 7000 : 3500);
}
export const hush = () => { clearTimeout(timer); $('#toast').replaceChildren(); };
export const oops = e => { console.error(e); toast(e.message); };
export async function copy(text, done) { try { await navigator.clipboard.writeText(text); toast(done); } catch { toast('Copying is blocked here. Select the text and copy it yourself.'); } }

/** Save `ms` after the last change, one request at a time. flush() saves now. */
export function saver(save, onState, ms = 500) {
  let t, dirty = false, running = null;
  async function run() {
    clearTimeout(t); if (running) { await running; if (dirty) return run(); return; }
    if (!dirty) return; dirty = false; onState('Saving');
    running = save().then(() => onState(dirty ? 'Saving' : 'Saved'), e => { dirty = true; onState('Not saved'); oops(e); t = setTimeout(() => run().catch(() => {}), 5000); throw e; }).finally(() => { running = null; });
    await running; if (dirty) return run();
  }
  return { touch() { dirty = true; onState('Saving'); clearTimeout(t); t = setTimeout(() => run().catch(() => {}), ms); }, flush: run, get dirty() { return dirty || !!running; } };
}

export const ICON = {
  add: 'M12 5v14M5 12h14', head: 'M6 5v14M18 5v14M6 12h12', text: 'M4 7h16M4 12h16M4 17h10', image: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15 9h.01', rule: 'M4 12h16', page: 'M4 9V4h16v5M4 15v5h16v-5M3 12h2M8 12h3M13 12h3M19 12h2',
  up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6', copy: 'M9 9h11v11H9zM5 15H4V4h11v1', trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', undo: 'M9 6L4 11l5 5M4 11h11a4.5 4.5 0 0 1 0 9h-3', redo: 'M15 6l5 5-5 5M20 11H9a4.5 4.5 0 0 0 0 9h3', x: 'M6 6l12 12M18 6L6 18', back: 'M15 5l-7 7 7 7', grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
};
export const iconBtn = (name, label, onclick, more = {}) => h('button.ib', { type: 'button', 'aria-label': label, title: label, onclick, ...more }, icon(ICON[name]));
export const plural = (n, one, many = one + 's') => `${n.toLocaleString()} ${n === 1 ? one : many}`;
