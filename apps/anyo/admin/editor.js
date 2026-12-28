import { h, icon, api, oops, toast, hush, copy, saver, uploadAsset, ICON, iconBtn, $, PHONE } from './lib.js';
import { TYPES, OPS, newBlock, guessType, isQuestion, uid } from '../core.js';
import { applyBrand, media } from '../theme.js';
import { mountForm } from '../render.js';
import { brandPanel } from './brand.js';
import { responsesView } from './responses.js';

const TABS = { build: 'Questions', brand: 'Brand', share: 'Share', responses: 'Responses', settings: 'Settings' };
const grow = t => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; };

export async function editor(app, id, tab) {
  const { form, brands } = await api('GET', `/forms/${id}`);
  let doc = form.doc, active = null, undo = [], redo = [], lastEdit = '', lastAt = 0, brandSave = null;
  const past = JSON.stringify(doc); let present = past;
  const state = h('span.state', { role: 'status' }, 'Saved');
  const save = saver(async () => { form.changed = (await api('PUT', `/forms/${id}`, { doc })).changed; paintPublish(); }, s => { state.textContent = s; });

  /** Record a change. Typing in one field counts as a single undo step. */
  function changed(what = '') {
    const next = JSON.stringify(doc); if (next === present) return;
    if (!what || what !== lastEdit || Date.now() - lastAt > 1500) { undo.push(present); if (undo.length > 100) undo.shift(); }
    hush(); lastEdit = what; lastAt = Date.now(); present = next; redo = []; paintHistory(); save.touch();
    if (what === 'title') document.title = `${doc.title || 'Untitled form'} – Anyo`;
  }
  function step(from, to) { if (!from.length) return; hush(); to.push(present); present = from.pop(); doc = JSON.parse(present); lastEdit = ''; paintHistory(); save.touch(); show(); }
  const undoBtn = iconBtn('undo', 'Undo', () => step(undo, redo)), redoBtn = iconBtn('redo', 'Redo', () => step(redo, undo));
  const paintHistory = () => { undoBtn.disabled = !undo.length; redoBtn.disabled = !redo.length; };

  /* ---------- top bar ---------- */
  const pub = h('button.btn.main', { onclick: async () => { try { await save.flush(); await api('POST', `/forms/${id}/publish`); form.live = JSON.parse(present); form.changed = false; paintPublish(); toast('Published', ...(PHONE ? ['Open form', () => { location.hash = `#/fill/${form.slug}`; }] : ['Copy link', () => copy(link(), 'Link copied')])); if (tab === 'share') show(); } catch (e) { oops(e); } } });
  function paintPublish() { pub.disabled = !!form.live && !form.changed; pub.textContent = !form.live ? 'Publish' : form.changed ? 'Update' : 'Published'; }
  const link = () => `${location.origin}/f/${form.slug}`;
  const tabs = h('nav.tabs', { 'aria-label': 'Form sections' }, Object.entries(TABS).map(([k, v]) => h('a', { href: `#/form/${id}/${k}`, 'data-tab': k }, v)));
  const body = h('div.stage');
  app.replaceChildren(h('header.top.ed', iconLink(), h('span.name'), state, h('span.grow'), undoBtn, redoBtn, h('button.btn', { onclick: preview }, 'Preview'), pub, tabs), body);
  function iconLink() { return h('a.ib', { href: '#/', 'aria-label': 'All forms', title: 'All forms' }, icon(ICON.back)); }
  paintHistory(); paintPublish();

  function preview() {
    const root = h('div.af'), box = h('div.pv-body', root);
    const size = w => { box.dataset.size = w; };
    const d = h('dialog.pv', { 'aria-label': 'Preview', onclose: () => { d.remove(); applyIn(); } }, h('div.pv-bar', h('strong', 'Preview'), h('span.grow'), h('button.btn', { onclick: () => size('phone') }, 'Phone'), h('button.btn', { onclick: () => size('full') }, 'Computer'), h('button.btn.main', { onclick: () => d.close() }, 'Close')), box);
    document.body.append(d); d.showModal(); mountForm(root, { doc, brand: brand(), preview: true });
  }
  const brand = () => brands.find(b => b.id === form.brand);
  const applyIn = () => { const r = body.querySelector('.af'); if (r) applyBrand(r, brand()); };

  /* ---------- questions ---------- */
  function setActive(bid) { active = bid; body.querySelectorAll('.eb').forEach(e => e.classList.toggle('on', e.dataset.id === bid)); body.querySelectorAll('.eb.on textarea').forEach(grow); }
  function insert(type, after = active, title = '', focus = true) {
    const b = newBlock(type, title), at = after === 'head' ? 0 : doc.blocks.findIndex(x => x.id === after) + 1 || doc.blocks.length;
    doc.blocks.splice(at, 0, b); changed(); active = b.id; build(focus ? b.id : null); return b;
  }
  const at = b => doc.blocks.indexOf(b);
  function move(b, to) { const from = at(b); if (to < 0 || to >= doc.blocks.length || to === from) return; doc.blocks.splice(from, 1); doc.blocks.splice(to, 0, b); changed(); build(); cardOf(b.id).scrollIntoView({ block: 'nearest' }); }
  function remove(b) {
    const i = at(b); doc.blocks.splice(i, 1); changed(); const near = doc.blocks[Math.max(0, i - 1)]; active = near?.id || 'head'; build(active);
    toast(`${TYPES[b.type].label} deleted`, 'Undo', () => step(undo, redo));
  }
  const cardOf = bid => body.querySelector(`.eb[data-id="${bid}"]`);
  function convert(b, type) {
    const fresh = newBlock(type), keep = b.options; for (const k of ['options', 'other', 'shuffle', 'min', 'max', 'minLabel', 'maxLabel', 'src']) delete b[k];
    Object.assign(b, { ...fresh, id: b.id, title: b.title, help: b.help, required: b.required && isQuestion(fresh), ...(b.logic ? { logic: b.logic } : {}) }); if (keep && fresh.options) b.options = keep;
    changed(); build(b.id);
  }

  /** Type "/" to pick a block. `choose(type)` runs with the pick. */
  function slash(input, choose) {
    let menu, items = [], on = 0;
    const close = () => { menu?.remove(); menu = null; input.removeAttribute('aria-activedescendant'); };
    const mark = () => items.forEach(([, el], i) => { el.setAttribute('aria-selected', i === on); if (i === on) { el.scrollIntoView({ block: 'nearest' }); input.setAttribute('aria-activedescendant', el.id); } });
    input.addEventListener('input', () => {
      close(); if (!input.value.startsWith('/')) return;
      const q = input.value.slice(1).toLowerCase(), hits = Object.entries(TYPES).filter(([k, t]) => (t.label + ' ' + k).toLowerCase().includes(q)); if (!hits.length) return;
      on = 0; items = hits.map(([k, t], i) => [k, h('li', { role: 'option', id: 'slash-' + i, onpointerdown: e => { e.preventDefault(); pick(k); } }, t.label)]);
      menu = h('ul.slash', { role: 'listbox', 'aria-label': 'Blocks' }, items.map(i => i[1])); input.after(menu); mark();
    });
    const pick = k => { close(); input.value = ''; choose(k); };
    input.addEventListener('keydown', e => {
      if (!menu) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') on = (on + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length, mark();
      else if (e.key === 'Enter' || e.key === 'Tab') pick(items[on][0]); else if (e.key === 'Escape') close(); else return;
      e.preventDefault(); e.stopImmediatePropagation();
    });
    input.addEventListener('blur', close);
  }

  const area = (cls, value, placeholder, label, on, more = {}) => h('textarea.' + cls, { rows: 1, value, placeholder, 'aria-label': label, oninput: e => { grow(e.target); on(e.target.value); }, ...more });

  function optionRows(b) {
    const box = h('div.eopts'), mark = { choice: 'round', checks: 'square', select: 'num' }[b.type];
    const draw = (focus, caret) => {
      box.replaceChildren(...b.options.map((o, i) => h('div.eopt', h('span.mark.' + mark, mark === 'num' ? `${i + 1}.` : ''), h('input', { value: o, 'aria-label': `Option ${i + 1}`, maxlength: 500,
        oninput: e => { b.options[i] = e.target.value; changed('opt' + b.id + i); },
        onfocus: e => { if (/^Option \d+$/.test(e.target.value)) e.target.select(); },
        onblur: e => { if (!e.target.value.trim()) { b.options[i] = e.target.value = `Option ${i + 1}`; changed(); } e.target.classList.toggle('dup', b.options.indexOf(b.options[i]) !== i); e.target.title = b.options.indexOf(b.options[i]) !== i ? 'Same as another option, so it will be merged' : ''; },
        onpaste: e => { const lines = e.clipboardData.getData('text').split(/\r?\n/).map(s => s.trim()).filter(Boolean); if (lines.length < 2) return; e.preventDefault(); b.options.splice(i, 1, ...lines); changed(); draw(i + lines.length - 1); },
        onkeydown: e => {
          if (e.key === 'Enter') { e.preventDefault(); b.options.splice(i + 1, 0, nextName(b)); changed(); draw(i + 1); }
          else if (e.key === 'Backspace' && !e.target.value && b.options.length > 1) { e.preventDefault(); b.options.splice(i, 1); changed(); draw(Math.max(0, i - 1)); }
          else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') box.querySelectorAll('.eopt input')[i + (e.key === 'ArrowDown' ? 1 : -1)]?.focus();
        } }), b.options.length > 1 && iconBtn('x', `Remove option ${i + 1}`, () => { b.options.splice(i, 1); changed(); draw(); }))),
        b.other ? h('div.eopt', h('span.mark.' + mark), h('span.quiet', 'Other, with a text box'), iconBtn('x', 'Remove Other', () => { b.other = false; changed(); draw(); })) : '',
        h('div.eadd', h('button', { type: 'button', onclick: () => { b.options.push(nextName(b)); changed(); draw(b.options.length - 1); } }, 'Add option'), b.type !== 'select' && !b.other && h('button', { type: 'button', onclick: () => { b.other = true; changed(); draw(); } }, 'Add “Other”')));
      if (focus != null) box.querySelectorAll('.eopt input')[focus]?.focus();
    };
    draw(); return box;
  }
  const nextName = b => { let n = b.options.length + 1; while (b.options.includes(`Option ${n}`)) n++; return `Option ${n}`; };

  function logicRow(b) {
    const before = doc.blocks.slice(0, at(b)).filter(isQuestion); if (!b.logic) return null;
    const redraw = () => { changed(); const card = cardOf(b.id); card.replaceWith(card_(b)); setActive(b.id); };
    return h('div.logic', h('p', 'Show this only if ', h('select', { 'aria-label': 'Match', value: b.logic.match, onchange: e => { b.logic.match = e.target.value; changed(); } }, h('option', { value: 'all' }, 'all'), h('option', { value: 'any' }, 'any')), ' of these are true:'),
      b.logic.rules.map((r, i) => { const q = before.find(x => x.id === r.q), opts = q?.options || (q?.type === 'scale' || q?.type === 'rating' ? Array.from({ length: q.max - (q.min ?? 1) + 1 }, (_, n) => String(n + (q.min ?? 1))) : null), exact = opts && r.op !== 'has';
        return h('div.rule', h('select', { 'aria-label': 'Question', value: q ? r.q : '', onchange: e => { r.q = e.target.value; const nq = before.find(x => x.id === r.q); r.op = 'is'; r.value = nq.options?.[0] ?? ''; redraw(); } }, !q && h('option', { value: '' }, 'Pick an earlier question'), before.map(x => h('option', { value: x.id }, (x.title || 'Untitled question').slice(0, 70)))),
          h('select', { 'aria-label': 'Condition', value: r.op, onchange: e => { r.op = e.target.value; redraw(); } }, Object.entries(OPS).map(([k, v]) => h('option', { value: k }, v))),
          !['filled', 'empty'].includes(r.op) && (exact ? h('select', { 'aria-label': 'Answer', value: r.value, onchange: e => { r.value = e.target.value; changed(); } }, !opts.includes(r.value) && h('option', { value: r.value }, r.value || 'Pick an answer'), opts.map(o => h('option', { value: o }, o))) : h('input', { 'aria-label': 'Answer', value: r.value, placeholder: 'Answer', oninput: e => { r.value = e.target.value; changed('rule' + b.id + i); } })),
          iconBtn('x', 'Remove condition', () => { b.logic.rules.splice(i, 1); if (!b.logic.rules.length) delete b.logic; redraw(); })); }),
      h('button.link', { type: 'button', onclick: () => { b.logic.rules.push(rule(before.at(-1))); redraw(); } }, 'Add another condition'));
  }
  const rule = q => ({ q: q.id, op: 'is', value: q.options?.[0] ?? '' });

  function body_(b) {
    if (b.options) return optionRows(b);
    if (b.type === 'scale') return h('div.escale', h('label', 'From ', h('select', { value: b.min, onchange: e => { b.min = +e.target.value; changed(); } }, [0, 1].map(n => h('option', { value: n }, n)))), h('label', 'to ', h('select', { value: b.max, onchange: e => { b.max = +e.target.value; changed(); } }, [2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => h('option', { value: n }, n)))),
      h('input', { value: b.minLabel, placeholder: 'Low label', 'aria-label': 'Low label', maxlength: 80, oninput: e => { b.minLabel = e.target.value; changed('min' + b.id); } }), h('input', { value: b.maxLabel, placeholder: 'High label', 'aria-label': 'High label', maxlength: 80, oninput: e => { b.maxLabel = e.target.value; changed('max' + b.id); } }));
    if (b.type === 'rating') return h('div.escale', h('label', 'Stars ', h('select', { value: b.max, onchange: e => { b.max = +e.target.value; changed(); } }, [3, 4, 5, 6, 7, 8, 9, 10].map(n => h('option', { value: n }, n)))));
    if (b.type === 'image') { const pick = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async e => { const f = e.target.files[0]; if (!f) return; try { b.src = (await uploadAsset(f)).id; changed(); build(b.id); } catch (x) { oops(x); } } }); return h('div.eimg', b.src && h('img', { src: media.url(b.src), alt: '' }), h('button.btn', { type: 'button', onclick: () => pick.click() }, b.src ? 'Replace image' : 'Choose an image'), pick); }
    const hint = { short: 'Short answer', long: 'Long answer', email: 'name@example.com', phone: '0917 123 4567', number: 'A number', url: 'https://', date: 'Date picker', time: 'Time picker', file: 'File, up to 10 MB' }[b.type];
    return hint && h('div.ghost' + (b.type === 'long' ? '.tall' : ''), hint);
  }

  function card_(b) {
    const q = isQuestion(b), names = { heading: 'Heading', text: 'Text', page: 'Page title (optional)', image: 'Describe the image for screen readers' };
    const title = b.type !== 'divider' && area('et' + (b.type === 'heading' || b.type === 'page' ? '.big' : b.type === 'text' ? '.plain' : ''), b.title, names[b.type] || 'Question', names[b.type] || 'Question', v => { if (!v.startsWith('/')) { b.title = v; changed('t' + b.id); } });
    if (title) {
      slash(title, t => { b.title = ''; convert(b, t); });
      title.addEventListener('keydown', e => {
        if (e.key === 'Enter' && !e.shiftKey && b.type !== 'text') { e.preventDefault(); if (b.options) cardOf(b.id).querySelector('.eopt input')?.focus(); else insert('short', b.id); }
        else if (e.key === 'Backspace' && !title.value && doc.blocks.length > 1) { e.preventDefault(); remove(b); }
      });
      // Suggest a type from the wording, once, while the question is still a plain short answer.
      if (b.type === 'short') title.addEventListener('blur', () => { const g = guessType(b.title); if (b.guessed || g === 'short' || !doc.blocks.includes(b) || b.type !== 'short') return; b.guessed = true; toast(`This looks like a ${TYPES[g].label.toLowerCase()} question.`, 'Change type', () => { if (doc.blocks.includes(b)) convert(b, g); }); });
    }
    const card = h('section.eb', { 'data-id': b.id, 'data-type': b.type, 'aria-label': TYPES[b.type].label },
      h('button.grip', { type: 'button', draggable: 'true', 'aria-label': 'Drag to reorder. Or press the up and down arrow keys.', title: 'Drag to reorder', onkeydown: e => { const d = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (d) { e.preventDefault(); move(b, at(b) + d); cardOf(b.id).querySelector('.grip').focus(); } },
        ondragstart: e => { e.dataTransfer.setData('text/plain', b.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setDragImage(card, card.offsetWidth / 2, 10); drag = b; }, ondragend: () => { drag = null; clearDrop(); } }, icon(ICON.grip)),
      b.type === 'page' && h('p.pagemark', 'New page'), b.type === 'divider' && h('hr'),
      h('div.erow', title, h('select.etype', { 'aria-label': 'Block type', value: b.type, onchange: e => convert(b, e.target.value) }, h('optgroup', { label: 'Questions' }, Object.entries(TYPES).filter(([, t]) => t.q).map(([k, t]) => h('option', { value: k }, t.label))), h('optgroup', { label: 'Layout' }, Object.entries(TYPES).filter(([, t]) => !t.q).map(([k, t]) => h('option', { value: k }, t.label))))),
      !['text', 'divider'].includes(b.type) && area('eh' + (b.help ? '' : '.empty'), b.help, b.type === 'image' ? 'Caption (optional)' : 'Description (optional)', 'Description', v => { b.help = v; changed('h' + b.id); }, { onblur: e => e.target.classList.toggle('empty', !b.help) }),
      body_(b), logicRow(b),
      h('div.efoot', q && h('label.sw', h('input', { type: 'checkbox', role: 'switch', checked: b.required, onchange: e => { b.required = e.target.checked; card.classList.toggle('req', b.required); changed(); } }), 'Required'),
        b.options && h('label.sw', h('input', { type: 'checkbox', role: 'switch', checked: b.shuffle, onchange: e => { b.shuffle = e.target.checked; changed(); } }), 'Shuffle'),
        !b.logic && doc.blocks.slice(0, at(b)).some(isQuestion) && h('button.link', { type: 'button', onclick: () => { b.logic = { match: 'all', rules: [rule(doc.blocks.slice(0, at(b)).filter(isQuestion).at(-1))] }; changed(); card.replaceWith(card_(b)); setActive(b.id); } }, 'Add a condition'),
        h('span.grow'), iconBtn('up', 'Move up', () => move(b, at(b) - 1)), iconBtn('down', 'Move down', () => move(b, at(b) + 1)),
        iconBtn('copy', 'Duplicate', () => { const c = { ...structuredClone(b), id: uid() }; doc.blocks.splice(at(b) + 1, 0, c); changed(); active = c.id; build(c.id); }), iconBtn('trash', 'Delete', () => remove(b))));
    card.classList.toggle('req', b.required); card.classList.toggle('on', active === b.id);
    return card;
  }

  let drag = null; const clearDrop = () => body.querySelectorAll('.drop-a,.drop-b').forEach(e => e.classList.remove('drop-a', 'drop-b'));
  function build(focus) {
    const y = scrollY, b = brand();
    const composer = h('textarea', { id: 'composer', rows: 1, placeholder: 'Type a question and press Enter, or / for other blocks', 'aria-label': 'Add a question', oninput: e => grow(e.target) });
    slash(composer, t => insert(t, doc.blocks.at(-1)?.id));
    composer.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); const t = composer.value.trim(); if (!t) return; insert(guessType(t), doc.blocks.at(-1)?.id, t, false); $('#composer').focus(); $('#composer').scrollIntoView({ block: 'center' }); } });
    const tool = (name, label, type) => iconBtn(name, label, () => insert(type));
    const list = h('div.canvas', b.cover && h('img.af-cover', { src: media.url(b.cover), alt: '' }), b.logo && h('img.af-logo', { src: media.url(b.logo), alt: b.name }),
      h('section.eb.first', { 'data-id': 'head', 'aria-label': 'Title', class: active === 'head' ? 'on' : '' }, area('et.huge', doc.title, 'Untitled form', 'Form title', v => { doc.title = v; changed('title'); name(); }, { onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); body.querySelector('.first .eh').focus(); } } }), area('eh', doc.intro, 'Description (optional)', 'Form description', v => { doc.intro = v; changed('intro'); })),
      doc.blocks.map(card_), h('div.composer', composer));
    list.addEventListener('focusin', e => { const c = e.target.closest('.eb'); if (c && c.dataset.id !== active) setActive(c.dataset.id); });
    list.addEventListener('click', e => { const c = e.target.closest('.eb'); if (c && c.dataset.id !== active) setActive(c.dataset.id); });
    list.addEventListener('dragover', e => { const c = e.target.closest('.eb'); if (!drag || !c) return; e.preventDefault(); clearDrop(); const r = c.getBoundingClientRect(); c.classList.add(c.dataset.id !== 'head' && e.clientY < r.top + r.height / 2 ? 'drop-b' : 'drop-a'); });
    list.addEventListener('drop', e => { const c = e.target.closest('.eb'); if (!drag || !c) return; e.preventDefault(); const before = c.classList.contains('drop-b'), b = drag, from = at(b); let to = c.dataset.id === 'head' ? 0 : doc.blocks.findIndex(x => x.id === c.dataset.id) + (before ? 0 : 1); if (to > from) to--; drag = null; clearDrop(); move(b, to); });
    const root = h('div.af.build', h('div.bwrap', list, h('div.tools', { role: 'toolbar', 'aria-label': 'Add a block' }, tool('add', 'Add question', 'short'), tool('head', 'Add heading', 'heading'), tool('text', 'Add text', 'text'), tool('image', 'Add image', 'image'), tool('rule', 'Add divider', 'divider'), tool('page', 'Add new page', 'page'))));
    body.replaceChildren(root); applyBrand(root, b); body.querySelectorAll('textarea').forEach(grow); scrollTo(0, y);
    if (focus) { const c = cardOf(focus), t = c?.querySelector('.et,button.btn'); t?.focus({ preventScroll: true }); if (t?.setSelectionRange) t.setSelectionRange(t.value.length, t.value.length); c?.scrollIntoView({ block: 'nearest' }); }
  }

  /* ---------- share and settings ---------- */
  function share() {
    if (PHONE) return body.replaceChildren(h('main.sheet', h('h1', 'Collect answers'),
      h('section', h('h2', 'In this browser'), h('p', 'Open the form and answer it. Each answer is saved in this browser and shows up under Responses.'), form.live ? h('a.btn.main', { href: `#/fill/${form.slug}` }, 'Open form') : h('p.note', 'Publish the form first.'), form.live && form.changed && h('p.note', 'People see the last published version. Press Update to send your edits live.')),
      h('section', h('h2', 'From other people'), h('p.quiet', 'The full app gives every form a link when it runs on a computer or host that stays on. This demo has no server, so it can’t.'))));
    const embed = () => `<iframe id="anyo-${form.slug}" src="${link()}?embed=1" style="width:100%;border:0;height:600px" title="${(doc.title || 'Form').replace(/[&"<>]/g, c => `&#${c.charCodeAt(0)};`)}"></iframe>\n<script>addEventListener("message",function(e){var f=document.getElementById("anyo-${form.slug}");if(e.source===f.contentWindow&&e.data.anyo)f.style.height=e.data.height+"px"})</script>`;
    const code = h('textarea.in.code', { rows: 6, readonly: true, value: embed(), 'aria-label': 'Embed code' }), url = h('input.in', { readonly: true, value: link(), 'aria-label': 'Form link' }), err = h('p.err', { role: 'alert' });
    body.replaceChildren(h('main.sheet', h('h1', 'Share'),
      !form.live && h('p.note', 'This form isn’t live yet. Publish it and the link will work.'), form.live && form.changed && h('p.note', 'People see the last published version. Press Update to send your edits live.'),
      h('section', h('h2', 'Link'), h('div.inline', url, h('button.btn.main', { onclick: () => copy(link(), 'Link copied') }, 'Copy link'), form.live && h('a.btn', { href: link(), target: '_blank', rel: 'noopener' }, 'Open')),
        ['localhost', '127.0.0.1'].includes(location.hostname) && h('p.quiet', 'This link only opens on this computer. The README explains how to host Anyo so others can answer.')),
      h('section', h('h2', 'Custom ending'), h('form.inline', { onsubmit: async e => { e.preventDefault(); err.textContent = ''; try { form.slug = (await api('PUT', `/forms/${id}/slug`, { slug: e.target.slug.value.trim() })).slug; url.value = link(); code.value = embed(); e.target.slug.value = form.slug; toast('Link changed. The old one no longer works.'); } catch (x) { err.textContent = x.message; } } }, h('span.pre', '/f/'), h('input.in', { name: 'slug', value: form.slug, 'aria-label': 'Link ending', maxlength: 60, autocomplete: 'off', spellcheck: 'false' }), h('button.btn', 'Change')), err),
      h('section', h('h2', 'Put it on a website'), h('p.quiet', 'The form sits on your page with no background and resizes to fit.'), code, h('button.btn', { onclick: () => copy(code.value, 'Embed code copied') }, 'Copy embed code'))));
  }

  function settings() {
    const s = doc.settings, on = (k, f = v => v) => e => { s[k] = f(e.target.type === 'checkbox' ? e.target.checked : e.target.value); changed('set' + k); };
    const line = (label, k, more = {}, tag = 'input') => h('label.f', h('span', label), h(tag + '.in', { value: s[k], oninput: on(k), ...more }));
    const sw = (label, checked, onchange) => h('label.sw.wide', h('input', { type: 'checkbox', role: 'switch', checked, onchange }), label);
    const local = iso => { if (!iso) return ''; const d = new Date(iso); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };
    const bad = h('p.err', { role: 'alert' });
    body.replaceChildren(h('main.sheet', h('h1', 'Settings'),
      h('section', h('h2', 'Accepting responses'), sw('Open to responses', form.open, async e => { const open = e.target.checked; try { await api('PUT', `/forms/${id}`, { open }); form.open = open; toast(open ? 'Open to responses' : 'Closed to responses'); } catch (x) { e.target.checked = !open; oops(x); } }), h('p.quiet', 'This switch works right away. The settings below take effect when you publish.'),
        h('div.pair', h('label.f', h('span', 'Close on'), h('input.in', { type: 'datetime-local', value: local(s.closeAt), onchange: on('closeAt', v => v ? new Date(v).toISOString() : '') })), line('Stop after this many responses', 'limit', { type: 'number', min: 0, value: s.limit || '', placeholder: 'No limit', oninput: on('limit', v => Math.max(0, +v || 0)) })), line('Message when closed', 'closedText', { rows: 2 }, 'textarea')),
      h('section', h('h2', 'After submitting'), line('Heading', 'thanksTitle'), line('Message', 'thanksText', { rows: 3 }, 'textarea'), h('label.f', h('span', 'Or send people to this page instead'), h('input.in', { type: 'url', value: s.redirect, placeholder: 'https://', oninput: e => { const v = e.target.value.trim(), ok = !v || /^https?:\/\/[^\s/]+\.[^\s]+$/i.test(v); bad.textContent = ok ? '' : 'Use a full link starting with https://.'; if (ok) { s.redirect = v; changed('setredirect'); } } })), bad, sw('Offer “Send another response”', s.again, on('again'))),
      h('section', h('h2', 'While answering'), line('Submit button', 'submit', { maxlength: 40 }), sw('Show a progress bar on forms with several pages', s.progress, on('progress')))));
  }

  /* ---------- tabs ---------- */
  function name() { app.querySelector('.name').textContent = doc.title || 'Untitled form'; }
  function show() {
    tabs.querySelectorAll('a').forEach(a => a.dataset.tab === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    document.body.dataset.tab = tab; name(); undoBtn.hidden = redoBtn.hidden = !['build', 'settings'].includes(tab);
    brandSave?.flush().catch(() => {}); brandSave = null;
    if (tab === 'brand') brandSave = brandPanel(body, { brands, current: form.brand, doc: () => doc, state: s => { state.textContent = s; }, onPick: async bid => { await api('PUT', `/forms/${id}`, { brand: bid }); form.brand = bid; } });
    else if (tab === 'share') share(); else if (tab === 'settings') settings(); else if (tab === 'responses') responsesView(body, { id, doc: () => doc }).catch(oops); else build();
  }
  const onHash = () => { const [, kind, fid, t = 'build'] = location.hash.split('/'); if (kind === 'form' && fid === id) { tab = TABS[t] ? t : 'build'; scrollTo(0, 0); show(); } };
  const onKey = e => { if (!(e.ctrlKey || e.metaKey) || !['build', 'settings'].includes(tab)) return; const k = e.key.toLowerCase(); if (k === 'z' && !document.querySelector('dialog[open]') && !e.target.matches('#composer')) { e.preventDefault(); e.shiftKey ? step(redo, undo) : step(undo, redo); } else if (k === 'y') { e.preventDefault(); step(redo, undo); } };
  const onLeave = e => { if (save.dirty || brandSave?.dirty) e.preventDefault(); };
  const fit = () => body.querySelectorAll('.build textarea').forEach(grow);
  addEventListener('hashchange', onHash); addEventListener('keydown', onKey); addEventListener('beforeunload', onLeave); addEventListener('resize', fit); document.fonts.addEventListener('loadingdone', fit);
  if (!TABS[tab]) tab = 'build'; document.title = `${doc.title || 'Untitled form'} – Anyo`; show();
  if (tab === 'build' && !doc.title) body.querySelector('.huge').focus();
  return async () => { removeEventListener('hashchange', onHash); removeEventListener('keydown', onKey); removeEventListener('beforeunload', onLeave); removeEventListener('resize', fit); document.fonts.removeEventListener('loadingdone', fit); delete document.body.dataset.tab; await Promise.allSettled([save.flush(), brandSave?.flush()]); };
}
