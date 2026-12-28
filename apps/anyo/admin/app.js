import { $, h, api, oops, toast, plural, iconBtn, PHONE } from './lib.js';
import { FONTS, fontFaces, onColor, defaultBrand, media } from '../theme.js';
import { editor } from './editor.js';
import { brandPage } from './brand.js';
import { TEMPLATES } from './templates.js';

const app = $('#app');
document.head.append(h('style', Object.keys(FONTS).map(f => fontFaces({ headFont: f, bodyFont: f })).join('')));
let leave = null;   // flushes unsaved work and removes listeners before switching screens

const when = t => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
const fontOf = b => `${b.headFile ? `"brand-${b.headFile}", ` : ''}"${FONTS[b.headFont][0]}", ${FONTS[b.headFont][1]}`;
const look = b => ({ '--c': b.canvas, '--p': b.primary, '--s': b.surface, '--i': b.ink, '--f': fontOf(b), '--w': b.headWeight, '--r': Math.min(b.radius, 14) + 'px' });

async function home() {
  const { forms, brands, password } = await api('GET', '/home'), brandOf = id => brands.find(b => b.id === id);
  document.title = 'Anyo';
  for (const b of brands) if (b.headFile) document.head.append(h('style', fontFaces(b)));
  const make = async (doc, brand) => { try { const f = await api('POST', '/forms', { doc, brand: brand || forms[0]?.brand }); location.hash = `#/form/${f.id}`; } catch (e) { oops(e); } };
  const status = f => !f.published ? 'Draft' : f.closed ? 'Closed' : f.changed ? 'Live, with unpublished edits' : 'Live';

  const list = h('ul.forms');
  const draw = q => list.replaceChildren(...forms.filter(f => (f.title + ' ' + brandOf(f.brand).name).toLowerCase().includes(q.toLowerCase())).map(f => { const b = brandOf(f.brand); return h('li', { style: look(b) },
    h('a.thumb', { href: `#/form/${f.id}`, 'aria-label': `Edit ${f.title || 'Untitled form'}` }, b.logo && h('img', { src: media.url(b.logo), alt: '' }), h('span.sheet', h('b', f.title || 'Untitled form'), h('i'), h('i'), h('em')) ),
    h('div.meta', h('div', h('a', { href: `#/form/${f.id}/responses` }, plural(f.count, 'response')), h('p', `${status(f)}, edited ${when(f.updated)}`)),
      iconBtn('copy', `Duplicate ${f.title || 'form'}`, async () => { try { await api('POST', '/forms', { copy: f.id }); await route(); toast('Form duplicated'); } catch (e) { oops(e); } }),
      iconBtn('trash', `Delete ${f.title || 'form'}`, async () => { if (confirm(`Delete “${f.title || 'Untitled form'}”${f.count ? ` and its ${plural(f.count, 'response')}` : ''}? This can’t be undone.`)) try { await api('DELETE', `/forms/${f.id}`); await route(); } catch (e) { oops(e); } }))); }));
  draw('');

  app.replaceChildren(h('header.top', h('a.logo', { href: '#/' }, 'Anyo'), h('span.grow'), password && h('button.btn', { onclick: async () => { await api('POST', '/logout', {}); location.reload(); } }, 'Sign out')),
    h('main.home',
      h('section', h('h1', 'Start a form'), h('div.starts', h('button.start.blank', { onclick: () => make() }, h('b', 'Blank form'), h('span', 'Write it from scratch')), TEMPLATES.map(t => h('button.start', { onclick: () => make(t.doc) }, h('b', t.name), h('span', t.about))))),
      h('section', h('div.sec', h('h2', 'Your forms'), forms.length > 3 && h('input.in', { type: 'search', placeholder: 'Search forms', 'aria-label': 'Search forms', oninput: e => draw(e.target.value) })), forms.length ? list : h('p.quiet', 'Nothing here yet. Start one above and it will show up here, dressed in its brand.')),
      h('section', h('div.sec', h('h2', 'Brands'), h('button.btn', { onclick: async () => { try { const b = await api('POST', '/brands', defaultBrand()); location.hash = `#/brand/${b.id}`; } catch (e) { oops(e); } } }, 'New brand')), h('p.quiet', 'A brand holds the logo, colours, fonts and layout. Edit it once and every form that uses it follows.'),
        h('ul.brands', brands.map(b => h('li', { style: look(b) }, h('a', { href: `#/brand/${b.id}` }, h('span.chipset', { style: { color: onColor(b.primary) } }, b.logo ? h('img', { src: media.url(b.logo), alt: '' }) : h('b', 'Aa')), h('strong', b.name), h('span', b.used ? `Used by ${plural(b.used, 'form')}` : 'Not used yet'))))))));
}

async function route() {
  if (leave) { const l = leave; leave = null; await l().catch(() => {}); }
  const [, kind, id, tab] = location.hash.split('/');
  try {
    if (kind === 'form') leave = await editor(app, id, tab || 'build');
    else if (kind === 'fill' && PHONE) leave = await PHONE.fill(app, id);
    else if (kind === 'brand') leave = await brandPage(app, id);
    else await home();
  } catch (e) { oops(e); app.replaceChildren(h('main.home', h('h1', 'That didn’t open'), h('p', e.message), h('a.btn', { href: '#/' }, 'Back to your forms'))); }
}
addEventListener('hashchange', async e => {
  const at = u => new URL(u).hash.split('/').slice(1, 3).join('/');
  // Tabs inside one form are switched by the editor itself.
  if (location.hash.startsWith('#/form/') && at(e.oldURL) === at(e.newURL)) return;
  scrollTo(0, 0); await route();
});
route();
