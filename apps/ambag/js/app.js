import { ANDROID, NATIVE, onBack, saveFile, shareFile } from './native.js';
import { explainPerk, compute, settle, paidBy, peso, toCentavos } from './split.js';
import { remember, play, leave, sure } from './motion.js';
import { parseReceipt } from './parse.js';
import { uid, blank, clean, load, save, toLink, fromLink } from './store.js';

const $ = s => document.querySelector(s);
const DESKTOP = location.protocol === 'app:', APP = DESKTOP || NATIVE;
const app = $('#app'), sheet = $('#sheet'), toastBox = $('#toast'), photoInput = $('#photo'), cameraInput = $('#camera'), restoreInput = $('#restore');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

let bills = load();
let bill = bills[0] || blank();
let brush = 'all';      // whose items the next tap marks: a person id, or 'all'
let photoUrl = '';
let picture = { file: null, url: '' };   // the last exported image
let history = [];

/* ---------- state ---------- */
const isEmpty = b => !b.items.length && !b.people.length && !b.title && !b.extras.length;
function persist() {
  bills = [bill, ...bills.filter(b => b.id !== bill.id)].filter(b => b === bill ? !isEmpty(b) : true);
  if (!save(bills)) toast('This browser is not saving bills. Copy the link to keep this one.');
}
function change(fn, message, draw = render) {
  history.push(JSON.stringify(bill)); if (history.length > 50) history.shift();
  fn(); persist(); draw();
  if (message) toast(message, 'Undo', undo);
}
/** Leaving a field saves it, often because something else was pressed. Redraw only once that press has landed. */
let pressing = false, drawTimer;
addEventListener('pointerdown', () => { pressing = true; }, true);
for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => { pressing = false; }, true);
function renderSoon() { clearTimeout(drawTimer); drawTimer = setTimeout(() => pressing ? renderSoon() : render(), 60); }
function undo() { if (!history.length) return; bill = JSON.parse(history.pop()); persist(); render(); toast('Undone'); }
function open(b) { bill = b; brush = 'all'; history = []; setPhoto(null); toastBox.replaceChildren(); render(); scrollTo(0, 0); }
function setPhoto(file) { if (photoUrl) URL.revokeObjectURL(photoUrl); photoUrl = file ? URL.createObjectURL(file) : ''; }

let toastTimer;
function toast(text, action, fn) {
  clearTimeout(toastTimer);
  toastBox.replaceChildren(text);
  if (action) { const b = document.createElement('button'); b.textContent = action; b.onclick = () => { toastBox.replaceChildren(); fn(); }; toastBox.append(b); }
  toastTimer = setTimeout(() => toastBox.replaceChildren(), action ? 7000 : 3500);
}

/* ---------- people ---------- */
const initials = p => { const w = p.name.trim().split(/\s+/); return (w.length > 1 ? w[0][0] + w.at(-1)[0] : w[0].slice(0, 2)).toUpperCase(); };
const hue = id => bill.people.findIndex(p => p.id === id) % 8;
const face = (p, note = '', pop = '') => `<span ${pop ? `data-pop="${pop}"` : ''} class="face c${hue(p.id)}" title="${esc(p.name)}">${esc(initials(p))}${note}</span>`;
const person = id => bill.people.find(p => p.id === id);

/* ---------- views ---------- */
function start() {
  return `<section class="start">
    <div class="pitch">
      <h2>Scan the receipt. Tap who had what.</h2>
      <p>Service charge, discounts and Senior or PWD cards are split properly, down to the centavo.</p>
      <div class="row">
        <button class="main" data-do="scan">Scan a receipt</button>
        <button class="side" data-do="paste">Paste text</button>
        <button class="side" data-do="manual">Type it in</button>
      </div>
      <p class="small">Photos are read on your device and never uploaded. <button class="link" data-do="sample">Try a sample bill</button></p>
    </div>
    <div class="paper demo" aria-hidden="true">
      <p class="shop">Kusina ni Nena</p>
      <ul>${[['Chicken inasal ×2', '378.00', [0, 1]], ['Pork sisig', '265.00', [0, 1, 2]], ['Garlic rice ×4', '140.00', [0, 1, 2, 3]], ['San Mig Light ×3', '285.00', [2, 3]]]
        .map(([n, p, who]) => `<li><span class="n">${n}</span><span class="who">${who.map(i => `<span class="face c${i}">${['AN', 'BE', 'CY', 'DI'][i]}</span>`).join('')}</span><span class="p">${p}</span></li>`).join('')}</ul>
      <p class="sum"><span>Total</span><span>₱1,068.00</span></p>
    </div>
  </section>`;
}

function peopleBar() {
  const chips = bill.people.map(p => `<span data-key="c-${p.id}" class="chip ${brush === p.id ? 'on' : ''}">
      <button data-do="brush" data-id="${p.id}" aria-pressed="${brush === p.id}">${face(p)}<span>${esc(p.name)}</span>${p.sc ? '<small>SC/PWD</small>' : ''}</button>
      ${brush === p.id ? `<button class="edit" data-do="person" data-id="${p.id}" aria-label="Edit ${esc(p.name)}">Edit</button>` : ''}</span>`).join('');
  const even = bill.method === 'even';
  const now = even ? 'Everyone pays the same share of the food.' : brush === 'all' ? 'Tap an item to split it with everyone, or pick one person first.' : `Tap everything ${esc(person(brush).name)} had.`;
  return `<section class="people" aria-label="People">
    <div class="chips">
      ${bill.people.length ? `<span class="chip ${brush === 'all' ? 'on' : ''}"><button data-do="brush" data-id="all" aria-pressed="${brush === 'all'}"><span class="face every">${bill.people.length}</span><span>Everyone</span></button></span>` : ''}
      ${chips}
      <form data-form="add-person"><input id="new-person" name="name" maxlength="200" placeholder="${bill.people.length ? 'Add a name' : 'Who’s splitting? Ana, Ben, Cy'}" aria-label="Add a person" autocomplete="off" enterkeyhint="done"><button class="side">Add</button></form>
    </div>
    ${bill.people.length ? `<div class="how"><div class="seg" role="group" aria-label="How to split">${choice('method', 'even', 'Split evenly')}${choice('method', 'item', 'By item')}</div><p class="hint">${now}</p></div>` : ''}
  </section>`;
}

const choice = (key, value, label) => `<button ${bill[key] === value ? `data-on="${key}-${value}"` : ''} data-do="set" data-id="${key}:${value}" aria-pressed="${bill[key] === value}">${label}</button>`;

/** What the printed discount means, who it belongs to, and the choice of who gets it. */
function perkBox() {
  if (!bill.extras.some(x => x.mode === 'scpwd' || x.mode === 'auto') || !bill.people.length) return '';
  const holders = bill.people.filter(p => p.sc), e = explainPerk(bill), names = holders.map(p => esc(p.name)).join(' and ');
  if (!holders.length) return `<div class="perk"><p><strong>Whose Senior or PWD card is it?</strong>${bill.cardName ? ` The receipt says ${esc(bill.cardName)}.` : ''}</p><div class="row">${bill.people.map(p => `<button class="pickface" data-do="holder" data-id="${p.id}">${face(p)}${esc(p.name)}</button>`).join('')}</div></div>`;
  return `<div class="perk"><p><strong>Senior/PWD discount</strong></p>
    <div class="seg" role="group" aria-label="Who gets the discount">${choice('perk', 'holder', holders.length === 1 ? `${names} gets it` : 'Cardholders get it')}${choice('perk', 'all', 'Share with everyone')}</div>
    ${e ? `<details id="why"><summary>How the store worked it out</summary><ol>
      <li>${e.diners ? `It split the ${peso(compute(bill).items)} of food into ${e.diners} equal shares of ${peso(e.covered)}, one per diner.` : `It applied the discount to ${peso(e.covered)} of the food.`}</li>
      <li>VAT comes off the cardholder’s share: ${peso(e.covered)} ÷ 1.12 = ${peso(e.before)}, which saves ${peso(e.vatOff)}.</li>
      <li>Then 20% off that: ${peso(e.off)}. In all, ${peso(e.vatOff + e.off)} off.</li></ol>
      <p>Senior and PWD discounts are for the cardholder’s own meal, so they get it by default.${e.diners ? ' The amount stays as printed even when you split by item.' : ''}</p></details>` : ''}
    ${e?.diners && e.diners !== bill.people.length ? `<p class="warn">The store counted ${e.diners} diners, but ${plural(bill.people.length, 'person is', 'people are')} listed here.</p>` : ''}</div>`;
}

function itemRow(i) {
  const who = Object.entries(i.split).filter(([id, w]) => w > 0 && person(id));
  const even = bill.method === 'even' && bill.people.length > 0;
  const all = even || who.length === bill.people.length && who.length > 2 && new Set(who.map(w => w[1])).size === 1;
  const marked = even ? false : brush === 'all' ? all || (who.length && who.length === bill.people.length) : who.some(([id]) => id === brush);
  const faces = all ? `<span class="face every wide" data-pop="a-${i.id}">All</span>` : who.map(([id, w]) => face(person(id), w !== 1 ? `<b>${w}</b>` : '', `f-${i.id}-${id}-${w}`)).join('');
  return `<li data-key="i-${i.id}" class="${even || who.length ? '' : 'open'} ${marked ? 'mine' : ''}">
    <button class="tap" data-do="tap" data-id="${i.id}" aria-pressed="${!!marked}">
      <span class="n">${esc(i.name || 'Unnamed item')}${i.qty > 1 ? ` <i>×${i.qty}</i>` : ''}</span>
      <span class="who">${faces || (bill.people.length ? '<em>No one yet</em>' : '')}</span>
      <span class="p">${(i.amount / 100).toLocaleString('en-PH', { minimumFractionDigits: 2 })}</span></button>
    <button class="dots" data-do="item" data-id="${i.id}" aria-label="Edit ${esc(i.name || 'item')}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 16l.8-3.6L13 4.2l2.8 2.8-8.2 8.2z"/></svg></button></li>`;
}

const HOW = { prop: 'by what each had', equal: 'split equally', net: 'on price before VAT, after discounts', scpwd: 'Senior/PWD', auto: 'Senior/PWD, computed' };

function receipt(r) {
  const extras = bill.extras.map(x => {
    const amount = r.adjustments.find(a => a.id === x.id).amount;
    return `<li data-key="x-${x.id}"><button class="tap" data-do="extra" data-id="${x.id}"><span class="n">${esc(x.label)} <i>${HOW[x.mode]}</i></span><span class="p">${amount < 0 ? '−' : ''}${(Math.abs(amount) / 100).toLocaleString('en-PH', { minimumFractionDigits: 2 })}</span></button></li>`;
  }).join('');
  return `<section class="paper" aria-label="Receipt">
    <div class="head"><input id="title" data-field="title" value="${esc(bill.title)}" placeholder="Where was this?" aria-label="Bill name" maxlength="80">
      <input id="date" type="date" data-field="date" value="${esc(bill.date)}" aria-label="Date"></div>
    ${bill.items.length ? `<ul class="items">${bill.items.map(itemRow).join('')}</ul>` : `<p class="none">No items yet. Scan the receipt or add them one by one.</p>`}
    <div class="adders"><button class="link" data-do="item">Add item</button><button class="link" data-do="scan">Scan</button><button class="link" data-do="paste">Paste text</button>${photoUrl ? '<button class="link" data-do="photo">Check photo</button>' : ''}</div>
    <div class="rule"></div>
    ${bill.extras.length ? `<ul class="extras">${extras}</ul>` : ''}
    ${perkBox()}
    <div class="adders"><button class="link" data-do="extra">Add service charge, discount or fee</button></div>
    <p class="sum"><span>Total</span><span data-n="${r.total}" data-v="total">${peso(r.total)}</span></p>
    <label class="check"><span>Total printed on the receipt</span><input id="printed" data-money="printedTotal" inputmode="decimal" placeholder="Optional" value="${bill.printedTotal ? (bill.printedTotal / 100).toFixed(2) : ''}"></label>
    ${bill.printedTotal ? (r.gap ? `<p class="warn">${r.gap > 0 ? `${peso(r.gap)} of the receipt is missing here. An item or charge may not have been read.` : `This adds up to ${peso(-r.gap)} more than the receipt. Check the prices, or add a missing discount.`}</p>` : '<p class="ok"><span data-pop="ok"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.5l4 4 8-9"/></svg>Matches the receipt.</span></p>') : ''}
  </section>`;
}

function results(r) {
  if (!bill.people.length) return `<section class="results"><h2>Who pays whom</h2><p>Add the people splitting this bill to see each share.</p></section>`;
  const paid = paidBy(bill, r.total), paidSum = Object.values(paid).reduce((a, b) => a + b, 0);
  const several = Object.keys(bill.paid).length > 0;
  const showVat = bill.extras.some(x => x.mode === 'auto' || (x.mode === 'scpwd' && /vat/i.test(x.label)));
  const ready = !r.unassigned && !r.unplaced && r.total > 0;
  const off = paidSum !== r.total;
  const pays = settle(r.owes, paid);
  let status = '';
  if (!r.total) status = '<p>Shares appear here once the receipt has items.</p>';
  else if (r.unassigned) { const n = bill.items.filter(i => !Object.keys(i.split).some(id => person(id) && i.split[id] > 0)).length;
    status = `<p class="left"><strong>${peso(r.unassigned)}</strong> in ${plural(n, 'item')} still has no one. <button class="link" data-do="rest">Split with everyone</button></p>`; }
  else if (r.unplaced) status = '<p class="left">There are charges but no items to base them on. Add items, or set the charge to split equally.</p>';
  else if (off) status = `<p class="left">Payments add up to <strong>${peso(paidSum)}</strong>, but the bill is <strong>${peso(r.total)}</strong>.</p>`;
  else if (!pays.length) status = '<p>All square. No one owes anything.</p>';
  return `<section class="results" aria-label="Result">
    <h2>Who pays whom</h2>
    ${status}
    ${ready && !off ? `<ul class="pays">${pays.map(p => `<li data-key="p-${p.from}-${p.to}">${face(person(p.from))}<span>${esc(person(p.from).name)} pays ${esc(person(p.to).name)}</span><strong data-n="${p.amount}" data-v="p-${p.from}-${p.to}">${peso(p.amount)}</strong></li>`).join('')}</ul>` : ''}
    <div class="payer">
      ${several ? `<fieldset><legend>Who paid what</legend>${bill.people.map(p => `<label>${face(p)}<span>${esc(p.name)}</span><input id="paid-${p.id}" data-paid="${p.id}" inputmode="decimal" value="${bill.paid[p.id] ? (bill.paid[p.id] / 100).toFixed(2) : ''}" placeholder="0.00"></label>`).join('')}</fieldset><button class="link" data-do="one-payer">Only one person paid</button>`
      : `<label for="payer">Paid by</label><select id="payer" data-field="payer">${bill.people.map(p => `<option value="${p.id}" ${bill.payer === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select><button class="link" data-do="many-payers">More than one paid</button>`}
    </div>
    <h3>Each share</h3>
    <div class="shares">${bill.people.map(p => `<details id="share-${p.id}" data-key="d-${p.id}"><summary>${face(p)}<span>${esc(p.name)}</span><strong data-n="${r.owes[p.id]}" data-v="s-${p.id}">${peso(r.owes[p.id])}</strong></summary>
      <ul>${r.lines[p.id].map(l => `<li><span>${esc(l.label)}${l.sharers > 1 ? ` <i>shared by ${l.sharers}</i>` : ''}</span><span>${peso(l.amount)}</span></li>`).join('') || '<li><span>Nothing yet</span></li>'}${showVat && r.owes[p.id] ? `<li class="vat"><span>${r.vat[p.id] ? 'VAT already included' : 'No VAT (exempt)'}</span><span>${r.vat[p.id] ? peso(r.vat[p.id]) : ''}</span></li>` : ''}</ul></details>`).join('')}</div>
    <label class="send"><span>Where to send payment</span><input id="sendto" data-field="sendTo" value="${esc(bill.sendTo)}" maxlength="120" placeholder="GCash 09XX XXX XXXX, Ana R."></label>
    <div class="row"><button class="main" data-do="image" ${ready && !off ? '' : 'disabled'}>Export as image</button><button class="side" data-do="copy" ${ready && !off ? '' : 'disabled'}>Copy as text</button>${APP ? '' : `<button class="side" data-do="link" ${r.total ? '' : 'disabled'}>Copy link</button>`}</div>
  </section>`;
}

let shown = '';   // which screen is up, so a different one animates in whole
function render() {
  const seen = remember(app), was = shown;
  if (!bill.people.some(p => p.id === bill.payer)) bill.payer = bill.people[0]?.id || '';
  if (brush !== 'all' && !person(brush)) brush = 'all';
  clearTimeout(drawTimer);
  const typing = $('#new-person')?.value || '', slid = $('.chips')?.scrollLeft || 0, focus = document.activeElement?.id, opened = [...app.querySelectorAll('details[open]')].map(d => d.id);
  if (isEmpty(bill) && !bill.started) app.innerHTML = start();
  else { const r = compute(bill); app.innerHTML = peopleBar() + `<div class="desk">${receipt(r)}${results(r)}</div>`; }
  opened.forEach(id => document.getElementById(id)?.setAttribute('open', ''));
  if ($('.chips')) $('.chips').scrollLeft = slid;
  shown = app.querySelector('.start') ? 'start' : bill.id;
  if (typing && $('#new-person')) $('#new-person').value = typing;
  if (focus) document.getElementById(focus)?.focus({ preventScroll: true });
  play(app, seen, peso, was !== shown);
}

/* ---------- sheets ---------- */
function show(title, body, wide) {
  sheet.className = wide ? 'wide' : '';
  sheet.innerHTML = `<div class="bar"><h2 id="sheet-title">${title}</h2><button class="plain" data-do="close">Close</button></div>${body}`;
  if (!sheet.open) sheet.showModal();
}
const field = (name, label, value, attrs = '') => `<label class="f"><span>${label}</span><input name="${name}" value="${esc(value)}" ${attrs}></label>`;

function itemSheet(id) {
  const i = bill.items.find(x => x.id === id);
  show(i ? 'Edit item' : 'Add item', `<form data-form="item" data-id="${id || ''}">
    ${field('name', 'Item', i?.name || '', 'maxlength="80" autocomplete="off" autofocus')}
    <div class="two">${field('amount', 'Line total (₱)', i ? (i.amount / 100).toFixed(2) : '', 'inputmode="decimal" required placeholder="0.00"')}${field('qty', 'Quantity', i?.qty || 1, 'type="number" min="1" max="999" inputmode="numeric"')}</div>
    ${bill.people.length ? `<fieldset class="steps"><legend>Portions each person had</legend>${bill.people.map(p => `<div>${face(p)}<label for="w-${p.id}">${esc(p.name)}</label>
      <button type="button" data-step="-1" aria-label="Less for ${esc(p.name)}">−</button><input id="w-${p.id}" name="w-${p.id}" type="number" min="0" max="99" step="any" value="${i?.split[p.id] || 0}"><button type="button" data-step="1" aria-label="More for ${esc(p.name)}">+</button></div>`).join('')}</fieldset>` : ''}
    <p class="err" role="alert"></p>
    <div class="row"><button class="main">${i ? 'Save' : 'Add item'}</button>${i ? '<button type="button" class="side" data-do="del-item">Delete</button>' : ''}</div></form>`);
}

function extraSheet(id) {
  const x = bill.extras.find(e => e.id === id);
  const mode = x?.mode || 'prop';
  show(x ? 'Edit charge or discount' : 'Add charge or discount', `<form data-form="extra" data-id="${id || ''}">
    ${x ? '' : `<div class="quick" role="group" aria-label="Common ones"><button type="button" data-quick="Service charge|10%|prop">Service charge 10%</button><button type="button" data-quick="Delivery fee||equal">Delivery fee</button><button type="button" data-quick="Discount|-|prop">Discount</button><button type="button" data-quick="Senior/PWD discount||auto">Compute Senior/PWD</button></div>`}
    ${field('label', 'Name', x?.label || 'Service charge', 'maxlength="80" required')}
    <label class="f"><span>How it’s split</span><select name="mode">${[['prop', 'By what each person had'], ['equal', 'Equally'], ['net', 'By price before VAT, after discounts'], ['scpwd', 'Senior/PWD only, amount from the receipt'], ['auto', 'Senior/PWD only, compute it for me']].map(([v, l]) => `<option value="${v}" ${v === mode ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <div class="amount" ${mode === 'auto' ? 'hidden' : ''}>${field('amount', 'Amount (₱) or percent of items. Start with − for a discount.', x ? (x.amount / 100).toFixed(2) : '', 'placeholder="106.80, 10% or -50" autocomplete="off"')}</div>
    <p class="small autohelp" ${mode === 'auto' ? '' : 'hidden'}>Takes 12% VAT off each cardholder’s food, then 20%. Use this only if the receipt hasn’t already applied it.</p>
    <p class="err" role="alert"></p>
    <div class="row"><button class="main">${x ? 'Save' : 'Add'}</button>${x ? '<button type="button" class="side" data-do="del-extra">Delete</button>' : ''}</div></form>`);
}

function personSheet(id) {
  const p = person(id);
  show('Edit person', `<form data-form="person" data-id="${id}">${field('name', 'Name', p.name, 'maxlength="40" required autofocus')}
    <label class="tick"><input type="checkbox" name="sc" ${p.sc ? 'checked' : ''}><span>Has a Senior Citizen or PWD card</span></label>
    <div class="row"><button class="main">Save</button><button type="button" class="side" data-do="del-person">Remove</button></div></form>`);
}

const pasteSheet = (text = '') => show('Paste receipt text', `<form data-form="paste"><label class="f"><span>One item per line, with its price at the end</span>
  <textarea name="text" rows="11" autofocus placeholder="2 Chicken inasal  378.00&#10;Pork sisig  265.00&#10;Service charge  64.30&#10;Total  707.30">${esc(text)}</textarea></label><p class="err" role="alert"></p><div class="row"><button class="main">Read items</button></div></form>`);

function billsSheet() {
  const rows = bills.filter(b => !isEmpty(b)).map(b => `<li><button class="pick" data-do="open" data-id="${b.id}"><span>${esc(b.title || 'Untitled bill')}<small>${new Date(b.date + 'T00:00').toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })}, ${plural(b.people.length, 'person', 'people')}</small></span><strong>${peso(compute(b).total)}</strong></button><button class="link" data-do="del-bill" data-id="${b.id}" aria-label="Delete ${esc(b.title || 'untitled bill')}">Delete</button></li>`).join('');
  show('My bills', (rows ? `<ul class="bills">${rows}</ul><p class="small">${NATIVE ? 'Saved on this phone only.' : DESKTOP ? 'Saved on this computer only.' : 'Saved in this browser only.'} A backup file moves them to another device.</p>` : '<p>No saved bills yet. They’re kept here as you work.</p>') + `<div class="row files">${rows ? '<button class="side" data-do="backup">Back up all</button>' : ''}<button class="side" data-do="restore">Restore a backup</button></div>`);
}

/* ---------- scanning ---------- */
function addParsed(text) {
  const got = parseReceipt(text);
  if (!got.items.length && !got.extras.length) return false;
  const fresh = !bill.items.length;
  change(() => {
    if (!bill.title) bill.title = got.title.slice(0, 80);
    if (fresh && got.date) bill.date = got.date;
    bill.items.push(...got.items.map(i => ({ id: uid(), ...i, name: i.name.slice(0, 80), split: {} })));
    bill.extras.push(...got.extras.map(x => ({ id: uid(), ...x, label: x.label.slice(0, 80) || 'Charge' })));
    // A second receipt adds to the first one's printed total, when both are known.
    if (got.cardName) { bill.cardName = got.cardName; matchCard(); }
    bill.printedTotal = fresh ? got.total : bill.printedTotal && got.total ? bill.printedTotal + got.total : 0;
  }, `Read ${plural(got.items.length, 'item')}. Check them against the receipt.`);
  return true;
}

/** Flag the person whose name is on the card, if exactly one matches. */
function matchCard() {
  if (!bill.cardName || bill.people.some(p => p.sc)) return;
  const words = bill.cardName.toLowerCase().split(/[\s,]+/), hits = bill.people.filter(p => words.includes(p.name.toLowerCase().split(/\s+/)[0]));
  if (hits.length === 1) hits[0].sc = true;
}

let scanning = 0;
async function scan(file) {
  const run = ++scanning;
  setPhoto(file);
  show('Reading the receipt', `<img class="shot" src="${photoUrl}" alt="Your receipt photo"><p id="stage" role="status">Getting ready</p><progress id="prog" max="1" value="0" aria-label="Progress"></progress><p class="small">The first scan loads the reader and can take a little longer.</p>`);
  try {
    const { readPhoto } = await import('./scan.js');
    const text = await readPhoto(file, (stage, p) => { if (run === scanning && $('#stage')) { $('#stage').textContent = stage; $('#prog').value = p; } });
    if (run !== scanning) return;
    if (addParsed(text)) sheet.close();
    else { pasteSheet(text.trim()); sheet.querySelector('.err').textContent = 'No prices could be read from that photo. Fix the text here, or try a flatter, brighter photo.'; }
  } catch (e) {
    console.error(e); if (run !== scanning) return;
    pasteSheet(); sheet.querySelector('.err').textContent = 'That photo couldn’t be read. Try a JPG or PNG, or paste the text here.';
  }
}

/** Add the bills in a backup file. Ones already here are skipped; edited versions are kept as separate copies. */
async function restore(file) {
  let list; try { const data = JSON.parse(await file.text()); if (data.app !== 'ambag' || !Array.isArray(data.bills)) throw 0; list = data.bills.map(clean); } catch { return toast('That isn’t an Ambag backup file.'); }
  const key = b => JSON.stringify(clean(b)), had = new Set(bills.map(key)), fresh = list.filter(b => !isEmpty(b) && !had.has(key(b)));
  for (const b of fresh) if (bills.some(x => x.id === b.id)) b.id = uid();
  bills.push(...fresh); save(bills); if (isEmpty(bill) && fresh[0]) open(fresh[0]);
  billsSheet(); toast(fresh.length ? `Restored ${plural(fresh.length, 'bill')}` : 'Every bill in that file is already here.');
}

/* ---------- sharing ---------- */
const send = (file, name) => shareFile(file, name).catch(e => { console.error(e); toast('The share menu couldn’t open. Try again.'); });
async function copy(text, done) {
  try { await navigator.clipboard.writeText(text); toast(done); }
  catch { show('Copy this', `<label class="f"><span>Select all and copy</span><textarea rows="10" readonly autofocus>${esc(text)}</textarea></label>`); sheet.querySelector('textarea').select(); }
}
function message() {
  const r = compute(bill), pays = settle(r.owes, paidBy(bill, r.total));
  return [`${bill.title || 'Our bill'}: ${peso(r.total)}`, '', ...bill.people.map(p => `${p.name}: ${peso(r.owes[p.id])}`), '',
    ...(pays.length ? pays.map(p => `${person(p.from).name} → ${person(p.to).name}: ${peso(p.amount)}`) : ['All square.']),
    ...(bill.sendTo ? ['', `Send to: ${bill.sendTo}`] : [])].join('\n');
}

const sample = () => {
  const people = ['Ana', 'Ben', 'Cy', 'Lola Diding'].map((name, i) => ({ id: 'p' + i, name, sc: i === 3 }));
  const s = (...n) => Object.fromEntries(n.map(i => ['p' + i, 1]));
  return { ...blank(people), title: 'Kusina ni Nena (sample)', printedTotal: 119880, sendTo: 'GCash 09XX XXX XXXX, Ana', items: [
    ['Chicken inasal', 2, 37800, s(0, 1)], ['Pork sisig', 1, 26500, s(0, 1, 2)], ['Garlic rice', 4, 14000, s(0, 1, 2, 3)], ['San Mig Light', 3, 28500, { p1: 2, p2: 1 }], ['Lugaw with egg', 1, 9500, s(3)]]
    .map(([name, qty, amount, split]) => ({ id: uid(), name, qty, amount, split })),
    extras: [{ id: uid(), label: 'Senior discount', amount: -3714, mode: 'scpwd' }, { id: uid(), label: 'Service charge', amount: 7294, mode: 'prop' }] };
};

/* ---------- events ---------- */
const row = key => app.querySelector(`[data-key="${key}"]`);
const actions = {
  // iPhones offer the camera in their own photo menu; Android needs it asked for.
  scan: () => ANDROID ? show('Scan a receipt', '<div class="row"><button class="main" data-do="camera">Take a photo</button><button class="side" data-do="gallery">Choose a photo</button></div>') : photoInput.click(),
  camera: () => cameraInput.click(), gallery: () => photoInput.click(),
  paste: () => pasteSheet(),
  manual: () => { bill.started = true; render(); $('#new-person')?.focus(); },
  sample: () => { const b = sample(); b.printedTotal = compute(b).total; open(b); persist(); },
  new: () => { const keep = bill.people.map(p => ({ ...p })); open(blank()); if (keep.length) toast('New bill started', 'Same people', () => { change(() => { bill.people = keep; bill.payer = keep[0].id; }); }); },
  bills: billsSheet,
  backup: () => {
    const file = new Blob([JSON.stringify({ app: 'ambag', version: 1, bills }, null, 1)], { type: 'application/json' }), name = `ambag-backup-${blank().date}.json`;
    if (NATIVE) return send(file, name);
    const url = URL.createObjectURL(file);
    Object.assign(document.createElement('a'), { href: url, download: name }).click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
  },
  restore: () => restoreInput.click(),
  close: () => sheet.close(),
  brush: id => { brush = id; render(); },
  set: id => { const [key, value] = id.split(':'); if (bill[key] !== value) change(() => { bill[key] = value; }); },
  holder: id => change(() => { person(id).sc = true; }),
  tap: id => {
    if (bill.method === 'even' && bill.people.length) return toast('This bill is split evenly.', 'Choose by item', () => change(() => { bill.method = 'item'; }));
    if (!bill.people.length) { $('#new-person').focus(); return toast('Add the people first, then tap items.'); }
    change(() => {
      const i = bill.items.find(x => x.id === id);
      if (brush === 'all') { const full = bill.people.every(p => i.split[p.id] > 0); i.split = full ? {} : Object.fromEntries(bill.people.map(p => [p.id, 1])); }
      else if (i.split[brush]) delete i.split[brush]; else i.split[brush] = 1;
    });
  },
  rest: () => change(() => { for (const i of bill.items) if (!Object.keys(i.split).some(id => person(id) && i.split[id] > 0)) i.split = Object.fromEntries(bill.people.map(p => [p.id, 1])); }, 'The rest is split with everyone'),
  item: itemSheet, extra: extraSheet, person: personSheet,
  'del-item': async () => { const id = sheet.querySelector('form').dataset.id; sheet.close(); await leave(row('i-' + id)); change(() => { bill.items = bill.items.filter(i => i.id !== id); }, 'Item deleted'); },
  'del-extra': async () => { const id = sheet.querySelector('form').dataset.id; sheet.close(); await leave(row('x-' + id)); change(() => { bill.extras = bill.extras.filter(i => i.id !== id); }, 'Deleted'); },
  'del-person': async () => { const id = sheet.querySelector('form').dataset.id; sheet.close(); await leave(row('c-' + id), true); change(() => { bill.people = bill.people.filter(p => p.id !== id); delete bill.paid[id]; for (const i of bill.items) delete i.split[id]; }, 'Person removed'); },
  'many-payers': () => change(() => { bill.paid = bill.payer ? { [bill.payer]: compute(bill).total || 1 } : {}; }),
  'one-payer': () => change(() => { bill.payer = Object.entries(bill.paid).sort((a, b) => b[1] - a[1])[0]?.[0] || bill.payer; bill.paid = {}; }),
  open: id => { sheet.close(); open(bills.find(b => b.id === id)); },
  'del-bill': async id => { await leave(sheet.querySelector(`.bills [data-do=del-bill][data-id="${id}"]`)?.closest('li')); const gone = bills.find(b => b.id === id); bills = bills.filter(b => b.id !== id); save(bills); if (bill.id === id) open(blank()); billsSheet();
    toast('Bill deleted', 'Undo', () => { bills.unshift(gone); save(bills); if (sheet.open) billsSheet(); }); },
  photo: () => show('Receipt photo', `<img class="shot full" src="${photoUrl}" alt="Your receipt photo">`, true),
  copy: () => copy(message(), 'Message copied'),
  image: async () => {
    try {
      const { billImage } = await import('./image.js'), file = await billImage(bill);
      URL.revokeObjectURL(picture.url); picture = { file, url: URL.createObjectURL(file) };
      show('Bill as an image', `<div class="row">${NATIVE ? `<button class="main" data-do="send-image">${ANDROID ? 'Share image' : 'Save or share'}</button>${ANDROID ? '<button class="side" data-do="keep-image">Save to phone</button>' : ''}</div>` : `
        <a class="main" href="${picture.url}" download="${esc(file.name)}">Save image</a>
        ${navigator.clipboard?.write && window.ClipboardItem ? '<button class="side" data-do="copy-image">Copy image</button>' : ''}
        ${navigator.canShare?.({ files: [file] }) ? '<button class="side" data-do="share-image">Share</button>' : ''}</div>`}
        <img class="export" src="${picture.url}" alt="The bill, who pays whom, and how each share was worked out">`, true);
    } catch (e) { console.error(e); toast('The image couldn’t be made. Try again, or copy it as text.'); }
  },
  'copy-image': async () => { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': picture.file })]); sheet.close(); toast('Image copied. Paste it in the chat.'); } catch { sheet.close(); toast('Copying images is blocked here. Use Save image instead.'); } },
  'share-image': () => navigator.share({ files: [picture.file] }).catch(() => {}),
  'send-image': () => send(picture.file, picture.file.name),
  'keep-image': async () => { try { await saveFile(picture.file, 'Ambag', picture.file.name); sheet.close(); toast('Saved in Documents, in the Ambag folder.'); } catch (e) { console.error(e); toast('This phone blocked saving. Use Share image instead.'); } },
  link: async () => copy(await toLink(bill), 'Link copied. Anyone with it can see this bill.'),
};

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.do?.startsWith('del-') && !sure(b)) return;
  if (b.dataset.do) return actions[b.dataset.do]?.(b.dataset.id);
  if (b.dataset.step) { const i = b.parentElement.querySelector('input'); i.value = Math.max(0, (+i.value || 0) + +b.dataset.step); i.classList.remove('bump'); void i.offsetWidth; i.classList.add('bump'); }
  if (b.dataset.quick) { const f = b.form, [label, amount, mode] = b.dataset.quick.split('|'); f.label.value = label; f.amount.value = amount; f.mode.value = mode; modeChanged(f); (mode === 'auto' ? f.querySelector('.main') : f.amount).focus(); }
});
const modeChanged = f => { const auto = f.mode.value === 'auto'; f.querySelector('.amount').hidden = auto; f.querySelector('.autohelp').hidden = !auto; };

document.addEventListener('change', e => {
  const t = e.target;
  if (t === photoInput || t === cameraInput) { if (t.files[0]) scan(t.files[0]); t.value = ''; return; }
  if (t === restoreInput) { if (t.files[0]) restore(t.files[0]); t.value = ''; return; }
  if (t.name === 'mode') return modeChanged(t.form);
  if (t.dataset.field) return change(() => { bill[t.dataset.field] = t.dataset.field === 'date' && !t.value ? bill.date : t.value; }, '', renderSoon);
  const typed = t.value.trim() ? toCentavos(t.value) : 0;
  if (t.dataset.money || t.dataset.paid) {
    if (typed === null || typed < 0) { toast('Type an amount like 1250.50'); return render(); }
    change(() => { if (t.dataset.money) bill.printedTotal = typed; else if (typed) bill.paid[t.dataset.paid] = typed; else delete bill.paid[t.dataset.paid]; }, '', renderSoon);
  }
});

document.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target, id = f.dataset.id, err = m => { const e = f.querySelector('.err'); e.textContent = ''; void e.offsetWidth; e.textContent = m; };
  const kind = f.dataset.form;
  if (kind === 'add-person') {
    const names = f.name.value.split(/[,\n]/).map(n => n.trim().slice(0, 40)).filter(Boolean);
    if (!names.length) return;
    f.name.value = '';
    change(() => { bill.people.push(...names.map(name => ({ id: uid(), name, sc: false }))); matchCard(); });
    $('#new-person').focus();
  } else if (kind === 'person') {
    const name = f.elements.name.value.trim(); if (!name) return;
    sheet.close(); change(() => Object.assign(person(id), { name, sc: f.sc.checked }));
  } else if (kind === 'item') {
    const amount = toCentavos(f.amount.value);
    if (amount === null || amount <= 0) return err('Type a price like 189.00.');
    const split = Object.fromEntries(bill.people.map(p => [p.id, +f.elements['w-' + p.id].value]).filter(([, w]) => w > 0));
    const next = { name: f.elements.name.value.trim(), qty: Math.max(1, Math.round(+f.qty.value) || 1), amount, split };
    sheet.close();
    change(() => { const i = bill.items.find(x => x.id === id); i ? Object.assign(i, next) : bill.items.push({ id: uid(), ...next }); });
  } else if (kind === 'extra') {
    const mode = f.mode.value, raw = f.amount.value.trim().replace('−', '-'), pct = raw.match(/^(-?\d*\.?\d+)\s*%$/);
    const amount = mode === 'auto' ? 0 : pct ? Math.round(compute(bill).items * pct[1] / 100) : toCentavos(raw);
    if (mode !== 'auto' && !amount) return err('Type an amount like 106.80, 10% or -50.');
    const next = { label: f.label.value.trim() || 'Charge', mode, amount: mode === 'scpwd' ? -Math.abs(amount) : amount };
    sheet.close();
    change(() => { const x = bill.extras.find(y => y.id === id); x ? Object.assign(x, next) : bill.extras.push({ id: uid(), ...next }); });
  } else if (kind === 'paste') {
    if (addParsed(f.text.value)) sheet.close(); else err('No prices found. Put each item on its own line with the price at the end.');
  }
});

sheet.addEventListener('close', () => { scanning++; });
sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); });
document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey && !e.target.matches('input,textarea') && !sheet.open) { e.preventDefault(); undo(); } });
document.addEventListener('dragover', e => e.preventDefault());
document.addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f?.type.startsWith('image/')) scan(f); });
document.addEventListener('paste', e => { const f = [...e.clipboardData.files].find(x => x.type.startsWith('image/')); if (f) { e.preventDefault(); scan(f); } });

async function boot() {
  if (location.hash.startsWith('#b.')) {
    try {
      const shared = await fromLink(location.hash);
      // Keep any local copy with the same id: the shared one is saved separately.
      const mine = bills.find(b => b.id === shared.id);
      if (mine && JSON.stringify(clean(mine)) !== JSON.stringify(shared)) shared.id = uid();
      window.history.replaceState(null, '', location.pathname);
      open(shared); persist(); toast('Opened a shared bill. Your changes stay on this device.');
      return;
    } catch { toast('That link is incomplete. Ask for it again.'); }
  }
  render();
}
addEventListener('hashchange', boot);
onBack(() => { if (sheet.open) { sheet.close(); return true; } });
boot();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
