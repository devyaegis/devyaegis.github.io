// Refreshes the Ambag and Anyo copies from their own repos, checked out beside this one: node apps/sync.mjs
// Only demo.js in each folder is written here; everything else is replaced.
import { cpSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { web } from '../../anyo/mobile/app.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), repos = path.join(here, '../..');
const clear = dir => { for (const f of readdirSync(dir)) if (f !== 'demo.js') rmSync(path.join(dir, f), { recursive: true }); };
/** Every swap must match, so a change in the app shows up here instead of breaking the demo quietly. */
const edit = (file, ...swaps) => {
  let s = readFileSync(file, 'utf8');
  for (const [from, to] of swaps) { if (!s.includes(from)) throw new Error(`${file}: "${from}" not found`); s = s.replaceAll(from, to); }
  writeFileSync(file, s);
};

// Ambag is a static site already. demo.js opens the sample bill on a first visit.
const ambag = path.join(here, 'ambag');
clear(ambag);
for (const f of ['index.html', 'style.css', 'icon.svg', 'icon-192.png', 'icon-512.png', 'manifest.webmanifest', 'sw.js', 'LICENSE', 'js', 'fonts', 'vendor'])
  cpSync(path.join(repos, 'ambag', f), path.join(ambag, f), { recursive: true });
edit(path.join(ambag, 'index.html'), ['</body>', '<script type="module" src="demo.js"></script>\n</body>']);

// Anyo uses its phone build, which answers its own requests. demo.js replaces the phone parts with the browser's.
const anyo = path.join(here, 'anyo'), at = f => path.join(anyo, f);
clear(anyo);
web(path.join(repos, 'anyo'), anyo, path.join(repos, 'anyo/mobile'));
cpSync(path.join(repos, 'anyo/LICENSE'), at('LICENSE'));
for (const f of ['native.js', 'phone.js']) rmSync(at(f));
edit(at('index.html'), ['"/phone.js"', '"demo.js"'], ['href="/', 'href="']);
edit(at('admin/admin.css'), ['url(/fonts/', 'url(../fonts/']);
edit(at('theme.js'), ['url(/fonts/', 'url(fonts/']);
edit(at('admin/editor.js'), ['On this phone', 'In this browser'],
  ['Open the form and hand the phone over. Each answer is saved here, even with no signal.', 'Open the form and answer it. Each answer is saved in this browser and shows up under Responses.'],
  ['From other people’s phones', 'From other people'],
  ['That needs a link, and a link needs Anyo running on a computer or host that stays on. The README on GitHub explains how.', 'The full app gives every form a link when it runs on a computer or host that stays on. This demo has no server, so it can’t.']);
edit(at('backend.js'), ['on this phone. Check its free space, then try again.', 'in this browser. Its storage may be full or turned off.'],
  ['Check that the phone has free space, then try again.', 'This browser’s storage may be full or turned off.']);
console.log('Copied Ambag and Anyo.');
