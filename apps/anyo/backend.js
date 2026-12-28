// Anyo's server, rewritten to run inside the phone app: same routes and rules, one JSON file instead of a database.
import { cleanDoc, closed, isQuestion, newDoc, submit } from './core.js';
import { cleanBrand, defaultBrand, STARTERS } from './theme.js';
import { toCsv } from './csv.js';

const MB = 1024 * 1024, ASSETS = /^(image\/(png|jpeg|gif|webp|svg\+xml)|font\/(woff2?|ttf|otf))$/;
const fail = (status, message, extra) => { throw Object.assign(new Error(message), { status, extra }); };
const key = (n = 16) => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(n)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const slugKey = () => [...crypto.getRandomValues(new Uint8Array(6))].map(b => b.toString(16).padStart(2, '0')).join('');
const copyOf = v => JSON.parse(JSON.stringify(v));

/** `disk` has list, read, write, readBytes, writeBytes and remove. */
export async function openBackend(disk) {
  const names = await disk.list(), saved = ['anyo.json', 'anyo.json.new'].find(n => names.includes(n));
  // If the file is there but can't be read, stop: carrying on would replace it with an empty one.
  const db = saved ? JSON.parse(await disk.read(saved)) : { version: 1, brands: STARTERS.map((s, i) => ({ id: key(8), data: cleanBrand({ ...defaultBrand(), ...s }), created: Date.now() + i })), forms: [], responses: [], files: [] };
  const assets = new Map();
  const show = async f => { try { const bytes = await disk.readBytes('files/' + f.id); assets.set(f.id, URL.createObjectURL(new Blob([bytes], { type: f.mime }))); } catch (e) { console.error(e); } };
  await Promise.all(db.files.filter(f => !f.form).map(show));

  // One write at a time; a waiting write always carries the newest state.
  let running = null, waiting = null;
  const flush = async () => { await disk.write('anyo.json', JSON.stringify(db)); };
  function commit() {
    if (!running) return running = flush().finally(() => { running = null; });
    return waiting ??= running.catch(() => {}).then(() => { waiting = null; return commit(); });
  }
  const drop = files => { const ids = new Set(files.map(f => f.id)); db.files = db.files.filter(f => !ids.has(f.id)); return Promise.all([...ids].map(id => disk.remove('files/' + id))); };
  const old = db.files.filter(f => f.form && !f.response && f.at < Date.now() - 864e5); if (old.length) { await drop(old); await commit(); }

  const brandOut = b => b && { id: b.id, ...cleanBrand(b.data), used: db.forms.filter(f => f.brand === b.id).length };
  const brands = () => [...db.brands].sort((a, b) => a.created - b.created).map(brandOut), rawBrand = id => db.brands.find(b => b.id === id);
  const formOut = f => f && { id: f.id, slug: f.slug, brand: f.brand, doc: cleanDoc(f.draft), live: f.live ? cleanDoc(f.live) : null, changed: JSON.stringify(f.live) !== JSON.stringify(f.draft), open: f.open, created: f.created, updated: f.updated, count: db.responses.filter(r => r.form === f.id).length };
  const raw = id => db.forms.find(f => f.id === id) || fail(404, 'That form no longer exists.');
  const responses = id => db.responses.filter(r => r.form === id).reverse().map(({ form, ...r }) => r);
  async function receive(blob, max, file) {
    if (!blob?.size) fail(400, 'That file is empty.'); if (blob.size > max) fail(413, `Files can be up to ${max / MB} MB.`);
    const f = { id: key(), at: Date.now(), ...file }; await disk.writeBytes('files/' + f.id, blob); db.files.push(f); await commit(); return f;
  }
  const nameOf = head => decodeURIComponent(head['X-Name'] || '').replace(/[\x00-\x1f/\\]/g, '_').slice(0, 200) || 'file';

  const routes = [
    ['POST', '/f/:slug', async ({ slug }, body) => {
      const r = db.forms.find(f => f.slug === slug), f = formOut(r);
      if (!f || closed(f)) fail(410, f?.live?.settings.closedText || 'This form is closed.');
      const { clean, errors } = submit(f.live, body.answers && typeof body.answers === 'object' ? body.answers : {});
      const qs = f.live.blocks.filter(isQuestion), uploads = qs.filter(b => b.type === 'file' && clean[b.id]);
      for (const b of uploads) if (!db.files.some(x => x.id === clean[b.id].id && x.form === f.id && !x.response)) errors[b.id] = 'Upload the file again.';
      if (Object.keys(errors).length) fail(422, 'Some answers need another look.', { errors });
      const entry = { id: key(12), form: f.id, at: Date.now(), answers: clean, asked: Object.fromEntries(qs.filter(b => b.id in clean).map(b => [b.id, { title: b.title, type: b.type }])) };
      const mine = db.files.filter(x => uploads.some(b => clean[b.id].id === x.id));
      db.responses.push(entry); mine.forEach(x => { x.response = entry.id; });
      try { await commit(); } catch (e) { db.responses = db.responses.filter(x => x !== entry); mine.forEach(x => { delete x.response; }); console.error(e); fail(507, 'The answer couldn’t be saved. This browser’s storage may be full or turned off.'); }
      return { ok: true };
    }],
    ['POST', '/f/:slug/file', async ({ slug }, blob, head) => {
      const f = formOut(db.forms.find(x => x.slug === slug));
      if (!f || closed(f) || !f.live.blocks.some(b => b.type === 'file')) fail(410, 'This form isn’t taking files.');
      const { id, name } = await receive(blob, 10 * MB, { mime: blob.type || 'application/octet-stream', name: nameOf(head), form: f.id }); return { id, name };
    }],
    ['GET', '/api/home', () => ({ forms: [...db.forms].sort((a, b) => b.updated - a.updated).map(formOut).map(({ doc, live, ...f }) => ({ ...f, title: doc.title, questions: doc.blocks.filter(isQuestion).length, published: !!live, closed: !!live && !!closed({ ...f, live }) })), brands: brands(), password: false })],
    ['POST', '/api/forms', async (_, b) => {
      const from = b.copy && raw(b.copy), t = Date.now(), brand = rawBrand(from?.brand || b.brand) || rawBrand(brands()[0].id);
      const f = { id: key(8), slug: slugKey(), brand: brand.id, draft: cleanDoc(from ? { ...from.draft, title: `${from.draft.title || 'Untitled form'} (copy)` } : b.doc || newDoc()), live: null, open: true, created: t, updated: t };
      db.forms.push(f); await commit(); return formOut(f);
    }],
    ['GET', '/api/forms/:id', ({ id }) => ({ form: formOut(raw(id)), brands: brands() })],
    ['PUT', '/api/forms/:id', async ({ id }, { doc, brand, open }) => {
      const f = raw(id); if (doc) { f.draft = cleanDoc(doc); f.updated = Date.now(); } if (rawBrand(brand)) { f.brand = brand; f.updated = Date.now(); } if (typeof open === 'boolean') f.open = open;
      await commit(); const { changed, open: now } = formOut(f); return { changed, open: now };
    }],
    ['POST', '/api/forms/:id/publish', async ({ id }) => { const f = raw(id); if (!f.draft.blocks.some(isQuestion)) fail(422, 'Add at least one question before publishing.'); f.live = copyOf(f.draft); await commit(); return { ok: true }; }],
    ['DELETE', '/api/forms/:id', async ({ id }) => { raw(id); db.forms = db.forms.filter(f => f.id !== id); db.responses = db.responses.filter(r => r.form !== id); await drop(db.files.filter(f => f.form === id)); await commit(); return {}; }],
    ['GET', '/api/forms/:id/responses', ({ id }) => { raw(id); return responses(id); }],
    ['DELETE', '/api/forms/:id/responses/:rid', async ({ id, rid }) => { db.responses = db.responses.filter(r => !(r.id === rid && r.form === id)); await drop(db.files.filter(f => f.response === rid && f.form === id)); await commit(); return {}; }],
    ['POST', '/api/assets', async (_, blob, head) => {
      const mime = (head['Content-Type'] || '').split(';')[0]; if (!ASSETS.test(mime)) fail(415, 'Use a PNG, JPG, GIF, WebP or SVG image, or a WOFF2, WOFF, TTF or OTF font.');
      const f = await receive(blob, 5 * MB, { mime, name: nameOf(head) }); await show(f); return { id: f.id, name: f.name };
    }],
    ['POST', '/api/brands', async (_, data) => { const b = { id: key(8), data: cleanBrand(data), created: Date.now() }; db.brands.push(b); await commit(); return brandOut(b); }],
    ['PUT', '/api/brands/:id', async ({ id }, data) => { const b = rawBrand(id) || fail(404, 'That brand no longer exists.'); b.data = cleanBrand(data); await commit(); return brandOut(b); }],
    ['DELETE', '/api/brands/:id', async ({ id }) => { if (db.forms.some(f => f.brand === id) || db.brands.length < 2) fail(409, 'Forms still use this brand. Switch them to another one first.'); db.brands = db.brands.filter(b => b.id !== id); await commit(); return {}; }],
  ].map(([m, p, fn]) => [m, new RegExp('^' + p.replace(/:(\w+)/g, '(?<$1>[\\w-]+)') + '$'), fn]);

  return {
    asset: id => assets.get(id) || '',
    /** What someone answering sees, or null if there's no such published form. */
    page(slug) { const f = formOut(db.forms.find(x => x.slug === slug)); if (!f?.live) return null; const { used, ...brand } = brandOut(rawBrand(f.brand)); return { slug, form: f.id, doc: f.live, brand, closed: !!closed(f) }; },
    csv(id) { const f = formOut(raw(id)), names = Object.fromEntries(db.files.map(x => [x.id, x.name])); return { name: `${(f.doc.title || 'form').replace(/[^\w -]/g, '').trim().slice(0, 60) || 'form'}.csv`, blob: new Blob([toCsv(f.doc, responses(id), x => names[x] || 'file')], { type: 'text/csv' }) }; },
    async upload(id) { const f = db.files.find(x => x.id === id && x.form) || fail(404, 'That file is gone.'); return { name: f.name, blob: new Blob([await disk.readBytes('files/' + id)], { type: f.mime }) }; },
    async fetch(url, { method = 'GET', body, headers = {} } = {}) {
      const reply = (status, v) => new Response(JSON.stringify(v), { status, headers: { 'Content-Type': 'application/json' } });
      try {
        for (const [m, re, fn] of routes) { const hit = m === method && re.exec(url); if (hit) return reply(200, await fn(hit.groups || {}, typeof body === 'string' ? JSON.parse(body) : body ?? {}, headers)); }
        return reply(404, { error: 'Not found.' });
      } catch (e) { if (!e.status) console.error(e); return reply(e.status || 500, { error: e.status ? e.message : 'That couldn’t be saved in this browser. Its storage may be full or turned off.', ...e.extra }); }
    },
  };
}
