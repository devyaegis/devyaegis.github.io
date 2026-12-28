// Bill maths. Every amount is an integer number of centavos, so shares always add up exactly.

/** Divide `amount` by `weights` ({id: number}); leftover centavos go to the largest remainders. */
export function allocate(amount, weights) {
  const ids = Object.keys(weights).filter(id => weights[id] > 0);
  const total = ids.reduce((s, id) => s + weights[id], 0);
  if (!ids.length || !amount) return {};
  const sign = Math.sign(amount), abs = Math.abs(amount);
  const parts = ids.map(id => {
    const exact = abs * weights[id] / total, whole = Math.floor(exact);
    return { id, whole, rest: exact - whole };
  });
  let left = abs - parts.reduce((s, p) => s + p.whole, 0);
  for (const p of [...parts].sort((a, b) => b.rest - a.rest)) { if (left-- <= 0) break; p.whole++; }
  return Object.fromEntries(parts.map(p => [p.id, sign * p.whole]));
}

const sum = o => Object.values(o).reduce((a, b) => a + b, 0);

/**
 * Philippine senior/PWD discount: remove 12% VAT, then take 20% off.
 * 1 - (0.8 / 1.12) is exactly 2/7 of a VAT-inclusive price.
 */
export const scpwdDiscount = share => Math.round(share * 2 / 7);

/** The "less VAT" half of a Senior/PWD discount, as opposed to the 20% half. */
export const isVatLine = x => x.mode === 'scpwd' && /vat/i.test(x.label);

/**
 * Each person's share.
 * bill.method: 'item' charges people for what they had; 'even' splits the food equally.
 * bill.perk:   'holder' gives a Senior/PWD discount to the cardholder; 'all' shares it with the table.
 */
export function compute(bill) {
  const ids = bill.people.map(p => p.id), even = bill.method === 'even';
  const zero = () => Object.fromEntries(ids.map(id => [id, 0]));
  const food = zero(), extra = zero(), lines = Object.fromEntries(ids.map(id => [id, []]));
  const everyone = Object.fromEntries(ids.map(id => [id, 1]));
  const items = bill.items.reduce((s, i) => s + i.amount, 0);
  let unassigned = 0;

  if (even) {
    for (const [id, c] of Object.entries(allocate(items, everyone))) { food[id] = c; lines[id].push({ label: 'Equal share of the food', amount: c, sharers: ids.length }); }
    if (!ids.length) unassigned = items;
  } else for (const item of bill.items) {
    const weights = Object.fromEntries(Object.entries(item.split).filter(([id, w]) => ids.includes(id) && w > 0));
    const sharers = Object.keys(weights).length;
    if (!sharers) { unassigned += item.amount; continue; }
    for (const [id, c] of Object.entries(allocate(item.amount, weights))) {
      food[id] += c;
      lines[id].push({ label: item.name || 'Item', amount: c, sharers });
    }
  }

  const holders = bill.people.filter(p => p.sc).map(p => p.id), shared = bill.perk === 'all';
  const only = (from, keep) => Object.fromEntries(keep.map(id => [id, from[id]]));
  const net = Object.fromEntries(ids.map(id => [id, food[id] / 1.12]));   // before VAT, after discounts
  const vat = Object.fromEntries(ids.map(id => [id, food[id] * 3 / 28]));  // 12/112 of a VAT-inclusive price
  const totals = {};
  let unplaced = 0;

  /** A discount for `holders`, never more than what they still owe; any excess goes to the rest of the table. */
  function perk(amount) {
    if (shared || !holders.length) return allocate(amount, food);
    const room = Object.fromEntries(holders.map(id => [id, Math.max(0, food[id] + extra[id])]));
    const size = Math.min(-amount, sum(room)), out = allocate(-size, room);
    const others = only(food, ids.filter(id => !holders.includes(id)));
    if (size < -amount) for (const [id, c] of Object.entries(allocate(amount + size, sum(others) ? others : only(everyone, ids)))) out[id] = (out[id] || 0) + c;
    return out;
  }

  // Discounts first, because a service charge may depend on them.
  const rank = x => x.mode === 'scpwd' || x.mode === 'auto' ? 0 : x.mode === 'net' ? 2 : 1;
  for (const a of [...bill.extras].sort((x, y) => rank(x) - rank(y))) {
    let shares;
    if (a.mode === 'auto') {
      const vatOff = -Math.round(holders.reduce((s, id) => s + food[id] * 3 / 28, 0)), full = -holders.reduce((s, id) => s + scpwdDiscount(food[id]), 0);
      shares = shared ? allocate(full, food) : Object.fromEntries(holders.map(id => [id, -scpwdDiscount(food[id])]));
      for (const [id, c] of Object.entries(shares)) { const part = full ? c * vatOff / full : 0; vat[id] += part; net[id] += c - part; }
      totals[a.id] = sum(shares);
    } else {
      shares = a.mode === 'scpwd' && a.amount < 0 ? perk(a.amount) : allocate(a.amount, a.mode === 'equal' ? everyone : a.mode === 'net' ? net : food);
      if (a.amount && !Object.keys(shares).length) unplaced += a.amount;
      for (const [id, c] of Object.entries(shares)) if (isVatLine(a)) vat[id] += c; else if (a.amount < 0) net[id] += c;
      totals[a.id] = a.amount;
    }
    for (const [id, c] of Object.entries(shares)) if (c) { extra[id] += c; lines[id].push({ label: a.label, amount: c, extra: true }); }
  }

  const adjustments = bill.extras.map(x => ({ id: x.id, amount: totals[x.id] }));
  const owes = Object.fromEntries(ids.map(id => [id, food[id] + extra[id]]));
  const total = items + adjustments.reduce((s, a) => s + a.amount, 0);
  return {
    owes, lines, items, total, unassigned, adjustments, unplaced, assigned: sum(owes),
    vat: Object.fromEntries(ids.map(id => [id, Math.max(0, Math.round(vat[id]))])),
    gap: bill.printedTotal ? bill.printedTotal - total : 0,
  };
}

/**
 * Work backwards from a printed Senior/PWD discount. The 20% is taken from a price without VAT, so
 * 20% line / 0.2 × 1.12 is the menu price it covered. When that is 1/n of the food, the till split by headcount.
 */
export function explainPerk(bill) {
  const of = f => -bill.extras.filter(x => x.mode === 'scpwd' && f(x)).reduce((s, x) => s + x.amount, 0);
  const vatOff = of(isVatLine), off = of(x => !isVatLine(x)), items = bill.items.reduce((s, i) => s + i.amount, 0);
  if (off <= 0 || vatOff <= 0 || !items) return null;
  const before = off / 0.2, covered = Math.round(before * 1.12), n = items / covered;
  if (Math.abs(before * 0.12 - vatOff) > 10) return null;   // not the standard computation
  const diners = n > 1.5 && Math.abs(items / Math.round(n) - covered) <= 5 ? Math.round(n) : 0;
  const exact = diners ? Math.round(items / diners) : covered;   // undo rounding in the printed lines
  return { vatOff, off, covered: exact, before: Math.round(exact / 1.12), diners };
}

/** Who paid what. One payer covers everything unless amounts were typed in. */
export function paidBy(bill, total) {
  const ids = bill.people.map(p => p.id);
  const typed = Object.fromEntries(Object.entries(bill.paid || {}).filter(([id, c]) => ids.includes(id) && c > 0));
  if (Object.keys(typed).length) return typed;
  return ids.includes(bill.payer) ? { [bill.payer]: total } : {};
}

/** Fewest-hop greedy settlement: the biggest debtor pays the biggest creditor. */
export function settle(owes, paid) {
  const net = Object.keys(owes).map(id => ({ id, c: (paid[id] || 0) - owes[id] }));
  const get = net.filter(n => n.c > 0), give = net.filter(n => n.c < 0).map(n => ({ id: n.id, c: -n.c }));
  const out = [];
  while (get.length && give.length) {
    get.sort((a, b) => b.c - a.c); give.sort((a, b) => b.c - a.c);
    const amount = Math.min(get[0].c, give[0].c);
    out.push({ from: give[0].id, to: get[0].id, amount });
    get[0].c -= amount; give[0].c -= amount;
    if (!get[0].c) get.shift();
    if (!give[0].c) give.shift();
  }
  return out;
}

export const peso = c => (c < 0 ? '−' : '') + '₱' + (Math.abs(c) / 100).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** "1,250.50", "₱80", "45+30" → centavos; null when it isn't a number. */
export function toCentavos(text) {
  const parts = String(text).replace(/[₱,\s]|php/gi, '').replace(/−/g, '-').match(/^[+-]?\d*\.?\d+(?:[+-]\d*\.?\d+)*$/);
  if (!parts) return null;
  const total = parts[0].match(/[+-]?\d*\.?\d+/g).reduce((s, n) => s + Math.round(parseFloat(n) * 100), 0);
  return Number.isSafeInteger(total) ? total : null;
}
