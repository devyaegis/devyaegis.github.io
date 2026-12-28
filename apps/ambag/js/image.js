// Draws the finished bill as a PNG, on this device, with the browser's own canvas.
import { compute, settle, paidBy, explainPerk, peso } from './split.js';

const W = 1080, M = 44, PAD = 48, L = M + PAD, R = W - M - PAD;
const C = { table: '#f6c21c', ink: '#1c1a14', soft: '#5f594a', line: '#d9d4c6', paper: '#ffffff', note: '#fff3c4' };
const FACES = ['#c42a1a', '#1f55c4', '#1d6b3c', '#7a2f9b', '#b34700', '#0f6f7c', '#a61e5c', '#4a4433'];
const F = { huge: '850 78px Archivo', h: '800 42px Archivo', name: '700 36px Archivo', body: '500 31px Archivo', small: '500 27px Archivo', big: '850 46px Archivo', num: '500 31px Mono' };

/** One pass over the content. With `paint` false it only measures, returning the height. */
function draw(ctx, bill, paint, height) {
  const r = compute(bill), pays = settle(r.owes, paidBy(bill, r.total)), who = id => bill.people.find(p => p.id === id);
  let y = 0;
  const font = f => { ctx.font = f + ', system-ui, sans-serif'; };
  const wrap = (text, width) => {
    const out = ['']; 
    for (let word of String(text).split(/\s+/)) {
      while (ctx.measureText(word).width > width) { let n = word.length; while (n > 1 && ctx.measureText(word.slice(0, n)).width > width) n--; if (out.at(-1)) out.push(''); out[out.length - 1] = word.slice(0, n); out.push(''); word = word.slice(n); }
      const next = out.at(-1) ? `${out.at(-1)} ${word}` : word;
      if (ctx.measureText(next).width > width) out.push(word); else out[out.length - 1] = next;
    }
    return out.filter((l, i) => l || !i);
  };
  const put = (text, x, f, color = C.ink, align = 'left') => { font(f); ctx.fillStyle = color; ctx.textAlign = align; if (paint) ctx.fillText(text, x, y); };
  /** Wrapped text on the left, an amount on the right; both start on the same baseline. */
  function row(text, amount, { f = F.body, af = F.num, color = C.ink, x = L, lead = 42 } = {}) {
    let room = R - x; if (amount) { font(af); room -= ctx.measureText(amount).width + 28; }
    font(f); const lines = wrap(text, room); y += lead;
    if (amount) put(amount, R, af, color, 'right');
    lines.forEach((l, i) => { if (i) y += lead; put(l, x, f, color); });
  }
  const rule = (color = C.ink, h = 3) => { y += 20; if (paint) { ctx.fillStyle = color; ctx.fillRect(L, y, R - L, h); } y += 6; };
  const face = (p, x, cy, size = 27) => {
    if (!paint) return; const words = p.name.trim().split(/\s+/), text = (words.length > 1 ? words[0][0] + words.at(-1)[0] : words[0].slice(0, 2)).toUpperCase();
    ctx.fillStyle = FACES[bill.people.indexOf(p) % 8]; ctx.beginPath(); ctx.arc(x + size, cy, size, 0, 7); ctx.fill();
    font('750 23px Archivo'); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(text, x + size, cy + 8);
  };
  /** A white receipt with a torn lower edge, sized to whatever `body` draws. */
  function paper(body) {
    const top = y; y += 26;
    if (paint) { const at = y, was = paint; paint = false; body(); const end = y + 44; paint = was; y = at;
      ctx.fillStyle = C.paper; ctx.beginPath(); ctx.moveTo(M, top); ctx.lineTo(W - M, top); ctx.lineTo(W - M, end);
      const teeth = 40, step = (W - 2 * M) / teeth; for (let i = 0; i < teeth; i++) { ctx.lineTo(W - M - step * (i + .5), end + 13); ctx.lineTo(W - M - step * (i + 1), end); } ctx.fill(); }
    body(); y += 44 + 13;
  }

  if (paint) { ctx.fillStyle = C.table; ctx.fillRect(0, 0, W, height); }

  // Who pays whom comes first: it's what people open the image for.
  y = 20; font(F.huge); for (const l of wrap(bill.title || 'Our bill', W - 2 * M)) { y += 80; put(l, M, F.huge); }
  y += 48; put(new Date(bill.date + 'T00:00').toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric' }) + `, ${bill.people.length} ${bill.people.length === 1 ? 'person' : 'people'}, ${bill.method === 'even' ? 'split evenly' : 'split by item'}`, M, F.body);
  y += 34;
  paper(() => {
    row('Who pays whom', '', { f: F.h, lead: 48 }); y += 8;
    if (!pays.length) row('All square. No one owes anything.', '');
    for (const p of pays) { const a = who(p.from); y += 14; const cy = y + 32; face(a, L, cy); row(`${a.name} pays ${who(p.to).name}`, peso(p.amount), { f: F.name, af: F.big, x: L + 72, lead: 46 }); y += 6; }
    if (bill.sendTo) { rule(C.line, 2); row(`Send to: ${bill.sendTo}`, '', { f: F.name, lead: 46 }); }
  });

  y += 34;
  paper(() => {
    row('The receipt', '', { f: F.h, lead: 48 }); y += 8;
    for (const i of bill.items) {
      row((i.name || 'Item') + (i.qty > 1 ? ` ×${i.qty}` : ''), peso(i.amount));
      if (bill.method !== 'even') { const w = Object.entries(i.split).filter(([id, n]) => n > 0 && who(id)); row(w.length === bill.people.length && new Set(w.map(e => e[1])).size === 1 ? 'Everyone' : w.map(([id, n]) => who(id).name + (n !== 1 ? ` ×${n}` : '')).join(', '), '', { f: F.small, color: C.soft, lead: 34 }); y += 6; }
    }
    rule(C.line, 2); row('Food', peso(r.items), { f: F.name });
    for (const x of bill.extras) row(x.label, peso(r.adjustments.find(a => a.id === x.id).amount));
    rule(); row('Total', peso(r.total), { f: F.big, af: F.big, lead: 54 });
  });

  y += 34;
  paper(() => {
    row('How each share was worked out', '', { f: F.h, lead: 48 }); y += 4;
    const vatShown = bill.extras.some(x => x.mode === 'auto' || (x.mode === 'scpwd' && /vat/i.test(x.label)));
    // People with identical shares are listed once.
    const groups = new Map();
    for (const p of bill.people) { const k = JSON.stringify([r.lines[p.id], r.owes[p.id], r.vat[p.id]]); groups.set(k, [...(groups.get(k) || []), p]); }
    [...groups.values()].forEach((g, n) => {
      if (n) rule(C.line, 2); const id = g[0].id; y += 8;
      row(g.map(p => p.name).join(', ') + (g.length > 1 ? ' (each)' : ''), peso(r.owes[id]), { f: F.name, af: F.big, lead: 48 });
      for (const l of r.lines[id]) row(l.label + (l.sharers > 1 ? `, shared by ${l.sharers}` : ''), peso(l.amount), { color: C.soft });
      if (vatShown && r.owes[id]) row(r.vat[id] ? 'VAT already included above' : 'No VAT (exempt)', r.vat[id] ? peso(r.vat[id]) : '', { f: F.small, af: '500 27px Mono', color: C.soft, lead: 38 });
    });
    const e = explainPerk(bill);
    if (e) {
      rule(); y += 4; row('The Senior/PWD discount', '', { f: F.name, lead: 46 });
      row(e.diners ? `${peso(r.items)} ÷ ${e.diners} diners` : 'Food covered by the card', peso(e.covered));
      row(`Remove 12% VAT: ${peso(e.covered)} ÷ 1.12 = ${peso(e.before)}`, peso(-e.vatOff));
      row(`20% off ${peso(e.before)}`, peso(-e.off));
      row(bill.perk === 'all' ? 'Shared with everyone.' : 'Goes to the cardholder.', '', { f: F.small, color: C.soft });
    }
  });
  return y + 40;
}

export async function billImage(bill) {
  await Promise.all(Object.values(F).map(f => document.fonts.load(f, 'A₱−×÷')));
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = 10;
  const height = Math.ceil(draw(canvas.getContext('2d'), bill, false));
  // Phones refuse very large canvases, so long bills are scaled to fit.
  const scale = Math.min(1, 15000 / height); canvas.width = Math.round(W * scale); canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d'); ctx.scale(scale, scale); draw(ctx, bill, true, height);
  const blob = await new Promise(done => canvas.toBlob(done, 'image/png')); if (!blob) throw new Error('No image');
  const name = (bill.title || 'bill').replace(/[^\p{L}\d]+/gu, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 50) || 'bill';
  return new File([blob], `ambag-${name}.png`, { type: 'image/png' });
}
