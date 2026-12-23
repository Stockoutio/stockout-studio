/* Play, then the wishlist, then follow. Nothing is loaded from other companies, nothing is counted. */
(() => {
  const $ = (s, r = document) => [...r.querySelectorAll(s)], calm = matchMedia('(prefers-reduced-motion: reduce)').matches, root = document.documentElement;
  const play = document.getElementById('play'), note = document.getElementById('steam'), room = play.querySelector('.playroom');
  const films = $('video'), dock = document.querySelector('.dock'), own = $('[data-own-buttons]'), ways = $('.follow .links a'), knob = document.querySelector('.still'); let moved = false, halt = calm;

  // the addresses: settings.txt at the top of the site; a mark from a clip's link (/?from=tt-0107) goes on with every link that leaves
  const q = new URLSearchParams(location.search), from = [q.get('from'), q.get('utm_content'), q.get('utm_source')].find((t) => t && /^[\w.-]{1,40}$/.test(t)), set = {};
  const links = () => $('a[data-to]').forEach((a) => {
    const to = set[a.dataset.to] || '', ok = /^https:\/\//.test(to), soon = a.querySelector('small');
    if (ok) { const u = new URL(to), p = u.searchParams; p.set('utm_source', set.from || 'stockout.studio'); p.set('utm_medium', 'home'); p.set('utm_campaign', a.dataset.for); p.set('utm_content', a.dataset.at); if (from) p.set('utm_term', from); a.href = u; a.target = '_blank'; a.rel = 'noopener'; } else { a.href = '#follow'; a.removeAttribute('target'); }
    if (soon) soon.hidden = ok; else a.hidden = !ok;
  });
  fetch('/settings.txt', { cache: 'no-cache' }).then((r) => { if (!r.ok) throw 0; return r.text(); }).then((t) => { for (const l of t.split(/\r?\n/)) { const m = l.match(/^\s*(\w+)\s*=\s*(\S+)\s*$/); if (m) set[m[1].toLowerCase()] = m[2]; } links(); }).catch(() => {});

  // films run only while they are in sight, the bar comes when the page's own buttons are gone. Asked by the watcher, by scrolling, by a lifted finger and once a second: if one sleeps, the next sees to it.
  const seen = (e, m) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.bottom > -m && r.top < innerHeight + m && r.right > -m && r.left < innerWidth + m; };
  const run = (v) => { if (halt || play.open) return; if (!v.src) v.src = v.dataset.src; if (v.paused) v.play().then(() => v.classList.add('on')).catch(() => {}); };
  const look = () => {
    if (document.hidden) return; if (scrollY > 40) moved = true;                                  // .late: on the first screen these wait for the first scroll or the mouse
    for (const v of films) if (seen(v, -8)) { if (moved || !v.closest('.late')) run(v); } else if (!v.paused) v.pause();
    // where the bar does not fill the width (tablet, phone held sideways) it also makes way for the Follow buttons
    const under = dock.offsetWidth < innerWidth - 2 && ways.some((a) => { const r = a.getBoundingClientRect(); return r.top < innerHeight - 8 && r.bottom > innerHeight - 88; });
    dock.classList.toggle('on', !under && !own.some((o) => seen(o, 0)));
  };
  const show = () => knob.setAttribute('aria-pressed', halt); show();
  knob.addEventListener('click', () => { halt = !halt; show(); if (halt) films.forEach((v) => v.pause()); else look(); });
  films.forEach((v) => { v.muted = true; v.closest('.poster').addEventListener('pointerenter', () => run(v)); });
  if ('IntersectionObserver' in window) { const io = new IntersectionObserver(look, { threshold: [0, .2] }); films.concat(own).forEach((e) => io.observe(e)); }
  for (const e of ['scroll', 'resize', 'touchend', 'pageshow']) addEventListener(e, look, { passive: true });
  if (document.readyState === 'complete') look(); else addEventListener('load', look); setInterval(look, 1000);

  // the game opens over the page; the browser's back button and the bar's button both close it, and the visitor stands where they stood
  const start = () => { if (play.open) return; const f = document.createElement('iframe'); f.title = 'Stunt Studio'; f.allow = 'autoplay; fullscreen; gamepad'; f.src = '/stunt-studio/'; f.addEventListener('load', () => f.focus()); room.replaceChildren(f); root.classList.add('playing'); play.showModal(); history.pushState({ play: 1 }, ''); films.forEach((v) => v.pause()); };
  play.addEventListener('close', () => { room.replaceChildren(); root.classList.remove('playing'); if (history.state && history.state.play) history.back(); look(); });
  addEventListener('popstate', () => { if (play.open) play.close(); });
  if (history.state && history.state.play) history.replaceState(null, '');
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-play],[data-to="steam"],[data-close]'); if (!t || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if ('close' in t.dataset) t.closest('dialog').close(); else if ('play' in t.dataset) { e.preventDefault(); start(); } else if (t.getAttribute('href') === '#follow') { e.preventDefault(); note.showModal(); }
  });
  note.addEventListener('click', (e) => { if (e.target === note) note.close(); });

  // the crash slider
  const s = document.getElementById('speed'), k = document.getElementById('kmh'), w = document.getElementById('verdict'), p = $('.shots img'), T = [[0, 'This is a truck.'], [20, 'That will buff out.'], [60, 'That will not buff out.'], [270, 'The chair is fine.']];
  const dial = () => { const i = +s.value; k.textContent = T[i][0]; w.textContent = T[i][1]; p.forEach((x, n) => { x.classList.toggle('on', n === i); x.loading = 'eager'; }); s.setAttribute('aria-valuetext', T[i][0] + ' km/h. ' + T[i][1]); };
  s.addEventListener('input', dial); dial();
})();
