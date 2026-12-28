// Runs Anyo with no server: its phone build's backend, with this browser's IndexedDB as the disk and made-up forms to start with.
import { openBackend } from './backend.js';
import { media, STARTERS, cleanBrand, defaultBrand } from './theme.js';
import { cleanDoc, isQuestion } from './core.js';
import { TEMPLATES } from './admin/templates.js';
import { mountForm } from './render.js';
import { h } from './dom.js';

/* ---------- where it's kept ---------- */
const memory = () => { const m = new Map(); return { get: async k => m.get(k), put: async (k, v) => { m.set(k, v); }, del: async k => { m.delete(k); }, keys: async () => [...m.keys()] }; };
const done = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function store() {
  try {
    const open = indexedDB.open('anyo-demo', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('files');
    const db = await done(open), files = mode => db.transaction('files', mode).objectStore('files');
    return { get: k => done(files('readonly').get(k)), put: (k, v) => done(files('readwrite').put(v, k)), del: k => done(files('readwrite').delete(k)), keys: () => done(files('readonly').getAllKeys()) };
  } catch (e) { console.warn('Storage is off, so changes last until this tab closes.', e); return memory(); }
}
const kv = await store();
const disk = {
  list: kv.keys, read: kv.get, write: kv.put, readBytes: kv.get, remove: kv.del,
  writeBytes: async (k, blob) => kv.put(k, new Uint8Array(await blob.arrayBuffer())),
};

/* ---------- example forms ---------- */
function examples() {
  const now = Date.now(), HOUR = 36e5, id = (kind, n) => `demo-${kind}-${String(n).padStart(6, '0')}`;
  const brands = STARTERS.map((s, i) => ({ id: id('brand', i), data: cleanBrand({ ...defaultBrand(), ...s }), created: now - 40 * 24 * HOUR + i }));
  const forms = [], responses = [];
  const add = (template, brand, title, intro, days, rows) => {
    const doc = cleanDoc({ ...TEMPLATES.find(t => t.name === template).doc, title, intro }), n = forms.length, form = id('form', n), t = now - days * 24 * HOUR;
    const asked = Object.fromEntries(doc.blocks.filter(isQuestion).map(b => [b.id, { title: b.title, type: b.type }]));
    forms.push({ id: form, slug: `demo${n}`, brand: brands.find(b => b.data.name === brand).id, draft: doc, live: structuredClone(doc), open: true, created: t, updated: t });
    rows.forEach((answers, i) => responses.push({ id: id('answer', n * 100 + i), form, at: t + (i + 1) * (days * 24 * HOUR) / (rows.length + 1), answers, asked: Object.fromEntries(Object.keys(answers).map(k => [k, asked[k]])) }));
  };
  const survey = (bsage, bswork, bsagre, bswhy) => ({ bscons: 'I agree', bsage, bswork, bsagre, ...(bswhy && { bswhy }) });
  add('Research survey', 'Persimmon', 'How our barangay decides', 'A short example survey on how neighbours are heard. All the answers here are made up.', 9, [
    survey('25–34', 'Teacher', 2, 'Meetings are on weekday mornings, when I’m in class.'), survey('45–59', 'Sari-sari store owner', 4, 'The kagawad drops by and asks.'),
    survey('18–24', 'Student', 2, 'We hear about projects after they start.'), survey('60 and over', 'Retired', 5, 'Seniors have a seat in the assembly.'),
    survey('35–44', 'Jeepney driver', 1, 'The rerouting was posted the night before.'), survey('25–34', 'Nurse', 3), survey('35–44', 'Vendor', 2, 'They listen, but nothing comes back to us.'), survey('18–24', 'Call centre agent', 3)]);
  const order = (boname, boitem, bohow, more = {}) => ({ boname, bofone: '0917 000 0000', boitem, bohow, bodate: new Date(now + 5 * 24 * HOUR).toISOString().slice(0, 10), ...more });
  add('Order form', 'Bakeshop', 'Ube pandesal pre-orders', 'Baked Saturday morning. Order by Thursday night.', 5, [
    order('Tess', ['Box of 12'], 'Pickup'), order('Migs', ['Box of 6', 'Party tray'], 'Delivery', { boaddr: '12 Example St, Quezon City' }), order('Joy', ['Box of 6'], 'Pickup', { bomore: 'Half with cheese, please' }), order('Paolo', ['Box of 12'], 'Pickup')]);
  add('Event RSVP', 'Night shift', 'Rooftop film night', 'Three short films and a potluck. Tell us if you can make it.', 2, [
    { brname: 'Ana', brcome: 'Yes, count me in', brmany: 2, brfood: ['Vegetarian'] }, { brname: 'Ben', brcome: 'Yes, count me in', brmany: 1 }, { brname: 'Cy', brcome: 'Sorry, I can’t', brnote: 'Next time!' }]);
  return { version: 1, brands, forms, responses, files: [] };
}

const save = (blob, name) => { const a = h('a', { href: URL.createObjectURL(blob), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };

try {
  if (!await disk.read('anyo.json')) await disk.write('anyo.json', JSON.stringify(examples()));
  const back = await openBackend(disk), web = window.fetch.bind(window);
  media.url = back.asset;
  window.fetch = (url, opts) => typeof url === 'string' && /^\/(api|f)\//.test(url) ? back.fetch(url, opts) : web(url, opts);

  window.anyoPhone = {
    /** The form, full screen, ready for one answer after another. */
    async fill(root, slug) {
      const page = back.page(slug); if (!page) throw new Error('This form isn’t published yet.');
      const form = h('div.af'), post = async (url, body, headers) => { const r = await window.fetch(url, { method: 'POST', body, headers }), out = await r.json(); if (!r.ok) throw Object.assign(new Error(out.error), { errors: out.errors }); return out; };
      root.replaceChildren(form, h('a.leave', { href: `#/form/${page.form}/responses` }, 'Finish and see responses'));
      document.body.dataset.fill = 'on'; document.body.style.background = page.brand.canvas;
      mountForm(form, {
        ...page, doc: { ...page.doc, settings: { ...page.doc.settings, again: true, redirect: '' } },
        send: (answers, website) => post(`/f/${slug}`, JSON.stringify({ answers, website })), upload: file => post(`/f/${slug}/file`, file, { 'X-Name': encodeURIComponent(file.name) }),
      });
      return async () => { delete document.body.dataset.fill; document.body.style.background = ''; };
    },
  };

  document.addEventListener('click', async e => {
    const [, kind, id] = e.target.closest?.('a[href^="/api/"]')?.getAttribute('href').match(/^\/api\/(forms|files)\/([\w-]+)/) || []; if (!kind) return;
    e.preventDefault();
    const { oops } = await import('./admin/lib.js');
    try { const { blob, name } = kind === 'forms' ? back.csv(id) : await back.upload(id); save(blob, name); } catch (x) { oops(x); }
  }, true);
  await import('./admin/app.js');
} catch (e) {
  console.error(e);
  document.getElementById('app').replaceChildren(h('main.home', h('h1', 'The demo couldn’t start'), h('p', 'Reload the page to try again. If it still doesn’t open, this browser may be blocking storage.')));
}
