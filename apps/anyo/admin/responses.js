import { h, api, oops, iconBtn, plural } from './lib.js';
import { OTHER, TYPES, display, isEmpty, isQuestion } from '../core.js';

const when = t => new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const show = v => isEmpty(v) ? h('span.quiet', 'No answer') : v?.id && v?.name ? h('a', { href: `/api/files/${v.id}` }, v.name) : /^https?:\/\//i.test(v) ? h('a', { href: v, target: '_blank', rel: 'noopener noreferrer' }, v) : display(v);

export async function responsesView(host, { id, doc }) {
  let list = await api('GET', `/forms/${id}/responses`), mode = 'summary', at = 0;
  const cols = () => { const c = doc().blocks.filter(isQuestion).map(b => ({ ...b })), seen = new Set(c.map(x => x.id)); for (const r of list) for (const [qid, q] of Object.entries(r.asked)) if (!seen.has(qid)) { seen.add(qid); c.push({ id: qid, ...q, gone: true }); } return c; };
  const name = c => [c.title || 'Untitled question', c.gone && h('span.quiet', ' (deleted question)')];

  function chart(c, vals) {
    if (['choice', 'checks', 'select', 'scale', 'rating'].includes(c.type)) {
      const flat = vals.flat().map(v => typeof v === 'string' && v.startsWith(OTHER) ? 'Other' : String(v)), num = c.type === 'scale' || c.type === 'rating';
      const keys = num ? Array.from({ length: (c.max || Math.max(...flat)) - (c.type === 'scale' ? c.min ?? 1 : 1) + 1 }, (_, i) => String(i + (c.type === 'scale' ? c.min ?? 1 : 1))) : [...new Set([...(c.options || []), ...flat])];
      const n = k => flat.filter(x => x === k).length, top = Math.max(1, ...keys.map(n)), other = vals.flat().filter(v => typeof v === 'string' && v.startsWith(OTHER)).map(v => v.slice(OTHER.length));
      return [num && h('p.avg', h('b', (flat.reduce((s, v) => s + +v, 0) / flat.length).toFixed(1)), ' average'), h('ul.bars', keys.map(k => h('li', h('span', k), h('i', h('b', { style: { width: n(k) / top * 100 + '%' } })), h('strong', String(n(k))), h('em', Math.round(n(k) / vals.length * 100) + '%')))), other.length > 0 && h('p.quiet', `Other: ${other.join('; ')}`)];
    }
    if (c.type === 'number') { const s = vals.map(Number).sort((a, b) => a - b), f = n => n.toLocaleString(undefined, { maximumFractionDigits: 2 }), mid = s.length >> 1; return h('p.avg', h('b', f(s.reduce((a, b) => a + b, 0) / s.length)), ' average, ', h('b', f(s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2)), ' median, ', h('b', f(s.reduce((a, b) => a + b, 0))), ' total'); }
    const some = h('ul.texts', vals.slice(0, 6).map(v => h('li', show(v)))); return [some, vals.length > 6 && h('button.link', { onclick: e => { some.replaceChildren(...vals.map(v => h('li', show(v)))); e.target.remove(); } }, `Show all ${vals.length}`)];
  }
  const views = {
    summary: () => cols().map(c => { const vals = list.map(r => r.answers[c.id]).filter(v => !isEmpty(v)); return h('section.sum', h('h2', name(c)), h('p.quiet', `${TYPES[c.type]?.label || 'Question'}, ${plural(vals.length, 'answer')}`), vals.length > 0 && chart(c, vals)); }),
    table: () => { const c = cols(); return h('div.scroll', { tabindex: 0, role: 'region', 'aria-label': 'All responses' }, h('table', h('thead', h('tr', h('th', 'Submitted'), c.map(x => h('th', name(x))))), h('tbody', list.map((r, i) => h('tr', h('td', h('button.link', { onclick: () => { mode = 'single'; at = i; draw(); } }, when(r.at))), c.map(x => h('td', isEmpty(r.answers[x.id]) ? '' : show(r.answers[x.id])))))))); },
    single: () => { const r = list[at]; return [h('div.pager', iconBtn('back', 'Newer response', () => { at--; draw(); }, { disabled: at === 0 }), h('span', `${at + 1} of ${list.length}`), iconBtn('back', 'Older response', () => { at++; draw(); }, { disabled: at === list.length - 1, class: 'flip' }), h('span.quiet', when(r.at)), h('span.grow'), iconBtn('trash', 'Delete this response', async () => { if (!confirm('Delete this response? This can’t be undone.')) return; try { await api('DELETE', `/forms/${id}/responses/${r.id}`); list.splice(at, 1); at = Math.min(at, list.length - 1); draw(); } catch (e) { oops(e); } })), h('dl', cols().filter(c => !c.gone || c.id in r.answers).map(c => h('div', h('dt', name(c)), h('dd', show(r.answers[c.id])))))]; },
  };
  function draw() {
    if (!host.isConnected || document.body.dataset.tab !== 'responses') return;
    host.replaceChildren(h('main.sheet.wide', h('div.sec', h('h1', plural(list.length, 'response')), h('span.grow'), h('button.btn', { onclick: async () => { try { list = await api('GET', `/forms/${id}/responses`); at = 0; draw(); } catch (e) { oops(e); } } }, 'Refresh'), list.length > 0 && h('a.btn', { href: `/api/forms/${id}/csv` }, 'Download CSV')),
      list.length ? [h('div.seg', { role: 'group', 'aria-label': 'View' }, Object.entries({ summary: 'Summary', table: 'Table', single: 'One by one' }).map(([k, v]) => h('button', { 'aria-pressed': String(k === mode), onclick: () => { mode = k; draw(); } }, v))), views[mode]()] : h('p.quiet', 'Nothing yet. Answers show up here once the form is published and shared.')));
  }
  draw();
}
