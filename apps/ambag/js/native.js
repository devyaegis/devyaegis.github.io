// What the phone apps do differently from a browser. Everything here is inert on the web and desktop.
const cap = globalThis.Capacitor?.isNativePlatform?.() ? globalThis.Capacitor : null;
export const NATIVE = !!cap, ANDROID = cap?.getPlatform() === 'android';
const call = (plugin, method, options = {}) => cap.nativePromise(plugin, method, options);
const base64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => no(r.error); r.readAsDataURL(blob); });

/** A private folder that phone backups include. Writes go through a temporary file, so a crash can't leave half a file. */
export const disk = {
  async list(dir = '') { try { return (await call('Filesystem', 'readdir', { path: 'store/' + dir, directory: 'LIBRARY' })).files.map(f => f.name); } catch { return []; } },
  async read(path) { return (await call('Filesystem', 'readFile', { path: 'store/' + path, directory: 'LIBRARY', encoding: 'utf8' })).data; },
  async readBytes(path) { return Uint8Array.from(atob((await call('Filesystem', 'readFile', { path: 'store/' + path, directory: 'LIBRARY' })).data), c => c.charCodeAt(0)); },
  async write(path, text) {
    const at = { directory: 'LIBRARY' }, tmp = `store/${path}.new`;
    await call('Filesystem', 'writeFile', { ...at, path: tmp, data: text, encoding: 'utf8', recursive: true });
    await call('Filesystem', 'deleteFile', { ...at, path: 'store/' + path }).catch(() => {});
    await call('Filesystem', 'rename', { from: tmp, to: 'store/' + path, directory: 'LIBRARY', toDirectory: 'LIBRARY' });
  },
  async writeBytes(path, blob) { await call('Filesystem', 'writeFile', { path: 'store/' + path, directory: 'LIBRARY', data: await base64(blob), recursive: true }); },
  remove: path => call('Filesystem', 'deleteFile', { path: 'store/' + path, directory: 'LIBRARY' }).catch(() => {}),
};

/** Puts a file where the share sheet can reach it. */
export const stage = async (blob, name) => (await call('Filesystem', 'writeFile', { path: name, directory: 'CACHE', data: await base64(blob), recursive: true })).uri;
export async function shareFile(blob, name) {
  const uri = await stage(blob, name);
  try { await call('Share', 'share', { title: name, files: [uri] }); } catch (e) { if (!/cancel/i.test(e?.message)) throw e; }
}
/** Android only: iPhones save from the share sheet. */
export const saveFile = async (blob, folder, name) => { await call('Filesystem', 'writeFile', { path: `${folder}/${name}`, directory: 'DOCUMENTS', data: await base64(blob), recursive: true }); };

/** Android's back button. `handle` returns true when it dealt with the press; otherwise the app goes to the background. */
export const onBack = handle => { if (ANDROID) cap.nativeCallback('App', 'addListener', { eventName: 'backButton' }, () => { if (!handle()) call('App', 'minimizeApp'); }); };
