// Web demo: stands in for Idea Gallery's local Node server (standalone/server.js), so the real front end
// runs on a static page. It serves a snapshot of a demo vault (snapshot.js) and keeps every change in
// this browser tab: drag order, sort, notes and tags, and dropped or pasted images.
// Only saving a web link's preview image needs the real server, which fetches the page.
(function () {
  const snap = window.IG_SNAPSHOT;
  const boards = snap.boards.map(b => ({ ...b }));
  const items = JSON.parse(JSON.stringify(snap.items));
  const layouts = {};
  const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  const realFetch = window.fetch.bind(window);

  window.fetch = async function (input, opts = {}) {
    const url = new URL(typeof input === 'string' ? input : input.url, location.href);
    if (!url.pathname.startsWith('/api/')) return realFetch(input, opts);
    const p = url.pathname, method = (opts.method || 'GET').toUpperCase();
    const board = url.searchParams.get('board') || boards[0].path;
    const list = items[board] || [];
    const body = () => JSON.parse(opts.body || '{}');

    if (method === 'GET' && p === '/api/boards') return json(200, { root: snap.root, boards });
    if (method === 'GET' && p === '/api/items') return json(200, { items: list, layout: layouts[board] || {} });
    if (method === 'POST' && p === '/api/layout') {
      const d = body(), next = { ...(layouts[board] || {}) };
      if (typeof d.sort === 'string') next.sort = d.sort;
      if (Array.isArray(d.order)) next.order = d.order.map(String);
      layouts[board] = next;
      return json(200, { ok: true, layout: next });
    }
    if (method === 'POST' && p === '/api/meta') {
      const d = body(), it = list.find(i => i.name === d.image);
      if (!it) return json(404, { error: 'Image not found' });
      if (d.source !== undefined) it.source = String(d.source).trim();
      if (d.description !== undefined) it.description = String(d.description).trim();
      if (d.tags !== undefined) it.tags = d.tags.map(t => String(t).trim().replace(/^#/, '')).filter(Boolean);
      if (d.body !== undefined) it.body = String(d.body).replace(/^\n+/, '');
      it.note = it.note || it.name.replace(/\.[^.]+$/, '') + '.md';
      return json(200, { ok: true, note: it.note });
    }
    if (method === 'POST' && p === '/api/upload') {
      const blob = opts.body;
      if (!(blob instanceof Blob) || !/^image\//.test(blob.type)) return json(400, { error: 'Only images can be added' });
      let name = (url.searchParams.get('name') || 'pasted.png').replace(/[\\/:*?"<>|#^[\]]+/g, '-');
      const base = name.replace(/\.[^.]+$/, ''), ext = name.slice(base.length);
      for (let n = 2; list.some(i => i.name === name); n++) name = `${base} ${n}${ext}`;
      const now = Date.now();
      list.push({ name, url: URL.createObjectURL(blob), mtime: now, ctime: now, note: null, source: '', description: '', tags: [], body: '' });
      const b = boards.find(x => x.path === board); if (b) b.count = list.length;
      return json(200, { ok: true, name });
    }
    if (method === 'POST' && p === '/api/fetch') {
      return json(400, { error: 'Saving from a web link needs the desktop app. Drop or paste an image instead.' });
    }
    return json(404, { error: 'Not found' });
  };

  // a quiet strip that says what this is
  addEventListener('DOMContentLoaded', () => {
    const bar = document.createElement('p');
    bar.textContent = 'Web demo: changes stay in this tab. The real app saves each image\u2019s notes as Markdown beside it.';
    bar.style.cssText = 'position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:50;margin:0;padding:8px 14px;' +
      'border-radius:999px;background:rgba(22,24,29,.88);color:#fff;font:500 12px/1.3 system-ui,sans-serif;max-width:calc(100% - 24px);text-align:center;pointer-events:none';
    document.body.appendChild(bar);
  });
})();
