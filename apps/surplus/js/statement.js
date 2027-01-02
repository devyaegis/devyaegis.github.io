/*
 * Bank and e-wallet statements: any bank, no per-bank templates.
 *
 * parseStatementText() reads a statement's text (PDF or OCR) and parseStatementCsv()
 * a CSV export. A transaction is a line that starts with a date and has money on it.
 * Whether it's money in or out comes from the running balance when there is one (the
 * balance going down by the amount = money out), otherwise from signs, DR/CR marks or
 * words like "received". The result is checked: opening + in − out = closing.
 *
 * matchStatement() then sorts every transaction:
 *   logged   - spending you already logged (same amount, within 3 days): not added again
 *   transfer - moving your own money (cash in, top up, to your other account): not spending
 *   income   - money in; "salary" when it matches a payslip's net pay
 *   new      - spending not logged yet, with a suggested budget item, waiting for review
 * Statements live in state.statements, unioned across devices like payslips.
 */
(function (FP) {
  'use strict';

  const r2 = x => Math.round((+x || 0) * 100) / 100;
  const pad = n => String(n).padStart(2, '0');
  const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
  const iso = (y, m, d) => (y > 1999 && y < 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${y}-${pad(m)}-${pad(d)}` : null);
  const y4 = y => (+y < 100 ? 2000 + +y : +y);

  const BANKS = [
    ['GCash', /\bg-?cash\b/i], ['Maya', /\b(pay)?maya\b/i], ['MariBank', /\bmari\s?bank\b|\bseabank\b/i], ['GoTyme', /\bgo\s?tyme\b/i],
    ['BDO', /\bbdo\b|banco de oro/i], ['BPI', /\bbpi\b|bank of the philippine islands/i], ['UnionBank', /union\s?bank/i], ['Metrobank', /metrobank|metropolitan bank/i],
    ['Security Bank', /security bank/i], ['RCBC', /\brcbc\b|rizal commercial/i], ['PNB', /\bpnb\b|philippine national bank/i], ['Landbank', /land\s?bank/i],
    ['China Bank', /china\s?bank|china banking/i], ['EastWest', /east\s?west/i], ['PSBank', /\bpsbank\b|philippine savings bank/i], ['CIMB', /\bcimb\b/i],
    ['Tonik', /\btonik\b/i], ['UNO Digital Bank', /\buno digital|\buno bank/i], ['ShopeePay', /shopee\s?pay/i], ['GrabPay', /grab\s?pay/i],
    ['Coins.ph', /coins\.ph/i], ['Wise', /\bwise\b/i], ['Citi', /\bciti(bank)?\b/i], ['HSBC', /\bhsbc\b/i], ['AUB', /asia united bank|\baub\b/i], ['DBP', /\bdbp\b/i]
  ];

  /* ---------- money and dates ---------- */

  // 1,234.56 · -1,234.56 · (1,234.56) · 1,234.56- · 1,234.56 DR / CR · +500.00 · ₱ 1,234.56 · PHP1,234.56
  const AMOUNT = /(?<![\w.,])(?:₱|PHP|Php|P(?=\s?\d))?\s?([+-]?\(?\d{1,3}(?:,\d{3})+\.\d{2}\)?-?|[+-]?\(?\d+\.\d{2}\)?-?)(?:\s?(DR|CR|Dr|Cr)\b)?(?![\d])/g;
  function money(m) {
    const t = m[1], mark = (m[2] || '').toUpperCase();
    const v = parseFloat(t.replace(/[(),+\-]/g, ''));
    const sign = /^\(.*\)$/.test(t) || t.startsWith('-') || t.endsWith('-') || mark === 'DR' ? -1 : t.startsWith('+') || mark === 'CR' ? 1 : 0;
    return { v, sign, at: m.index, end: m.index + m[0].length };
  }
  const amountsIn = line => { AMOUNT.lastIndex = 0; const out = []; let m; while ((m = AMOUNT.exec(line))) out.push(money(m)); return out; };

  const MON = '(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\\.?';
  // dates at the start of a line (with an optional weekday), giving [iso, length]
  function leadingDate(line, ctx) {
    const s = line.replace(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\s+/i, '');
    const off = line.length - s.length;
    let m;
    if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/.exec(s))) return [iso(+m[1], +m[2], +m[3]), off + m[0].length];
    if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/.exec(s))) {
      const a = +m[1], b = +m[2], dayFirst = ctx.dayFirst || a > 12;
      return [dayFirst ? iso(y4(m[3]), b, a) : iso(y4(m[3]), a, b), off + m[0].length];
    }
    if ((m = new RegExp(`^${MON}\\s+(\\d{1,2}),?\\s+(\\d{4})\\b`, 'i').exec(s))) return [iso(+m[3], MONTHS[m[1].toLowerCase()], +m[2]), off + m[0].length];
    if ((m = new RegExp(`^(\\d{1,2})[\\s-]+${MON}[\\s,-]+(\\d{2,4})\\b`, 'i').exec(s))) return [iso(y4(m[3]), MONTHS[m[2].toLowerCase()], +m[1]), off + m[0].length];
    // no year: the statement period's year (a December line in a January statement is last year)
    if ((m = new RegExp(`^${MON}\\s+(\\d{1,2})\\b`, 'i').exec(s)) || (m = new RegExp(`^(\\d{1,2})\\s+${MON}\\b`, 'i').exec(s))) {
      const mo = MONTHS[(isNaN(+m[1]) ? m[1] : m[2]).toLowerCase()], d = +(isNaN(+m[1]) ? m[2] : m[1]);
      if (!ctx.year) return [null, 0];
      const y = ctx.endMonth && mo > ctx.endMonth + 1 ? ctx.year - 1 : ctx.year;
      return [iso(y, mo, d), off + m[0].length];
    }
    if ((m = /^(\d{1,2})\/(\d{1,2})\b(?!\/)/.exec(s)) && ctx.year) {
      const a = +m[1], b = +m[2], dayFirst = ctx.dayFirst || a > 12;
      const mo = dayFirst ? b : a;
      const y = ctx.endMonth && mo > ctx.endMonth + 1 ? ctx.year - 1 : ctx.year;
      return [dayFirst ? iso(y, b, a) : iso(y, a, b), off + m[0].length];
    }
    return [null, 0];
  }
  function anyDates(line, ctx) {
    const out = [];
    const re = new RegExp(`\\d{4}[-/.]\\d{1,2}[-/.]\\d{1,2}|\\d{1,2}[-/.]\\d{1,2}[-/.]\\d{2,4}|${MON}\\s+\\d{1,2},?\\s+\\d{4}|\\d{1,2}[\\s-]+${MON}[\\s,-]+\\d{2,4}`, 'gi');
    let m;
    while ((m = re.exec(line))) { const [d] = leadingDate(m[0], ctx); if (d) out.push(d); }
    return out;
  }

  /* ---------- the statement ---------- */

  const CREDIT_WORDS = /\b(received|receive|cash[- ]?in|deposit|credit(ed)?|interest (earned|credit)|refund|reversal|salary|payroll|incoming|transfer from|from\s|inward|money in|cashback|rebate)\b/i;
  const SKIP_LINE = /(opening|beginning|starting|previous|closing|ending|available|current|outstanding)\s+balance|balance (forward|brought|carried)|^total|^sub-?total|page \d+ of \d+|^date\b.*\b(description|details|particulars|transaction)/i;

  function looksLikeStatement(text) {
    const t = String(text || '').toLowerCase();
    let hits = 0;
    for (const re of [/statement|transaction history|account activity|soa\b/, /balance/, /(opening|beginning|ending|closing|available|running) balance/, /debit|credit|withdrawal|deposit|money (in|out)|amount/, /account (no|number|name)|card number|mobile number|gcash|maya/, /period|from .* to|as of/]) if (re.test(t)) hits++;
    const dated = String(text || '').split(/\r?\n/).filter(l => leadingDate(l.trim(), { year: 2026 })[0] && amountsIn(l).length).length;
    return hits >= 3 && dated >= 2;
  }

  function header(lines) {
    const all = lines.join('\n');
    // The bank is named at the top. Further down, "transfer to GCash" on a BPI statement is only a transaction.
    const firstTx = lines.findIndex(l => leadingDate(l, { year: 2026 })[0] && amountsIn(l).length);
    const named = text => BANKS.map(([name, re]) => [name, text.search(re)]).filter(x => x[1] >= 0).sort((a, b) => a[1] - b[1]).map(x => x[0])[0] || '';
    const rest = firstTx < 0 ? [] : lines.slice(firstTx).filter(l => !(leadingDate(l, { year: 2026 })[0] && amountsIn(l).length));
    const bank = named(firstTx < 0 ? all : lines.slice(0, firstTx).join('\n')) || named(rest.join('\n'));
    const card = /credit card|card ?holder|minimum (amount )?due|payment due date|statement balance|credit limit/i.test(all);
    let last4 = '';
    const acct = /(?:account|acct|card|mobile)\s*(?:no\.?|number|#)?\s*[:\-]?\s*([\dX*•\- ]{4,25}\d{4})\b/i.exec(all) || /\b(09\d{2}[\s-]?\d{3}[\s-]?\d{4})\b/.exec(all);
    if (acct) last4 = acct[1].replace(/\D/g, '').slice(-4);
    let periodStart = null, periodEnd = null;
    for (const l of lines) {
      if (!/period|covered|coverage|statement date|from\b|as of|cut-?off/i.test(l)) continue;
      const d = anyDates(l, {});
      if (d.length >= 2) { [periodStart, periodEnd] = [d[0], d[1]].sort(); break; }
      if (d.length === 1 && !periodEnd) periodEnd = d[0];
    }
    const findBal = re => {
      let v = null;
      for (const l of lines) if (re.test(l)) { const a = amountsIn(l); if (a.length) v = a[a.length - 1].v * (a[a.length - 1].sign < 0 ? -1 : 1); if (v != null && re.source.includes('opening')) break; }
      return v;
    };
    const opening = findBal(/(opening|beginning|starting|previous)\s+balance|balance (forward|brought forward)/i);
    const closing = findBal(/(closing|ending|end of period|available|current|outstanding|new|statement)\s+balance|balance (carried forward|as of)/i);
    const dayFirst = lines.some(l => /\b(1[3-9]|2\d|3[01])[/.-](0?[1-9]|1[0-2])[/.-]\d{2,4}\b/.test(l)) && !lines.some(l => /\b(0?[1-9]|1[0-2])[/.-](1[3-9]|2\d|3[01])[/.-]\d{2,4}\b/.test(l));
    return { bank, card, last4, periodStart, periodEnd, opening, closing, dayFirst };
  }

  // Rows as they appear: date, description, amounts.
  function rowsOf(lines, ctx) {
    const rows = [];
    let cur = null;
    for (const raw of lines) {
      const line = raw.replace(/\s+/g, ' ').trim();
      if (!line) continue;
      const [date, len] = leadingDate(line, ctx);
      const amts = amountsIn(line);
      if (date && amts.length && !SKIP_LINE.test(line)) {
        let rest = line.slice(len).replace(/^\s*\d{1,2}:\d{2}(:\d{2})?\s*(AM|PM)?/i, '');
        // a second date (posting date) right after the first
        const [, l2] = leadingDate(rest.trim(), ctx);
        if (l2) rest = rest.trim().slice(l2);
        const firstAmt = amountsIn(rest)[0];
        const desc = (firstAmt ? rest.slice(0, firstAmt.at) : rest).replace(/\s+/g, ' ').trim();
        const tail = firstAmt ? rest.slice(firstAmt.at) : '';
        cur = { date, desc, amounts: amountsIn(tail), text: line };
        rows.push(cur);
      } else if (cur && !amts.length && !date && !SKIP_LINE.test(line) && line.length < 80 && cur.desc.length < 120) {
        cur.desc = `${cur.desc} ${line}`.trim();   // a description on two lines
      } else if (!date) {
        cur = null;
      }
    }
    for (const r of rows) r.desc = r.desc.replace(/\b(ref(erence)?\.?\s*(no\.?)?\s*[:#]?\s*)?\d{9,}\b/gi, '').replace(/\s{2,}/g, ' ').replace(/[\s|:-]+$/, '').trim() || 'Transaction';
    return rows;
  }

  // Money in or out for each row. With a running balance, the change in balance says it.
  function signRows(rows, h) {
    const hasBal = rows.filter(r => r.amounts.length >= 2).length >= rows.length * 0.6;
    const tryOrder = list => {
      let prev = h.opening, hits = 0;
      const out = list.map(r => {
        const a = r.amounts;
        const bal = hasBal ? a[a.length - 1] : null;
        const nonBal = hasBal ? a.slice(0, -1) : a;
        const amt = nonBal.find(x => x.v > 0) || nonBal[0] || a[0];
        let sign = 0;
        const balV = bal ? bal.v * (bal.sign < 0 ? -1 : 1) : null;
        if (bal && prev != null) {
          const d = r2(balV - prev);
          if (Math.abs(Math.abs(d) - amt.v) < 0.011) { sign = d < 0 ? -1 : 1; hits++; }
        }
        if (!sign && nonBal.length === 2 && hasBal) sign = nonBal[0].v > 0 && nonBal[1].v === 0 ? -1 : nonBal[1].v > 0 && nonBal[0].v === 0 ? 1 : 0;   // debit | credit columns
        // no balance to go by: on a card a plain amount is a charge (what you owe goes up)
        if (!sign) sign = amt.sign || (h.card ? (/payment|refund|reversal|credit|thank you/i.test(r.desc) ? -1 : 1) : CREDIT_WORDS.test(r.desc) ? 1 : -1);
        if (bal) prev = balV;
        return { date: r.date, desc: r.desc, amount: r2(amt.v * sign), balance: balV };
      });
      return { out, hits };
    };
    const asIs = tryOrder(rows);
    if (!hasBal) return asIs.out;
    const rev = tryOrder(rows.slice().reverse());   // newest first: read it backwards
    return (rev.hits > asIs.hits ? rev.out.reverse() : asIs.out);
  }

  function finish(h, txns, notes) {
    if (h.card) for (const t of txns) t.amount = -t.amount;   // a card's balance is what you owe: it going up is spending
    txns.sort((a, b) => a.date.localeCompare(b.date));
    txns.forEach((t, i) => { t.n = i; });
    const moneyIn = r2(txns.filter(t => t.amount > 0).reduce((s, t) => s + t.amount, 0));
    const moneyOut = r2(-txns.filter(t => t.amount < 0).reduce((s, t) => s + t.amount, 0));
    const balances = txns.filter(t => t.balance != null);
    let opening = h.opening, closing = h.closing;
    if (closing == null && balances.length) closing = balances[balances.length - 1].balance;
    if (opening == null && balances.length) { const f = balances[0]; opening = r2(f.balance - (h.card ? -f.amount : f.amount)); }
    const net = h.card ? r2(moneyOut - moneyIn) : r2(moneyIn - moneyOut);
    const checks = opening != null && closing != null ? Math.abs(r2(opening + net) - closing) <= 1 : null;
    if (checks === false) notes.push(`Opening ${opening.toFixed(2)} ${h.card ? '+ spending − payments' : '+ money in − money out'} = ${r2(opening + net).toFixed(2)}, but the statement ends at ${closing.toFixed(2)}: some transactions may be missing or misread.`);
    if (!txns.length) notes.push('No transactions found.');
    const dates = txns.map(t => t.date);
    return {
      bank: h.bank, card: h.card, last4: h.last4, periodStart: h.periodStart || dates[0] || null, periodEnd: h.periodEnd || dates[dates.length - 1] || null,
      opening, closing, moneyIn, moneyOut, txns, notes,
      confidence: !txns.length ? 'none' : checks ? 'high' : checks === null ? 'medium' : 'low'
    };
  }

  function parseStatementText(text) {
    const lines = String(text || '').split(/\r?\n/).map(l => l.replace(/\t/g, '  ').trim()).filter(Boolean);
    const h = header(lines);
    const end = h.periodEnd || h.periodStart;
    const ctx = { dayFirst: h.dayFirst, year: end ? +end.slice(0, 4) : null, endMonth: end ? +end.slice(5, 7) : null };
    const rows = rowsOf(lines, ctx).filter(r => r.amounts.length);
    return finish(h, signRows(rows, h), []);
  }

  /* ---------- CSV exports ---------- */

  function csvRows(text) {
    const out = [];
    const sep = (String(text).split(/\r?\n/)[0].match(/;/g) || []).length > (String(text).split(/\r?\n/)[0].match(/,/g) || []).length ? ';' : ',';
    let row = [], cell = '', q = false;
    const s = String(text).replace(/^﻿/, '');
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) { if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; continue; }
      if (c === '"') q = true;
      else if (c === sep) { row.push(cell.trim()); cell = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cell.trim()); if (row.some(Boolean)) out.push(row); row = []; cell = ''; }
      else cell += c;
    }
    row.push(cell.trim()); if (row.some(Boolean)) out.push(row);
    return out;
  }

  function parseStatementCsv(text, name = '') {
    const rows = csvRows(text);
    const hi = rows.findIndex(r => r.some(c => /date/i.test(c)) && r.some(c => /amount|debit|credit|withdraw|deposit|money|balance/i.test(c)));
    if (hi < 0) return finish(header([name]), [], ['No header row with a date and amounts.']);
    const head = rows[hi].map(c => c.toLowerCase());
    const col = re => head.findIndex(c => re.test(c));
    const c = {
      date: col(/date/), desc: col(/desc|detail|particular|remark|narration|merchant|transaction$|^type|note/),
      out: col(/debit|withdraw|money out|paid out|outflow|^out/), in: col(/credit|deposit|money in|paid in|inflow|^in$/),
      amt: col(/^amount|amount \(|transaction amount/), bal: col(/balance/)
    };
    const pre = rows.slice(0, hi).map(r => r.join(' '));
    const h = header(pre.concat([name]));
    const num = v => { const t = String(v || '').replace(/[₱,\s]|PHP/gi, ''); if (!t) return null; const neg = /^\(.*\)$|^-|-$/.test(t); const x = parseFloat(t.replace(/[()\-+]/g, '')); return isFinite(x) ? (neg ? -x : x) : null; };
    const ctx = { dayFirst: rows.slice(hi + 1).some(r => /^(1[3-9]|2\d|3[01])[/.-]/.test(r[c.date] || '')) };
    const txns = [];
    for (const r of rows.slice(hi + 1)) {
      const [date] = leadingDate(String(r[c.date] || '').trim(), ctx);
      if (!date) continue;
      let amount = null;
      if (c.out >= 0 || c.in >= 0) {
        const o = num(r[c.out]), i = num(r[c.in]);
        amount = (i ? Math.abs(i) : 0) - (o ? Math.abs(o) : 0);
        if (!o && !i) amount = null;
      }
      if (amount == null && c.amt >= 0) amount = num(r[c.amt]);
      if (amount == null || amount === 0) continue;
      const desc = (c.desc >= 0 ? r[c.desc] : r.filter((_, k) => ![c.date, c.out, c.in, c.amt, c.bal].includes(k)).join(' ')).replace(/\s+/g, ' ').trim() || 'Transaction';
      if (c.amt >= 0 && c.out < 0 && c.in < 0 && amount > 0 && !CREDIT_WORDS.test(desc) && rows.slice(hi + 1).every(x => (num(x[c.amt]) || 0) >= 0)) amount = -amount;   // all positive: money out unless it says otherwise
      txns.push({ date, desc, amount: r2(amount), balance: c.bal >= 0 ? num(r[c.bal]) : null });
    }
    if (txns.length >= 2 && txns[0].date > txns[txns.length - 1].date) txns.reverse();
    return finish(h, txns, []);
  }

  /* ---------- your own spending list ---------- */
  // A sheet you keep yourself (Numbers, Excel, CSV): a date, what it was, and what it cost. A category column is used
  // when it names a budget item. rows: cells as text, numbers or Dates. Returns null when it isn't such a list.
  const COST = /^(cost|amount|price|total|spent|paid|value|expense|php|₱|presyo|halaga|gastos)\b|^₱/i;
  function parseSpendingList(rows, name = '') {
    const text = c => (c == null ? '' : c instanceof Date ? c.toISOString().slice(0, 10) : String(c)).replace(/\s+/g, ' ').trim();
    const hi = rows.findIndex(r => r.some(c => /^(date|day|when|petsa)\b/i.test(text(c))) && r.some(c => COST.test(text(c))));
    if (hi < 0 || rows[hi].some(c => /balance|debit|credit|withdraw|deposit|money (in|out)/i.test(text(c)))) return null;
    const head = rows[hi].map(text), col = re => head.findIndex(h => re.test(h));
    const c = { date: col(/^(date|day|when|petsa)\b/i), cost: col(COST), item: col(/^(item|what|desc|detail|particular|name|merchant|store|shop|note|for|expense)/i), cat: col(/^(category|type|budget|group|label|tag)/i) };
    if (c.item === c.cost) c.item = -1;
    if (c.item < 0) c.item = head.findIndex((h, i) => h && ![c.date, c.cost, c.cat].includes(i));
    if (c.item < 0) return null;
    const body = rows.slice(hi + 1), dayFirst = body.some(r => /^(1[3-9]|2\d|3[01])[/.-]/.test(text(r[c.date])));
    const txns = [], notes = [];
    let last = null, skipped = 0;
    for (const r of body) {
      const item = text(r[c.item]), raw = r[c.cost];
      if (!r.some(x => text(x)) || /^(sub-?|grand )?total\b/i.test(text(r[c.date])) || /^(sub-?|grand )?total\b/i.test(item)) continue;
      const cost = typeof raw === 'number' ? raw : parseFloat(text(raw).replace(/[₱,\s]|php/gi, ''));
      const day = text(r[c.date]) ? leadingDate(text(r[c.date]), { dayFirst })[0] : last;     // an empty date: same day as the row above
      if (day) last = day;
      if (!day || !isFinite(cost) || !cost) { skipped++; continue; }
      txns.push(Object.assign({ date: day, desc: (item || 'Spending').slice(0, 120), amount: r2(-cost), balance: null }, c.cat >= 0 && text(r[c.cat]) ? { label: text(r[c.cat]).slice(0, 60) } : {}));
    }
    if (!txns.length) return null;
    if (skipped) notes.push(`${skipped} row${skipped === 1 ? '' : 's'} had no readable date or cost and ${skipped === 1 ? 'was' : 'were'} left out.`);
    const out = finish({ bank: 'Spending list', card: false, last4: '', opening: null, closing: null }, txns, notes);
    return Object.assign(out, { list: true, confidence: 'medium' });
  }

  /* ---------- a screenshot of a balance ---------- */
  // "Available balance ₱4,250.00" on an app's home screen, with no transactions. Returns null unless one amount is clearly it.
  function parseBalanceScreen(text, { today } = {}) {
    const lines = String(text || '').split(/\r?\n/).map(l => l.replace(/[#₽]\s?(?=\d)|\bB(?=\d{1,3}(?:,\d{3})*\.\d{2})/g, '₱').trim()).filter(Boolean);
    const found = [];
    lines.forEach((l, i) => {
      if (!/balance/i.test(l) || /(opening|beginning|starting|previous|minimum|maintaining|statement)\s+balance/i.test(l)) return;
      for (const near of [l, lines[i + 1] || '', lines[i + 2] || '']) { const a = amountsIn(near); if (a.length) { if (a.length === 1) found.push({ v: a[0].v, best: /available|total/i.test(l) }); break; } }
    });
    const top = found.filter(x => x.best), use = [...new Set((top.length ? top : found).map(x => x.v))];
    if (use.length !== 1) return null;
    const h = header(lines);
    return { balanceOnly: true, bank: h.bank, card: h.card, last4: h.last4, periodStart: today, periodEnd: today, opening: null, closing: use[0], moneyIn: 0, moneyOut: 0, txns: [], notes: [], confidence: 'medium' };
  }

  /* ---------- sorting the transactions ---------- */

  const TRANSFER = /\b(cash[- ]?out|cash[- ]?in|top[- ]?up|load(ed)? wallet|add money|fund transfer|own account|to (my|own)|transfer (to|from)\s+(gcash|maya|gotyme|maribank|bdo|bpi|unionbank|savings|checking)|atm withdrawal|withdrawal|withdraw|pesonet|move money|savings goal|pocket|vault|goal saving|interbank transfer to self|credit card payment|card payment|payment received|payment - thank you)\b/i;
  const norm = d => String(d || '').toLowerCase().replace(/\d+/g, ' ').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim().split(' ').slice(0, 4).join(' ');
  const days = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400000;

  function matchStatement(state, st) {
    const used = new Set();
    for (const s of state.statements || []) if (s.id !== st.id) for (const t of s.txns || []) if (t.txId) used.add(t.txId);
    const learned = new Map();   // merchant -> budget item, from earlier reviews
    for (const s of state.statements || []) for (const t of s.txns || []) if (t.status === 'added' && t.expenseId) learned.set(norm(t.desc), t.expenseId);
    for (const t of st.txns) {
      if (['added', 'skipped'].includes(t.status)) continue;   // already decided
      t.status = null; t.txId = null; t.payslipId = null;
      if (t.amount > 0) {
        const slip = (state.payslips || []).find(p => p.net && Math.abs(p.net - t.amount) <= 1 && days(p.payDate, t.date) <= 5);
        if (slip) { t.status = 'salary'; t.payslipId = slip.id; } else t.status = TRANSFER.test(t.desc) ? 'transfer' : 'income';
        continue;
      }
      const amt = -t.amount;
      const hit = (state.transactions || []).find(x => !used.has(x.id) && Math.abs((+x.amount || 0) - amt) <= 0.5 && days(x.date, t.date) <= 3);
      if (hit) { t.status = 'logged'; t.txId = hit.id; used.add(hit.id); continue; }
      if (TRANSFER.test(t.desc)) { t.status = 'transfer'; continue; }
      t.status = 'new';
      const own = t.label && (state.expenses || []).find(e => String(e.name).toLowerCase() === t.label.toLowerCase());
      t.expenseId = (own && own.id) || learned.get(norm(t.desc)) || ((FP.categorize && (FP.categorize(t.desc, state.expenses) || (t.label && FP.categorize(t.label, state.expenses)))) || {}).id || null;
    }
    return summarize(st);
  }

  function summarize(st) {
    const by = k => st.txns.filter(t => t.status === k);
    const total = xs => r2(xs.reduce((s, t) => s + Math.abs(t.amount), 0));
    const out = { logged: by('logged'), transfer: by('transfer'), income: by('income'), salary: by('salary'), fresh: by('new'), added: by('added'), skipped: by('skipped') };
    out.totals = Object.fromEntries(Object.entries(out).map(([k, v]) => [k, total(v)]));
    return out;
  }

  /* ---------- records ---------- */

  const sid = () => 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const linkKey = st => `${(st.bank || 'bank').toLowerCase()}|${st.last4 || ''}`;

  function newStatement(state, read, { source = 'upload', file = '', by = 'a' } = {}) {
    const now = new Date().toISOString();
    const st = Object.assign({ id: sid(), source, file: String(file).slice(0, 200), by, createdAt: now, updatedAt: now, accountId: null, balanceApplied: false }, read);
    st.txns = (read.txns || []).slice(0, 2000).map((t, i) => Object.assign({ id: `${st.id}-${i}` }, t));
    st.accountId = st.list ? null : ((state.statementLinks || {})[linkKey(st)]) || null;
    if (st.balanceOnly) { st.suggestId = st.accountId; st.accountId = null; }   // a photo of a balance waits for a yes
    return st;
  }

  // The same statement twice: same account, same period, same closing balance.
  const rowKey = t => `${t.date}|${String(t.desc).toLowerCase()}|${t.amount}`;
  const rowsKey = st => (st.txns || []).map(rowKey).sort().join('\n');
  const findDuplicate = (state, st) => (state.statements || []).find(x => x.id !== st.id && !!x.list === !!st.list && !!x.balanceOnly === !!st.balanceOnly && (!st.list || rowsKey(x) === rowsKey(st)) && linkKey(x) === linkKey(st) &&
    x.periodEnd === st.periodEnd && x.periodStart === st.periodStart && Math.abs((x.closing || 0) - (st.closing || 0)) < 0.01) || null;

  // The same list again with more rows in it: rows already dealt with keep their answer, so nothing is counted twice,
  // and rows still waiting in the older copy move to this one.
  function seenRows(state, st) {
    const left = new Map();
    for (const old of state.statements || []) if (old.list) for (const t of old.txns) { const k = rowKey(t); left.set(k, (left.get(k) || []).concat({ old, t })); }
    const keep = st.txns.map(t => (left.get(rowKey(t)) || []).shift() || null);
    return { apply() {
      st.txns.forEach((t, i) => {
        const was = keep[i]; if (!was) return;
        if (was.t.status === 'new') { t.status = 'new'; t.txId = null; t.expenseId = was.t.expenseId; was.old.txns = was.old.txns.filter(x => x !== was.t); was.old.updatedAt = new Date().toISOString(); }
        else if (was.t.status === 'added' || was.t.status === 'logged') { t.status = 'logged'; t.txId = was.t.txId; t.expenseId = was.t.expenseId || null; }
        else { t.status = was.t.status; t.txId = null; }
      });
      for (const old of (state.statements || []).filter(x => x.list && !x.txns.length)) removeStatement(state, old.id);
    } };
  }

  function addStatement(state, st) {
    state.statements = Array.isArray(state.statements) ? state.statements : [];
    const dup = findDuplicate(state, st);
    if (dup) return { duplicate: dup };
    const before = st.list ? seenRows(state, st) : null;
    matchStatement(state, st);
    if (before) before.apply();
    state.statements.push(st);
    state.statements.sort((a, b) => String(a.periodEnd || '').localeCompare(String(b.periodEnd || '')));
    state.updatedAt = new Date().toISOString();
    return { statement: st };
  }

  const touch = (state, st) => { st.updatedAt = new Date().toISOString(); state.updatedAt = st.updatedAt; };

  // Link the statement to a Surplus account (remembered for the next one), set the account's
  // balance to the closing balance if this is its latest statement, and save a check-in.
  function linkAccount(state, id, accountId, { newName, today } = {}) {
    const st = (state.statements || []).find(x => x.id === id);
    if (!st) return null;
    let acct = (state.accounts || []).find(a => a.id === accountId);
    if (!acct && newName) {
      acct = { id: FP.newId ? FP.newId() : 'a' + Date.now().toString(36), name: newName, kind: st.card ? 'debt' : 'cash', balance: 0, rate: st.card ? 0.36 : 0, owner: st.by === 'b' ? 'b' : 'a' };
      state.accounts.push(acct);
    }
    if (!acct) return null;
    st.accountId = acct.id;
    state.statementLinks = Object.assign({}, state.statementLinks, { [linkKey(st)]: acct.id });
    const later = (state.statements || []).some(x => x.id !== st.id && x.accountId === acct.id && String(x.periodEnd || '') > String(st.periodEnd || ''));
    let applied = false;
    if (!later && st.closing != null) {
      const was = +acct.balance || 0;
      acct.balance = r2(Math.abs(st.closing));
      st.balanceApplied = true;
      applied = { from: was, to: acct.balance };
      const month = String(st.periodEnd || today || '').slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(month) && FP.snapshotFor) {
        const sm = FP.monthSummary ? FP.monthSummary(state, month, today || st.periodEnd) : null;
        state.snapshots = (state.snapshots || []).filter(x => x.date !== month);
        state.snapshots.push(FP.snapshotFor(state, month, Object.assign({ essential: 0, lifestyle: 0, flexible: 0 }, sm && sm.count ? sm.byType : {})));
        state.snapshots.sort((x, y) => x.date.localeCompare(y.date));
      }
    }
    touch(state, st);
    return { account: acct, applied, later };
  }

  // Add reviewed transactions to spending. ids: which (default: every new one); items: id -> budget item.
  function approve(state, id, { ids = null, items = {}, by } = {}) {
    const st = (state.statements || []).find(x => x.id === id);
    if (!st) return null;
    const acct = (state.accounts || []).find(a => a.id === st.accountId);
    const who = by || (acct && acct.owner === 'b' ? 'b' : st.by === 'b' ? 'b' : 'a');
    const added = [];
    for (const t of st.txns) {
      if (t.status !== 'new' || (ids && !ids.includes(t.id))) continue;
      const expenseId = items[t.id] !== undefined ? items[t.id] : t.expenseId;
      const tx = FP.addTransaction(state, { amount: Math.abs(t.amount), expenseId: expenseId || null, note: t.desc.slice(0, 80), date: t.date, by: who, source: 'statement' });
      Object.assign(t, { status: 'added', txId: tx.id, expenseId: expenseId || null });
      added.push(tx);
    }
    touch(state, st);
    return { added, total: r2(added.reduce((s, x) => s + x.amount, 0)) };
  }

  function setStatus(state, id, txnIds, status) {
    const st = (state.statements || []).find(x => x.id === id);
    if (!st) return 0;
    let n = 0;
    for (const t of st.txns) if (txnIds.includes(t.id) && ['new', 'skipped', 'transfer'].includes(t.status)) { t.status = status; n++; }
    touch(state, st);
    return n;
  }

  function setItem(state, id, txnId, expenseId) {
    const st = (state.statements || []).find(x => x.id === id);
    const t = st && st.txns.find(x => x.id === txnId);
    if (!t) return false;
    t.expenseId = expenseId || null;
    touch(state, st);
    return true;
  }

  /* ---------- pay, from deposits ---------- */
  // Regular payroll deposits on the statements (or pay written down by hand), and the basic pay that would give that take-home. Only a suggestion,
  // and only without payslips (those say the basic pay itself). null when there's nothing to suggest.
  function payFromDeposits(state, who, { today } = {}) {
    if (!FP.buildPlan || !FP.phPayslip || ((state.profile || {}).jurisdiction || 'PH') !== 'PH') return null;
    const slips = (state.payslips || []).filter(p => p.who === who);
    if (slips.some(p => p.source !== 'note')) return null;
    const now = today || new Date().toISOString().slice(0, 10), seen = new Set(), pays = [];
    for (const st of state.statements || []) {
      const acct = (state.accounts || []).find(a => a.id === st.accountId);
      if (st.card || ((acct ? acct.owner : st.by) === 'b' ? 'b' : 'a') !== who) continue;
      for (const t of st.txns || []) {
        const k = `${t.date}|${t.amount}`;
        if (t.amount > 0 && /salary|payroll|sweldo|compensation/i.test(t.desc) && days(t.date, now) <= 100 && !seen.has(k)) { seen.add(k); pays.push(t); }
      }
    }
    // Pay written down by hand, for the months no statement covers; only from whoever paid last.
    const covered = new Set(pays.map(t => t.date.slice(0, 7))), from = p => String(p.employer || '').toLowerCase().trim();
    const last = slips[slips.length - 1];
    for (const p of slips) if (from(p) === from(last) && p.net > 0 && !covered.has(p.payDate.slice(0, 7)) && days(p.payDate, now) <= 100) pays.push({ date: p.payDate, amount: p.net });
    if (pays.length < 2) return null;
    const months = {};
    for (const t of pays) (months[t.date.slice(0, 7)] = months[t.date.slice(0, 7)] || []).push(t.amount);
    const most = Math.max(...Object.values(months).map(x => x.length));
    const full = Object.keys(months).filter(k => months[k].length === most).sort();
    const amounts = full.flatMap(k => months[k]);
    if (most > 2 || (most === 1 && full.length < 2) || Math.max(...amounts) > Math.min(...amounts) * 1.15) return null;   // not regular
    const latest = full[full.length - 1], net = r2(months[latest].reduce((s, x) => s + x, 0));
    const p = FP.buildPlan(state).person, person = who === 'b' ? FP.partnerPerson(p) : p;
    if (!['employed', 'kasambahay'].includes(person.residency || 'employed')) return null;
    const netOf = basic => FP.phPayslip(Object.assign({}, person, { salary: basic * 12 })).net;
    const current = (+person.salary || 0) / 12;
    if (current && Math.abs(netOf(current) - net) <= net * 0.01) return null;
    if (((state.payHints || {})[who] || 0) === net) return null;       // "not now" for this amount
    let lo = 0, hi = 5000000;
    for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (netOf(mid) < net) lo = mid; else hi = mid; }
    const near = Math.round(hi / 100) * 100;
    return { who, net, month: latest, times: most, each: months[latest], basic: Math.abs(near - hi) <= 5 ? near : Math.round(hi), current: r2(current) };
  }

  function removeStatement(state, id) {
    const before = (state.statements || []).length;
    state.statements = (state.statements || []).filter(x => x.id !== id);
    if (state.statements.length === before) return false;
    state.deletedTx = (state.deletedTx || []).concat(id).slice(-1000);
    state.updatedAt = new Date().toISOString();
    return true;
  }

  // Spending by budget item from a statement (added, already logged, and still to review).
  function statementSpending(state, st) {
    const byTx = new Map((state.transactions || []).map(t => [t.id, t]));
    const out = new Map();
    for (const t of st.txns) {
      if (!['added', 'logged', 'new'].includes(t.status)) continue;
      const item = t.status === 'logged' ? (byTx.get(t.txId) || {}).expenseId : t.expenseId;
      const k = item || '';
      out.set(k, r2((out.get(k) || 0) + Math.abs(t.amount)));
    }
    return [...out.entries()].map(([expenseId, amount]) => ({ expenseId: expenseId || null, name: ((state.expenses || []).find(e => e.id === expenseId) || {}).name || 'Uncategorised', amount })).sort((a, b) => b.amount - a.amount);
  }

  Object.assign(FP, {
    looksLikeStatement, parseStatementText, parseStatementCsv, matchStatement, summarizeStatement: summarize, newStatement, addStatement,
    linkStatementAccount: linkAccount, approveStatement: approve, setStatementStatus: setStatus, setStatementItem: setItem, removeStatement,
    statementSpending, statementLinkKey: linkKey, parseSpendingList, parseBalanceScreen, payFromDeposits, csvRows
  });
})(typeof globalThis.FP === 'object' ? globalThis.FP : (globalThis.FP = {}));

if (typeof module !== 'undefined') module.exports = globalThis.FP;
