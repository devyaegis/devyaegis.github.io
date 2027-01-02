/* Changing and deleting in plain words: "change 250 lunch to 300", "delete 490 donuts", "GCash is 4250", "change Groceries
 * budget to 6000", "change Cebu trip goal to July", "delete the Cebu trip goal". Shared by the app, the Discord bot and Jarvis.
 * Nothing changes unless exactly one thing fits, and every change can be undone. */
(function (FP) {
  'use strict';
  const r2 = x => Math.round((+x || 0) * 100) / 100;
  const AMT = '(?:₱|php\\s?|p(?=\\d))?(\\d{1,3}(?:,\\d{3})+(?:\\.\\d{1,2})?|\\d+(?:\\.\\d{1,2})?)(\\s?k\\b)?(?:\\s?(?:pesos|php))?';
  const num = (n, k) => r2(parseFloat(n.replace(/,/g, '')) * (k ? 1000 : 1));
  const LAST = '(?:last|latest)(?:\\s+(?:one|entry|spending|expense|purchase|thing))?';
  const rx = s => new RegExp(s, 'i');
  const VERB = '(?:change|edit|correct|fix|update|move|set|make)', THE = '(?:(?:the|my|our|that)\\s+)?';
  const DEL = rx(`^(?:delete|remove|cancel|erase)\\s+${THE}(.+)$`), TO = rx(`^${VERB}\\s+${THE}(.+?)\\s+(?:to|as|into)\\s+(?:be\\s+)?(.+)$`);
  const IS = rx(`^${THE}(.+?)(?:\\s+(?:balance|account))?\\s+(?:is|has|=)\\s+(?:now\\s+)?(?:at\\s+)?${AMT}$`), HAVE = rx(`^(?:i|we)(?:\\s+now)?\\s+have\\s+${AMT}\\s+(?:in|on)\\s+(?:my |our |the )?(.+)$`);
  const amountOnly = t => { const m = String(t).trim().match(rx(`^${AMT}$`)); return m ? num(m[1], m[2]) : null; };
  const same = (x, q) => x.name.toLowerCase() === q.toLowerCase().trim();
  const one = (list, q) => { const e = list.filter(x => same(x, q)); if (e.length) return e[0]; const l = q.toLowerCase().trim(), n = l.length > 2 ? list.filter(x => x.name.toLowerCase().includes(l)) : []; return n.length === 1 ? n[0] : null; };

  // The entry meant by "last entry", "250 lunch" or "lunch 250", within the last three months. { tx } or { error } or null.
  function entry(state, words, today) {
    const all = (state.transactions || []).slice().sort((a, b) => (b.createdAt || b.date).localeCompare(a.createdAt || a.date));
    if (rx(`^${LAST}$`).test(words)) return all.length ? { tx: all[0] } : { error: 'Nothing is logged yet.' };
    const m = words.match(rx(`^${AMT}(?:\\s+(?:on|for|from)?\\s*(.+))?$`)) || null, n = m ? null : words.match(rx(`^(.+?)\\s+${AMT}$`));
    if (!m && !n) return null;
    const amount = m ? num(m[1], m[2]) : num(n[2], n[3]), day = / ?\b(yesterday|today)\b/i, said = String((m ? m[3] : n[1]) || ''), when = said.match(day);
    const text = said.replace(day, '').replace(/^(?:on|for)\s+/i, '').toLowerCase().trim(), from = FP.shiftDate(today, -92), date = when ? (/yes/i.test(when[1]) ? FP.shiftDate(today, -1) : today) : null;
    const item = t => ((state.expenses || []).find(e => e.id === t.expenseId) || {}).name || '';
    const fits = all.filter(t => Math.abs(t.amount - amount) < 0.005 && t.date >= from && (!date || t.date === date) && (!text || text.split(/\s+/).every(w => `${t.note || ''} ${item(t)}`.toLowerCase().includes(w))));
    if (!fits.length) return { error: `I can't find ${money(amount)}${text ? ` for "${text}"` : ''} in the last three months. Nothing was changed.` };
    if (fits.length > 1 && !(fits.every(t => t.date === fits[0].date && t.expenseId === fits[0].expenseId && t.note === fits[0].note))) {
      return { error: `More than one fits: ${fits.slice(0, 4).map(t => `${money(t.amount)} ${t.note || item(t)} on ${t.date}`).join('; ')}. Add a word or "yesterday" so only one does.` };
    }
    return { tx: fits[0] };
  }
  const money = x => `₱${(+x).toLocaleString('en', { maximumFractionDigits: 2 })}`;
  const MONTH = /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?(?:\s+(20\d\d))?$/i;
  function monthOf(t, now) {
    const m = t.trim().match(MONTH); if (!m) return null;
    const mo = String(['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(m[1].toLowerCase()) + 1).padStart(2, '0');
    const d = `${m[2] || now.slice(0, 4)}-${mo}`;
    return !m[2] && d < now ? `${+now.slice(0, 4) + 1}-${mo}` : d;
  }

  /** null when it isn't about changing something; { error } when nothing was changed; else { text, undo }. */
  FP.fixWords = function (state, input, { date } = {}) {
    const t = String(input || '').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim().replace(/[.!]+$/, ''), today = date || FP.localParts().date, now = today.slice(0, 7);
    if (!t || t.includes('?') || /\bto-?dos?\b|\btasks?\b|\breminders?\b|\bcalendar\b|\bevents?\b/i.test(t)) return null;
    const accts = state.accounts || [], goals = state.goals || [], items = state.expenses || [], itemName = id => (items.find(e => e.id === id) || {}).name || 'Uncategorised';
    const done = (text, undo) => { state.updatedAt = new Date().toISOString(); return { text, undo }; };
    const setTx = (x, now2, text) => { const was = {}; for (const k of Object.keys(now2)) was[k] = x[k] === undefined ? null : x[k]; Object.assign(x, now2, { updatedAt: new Date().toISOString() }); return done(text, { set: ['transactions', x.id, was] }); };
    const field = (list, x, f, v, text) => { const was = { [f]: x[f] === undefined ? null : x[f] }; x[f] = v; return done(text, { set: [list, x.id, was] }); };

    let m = t.match(DEL);
    if (m) {
      const g = m[1].match(/^(.+?)\s+goal$/i);
      if (g) {
        const x = one(goals, g[1]); if (!x) return { error: `There's no goal called "${g[1]}".${goals.length ? ` You have: ${goals.map(y => y.name).join(', ')}.` : ''}` };
        const tx = (state.goalTx || []).filter(y => y.goalId === x.id), copy = JSON.parse(JSON.stringify({ goal: x, tx }));
        FP.removeGoal(state, x.id);
        return done(`Deleted the goal ${x.name}.`, { goalBack: copy });
      }
      const pay = m[1].match(rx(`^${AMT}\\s+(?:of\\s+)?(?:income|pay|salary)(?:\\s+(?:from\\s+)?(.+))?$`));
      if (pay) {
        const amount = num(pay[1], pay[2]), from = (pay[3] || '').toLowerCase(), fits = (state.payslips || []).filter(p => Math.abs((p.net || 0) - amount) < 0.005 && (!from || `${p.employer || ''} ${p.payDate}`.toLowerCase().includes(from)));
        if (!fits.length) return { error: `I can't find ${money(amount)} of income. Nothing was changed.` };
        if (fits.length > 1) return { error: `More than one fits: ${fits.slice(0, 4).map(p => `${money(p.net)} from ${p.employer || 'income'}, ${p.payDate.slice(0, 7)}`).join('; ')}. Add the month, like "delete ${amount} income ${fits[0].payDate.slice(0, 7)}".` };
        const copy = Object.assign({}, fits[0]);
        FP.removePayslip(state, copy.id);
        return done(`Deleted ${money(copy.net)} of income from ${copy.employer || 'income'} (${copy.payDate.slice(0, 7)}).`, { payBack: copy });
      }
      const e = entry(state, m[1], today); if (!e) return null; if (e.error) return e;
      const copy = Object.assign({}, e.tx);
      FP.removeTransaction(state, e.tx.id);
      return done(`Deleted ${money(copy.amount)} ${copy.note || itemName(copy.expenseId)} from ${itemName(copy.expenseId)} (${copy.date}).`, { txBack: copy });
    }
    m = t.match(TO);
    if (m) {
      const [what, to] = [m[1], m[2]], amount = amountOnly(to), kind = what.match(/^(.+?)\s+(budget|goal|balance|account)$/i);
      if (kind) {
        const k = kind[2].toLowerCase();
        if (k === 'budget') {
          const x = one(items, kind[1]); if (amount == null) return null;
          if (!x) return { error: `There's no budget item called "${kind[1]}". You have: ${items.map(y => y.name).join(', ')}.` };
          const was = +x.monthly || 0; return field('expenses', x, 'monthly', amount, `${x.name} budget is now ${money(amount)} a month (was ${money(was)}).`);
        }
        if (k === 'goal') {
          const x = one(goals, kind[1]); if (!x) return { error: `There's no goal called "${kind[1]}".${goals.length ? ` You have: ${goals.map(y => y.name).join(', ')}.` : ''}` };
          const mo = monthOf(to.replace(/^by\s+/i, ''), now);
          if (amount > 0) return field('goals', x, 'target', amount, `${x.name} is now a ${money(amount)} goal (was ${money(x.target)}).`);
          if (mo) return mo < now ? { error: 'That month has already passed.' } : field('goals', x, 'date', mo, `${x.name} is now due in ${new Date(`${mo}-15T12:00:00`).toLocaleDateString('en', { month: 'long', year: 'numeric' })}.`);
          return null;
        }
        if (amount == null) return null;
        const x = one(accts, kind[1]); if (!x) return { error: `There's no account called "${kind[1]}".${accts.length ? ` You have: ${accts.map(y => y.name).join(', ')}.` : ''}` };
        return field('accounts', x, 'balance', amount, `${x.name} is now ${money(amount)} (was ${money(x.balance)}).`);
      }
      const e = entry(state, what, today);
      if (e) {
        if (e.error) return e;
        const label = e.tx.note || itemName(e.tx.expenseId);
        if (amount != null) return amount > 0 ? setTx(e.tx, { amount }, `Changed ${label} from ${money(e.tx.amount)} to ${money(amount)}.`) : { error: 'Give an amount above zero.' };
        if (/^(yesterday|today)$/i.test(to)) { const d = /yes/i.test(to) ? FP.shiftDate(today, -1) : today; return setTx(e.tx, { date: d }, `Moved ${money(e.tx.amount)} ${label} to ${d}.`); }
        const x = one(items, to.replace(/^(?:the|my)\s+/i, '')); if (!x) return { error: `There's no budget item called "${to}". You have: ${items.map(y => y.name).join(', ')}.` };
        return setTx(e.tx, { expenseId: x.id }, `Moved ${money(e.tx.amount)} ${label} to ${x.name}.`);
      }
      const x = amount == null ? null : accts.find(y => same(y, what));
      return x ? field('accounts', x, 'balance', amount, `${x.name} is now ${money(amount)} (was ${money(x.balance)}).`) : null;
    }
    m = t.match(IS); const h = m ? null : t.match(HAVE);
    if (m || h) {
      const name = m ? m[1] : h[3], amount = m ? num(m[2], m[3]) : num(h[1], h[2]), x = accts.find(y => same(y, name)) || (h || /balance|account/i.test(t) ? one(accts, name) : null);
      if (!x) return h || /\bbalance\b/i.test(t) ? { error: `There's no account called "${name}".${accts.length ? ` You have: ${accts.map(y => y.name).join(', ')}.` : ''} Add it on the Accounts page first.` } : null;
      return field('accounts', x, 'balance', amount, `${x.name} is now ${money(amount)} (was ${money(x.balance)}).`);
    }
    return null;
  };

  FP.undoFix = function (state, u) {
    let ok = false;
    if (u.set) { const [list, id, was] = u.set, x = (state[list] || []).find(y => y.id === id); if (x) { Object.assign(x, was); if (list === 'transactions') x.updatedAt = new Date().toISOString(); ok = true; } }
    // A deleted id stays deleted on every device, so what comes back gets a new one.
    if (u.txBack) { const t = Object.assign({}, u.txBack); delete t.id; FP.addTransaction(state, t); ok = true; }
    if (u.payBack) { state.payslips = (state.payslips || []).concat(Object.assign({}, u.payBack, { id: `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}` })); ok = true; }
    if (u.goalBack) { const g = FP.addGoal(state, (({ id, ...rest }) => rest)(u.goalBack.goal)); for (const x of u.goalBack.tx) FP.addToGoal(state, g.id, x.amount, { by: x.by, date: x.date, source: x.source }); ok = true; }
    if (ok) state.updatedAt = new Date().toISOString();
    return ok;
  };

  // Everything Surplus does from one sentence apart from logging spending: changes first, then goals and savings.
  const saving = FP.savingWords, undoSaving = FP.undoAside, saveText = FP.asideText;
  // Test plans live in Jarvis. "In Test, change Groceries to 5000" must never be logged here as spending.
  const TEST = /^in (?:the |my )?(?:[\w' -]+ )?(?:plan|test)\b.{0,20}?,? (?:add|change|set|make|move|remove|drop|delete) |^(?:start|make|create|set up) (?:a |my )?(?:new )?test (?:plan|year|budget|profile)\b|^(?:make|set|use) .+ my (?:main|real) (?:plan|setup|budget|one)\b|^compare .+ my (?:main|real) plan\b/i;
  // "move 1000 from BPI to GCash" is money between accounts; "move 490 donuts to Groceries" corrects an entry
  const isMove = (state, text) => {
    const p = /^(?:i\s+|we\s+)?(?:just\s+)?(?:move|transfer)\b/i.test(String(text || '').trim()) && FP.parseSaving(text, state.expenses);
    return !!(p && p.to && (p.from || !(state.expenses || []).some(e => same(e, p.to))));
  };
  FP.savingWords = (state, text, opts = {}) => (TEST.test(String(text || '').trim()) ? { error: 'Test plans are changed in Jarvis, on your PC. Say it there. Nothing was logged here.' } : null) || (isMove(state, text) ? saving(state, text, opts) : null) || FP.fixWords(state, text, opts) || saving(state, text, opts);
  FP.undoAside = (state, u) => (u.set || u.txBack || u.payBack || u.goalBack ? FP.undoFix(state, u) : undoSaving(state, u));
  FP.asideText = (r, m) => r.text || saveText(r, m);
})(typeof globalThis.FP === 'object' ? globalThis.FP : (globalThis.FP = {}));

if (typeof module !== 'undefined') module.exports = globalThis.FP;
