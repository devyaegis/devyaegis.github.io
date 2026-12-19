/* Para PH, live: the shortest-trip search from Para's AWS Lambda routing engine, run in the browser.
   The network is the Lambda's own (853 LTFRB jeepney, bus and UV Express routes, linked by short walks)
   plus LRT-1, LRT-2 and MRT-3 in station order. Like the Lambda it runs Dijkstra on minutes; on top of
   it, each vehicle you board costs a wait, the trip may start and end at any stop within 700 m, and
   every ride is charged at the fare in force (LTFRB from 28 September 2026; trains at beep card fares).
   Places come from OpenStreetMap's Nominatim API, the map from OpenStreetMap's tiles. */

const WALK = 70;            // metres a minute on foot
const DETOUR = 1.3;         // streets are longer than a straight line
const REACH = 700;          // furthest walk to the first stop or from the last, metres
const WAIT = [0, 5, 7, 8, 5];   // minutes waiting to board: walk, jeepney, bus, UV Express, train
const CHANGE = 5;            // minutes added to every boarding while searching, so a change has to be worth it
const KIND = ['walk', 'jeepney', 'bus', 'UV Express', 'train'];
const LAT0 = 14.6, KX = 111320 * Math.cos(LAT0 * Math.PI / 180), KY = 110540;
const VIEW = '120.90,14.80,121.20,14.35';  // Metro Manila, as Nominatim's viewbox (left,top,right,bottom)
const CELL = 250;           // metres, the grid for finding nearby stops

/* ------------------------------------------------------------------ the network */

export function prepare(d) {
  const n = d.lat.length, E = d.edges, m = E.length / 4;
  const lat = Float64Array.from(d.lat, v => v / 1e5), lng = Float64Array.from(d.lng, v => v / 1e5);
  const xs = Float64Array.from(lng, v => v * KX), ys = Float64Array.from(lat, v => v * KY);
  const deg = new Uint32Array(n + 1);
  for (let i = 0; i < m; i++) { deg[E[4 * i]]++; deg[E[4 * i + 1]]++; }
  const head = new Uint32Array(n + 1);
  for (let i = 0; i < n; i++) head[i + 1] = head[i] + deg[i];
  const fill = head.slice(0, n), to = new Uint32Array(2 * m), w = new Float32Array(2 * m), rt = new Int32Array(2 * m);
  for (let i = 0; i < m; i++) {
    const a = E[4 * i], b = E[4 * i + 1], t = E[4 * i + 2] / 10, r = E[4 * i + 3];
    let k = fill[a]++; to[k] = b; w[k] = t; rt[k] = r;
    k = fill[b]++; to[k] = a; w[k] = t; rt[k] = r;
  }
  const grid = new Map();
  for (let i = 0; i < n; i++) {
    const key = Math.floor(xs[i] / CELL) + ',' + Math.floor(ys[i] / CELL);
    (grid.get(key) || grid.set(key, []).get(key)).push(i);
  }
  const route = d.routes.map(([name, type]) => ({ name, type }));
  const station = new Map(Object.entries(d.stations).map(([k, v]) => [+k, v.replace(' - ', ' – ')]));
  return { n, lat, lng, xs, ys, head, to, w, rt, grid, route, station };
}

function near(net, [la, ln], reach) {
  const x = ln * KX, y = la * KY, out = [];
  const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL), r = Math.ceil(reach / CELL);
  for (let gx = cx - r; gx <= cx + r; gx++) for (let gy = cy - r; gy <= cy + r; gy++) {
    const cell = net.grid.get(gx + ',' + gy);
    if (cell) for (const i of cell) {
      const dm = Math.hypot(net.xs[i] - x, net.ys[i] - y);
      if (dm <= reach) out.push([i, dm]);
    }
  }
  return out;
}

const metresBetween = (net, a, b) => Math.hypot(net.xs[a] - net.xs[b], net.ys[a] - net.ys[b]);

/* a small binary heap of [cost, state] */
class Heap {
  constructor() { this.c = []; this.s = []; }
  get size() { return this.c.length; }
  push(c, s) {
    const C = this.c, S = this.s; let i = C.length; C.push(c); S.push(s);
    while (i) { const p = (i - 1) >> 1; if (C[p] <= c) break; C[i] = C[p]; S[i] = S[p]; i = p; }
    C[i] = c; S[i] = s;
  }
  pop() {
    const C = this.c, S = this.s, top = S[0], c = C.pop(), s = S.pop(), n = C.length;
    if (n) {
      let i = 0;
      for (;;) {
        let k = 2 * i + 1; if (k >= n) break;
        if (k + 1 < n && C[k + 1] < C[k]) k++;
        if (C[k] >= c) break;
        C[i] = C[k]; S[i] = S[k]; i = k;
      }
      C[i] = c; S[i] = s;
    }
    return top;
  }
}

/* Dijkstra on minutes. A state is a stop and whether you arrived on board (state = 2 * stop + onBoard):
   taking a route's edge from a stop you walked to means boarding, which costs that vehicle's wait. */
function search(net, starts, ends, extra) {
  const S = 2 * net.n, cost = new Float64Array(S).fill(Infinity), prev = new Int32Array(S).fill(-1), via = new Int32Array(S).fill(-1);
  const heap = new Heap(), egress = new Map(ends.map(([i, dm]) => [i, dm * DETOUR / WALK]));
  for (const [i, dm] of starts) { const c = dm * DETOUR / WALK; if (c < cost[2 * i]) { cost[2 * i] = c; heap.push(c, 2 * i); } }
  let best = Infinity, end = -1;
  while (heap.size) {
    const s = heap.pop(), c = cost[s];
    if (c >= best) break;
    const u = s >> 1, on = s & 1;
    const out = egress.get(u);
    if (out !== undefined && c + out < best) { best = c + out; end = s; }
    for (let k = net.head[u]; k < net.head[u + 1]; k++) {
      const r = net.rt[k], v = net.to[k];
      let t = c + net.w[k], ns;
      if (r < 0) ns = 2 * v;
      else { if (!on) t += WAIT[net.route[r].type] + CHANGE + (extra[r] || 0); ns = 2 * v + 1; }
      if (t < cost[ns]) { cost[ns] = t; prev[ns] = s; via[ns] = k; heap.push(t, ns); }
    }
  }
  if (end < 0) return null;
  const steps = [];
  for (let s = end; prev[s] >= 0; s = prev[s]) steps.push({ from: prev[s] >> 1, to: s >> 1, k: via[s] });
  steps.reverse();
  const first = steps.length ? steps[0].from : end >> 1;
  return { steps, first, last: end >> 1 };
}

/* fares in force, by kind of vehicle and distance */
const quarter = v => Math.round(v * 4) / 4;
export function fare(type, line, metres, hops) {
  const km = Math.max(1, Math.ceil(metres / 1000));
  if (type === 1) return 14 + 2 * Math.max(0, km - 4);                       // traditional jeepney
  if (type === 2) return quarter(18 + 2.98 * Math.max(0, km - 5));           // air-conditioned city bus
  if (type === 3) return quarter(2.6 * km);                                  // UV Express, no minimum
  if (line === 'MRT-3') return hops <= 2 ? 13 : hops <= 4 ? 16 : hops <= 7 ? 20 : hops <= 10 ? 24 : 28;
  if (line === 'LRT-1') return Math.round(16.25 + 1.47 * metres / 1000);
  return Math.round(13.29 + 1.21 * metres / 1000);                           // LRT-2
}

/* the path as rides and walks, with distance, minutes and fare */
function legsOf(net, found, o, d) {
  const legs = [];
  const access = Math.hypot(net.xs[found.first] - o[1] * KX, net.ys[found.first] - o[0] * KY);
  let walk = access, walkMin = access * DETOUR / WALK, cur = null;
  for (const st of found.steps) {
    const r = net.rt[st.k], dm = metresBetween(net, st.from, st.to);
    if (r < 0) { cur = null; walk += dm; walkMin += net.w[st.k]; continue; }
    if (cur && cur.r === r) { cur.nodes.push(st.to); cur.m += dm; cur.min += net.w[st.k]; cur.hops++; continue; }
    cur = { r, route: net.route[r], walk, walkMin, nodes: [st.from, st.to], m: dm, min: net.w[st.k] + WAIT[net.route[r].type], hops: 1 };
    legs.push(cur); walk = 0; walkMin = 0;
  }
  const egress = Math.hypot(net.xs[found.last] - d[1] * KX, net.ys[found.last] - d[0] * KY);
  const endWalk = walk + egress, endMin = walkMin + egress * DETOUR / WALK;
  legs.forEach(l => { l.fare = fare(l.route.type, l.route.name, l.m, l.hops); l.cut = Math.round(l.fare * (l.route.type === 4 ? 50 : 80)) / 100; });
  const min = legs.reduce((s, l) => s + l.walkMin + l.min, 0) + endMin;
  return { legs, endWalk, min, fare: legs.reduce((s, l) => s + l.fare, 0), cut: Math.round(legs.reduce((s, l) => s + l.cut, 0) * 100) / 100 };
}

/* the quickest trip, then up to two more that board other routes */
export function plan(net, o, d, max = 3) {
  const starts = near(net, o, REACH), ends = near(net, d, REACH);
  const direct = Math.hypot((o[1] - d[1]) * KX, (o[0] - d[0]) * KY);
  const trips = [];
  if (direct <= 1500) trips.push({ legs: [], endWalk: direct, min: direct * DETOUR / WALK, fare: 0, cut: 0, walkOnly: true });
  if (!starts.length || !ends.length) return trips;
  const extra = {}, seen = new Set();
  for (let round = 0; round < max + 2 && trips.filter(t => !t.walkOnly).length < max; round++) {
    const found = search(net, starts, ends, extra);
    if (!found) break;
    const t = legsOf(net, found, o, d);
    if (!t.legs.length) break;
    const key = t.legs.map(l => l.r).join('|');
    t.legs.forEach(l => { extra[l.r] = (extra[l.r] || 0) + 20; });     // the next search looks for other routes
    if (seen.has(key)) continue;
    seen.add(key);
    const quickest = trips.find(x => !x.walkOnly);
    if (quickest && t.min > quickest.min * 1.6) break;
    // the same trip on a parallel route (two buses down EDSA) is one trip with a choice of route
    const twin = trips.find(x => !x.walkOnly && x.legs.length === t.legs.length && x.fare === t.fare && Math.abs(x.min - t.min) <= 3
      && x.legs.every((l, i) => l.route.type === t.legs[i].route.type && (l.route.type !== 4 || l.r === t.legs[i].r)));
    if (twin) { twin.legs.forEach((l, i) => { if (l.r !== t.legs[i].r) (l.alts = l.alts || []).push(t.legs[i].route.name); }); continue; }
    trips.push(t);
  }
  trips.sort((a, b) => a.min - b.min);
  // walking is shown only when it is about as quick as riding
  const ride = trips.find(t => !t.walkOnly);
  return trips.filter(t => !t.walkOnly || !ride || t.min <= ride.min * 1.15).slice(0, max);
}

/* ------------------------------------------------------------------ the page */

const peso = n => '₱' + (Number.isInteger(n) ? n : n.toFixed(2));
const km = m => (m / 1000).toFixed(1) + ' km';
const metres = m => (m < 1000 ? Math.max(10, Math.round(m / 10) * 10) + ' m' : km(m));
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const COLOR = ['#0f1f10', '#1f6a1a', '#b0601c', '#2b6693', '#0f1f10'];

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
  let net = null, lastLookup = 0, ctl = null, next = 'from', roadLayer = null, railLayer = null;
  const dim = on => { if (roadLayer) { roadLayer.setStyle({ opacity: on ? .16 : .38 }); railLayer.setStyle({ opacity: on ? .25 : .8 }); } };

  const map = L.map($('.para-map'), {
    center: [14.6, 121.03], zoom: 11.5, minZoom: 10.5, maxZoom: 17, scrollWheelZoom: false,
    dragging: !L.Browser.mobile, zoomSnap: 0.5, preferCanvas: true,
    maxBounds: [[14.25, 120.8], [14.95, 121.35]],
  });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).once('load', () => { const still = root.querySelector('.para-map__still'); if (still) still.remove(); }).addTo(map);
  map.attributionControl.setPrefix(false);

  const base = L.layerGroup().addTo(map), trip = L.layerGroup().addTo(map), pins = L.layerGroup().addTo(map);
  const pin = (at, text, cls) => L.marker(at, { icon: L.divIcon({ className: 'para-pin ' + cls, html: '<span>' + text + '</span>', iconSize: null }), keyboard: false });
  const P = i => [net.lat[i], net.lng[i]];

  function drawPins() {
    pins.clearLayers();
    if (picked.from) pin(picked.from.at, 'From', 'para-pin--from').addTo(pins);
    if (picked.to) pin(picked.to.at, 'To', 'para-pin--to').addTo(pins);
  }

  // the trips panel lies over the map's left side on a wide screen: keep the route clear of it
  const aside = () => (list.offsetParent && getComputedStyle(list).position === 'absolute' ? list.offsetWidth + 36 : 36);
  function say(text, busy) { status.textContent = text; status.toggleAttribute('data-busy', !!busy); }
  const dash = pts => L.polyline(pts, { color: '#0f1f10', weight: 3, dashArray: '2 7', lineCap: 'round', opacity: .85 }).addTo(trip);

  function show(t) {
    trip.clearLayers(); dim(true);
    const bounds = [picked.from.at, picked.to.at];
    let at = picked.from.at;
    t.legs.forEach(l => {
      const path = l.nodes.map(P);
      dash([at, path[0]]);
      L.polyline(path, { color: '#ffffff', weight: l.route.type === 4 ? 11 : 9, opacity: 1 }).addTo(trip);
      L.polyline(path, { color: COLOR[l.route.type], weight: l.route.type === 4 ? 7 : 5, opacity: 1 }).addTo(trip);
      bounds.push(...path);
      at = path[path.length - 1];
    });
    dash([at, picked.to.at]);
    map.fitBounds(L.latLngBounds(bounds), { paddingTopLeft: [aside(), 36], paddingBottomRight: [36, 36], maxZoom: 16 });
  }

  const there = () => (picked.to.label === 'Pin on the map' ? 'the pin' : esc(picked.to.label));
  function step(l, k) {
    const walk = l.walk >= 15 ? 'Walk ' + metres(l.walk) + ', ' : '';
    if (l.route.type === 4) {
      const a = net.station.get(l.nodes[0]), b = net.station.get(l.nodes[l.nodes.length - 1]);
      return `${walk}${k ? 'change to' : 'take'} the <b>${esc(l.route.name)}</b> from ${esc(a)} to ${esc(b)}, ${l.hops} ${l.hops === 1 ? 'station' : 'stations'}`;
    }
    const names = [l.route.name, ...(l.alts || [])].slice(0, 3).map(x => `<b>${esc(x)}</b>`);
    const which = names.length > 1 ? names.slice(0, -1).join(', ') + ' or ' + names[names.length - 1] : names[0];
    return `${walk}${k ? 'change to' : 'ride'} the ${KIND[l.route.type]} ${which} for ${km(l.m)}`;
  }
  const modes = t => [...new Set(t.legs.map(l => (l.route.type === 4 ? l.route.name : KIND[l.route.type])))];
  const summary = t => {
    if (t.walkOnly) return 'Walk';
    const m = modes(t);
    return m.length === 1 ? m[0][0].toUpperCase() + m[0].slice(1) + (t.legs.length > 1 ? ' and a change' : '') : m.map((x, i) => (i ? x : x[0].toUpperCase() + x.slice(1))).join(', ').replace(/, ([^,]*)$/, ' and $1');
  };

  function render(trips) {
    list.innerHTML = '';
    trips.forEach((t, n) => {
      const li = document.createElement('li');
      const steps = t.walkOnly ? `<li>Walk ${metres(t.endWalk)} to ${there()}</li>`
        : t.legs.map((l, k) => `<li>${step(l, k)}</li>`).join('') + `<li>Walk ${metres(t.endWalk)} to ${there()}</li>`;
      li.innerHTML = `<button type="button" class="para-trip" aria-pressed="${n === 0}">
          <span class="para-trip__top"><span>${esc(summary(t))}</span><span>About ${Math.max(5, Math.round(t.min / 5) * 5)} min</span></span>
          <span class="para-trip__fare">${t.walkOnly ? 'Free' : peso(t.fare)}</span>
          ${t.walkOnly ? '' : `<span class="para-trip__cut">${peso(t.cut)} for students, seniors and PWD</span>`}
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
    say('Finding the quickest trip…', true);
    setTimeout(found, 30);                    // let the status paint before the search
  }

  function found() {
    const trips = plan(net, picked.from.at, picked.to.at);
    if (trips.length) {
      say(trips.length === 1 ? 'The quickest way, with fares in force.' : 'The quickest way and ' + (trips.length - 1) + ' more, with fares in force.');
      render(trips);
    } else {
      trip.clearLayers(); dim(false); list.innerHTML = '';
      map.fitBounds(L.latLngBounds([picked.from.at, picked.to.at]), { paddingTopLeft: [aside(), 60], paddingBottomRight: [60, 60], maxZoom: 15 });
      say('No jeepney, bus or train stop within 700 m of one of the places. Try a place in Metro Manila nearer a main road.');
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
    if (!net) return;
    const which = !picked.from || next === 'from' ? 'from' : 'to';
    if (which === 'from') {                  // a new trip: forget the old destination
      picked.to = null; field.to.value = ''; trip.clearLayers(); dim(false); list.innerHTML = '';
    }
    picked[which] = { at: [e.latlng.lat, e.latlng.lng], label: 'Pin on the map' };
    field[which].value = 'Pin on the map';
    next = which === 'from' ? 'to' : 'from';
    drawPins();
    if (picked.from && picked.to) go();
    else say('Now tap where you are going.');
  });

  root.querySelectorAll('[data-trip]').forEach(b => b.addEventListener('click', () => {
    if (!net) return;                        // still loading: the click is replayed once the network is in
    const [a, b2] = JSON.parse(b.dataset.trip);
    picked.from = { at: a.at, label: a.label }; picked.to = { at: b2.at, label: b2.label };
    field.from.value = a.label; field.to.value = b2.label;
    next = 'from';
    go();
  }));

  say('Loading the network: 853 routes and three train lines…', true);
  fetch(root.dataset.net).then(r => r.json()).then(d => {
    net = prepare(d);
    // the network, faint, and the three train lines over it
    const roads = [], rails = [];
    for (let u = 0; u < net.n; u++) for (let k = net.head[u]; k < net.head[u + 1]; k++) {
      const v = net.to[k], r = net.rt[k];
      if (r < 0 || v < u) continue;
      (net.route[r].type === 4 ? rails : roads).push([P(u), P(v)]);
    }
    roadLayer = L.polyline(roads, { color: '#1f6a1a', weight: 1.25, opacity: .38, interactive: false }).addTo(base);
    railLayer = L.polyline(rails, { color: '#0f1f10', weight: 3.5, opacity: .8, interactive: false }).addTo(base);
    root.classList.add('is-ready');
    say('Type two places, tap the map twice, or pick an example.');
    const ask = root.__pending || (root.__auto ? root.querySelector('[data-trip]') : null);   // pointing at the map shows the first example
    root.__pending = null;
    if (ask && ask.tagName === 'FORM') ask.requestSubmit(); else if (ask) ask.click();
  }).catch(() => say('The network did not load. Reload the page to try again.'));
}

/* the live map, its tiles and the network load when someone reaches for it (points at or taps the map,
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
