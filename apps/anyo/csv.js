import { display, isQuestion } from './core.js';

/** Columns: current questions in order, then questions that were since deleted. */
export function columns(doc, responses) {
  const cols = doc.blocks.filter(isQuestion).map(b => ({ id: b.id, title: b.title || 'Untitled question' })), seen = new Set(cols.map(c => c.id));
  for (const r of responses) for (const [id, q] of Object.entries(r.asked)) if (!seen.has(id)) { seen.add(id); cols.push({ id, title: `${q.title || 'Untitled question'} (deleted)` }); }
  return cols;
}

// A leading = + - @ would run as a formula in Excel or Sheets, unless it's a plain number or phone.
const cell = v => { let s = display(v ?? ''); if (/^[=+\-@\t\r]/.test(s) && !/^[+-]?[\d\s().-]+$/.test(s)) s = "'" + s; return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export function toCsv(doc, responses, fileUrl) {
  const cols = columns(doc, responses);
  const rows = [...responses].reverse().map(r => [new Date(r.at).toISOString(), ...cols.map(c => { const v = r.answers[c.id]; return v?.id && v?.name ? fileUrl(v.id) : v; })]);
  return '\ufeff' + [['Submitted at', ...cols.map(c => c.title)], ...rows].map(r => r.map(cell).join(',')).join('\r\n');
}
