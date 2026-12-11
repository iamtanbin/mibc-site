// Shared behaviour for the flagship event pages: phone menu, edition tabs, gallery arrows, footer and newsletter.
(() => {
  document.documentElement.classList.add('js');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = id => document.getElementById(id);

  // Phone menu
  const burger = document.querySelector('.burger'), sheet = $('sheet');
  const setMenu = open => { burger.setAttribute('aria-expanded', open); burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu'); sheet.classList.toggle('open', open); document.documentElement.style.overflow = open ? 'hidden' : ''; };
  burger.addEventListener('click', () => setMenu(burger.getAttribute('aria-expanded') !== 'true'));
  sheet.querySelectorAll('a').forEach(a => a.addEventListener('click', () => setMenu(false)));
  addEventListener('keydown', e => { if (e.key === 'Escape' && burger.getAttribute('aria-expanded') === 'true') { setMenu(false); burger.focus(); } });

  // Edition tabs: click, or use the arrow keys once a tab has focus.
  const tabs = [...document.querySelectorAll('.tabs [role="tab"]')];
  const pick = (t, focus) => {
    tabs.forEach(x => { const on = x === t; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; $(x.getAttribute('aria-controls')).hidden = !on; });
    if (focus) t.focus();
    const bar = t.parentElement; if (bar.scrollWidth > bar.clientWidth) bar.scrollTo({ left: t.offsetLeft - bar.offsetLeft - 16, behavior: reduce ? 'auto' : 'smooth' });
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => pick(t));
    t.addEventListener('keydown', e => {
      const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (k) { e.preventDefault(); pick(tabs[(i + k + tabs.length) % tabs.length], true); }
      if (e.key === 'Home') { e.preventDefault(); pick(tabs[0], true); } if (e.key === 'End') { e.preventDefault(); pick(tabs[tabs.length - 1], true); }
    });
  });
  // Rows in the "at a glance" table open their edition above.
  document.querySelectorAll('.tbl [data-ed]').forEach(a => a.addEventListener('click', () => { const t = tabs.find(x => x.getAttribute('aria-controls') === a.dataset.ed); if (t) pick(t); }));

  // Gallery arrows
  const strip = $('strip');
  document.querySelectorAll('[data-strip]').forEach(b => b.addEventListener('click', () => strip.scrollBy({ left: (+b.dataset.strip) * strip.clientWidth * .8, behavior: reduce ? 'auto' : 'smooth' })));

  // Footer wordmark rises into place.
  const wm = $('wordmark'), ft = $('contact');
  if (!reduce) { let q = false; const rise = () => { q = false; const r = ft.getBoundingClientRect(); if (r.top < innerHeight) wm.style.setProperty('--w', Math.min(1, Math.max(0, (innerHeight - r.top) / (r.height * .9))).toFixed(3)); }; addEventListener('scroll', () => { if (!q) { q = true; requestAnimationFrame(rise); } }, { passive: true }); rise(); }

  // Newsletter (front end only until the sign-up backend exists)
  $('nf').addEventListener('submit', e => { e.preventDefault(); $('nmsg').textContent = /^\S+@\S+\.\S+$/.test($('nm').value.trim()) ? 'Saved on this page. Delivery connects when the sign-up backend is live.' : 'Enter an email like name@northsouth.edu.'; });
  document.querySelectorAll('a[href="#newsletter"]').forEach(a => a.addEventListener('click', () => setTimeout(() => $('nm').focus({ preventScroll: true }), reduce ? 0 : 700)));
})();
