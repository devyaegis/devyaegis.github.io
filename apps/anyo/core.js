// Form rules shared by the server and the browser: block types, conditional logic, validation.

export const TYPES = {
  short: { label: 'Short answer', q: true }, long: { label: 'Paragraph', q: true },
  choice: { label: 'Multiple choice', q: true, options: true }, checks: { label: 'Checkboxes', q: true, options: true },
  select: { label: 'Dropdown', q: true, options: true }, scale: { label: 'Linear scale', q: true }, rating: { label: 'Star rating', q: true },
  email: { label: 'Email', q: true }, phone: { label: 'Phone', q: true }, number: { label: 'Number', q: true }, url: { label: 'Link', q: true },
  date: { label: 'Date', q: true }, time: { label: 'Time', q: true }, file: { label: 'File upload', q: true },
  heading: { label: 'Heading' }, text: { label: 'Text' }, image: { label: 'Image' }, divider: { label: 'Divider' }, page: { label: 'New page' },
};
export const isQuestion = b => !!TYPES[b?.type]?.q;
export const OTHER = 'other:';
export const uid = () => 'b' + Math.random().toString(36).slice(2, 10);

export function newBlock(type, title = '') {
  const b = { id: uid(), type, title, help: '', required: false };
  if (TYPES[type].options) b.options = ['Option 1'];
  if (type === 'scale') Object.assign(b, { min: 1, max: 5, minLabel: '', maxLabel: '' });
  if (type === 'rating') b.max = 5;
  return b;
}

export const newDoc = () => ({
  title: '', intro: '', blocks: [newBlock('short')],
  settings: { submit: 'Submit', thanksTitle: 'Thank you', thanksText: 'Your response has been recorded.', redirect: '', closedText: 'This form is no longer accepting responses.', progress: true, again: false, limit: 0, closeAt: '' },
});

/** Guess a type from how a question is worded. */
export function guessType(t) {
  if (/\be-?mail\b/i.test(t)) return 'email';
  if (/\b(phone|mobile|contact|viber|whatsapp|gcash) ?(no\.?|number)?\b/i.test(t) && !/how|why|which|prefer/i.test(t)) return 'phone';
  if (/how (likely|satisfied|easy|difficult)|on a scale|1 (to|-) ?(5|10)/i.test(t)) return 'scale';
  if (/\b(rate|rating)\b/i.test(t)) return 'rating';
  if (/\bwhat time\b/i.test(t)) return 'time';
  if (/\b(birth ?date|birthday|date|when)\b/i.test(t)) return 'date';
  if (/how (many|much|old)|\bage\b|quantity/i.test(t)) return 'number';
  if (/upload|attach|resume|\bcv\b/i.test(t)) return 'file';
  if (/website|portfolio|\burl\b|\blink\b/i.test(t)) return 'url';
  if (/select all|check all|all that apply/i.test(t)) return 'checks';
  if (/which|choose|pick one/i.test(t)) return 'choice';
  if (/describe|explain|tell us|comments?|feedback|suggestions|\bwhy\b|anything else/i.test(t)) return 'long';
  return 'short';
}

export const isEmpty = v => v == null || v === '' || (Array.isArray(v) && !v.length);
const text = v => Array.isArray(v) ? v.join(', ') : v?.name ?? String(v ?? '');
export const display = v => (Array.isArray(v) ? v : [v]).map(x => typeof x === 'string' && x.startsWith(OTHER) ? x.slice(OTHER.length) : text(x)).join(', ');

export const OPS = { is: 'is', not: 'is not', has: 'contains', gt: 'is more than', lt: 'is less than', filled: 'is answered', empty: 'is not answered' };

function test(rule, v) {
  const want = String(rule.value ?? '').trim().toLowerCase();
  const list = (Array.isArray(v) ? v : [v]).map(x => display(x).trim().toLowerCase());
  switch (rule.op) {
    case 'filled': return !isEmpty(v);
    case 'empty': return isEmpty(v);
    case 'is': return !isEmpty(v) && list.includes(want);
    case 'not': return !list.includes(want);
    case 'has': return !isEmpty(v) && list.some(x => x.includes(want));
    case 'gt': return !isEmpty(v) && Number(v) > Number(want);
    case 'lt': return !isEmpty(v) && Number(v) < Number(want);
    default: return true;
  }
}

/** Ids of visible blocks. Rules look back only, and a hidden question counts as unanswered. */
export function visibleIds(doc, answers) {
  const shown = new Set(), earlier = new Set();
  let pageHidden = false;
  for (const b of doc.blocks) {
    const rules = (b.logic?.rules || []).filter(r => earlier.has(r.q));
    const hit = r => test(r, shown.has(r.q) ? answers[r.q] : undefined);
    const ok = !rules.length || (b.logic.match === 'any' ? rules.some(hit) : rules.every(hit));
    if (b.type === 'page') pageHidden = !ok;
    if (ok && !pageHidden) shown.add(b.id);
    if (isQuestion(b)) earlier.add(b.id);
  }
  return shown;
}

/** Split into pages. The first has no `page` block; hidden pages are dropped. */
export function pagesOf(doc, shown) {
  const pages = [{ head: null, blocks: [] }];
  for (const b of doc.blocks) b.type === 'page' ? pages.push({ head: b, blocks: [] }) : pages.at(-1).blocks.push(b);
  return pages.filter((p, i) => i === 0 ? p.blocks.length || pages.length === 1 : shown.has(p.head.id));
}

const safeUrl = v => { try { const u = new URL(v); return /^https?:$/.test(u.protocol) && u.hostname.includes('.'); } catch { return false; } };
const realDate = v => /^\d{4}-\d\d-\d\d$/.test(v) && !isNaN(new Date(v + 'T00:00:00Z')) && new Date(v + 'T00:00:00Z').toISOString().startsWith(v);

/** An error message, or '' when the answer is fine. */
export function check(b, v) {
  if (isEmpty(v) || (typeof v === 'string' && !v.trim()) || v === OTHER) return b.required ? 'This question is required.' : '';
  const fits = x => typeof x === 'string' && (b.options.includes(x) || (b.other && x.startsWith(OTHER) && x.length > OTHER.length && x.length < 1000));
  if (b.type === 'checks') {
    if (!Array.isArray(v) || new Set(v).size !== v.length || v.some(x => x !== OTHER && !fits(x))) return 'Choose from the options.';
    if (v.includes(OTHER)) return 'Type your other answer, or untick it.';
    return '';
  }
  if (b.type === 'file') return typeof v === 'object' && /^[\w-]{16,40}$/.test(v.id) && typeof v.name === 'string' ? '' : 'Upload the file again.';
  if (b.type === 'scale' || b.type === 'rating') { const n = Number(v), lo = b.type === 'scale' ? b.min : 1; return Number.isInteger(n) && n >= lo && n <= b.max ? '' : 'Choose a value on the scale.'; }
  if (typeof v !== 'string' && typeof v !== 'number') return 'Check this answer.';
  v = String(v).trim();
  if (v.length > (b.type === 'long' ? 20000 : 2000)) return 'This answer is too long.';
  switch (b.type) {
    case 'choice': case 'select': return fits(v) ? '' : 'Choose one of the options.';
    case 'email': return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? '' : 'Enter an email like name@example.com.';
    case 'phone': return /^[+\d][\d\s().-]{5,24}$/.test(v) && v.replace(/\D/g, '').length >= 7 ? '' : 'Enter a phone number like 0917 123 4567.';
    case 'number': return /^-?\d*\.?\d+$/.test(v) ? '' : 'Enter a number.';
    case 'url': return safeUrl(v) ? '' : 'Enter a full link starting with https://.';
    case 'date': return realDate(v) ? '' : 'Enter a valid date.';
    case 'time': return /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? '' : 'Enter a valid time.';
  }
  return '';
}

/** Validate a whole submission. Answers to hidden or unknown questions are dropped. */
export function submit(doc, answers) {
  const shown = visibleIds(doc, answers), clean = {}, errors = {};
  for (const b of doc.blocks) {
    if (!isQuestion(b) || !shown.has(b.id)) continue;
    const v = Object.hasOwn(answers, b.id) ? answers[b.id] : undefined, e = check(b, v);
    if (e) errors[b.id] = e;
    else if (!isEmpty(v) && v !== OTHER && String(v).trim()) clean[b.id] = b.type === 'file' ? { id: v.id, name: v.name.slice(0, 200) }
      : ['scale', 'rating', 'number'].includes(b.type) ? Number(v) : typeof v === 'string' ? v.trim() : v;
  }
  return { clean, errors };
}

/** Rebuild a form document from untrusted input. */
export function cleanDoc(d) {
  const s = (v, n = 500) => typeof v === 'string' ? v.slice(0, n) : '';
  const n = (v, lo, hi, def) => Number.isFinite(+v) && v !== '' && v != null ? Math.min(hi, Math.max(lo, Math.round(+v))) : def;
  const base = newDoc().settings, set = d?.settings || {}, seen = new Set();
  const blocks = (Array.isArray(d?.blocks) ? d.blocks : []).slice(0, 500).filter(b => Object.hasOwn(TYPES, b?.type)).map(b => {
    let id = /^b[a-z0-9]{3,20}$/.test(b.id) && !seen.has(b.id) ? b.id : uid(); seen.add(id);
    const o = { id, type: b.type, title: s(b.title, 5000), help: s(b.help, 5000), required: !!b.required };
    if (TYPES[b.type].options) { o.options = [...new Set((Array.isArray(b.options) ? b.options : []).map(x => s(x).trim()).filter(Boolean))].slice(0, 300); if (!o.options.length) o.options = ['Option 1']; if (b.type !== 'select') o.other = !!b.other; o.shuffle = !!b.shuffle; }
    if (b.type === 'scale') { o.min = n(b.min, 0, 1, 1); o.max = n(b.max, 2, 10, 5); o.minLabel = s(b.minLabel, 80); o.maxLabel = s(b.maxLabel, 80); }
    if (b.type === 'rating') o.max = n(b.max, 3, 10, 5);
    if (b.type === 'image') o.src = /^[\w-]{16,40}$/.test(b.src) ? b.src : '';
    const rules = (Array.isArray(b.logic?.rules) ? b.logic.rules : []).slice(0, 20).filter(r => typeof r?.q === 'string' && Object.hasOwn(OPS, r.op)).map(r => ({ q: r.q.slice(0, 24), op: r.op, value: s(String(r.value ?? '')) }));
    if (rules.length) o.logic = { match: b.logic.match === 'any' ? 'any' : 'all', rules };
    return o;
  });
  return { title: s(d?.title, 300), intro: s(d?.intro, 5000), blocks, settings: {
    submit: s(set.submit, 40) || base.submit, thanksTitle: s(set.thanksTitle, 200) || base.thanksTitle, thanksText: s(set.thanksText ?? base.thanksText, 3000),
    redirect: safeUrl(set.redirect) ? s(set.redirect, 1000) : '', closedText: s(set.closedText, 1000) || base.closedText,
    progress: set.progress !== false, again: !!set.again, limit: n(set.limit, 0, 1e6, 0), closeAt: /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?Z)?$/.test(set.closeAt) ? set.closeAt : '' } };
}

/** Whether a form with { live, open, count } has stopped taking responses. */
export const closed = f => !f.live || !f.open || (f.live.settings.limit && f.count >= f.live.settings.limit) || (f.live.settings.closeAt && Date.now() >= Date.parse(f.live.settings.closeAt));
