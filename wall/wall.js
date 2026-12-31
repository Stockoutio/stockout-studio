/* Play, then the wishlist, then follow. Nothing is loaded from other companies before a tap on what they show, nothing is counted. */
(() => {
  const $ = (s, r = document) => [...r.querySelectorAll(s)], calm = matchMedia('(prefers-reduced-motion: reduce)').matches, root = document.documentElement;
  const play = document.getElementById('play'), clip = document.getElementById('clip'), note = document.getElementById('steam'), rooms = [play, clip], busy = () => rooms.some((d) => d.open);
  const films = $('video'), dock = document.querySelector('.dock'), own = $('[data-own-buttons]'), ways = $('.follow .links a'), knob = document.querySelector('.still'); let moved = false, halt = calm, told = false;

  // the addresses: settings.txt at the top of the site; a mark from a clip's link (/?from=tt-0107) goes on with every link that leaves
  const q = new URLSearchParams(location.search), from = [q.get('from'), q.get('utm_content'), q.get('utm_source')].find((t) => t && /^[\w.-]{1,40}$/.test(t)), set = {};
  const links = () => $('a[data-to]').forEach((a) => {
    const to = set[a.dataset.to] || '', ok = /^https:\/\//.test(to), soon = a.querySelector('small');
    if (ok) { const u = new URL(to), p = u.searchParams; p.set('utm_source', set.from || 'stockout.studio'); p.set('utm_medium', 'home'); p.set('utm_campaign', a.dataset.for); p.set('utm_content', a.dataset.at); if (from) p.set('utm_term', from); a.href = u; a.target = '_blank'; a.rel = 'noopener'; } else { a.href = '#follow'; a.removeAttribute('target'); }
    if (soon) soon.hidden = ok; else a.hidden = !ok;
  });
  // the two switches in the same file. films = stills: none of our films is ever asked for, only pictures. game = an address: Play opens that one, and the small print says whose it is
  const switches = () => {
    if (/^still/i.test(set.films || '')) { halt = true; knob.hidden = true; }
    if (/^https:\/\//.test(set.game || '')) { $('a[data-play]').forEach((a) => { a.href = set.game; }); $('.last .small a').forEach((a) => a.before('The game comes from ' + new URL(set.game).hostname + ' when you press Play. ')); }
  };
  fetch('/settings.txt', { cache: 'no-cache' }).then((r) => { if (!r.ok) throw 0; return r.text(); }).then((t) => { for (const l of t.split(/\r?\n/)) { const m = l.match(/^\s*(\w+)\s*=\s*(\S+)\s*$/); if (m) set[m[1].toLowerCase()] = m[2]; } links(); switches(); }).catch(() => {}).then(() => { told = true; look(); });      // no film before the switches are known

  // the drawn ending: the picture stands there from the start. When it comes near, the same file is laid into the page itself, because only then can its parts move: the dotted line draws itself once, the wheel bobs, the smoke breathes. "Stop the films" and a visitor who asked for less motion keep all of it still
  const scene = document.querySelector('.scene'), way = () => scene.querySelector('#flight-path'); let laid = '';
  const lay = () => {
    const i = scene.querySelector('img'), src = i.currentSrc; if (!src || laid === src || !seen(scene, innerHeight)) return;
    if (halt) { const s = scene.querySelector('svg'); if (s) { s.remove(); i.style.opacity = ''; laid = ''; } return; } laid = src;      // stopped, and then the phone was turned: the plain picture knows which drawing fits
    fetch(src).then((r) => { if (!r.ok) throw 0; return r.text(); }).then((t) => {
      if (laid !== src) return;      // the phone was turned meanwhile: the other drawing is on its way or there already
      const s = new DOMParser().parseFromString(t, 'image/svg+xml').documentElement, was = scene.querySelector('svg'); if (s.nodeName !== 'svg' || !s.querySelector('#flight-path')) return;
      s.setAttribute('aria-hidden', 'true'); s.setAttribute('preserveAspectRatio', 'xMaxYMin slice'); if (was) was.remove(); scene.classList.remove('go'); scene.append(document.adoptNode(s)); way().style.opacity = 0; i.style.opacity = 0; move();
    }).catch(() => {});      // no line: the still picture is a good ending, the next turn tries again
  };
  const move = () => {
    const l = way(), on = scene.classList; if (!l) return; on.toggle('rest', halt || busy() || !seen(scene, 0)); if (halt) l.style.opacity = ''; if (halt || on.contains('go') || !seen(scene, -innerHeight * .3)) return;
    on.add('go'); const all = l.getAttribute('stroke-dasharray'), [a, b] = all.split(' ').map(Number), L = l.getTotalLength(), n = Math.ceil(L / (a + b)); let k = 0; l.setAttribute('stroke-dasharray', '0 ' + L); l.style.opacity = '';
    const t = setInterval(() => { if (++k < n && !halt) l.setAttribute('stroke-dasharray', `${a} ${b} `.repeat(k) + '0 ' + L); else { l.setAttribute('stroke-dasharray', all); clearInterval(t); } }, 70);
  };

  // films run only while they are in sight, the bar comes when the page's own buttons are gone. Asked by the watcher, by scrolling, by a lifted finger and once a second: if one sleeps, the next sees to it.
  const seen = (e, m) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.bottom > -m && r.top < innerHeight + m && r.right > -m && r.left < innerWidth + m; };
  const run = (v) => { if (halt || !told || busy()) return; if (!v.src) v.src = v.dataset.src; if (v.paused) v.play().then(() => v.classList.add('on')).catch(() => {}); };
  const look = () => {
    if (document.hidden) return; if (scrollY > 40) moved = true;                                  // .late: on the first screen these wait for the first scroll or the mouse
    for (const v of films) if (seen(v, -8)) { if (moved || !v.closest('.late')) run(v); } else if (!v.paused) v.pause();
    // where the bar does not fill the width (tablet, phone held sideways) it also makes way for the Follow buttons
    const under = dock.offsetWidth < innerWidth - 2 && ways.some((a) => { const r = a.getBoundingClientRect(); return r.top < innerHeight - 8 && r.bottom > innerHeight - 88; });
    dock.classList.toggle('on', !under && !own.some((o) => seen(o, 0))); lay(); move();
  };
  const show = () => knob.setAttribute('aria-pressed', halt); show();
  knob.addEventListener('click', () => { halt = !halt; show(); if (halt) { films.forEach((v) => v.pause()); move(); } else look(); });
  films.forEach((v) => { v.muted = true; v.closest('.poster').addEventListener('pointerenter', () => run(v)); });
  if ('IntersectionObserver' in window) { const io = new IntersectionObserver(look, { threshold: [0, .2] }); films.concat(own).forEach((e) => io.observe(e)); }
  for (const e of ['scroll', 'resize', 'touchend', 'pageshow']) addEventListener(e, look, { passive: true });
  if (document.readyState === 'complete') look(); else addEventListener('load', look); setInterval(look, 1000);

  // the game and the clips open over the page; the browser's back button, the bar's button and Escape all close them, and the visitor stands where they stood
  const open = (d, src, title, allow) => { const f = document.createElement('iframe'); f.title = title; f.allow = allow; f.referrerPolicy = 'strict-origin-when-cross-origin'; f.src = src; d.querySelector('.playroom').replaceChildren(f); root.classList.add('playing'); d.showModal(); history.pushState({ play: 1 }, ''); films.forEach((v) => v.pause()); return f; };
  const start = (a) => { const f = open(play, a.getAttribute('href'), 'Stunt Studio', 'autoplay; fullscreen; gamepad'); f.addEventListener('load', () => f.focus()); };
  const watch = (a) => open(clip, `https://www.youtube-nocookie.com/embed/${a.dataset.clip}?autoplay=1&playsinline=1&rel=0`, a.getAttribute('aria-label'), 'autoplay; encrypted-media; fullscreen; picture-in-picture');
  rooms.forEach((d) => d.addEventListener('close', () => { d.querySelector('.playroom').replaceChildren(); root.classList.remove('playing'); if (history.state && history.state.play) history.back(); look(); }));
  addEventListener('popstate', () => rooms.forEach((d) => { if (d.open) d.close(); }));
  if (history.state && history.state.play) history.replaceState(null, '');
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-play],[data-clip],[data-to="steam"],[data-close]'); if (!t || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if ('close' in t.dataset) t.closest('dialog').close(); else if (!play.showModal) return;      // a browser too old for this simply follows the link
    else if ('play' in t.dataset || 'clip' in t.dataset) { e.preventDefault(); if (!busy()) ('play' in t.dataset ? start : watch)(t); } else if (t.getAttribute('href') === '#follow') { e.preventDefault(); note.showModal(); }
  });
  note.addEventListener('click', (e) => { if (e.target === note) note.close(); });
  // with a mouse: a click beside the clip closes it; and a click into YouTube's player would keep the keyboard there, so it is fetched back and Escape still closes (whoever goes in with Tab stays in)
  if (matchMedia('(hover: hover)').matches) {
    let tab = 0; addEventListener('keydown', (e) => { if (e.key === 'Tab') tab = Date.now(); });
    clip.addEventListener('click', (e) => { if (!e.target.closest('button')) clip.close(); });
    addEventListener('blur', () => { if (clip.open && Date.now() - tab > 500) setTimeout(() => { const f = clip.querySelector('iframe'); if (f && document.activeElement === f) f.parentNode.focus(); }, 400); });
  }

  // the crash slider
  const s = document.getElementById('speed'), k = document.getElementById('kmh'), w = document.getElementById('verdict'), p = $('.shots img'), T = [[0, 'This is a truck.'], [20, 'That will buff out.'], [60, 'That will not buff out.'], [270, 'The chair is fine.']];
  const dial = () => { const i = +s.value; k.textContent = T[i][0]; w.textContent = T[i][1]; p.forEach((x, n) => { x.classList.toggle('on', n === i); x.loading = 'eager'; }); s.setAttribute('aria-valuetext', T[i][0] + ' km/h. ' + T[i][1]); };
  s.addEventListener('input', dial); dial();
})();
