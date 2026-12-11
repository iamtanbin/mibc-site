// Shared behaviour for the frame-layout concepts (7 and 8):
// fitted headlines, per-letter rise, header states, colour lens, inner-page toast, smooth scroll.
window.MIBCFrame = (() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Fit each [data-fit] headline to its container width, then split it into letters that rise once.
  const fits = [...document.querySelectorAll('[data-fit]')];
  fits.forEach(el => {
    const parts = [];
    el.childNodes.forEach(n => parts.push(n));
    let i = 0;
    const wrapText = (text, parent) => [...text].forEach(c => { const s = document.createElement('span'); s.className = 'ch'; s.style.setProperty('--i', i++); s.textContent = c === ' ' ? ' ' : c; parent.appendChild(s); });
    el.textContent = '';
    parts.forEach(n => {
      if (n.nodeType === 3) wrapText(n.textContent, el);
      else { const clone = n.cloneNode(false); wrapText(n.textContent, clone); el.appendChild(clone); }
    });
    if (!el.getAttribute('aria-label') && !el.hasAttribute('aria-hidden')) el.setAttribute('aria-label', parts.map(n => n.textContent).join(''));
    el.querySelectorAll('.ch').forEach(s => s.setAttribute('aria-hidden', 'true'));
  });
  const fit = () => fits.forEach(el => {
    const box = el.parentElement, w = box.clientWidth - parseFloat(getComputedStyle(box).paddingLeft) - parseFloat(getComputedStyle(box).paddingRight);
    el.style.fontSize = '100px';
    el.style.display = 'inline-block'; const natural = el.getBoundingClientRect().width; el.style.display = '';
    el.style.fontSize = (100 * w / natural).toFixed(2) + 'px';
  });
  fit();
  document.fonts && document.fonts.ready.then(fit);
  addEventListener('resize', fit);
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .2 });
  fits.forEach(el => io.observe(el));

  // Header: solid once scrolled, hidden while reading down.
  const top = document.getElementById('top');
  let last = 0;
  addEventListener('scroll', () => { const y = scrollY; top.classList.toggle('solid', y > 40); top.classList.toggle('hide', y > last && y > innerHeight * .8); last = y; }, { passive: true });

  // Inner pages are the next build.
  const toast = document.getElementById('toast'); let tt;
  document.querySelectorAll('[data-page]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); toast.textContent = `The ${a.dataset.page} page is the next page to build.`; toast.style.opacity = 1; clearTimeout(tt); tt = setTimeout(() => toast.style.opacity = 0, 2200); }));

  // Smooth scroll, loaded after first paint.
  if (!reduce) { const s = document.createElement('script'); s.src = 'https://unpkg.com/lenis@1.1.13/dist/lenis.min.js'; s.onload = () => { const l = new Lenis({ lerp: .09, anchors: true }); const loop = t => { l.raf(t); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }; setTimeout(() => document.head.append(s), 400); }

  // A colour lens that follows the pointer over a black and white photograph.
  const lens = el => {
    if (reduce || !matchMedia('(hover: hover)').matches) return;
    let lx = 0, ly = 0, tx = 0, ty = 0, r = 0, tr = 0, raf = 0;
    const step = () => { lx += (tx - lx) * .16; ly += (ty - ly) * .16; r += (tr - r) * .12; el.style.setProperty('--lx', lx + 'px'); el.style.setProperty('--ly', ly + 'px'); el.style.setProperty('--r', r + 'px'); raf = Math.abs(tx - lx) + Math.abs(ty - ly) + Math.abs(tr - r) > .3 ? requestAnimationFrame(step) : 0; };
    el.addEventListener('pointermove', e => { const b = el.getBoundingClientRect(); tx = e.clientX - b.left; ty = e.clientY - b.top; tr = e.target.closest('a') ? 0 : Math.min(220, innerWidth * .15); if (!raf) raf = requestAnimationFrame(step); });
    el.addEventListener('pointerleave', () => { tr = 0; if (!raf) raf = requestAnimationFrame(step); });
  };
  return { lens, fit, reduce };
})();
