/* The finance deck's figures: ratios, splits and series for one month, worked out from the state. Pure functions
 * shared by the Deck page, the bot's engine and (through it) Jarvis, so every place shows the same numbers. */
(function (FP) {
  'use strict';
  const r2 = x => Math.round((+x || 0) * 100) / 100;
  const sum = (xs, f = x => x) => r2(xs.reduce((t, x) => t + (+f(x) || 0), 0));
  const add = (mo, n) => { const [y, m] = mo.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); };
  const HOUSING = /\brent\b|mortgage|condo|housing|amorti[sz]|\bhdb\b|association|\bdues\b/i;
  const WANTS = ['lifestyle', 'flexible'];

  // Take-home that lands every month, and the yearly extras (13th month, bonuses) after tax.
  function regularPay(state) {
    const year = FP.currentPath(state).tax.takeHome || 0;
    if (((state.profile || {}).jurisdiction || 'PH') !== 'PH' || !FP.calc) return { monthly: r2(year / 12), extra: 0 };
    const monthly = sum(FP.calc.people(state), x => {
      const p = x.person;
      if (!(+p.salary > 0)) return FP.computePH(Object.assign({ residency: 'employed' }, p, { bonus: 0 })).takeHome / 12;
      const slip = FP.phPayslip(Object.assign({}, p, { bonus: 0 }));
      return slip.net + (slip.freelance ? slip.freelance.monthly - slip.freelance.setAsideMonthly : 0) + Math.max(0, +p.otherIncome || 0) / 12;
    });
    return { monthly, extra: Math.max(0, r2(year - monthly * 12)) };
  }

  const received = (state, mo) => sum((state.payslips || []).filter(p => (p.payDate || '').slice(0, 7) === mo), p => p.net);

  // Each slice keeps its budget item's place, so its colour never changes with its rank. Small ones fold into Other.
  function slices(rows, max = 7) {
    const live = rows.filter(x => x.value > 0);
    if (live.length <= max) return live;
    const keep = new Set(live.slice().sort((a, b) => b.value - a.value).slice(0, max - 1));
    const rest = live.filter(x => !keep.has(x));
    return live.filter(x => keep.has(x)).concat({ name: `Other (${rest.length})`, value: sum(rest, x => x.value), other: true });
  }

  const status = (v, goal, max) => (v == null ? null : max ? (v <= goal + 1e-9 ? 'good' : v <= goal * 1.2 ? 'warning' : 'critical') : (v >= goal - 1e-9 ? 'good' : v >= goal / 2 ? 'warning' : 'critical'));

  FP.deckData = function (state, { month, today } = {}) {
    today = today || FP.localParts().date;
    month = month || today.slice(0, 7);
    const now = today.slice(0, 7), isCurrent = month === now;
    const plan = FP.buildPlan(state), sm = FP.monthSummary(state, month, today), pay = regularPay(state), got = received(state, month);
    // Ratios need a whole month's income: what was logged for a finished month, the plan's pay while it's running.
    // With two earners, only when both logged theirs: half a household's income would skew every ratio.
    const earners = state.household && state.household.couple ? ['a', 'b'].filter(w => +((w === 'b' ? state.partner : state.income) || {}).salary > 0) : [];
    const whole = earners.every(w => (state.payslips || []).some(p => p.who === w && (p.payDate || '').startsWith(month)));
    const source = !isCurrent && got > 0 && whole ? 'logged' : pay.monthly > 0 ? 'plan' : got > 0 ? 'logged' : 'none';
    const income = source === 'logged' ? got : source === 'plan' ? pay.monthly : 0;

    const type = k => ({ budget: sum(sm.items.filter(x => x.type === k), x => x.target), spent: r2(sm.byType[k]) });
    const needs = type('essential'), wants = { budget: r2(type('lifestyle').budget + type('flexible').budget), spent: r2(type('lifestyle').spent + type('flexible').spent) };
    const house = sm.items.filter(x => HOUSING.test(x.name));
    const of = x => (income > 0 ? x / income : null);
    const b = plan.balances, monthsGoal = +(state.settings || {}).emergencyMonths || 6, monthCost = plan.monthlyProtected;
    const ratios = [];
    const ratio = (id, label, how, goal, max, planned, actual, unit = 'pct') => {
      const judged = actual == null || (isCurrent && planned != null) ? planned : actual;
      ratios.push({ id, label, how, goal, max, planned, actual, unit, judged, status: status(judged, goal, max) });
    };
    ratio('needs', 'Needs', 'Essential spending ÷ take-home', 0.5, true, of(needs.budget), of(needs.spent));
    ratio('wants', 'Wants', 'Lifestyle and flexible spending ÷ take-home', 0.3, true, of(wants.budget), of(wants.spent));
    ratio('saving', 'Savings rate', 'What is left ÷ take-home', 0.2, false, of(income - sm.target), isCurrent ? null : of(income - sm.spent));
    if (house.length) ratio('housing', 'Housing', `${house.map(x => x.name).join(', ')} ÷ take-home`, 0.3, true, of(sum(house, x => x.target)), of(sum(house, x => x.spent)));
    ratio('budget', 'Budget used', 'Spent ÷ monthly budget', 1, true, null, sm.target > 0 ? sm.spent / sm.target : null);
    // Nearly all of it gone with much of the month left isn't on track, even under 100%.
    const used = ratios[ratios.length - 1];
    if (isCurrent && used.status === 'good' && used.actual > 0.9 && sm.pace < 0.75) used.status = 'warning';
    ratio('emergency', 'Emergency fund', 'Cash ÷ one month of spending', monthsGoal, false, null, monthCost > 0 && (state.accounts || []).length ? b.cash / monthCost : null, 'months');
    if (b.assets > 0) ratio('debt', 'Debt to assets', 'What you owe ÷ what you own', 0.5, true, null, b.debt / b.assets);

    const months = Array.from({ length: 12 }, (_, i) => add(month, i - 11)).map(mo => {
      const x = mo === month ? sm : FP.monthSummary(state, mo, today);
      return { month: mo, spent: x.spent, essential: r2(x.byType.essential), lifestyle: r2(x.byType.lifestyle), flexible: r2(x.byType.flexible), income: received(state, mo) };
    });
    const first = months.findIndex(x => x.spent > 0 || x.income > 0);
    const shown = first < 0 ? [] : months.slice(Math.min(first, 9));

    const dim = FP.daysInMonth(month), lastDay = isCurrent ? +today.slice(8) : month < now ? dim : 0;
    let run = 0;
    const days = Array.from({ length: dim }, (_, i) => {
      const date = `${month}-${String(i + 1).padStart(2, '0')}`, spent = r2(sm.byDay[date]);
      run = r2(run + spent);
      return { date, spent, total: i < lastDay ? run : null, pace: r2(sm.target * (i + 1) / dim), weekday: new Date(`${date}T12:00:00Z`).getUTCDay() };
    });

    const spare = r2(income - sm.target), target = r2(monthCost * monthsGoal);
    const fund = { have: r2(b.cash), target, monthly: Math.max(0, spare), series: [], done: null };
    if (target > 0 && fund.have < target && fund.monthly > 0) {
      let have = fund.have, mo = now;
      for (let i = 0; i < 120 && have < target; i++, mo = add(mo, 1)) { have = Math.min(target, r2(have + fund.monthly)); fund.series.push({ month: mo, have }); }
      if (have >= target) fund.done = fund.series[fund.series.length - 1].month;
    }

    let total = 0;
    const forecast = income > 0 ? Array.from({ length: 12 }, (_, i) => add(now, i)).map(mo => {
      const extra = mo.endsWith('-12') && source === 'plan' ? pay.extra : 0, left = r2(income + extra - sm.target);
      total = r2(total + left);
      return { month: mo, left, total, extra };
    }) : [];

    const kinds = new Map();
    for (const a of state.accounts || []) {
      const k = FP.ACCOUNT_KINDS[a.kind] || FP.ACCOUNT_KINDS.cash;
      if (k.bucket !== 'debt' && +a.balance > 0) kinds.set(k.label, r2((kinds.get(k.label) || 0) + +a.balance));
    }
    const byId = new Map((state.expenses || []).map(e => [e.id, e.name]));
    const biggest = (state.transactions || []).filter(t => String(t.date).startsWith(month)).sort((x, y) => y.amount - x.amount).slice(0, 6)
      .map(t => ({ date: t.date, amount: r2(t.amount), name: byId.get(t.expenseId) || 'Uncategorised', note: t.note || '' }));
    const goals = FP.goalsSummary(state, plan, today).goals;
    const snaps = (state.snapshots || []).map(s => ({ month: s.date, value: r2(s.netWorth) }));

    const missing = [];
    if (source === 'none') missing.push(['Your pay', 'for the ratios and the forecast', '#income']);
    if (!(sm.target > 0)) missing.push(['Your monthly budget', 'for the budget graphs', '#budget']);
    if (!sm.count) missing.push(['Spending for this month', 'for the daily and category graphs', '#spend']);
    if (!shown.some(x => x.income > 0)) missing.push(['Income as it arrives', 'for the income graph', '#income']);
    if (!(state.accounts || []).length) missing.push(['Your account balances', 'for the emergency fund and net worth', '#accounts']);
    if (snaps.length < 2) missing.push(['Two monthly check-ins', 'for net worth over time', '#monitor']);
    if (!goals.length) missing.push(['A savings goal', 'for the goals slide', '#goals']);

    return {
      month, isCurrent, today, elapsed: sm.pace, income, source, planPay: pay.monthly, received: got, spent: sm.spent, budget: sm.target, left: r2(income - sm.spent), spare,
      count: sm.count, daysLeft: sm.daysLeft, perDayLeft: sm.perDayLeft, needs, wants, ratios, rule: { needs, wants, saving: { budget: spare, spent: r2(income - sm.spent) } },
      items: sm.items.filter(x => x.target > 0 || x.spent > 0).map(x => ({ name: x.name, type: x.type, budget: r2(x.target), spent: x.spent })),
      budgetSplit: slices(sm.items.map(x => ({ name: x.name, value: r2(x.target) }))), spentSplit: slices(sm.items.map(x => ({ name: x.name, value: x.spent }))),
      months: shown, days, fund, forecast, extra: source === 'plan' ? pay.extra : 0, assets: slices([...kinds].map(([name, value]) => ({ name, value }))), debt: r2(b.debt), netWorth: r2(b.netWorth), snaps, goals, biggest, missing
    };
  };

  // Any graph: what to measure over how many months up to the chosen one -> labels and series. `time`: the labels run over time.
  const WHAT = FP.DECK_GRAPHS = {
    item: 'Spending by budget item', type: 'Needs, lifestyle and flexible', month: 'Spending each month', typemonth: 'Spending each month by type', day: 'Spending each day', weekday: 'Spending by day of the week',
    budget: 'Budget by item', versus: 'Budget against spending', income: 'Income each month', source: 'Income by source', inout: 'Income against spending', networth: 'Net worth over time', accounts: 'What you own'
  };
  const TYPES = [['essential', 'Essential'], ['lifestyle', 'Lifestyle'], ['flexible', 'Flexible']];
  FP.deckGraph = function (state, { what = 'item', months = 1, month, today } = {}) {
    today = today || FP.localParts().date;
    month = month || today.slice(0, 7);
    if (!WHAT[what]) what = 'item';
    months = Math.max(1, Math.min(24, Math.round(+months) || 1));
    const span = Array.from({ length: months }, (_, i) => add(month, i - months + 1)), sms = span.map(mo => FP.monthSummary(state, mo, today));
    const one = (rows, extra) => Object.assign({ what, title: WHAT[what], months: span, labels: rows.map(r => r.name), series: [{ name: WHAT[what], data: rows.map(r => r.value) }] }, extra);
    const items = f => { const t = new Map(); for (const s of sms) for (const x of s.items) t.set(x.name, r2((t.get(x.name) || 0) + f(x))); return [...t].map(([name, value]) => ({ name, value })).filter(x => x.value > 0); };
    const slips = (state.payslips || []).filter(p => span.includes((p.payDate || '').slice(0, 7)));
    if (what === 'item') return one(items(x => x.spent));
    if (what === 'budget') return one(items(x => x.target));
    if (what === 'type') return one(TYPES.map(([k, name]) => ({ name, value: sum(sms, s => s.byType[k]) })));
    if (what === 'weekday') {
      const t = Array(7).fill(0);
      for (const s of sms) for (const [d, v] of Object.entries(s.byDay)) t[new Date(`${d}T12:00:00Z`).getUTCDay()] += v;
      return one(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((name, i) => ({ name, value: r2(t[i]) })));
    }
    if (what === 'day') return one(sms.flatMap(s => Array.from({ length: FP.daysInMonth(s.month) }, (_, i) => `${s.month}-${String(i + 1).padStart(2, '0')}`)).filter(d => d <= today).map(d => ({ name: d, value: r2((sms[span.indexOf(d.slice(0, 7))].byDay[d]) || 0) })), { time: 'day' });
    if (what === 'source') { const t = new Map(); for (const p of slips) t.set(p.employer || 'Not named', r2((t.get(p.employer || 'Not named') || 0) + (+p.net || 0))); return one([...t].map(([name, value]) => ({ name, value }))); }
    if (what === 'accounts') return one((state.accounts || []).filter(a => +a.balance > 0 && (FP.ACCOUNT_KINDS[a.kind] || {}).bucket !== 'debt').map(a => ({ name: a.name, value: r2(a.balance) })), { months: [] });
    if (what === 'networth') return one((state.snapshots || []).slice(-Math.max(2, months)).map(s => ({ name: s.date, value: r2(s.netWorth) })), { time: 'month', months: [] });
    const many = series => ({ what, title: WHAT[what], months: span, labels: span, time: 'month', series });
    if (what === 'typemonth') return Object.assign(many(TYPES.map(([k, name]) => ({ name, data: sms.map(s => r2(s.byType[k])) }))), { stack: true });
    if (what === 'income') return many([{ name: 'Income', data: span.map(mo => received(state, mo)) }]);
    if (what === 'inout') return many([{ name: 'Income', data: span.map(mo => received(state, mo)) }, { name: 'Spending', data: sms.map(s => s.spent) }]);
    if (what === 'versus') { const b = new Map(items(x => x.target).map(x => [x.name, x.value])), s = new Map(items(x => x.spent).map(x => [x.name, x.value])), names = [...new Set([...b.keys(), ...s.keys()])]; return { what, title: WHAT[what], months: span, labels: names, series: [{ name: 'Budget', data: names.map(n => b.get(n) || 0) }, { name: 'Spent', data: names.map(n => s.get(n) || 0) }] }; }
    return many([{ name: 'Spending', data: sms.map(s => s.spent) }]);
  };
})(typeof globalThis.FP === 'object' ? globalThis.FP : (globalThis.FP = {}));

if (typeof module !== 'undefined') module.exports = globalThis.FP;
