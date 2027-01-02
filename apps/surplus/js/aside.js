/* Money put aside, in plain words: "saved 1000 to savings", "moved 500 from GCash to MP2", "took 300 out of savings".
 * Not spending: it goes to the goal or account named. Shared by the app, the Discord bot and Jarvis. */
(function (FP) {
  'use strict';
  const r2 = x => Math.round((+x || 0) * 100) / 100;
  const AMT = '(?:₱|php\\s?|p(?=\\d))?(\\d{1,3}(?:,\\d{3})+(?:\\.\\d{1,2})?|\\d+(?:\\.\\d{1,2})?)(\\s?k\\b)?(?:\\s?(?:pesos|php))?';
  const START = '^(?:i\\s+|we\\s+)?(?:just\\s+)?';
  const IN = new RegExp(`${START}(saved?|set aside|put aside|put|added?|deposited|invested|moved?|transfer(?:red)?)\\s+${AMT}\\s*(?:aside\\s+)?(?:from\\s+(?:my |our |the )?(.+?)\\s+)?(to|in|into|for|towards?)\\s+(?:my |our |the )?(.+)$`, 'i');
  const OUT = new RegExp(`${START}(?:took|take|withdrew|withdraw)\\s+${AMT}\\s+(?:out of|from)\\s+(?:my |our |the )?(.+)$`, 'i');
  // "transfer from BPI to GCash 1000": the amount last
  const LATE = new RegExp(`${START}(?:moved?|transfer(?:red)?)\\s+(?:from\\s+)?(?:my |our |the )?(.+?)\\s+(?:to|into)\\s+(?:my |our |the )?(.+?)\\s+${AMT}$`, 'i');
  const SEND = new RegExp(`${START}(?:moved?|transfer(?:red)?)\\b`, 'i');
  const POT = /^(?:savings?|ipon|emergency fund|mp2|investments?)$/i;
  const num = (n, k) => r2(parseFloat(n.replace(/,/g, '')) * (k ? 1000 : 1));
  const tidy = t => String(t || '').replace(/\s+(?:today|now)$/i, '').replace(/[\s.!]+$/, '').trim();

  // { amount, to, from } or null. "500 emergency fund" alone counts too, unless the budget has an item with that name.
  FP.parseSaving = function (text, expenses = []) {
    const t = String(text || '').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim().replace(/[.!]+$/, '');
    if (!t || t.includes('?')) return null;
    let m = t.match(LATE);
    if (m && !/^\d/.test(m[1]) && !expenses.some(e => e.name.toLowerCase() === tidy(m[2]).toLowerCase())) return { amount: num(m[3], m[4]), from: tidy(m[1]), to: tidy(m[2]), moved: true };
    m = t.match(OUT);
    if (m) return { amount: num(m[1], m[2]), from: tidy(m[3]), to: null };
    m = t.match(IN);
    if (m && !(m[5].toLowerCase() === 'for' && !/^(save|set|put aside)/i.test(m[1]))) return Object.assign({ amount: num(m[2], m[3]), from: m[4] ? tidy(m[4]) : null, to: tidy(m[6]) }, SEND.test(t) ? { moved: true } : {});
    m = t.match(new RegExp(`^(?:saved?\\s+)?${AMT}\\s+(.+)$`, 'i')) || null;
    let name = m && tidy(m[3]), amount = m && num(m[1], m[2]);
    if (!m && (m = t.match(new RegExp(`^(.+?)\\s+${AMT}$`, 'i')))) { name = tidy(m[1]); amount = num(m[2], m[3]); }
    if (!name || !(amount > 0)) return null;
    return (/^saved?\s/i.test(t) || POT.test(name)) && !expenses.some(e => e.name.toLowerCase() === name.toLowerCase()) ? { amount, to: name, from: null } : null;
  };

  /* ---------- a new goal: "new goal: Cebu trip 18000 by June", "I want to save 18000 for Cebu trip by June" ---------- */
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const MON = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?(?:,?\\s+(20\\d\\d))?';
  const WHEN = new RegExp(`\\s*,?\\s*\\b(?:by|in|before|on|until)\\s+(?:the end of\\s+|end of\\s+)?(?:${MON}|(20\\d\\d)-(\\d\\d)|(next|this) year)$`, 'i');
  const NEW = /^(?:please\s+)?(?:(?:add|set|create|make|start)\s+)?(?:(?:a|an|my|our)\s+)?(?:new\s+)?(?:savings?\s+)?goal\b(?:\s+(?:for|of|called|named))?\s*[:,–-]?\s*(.+)$/i;
  const WANT = new RegExp(`^(?:i|we)?(?:'m|'re| am| are)?\\s*(?:(?:want|need|plan|planning|going|saving)\\s+(?:to\\s+)?)?(?:save(?:\\s+up)?|up)\\s+${AMT}\\s+for\\s+(?:a |an |my |our |the )?(.+)$`, 'i');

  // { name, target, date } or { error }, or null when it isn't about a new goal.
  FP.parseGoal = function (text, { today } = {}) {
    const t = String(text || '').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim().replace(/[.!]+$/, '');
    if (!t || t.includes('?')) return null;
    const now = (today || FP.localParts().date).slice(0, 7), fresh = t.match(NEW), want = fresh ? null : t.match(WANT);
    if (!fresh && !want) return null;
    let rest = fresh ? fresh[1] : want[3], target = want ? num(want[1], want[2]) : 0, date = null;
    const w = rest.match(WHEN);
    if (w) {
      rest = rest.slice(0, w.index);
      if (w[1]) { const mo = String(MONTHS.indexOf(w[1].toLowerCase().slice(0, 3)) + 1).padStart(2, '0'); date = `${w[2] || now.slice(0, 4)}-${mo}`; if (!w[2] && date < now) date = `${+now.slice(0, 4) + 1}-${mo}`; }
      else if (w[3]) date = `${w[3]}-${w[4]}`;
      else date = `${+now.slice(0, 4) + (/next/i.test(w[5]) ? 1 : 0)}-12`;
      if (date < now || +date.slice(5) < 1 || +date.slice(5) > 12) return { error: 'That month has already passed. Pick a later one.' };
    } else if (want && /^save\s/i.test(t)) return null;                     // "save 500 for Cebu trip": money put in, not a new goal
    if (fresh) {
      // "iPhone 17 60,000": the price is the last number that could be one.
      const found = [...rest.matchAll(new RegExp(`(^|\\s)${AMT}(?=\\s|$|,)`, 'gi'))].filter(x => num(x[2], x[3]) >= 100 || /₱|,/.test(x[0])), x = found[found.length - 1];
      if (!x) return { error: `Say how much it costs too, like "new goal: ${tidy(rest) || 'Cebu trip'} 18000 by June".` };
      target = num(x[2], x[3]); rest = `${rest.slice(0, x.index)} ${rest.slice(x.index + x[0].length)}`;
    }
    const name = tidy(rest.replace(/\s+/g, ' ').replace(/^[\s,:;–-]+|[\s,:;–-]+$/g, '').replace(/^(?:for|of|to buy|a|an|my|our|the)\s+/i, '').replace(/\s+(?:for|of|at|worth|costs?)$/i, '')).slice(0, 60);
    if (!name) return { error: 'Give the goal a name, like "new goal: Cebu trip 18000 by June".' };
    return { name: /^[a-z]+[A-Z]/.test(name) ? name : name[0].toUpperCase() + name.slice(1), target, date };
  };

  FP.newGoalFrom = function (state, g, { by = 'a', today } = {}) {
    if (g.error) return g;
    if (!(g.target > 0) || g.target > 1e9) return { error: 'Give an amount above zero.' };
    if ((state.goals || []).some(x => x.name.toLowerCase() === g.name.toLowerCase())) return { error: `There's already a goal called "${g.name}". Change it on the Goals page.` };
    if (/^emergency (?:fund|savings?)$/i.test(g.name)) return { error: 'Surplus already tracks your emergency fund from your account balances, so a goal would set the money aside twice. Say "saved 1000 to emergency fund" instead.' };
    const x = FP.addGoal(state, { name: g.name, target: r2(g.target), date: g.date, owner: 'joint' });
    const st = FP.goalsSummary(state, FP.buildPlan(state), today).goals.find(y => y.id === x.id);
    return { newGoal: { id: x.id, name: x.name, target: x.target, date: g.date, monthly: st ? st.requiredMonthly : 0, months: st ? st.monthsLeft : null, funded: st ? st.fundedMonthly : 0, onTrack: !!(st && st.onTrack) }, undo: { goal: x.id }, milestones: [] };
  };

  // "... yesterday", "... on Jan 5": the day it happened, and the sentence without it.
  function whenOf(text, today) {
    const t = String(text || '').trim().replace(/[.!]+$/, '');
    let m = t.match(/\s+(yesterday|today)$/i);
    if (m) return { text: t.slice(0, m.index), date: /yes/i.test(m[1]) ? FP.shiftDate(today, -1) : today };
    m = t.match(/\s+on\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:,?\s+(20\d\d))?$/i);
    if (!m) return { text: t, date: today };
    const md = `${String(MONTHS.indexOf(m[1].toLowerCase()) + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}`;
    let date = `${m[3] || today.slice(0, 4)}-${md}`;
    if (!m[3] && date > today) date = `${+today.slice(0, 4) - 1}-${md}`;
    const real = new Date(`${date}T12:00:00Z`);
    return { text: t.slice(0, m.index), date, error: isNaN(real) || real.toISOString().slice(0, 10) !== date ? 'That date doesn\'t exist. Nothing was changed.' : date > today ? 'That day hasn\'t come yet. Nothing was changed.' : null };
  }

  // Any sentence about saving: a new goal, or money put aside. null when it's neither.
  FP.savingWords = function (state, text, opts = {}) {
    const g = FP.parseGoal(text, { today: opts.date });
    if (g) return FP.newGoalFrom(state, g, { by: opts.by, today: opts.date });
    const when = whenOf(text, opts.date || FP.localParts().date), sv = FP.parseSaving(when.text, state.expenses);
    return sv ? when.error ? { error: when.error } : FP.putAside(state, sv, Object.assign({}, opts, { date: when.date })) : null;
  };

  // The goal or account a name means: the exact name first, then part of it, then what the word stands for.
  function place(state, text, goalsToo) {
    const q = String(text || '').toLowerCase().replace(/\s+(?:goal|account)$/, '').trim();
    if (!q) return {};
    const goals = goalsToo ? state.goals || [] : [], accts = (state.accounts || []).filter(a => a.kind !== 'debt'), name = x => x.name.toLowerCase();
    const only = xs => (xs.length === 1 ? xs[0] : null);
    let goal = goals.find(g => name(g) === q), account = accts.find(a => name(a) === q);
    if (goal || account) return { goal, account };
    const near = x => name(x).includes(q) || (name(x).length > 3 && q.includes(name(x)));
    goal = only(goals.filter(near)); account = only(accts.filter(near));
    if (goal || account) return goal ? { goal } : { account };
    const kind = /emergency|savings?|ipon/.test(q) ? 'emergency' : /mp2/.test(q) ? 'mp2' : /invest/.test(q) ? 'brokerage' : /^(cash|wallet)$/.test(q) ? 'cash' : null;
    return { account: kind ? only(accts.filter(a => a.kind === kind)) : null };
  }

  const names = (state, goalsToo) => (goalsToo ? (state.goals || []).map(g => g.name) : []).concat((state.accounts || []).filter(a => a.kind !== 'debt').map(a => a.name));

  /** Changes the state. -> { amount, goal, account, from, undo } or { error }, in which case nothing changed. */
  FP.putAside = function (state, { amount, to, from, moved }, { by = 'a', date, source = 'app' } = {}) {
    amount = r2(amount);
    if (!(amount > 0) || amount > 1e8) return { error: 'Give an amount above zero.' };
    const missing = (t, goalsToo) => { const l = names(state, goalsToo); return { error: `There's no ${goalsToo ? 'goal or account' : 'account'} called "${t}".${l.length ? ` You have: ${l.join(', ')}.` : ''} Add it in Surplus first, then say it again.${moved && goalsToo ? ` If you paid someone else, log it as spending instead: ${amount} ${t}.` : ''}` }; };
    const a = to ? place(state, to, true) : {}, b = from ? place(state, from, !to) : {};
    if (to && !a.goal && !a.account) return missing(to, true);
    if (from && !b.goal && !b.account) return missing(from, !to);
    if (a.account && a.account === b.account) return { error: 'Both of those are the same account.' };
    if (b.account && r2(b.account.balance) < amount) return { error: `${b.account.name} only has ₱${r2(b.account.balance).toLocaleString('en')} in Surplus. Update its balance first if that's out of date.` };
    if (b.goal && FP.savedFor(state, b.goal) < amount) return { error: `${b.goal.name} only has ₱${FP.savedFor(state, b.goal).toLocaleString('en')} saved.` };
    const undo = { goalTx: [], moves: [] }, out = { amount, undo, milestones: [] };
    const move = (acct, d) => { acct.balance = r2((+acct.balance || 0) + d); undo.moves.push([acct.id, d]); return { name: acct.name, now: acct.balance }; };
    const goal = (g, d) => { const r = FP.addToGoal(state, g.id, d, { by, date, source }); undo.goalTx.push(r.tx.id); if (d > 0) out.milestones = r.milestones; return { id: g.id, name: g.name, now: r.after, target: +g.target || 0 }; };
    if (a.goal) out.goal = goal(a.goal, amount);
    if (a.account) out.account = move(a.account, amount);
    if (b.goal) out.fromGoal = goal(b.goal, -amount);
    if (b.account) out.from = move(b.account, -amount);
    // the history on the Accounts page; names are kept as they were, in case an account is renamed or removed
    const now = new Date().toISOString(), side = (g, x) => (g ? { name: g.name, goal: g.id } : x ? { name: x.name, account: x.id } : null);
    const row = { id: `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, date: date || FP.localParts().date, amount, from: side(b.goal, b.account), to: side(a.goal, a.account), by, source, goalTx: undo.goalTx.slice(), moves: undo.moves.slice(), createdAt: now };
    state.transfers = (state.transfers || []).concat(row);
    undo.transfer = row.id; out.date = row.date; out.moved = !!(moved && row.from && row.to);
    state.updatedAt = now;
    return out;
  };

  FP.undoAside = function (state, undo) {
    const ids = new Set(undo.goalTx || []), had = (state.goalTx || []).some(t => ids.has(t.id));
    let done = false;
    if (undo.goal && (state.goals || []).some(g => g.id === undo.goal)) { FP.removeGoal(state, undo.goal); done = true; }
    if (had) { state.goalTx = state.goalTx.filter(t => !ids.has(t.id)); state.deletedTx = (state.deletedTx || []).concat([...ids]).slice(-1000); done = true; }
    for (const [id, d] of undo.moves || []) { const x = (state.accounts || []).find(a => a.id === id); if (x) { x.balance = Math.max(0, r2((+x.balance || 0) - d)); done = true; } }
    if (undo.transfer && (state.transfers || []).some(t => t.id === undo.transfer)) {
      state.transfers = state.transfers.filter(t => t.id !== undo.transfer);
      state.deletedTx = (state.deletedTx || []).concat(undo.transfer).slice(-1000); done = true;
    }
    if (done) state.updatedAt = new Date().toISOString();
    return done;
  };

  // Money moved, newest first. Undoing one puts the money back where it came from.
  FP.transfersOf = state => (state.transfers || []).slice().sort((a, b) => (b.date + (b.createdAt || '')).localeCompare(a.date + (a.createdAt || '')));
  FP.undoTransfer = function (state, id) {
    const t = (state.transfers || []).find(x => x.id === id);
    if (!t) return { error: 'That move is already gone.' };
    const short = (t.moves || []).map(([i, d]) => [(state.accounts || []).find(a => a.id === i), d]).find(([a, d]) => a && d > 0 && r2(a.balance) < d);
    if (short) return { error: `${short[0].name} no longer has that much, so it can't be moved back. Nothing was changed.` };
    return { ok: undoAny(state, { goalTx: t.goalTx, moves: t.moves, transfer: id }) };
  };
  const undoAny = FP.undoAside;

  // "Saved ₱1,000 to Savings (now ₱35,000), from GCash (now ₱5,000)."
  FP.asideText = function (r, m) {
    if (r.newGoal) {
      const g = r.newGoal, when = g.date ? new Date(`${g.date}-15T12:00:00`).toLocaleDateString('en', { month: 'long', year: 'numeric' }) : '';
      return `New goal: ${g.name}, ${m(g.target)}${when ? ` by ${when}. That's ${m(Math.ceil(g.monthly))} a month for ${g.months} month${g.months === 1 ? '' : 's'}${g.onTrack ? ', and your plan can cover it' : `. Your plan can only put ${m(Math.floor(g.funded))} a month toward it, so pick a later month or a smaller amount`}` : '. Add a month to see how much to save, like "by June"'}.`;
    }
    const now = x => `${x.name} (now ${m(x.now)}${x.target ? ` of ${m(x.target)}` : ''})`, to = [r.goal, r.account && r.goal ? { name: `the ${r.account.name} account`, now: r.account.now } : r.account].filter(Boolean), from = [r.fromGoal, r.from].filter(Boolean);
    if (r.moved) return `Moved ${m(r.amount)} from ${from.map(now).join(' and ')} to ${to.map(now).join(' and ')}. Not counted as spending.`;
    return to.length ? `Saved ${m(r.amount)} to ${to.map(now).join(' and ')}${from.length ? `, from ${from.map(now).join(' and ')}` : ''}. Not counted as spending.` : `Took ${m(r.amount)} out of ${from.map(now).join(' and ')}. Log what you buy with it as spending.`;
  };
})(typeof globalThis.FP === 'object' ? globalThis.FP : (globalThis.FP = {}));

if (typeof module !== 'undefined') module.exports = globalThis.FP;
