// Draws a form for people to answer. Also drives the previews in the editor.
import { h, icon } from './dom.js';
import { applyBrand, media } from './theme.js';
import { OTHER, check, isEmpty, isQuestion, pagesOf, submit, visibleIds } from './core.js';

let copies = 0;
const STAR = 'M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1-5.4-3-5.4 3 1.1-6.1L3.200 9.600l6.1-.8z';
const paragraphs = t => t.split(/\n{2,}/).filter(Boolean).map(p => h('p', p));

export function mountForm(root, { doc, brand: rawBrand, closed, preview, prefill = {}, saveKey, send, upload }) {
  const brand = applyBrand(root, rawBrand), uidx = 'f' + ++copies, set = doc.settings;
  const steps = brand.layout === 'steps';
  let answers = {}, at = 0, busy = false, uploading = 0;

  const logo = brand.logo && h('img.af-logo', { src: media.url(brand.logo), alt: brand.name });
  const cover = brand.cover && h('img.af-cover', { src: media.url(brand.cover), alt: '' });
  const footer = brand.footer && h('footer.af-foot', brand.footerUrl ? h('a', { href: brand.footerUrl, target: '_blank', rel: 'noopener' }, brand.footer) : brand.footer);
  const frame = (...kids) => root.replaceChildren(h('div.af-wrap', cover, logo, ...kids, footer));
  const notice = (title, text, ...more) => { frame(h('div.af-card.af-first.af-notice', h('h1', { tabindex: '-1' }, title), paragraphs(text), more)); };

  if (closed) return notice(doc.title || 'Untitled form', set.closedText);

  try { if (saveKey) answers = JSON.parse(sessionStorage.getItem(saveKey)) || {}; } catch { answers = {}; }
  for (const b of doc.blocks) {
    if (!isQuestion(b)) continue;
    if (!(b.id in answers) && prefill[b.id] != null && b.type !== 'file') answers[b.id] = b.type === 'checks' ? prefill[b.id].split('|') : prefill[b.id];
    if (b.id in answers && check(b, answers[b.id]) && !['short', 'long', 'email', 'phone', 'url'].includes(b.type)) delete answers[b.id];
  }

  /* ---------- fields ---------- */
  const els = {}, errs = {};
  const put = (b, v) => { isEmpty(v) ? delete answers[b.id] : answers[b.id] = v; if (errs[b.id]?.textContent) setError(b, check(b, v)); keep(); sync(); };
  const keep = () => { try { if (saveKey) sessionStorage.setItem(saveKey, JSON.stringify(answers)); } catch { /* private mode */ } };

  function setError(b, message) {
    errs[b.id].textContent = message; els[b.id].classList.toggle('bad', !!message);
    els[b.id].querySelectorAll('input,select,textarea').forEach(i => message ? i.setAttribute('aria-invalid', 'true') : i.removeAttribute('aria-invalid'));
  }

  function options(b, id) {
    const many = b.type === 'checks', name = id, list = b.shuffle && !preview ? b.options.map(o => [Math.random(), o]).sort((x, y) => x[0] - y[0]).map(x => x[1]) : b.options;
    const has = v => many ? (answers[b.id] || []).includes(v) : answers[b.id] === v;
    const now = [answers[b.id] ?? []].flat().find(v => typeof v === 'string' && v.startsWith(OTHER));
    const box = h('div.af-opts');
    const read = () => { const v = [...box.querySelectorAll('.af-pick:checked')].map(i => i.value === OTHER ? OTHER + otherText.value.trim() : i.value); put(b, many ? v : v[0]); };
    const pick = (v, on) => h('input.af-pick', { type: many ? 'checkbox' : 'radio', name, value: v, checked: on, onchange: read });
    const otherText = h('input.af-in', { type: 'text', 'aria-label': 'Other answer', maxlength: 900, value: now ? now.slice(OTHER.length) : '', oninput: e => { const p = box.querySelector(`.af-pick[value="${OTHER}"]`); if (e.target.value) p.checked = true; read(); } });
    box.append(...list.map(o => h('label.af-opt', pick(o, has(o)), h('span', o))));
    if (b.other) box.append(h('div.af-opt.af-other', h('label', pick(OTHER, !!now), h('span', 'Other:')), otherText));
    if (!many && !b.required) box.append(h('button.af-clear', { type: 'button', onclick: () => { box.querySelectorAll('.af-pick').forEach(i => { i.checked = false; }); otherText.value = ''; put(b); } }, 'Clear selection'));
    return box;
  }
  function numbers(b, id) {
    const lo = b.type === 'scale' ? b.min : 1, all = Array.from({ length: b.max - lo + 1 }, (_, i) => lo + i), star = b.type === 'rating';
    const box = h(star ? 'div.af-stars' : 'div.af-scale', all.map(n => h('label', h('input', { type: 'radio', name: id, value: n, checked: +answers[b.id] === n && b.id in answers, 'aria-label': star ? `${n} of ${b.max}` : `${n}${n === lo && b.minLabel ? `, ${b.minLabel}` : n === b.max && b.maxLabel ? `, ${b.maxLabel}` : ''}`, onchange: () => { paint(n); put(b, n); } }), star ? icon(STAR, 34) : h('span', String(n)))));
    const paint = n => { if (star) [...box.children].forEach((l, i) => l.classList.toggle('on', i < n)); };
    paint(+answers[b.id] || 0);
    return star ? box : h('div', box, (b.minLabel || b.maxLabel) && h('div.af-ends', { 'aria-hidden': 'true' }, h('span', b.minLabel), h('span', b.maxLabel)));
  }
  function filePick(b, id) {
    const note = h('span', { role: 'status' }), show = () => { note.textContent = answers[b.id]?.name || 'Up to 10 MB'; clear.hidden = !answers[b.id]; };
    const clear = h('button.af-clear', { type: 'button', onclick: () => { put(b); show(); } }, 'Remove');
    const input = h('input', { type: 'file', id, 'aria-describedby': id + '-e', onchange: async () => {
      const f = input.files[0]; input.value = ''; if (!f) return;
      if (f.size > 10 * 1024 * 1024) return setError(b, 'Files can be up to 10 MB.');
      setError(b, ''); note.textContent = `Uploading ${f.name}`; uploading++;
      try { put(b, preview ? { id: 'preview-preview-1', name: f.name } : await upload(f)); } catch (e) { setError(b, e.message); }
      uploading--; show();
    } });
    show(); return h('div.af-file', h('label.af-btn.af-ghost', { for: id }, 'Choose a file'), input, note, clear);
  }

  function field(b, id) {
    const common = { id, value: answers[b.id] ?? '', 'aria-describedby': id + '-e', 'aria-required': b.required ? 'true' : null, oninput: e => put(b, e.target.value) };
    switch (b.type) {
      case 'long': return h('textarea.af-in', { ...common, rows: 3, maxlength: 20000, placeholder: steps ? '' : 'Your answer' });
      case 'select': return h('select.af-in', { ...common, oninput: null, onchange: common.oninput }, h('option', { value: '' }, 'Choose'), b.options.map(o => h('option', { value: o }, o)));
      case 'choice': case 'checks': return options(b, id);
      case 'scale': case 'rating': return numbers(b, id);
      case 'file': return filePick(b, id);
      default: {
        const more = { short: { type: 'text' }, email: { type: 'email', autocomplete: 'email', placeholder: 'name@example.com' }, phone: { type: 'tel', autocomplete: 'tel', placeholder: '0917 123 4567' }, url: { type: 'url', placeholder: 'https://' }, number: { type: 'text', inputmode: 'decimal' }, date: { type: 'date' }, time: { type: 'time' } }[b.type];
        return h('input.af-in', { ...common, placeholder: b.type === 'short' ? 'Your answer' : null, ...more, maxlength: 2000 });
      }
    }
  }

  function block(b) {
    const id = `${uidx}-${b.id}`;
    if (!isQuestion(b)) return {
      heading: () => h('div.af-card.af-text', h('h2', b.title || 'Heading'), paragraphs(b.help)), text: () => h('div.af-card.af-text', paragraphs(b.title)),
      page: () => h('div.af-card.af-text.af-pagehead', { hidden: !b.title && !b.help }, h('h2', b.title), paragraphs(b.help)),
      image: () => h('figure.af-card.af-image', b.src && h('img', { src: media.url(b.src), alt: b.title }), b.help && h('figcaption', b.help)), divider: () => h('hr.af-rule'),
    }[b.type]();
    const group = ['choice', 'checks', 'scale', 'rating'].includes(b.type), title = [b.title || 'Untitled question', b.required && h('span.af-req', { title: 'Required' }, ' *')];
    errs[b.id] = h('p.af-err', { id: id + '-e', role: 'alert' });
    const kids = [b.help && h('div.af-help', { id: id + '-h' }, paragraphs(b.help)), field(b, id), errs[b.id]];
    return h('div.af-card', group ? h('fieldset', { 'aria-describedby': id + '-e' }, h('legend.af-q', title), kids) : [h('label.af-q', { for: id }, title), kids]);
  }

  /* ---------- screens ---------- */
  for (const b of doc.blocks) els[b.id] = block(b);
  function screens() {
    const shown = visibleIds(doc, answers), pages = pagesOf(doc, shown).map(p => [p.head, ...p.blocks].filter(b => b && shown.has(b.id)));
    if (!steps) return pages;
    // One question at a time; headings, text and images travel with the question that follows.
    return pages.flatMap(p => { const out = [[]]; for (const b of p) { out.at(-1).push(b); if (isQuestion(b)) out.push([]); } if (!out.at(-1).length && out.length > 1) out.pop(); return out; });
  }
  const head = h('div.af-card.af-first', h('h1', doc.title || 'Untitled form'), paragraphs(doc.intro), doc.blocks.some(b => b.required) && h('p.af-note', h('span.af-req', '*'), ' Required'));
  const bar = h('div.af-bar', { role: 'progressbar', 'aria-label': 'Progress', 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('i'));
  const back = h('button.af-btn.af-ghost', { type: 'button', onclick: () => go(at - 1) }, 'Back'), next = h('button.af-btn', { type: 'submit' });
  const problem = h('p.af-err.af-problem', { role: 'alert' });
  const trap = h('input', { type: 'text', name: 'website', tabindex: '-1', autocomplete: 'off', 'aria-hidden': 'true', class: 'af-trap' });
  const form = h('form.af-form', { novalidate: true, onsubmit: e => { e.preventDefault(); forward(); } }, head, doc.blocks.map(b => els[b.id]), trap, problem, h('div.af-nav', back, next, set.progress && bar));
  form.addEventListener('keydown', e => { if (e.key === 'Enter' && !steps && e.target.matches('input:not([type=file])')) e.preventDefault(); });

  function sync() {
    const all = screens(); at = Math.min(at, all.length - 1);
    const now = new Set(all[at].map(b => b.id));
    for (const b of doc.blocks) els[b.id].classList.toggle('af-off', !now.has(b.id));
    head.classList.toggle('af-off', at > 0);
    const last = at === all.length - 1;
    back.hidden = at === 0; next.textContent = busy ? 'Sending' : last ? set.submit : 'Next'; bar.hidden = all.length < 2;
    const pct = Math.round((at + 1) / all.length * 100); bar.firstChild.style.width = pct + '%'; bar.setAttribute('aria-valuenow', pct);
    return all;
  }
  const toTop = () => { if (!preview) root.scrollIntoView(); else root.parentElement.scrollTop = 0; };
  function go(i) { at = Math.max(0, i); sync(); problem.textContent = ''; toTop(); if (steps) form.querySelector('.af-card:not(.af-off) :is(.af-in,.af-pick,.af-scale input)')?.focus({ preventScroll: true }); }
  function reveal(ids) {
    const all = sync(), first = doc.blocks.find(b => ids.includes(b.id)); if (!first) return;
    const where = all.findIndex(s => s.includes(first)); if (where >= 0 && where !== at) { at = where; sync(); }
    els[first.id].querySelector('input,select,textarea')?.focus({ preventScroll: true }); els[first.id].scrollIntoView({ block: 'center' });
  }
  async function forward() {
    if (busy) return; problem.textContent = '';
    if (uploading) { problem.textContent = 'Wait for the upload to finish.'; return; }
    const all = sync(), bad = all[at].filter(b => { if (!isQuestion(b)) return false; const e = check(b, answers[b.id]); setError(b, e); return e; });
    if (bad.length) return reveal(bad.map(b => b.id));
    if (at < all.length - 1) return go(at + 1);
    const { errors } = submit(doc, answers);
    if (Object.keys(errors).length) { for (const b of doc.blocks) if (errors[b.id]) setError(b, errors[b.id]); return reveal(Object.keys(errors)); }
    busy = true; next.disabled = true; sync();
    try {
      if (!preview) await send(answers, trap.value);
      try { if (saveKey) sessionStorage.removeItem(saveKey); } catch { /* private mode */ }
      if (set.redirect && !preview) return location.assign(set.redirect);
      notice(set.thanksTitle, set.thanksText, preview && h('p.af-note', 'Preview only. Nothing was saved.'),
        (set.again || preview) && h('button.af-btn.af-ghost', { type: 'button', onclick: () => mountForm(root, { doc, brand: rawBrand, preview, saveKey, send, upload }) }, 'Send another response'));
      toTop(); root.querySelector('h1').focus({ preventScroll: true });
    } catch (e) {
      busy = false; next.disabled = false; sync(); problem.textContent = e.message;
      if (e.errors) { for (const b of doc.blocks) if (e.errors[b.id] && errs[b.id]) setError(b, e.errors[b.id]); reveal(Object.keys(e.errors)); }
    }
  }
  sync(); frame(form);
}
