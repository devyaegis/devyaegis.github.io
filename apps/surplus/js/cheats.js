/* The cheat sheet page: what to say, type or tap to get things done. Jarvis' tests check every phrase under
 * FP.CHEATS.say against its own shortcuts, so a phrase listed here always works. */
(function (FP) {
  'use strict';
  // say: [what you want, the phrase, the Jarvis tool it runs]. No tool: Jarvis' model reads it, so check the answer.
  const TOPICS = [
    { id: 'start', name: 'Start here', blocks: [
      { title: 'How to say it', steps: ['Say one thing at a time.', 'Start with the action: spent, saved, moved, income, show, graph.', 'Then the amount, what or who, and the month.'] },
      { title: 'Say this, not that', swap: [['How much will I get?', 'Take-home of 25000', 'It needs the amount'], ["Set my partner's income to 25000", "Set my partner's basic salary to 25000", 'Basic pay and take-home are different'], ['Spent 300 on lunch, 200 on coffee', 'Spent 300 on lunch', 'Then send the coffee on its own'], ['Spent 1000 on savings', 'Saved 1000 to savings', "Saving isn't spending"]] },
      { title: 'Your routine', facts: [['Every day', 'Log what you spent. Home tells you what is left for today.'], ['Every payday', 'Log your pay, then what you saved.'], ['Once a month', 'Update every balance in Track > Monitor. That draws your net worth.']] },
      { title: 'What each part is for', facts: [['Surplus', 'Your numbers and all the maths.'], ['Discord', 'Logging from your phone, receipts and reminders.'], ['Jarvis', 'Questions, forecasts and graphs, on your PC.']], note: 'They share the same numbers, so log things once.' }
    ] },
    { id: 'log', name: 'Log money', blocks: [
      { title: 'Spending', say: [['Food or eating out', 'Spent 250 on lunch', 'finance_add_expense'], ['With a description, after a comma', 'Spent 490 on eating out, donuts with friends', 'finance_add_expense'], ['On a budget item you name', 'Spent 900 on groceries, rice and eggs', 'finance_add_expense'], ['From yesterday', 'Spent 250 on lunch yesterday', 'finance_add_expense'], ['The last few entries', 'Recent spending', 'finance_recent']] },
      { title: 'Income', say: [['Pay that arrived', 'Income Jan, 15,000 from Acme', 'finance_received'], ["Your partner's pay", "My partner's income Jan, 15,000 from Acme", 'finance_received']], note: 'You can paste a whole note with several months. What is already logged is not added twice.' },
      { title: 'Good to know', tips: ['On Home and in Discord you can be shorter: "120 grab home".', 'Use the same names as your budget items.', "Spending counts against your budget. It doesn't lower an account's balance."] }
    ] },
    { id: 'save', name: 'Save and goals', blocks: [
      { title: 'Savings', say: [['Put money away', 'Saved 1000 to savings', 'finance_save'], ['Between your accounts', 'Transfer 1000 from BPI to GCash', 'finance_save'], ['On another day', 'Transfer 1000 from BPI to GCash yesterday', 'finance_save'], ['See what you moved', 'My transfers', 'finance_transfers'], ['Into MP2', 'Put 500 in MP2', 'finance_save'], ['Take money out', 'Took 500 out of savings', 'finance_save']], note: 'Say "from GCash" when it came from there, so both balances stay right.' },
      { title: 'Goals', say: [['Set a goal', 'New goal: Cebu trip 18000 by June', 'finance_save'], ['Another way to say it', 'I want to save 18000 for a laptop by December', 'finance_save'], ['Put money in it', 'Saved 500 for Cebu trip', 'finance_save'], ['See them all', 'My goals', 'finance_goals']], note: 'You are told how much a month it takes, and whether your plan can cover it.' },
      { title: 'Good to know', tips: ['The goal or account has to exist first. If the name is not found, nothing changes.', "Don't make a goal for your emergency fund: Surplus already counts your cash and savings accounts."] }
    ] },
    { id: 'check', name: 'Check', blocks: [
      { title: 'Where you stand', say: [['Spending this month', 'My spending', 'finance_summary'], ['Your budget', 'Budget items', 'finance_budget'], ['Pay and deductions', 'My income', 'finance_income'], ['Your ratios', 'Show my ratios', 'finance_deck'], ['A full check-up', 'Review my finances', 'finance_review']] },
      { title: 'What the ratios aim for', facts: [['Needs', 'At most 50% of take-home'], ['Wants', 'At most 30%'], ['Savings', 'At least 20%'], ['Housing', 'At most 30%'], ['Emergency fund', '6 months of spending']], note: 'These are common rules of thumb, not limits.' }
    ] },
    { id: 'graphs', name: 'Graphs', blocks: [
      { title: 'The live deck', say: [['Open it', 'Show my finance deck', 'finance_deck']], note: 'Present shows one slide at a time: arrow keys move, Esc closes. Print saves it as a PDF.' },
      { title: 'Any graph', say: [['Where money goes', 'Graph my spending by category as a pie', 'finance_graph'], ['Month by month', 'Graph my spending by month this year', 'finance_graph'], ['Income against spending', 'Graph my income vs spending', 'finance_graph'], ['Budget against spending', 'Graph my budget vs spending over the last 3 months', 'finance_graph'], ['Net worth', 'Graph my net worth', 'finance_graph']] },
      { title: 'Change any of them', tips: ['Type: bar, sideways, stacked, line, area, pie, ring, radar or table.', 'Time: this month, this year, or over the last 3 months.'] }
    ] },
    { id: 'plan', name: 'Plan ahead', blocks: [
      { title: 'Can I buy it?', say: [['In a month you choose', 'Can I afford a phone for 15000 in June', 'finance_afford'], ['Several plans together', 'Forecast until December 2027 with a Cebu trip 18000 in June and a phone 15000 in August', null]], note: 'Ask for the forecast with and without the trip, and compare the last running total.' },
      { title: 'Read a forecast', facts: [['Left', 'What remains that month. A minus is fine if earlier months cover it.'], ['Running total', 'What has built up. Below zero means you can\'t pay for everything on time.'], ['Starts at zero', 'Money you already have isn\'t counted.']] },
      { title: 'Test a different year', say: [['Copy your real setup', 'Start a test plan', 'finance_plan_start'], ['Change an item', 'In Test, change Groceries to 5000', 'finance_plan_change'], ['Add something once', 'In Test, add laptop 24000 in June', 'finance_plan_add'], ['Add something monthly', 'In Test, add gym 800 a month', 'finance_plan_add'], ['Take something out', 'In Test, remove Fun', 'finance_plan_remove'], ['Try another salary', 'In Test, change my salary to 30000 from July', 'finance_plan_pay'], ['Move a goal', 'In Test, move Cebu trip to August', 'finance_plan_change'], ['See the difference', 'Compare Test with my main plan', 'finance_plan_compare']], note: 'For Jarvis on your PC. Your real budget, pay and goals stay as they are.' },
      { title: 'Make the test your main plan', say: [['See what would change', 'What would change if Test was my main plan', 'finance_plan_check'], ['Switch', 'Make Test my main plan', 'finance_plan_use'], ['Go back later', 'Make Before Test my main plan', 'finance_plan_use']], note: 'For Jarvis on your PC. Your old setup is kept as "Before Test". What you logged stays.' },
      { title: 'Work something out', say: [['Take-home from a salary', 'Take-home of 25000', 'finance_tax'], ['13th month', '13th month of 25000', 'finance_13th'], ['SSS loan', 'SSS loan 20000', 'finance_loan'], ['MP2', 'MP2 500 a month for 5 years', 'finance_mp2']] },
      { title: 'Good to know', tips: ['To try a different year, say "start a test plan", not "make a plan": a plan made from scratch leaves out your normal budget, so it looks too good.', 'A forecast uses the salary in Surplus. If your pay changed, update that first.', 'Your emergency fund money is inside "Left", so a trip can delay it.'] }
    ] },
    { id: 'setup', name: 'Set up', blocks: [
      { title: 'Do this once', links: [['Your basic pay, before tax', 'Money > Income & tax', '#income'], ['What a normal month costs', 'Money > Budget', '#budget'], ['Every place that holds your money', 'Money > Accounts', '#accounts'], ['What you are saving for', 'Plan > Goals', '#goals']] },
      { title: 'Or tell Jarvis', say: [['Your basic pay', 'Set my basic salary to 25000', 'finance_set_income'], ['Add your partner', 'Add my partner Sam', 'finance_partner'], ["Your partner's basic pay", "Set my partner's basic salary to 25000", 'finance_set_income']] },
      { title: 'Which account type?', facts: [['GCash, Maya, payroll, cash', 'Cash / checking'], ['Savings for emergencies', 'Emergency / high-yield savings'], ['MP2', 'Pag-IBIG MP2'], ['Stocks, funds, UITF', 'Brokerage'], ['Credit card, loans', 'Debt. Type what you owe, without a minus']] },
      { title: 'Let Surplus read it', links: [['Payslips, statements, a screenshot of a balance', 'Track > Tools', '#tools'], ['Receipts', 'Spend > Scan receipt', '#spend'], ['Every balance, once a month', 'Track > Monitor', '#monitor']], note: 'On the PC you can also drop files into the Payslips or Statements folder next to your data.' }
    ] },
    { id: 'discord', name: 'Discord', blocks: [
      { title: 'Just type it', tips: ['"jeep 13" logs spending. One item per line, up to five.', '"saved 1000 to savings" and "new goal: Cebu trip 18000 by June" work too.', 'Post a photo of a receipt, a payslip or a statement, and it is read for you.', 'Every reply has an Undo button.'] },
      { title: 'Commands', commands: [['Log spending', '/spent'], ['Log in plain words', '/log'], ['Update balances, income or budget', '/entry'], ['This month against the plan', '/budget'], ['Add to a goal', '/goal'], ['Scan a receipt', '/receipt'], ['Read a payslip', '/payslip'], ['Read a statement', '/statement'], ['Remove your last entry', '/undo']] },
      { title: 'What it sends you', facts: [['8 AM', 'Your daily update'], ['9 PM', 'A reminder, only if you logged nothing'], ['Sunday, 7 PM', 'The week in review'], ['Payday, 9 AM', 'What to set aside'], ['Right away', 'When a budget item passes 80% or 100%']], note: 'Change the times with /setup.' }
    ] },
    { id: 'fix', name: 'Fix it', blocks: [
      { title: 'Change it', say: [['Wrong amount', 'Change 250 lunch to 300', 'finance_save'], ['Wrong budget item', 'Change 490 donuts to Groceries', 'finance_save'], ['The last thing you logged', 'Change the last entry to 300', 'finance_save'], ['An account balance', 'GCash balance is 4250', 'finance_save'], ['A budget item', 'Change Groceries budget to 6000', 'finance_save'], ['A goal: amount or month', 'Change Cebu trip goal to July', 'finance_save']] },
      { title: 'Delete it', say: [['One entry', 'Delete 250 lunch', 'finance_save'], ['The last entry', 'Delete the last entry', 'finance_save'], ['Pay you logged', 'Delete 15000 income', 'finance_save'], ['A goal', 'Delete the Cebu trip goal', 'finance_save']], note: 'If more than one entry fits, nothing is deleted and you are asked for a word more. Deleted by mistake? Use Undo in Discord, or finance undo on the PC.' },
      { title: 'Something else', facts: [['Jarvis drifts off topic', 'Type /reset in the chat, or start a new one.'], ['Pasting many lines in the terminal', 'Type /paste, paste the note, then type /end.']] },
      { title: 'In the terminal, on your PC', commands: [['Take back what Jarvis logged last', 'finance undo'], ['Check that everything works', 'ai --check'], ['See what a phrase would do', 'ai --shortcut my goals'], ['Restart Surplus', 'systemctl --user restart surplus'], ['Free the graphics card before a game', 'ai off'], ['Start Jarvis again', 'ai on'], ['A forecast without the model', 'finance forecast --to 2027-12 --planned "2027-06 18000 trip"']] }
    ] }
  ];
  const blocks = TOPICS.flatMap(t => t.blocks.map(b => Object.assign({ topic: t }, b)));
  FP.CHEATS = {
    topics: TOPICS,
    say: blocks.filter(b => b.say).map(b => [b.title, b.say.filter(r => r[2])]),
    here: blocks.flatMap(b => b.links || []),
    discord: blocks.filter(b => b.commands && b.topic.id === 'discord').flatMap(b => b.commands)
  };

  FP.cheatsView = function ({ S, esc, toast }) {
    const at = () => TOPICS.find(t => t.id === S.cheatTopic) || TOPICS[0];
    const copy = t => `<button type="button" class="cheat-copy" data-cheat="${esc(t)}"><span>${esc(t)}</span><i>Copy</i></button>`;
    const q = (...x) => `data-find="${esc(x.join(' ').toLowerCase())}"`;
    function block(t, b) {
      const key = `${t.name} ${b.title}`;
      const body = b.say ? `<ul class="cheat-say">${b.say.map(([w, p, tool]) => `<li ${q(key, w, p)}><p>${esc(w)}${tool ? '' : ' <em>Check the amounts it shows</em>'}</p>${copy(p)}</li>`).join('')}</ul>`
        : b.commands ? `<ul class="cheat-say">${b.commands.map(([w, c]) => `<li ${q(key, w, c)}><p>${esc(w)}</p>${copy(c)}</li>`).join('')}</ul>`
        : b.swap ? `<ul class="cheat-swap">${b.swap.map(([no, yes, why]) => `<li ${q(key, no, yes, why)}><p><s>${esc(no)}</s></p>${copy(yes)}<p class="small muted">${esc(why)}</p></li>`).join('')}</ul>`
        : b.facts ? `<dl class="cheat-facts">${b.facts.map(([a, c]) => `<div ${q(key, a, c)}><dt>${esc(a)}</dt><dd>${esc(c)}</dd></div>`).join('')}</dl>`
        : b.links ? `<dl class="cheat-facts">${b.links.map(([a, c, l]) => `<div ${q(key, a, c)}><dt>${esc(a)}</dt><dd><a href="${l}">${esc(c)}</a></dd></div>`).join('')}</dl>`
        : b.steps ? `<ol class="cheat-list">${b.steps.map(x => `<li ${q(key, x)}>${esc(x)}</li>`).join('')}</ol>`
        : `<ul class="cheat-list">${b.tips.map(x => `<li ${q(key, x)}>${esc(x)}</li>`).join('')}</ul>`;
      return `<section class="card cheat" data-topic="${t.id}"><h2>${esc(b.title)}</h2>${body}${b.note ? `<p class="small muted cheat-note">${esc(b.note)}</p>` : ''}</section>`;
    }
    // One topic at a time; searching looks through all of them.
    function show() {
      const box = document.getElementById('cheat-q'); if (!box) return;
      const words = box.value.toLowerCase().split(/\s+/).filter(Boolean), topic = at().id;
      let n = 0;
      document.querySelectorAll('.cheat').forEach(c => {
        let any = false;
        c.querySelectorAll('[data-find]').forEach(r => { const hit = words.every(w => r.dataset.find.includes(w)); r.hidden = !hit; if (hit) any = true; });
        c.hidden = words.length ? !any : c.dataset.topic !== topic;
        if (!c.hidden) n++;
      });
      document.querySelectorAll('[data-cheat-topic]').forEach(b => b.setAttribute('aria-pressed', String(!words.length && b.dataset.cheatTopic === topic)));
      document.getElementById('cheat-none').textContent = n ? '' : 'Nothing matches. Try one word, like "pay", "graph" or "balance".';
    }
    if (!S.cheatsBound) {
      S.cheatsBound = true;
      document.addEventListener('input', e => { if (e.target.id === 'cheat-q') show(); });
      document.addEventListener('click', e => {
        const t = e.target.closest && e.target.closest('[data-cheat-topic]');
        if (t) { S.cheatTopic = t.dataset.cheatTopic; document.getElementById('cheat-q').value = ''; show(); t.scrollIntoView({ block: 'nearest', inline: 'center' }); return; }
        const b = e.target.closest && e.target.closest('[data-cheat]'); if (!b) return;
        const label = b.querySelector('i');
        Promise.resolve().then(() => navigator.clipboard.writeText(b.dataset.cheat)).then(() => { label.textContent = 'Copied'; setTimeout(() => { label.textContent = 'Copy'; }, 1500); }, () => {
          const r = document.createRange(); r.selectNodeContents(b.querySelector('span')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); toast('Selected: copy it from here');
        });
      });
    }
    return {
      // #help/graphs opens a topic
      open(parts) { if (TOPICS.some(t => t.id === parts[0])) S.cheatTopic = parts[0]; },
      render: () => `<div class="page-head"><h1>Cheat sheet</h1><p>Tap a phrase to copy it, then change the amount and name.</p></div>
        <div class="cheat-top"><label class="sr-only" for="cheat-q">Search the cheat sheet</label><input id="cheat-q" type="search" placeholder="Search everything: pay, graph, balance" autocomplete="off">
          <div class="cheat-topics" role="group" aria-label="Topics">${TOPICS.map(t => `<button type="button" data-cheat-topic="${t.id}" aria-pressed="${t.id === at().id}">${esc(t.name)}</button>`).join('')}</div></div>
        <p id="cheat-none" class="muted" role="status"></p><div class="cheat-grid">${TOPICS.map(t => t.blocks.map(b => block(t, b)).join('')).join('')}</div>`,
      slots: {},
      charts: show
    };
  };
})(typeof globalThis.FP === 'object' ? globalThis.FP : (globalThis.FP = {}));

if (typeof module !== 'undefined') module.exports = globalThis.FP;
