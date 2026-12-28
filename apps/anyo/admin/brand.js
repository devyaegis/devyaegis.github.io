import { h, icon, api, oops, toast, saver, uploadAsset, ICON, plural } from './lib.js';
import { FONTS, applyBrand, cleanBrand, contrast, defaultBrand, STARTERS, media } from '../theme.js';
import { mountForm } from '../render.js';
import { cleanDoc } from '../core.js';

const SAMPLE = cleanDoc({ title: 'Reserve a table', intro: 'Tell us when you’re coming and we’ll save you a spot.', blocks: [
  { id: 'bsmp1', type: 'short', title: 'Full name', required: true }, { id: 'bsmp2', type: 'choice', title: 'Where would you like to sit?', options: ['Inside', 'Garden', 'Bar'] },
  { id: 'bsmp3', type: 'scale', title: 'How hungry are you?', min: 1, max: 5, minLabel: 'Just a snack', maxLabel: 'Starving' }, { id: 'bsmp4', type: 'long', title: 'Anything we should know?' }] });

/** The main colours in a logo, most common first, skipping near-duplicates. */
async function palette(assetId) {
  const img = new Image(); img.src = media.url(assetId); await img.decode();
  const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, 64, 64);
  const px = g.getImageData(0, 0, 64, 64).data, bins = new Map();
  for (let i = 0; i < px.length; i += 4) { if (px[i + 3] < 200) continue; const k = [px[i] >> 4, px[i + 1] >> 4, px[i + 2] >> 4].join(), e = bins.get(k) || [0, 0, 0, 0]; e[0]++; e[1] += px[i]; e[2] += px[i + 1]; e[3] += px[i + 2]; bins.set(k, e); }
  const out = []; for (const [n, r, gr, b] of [...bins.values()].sort((a, z) => z[0] - a[0])) { const v = [r / n, gr / n, b / n]; if (n > 12 && out.every(o => Math.hypot(...o.map((x, i) => x - v[i])) > 48)) out.push(v); if (out.length === 6) break; }
  return out.map(v => '#' + v.map(x => Math.round(x).toString(16).padStart(2, '0')).join(''));
}

/** Controls on the left, a working form on the right. Returns the saver so callers can flush it. */
export function brandPanel(host, { brands, current, doc, state, onPick, onGone }) {
  let b = brands.find(x => x.id === current);
  const save = saver(async () => { const mine = b; const { used, ...fresh } = await api('PUT', `/brands/${mine.id}`, mine); Object.assign(mine, { name: fresh.name }); }, state);
  const root = h('div.af'), view = h('div.bview', root), panel = h('div.bpanel');
  let frame; const paint = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => mountForm(root, { doc: doc?.() || SAMPLE, brand: b, preview: true })); };
  const set = (k, v, redraw) => { b[k] = v; save.touch(); ['layout', 'logo', 'cover', 'footer', 'footerUrl'].includes(k) ? paint() : applyBrand(root, b); warn(); if (redraw) draw(); };

  const row = (label, el) => h('div.brow', h('span', label), el);
  const seg = (k, label, opts) => row(label, h('div.seg', { role: 'group', 'aria-label': label }, Object.entries(opts).map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(String(b[k]) === v), onclick: e => { set(k, v === 'true' ? true : v === 'false' ? false : v); e.target.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === e.target)); } }, l))));
  const range = (k, label, min, max, unit = 'px', stepBy = 1) => { const out = h('output', b[k] + unit); return row(label, h('div.range', h('input', { type: 'range', min, max, step: stepBy, value: b[k], 'aria-label': label, oninput: e => { out.textContent = e.target.value + unit; set(k, +e.target.value); } }), out)); };
  const colour = (k, label) => { const text = h('input.in.hex', { value: b[k], 'aria-label': `${label} colour code`, maxlength: 7, spellcheck: 'false', onchange: e => { let v = e.target.value.trim().toLowerCase(); if (!v.startsWith('#')) v = '#' + v; if (/^#[0-9a-f]{3}$/.test(v)) v = '#' + [...v.slice(1)].map(c => c + c).join(''); if (/^#[0-9a-f]{6}$/.test(v)) { set(k, v); pick.value = v; } e.target.value = b[k]; } }), pick = h('input', { type: 'color', value: b[k], 'aria-label': label, oninput: e => { text.value = e.target.value; set(k, e.target.value); } }); return row(label, h('div.colour', pick, text)); };
  const upload = (k, label, accept, clearText = 'Remove') => { const input = h('input', { type: 'file', accept, hidden: true, onchange: async e => { const f = e.target.files[0]; if (!f) return; try { set(k, (await uploadAsset(f)).id, true); } catch (x) { oops(x); } } }); return row(label, h('div.up', b[k] && accept.startsWith('image') && h('img', { src: media.url(b[k]), alt: '' }), h('button.btn', { type: 'button', onclick: () => input.click() }, b[k] ? 'Replace' : 'Upload'), b[k] && h('button.link', { type: 'button', onclick: () => set(k, '', true) }, clearText), input)); };
  const font = (k, file, label) => [row(label, h('select.in', { value: b[k], 'aria-label': label, disabled: !!b[file], onchange: e => set(k, e.target.value) }, Object.entries(FONTS).map(([v, [n]]) => h('option', { value: v }, n)))), upload(file, 'Or your own font', '.woff2,.woff,.ttf,.otf')];
  const text = (k, label, more = {}, tag = 'input') => h('label.f', h('span', label), h(tag + '.in', { value: b[k], oninput: e => set(k, e.target.value), ...more }));

  const warning = h('p.note', { role: 'status', hidden: true });
  function warn() { const low = contrast(b.ink, b.surface) < 4.5; warning.hidden = !low; warning.textContent = low ? 'The text is hard to read on this card colour. Make one of them darker or lighter.' : ''; }

  const swatches = h('div.swatches');
  async function logoColours() { swatches.replaceChildren(); if (!b.logo) return; try { const list = await palette(b.logo); if (list.length) swatches.replaceChildren(h('span', 'From your logo. Click one to use it as the main colour.'), h('div', list.map(c => h('button', { type: 'button', style: { background: c }, 'aria-label': `Use ${c}`, title: c, onclick: () => set('primary', c, true) })))); } catch { /* some SVGs can't be sampled */ } }

  function draw() {
    const y = panel.scrollTop, open = [...panel.querySelectorAll('details')].map(d => d.open);
    const group = (title, ...kids) => h('details', { open: true }, h('summary', title), h('div', kids));
    panel.replaceChildren(
      brands && onPick && h('div.bpick', h('label.f', h('span', 'Brand on this form'), h('select.in', { value: b.id, onchange: async e => { const next = e.target.value; try { await save.flush(); await onPick(next); b = brands.find(x => x.id === next); draw(); paint(); } catch (x) { oops(x); draw(); } } }, brands.map(x => h('option', { value: x.id }, x.name)))),
        h('button.btn', { type: 'button', onclick: async () => { try { await save.flush(); const { id, used, ...rest } = b, n = await api('POST', '/brands', { ...rest, name: `${b.name} copy` }); brands.push(n); await onPick(n.id); b = n; draw(); paint(); toast('Now editing a copy. Other forms keep the original.'); } catch (x) { oops(x); } } }, 'Duplicate')),
      h('p.quiet', 'Changes show right away on every live form that uses this brand.'), warning,
      group('Identity', text('name', 'Brand name', { maxlength: 80, onchange: () => draw() }), upload('logo', 'Logo', 'image/*'), b.logo && range('logoSize', 'Logo height', 24, 160), b.logo && seg('logoAlign', 'Logo position', { left: 'Left', center: 'Centre' }), upload('cover', 'Cover image', 'image/*'), b.cover && range('coverHeight', 'Cover height', 80, 400)),
      group('Colour', h('div.presets', { role: 'group', 'aria-label': 'Starting points' }, STARTERS.map(s => { const c = { ...defaultBrand(), ...s }; return h('button', { type: 'button', title: s.name, 'aria-label': `Start from ${s.name}`, style: { '--c': c.canvas, '--p': c.primary, '--s': c.surface }, onclick: () => { const { name, ...look } = c, keep = Object.fromEntries(['name', 'logo', 'logoSize', 'logoAlign', 'cover', 'coverHeight', 'headFile', 'bodyFile', 'footer', 'footerUrl', 'css'].map(k => [k, b[k]])), before = { ...b }; Object.assign(b, look, keep); save.touch(); draw(); paint(); toast(`Started from ${name}`, 'Undo', () => { Object.assign(b, before); save.touch(); draw(); paint(); }); } }, h('i')); })),
        swatches, colour('primary', 'Main'), colour('canvas', 'Background'), colour('surface', 'Card'), colour('ink', 'Text')),
      group('Type', font('headFont', 'headFile', 'Headings'), range('headWeight', 'Heading weight', 400, 900, '', 100), font('bodyFont', 'bodyFile', 'Body'), range('size', 'Text size', 15, 20)),
      group('Layout', seg('layout', 'Flow', { cards: 'Cards', page: 'One page', steps: 'One by one' }), seg('fields', 'Answer boxes', { line: 'Line', box: 'Box', fill: 'Filled' }), seg('buttons', 'Button', { fill: 'Solid', outline: 'Outline' }), seg('width', 'Width', { narrow: 'Narrow', normal: 'Normal', wide: 'Wide' }), range('radius', 'Corners', 0, 28), seg('edge', 'Colour bar on top', { true: 'On', false: 'Off' })),
      group('Footer and extras', text('footer', 'Footer text', { rows: 2, maxlength: 300, placeholder: 'Your company, privacy contact' }, 'textarea'), text('footerUrl', 'Footer link', { type: 'url', placeholder: 'https://' }), text('css', 'Custom CSS', { rows: 5, spellcheck: 'false', class: 'code', placeholder: '.af-card { border: 1px solid }' }, 'textarea')));
    panel.querySelectorAll('details').forEach((d, i) => { if (open[i] != null) d.open = open[i]; }); panel.scrollTop = y; logoColours(); warn();
  }
  host.replaceChildren(h('div.studio', panel, view)); draw(); paint();
  return save;
}

export async function brandPage(app, id) {
  const { brands } = await api('GET', '/home'), b = brands.find(x => x.id === id); if (!b) throw new Error('That brand no longer exists.');
  const state = h('span.state', { role: 'status' }, 'Saved'), host = h('div.stage'); document.title = `${b.name} – Anyo`;
  app.replaceChildren(h('header.top.ed.short', h('a.ib', { href: '#/', 'aria-label': 'All forms', title: 'All forms' }, icon(ICON.back)), h('span.name', 'Brand'), state, h('span.grow'), h('span.quiet', b.used ? `Used by ${plural(b.used, 'form')}` : ''),
    !b.used && brands.length > 1 && h('button.btn', { onclick: async () => { if (!confirm(`Delete the brand “${b.name}”? This can’t be undone.`)) return; try { await save.flush().catch(() => {}); await api('DELETE', `/brands/${id}`); location.hash = '#/'; } catch (e) { oops(e); } } }, 'Delete brand')), host);
  document.body.dataset.tab = 'brand';
  const save = brandPanel(host, { brands, current: id, state: s => { state.textContent = s; } });
  const onLeave = e => { if (save.dirty) e.preventDefault(); }; addEventListener('beforeunload', onLeave);
  return async () => { removeEventListener('beforeunload', onLeave); delete document.body.dataset.tab; await save.flush(); };
}
