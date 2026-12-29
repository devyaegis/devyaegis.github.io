// The page's own motion and the one toy: reveals, the commit rail, scrambled kickers, the system map,
// tilting screenshots and the hero's check-in. Everything is skipped under reduced motion except the
// check-in and the map's highlight, which are interaction, not decoration.
window.__fx = 1;
const root = document.documentElement;
const fx = root.classList.contains('fx');
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

// reveal once on view
const io = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return;
  e.target.classList.add('in');
  io.unobserve(e.target);
}), { rootMargin: '0px 0px -12% 0px' });
$$('[data-in]').forEach(el => io.observe(el));

// kickers scramble to their text when they come in; rail nodes pop
const GLYPHS = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789';
function scramble(el) {
  const text = el.textContent;
  el.setAttribute('aria-label', text);
  let f = 0;
  const frames = 22;
  const tick = () => {
    f++;
    const done = Math.floor((f / frames) * text.length);
    el.textContent = [...text].map((c, i) => (i < done || /[\s·/]/.test(c)) ? c : GLYPHS[Math.random() * GLYPHS.length | 0]).join('');
    if (f < frames) setTimeout(tick, 32); else el.textContent = text;
  };
  tick();
}
const seen = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return;
  const el = e.target;
  if (el.matches('[data-scramble]')) scramble(el); else el.classList.add('is-seen');
  seen.unobserve(el);
}), { rootMargin: '0px 0px -20% 0px' });
if (fx) $$('[data-scramble], .sec[data-node]').forEach(el => seen.observe(el));

// the commit rail fills with the page
let ticking = false;
const progress = () => {
  ticking = false;
  const max = root.scrollHeight - innerHeight;
  root.style.setProperty('--prog', max > 0 ? (scrollY / max).toFixed(4) : 0);
};
addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(progress); } }, { passive: true });
progress();

// the nav's chapter dot fills while you read that chapter
const links = new Map($$('.nav__link[data-nav]').map(a => [a.dataset.nav, a]));
const chapterIo = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return;
  const ch = e.target.dataset.chapter;
  links.forEach((a, k) => a.classList.toggle('is-active', k === ch));
}), { rootMargin: '-50% 0px -49% 0px' });
$$('main > section').forEach(s => chapterIo.observe(s));
// sections without a chapter (hero, about, map) clear the dots
$$('main > section:not([data-chapter])').forEach(s => {
  new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) links.forEach(a => a.classList.remove('is-active')); }),
    { rootMargin: '-50% 0px -49% 0px' }).observe(s);
});

// screenshots lean toward the pointer and zoom where it points
if (fx && matchMedia('(hover: hover) and (pointer: fine)').matches) {
  $$('.tilt').forEach(el => {
    el.addEventListener('pointermove', ev => {
      const r = el.getBoundingClientRect();
      const x = (ev.clientX - r.left) / r.width, y = (ev.clientY - r.top) / r.height;
      el.style.setProperty('--rx', `${((0.5 - y) * 3).toFixed(2)}deg`);
      el.style.setProperty('--ry', `${((x - 0.5) * 4).toFixed(2)}deg`);
      el.style.setProperty('--px', `${(x * 100).toFixed(1)}%`);
      el.style.setProperty('--py', `${(y * 100).toFixed(1)}%`);
    });
    el.addEventListener('pointerleave', () => ['--rx', '--ry'].forEach(p => el.style.removeProperty(p)));
  });
}

// the system map: point at a project to light what it reads and what reads it
const svg = document.querySelector('.sysmap svg');
let focusNode = () => {};
if (svg) {
  const edges = $$('.medge', svg);
  const node = id => svg.querySelector(`.mnode[data-id="${id}"]`);
  const off = () => { svg.classList.remove('is-focus'); $$('.on', svg).forEach(x => x.classList.remove('on')); };
  const on = id => {
    off();
    svg.classList.add('is-focus');
    node(id)?.classList.add('on');
    edges.forEach(e => {
      if (e.dataset.a !== id && e.dataset.b !== id) return;
      e.classList.add('on');
      node(e.dataset.a === id ? e.dataset.b : e.dataset.a)?.classList.add('on');
    });
  };
  $$('.mnode', svg).forEach(n => {
    const id = n.dataset.id;
    n.addEventListener('pointerenter', () => on(id));
    n.addEventListener('pointerleave', off);
    n.addEventListener('focusin', () => on(id));
    n.addEventListener('focusout', off);
  });
  // "Find it on the map": scroll up to the diagram and light that project and its links for a while
  let timer = 0;
  focusNode = id => {
    clearTimeout(timer);
    on(id);
    timer = setTimeout(off, 4500);
  };
}
$$('[data-focus]').forEach(a => a.addEventListener('click', ev => {
  ev.preventDefault();
  const map = document.getElementById('map');
  map.classList.add('in');
  map.scrollIntoView({ behavior: fx ? 'smooth' : 'auto', block: 'start' });
  history.replaceState(null, '', '#map');
  setTimeout(() => {
    focusNode(a.dataset.focus);
    svg?.querySelector(`.mnode[data-id="${a.dataset.focus}"]`)?.focus({ preventScroll: true });
  }, fx ? 700 : 0);
}));

// hero: dashed lines join the four area tags around the headline
const title = document.querySelector('.hz__title');
if (title) {
  const lines = title.querySelector('.hz__links');
  const tags = $$('.hz__tag span', title);
  const draw = () => {
    if (getComputedStyle(lines).display === 'none') return;
    const r = title.getBoundingClientRect();
    const c = tags.map(t => { const b = t.getBoundingClientRect(); return [b.left + b.width / 2 - r.left, b.top + b.height / 2 - r.top]; });
    const cx = r.width / 2, cy = r.height / 2;
    // study -> money -> habits -> commute -> study, each arc bowing away from the middle
    const path = [0, 1, 3, 2, 0].slice(0, -1).map((k, i, arr) => {
      const [x1, y1] = c[k], [x2, y2] = c[[0, 1, 3, 2, 0][i + 1]];
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      const qx = mx + (mx - cx) * 0.35, qy = my + (my - cy) * 0.35;
      return `<path d="M${x1.toFixed(0)} ${y1.toFixed(0)}Q${qx.toFixed(0)} ${qy.toFixed(0)} ${x2.toFixed(0)} ${y2.toFixed(0)}"/>`;
    }).join('');
    lines.innerHTML = path;
  };
  new ResizeObserver(draw).observe(title);
  document.fonts?.ready.then(draw);
}

// the hero's habit card: check in for today, kept in this browser only
const card = document.querySelector('.hcard');
if (card) {
  const KEY = 'gc-portfolio-checkin';
  const d = new Date();
  const today = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  const cell = card.querySelector('.hcard__today');
  const btn = card.querySelector('.hcard__btn');
  const num = card.querySelector('.hcard__streak b');
  let on = false;
  try { on = localStorage.getItem(KEY) === today; } catch { /* storage off: it still works for this visit */ }
  const render = pop => {
    if (on) cell.dataset.l = '4'; else delete cell.dataset.l;
    btn.setAttribute('aria-pressed', on);
    btn.textContent = on ? 'Checked in ✓' : 'Check in today';
    num.textContent = 37 + (on ? 1 : 0);
    if (pop && fx) { cell.classList.remove('pop'); void cell.offsetWidth; cell.classList.add('pop'); }
  };
  const toggle = () => {
    on = !on;
    try { on ? localStorage.setItem(KEY, today) : localStorage.removeItem(KEY); } catch { /* ignore */ }
    render(true);
  };
  btn.addEventListener('click', toggle);
  cell.addEventListener('click', toggle);
  render(false);
  // the streak counts up while the grid fills in
  if (fx) {
    const end = +num.textContent, t0 = performance.now() + 450, live = num.parentElement;
    live.setAttribute('aria-live', 'off');
    num.textContent = '0';
    const step = t => {
      const k = Math.min(1, Math.max(0, (t - t0) / 900));
      num.textContent = Math.round(end * (1 - (1 - k) ** 3));
      if (k < 1) requestAnimationFrame(step); else live.setAttribute('aria-live', 'polite');
    };
    requestAnimationFrame(step);
  }
}

// ---------------------------------------------------------------- the apps that run on the page
// Surplus: the picture turns into the running app, full width under its text
$$('[data-run]').forEach(btn => btn.addEventListener('click', () => {
  const shot = btn.closest('.shot');
  shot.classList.remove('tilt');
  ['--rx', '--ry'].forEach(p => shot.style.removeProperty(p));
  shot.classList.add('is-running');
  const bar = document.createElement('div');
  bar.className = 'shot__bar';
  bar.innerHTML = `<b></b><span>Running on this page. Your numbers stay in this browser.</span><a class="mono" href="${btn.dataset.run}" target="_blank" rel="noopener">Full screen ↗</a><button type="button">Close</button>`;
  bar.querySelector('b').textContent = btn.dataset.title;
  const frame = document.createElement('iframe');
  frame.className = 'shot__frame';
  frame.title = `${btn.dataset.title}, running`;
  frame.src = btn.dataset.run;
  shot.append(bar, frame);
  bar.querySelector('button').addEventListener('click', () => {
    bar.remove(); frame.remove();
    shot.classList.remove('is-running');
    shot.classList.add('tilt');
    btn.focus();
  });
  shot.scrollIntoView({ behavior: fx ? 'smooth' : 'auto', block: 'center' });
  frame.focus();
}));

// cards: the app opens in a window over the page
const dlg = document.querySelector('.appdlg');
if (dlg) {
  const frame = dlg.querySelector('iframe');
  let opener = null;
  $$('[data-app]').forEach(btn => btn.addEventListener('click', () => {
    opener = btn;
    dlg.querySelector('.appdlg__t').textContent = btn.dataset.title;
    dlg.querySelector('.appdlg__note').textContent = btn.dataset.note || '';
    dlg.querySelector('.appdlg__open').href = btn.dataset.app;
    frame.title = btn.dataset.title;
    frame.src = btn.dataset.app;
    dlg.showModal();
    root.style.overflow = 'hidden';
  }));
  dlg.querySelector('.appdlg__x').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });   // the backdrop
  dlg.addEventListener('close', () => {
    frame.src = 'about:blank';
    root.style.overflow = '';
    opener?.focus();
  });
}

// Who I am: wind over sand. Low ripples creep along while loose grains blow across them in slow gusts.
// It draws only while the section is on screen; under reduced motion it is one still frame.
const sand = document.querySelector('.sand');
if (sand) {
  const g = sand.getContext('2d');
  let W = 0, H = 0, grains = [], raf = 0, last = 0, t = 0;
  const TONES = ['#d9b566', '#c79d4b', '#fffaf0'];
  const size = () => {
    const d = Math.min(devicePixelRatio || 1, 1.5);
    W = sand.clientWidth; H = sand.clientHeight;
    sand.width = W * d; sand.height = H * d;
    g.setTransform(d, 0, 0, d, 0, 0);
    const n = Math.min(900, Math.round(W * H / 1150));
    grains = Array.from({ length: n }, (_, i) => ({ x: Math.random() * W, y: Math.random() * H, r: .6 + Math.random() * 1.1, v: 9 + Math.random() * 26, p: Math.random() * 6.3, c: TONES[i % 3] }));
    draw(0);
  };
  // the height of a ripple at x: three slow waves, so no two crests match
  const crest = (x, k) => Math.sin(x * .0052 + k * .9 + t * .16) * 13 + Math.sin(x * .0127 - k * 1.7 + t * .11) * 6 + Math.sin(x * .0021 + k * .35 - t * .07) * 20;
  const draw = dt => {
    t += dt;
    g.clearRect(0, 0, W, H);
    const gap = 58;
    for (let k = -1; k * gap < H + 40; k++) {
      const y0 = k * gap;
      for (const [off, col, w] of [[3, 'rgb(205 164 82 / .07)', 16], [1, 'rgb(205 164 82 / .08)', 7], [-7, 'rgb(255 251 240 / .22)', 8]]) {
        g.beginPath();
        for (let x = -20; x <= W + 20; x += 20) g.lineTo(x, y0 + off + crest(x, k));
        g.strokeStyle = col; g.lineWidth = w; g.stroke();
      }
    }
    const gust = .65 + .5 * Math.sin(t * .35) + .25 * Math.sin(t * .83);
    for (const s of grains) {
      s.x += s.v * gust * dt;
      s.y += Math.sin(t * .9 + s.p) * 3.2 * dt;
      if (s.x > W + 4) { s.x = -4; s.y = Math.random() * H; }
      if (s.x < -6) s.x = W;
      g.globalAlpha = .42 + .28 * Math.sin(t * .7 + s.p);
      g.fillStyle = s.c;
      g.beginPath(); g.ellipse(s.x, s.y, s.r * 1.5, s.r, 0, 0, 6.3); g.fill();
    }
    g.globalAlpha = 1;
  };
  const step = now => {
    raf = requestAnimationFrame(step);
    if (now - last < 30) return;                       // about 30 frames a second is plenty for sand
    draw(Math.min((now - last) / 1000, .06));
    last = now;
  };
  new ResizeObserver(size).observe(sand);
  if (fx) new IntersectionObserver(([e]) => {
    cancelAnimationFrame(raf);
    if (e.isIntersecting) { last = performance.now(); raf = requestAnimationFrame(step); }
  }).observe(sand);
}
