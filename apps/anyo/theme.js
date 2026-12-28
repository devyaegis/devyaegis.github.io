// Brand kits: defaults, clean-up, and turning one into CSS variables.

/** Where uploaded images and fonts load from. The phone app swaps this for files on the phone. */
export const media = { url: id => `/a/${id}` };

export const FONTS = {
  inter: ['Inter', 'sans-serif'], 'dm-sans': ['DM Sans', 'sans-serif'], figtree: ['Figtree', 'sans-serif'], 'instrument-sans': ['Instrument Sans', 'sans-serif'],
  'work-sans': ['Work Sans', 'sans-serif'], archivo: ['Archivo', 'sans-serif'], outfit: ['Outfit', 'sans-serif'], nunito: ['Nunito', 'sans-serif'], 'space-grotesk': ['Space Grotesk', 'sans-serif'],
  lora: ['Lora', 'serif'], 'source-serif-4': ['Source Serif 4', 'serif'], fraunces: ['Fraunces', 'serif'], 'playfair-display': ['Playfair Display', 'serif'], 'roboto-slab': ['Roboto Slab', 'serif'],
};

export const defaultBrand = () => ({
  name: 'New brand', logo: '', logoSize: 48, logoAlign: 'left', cover: '', coverHeight: 180,
  primary: '#d9402a', canvas: '#f7e3dd', surface: '#ffffff', ink: '#201a19',
  headFont: 'instrument-sans', bodyFont: 'instrument-sans', headFile: '', bodyFile: '', headWeight: 700, size: 16,
  radius: 8, fields: 'line', buttons: 'fill', layout: 'cards', width: 'normal', edge: true,
  footer: '', footerUrl: '', css: '',
});

export const STARTERS = [
  { name: 'Persimmon', primary: '#d9402a', canvas: '#f7e3dd' },
  { name: 'Classic', primary: '#673ab7', canvas: '#f0ebf8', headFont: 'inter', bodyFont: 'inter', headWeight: 500 },
  { name: 'Plain page', primary: '#111111', canvas: '#ffffff', surface: '#ffffff', ink: '#111111', headFont: 'inter', bodyFont: 'inter', fields: 'box', layout: 'page', edge: false, radius: 6 },
  { name: 'Night shift', primary: '#c8f169', canvas: '#14161a', surface: '#1f2228', ink: '#f3f4f1', headFont: 'space-grotesk', bodyFont: 'inter', fields: 'fill', radius: 4, edge: false },
  { name: 'Bakeshop', primary: '#8a2f4b', canvas: '#ffd9c7', surface: '#fffaf5', ink: '#3a1420', headFont: 'fraunces', bodyFont: 'dm-sans', fields: 'fill', radius: 18, edge: false },
  { name: 'One at a time', primary: '#0b4fd6', canvas: '#0b4fd6', surface: '#ffffff', ink: '#0d1b3d', headFont: 'outfit', bodyFont: 'outfit', fields: 'box', layout: 'steps', radius: 12, edge: false },
];

const pick = (v, list) => list.includes(v) ? v : list[0];
const hex = (v, d) => /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : d;
const num = (v, lo, hi, d) => v !== '' && v != null && Number.isFinite(+v) ? Math.min(hi, Math.max(lo, Math.round(+v))) : d;
const asset = v => /^[\w-]{16,40}$/.test(v) ? v : '';

export function cleanBrand(b = {}) {
  const d = defaultBrand(), s = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
  return {
    name: s(b.name, 80).trim() || d.name, logo: asset(b.logo), logoSize: num(b.logoSize, 24, 160, d.logoSize), logoAlign: pick(b.logoAlign, ['left', 'center']),
    cover: asset(b.cover), coverHeight: num(b.coverHeight, 80, 400, d.coverHeight),
    primary: hex(b.primary, d.primary), canvas: hex(b.canvas, d.canvas), surface: hex(b.surface, d.surface), ink: hex(b.ink, d.ink),
    headFont: Object.hasOwn(FONTS, b.headFont) ? b.headFont : d.headFont, bodyFont: Object.hasOwn(FONTS, b.bodyFont) ? b.bodyFont : d.bodyFont, headFile: asset(b.headFile), bodyFile: asset(b.bodyFile),
    headWeight: num(b.headWeight, 400, 900, d.headWeight), size: num(b.size, 15, 20, d.size), radius: num(b.radius, 0, 28, d.radius),
    fields: pick(b.fields, ['line', 'box', 'fill']), buttons: pick(b.buttons, ['fill', 'outline']), layout: pick(b.layout, ['cards', 'page', 'steps']), width: pick(b.width, ['normal', 'narrow', 'wide']),
    edge: b.edge !== false, footer: s(b.footer, 300), footerUrl: /^https?:\/\/[^\s]+$/i.test(b.footerUrl) ? s(b.footerUrl, 500) : '', css: s(b.css, 20000),
  };
}

const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const lum = h => { const [r, g, b] = rgb(h).map(c => (c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
export const onColor = h => contrast(h, '#ffffff') >= contrast(h, '#111111') ? '#ffffff' : '#111111';
export const mix = (a, b, t) => '#' + rgb(a).map((c, i) => Math.round(c + (rgb(b)[i] - c) * t).toString(16).padStart(2, '0')).join('');
/** Nudge a colour toward ink or white until it reads on its background. */
export function readable(color, bg, ratio = 4.5) {
  const to = onColor(bg);
  for (let t = 0; t <= 1; t += 0.05) { const c = mix(color, to, t); if (contrast(c, bg) >= ratio) return c; }
  return to;
}

const family = (font, file) => `${file ? `"brand-${file}", ` : ''}"${FONTS[font][0]}", system-ui, ${FONTS[font][1]}`;
export function fontFaces(b) {
  const custom = [...new Set([b.headFile, b.bodyFile].filter(Boolean))].map(f => `@font-face{font-family:"brand-${f}";src:url(${media.url(f)});font-display:swap;font-weight:100 900}`);
  return [...new Set([b.headFont, b.bodyFont])].map(f => `@font-face{font-family:"${FONTS[f][0]}";src:url(fonts/${f}.woff2) format("woff2");font-weight:100 900;font-display:swap}`).concat(custom).join('');
}

export function applyBrand(root, brand) {
  const b = cleanBrand(brand);
  const vars = {
    primary: b.primary, 'on-primary': onColor(b.primary), canvas: b.canvas, 'on-canvas': readable(b.ink, b.canvas), surface: b.surface, ink: b.ink,
    accent: readable(b.primary, b.surface, 3), link: readable(b.primary, b.canvas), soft: readable(mix(b.ink, b.surface, 0.35), b.surface), line: mix(b.ink, b.surface, 0.8), rule: readable(mix(b.ink, b.surface, 0.5), b.surface, 3),
    fill: mix(b.surface, b.ink, 0.06), tint: mix(b.surface, b.primary, 0.12), error: readable('#c5221f', b.surface),
    head: family(b.headFont, b.headFile), body: family(b.bodyFont, b.bodyFile), 'head-weight': b.headWeight, size: b.size + 'px', radius: b.radius + 'px',
    'logo-size': b.logoSize + 'px', 'cover-h': b.coverHeight + 'px', width: { narrow: '560px', normal: '680px', wide: '840px' }[b.width],
  };
  for (const [k, v] of Object.entries(vars)) root.style.setProperty('--af-' + k, v);
  root.style.colorScheme = onColor(b.surface) === '#ffffff' ? 'dark' : 'light';
  Object.assign(root.dataset, { fields: b.fields, buttons: b.buttons, layout: b.layout, logo: b.logoAlign, edge: b.edge ? 'on' : 'off' });
  let tag = root.ownerDocument.getElementById('brand-css');
  if (!tag) { tag = root.ownerDocument.createElement('style'); tag.id = 'brand-css'; root.ownerDocument.head.append(tag); }
  const css = fontFaces(b) + (b.css ? `@scope (.af){${b.css}}` : '');
  if (tag.textContent !== css) tag.textContent = css;
  return b;
}
