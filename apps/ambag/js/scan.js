import { NATIVE } from './native.js';
// Reads a receipt photo on this device with a bundled copy of Tesseract. Nothing is uploaded.
let worker, report = () => {};

/** Flatten lighting: compare each pixel with its neighbourhood's average, so shadows and creases drop out. */
async function prepare(img) {
  const longest = Math.max(img.width, img.height), scale = Math.min(2.5, 2400 / longest);
  const w = Math.round(img.width * scale), h = Math.round(img.height * scale);
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h), px = data.data, grey = new Uint8Array(w * h);
  const sums = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) for (let x = 0, row = 0; x < w; x++) {
    const i = y * w + x;
    row += grey[i] = (px[i * 4] * 299 + px[i * 4 + 1] * 587 + px[i * 4 + 2] * 114) / 1000;
    sums[(y + 1) * (w + 1) + x + 1] = sums[y * (w + 1) + x + 1] + row;
  }
  const r = Math.round(w / 24);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    const mean = (sums[y1 * (w + 1) + x1] - sums[y0 * (w + 1) + x1] - sums[y1 * (w + 1) + x0] + sums[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
    const i = y * w + x, v = Math.max(0, Math.min(255, (grey[i] / Math.max(1, mean) - 0.55) * 640));
    px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = v;
  }
  ctx.putImageData(data, 0, 0);
  return canvas;
}

const wordsOf = line => line.words.filter(w => w.text.trim());
const linesOf = data => (data.blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines));

/** Where the confidently read words are, as [x, y, w, h]; null when they already fill the photo. */
function textArea(data, canvas) {
  const sure = linesOf(data).flatMap(wordsOf).filter(w => w.confidence > 80 && w.text.replace(/[^\p{L}\d]/gu, '').length > 3).map(w => w.bbox);
  if (sure.length < 8) return null;
  const pad = canvas.width * 0.025, x = Math.max(0, Math.min(...sure.map(b => b.x0)) - pad), y = Math.max(0, Math.min(...sure.map(b => b.y0)) - pad * 2);
  const w = Math.min(canvas.width, Math.max(...sure.map(b => b.x1)) + pad) - x, h = Math.min(canvas.height, Math.max(...sure.map(b => b.y1)) + pad * 2) - y;
  return w * h > canvas.width * canvas.height * 0.88 ? null : [x, y, w, h];
}

/** Rebuild the text, dropping low-confidence marks that hold no digits. Wide gaps stay as column breaks. */
function withoutSpecks(data) {
  return linesOf(data).map(l => {
    let end = null, out = '';
    for (const w of wordsOf(l)) {
      if (!/\d/.test(w.text) && (w.confidence < 35 && w.text.length < 4 || !/[\p{L}&%]/u.test(w.text) && !/^[-−—–]$/.test(w.text))) continue;
      out += (end == null ? '' : w.bbox.x0 - end > (l.bbox.y1 - l.bbox.y0) ? '   ' : ' ') + w.text; end = w.bbox.x1;
    }
    return out;
  }).filter(Boolean).join('\n');
}

export async function readPhoto(file, onProgress) {
  report = onProgress;
  report('Cleaning up the photo', 0);
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const canvas = await prepare(img);
  if (!worker) {
    const { default: Tesseract } = await import('../vendor/tesseract.esm.min.js');
    const base = new URL('../vendor/', import.meta.url).href;
    worker = await Tesseract.createWorker('eng', 1, {
      workerPath: base + 'worker.min.js', corePath: base.replace(/\/$/, ''), langPath: base.replace(/\/$/, ''), workerBlobURL: false, gzip: !NATIVE,
      logger: m => report(m.status === 'recognizing text' ? 'Reading the receipt' : 'Getting the reader ready', m.status === 'recognizing text' ? m.progress : 0),
    });
    // One uniform block of text keeps each price on the same line as its item.
    await worker.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });
  }
  const first = (await worker.recognize(canvas, {}, { text: true, blocks: true })).data;
  const box = textArea(first, canvas);
  if (!box) return first.text;
  // Read again without the table around the receipt: less junk, and larger letters.
  const k = img.width / canvas.width, close = await createImageBitmap(img, ...box.map(v => Math.round(v * k)));
  return withoutSpecks((await worker.recognize(await prepare(close), {}, { text: true, blocks: true })).data);
}
