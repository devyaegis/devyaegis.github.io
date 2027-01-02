/* The Deck page: a finance deck that redraws itself as the numbers change. Slides scroll on the page, show one at a
 * time full screen with Present, and print one per page. Figures come from js/deck.js. h: helpers from app.js. */
(function (FP) {
  'use strict';
  FP.deckView = function (h) {
    const { S, esc, cssVar, drawChart, couple } = h;
    const D = S.deck = S.deck || { month: null, at: 0, present: false, g: { what: 'item', kind: 'bar', months: 1 }, last: null };
    const m = (x, d = 0) => (x < 0 ? '−' : '') + h.m(Math.abs(x), d);
    const pc = x => (x == null ? '–' : `${Math.round(x * 100)}%`);
    const val = (r, x) => (x == null ? '–' : r.unit === 'months' ? `${x.toFixed(1)} months` : pc(x));
    const mon = (mo, long) => new Date(`${mo}-15T12:00:00`).toLocaleDateString('en', { month: long ? 'long' : 'short', year: 'numeric' });
    const monShort = mo => new Date(`${mo}-15T12:00:00`).toLocaleDateString('en', { month: 'short' }) + (mo.endsWith('-01') ? ` '${mo.slice(2, 4)}` : '');
    const day = d => new Date(`${d}T12:00:00`).toLocaleDateString('en', { month: 'short', day: 'numeric' });
    const compact = v => (v < 0 ? '−' : '') + h.sym() + (Math.abs(v) >= 1e6 ? `${+(Math.abs(v) / 1e6).toFixed(1)}M` : Math.abs(v) >= 1000 ? `${+(Math.abs(v) / 1000).toFixed(1)}k` : Math.round(Math.abs(v)));
    const col = i => cssVar(`--d${(i % 8) + 1}`), other = () => cssVar('--d-other');
    const WORD = { good: 'On track', warning: 'Watch', critical: 'Off target' };
    const chip = s => (s ? `<span class="chip ${s}">${WORD[s]}</span>` : '');
    const box = (id, label, cls = '') => `<div class="chart-box deck-chart ${cls}"><canvas id="${id}" role="img" aria-label="${esc(label)}"></canvas></div>`;
    const key = rows => `<ul class="deck-key">${rows.map(([c, t, line]) => `<li><i class="${line || ''}" style="--c:${c}"></i>${esc(t)}</li>`).join('')}</ul>`;
    const table = (head, rows) => `<details class="deck-table"><summary>Show the numbers</summary><div class="table-wrap"><table><thead><tr>${head.map((x, i) => `<th${i ? ' class="n"' : ''}>${x}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((x, i) => `<td${i ? ' class="n"' : ''}>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;

    /* ---------- chart pieces ---------- */
    const axes = (o = {}) => ({
      x: Object.assign({ grid: { display: false }, border: { color: cssVar('--line') }, ticks: { maxRotation: 0, autoSkipPadding: 10 } }, o.x),
      y: Object.assign({ beginAtZero: true, grid: { color: cssVar('--grid') }, border: { display: false }, ticks: { callback: v => compact(v), maxTicksLimit: 6 } }, o.y)
    });
    const sideways = names => ({
      x: { beginAtZero: true, grid: { color: cssVar('--grid') }, border: { display: false }, ticks: { callback: v => compact(v), maxTicksLimit: 6 } },
      y: { grid: { display: false }, border: { color: cssVar('--line') }, ticks: { autoSkip: false, callback: (v, i) => (names[i].length > 20 ? names[i].slice(0, 19) + '…' : names[i]) } }
    });
    const tip = { callbacks: { label: c => ` ${c.dataset.label || c.label}: ${Array.isArray(c.raw) ? m(c.raw[1] - c.raw[0]) : m(c.raw)}` } };
    const opts = o => Object.assign({ interaction: { mode: 'index', intersect: false }, plugins: { legend: { display: false }, tooltip: tip } }, o);
    const bar = (label, data, c, o) => Object.assign({ type: 'bar', label, data, backgroundColor: c, borderRadius: 0, maxBarThickness: 24 }, o);
    const line = (label, data, c, o) => Object.assign({ type: 'line', label, data, borderColor: c, backgroundColor: c, borderWidth: 2, pointRadius: 0, pointHoverRadius: 5, tension: 0, spanGaps: false }, o);
    // hue: each row's place in the palette; null is the grey for Other.
    const hued = (rows, names = rows.filter(x => !x.other).map(x => x.name)) => rows.map(x => { const i = x.other ? -1 : names.indexOf(x.name); return Object.assign({ hue: i >= 0 && i < 8 ? i : null }, x); });
    const pie = (id, rows, kind = 'doughnut') => drawChart(id, { type: kind, data: { labels: rows.map(x => x.name), datasets: [{ data: rows.map(x => x.value), backgroundColor: rows.map(x => (x.hue == null ? other() : col(x.hue))), borderColor: cssVar('--surface'), borderWidth: 2 }] },
      options: { cutout: kind === 'doughnut' ? '62%' : 0, plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ` ${c.label}: ${m(c.raw)}` } } } } });
    const pieKey = rows => { const t = rows.reduce((a, x) => a + x.value, 0) || 1; return `<table class="deck-legend"><tbody>${rows.map(x => `<tr><td><i style="--c:${x.hue == null ? 'var(--d-other)' : `var(--d${x.hue + 1})`}"></i>${esc(x.name)}</td><td class="n">${m(x.value)}</td><td class="n">${pc(x.value / t)}</td></tr>`).join('')}</tbody></table>`; };

    /* ---------- slides: { id, title, sub, html, draw } ---------- */
    function slides(d) {
      const out = [], put = (id, title, sub, html, draw) => out.push({ id, title, sub, html, draw });
      const when = mon(d.month, true), base = d.source === 'logged' ? 'the income you logged' : 'your usual take-home pay';

      const over = d.items.filter(x => x.budget > 0 && x.spent > x.budget * 1.005).sort((a, b) => (b.spent - b.budget) - (a.spent - a.budget));
      const head = !d.count ? `Nothing logged in ${when} yet` : d.budget > 0 ? (d.spent > d.budget ? `You're ${m(d.spent - d.budget)} over budget in ${when}` : d.isCurrent ? `You have ${m(d.budget - d.spent)} left to spend in ${when}` : `You spent ${m(d.budget - d.spent)} less than planned in ${when}`) : `You spent ${m(d.spent)} in ${when}`;
      const off = d.ratios.filter(r => r.status === 'critical' || r.status === 'warning');
      put('summary', head, null, `<div class="deck-big"><strong>${m(d.spent)}</strong><span>spent${d.budget > 0 ? ` of ${m(d.budget)} (${pc(d.spent / d.budget)})` : ''}${d.isCurrent ? `, with ${Math.round(d.elapsed * 100)}% of the month gone` : ''}</span></div>
        <div class="kpis deck-kpis">${[
          ['Take-home', d.income > 0 ? m(d.income) : '–', d.source === 'logged' ? 'Logged this month' : d.source === 'plan' ? 'A usual month, after tax' : 'Add your pay'],
          ['Received so far', m(d.received), d.received > 0 ? 'From payslips and your notes' : 'Nothing logged yet'],
          ['Left to save', d.income > 0 && d.budget > 0 ? m(d.spare) : '–', 'Take-home minus budget'],
          d.isCurrent ? ['A day, from now', m(d.perDayLeft), `For ${d.daysLeft} day${d.daysLeft === 1 ? '' : 's'}, after bills still due`] : ['Net worth', d.netWorth ? m(d.netWorth) : '–', 'Today']
        ].map(([l, v, s]) => `<div class="kpi"><span class="label">${l}</span><span class="value">${v}</span><span class="sub">${s}</span></div>`).join('')}</div>
        <ul class="deck-points">${[
          over.length ? `<strong>${esc(over[0].name)}</strong> is the furthest over: ${m(over[0].spent)} of ${m(over[0].budget)}.` : d.count ? 'Every budget item is within its limit.' : '',
          d.income > 0 ? (off.length ? `${off.length} ratio${off.length > 1 ? 's' : ''} to look at: ${off.map(r => esc(r.label.toLowerCase())).join(', ')}.` : 'Every ratio is on target.') : '',
          d.fund.done ? `If everything left goes into it, your emergency fund is full in ${mon(d.fund.done, true)}.` : ''
        ].filter(Boolean).map(x => `<li>${x}</li>`).join('')}</ul>`);

      if (d.ratios.some(r => r.judged != null)) {
        const live = d.ratios.filter(r => r.judged != null), ok = live.filter(r => r.status === 'good').length;
        put('ratios', `${ok} of ${live.length} ratios are on target`, `Measured against ${base}. Targets are common rules of thumb, not limits.`,
          `<div class="deck-ratios">${live.map(r => {
            const top = r.unit === 'months' ? Math.max(r.goal * 1.34, r.judged) : Math.max(r.goal * 1.6, r.judged, r.actual || 0, 0.01);
            return `<div class="deck-ratio"><div class="deck-ratio-head"><h3>${r.label}</h3>${chip(r.status)}</div><strong>${val(r, r.judged)}</strong>
              <div class="deck-meter ${r.status || ''}" role="img" aria-label="${esc(`${r.label} ${val(r, r.judged)}, target ${r.max ? 'at most' : 'at least'} ${val(r, r.goal)}`)}"><i style="width:${Math.max(0, Math.min(100, r.judged / top * 100))}%"></i><b style="left:${Math.min(99.5, r.goal / top * 100)}%"></b></div>
              <p>${r.max ? 'At most' : 'At least'} ${r.unit === 'months' ? `${r.goal} months` : pc(r.goal)}${d.isCurrent && r.planned != null && r.actual != null ? ` · ${pc(r.actual)} so far` : ''}</p><p class="muted">${esc(r.how)}</p></div>`;
          }).join('')}</div>`);
      }

      if (d.income > 0 && d.budget > 0) {
        const R = [['Needs', d.rule.needs, 0.5], ['Wants', d.rule.wants, 0.3], ['Savings', d.rule.saving, 0.2]], c = d.isCurrent ? 'budget' : 'spent', share = R.map(x => x[1][c] / d.income), sv = share[2];
        put('split', sv < 0 ? `You ${d.isCurrent ? 'plan to spend' : 'spent'} ${m(-d.rule.saving[c])} more than you take home` : `You ${d.isCurrent ? 'plan to keep' : 'kept'} ${pc(sv)} of your take-home`, `${d.isCurrent ? 'Your budget' : 'What you did'} against the 50/30/20 rule: half for needs, 30% for wants, 20% saved.`,
          key([[col(0), d.isCurrent ? 'Your budget' : 'What you did'], [other(), '50/30/20 rule']]) + box('dk-split', `Share of take-home: ${R.map((x, i) => `${x[0]} ${pc(share[i])}, rule ${pc(x[2])}`).join('; ')}`) +
          table(['', d.isCurrent ? 'Your budget' : 'You', 'Share', 'Rule'], R.map((x, i) => [x[0], m(x[1][c]), pc(share[i]), pc(x[2])])),
          () => drawChart('dk-split', { type: 'bar', data: { labels: R.map(x => x[0]), datasets: [bar('You', share.map(x => x * 100), col(0), { maxBarThickness: 64 }), bar('Rule', R.map(x => x[2] * 100), other(), { maxBarThickness: 64 })] },
            options: opts({ scales: axes({ y: { ticks: { callback: v => `${v}%` } } }), plugins: { legend: { display: false }, tooltip: { callbacks: { label: t => ` ${t.dataset.label}: ${Math.round(t.raw)}%` } } } }) }));

        const e = d.items.filter(x => x.type === 'essential').reduce((a, x) => a + (d.isCurrent ? x.budget : x.spent), 0), w = d.rule.wants[c], left = d.income - e - w;
        const steps = [['Take-home', 0, d.income, col(0)], ['Needs', d.income - e, d.income, col(1)], ['Wants', d.income - e - w, d.income - e, col(3)], [left < 0 ? 'Short' : 'Left', Math.min(0, left), Math.max(0, left), left < 0 ? cssVar('--critical') : col(2)]];
        put('flow', left < 0 ? `You run ${m(-left)} short each month` : `${m(left)} is left after needs and wants`, `${d.isCurrent ? 'A month on your budget' : when}, step by step from ${base}.`,
          box('dk-flow', `Take-home ${m(d.income)}, needs ${m(e)}, wants ${m(w)}, left ${m(left)}`) + table(['', 'Amount'], [['Take-home', m(d.income)], ['Needs', m(-e)], ['Wants', m(-w)], ['Left', m(left)]]),
          () => drawChart('dk-flow', { type: 'bar', data: { labels: steps.map(x => x[0]), datasets: [bar('Amount', steps.map(x => [x[1], x[2]]), steps.map(x => x[3]), { maxBarThickness: 90, borderSkipped: false })] }, options: opts({ scales: axes() }) }));
      }

      const pies = [[d.budgetSplit, 'The plan'], [d.spentSplit, d.isCurrent ? 'Spent so far' : 'What you spent']].filter(x => x[0].length);
      const names = [...new Set(pies.flatMap(x => x[0]).filter(x => !x.other).map(x => x.name))];
      for (const p of pies) p[0] = hued(p[0], names);
      if (pies.length) {
        const r = (d.spentSplit.length && !d.isCurrent ? d.spentSplit : d.budgetSplit.length ? d.budgetSplit : d.spentSplit), t = r.reduce((a, x) => a + x.value, 0), top = r.filter(x => !x.other).sort((a, b) => b.value - a.value)[0];
        put('mix', `${esc(top.name)} takes ${pc(top.value / t)} of your ${r === d.budgetSplit ? 'budget' : 'spending'}`, null,
          `<div class="deck-two">${pies.map(([rows, name], i) => `<div><h3>${name}</h3>${box(`dk-pie${i}`, `${name}: ${rows.map(x => `${x.name} ${m(x.value)}`).join(', ')}`, 'deck-pie')}${pieKey(rows)}</div>`).join('')}</div>`,
          () => pies.forEach(([rows], i) => pie(`dk-pie${i}`, rows)));
      }

      if (d.items.length && d.budget > 0) {
        const rows = d.items.slice().sort((a, b) => Math.max(b.spent, b.budget) - Math.max(a.spent, a.budget)).slice(0, 12);
        put('items', over.length ? `${over.length} item${over.length > 1 ? 's are' : ' is'} over budget, led by ${esc(over[0].name)}` : 'Every item is within budget', `${when}, spent against budget.`,
          key([[other(), 'Budget'], [col(0), 'Spent'], [cssVar('--critical'), 'Spent, over budget']]) + box('dk-items', rows.map(x => `${x.name}: ${m(x.spent)} of ${m(x.budget)}`).join('; '), 'deck-tall') +
          table(['Item', 'Budget', 'Spent', 'Left'], rows.map(x => [esc(x.name), m(x.budget), m(x.spent), m(x.budget - x.spent)])),
          () => drawChart('dk-items', { type: 'bar', data: { labels: rows.map(x => x.name), datasets: [bar('Budget', rows.map(x => x.budget), other(), { maxBarThickness: 12 }), bar('Spent', rows.map(x => x.spent), rows.map(x => (x.budget > 0 && x.spent > x.budget * 1.005 ? cssVar('--critical') : col(0))), { maxBarThickness: 12 })] },
            options: opts({ indexAxis: 'y', scales: sideways(rows.map(x => x.name)) }) }));
      }

      if (d.count) {
        const last = d.days.filter(x => x.total != null).pop() || d.days[0], gap = last.pace - last.total;
        put('pace', d.budget > 0 ? (gap >= 0 ? `You're ${m(gap)} under an even pace` : `You're ${m(-gap)} ahead of an even pace`) : `${m(d.spent)} spent in ${when}`, 'Spending so far this month. An even pace uses the budget a little each day, so paying rent early puts you ahead of it.',
          key([[col(0), 'Spent so far']].concat(d.budget > 0 ? [[cssVar('--muted'), 'Even pace', 'dash']] : [])) + box('dk-pace', `By ${day(last.date)}: ${m(last.total)} spent, even pace ${m(last.pace)}`) +
          table(['Day', 'Spent', 'So far'], d.days.filter(x => x.spent > 0).map(x => [day(x.date), m(x.spent), m(x.total)])),
          () => drawChart('dk-pace', { type: 'line', data: { labels: d.days.map(x => +x.date.slice(8)), datasets: [line('Spent so far', d.days.map(x => x.total), col(0), { fill: true, backgroundColor: h.hexA(col(0), 0.1), pointRadius: d.days.map(x => (x === last ? 4 : 0)) })].concat(d.budget > 0 ? [line('Even pace', d.days.map(x => x.pace), cssVar('--muted'), { borderWidth: 1.5, borderDash: [6, 4] })] : []) }, options: opts({ scales: axes() }) }));

        const max = Math.max(...d.days.map(x => x.spent)), busy = d.days.find(x => x.spent === max), none = d.days.filter(x => x.total != null && !x.spent).length;
        put('calendar', `${day(busy.date)} was your biggest day: ${m(max)}`, `${none ? `${none} day${none === 1 ? '' : 's'} with no spending. ` : ''}A stronger blue means more spent.`,
          `<div class="deck-two deck-cal-row"><div class="deck-cal" role="img" aria-label="Spending by day, highest ${m(max)} on ${day(busy.date)}">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(x => `<b>${x}</b>`).join('')}${'<span></span>'.repeat(d.days[0].weekday)}${d.days.map(x => `<span class="day${x.spent && x.spent / max > 0.55 ? ' hot' : ''}${x.total == null ? ' later' : ''}" style="--w:${x.spent ? Math.round(14 + 86 * x.spent / max) : 0}%" title="${day(x.date)}: ${m(x.spent)}"><em>${+x.date.slice(8)}</em>${x.spent ? `<small>${compact(x.spent)}</small>` : ''}</span>`).join('')}</div>
          <div><h3>Biggest purchases</h3><table><tbody>${d.biggest.map(t => `<tr><td>${esc(t.note || t.name)}<br><span class="small muted">${day(t.date)}${t.note ? ` · ${esc(t.name)}` : ''}</span></td><td class="n">${m(t.amount)}</td></tr>`).join('')}</tbody></table></div></div>`);
      }

      const mo = d.months, spentMo = mo.filter(x => x.spent > 0);
      if (spentMo.length) {
        const T = [['Essential', 'essential', 0], ['Lifestyle', 'lifestyle', 1], ['Flexible', 'flexible', 2]], full = spentMo.filter(x => x.month < d.today.slice(0, 7)), avg = full.length ? full.reduce((a, x) => a + x.spent, 0) / full.length : null;
        put('trend', avg != null ? `You spend ${m(avg)} in an average month` : `${when} is your first month with spending`, avg != null ? `Across ${full.length} finished month${full.length > 1 ? 's' : ''} with spending logged.` : 'This fills in as the months go by.',
          key(T.map(x => [col(x[2]), x[0]]).concat(d.budget > 0 ? [[cssVar('--ink-2'), 'Budget now', 'dash']] : [])) + box('dk-trend', mo.map(x => `${mon(x.month)} ${m(x.spent)}`).join(', ')) +
          table(['Month', 'Essential', 'Lifestyle', 'Flexible', 'Total'], mo.map(x => [mon(x.month), m(x.essential), m(x.lifestyle), m(x.flexible), m(x.spent)])),
          () => drawChart('dk-trend', { type: 'bar', data: { labels: mo.map(x => monShort(x.month)), datasets: T.map(x => bar(x[0], mo.map(y => y[x[1]]), col(x[2]), { stack: 's', maxBarThickness: 48, borderColor: cssVar('--surface'), borderWidth: 1 })).concat(d.budget > 0 ? [line('Budget now', mo.map(() => d.budget), cssVar('--ink-2'), { borderWidth: 1.5, borderDash: [6, 4] })] : []) }, options: opts({ scales: axes({ x: { stacked: true }, y: { stacked: true } }) }) }));
      }

      if (mo.some(x => x.income > 0)) {
        const both = mo.filter(x => x.income > 0 && x.spent > 0), kept = both.reduce((a, x) => a + x.income - x.spent, 0);
        put('income', both.length ? (kept >= 0 ? `You kept ${m(kept)} over ${both.length} month${both.length > 1 ? 's' : ''}` : `You spent ${m(-kept)} more than came in over ${both.length} month${both.length > 1 ? 's' : ''}`) : `${m(mo.reduce((a, x) => a + x.income, 0))} came in`, 'Income you logged against spending, for months with both.',
          key([[col(2), 'Money in'], [col(1), 'Spending']]) + box('dk-income', mo.map(x => `${mon(x.month)}: in ${m(x.income)}, out ${m(x.spent)}`).join('; ')) + table(['Month', 'In', 'Out', 'Kept'], mo.map(x => [mon(x.month), m(x.income), m(x.spent), m(x.income - x.spent)])),
          () => drawChart('dk-income', { type: 'bar', data: { labels: mo.map(x => monShort(x.month)), datasets: [bar('Money in', mo.map(x => x.income), col(2)), bar('Spending', mo.map(x => x.spent), col(1))] }, options: opts({ scales: axes() }) }));
      }

      if (d.fund.target > 0 && (d.fund.have > 0 || d.fund.monthly > 0)) {
        const f = d.fund, full = f.have >= f.target, se = [{ month: 'Now', have: f.have }].concat(f.series);
        put('fund', full ? 'Your emergency fund is full' : f.done ? `Your emergency fund could be full in ${mon(f.done, true)}` : `Your emergency fund is ${pc(f.have / f.target)} full`, full ? `${m(f.have)} in cash against a ${m(f.target)} target.` : f.monthly > 0 ? `If all ${m(f.monthly)} left each month goes into it. Target: ${m(f.target)}.` : `Nothing is left each month to add to it. Target: ${m(f.target)}.`,
          `<div class="deck-meter big ${full ? 'good' : ''}" role="img" aria-label="${pc(f.have / f.target)} full"><i style="width:${Math.min(100, f.have / f.target * 100)}%"></i></div><p class="small">${m(f.have)} saved · ${m(Math.max(0, f.target - f.have))} to go</p>` +
          (f.series.length > 1 ? box('dk-fund', `From ${m(f.have)} now to ${m(se[se.length - 1].have)} in ${mon(se[se.length - 1].month)}`) : ''),
          f.series.length > 1 ? () => drawChart('dk-fund', { type: 'line', data: { labels: se.map(x => (x.month === 'Now' ? 'Now' : monShort(x.month))), datasets: [line('Saved', se.map(x => x.have), col(2), { fill: true, backgroundColor: h.hexA(col(2), 0.1) }), line('Target', se.map(() => f.target), cssVar('--ink-2'), { borderWidth: 1.5, borderDash: [6, 4] })] }, options: opts({ scales: axes() }) }) : null);
      }

      if (d.forecast.length && d.budget > 0) {
        const f = d.forecast, end = f[f.length - 1], dec = d.extra > 0 ? f.find(x => x.extra > 0) : null;
        put('forecast', end.total >= 0 ? `On this budget you'd have ${m(end.total)} by ${mon(end.month, true)}` : `On this budget you'd be ${m(-end.total)} short by ${mon(end.month, true)}`, `From zero today. Money you already have, planned trips and saving for goals aren't counted.${dec ? ` December includes ${m(d.extra)} of 13th month and bonuses.` : ''}`,
          box('dk-forecast', f.map(x => `${mon(x.month)} ${m(x.total)}`).join(', ')) + table(['Month', 'Left', 'Running total'], f.map(x => [mon(x.month), m(x.left), m(x.total)])),
          () => drawChart('dk-forecast', { type: 'bar', data: { labels: f.map(x => monShort(x.month)), datasets: [bar('Running total', f.map(x => x.total), f.map(x => (x.total < 0 ? cssVar('--critical') : col(0))), { maxBarThickness: 40 })] }, options: opts({ scales: axes() }) }));
      }

      if (d.goals.length) {
        const live = d.goals.filter(g => !g.done);
        put('goals', live.length ? `${live.length} goal${live.length > 1 ? 's' : ''} in progress` : 'Every goal is done', null, `<div class="deck-goals">${d.goals.slice(0, 8).map(g => `<div><div class="deck-ratio-head"><h3>${esc(g.name)}</h3><span>${pc(g.pct)}</span></div><div class="deck-meter ${g.done ? 'good' : ''}"><i style="width:${g.pct * 100}%"></i></div><p class="small muted">${m(g.saved)} of ${m(g.target)}${g.requiredMonthly && !g.done ? ` · ${m(g.requiredMonthly)} a month to arrive on time` : ''}</p></div>`).join('')}</div>`);
      }

      if (d.assets.length) {
        const own = hued(d.assets), sn = d.snaps.slice(-12), ch = sn.length > 1 ? sn[sn.length - 1].value - sn[0].value : null;
        put('worth', `Your net worth is ${m(d.netWorth)}`, ch != null ? `${ch >= 0 ? 'Up' : 'Down'} ${m(Math.abs(ch))} between your ${mon(sn[0].month)} and ${mon(sn[sn.length - 1].month)} check-ins.${d.debt ? ` You owe ${m(d.debt)}.` : ''}` : `What you own, less the ${m(d.debt)} you owe.`,
          `<div class="deck-two">${sn.length > 1 ? `<div><h3>Over time</h3>${box('dk-worth', sn.map(x => `${mon(x.month)} ${m(x.value)}`).join(', '))}</div>` : ''}<div><h3>What you own</h3>${box('dk-assets', d.assets.map(x => `${x.name} ${m(x.value)}`).join(', '), 'deck-pie')}${pieKey(own)}</div></div>`,
          () => { pie('dk-assets', own); if (sn.length > 1) drawChart('dk-worth', { type: 'line', data: { labels: sn.map(x => monShort(x.month)), datasets: [line('Net worth', sn.map(x => x.value), col(0), { pointRadius: sn.map((_, i) => (i === sn.length - 1 ? 4 : 0)) })] }, options: opts({ scales: axes({ y: { beginAtZero: false } }) }) }); });
      }
      return out;
    }

    /* ---------- make your own graph ---------- */
    const KINDS = { bar: 'Bars', hbar: 'Sideways bars', stack: 'Stacked bars', line: 'Line', area: 'Area', pie: 'Pie', doughnut: 'Ring', radar: 'Radar', table: 'Table' };
    const SPAN = { 1: 'This month', 3: '3 months', 6: '6 months', 12: '12 months', 24: '24 months' };
    function graph(d) { const g = FP.deckGraph(S.state, Object.assign({ month: d.month, today: h.today() }, D.g)); g.names = g.labels.map(x => (g.time === 'month' ? monShort(x) : g.time === 'day' ? day(x) : x)); return g; }
    // A pie needs parts of one whole; over time it can't show one, so bars are drawn and the page says so.
    const fits = g => { const k = D.g.kind; if ((k === 'pie' || k === 'doughnut') && (g.time || g.series.length > 1)) return 'bar'; if (k === 'stack' && (g.series.length < 2 || !g.stack)) return 'bar'; if (k === 'radar' && (g.labels.length < 3 || g.labels.length > 12)) return 'bar'; if ((k === 'line' || k === 'area') && !g.time) return 'bar'; return k; };
    function ownHtml(d) {
      const g = graph(d), k = fits(g), t = g.series.map(s => s.data.reduce((a, x) => a + (+x || 0), 0)), any = g.series.some(s => s.data.some(x => +x));
      const pick = (id, label, list, v) => `<div class="field"><label for="${id}">${label}</label><select id="${id}" data-deck="${id.slice(3)}">${Object.entries(list).map(([a, b]) => `<option value="${a}"${String(v) === a ? ' selected' : ''}>${esc(b)}</option>`).join('')}</select></div>`;
      const rows = g.labels.length > 31 ? null : table([''].concat(g.series.map(s => esc(s.name))), g.names.map((n, i) => [esc(n)].concat(g.series.map(s => m(s.data[i])))));
      return `<div class="deck-pick">${pick('dk-what', 'Show', FP.DECK_GRAPHS, D.g.what)}${pick('dk-kind', 'As', KINDS, D.g.kind)}${pick('dk-months', 'Over', SPAN, D.g.months)}</div>
        ${!any ? '<p class="empty-chart">Nothing to draw for that yet.</p>' : `${k !== D.g.kind ? `<p class="small muted">${KINDS[D.g.kind]} can't show this clearly, so it's drawn as bars.</p>` : ''}
          ${k === 'table' ? (rows || '<p class="small">Too many rows for a table: pick a shorter time.</p>').replace('<details class="deck-table">', '<details class="deck-table" open>') : k === 'pie' || k === 'doughnut' ? `<div class="deck-two"><div>${box('dk-own', g.names.map((n, i) => `${n} ${m(g.series[0].data[i])}`).join(', '), 'deck-pie')}</div><div>${pieKey(ownSlices(g))}</div></div>`
            : `${g.series.length > 1 ? key(g.series.map((s, i) => [col(i), s.name])) : ''}${box('dk-own', `${g.title}: ${g.series.map((s, i) => `${s.name} ${m(t[i])} in all`).join(', ')}`, k === 'hbar' ? 'deck-tall' : '')}${rows || ''}`}`}`;
    }
    const ownSlices = g => { const r = g.names.map((name, i) => ({ name, value: g.series[0].data[i] })).filter(x => x.value > 0); if (r.length <= 7) return hued(r); const keep = new Set(r.slice().sort((a, b) => b.value - a.value).slice(0, 6)); return hued(r.filter(x => keep.has(x)).concat({ name: `Other (${r.length - 6})`, value: r.filter(x => !keep.has(x)).reduce((a, x) => a + x.value, 0), other: true })); };
    function ownDraw(d) {
      const g = graph(d), k = fits(g);
      if (k === 'table') return;
      if (k === 'pie' || k === 'doughnut') return pie('dk-own', ownSlices(g), k);
      const area = k === 'area', ln = k === 'line' || area;
      const ds = g.series.map((s, i) => (k === 'radar' ? { label: s.name, data: s.data, borderColor: col(i), backgroundColor: h.hexA(col(i), 0.15), borderWidth: 2, pointBackgroundColor: col(i) } : ln ? line(s.name, s.data, col(i), area ? { fill: true, backgroundColor: h.hexA(col(i), 0.12) } : {}) : bar(s.name, s.data, col(i), Object.assign({ maxBarThickness: 40 }, k === 'stack' ? { stack: 's', borderColor: cssVar('--surface'), borderWidth: 1 } : {}))));
      drawChart('dk-own', { type: k === 'radar' ? 'radar' : ln ? 'line' : 'bar', data: { labels: g.names, datasets: ds }, options: opts(k === 'radar' ? { scales: { r: { beginAtZero: true, grid: { color: cssVar('--line') }, angleLines: { color: cssVar('--line') }, ticks: { callback: v => compact(v), backdropColor: 'transparent', maxTicksLimit: 4 } } } }
        : k === 'hbar' ? { indexAxis: 'y', scales: sideways(g.names) } : { scales: axes({ x: { stacked: k === 'stack', ticks: { maxRotation: g.time ? 0 : 40, autoSkip: !!g.time, callback(v) { const n = String(this.getLabelForValue(v)); return n.length > 16 ? n.slice(0, 15) + '…' : n; } } }, y: { stacked: k === 'stack' } }) }) });
    }

    /* ---------- the page ---------- */
    const data = () => { const now = h.today().slice(0, 7); if (D.month && D.month > now) D.month = null; return FP.deckData(S.state, { month: D.month || now, today: h.today() }); };
    const all = d => slides(d).concat({ id: 'graph', title: 'Make your own graph', sub: 'Pick what to show, how to draw it and how far back. It updates with the rest of the deck.', html: null, draw: () => ownDraw(d) });
    const stage = () => document.getElementById('deck-stage');
    function mark() {
      const el = stage(); if (!el) return;
      const list = [...el.querySelectorAll('.deck-slide')];
      D.at = Math.max(0, Math.min(list.length - 1, D.at));
      el.classList.toggle('presenting', D.present);
      list.forEach((s, i) => { s.classList.toggle('on', i === D.at); });
      const n = el.querySelector('.deck-count'); if (n) n.textContent = `${D.at + 1} of ${list.length}`;
    }
    // Charts in hidden slides have no size: give the one being shown its size back.
    const resize = () => requestAnimationFrame(() => Object.values(S.charts).forEach(c => { if (c.canvas && c.canvas.offsetParent) c.resize(); }));
    const go = n => { D.at = n; mark(); resize(); const el = stage(); if (el && D.present) el.scrollTop = 0; };
    function present(on) {
      D.present = on;
      const el = stage();
      if (on && el && el.requestFullscreen) el.requestFullscreen().catch(() => {});
      if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
      mark(); resize();
    }
    function live() {
      const el = document.getElementById('deck-live'); if (!el) return;
      const y = FP.syncState || {}, t = D.changed ? new Date(D.changed).toLocaleTimeString('en', { hour: 'numeric', minute: '2-digit', second: '2-digit' }) : null;
      el.className = `chip ${y.on && !y.error ? 'good' : y.on ? 'warning' : ''}`;
      el.textContent = y.on && !y.error ? `Live${t ? `, last change ${t}` : ''}` : y.on ? 'Reconnecting' : 'This device only';
    }

    if (!D.bound) {
      D.bound = true;
      document.addEventListener('click', e => {
        const b = e.target.closest && e.target.closest('[data-deck-do]'); if (!b) return;
        const what = b.dataset.deckDo;
        if (what === 'present') { const t = b.dataset.at; if (t) D.at = +t; present(true); }
        if (what === 'exit') present(false);
        if (what === 'next') go(D.at + 1);
        if (what === 'prev') go(D.at - 1);
        if (what === 'print') window.print();
      });
      document.addEventListener('change', e => {
        const k = e.target.dataset && e.target.dataset.deck; if (!k) return;
        if (k === 'month') { D.month = e.target.value || null; if (D.month === h.today().slice(0, 7)) D.month = null; } else D.g[k] = k === 'months' ? +e.target.value : e.target.value;
        const id = e.target.id; h.refresh(); const el = document.getElementById(id); if (el) el.focus();
      });
      document.addEventListener('keydown', e => {
        if (S.tab !== 'deck' || !D.present || /^(SELECT|INPUT|SUMMARY)$/.test(e.target.tagName)) return;
        if (['ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); go(D.at + 1); }
        if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); go(D.at - 1); }
        if (e.key === 'Escape') present(false);
      });
      document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && D.present) present(false); });
      window.addEventListener('beforeprint', resize);
      setInterval(() => { if (S.tab === 'deck') live(); }, 2000);
    }

    return {
      // #deck/ratios opens a slide; #deck/graph/item/pie/3 draws that graph.
      open(parts) {
        D.want = parts[0] || null; D.opened = Date.now(); D.present = false; if (D.want) setTimeout(() => { D.want = null; }, 2500);
        if (parts[0] === 'graph') { if (FP.DECK_GRAPHS[parts[1]]) D.g.what = parts[1]; if (KINDS[parts[2]]) D.g.kind = parts[2]; if (SPAN[parts[3]]) D.g.months = +parts[3]; }
      },
      render() {
        const now = h.today().slice(0, 7), months = Array.from({ length: 12 }, (_, i) => { const t = new Date(Date.UTC(+now.slice(0, 4), +now.slice(5) - 1 - i, 1)).toISOString().slice(0, 7); return `<option value="${t}"${(D.month || now) === t ? ' selected' : ''}>${mon(t, true)}</option>`; }).join('');
        return `<div class="page-head"><h1 data-slot="name"></h1><p>It redraws itself when you log something here, in Discord or through Jarvis.</p></div>
          <div class="deck-bar"><div class="field"><label for="dk-month">Month</label><select id="dk-month" data-deck="month">${months}</select></div><span id="deck-live" class="chip" role="status"></span><span class="grow"></span>
            <button type="button" data-deck-do="print">Print or save as PDF</button><button type="button" class="primary" data-deck-do="present" data-at="0">Present</button></div>
          <div id="deck-stage" class="deck"><div data-slot="body" class="deck-body"></div><div class="deck-nav"><button type="button" data-deck-do="prev" aria-label="Previous slide">‹</button><span class="deck-count"></span><button type="button" data-deck-do="next" aria-label="Next slide">›</button><button type="button" data-deck-do="exit">Close</button></div></div>`;
      },
      slots: {
        name: () => (S.state.isExample && !(S.state.transactions || []).length ? 'An example deck' : couple() ? 'Your money together' : 'Your money'),
        body() {
          const d = D.data = data(), list = D.list = all(d), open = [...document.querySelectorAll('.deck-slide details[open]')].map(x => x.closest('.deck-slide').id);
          D.reopen = open;
          const sig = JSON.stringify([d, D.g]); if (D.sig && D.sig !== sig) D.changed = Date.now(); D.sig = sig;
          return list.map((s, i) => `<section class="deck-slide" id="deck-${s.id}" aria-label="Slide ${i + 1}"><header><h2>${s.title}</h2>${s.sub ? `<p>${s.sub}</p>` : ''}</header><div class="deck-content">${s.id === 'graph' ? ownHtml(d) : s.html}</div><footer>${mon(d.month, true)}<span>${i + 1}</span></footer></section>`).join('') +
            (d.missing.length ? `<div class="card deck-missing"><h3>To fill in the rest</h3><ul>${d.missing.map(([a, b, l]) => `<li><a href="${l}">${a}</a> ${b}</li>`).join('')}</ul></div>` : '');
        }
      },
      charts() {
        for (const s of D.list || []) if (s.draw) s.draw();
        for (const id of D.reopen || []) { const x = document.querySelector(`#${id} details`); if (x) x.open = true; }
        // The first sync can redraw everything just after opening, so go there again until the page has settled.
        if (D.want) { const id = D.want, i = (D.list || []).findIndex(s => s.id === id); if (i >= 0) { D.at = i; setTimeout(() => { const el = document.getElementById(`deck-${id}`); if (el && D.want === id) el.scrollIntoView({ block: 'start' }); }, 60); } if (Date.now() - D.opened > 1500) D.want = null; }
        mark(); live();
      }
    };
  };
})(typeof globalThis.FP === 'object' ? globalThis.FP : (globalThis.FP = {}));
