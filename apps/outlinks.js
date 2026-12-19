// Inside the portfolio's frame, links to other sites open in a new tab (most news sites refuse to be framed).
document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('a[href]');
  if (!a || a.origin === location.origin) return;
  a.target = '_blank';
  a.rel = 'noopener';
}, true);
