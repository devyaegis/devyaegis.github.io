/* The wall calendar: a month with your own plans in it, Philippine holidays and the moon.
   Times are Philippine time (UTC+8, no daylight saving). */
'use strict';

const Cal = (() => {
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const two = n => String(n).padStart(2, '0'), iso = (y, m, d) => `${y}-${two(m)}-${two(d)}`;
  const length = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate(), weekday = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const shift = (y, m, by) => { const k = y * 12 + m - 1 + by; return [Math.floor(k / 12), k % 12 + 1]; };

  /* Holidays as proclaimed. 2027: Proclamation No. 1427, s. 2026. 2026: No. 1006, s. 2025, with 1189 (Eid'l Fitr) and
     1264 (Eid'l Adha). Eid'l Fitr and Eid'l Adha 2027 come in proclamations of their own: add them here, and drop PENDING, when they do. R regular, S special non-working, W special working (not printed in red). */
  const PENDING = { 2027: "Not proclaimed yet: Eid'l Fitr (about 9 or 10 March) and Eid'l Adha (about 16 or 17 May)." };
  const PROCLAIMED = {
    2026: { '01-01': ["New Year's Day", 'R'], '02-17': ['Chinese New Year', 'S'], '02-25': ['EDSA Anniversary', 'W'], '03-20': ["Eid'l Fitr", 'R'], '04-02': ['Maundy Thursday', 'R'], '04-03': ['Good Friday', 'R'], '04-04': ['Black Saturday', 'S'],
      '04-09': ['Araw ng Kagitingan', 'R'], '05-01': ['Labor Day', 'R'], '05-27': ["Eid'l Adha", 'R'], '06-12': ['Independence Day', 'R'], '08-21': ['Ninoy Aquino Day', 'S'], '08-31': ['National Heroes Day', 'R'], '11-01': ["All Saints' Day", 'S'],
      '11-02': ["All Souls' Day", 'S'], '11-30': ['Bonifacio Day', 'R'], '12-08': ['Immaculate Conception', 'S'], '12-24': ['Christmas Eve', 'S'], '12-25': ['Christmas Day', 'R'], '12-30': ['Rizal Day', 'R'], '12-31': ['Last Day of the Year', 'S'] },
    2027: { '01-01': ["New Year's Day", 'R'], '02-06': ['Chinese New Year', 'S'], '02-25': ['EDSA Anniversary', 'W'], '03-25': ['Maundy Thursday', 'R'], '03-26': ['Good Friday', 'R'], '03-27': ['Black Saturday', 'S'],
      '04-09': ['Araw ng Kagitingan', 'R'], '05-01': ['Labor Day', 'R'], '06-12': ['Independence Day', 'R'], '08-21': ['Ninoy Aquino Day', 'S'], '08-30': ['National Heroes Day', 'R'], '11-01': ["All Saints' Day", 'S'],
      '11-02': ["All Souls' Day", 'S'], '11-30': ['Bonifacio Day', 'R'], '12-08': ['Immaculate Conception', 'S'], '12-24': ['Christmas Eve', 'S'], '12-25': ['Christmas Day', 'R'], '12-30': ['Rizal Day', 'R'], '12-31': ['Last Day of the Year', 'S'] }
  };
  function easter(y) { const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114; return [Math.floor(n / 31), n % 31 + 1]; }
  /* { days: { 'MM-DD': [name, type] }, official } Other years: the ones the law fixes by date or rule, marked as not official. */
  function holidays(y) {
    if (PROCLAIMED[y]) return { days: PROCLAIMED[y], official: true, pending: PENDING[y] || '' };
    const [em, ed] = easter(y), back = n => { const d = new Date(Date.UTC(y, em - 1, ed - n)); return `${two(d.getUTCMonth() + 1)}-${two(d.getUTCDate())}`; }, heroes = 31 - (weekday(y, 8, 31) + 6) % 7;
    return { official: false, days: { '01-01': ["New Year's Day", 'R'], [back(3)]: ['Maundy Thursday', 'R'], [back(2)]: ['Good Friday', 'R'], '04-09': ['Araw ng Kagitingan', 'R'], '05-01': ['Labor Day', 'R'], '06-12': ['Independence Day', 'R'],
      '08-21': ['Ninoy Aquino Day', 'S'], [`08-${heroes}`]: ['National Heroes Day', 'R'], '11-01': ["All Saints' Day", 'S'], '11-30': ['Bonifacio Day', 'R'], '12-08': ['Immaculate Conception', 'S'], '12-25': ['Christmas Day', 'R'], '12-30': ['Rizal Day', 'R'], '12-31': ['Last Day of the Year', 'S'] } };
  }
  const red = (y, m, d) => { const h = holidays(y).days[`${two(m)}-${two(d)}`]; return weekday(y, m, d) === 0 || !!(h && h[1] !== 'W'); };

  /* Moon phases (Meeus, Astronomical Algorithms ch. 49, all terms). Checked against the JPL DE421 ephemeris (Skyfield) for 2024 to 2035. */
  const PHASES = ['New moon', 'First quarter', 'Full moon', 'Last quarter'];
  function phase(k, q) {
    const T = k / 1236.85, r = x => x * Math.PI / 180, s = x => Math.sin(r(x)), c = x => Math.cos(r(x)), E = 1 - .002516 * T - .0000074 * T * T;
    let j = 2451550.09766 + 29.530588861 * k + .00015437 * T * T - .00000015 * T ** 3;
    const M = 2.5534 + 29.1053567 * k - .0000014 * T * T, N = 201.5643 + 385.81693528 * k + .0107582 * T * T, F = 160.7108 + 390.67050284 * k - .0016118 * T * T, O = 124.7746 - 1.56375588 * k + .0020672 * T * T;
    if (q === 0 || q === 2) {
      const a = q ? [-.40614, .17302, .01614, .01043, .00734, -.00515, .00209] : [-.4072, .17241, .01608, .01039, .00739, -.00514, .00208];
      j += a[0] * s(N) + a[1] * E * s(M) + a[2] * s(2 * N) + a[3] * s(2 * F) + a[4] * E * s(N - M) + a[5] * E * s(N + M) + a[6] * E * E * s(2 * M) - .00111 * s(N - 2 * F) - .00057 * s(N + 2 * F) + .00056 * E * s(2 * N + M)
        - .00042 * s(3 * N) + .00042 * E * s(M + 2 * F) + .00038 * E * s(M - 2 * F) - .00024 * E * s(2 * N - M) - .00017 * s(O) - .00007 * s(N + 2 * M)
        + .00004 * s(2 * N - 2 * F) + .00004 * s(3 * M) + .00003 * s(N + M - 2 * F) + .00003 * s(2 * N + 2 * F) - .00003 * s(N + M + 2 * F) + .00003 * s(N - M + 2 * F) - .00002 * s(N - M - 2 * F) - .00002 * s(3 * N + M) + .00002 * s(4 * N);
    } else {
      j += -.62801 * s(N) + .17172 * E * s(M) - .01183 * E * s(N + M) + .00862 * s(2 * N) + .00804 * s(2 * F) + .00454 * E * s(N - M) + .00204 * E * E * s(2 * M) - .0018 * s(N - 2 * F) - .0007 * s(N + 2 * F) - .0004 * s(3 * N)
        - .00034 * E * s(2 * N - M) + .00032 * E * s(M + 2 * F) + .00032 * E * s(M - 2 * F) - .00028 * E * E * s(N + 2 * M) + .00027 * E * s(2 * N + M) - .00017 * s(O)
        - .00005 * s(N - M - 2 * F) + .00004 * s(2 * N + 2 * F) - .00004 * s(N + M + 2 * F) + .00004 * s(N - 2 * M) + .00003 * s(N + M - 2 * F) + .00003 * s(3 * M) + .00002 * s(2 * N - 2 * F) + .00002 * s(N - M + 2 * F) - .00002 * s(3 * N + M);
      const w = .00306 - .00038 * E * c(M) + .00026 * c(N) - .00002 * c(N - M) + .00002 * c(N + M) + .00002 * c(2 * F); j += q === 1 ? w : -w;
    }
    j += .000325 * s(299.77 + .107408 * k - .009173 * T * T) + .000165 * s(251.88 + .016321 * k) + .000164 * s(251.83 + 26.651886 * k) + .000126 * s(349.42 + 36.412478 * k) + .00011 * s(84.66 + 18.206239 * k)
      + .000062 * s(141.74 + 53.303771 * k) + .00006 * s(207.14 + 2.453732 * k) + .000056 * s(154.84 + 7.30686 * k) + .000047 * s(34.52 + 27.261239 * k) + .000042 * s(207.19 + .121824 * k) + .00004 * s(291.34 + 1.844379 * k)
      + .000037 * s(161.72 + 24.198154 * k) + .000035 * s(239.56 + 25.513099 * k) + .000023 * s(331.55 + 3.592518 * k);
    return (j - 2440587.5) * 86400000 - 69000;      // clock time runs about 69 seconds behind the theory's
  }
  // where a few seconds tip the rounding to the wrong minute: days shown a minute late, and a minute early (tests/make_moons.py)
  const LATE = '2024-03-03 2024-11-09 2024-12-01 2025-03-22 2026-01-26 2026-03-19 2026-05-10 2026-08-06 2026-12-31 2027-01-29 2027-02-14 2027-03-08 2027-09-23 2028-01-05 2028-03-26 2028-04-03 2029-08-02 2030-01-27 2030-08-21 2030-12-10 2031-04-30 2031-09-09 2031-10-23 2031-11-29 2032-09-26 2032-10-04 2033-01-08 2033-04-15 2033-10-23 2033-10-31 2033-11-29 2034-03-13 2034-12-03 2034-12-11', EARLY = '2025-08-23 2034-12-25 2035-03-10';
  /* The phases in a month: [{ q, name, d, time: '7:57 PM' }], in order. */
  function moons(y, m) {
    const k0 = Math.floor((y + (m - .5) / 12 - 2000) * 12.3685) - 1, out = [];
    for (let i = 0; i < 12; i++) { const k = k0 + i / 4, q = i % 4, t = new Date(Math.round((phase(k, q) + 8 * 3600000) / 60000) * 60000); if (t.getUTCFullYear() === y && t.getUTCMonth() === m - 1) { const day = iso(y, m, t.getUTCDate()); t.setTime(t.getTime() + (EARLY.includes(day) - LATE.includes(day)) * 60000); const h = t.getUTCHours(); out.push({ q, name: PHASES[q], d: t.getUTCDate(), time: `${h % 12 || 12}:${two(t.getUTCMinutes())} ${h < 12 ? 'AM' : 'PM'}` }); } }
    return out;
  }
  /* Your plans by date, from the agenda's own text ("Mon 04 Jan" has no year, so the month asked for settles it). */
  function plans(text, y) {
    const days = {}; let at = '', overdue = [];
    for (const b of (typeof Render !== 'undefined' ? Render : require('./render.js')).parse(text)) {
      if (b.k === 'day') { const g = b.text.match(/ (\d{2}) (\w{3})$/); at = b.text === 'Overdue' ? 'late' : g ? iso(y, MONTHS.findIndex(x => x.startsWith(g[2])) + 1, +g[1]) : ''; }
      else if (b.k === 'items' && at) { if (at === 'late') overdue = b.items; else days[at] = (days[at] || []).concat(b.items); }
    }
    return { days, overdue };
  }
  return { MONTHS, DAYS, PHASES, iso, length, weekday, shift, holidays, easter, red, moons, plans };
})();
if (typeof module !== 'undefined') module.exports = Cal;
