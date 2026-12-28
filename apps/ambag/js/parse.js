// Turns receipt text (from OCR, or pasted from a delivery app) into items, extras and a total.

import { isVatLine } from './split.js';

const MONEY = /[-−—–(]{0,2}\s*(?:₱|php|p(?=\s?\d))?\s*[-−]?\d{1,3}(?:[, ]\d{3})+[.,]\d{2}\)?-?|[-−—–(]{0,2}\s*(?:₱|php|p(?=\s?\d))?\s*[-−]?\d+\s?[.,]\s?\d{2}(?!\d)\)?-?/gi;
const WHOLE = /(?:₱|php|p(?=\s?\d))?\s*-?\d{1,3}(?:,\d{3})+$|(?:₱|php|p(?=\s?\d))?\s*-?\d{2,5}$/i;

const IGNORE = /vat\s*-?\s*able|vatable|vat\s*-?\s*(amt|amount|exempt|sales?)|zero[\s-]*rated|non[\s-]*vat|\b12\s*%?\s*vat|\bvat\s*\(?12|^\s*vat\b|sub\s*-?\s*total|\bcash\b|\bchange\b|tender|g\s?cash|maya\b|\bvisa\b|master\s?card|\bcard\b|payment|\bpaid\b|balance|\btin\b|\bmin\b\s*[:#]|\bserial|\bs\/n\b|\btel\b|\bphone\b|invoice|receipt|\bor\s*(no|#)|\btable\b|\bguests?\b|\bpax\b|cashier|server\b|order\s*(no|#|id)|\bdate\b|\btime\b|\d{1,2}:\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|(no\.?|number|count)\s*(of)?\s*items|item\s*count|points|debit|credit|register\b|transaction|trans\s*#|\bs[il|]\s*#|discountable|amount\s*subject|\bid\s*(no|#|:)|\bname\s*:|^\W*[il]?tem\b.*(price|qty|amount)/i;
const TOTAL = /(grand|net|bill)?\s*t[o0]ta[l1i]\b|amount\s*(due|payable)|balance\s*due|\bamt\s*due/i;
const NOT_TOTAL = /sub\s*-?\s*t[o0]ta[l1i]|total\s*(items?|qty|quantity|sales?|vat|disc|savings|no\b)/i;
const SCPWD = /senior|\bsc\b|\bpwd\b|disabilit|less\s*:?\s*(?:12\s*%?\s*)?vat|vat\s*(exemption|adj)/i;
const DISCOUNT = /disc(ount|\.|\b)|\bless\b|promo|voucher|coupon|\boff\b/i;
const CHARGE = /serv(ice|\.)?\s*(charge|chg|fee)|\bsvc\b|\bs\.?\s?charge|delivery|platform fee|small order|packag|take\s?out charge|corkage|\btip\b|gratuity/i;

// "Name   200.00   1   200.00": price, quantity, amount.
const TABLE = /\d[.,]\d{2}\s+(\d{1,3})\W{0,2}\s+[\d,]+[.,]\d{2}\W*$/;

/** OCR sometimes loses a decimal point ("24515"). Restore it where the line makes the meaning clear. */
function mendDecimals(line) {
  if ((line.match(MONEY) || []).length) return line.replace(/\b(\d{3,6})(\s+\d{1,3}\s+[\d,]+[.,]\d{2}\W*)$/, (all, n, rest) => n.endsWith('0') ? `${n.slice(0, -2)}.${n.slice(-2)}${rest}` : all);
  const summary = CHARGE.test(line) || SCPWD.test(line) || (TOTAL.test(line) && !NOT_TOTAL.test(line));
  return summary && !/id\b|name/i.test(line) ? line.replace(/(\d{1,5})(\d{2})\W*$/, '$1.$2') : line;
}

export function readMoney(raw) {
  const negative = /[-−—–(]/.test(raw);
  const s = raw.replace(/[^\d.,]/g, '');
  const m = s.match(/^(.*?)[.,](\d{2})$/);
  const c = m ? parseInt(m[1].replace(/\D/g, '') || '0', 10) * 100 + +m[2] : parseInt(s.replace(/\D/g, ''), 10) * 100;
  return negative ? -c : c;
}

// Dotted rules can be read as runs such as "eeeeeess".
const tidy = s => s.replace(/\S*([a-z])\1{3,}\S*/gi, ' ').replace(/[|_~*=]+/g, ' ').replace(/\.{2,}/g, ' ').replace(/\s{2,}/g, ' ')
  .replace(/^[\s\-:.,;'"#>]+|[\s\-:.,;'"@₱]+$/g, '').trim();
const letters = s => (s.match(/[a-zñ]/gi) || []).length;
const nice = s => s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s(/-])([a-zñ])/g, (_, a, b) => a + b.toUpperCase()).replace(/\b(vat|pwd|sc)\b/gi, w => w.toUpperCase()) : s;

/** The receipt's date as YYYY-MM-DD. Philippine tills print year first or month first. */
function readDate(text) {
  const m = text.match(/\b(20\d\d)[./-](\d{1,2})[./-](\d{1,2})\b/), n = !m && text.match(/\b(\d{1,2})[./-](\d{1,2})[./-](20\d\d)\b/);
  let [y, mo, d] = m ? m.slice(1).map(Number) : n ? [+n[3], +n[1], +n[2]] : [];
  if (mo > 12) [mo, d] = [d, mo];
  const at = new Date(Date.UTC(y, mo - 1, d));
  return y && at.getUTCMonth() === mo - 1 && at.getUTCDate() === d ? at.toISOString().slice(0, 10) : '';
}

/** Pull a quantity off the front, back or an "@ price" note. */
function quantity(text) {
  let qty = 1, name = text, m;
  if ((m = name.match(/^(\d{1,2})\s*(?:x|pcs?|@)?\s+(?=\D)/i)) || (m = name.match(/^(\d{1,2})x(?=\D)/i))) { qty = +m[1]; name = name.slice(m[0].length); }
  else if ((m = name.match(/\s*(?:x\s?(\d{1,2})|(\d{1,2})\s?x)\s*$/i))) { qty = +(m[1] || m[2]); name = name.slice(0, m.index); }
  return { qty: qty || 1, name: tidy(name) };
}

export function parseReceipt(text) {
  const lines = String(text).split(/\r?\n/).map(l => l.replace(/\t/g, '  ').trim()).filter(Boolean);
  const decimals = lines.some(l => (l.match(MONEY) || []).length);
  const items = [], extras = [];
  let total = 0, title = '', heldName = '', done = false;
  let wrapTo = null;   // in Item / Price / Qty / Amount tables, long names continue on the next line
  const cardholder = nice(tidy(text.match(/\bname\s*:\s*([a-zñ .,'-]{4,60})/i)?.[1] || ''));
  const cardName = /\b(pwd|osca|senior|sc)\b[^\n]{0,12}(id|no|#|\d)/i.test(text) ? cardholder : '';

  for (let line of lines) {
    if (decimals) line = mendDecimals(line);
    let found = [...line.matchAll(MONEY)];
    // The price is the last thing on the line, give or take a tax code such as "V".
    let last = found.at(-1);
    if (last && line.slice(last.index + last[0].length).replace(/[^a-z0-9]/gi, '').length > 2) last = null;
    if (!last && !decimals) { const m = line.match(WHOLE); if (m && letters(line)) { last = m; found = [m]; } }

    if (!last) {
      if (wrapTo && !done && letters(line) > 2 && !IGNORE.test(line) && !TOTAL.test(line)) { wrapTo.name = `${wrapTo.name} ${nice(tidy(line))}`; continue; }
      if (!title && !items.length && !done && letters(line) > 3 && !IGNORE.test(line)) title = nice(tidy(line));
      heldName = letters(line) > 2 && !IGNORE.test(line) && !TOTAL.test(line) ? line : '';
      continue;
    }

    const amount = readMoney(last[0]);
    const before = line.slice(0, found[0].index), table = TABLE.exec(line);
    wrapTo = null;
    const isTotal = TOTAL.test(line) && !NOT_TOTAL.test(line);
    if (isTotal) { total = Math.max(total, amount); done = true; heldName = ''; continue; }
    // Extras can print after the subtotal, or even after the total on some tills.
    if (SCPWD.test(before) && amount && !/sales/i.test(before) && (DISCOUNT.test(before) || /less|exemption|adj|\d\s*%/i.test(before) || amount < 0)) {
      extras.push({ label: nice(tidy(before)), amount: -Math.abs(amount), mode: 'scpwd' }); heldName = ''; continue;
    }
    if (CHARGE.test(before)) { if (amount) extras.push({ label: nice(tidy(before)), amount: Math.abs(amount), percent: +(before.match(/(\d{1,2}(?:\.\d+)?)\s*%/)?.[1] || 0), mode: /delivery|platform|small order|packag/i.test(before) ? 'equal' : 'prop' }); heldName = ''; continue; }
    if (DISCOUNT.test(before) && !IGNORE.test(before)) { if (amount) extras.push({ label: nice(tidy(before)), amount: -Math.abs(amount), mode: 'prop' }); heldName = ''; continue; }
    if (IGNORE.test(line) || done) { heldName = ''; continue; }

    let { qty, name } = quantity(before);
    if (table) { qty = +table[1] || qty; name = tidy(before); }
    if (letters(name) < 2) {
      // "2 @ 189.00   378.00" under a name printed on the line above.
      const q = before.match(/(\d{1,2})\s*(?:x|@|pcs?)/i) || before.match(/^\s*(\d{1,2})\s*$/) || line.match(/(?:x|@)\s*(\d{1,2})\b(?![.,\d])/i);
      if (q) qty = +q[1] || 1;
      const held = quantity(tidy(heldName));
      name = held.name; if (!q) qty = held.qty;
    }
    heldName = '';
    if (letters(name) < 2) continue;
    const item = { name: nice(name), qty, amount };
    if (table) wrapTo = item;           // free items are skipped, but still own their wrapped line
    if (amount > 0) items.push(item);
  }
  // Some tills charge service on the price before VAT and after discounts. Use that basis when the numbers prove it.
  const net = items.reduce((s, i) => s + i.amount, 0) / 1.12 + extras.filter(x => x.amount < 0 && !isVatLine(x)).reduce((s, x) => s + x.amount, 0);
  for (const x of extras) {
    if (x.percent && extras.some(e => e.mode === 'scpwd') && Math.abs(net * x.percent / 100 - x.amount) < 5) x.mode = 'net';
    delete x.percent;
  }
  return { title, items, extras, total, cardName, date: readDate(String(text)) };
}
