/* Para PH, live: plans a jeepney trip on Para's traced routes, in the browser.
   Places come from OpenStreetMap's Nominatim API (one request a second at most, only when asked),
   the map from OpenStreetMap's own tiles. Fares: LTFRB traditional jeepney matrix in force since
   28 September 2026, ₱14 for the first 4 km and ₱2 for each km after, 20% off for students,
   seniors and PWD. */

const WALK = 75;          // metres a minute on foot
const JEEP = 200;         // metres a minute in Metro Manila traffic, stops included
const NEAR = 600;         // furthest walk to or from a route, metres
const SWAP = 150;         // furthest walk between two routes at a transfer, metres
const SWAP_MIN = 6;       // minutes added for each transfer (the wait)
const STEP = 30;          // route points every 30 m, so distances along a route are exact enough
const LAT0 = 14.64, KX = 111320 * Math.cos(LAT0 * Math.PI / 180), KY = 110540;
const VIEW = '120.94,14.75,121.17,14.52';  // Metro Manila, as Nominatim's viewbox (left,top,right,bottom)

const xy = ([lat, lng]) => [lng * KX, lat * KY];
const ll = (x, y) => [y / KY, x / KX];

export function fare(m) {
  const km = Math.max(1, Math.ceil(m / 1000));
  return 14 + 2 * Math.max(0, km - 4);
}

/* routes: [{n, w, loop, c: [[lat, lng], ...]}] -> each with dense points and the distance along it */
export function prepare(routes) {
  return routes.map((r, id) => {
    const xs = [], ys = [], s = [];
    let along = 0;
    r.c.forEach((p, i) => {
      const [x, y] = xy(p);
      if (i) {
        const px = xs[xs.length - 1], py = ys[ys.length - 1], d = Math.hypot(x - px, y - py);
        const k = Math.ceil(d / STEP);
        for (let j = 1; j <= k; j++) { xs.push(px + (x - px) * j / k); ys.push(py + (y - py) * j / k); along += d / k; s.push(along); }
      } else { xs.push(x); ys.push(y); s.push(0); }
    });
    // a grid of 150 m cells, to find where two routes come close
    const grid = new Map();
    xs.forEach((x, i) => {
      const k = Math.floor(x / SWAP) + ',' + Math.floor(ys[i] / SWAP);
      (grid.get(k) || grid.set(k, []).get(k)).push(i);
    });
    return { id, name: r.n, when: r.w, loop: r.loop, xs, ys, s, len: along, grid };
  });
}

/* every place a route passes within reach of a point: one stop per pass (the closest point of each pass) */
function stops(r, [x, y], reach) {
  const out = [];
  let cur = null;
  for (let i = 0; i < r.xs.length; i++) {
    const d = Math.hypot(r.xs[i] - x, r.ys[i] - y);
    if (d <= reach) {
      if (!cur || i !== cur.last + 1) { cur = { i, d, last: i }; out.push(cur); }
      else { cur.last = i; if (d < cur.d) { cur.i = i; cur.d = d; } }
    }
  }
  return out;
}

/* metres ridden from point a to point b; a traced loop is one-way, an open trace runs both ways */
function ride(r, a, b) {
  const d = r.s[b] - r.s[a];
  if (r.loop) return d >= 0 ? d : d + r.len;
  return Math.abs(d);
}

function slice(r, a, b) {
  const pts = [];
  const push = i => pts.push(ll(r.xs[i], r.ys[i]));
  if (!r.loop && b < a) { for (let i = a; i >= b; i--) push(i); return pts; }
  if (b >= a) { for (let i = a; i <= b; i++) push(i); return pts; }
  for (let i = a; i < r.xs.length; i++) push(i);
  for (let i = 0; i <= b; i++) push(i);
  return pts;
}

/* where r2 passes within 150 m of r1: [{i on r1, j on r2, gap}], one per place they meet; cached per pair */
const meets = new Map();
function meet(r1, r2) {
  const key = r1.id * 1000 + r2.id;
  if (meets.has(key)) return meets.get(key);
  const out = [];
  let run = null;
  for (let i = 0; i < r1.xs.length; i += 2) {
    const cx = Math.floor(r1.xs[i] / SWAP), cy = Math.floor(r1.ys[i] / SWAP);
    let best = null;
    for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gy = cy - 1; gy <= cy + 1; gy++) {
      const cell = r2.grid.get(gx + ',' + gy);
      if (cell) for (const j of cell) {
        const gap = Math.hypot(r1.xs[i] - r2.xs[j], r1.ys[i] - r2.ys[j]);
        if (gap <= SWAP && (!best || gap < best.gap)) best = { i, j, gap };
      }
    }
    if (!best) { run = null; continue; }
    if (run && i - run.last <= 4) { run.last = i; run.all.push(best); }
    else { run = { last: i, all: [best] }; out.push(run); }
  }
  // keep a few points of each meeting (its start, middle and end), so a ride in either direction can change there
  const pts = out.flatMap(r => [...new Set([r.all[0], r.all[r.all.length >> 1], r.all[r.all.length - 1]])]);
  meets.set(key, pts);
  return pts;
}

const MIN_RIDE = 800;     // a shorter ride is a walk

/* The best trips from o to d ([lat, lng] each): direct rides and rides with one transfer.
   Trips that differ only in which of several parallel routes you take are one trip with a choice of jeep. */
export function plan(routes, o, d, max = 3) {
  const O = xy(o), D = xy(d);
  const direct = Math.hypot(O[0] - D[0], O[1] - D[1]);
  const far = 3 * direct + 2000;
  const from = new Map(), to = new Map();
  for (const r of routes) {
    const a = stops(r, O, NEAR), b = stops(r, D, NEAR);
    if (a.length) from.set(r, a);
    if (b.length) to.set(r, b);
  }
  const trips = [];
  for (const [r, a] of from) {
    const b = to.get(r);
    if (!b) continue;
    let best = null;
    for (const p of a) for (const q of b) {
      const m = ride(r, p.i, q.i);
      if (m < MIN_RIDE || m > far) continue;
      const min = (p.d + q.d) / WALK + m / JEEP;
      if (!best || min < best.min) best = { min, legs: [{ r, a: p.i, b: q.i, m, walk: p.d }], end: q.d };
    }
    if (best) trips.push(best);
  }
  const groups = merge(trips);
  if (groups.length < 2 || groups[0].walk > 700) {
    for (const [r1, a] of from) for (const [r2, b] of to) {
      if (r1 === r2 || r1.name === r2.name) continue;
      let best = null;
      for (const x of meet(r1, r2)) for (const p of a) {
        const m1 = ride(r1, p.i, x.i);
        if (m1 < MIN_RIDE || m1 > far) continue;
        for (const q of b) {
          const m2 = ride(r2, x.j, q.i);
          if (m2 < MIN_RIDE || m2 > far) continue;
          const min = (p.d + x.gap + q.d) / WALK + (m1 + m2) / JEEP + SWAP_MIN;
          if (!best || min < best.min) best = { min, legs: [{ r: r1, a: p.i, b: x.i, m: m1, walk: p.d }, { r: r2, a: x.j, b: q.i, m: m2, walk: x.gap }], end: q.d };
        }
      }
      if (best) trips.push(best);
    }
  }
  const out = [];
  for (const g of merge(trips)) {
    if (out.length && g.min > out[0].min * 2) break;      // much slower than the best: not worth showing
    if (out.some(o => o.min <= g.min && o.fare <= g.fare && o.walk <= g.walk + 150)) continue;   // another is as quick, cheap and short
    out.push(g);
    if (out.length === max) break;
  }
  return out;
}

/* one trip per shape: same number of rides, about the same distances and time; the routes of each ride become a choice */
function merge(trips) {
  trips.sort((x, y) => x.min - y.min);
  const out = [];
  for (const t of trips) {
    t.fare = t.legs.reduce((sum, l) => sum + fare(l.m), 0);
    t.walk = t.legs.reduce((sum, l) => sum + l.walk, 0) + t.end;
    const g = out.find(g => g.legs.length === t.legs.length && g.fare === t.fare && Math.abs(g.min - t.min) < 4
      && g.legs.every((l, k) => Math.abs(l.m - t.legs[k].m) < 600));
    if (g) t.legs.forEach((l, k) => { if (!g.legs[k].also.some(r => r.name === l.r.name) && g.legs[k].r.name !== l.r.name) g.legs[k].also.push(l.r); });
    else out.push({ ...t, legs: t.legs.map(l => ({ ...l, also: [] })) });
  }
  return out;
}

export const legPath = l => slice(l.r, l.a, l.b);
export const legPoint = (l, end) => { const i = end ? l.b : l.a; return ll(l.r.xs[i], l.r.ys[i]); };

/* ------------------------------------------------------------------ the page */

const peso = n => '₱' + (Number.isInteger(n) ? n : n.toFixed(2));
const km = m => (m / 1000).toFixed(1) + ' km';
const metres = m => (m < 1000 ? Math.max(10, Math.round(m / 10) * 10) + ' m' : km(m));
const esc = t => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

async function geocode(q, signal) {
  const url = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=ph&bounded=1&viewbox=' + VIEW + '&q=' + encodeURIComponent(q);
  const r = await fetch(url, { signal, headers: { 'Accept-Language': 'en' } });
  if (!r.ok) throw new Error('lookup');
  const [hit] = await r.json();
  return hit ? { at: [+hit.lat, +hit.lon], label: hit.name || hit.display_name.split(',')[0] } : null;
}

function mount(root) {
  const L = window.L;
  const $ = s => root.querySelector(s);
  const form = $('.para-form'), status = $('.para-status'), list = $('.para-trips');
  const field = { from: $('#para-from'), to: $('#para-to') };
  const picked = { from: null, to: null };     // { at, label } once known
  let routes = [], lastLookup = 0, ctl = null, next = 'from';

  const map = L.map($('.para-map'), {
    center: [14.635, 121.03], zoom: 12, minZoom: 11, maxZoom: 17, scrollWheelZoom: false,
    dragging: !L.Browser.mobile, zoomSnap: 0.5,
    maxBounds: [[14.4, 120.85], [14.85, 121.3]],
  });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).once('load', () => { const still = root.querySelector('.para-map__still'); if (still) still.remove(); }).addTo(map);
  map.attributionControl.setPrefix(false);

  const base = L.layerGroup().addTo(map), trip = L.layerGroup().addTo(map), pins = L.layerGroup().addTo(map);
  const pin = (at, text, cls) => L.marker(at, { icon: L.divIcon({ className: 'para-pin ' + cls, html: '<span>' + text + '</span>', iconSize: null }), keyboard: false });

  function drawPins() {
    pins.clearLayers();
    if (picked.from) pin(picked.from.at, 'From', 'para-pin--from').addTo(pins);
    if (picked.to) pin(picked.to.at, 'To', 'para-pin--to').addTo(pins);
  }

  // the trips panel lies over the map's left side on a wide screen: keep the route clear of it
  const aside = () => (list.offsetParent && getComputedStyle(list).position === 'absolute' ? list.offsetWidth + 36 : 36);

  function say(text, busy) { status.textContent = text; status.toggleAttribute('data-busy', !!busy); }

  function show(t) {
    trip.clearLayers();
    const bounds = [];
    let at = picked.from.at;
    t.legs.forEach((l, k) => {
      const start = legPoint(l, false), path = legPath(l);
      L.polyline([at, start], { color: '#0f1f10', weight: 3, dashArray: '2 7', lineCap: 'round', opacity: .8 }).addTo(trip);
      L.polyline(path, { color: '#ffffff', weight: 9, opacity: 1 }).addTo(trip);
      L.polyline(path, { color: k ? '#3f9a2e' : '#1f6a1a', weight: 5, opacity: 1 }).addTo(trip);
      bounds.push(at, ...path);
      at = legPoint(l, true);
    });
    L.polyline([at, picked.to.at], { color: '#0f1f10', weight: 3, dashArray: '2 7', lineCap: 'round', opacity: .8 }).addTo(trip);
    bounds.push(picked.to.at);
    map.fitBounds(L.latLngBounds(bounds), { paddingTopLeft: [aside(), 36], paddingBottomRight: [36, 36], maxZoom: 16 });
  }

  function render(trips) {
    list.innerHTML = '';
    trips.forEach((t, n) => {
      const li = document.createElement('li');
      const jeeps = l => {
        const names = [l.r, ...l.also].map(r => '<b>' + esc(r.name) + '</b>');
        return names.length > 3 ? names.slice(0, 2).join(', ') + ' or ' + (names.length - 2) + ' other routes'
          : names.length > 1 ? names.slice(0, -1).join(', ') + ' or ' + names[names.length - 1] : names[0];
      };
      const there = picked.to.label === 'Pin on the map' ? 'the pin' : esc(picked.to.label);
      const steps = t.legs.map((l, k) => `<li>Walk ${metres(l.walk)}, ${k ? 'change to' : 'ride'} ${jeeps(l)} for ${km(l.m)}</li>`).join('')
        + `<li>Walk ${metres(t.end)} to ${there}</li>`;
      li.innerHTML = `<button type="button" class="para-trip" aria-pressed="${n === 0}">
          <span class="para-trip__top"><span>${t.legs.length === 1 ? 'One ride' : 'Two rides'}</span><span>About ${Math.round(t.min / 5) * 5 || 5} min</span></span>
          <span class="para-trip__fare">${peso(t.fare)}</span>
          <span class="para-trip__cut">${peso(Math.round(t.fare * 80) / 100)} for students, seniors and PWD</span>
        </button><ol class="para-steps">${steps}</ol>`;
      const b = li.querySelector('button');
      b.addEventListener('click', () => {
        list.querySelectorAll('.para-trip').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
        list.querySelectorAll(':scope > li').forEach(x => x.classList.toggle('is-open', x === li));
        show(t);
      });
      if (!n) li.classList.add('is-open');
      list.appendChild(li);
    });
    if (trips.length) show(trips[0]);
  }

  function go() {
    if (!picked.from || !picked.to) return;
    drawPins();
    say('Finding jeepneys…', true);
    setTimeout(found, 30);                    // let the status paint before the search
  }

  function found() {
    const trips = plan(routes, picked.from.at, picked.to.at);
    if (trips.length) {
      say(trips.length === 1 ? 'One way to get there on Para\'s routes.' : trips.length + ' ways to get there on Para\'s routes.');
      render(trips);
    } else {
      trip.clearLayers(); list.innerHTML = '';
      map.fitBounds(L.latLngBounds([picked.from.at, picked.to.at]), { padding: [60, 60], maxZoom: 15 });
      say('No route in Para\'s data reaches both places with at most one change. Try two places nearer the lines on the map.');
    }
  }

  async function lookup(which, signal) {
    const q = field[which].value.trim();
    if (picked[which] && picked[which].label === q) return picked[which];
    if (!q) throw new Error('empty:' + which);
    const wait = 1100 - (Date.now() - lastLookup);              // Nominatim asks for one request a second at most
    if (wait > 0) await new Promise(r => setTimeout(r, wait));
    lastLookup = Date.now();
    const hit = await geocode(q, signal);
    if (!hit) throw new Error('none:' + which);
    hit.label = q;
    return hit;
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (ctl) ctl.abort();
    ctl = new AbortController();
    const signal = ctl.signal;
    try {
      say('Looking up the places on OpenStreetMap…', true);
      picked.from = await lookup('from', signal);
      picked.to = await lookup('to', signal);
      go();
    } catch (err) {
      if (signal.aborted) return;
      const [kind, which] = String(err.message).split(':');
      const name = which === 'to' ? 'where you are going' : 'where you start';
      if (kind === 'empty') { say('Type ' + name + ', or tap the map.'); field[which].focus(); }
      else if (kind === 'none') { say('OpenStreetMap has no “' + field[which].value.trim() + '” in Metro Manila. Try a landmark or a street, or tap the map.'); field[which].focus(); }
      else say('OpenStreetMap did not answer. Try again in a moment, or tap the map.');
    }
  });

  Object.entries(field).forEach(([k, el]) => el.addEventListener('input', () => { picked[k] = null; }));

  map.on('click', e => {
    const which = !picked.from || next === 'from' ? 'from' : 'to';
    if (which === 'from') {                  // a new trip: forget the old destination
      picked.to = null; field.to.value = ''; trip.clearLayers(); list.innerHTML = '';
    }
    picked[which] = { at: [e.latlng.lat, e.latlng.lng], label: 'the pin' };
    field[which].value = 'Pin on the map';
    picked[which].label = 'Pin on the map';
    next = which === 'from' ? 'to' : 'from';
    drawPins();
    if (picked.from && picked.to) go();
    else say('Now tap where you are going.');
  });

  root.querySelectorAll('[data-trip]').forEach(b => b.addEventListener('click', e => {
    if (!routes.length) return;            // still loading: the click is replayed once the routes are in
    const [a, b2] = JSON.parse(b.dataset.trip);
    picked.from = { at: a.at, label: a.label }; picked.to = { at: b2.at, label: b2.label };
    field.from.value = a.label; field.to.value = b2.label;
    next = 'from';
    go();
  }));

  fetch(root.dataset.routes).then(r => r.json()).then(d => {
    routes = prepare(d.routes);
    d.routes.forEach(r => L.polyline(r.c, { color: '#0f1f10', weight: 1.5, opacity: .35, interactive: false }).addTo(base));
    root.classList.add('is-ready');
    const ask = root.__pending || (root.__auto ? root.querySelector('[data-trip]') : null);   // pointing at the map shows the first example
    root.__pending = null;
    if (ask && ask.tagName === 'FORM') ask.requestSubmit(); else if (ask) ask.click();
  }).catch(() => say('The route data did not load. Reload the page to try again.'));
}

/* the live map, its tiles and the routes load when someone reaches for it (points at or taps the map,
   types, or picks an example), not on scroll: a visitor who only reads sends nothing to OpenStreetMap */
const root = document.querySelector('[data-para]');
if (root) {
  let started = false;
  const start = () => {
    if (started) return;
    started = true;
    root.querySelector('.para-status').textContent = 'Loading the map…';
    if (window.L) return mount(root);
    const s = document.createElement('script');
    s.src = root.dataset.leaflet;
    s.onload = () => mount(root);
    s.onerror = () => { root.querySelector('.para-status').textContent = 'The map did not load. Reload the page to try again.'; };
    document.head.appendChild(s);
  };
  const wrap = root.querySelector('.para-mapwrap');
  const point = () => { if (!started) root.__auto = true; start(); };
  wrap.addEventListener('pointerenter', point, { once: true });
  wrap.addEventListener('pointerdown', point, { once: true });
  root.addEventListener('focusin', e => { if (e.target.matches('input')) start(); });
  root.addEventListener('click', e => {
    const chip = e.target.closest('[data-trip]');
    if (chip && !root.classList.contains('is-ready')) { root.__pending = chip; start(); }
  });
  root.querySelector('.para-form').addEventListener('submit', e => {
    if (root.classList.contains('is-ready')) return;
    e.preventDefault(); e.stopImmediatePropagation(); root.__pending = e.target; start();
  }, true);
}
