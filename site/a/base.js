// Shared motion helpers for the MIBC landing concepts.
(() => {
  const root = document.documentElement;
  root.classList.add('js');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.MIBC = { reduce };

  // Hero entrance: mark the body ready on the next frame so masked lines rise once.
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('ready')));

  // Reveal on enter, once.
  const io = new IntersectionObserver(entries => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }, { rootMargin: '0px 0px -12% 0px' });
  document.querySelectorAll('[data-reveal], .line[data-in]').forEach(el => io.observe(el));

  // Magnetic buttons: pull toward the pointer a little, spring back on leave.
  if (!reduce && matchMedia('(hover: hover)').matches) {
    document.querySelectorAll('[data-magnet]').forEach(el => {
      const strength = +el.dataset.magnet || .3;
      el.addEventListener('pointermove', e => {
        const r = el.getBoundingClientRect();
        el.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * strength}px, ${(e.clientY - r.top - r.height / 2) * strength}px)`;
      });
      el.addEventListener('pointerleave', () => { el.style.transform = ''; });
    });
  }

  // Scroll progress for a pinned scene: sets --p (0..1) on each [data-scene].
  const scenes = [...document.querySelectorAll('[data-scene]')];
  if (scenes.length) {
    let ticking = false;
    const update = () => {
      ticking = false;
      const vh = innerHeight;
      for (const s of scenes) {
        const r = s.getBoundingClientRect();
        if (r.bottom < -vh || r.top > vh * 2) continue;
        const total = r.height - vh;
        const p = total > 0 ? Math.min(1, Math.max(0, -r.top / total)) : Math.min(1, Math.max(0, 1 - r.top / vh));
        s.style.setProperty('--p', p.toFixed(4));
        s.dispatchEvent(new CustomEvent('progress', { detail: p }));
      }
    };
    addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    addEventListener('resize', update);
    update();
  }
})();
