import { NATIVE, disk } from './native.js';
// Bills live on this device only. A share link carries the whole bill after the #, which browsers never send to a server.
const KEY = 'ambag.bills.v1';
export const uid = () => Math.random().toString(36).slice(2, 9);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export const blank = (people = []) => ({ id: uid(), title: '', date: today(), people, items: [], extras: [], payer: people[0]?.id || '', method: 'item', perk: 'holder', cardName: '', paid: {}, sendTo: '', printedTotal: 0 });

/** Rebuild a bill from untrusted JSON, keeping only fields of the right shape. */
export function clean(b) {
  const str = (v, n = 80) => typeof v === 'string' ? v.slice(0, n) : '';
  const int = v => Number.isSafeInteger(v) ? v : 0;
  const id = v => /^[a-z0-9]{1,12}$/i.test(v) && !['__proto__', 'constructor', 'prototype'].includes(v) ? v : uid();
  const nums = o => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k, v]) => /^[a-z0-9]{1,12}$/i.test(k) && Number.isFinite(v) && v > 0));
  const list = v => Array.isArray(v) ? v.slice(0, 300).filter(x => x && typeof x === 'object') : [];
  return {
    id: id(b?.id), title: str(b?.title), date: /^\d{4}-\d\d-\d\d$/.test(b?.date) ? b.date : today(),
    people: list(b?.people).slice(0, 60).map(p => ({ id: id(p.id), name: str(p.name, 40) || 'Someone', sc: !!p.sc })),
    items: list(b?.items).map(i => ({ id: id(i.id), name: str(i.name), qty: Math.min(999, Math.max(1, int(i.qty) || 1)), amount: int(i.amount), split: nums(i.split) })),
    extras: list(b?.extras).map(x => ({ id: id(x.id), label: str(x.label), amount: int(x.amount), mode: ['prop', 'equal', 'scpwd', 'auto', 'net'].includes(x.mode) ? x.mode : 'prop' })),
    method: b?.method === 'even' ? 'even' : 'item', perk: b?.perk === 'all' ? 'all' : 'holder', cardName: str(b?.cardName, 60),
    payer: str(b?.payer, 12), paid: nums(b?.paid), sendTo: str(b?.sendTo, 120), printedTotal: Math.max(0, int(b?.printedTotal)),
  };
}

// Phones may clear a web view's storage when space runs low, so the apps keep their own copy too.
if (NATIVE && !localStorage.getItem(KEY)) try {
  const names = await disk.list(), from = ['bills.json', 'bills.json.new'].find(n => names.includes(n));
  if (from) localStorage.setItem(KEY, await disk.read(from));
} catch (e) { console.error(e); }
let writing = Promise.resolve(), latest;
function mirror(text) { latest = text; writing = writing.then(() => { if (latest === text) return disk.write('bills.json', text); }).catch(e => console.error(e)); }

export function load() { try { const v = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(v) ? v.map(clean) : []; } catch { return []; } }
export function save(bills) { const text = JSON.stringify(bills); if (NATIVE) mirror(text); try { localStorage.setItem(KEY, text); return true; } catch { return false; } }

const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
export async function toLink(bill) {
  const z = await pipe(new TextEncoder().encode(JSON.stringify(bill)), new CompressionStream('deflate-raw'));
  return location.href.split('#')[0] + '#b.' + btoa(String.fromCharCode(...z)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export async function fromLink(hash) {
  if (!hash.startsWith('#b.')) return null;
  const bytes = Uint8Array.from(atob(hash.slice(3).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  return clean(JSON.parse(new TextDecoder().decode(await pipe(bytes, new DecompressionStream('deflate-raw')))));
}
