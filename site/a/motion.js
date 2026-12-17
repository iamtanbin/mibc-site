// Scroll motion for the inner pages, the same feel as the home page:
// section headings rise word by word, and the blocks below the fold fade up one after another as they arrive.
// Only content that starts below the screen is hidden, so nothing visible at load ever blinks.
// Off under reduced motion, for share-picture captures, and on pages that run their own scroll motion (.sm).
(() => {
  const root = document.documentElement;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || root.classList.contains('is-capture') || root.classList.contains('sm')) return;
  const main = document.querySelector('main');
  if (!main) return;

  const h = innerHeight;
  const below = el => el.getBoundingClientRect().top > h * .92;
  const shown = el => el.offsetParent !== null || getComputedStyle(el).position === 'fixed';
  // Elements another script already animates, or that must not move (sticky bars, the people passes).
  const skip = el => el.matches('h2, .sr-only, [data-reveal], .pass, .line, script, style, template') || el.closest('.pass, [data-reveal]') || getComputedStyle(el).position === 'sticky';
  const items = [];

  // Headings: wrap each word in a mask so it can rise. The heading keeps its full text as its accessible name.
  const split = hd => {
    let i = 0;
    const walk = node => [...node.childNodes].forEach(n => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach(part => {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.append(part); return; }
          const w = document.createElement('span'); w.className = 'mw'; w.setAttribute('aria-hidden', 'true');
          const inner = document.createElement('span'); inner.textContent = part; inner.style.setProperty('--i', i++);
          w.append(inner); frag.append(w);
        });
        n.replaceWith(frag);
      } else if (n.nodeType === 1 && !n.matches('.sr-only')) walk(n);
    });
    if (!hd.hasAttribute('aria-label') && !hd.querySelector('a')) hd.setAttribute('aria-label', hd.textContent.replace(/\s+/g, ' ').trim());
    walk(hd); hd.classList.add('mrv'); items.push(hd);
  };
  document.querySelectorAll('main section h2:not(.sr-only), .close h2').forEach(hd => { if (shown(hd) && below(hd) && !hd.closest('.pass, [data-reveal]')) split(hd); });

  // Blocks: each section's own children. The footer (.close) keeps its own motion; only its heading rises. A row or grid of three or more items arrives one item at a time.
  const block = (el, i) => { el.classList.add('mup'); el.style.setProperty('--mi', Math.min(i, 8)); items.push(el); };
  const sections = [...main.querySelectorAll(':scope > section, :scope > .wrap > section, :scope > div > section')].slice(1).filter(sec => !sec.matches('.close'));
  sections.forEach(sec => {
    let i = 0;
    const visit = (parent, depth) => [...parent.children].forEach(el => {
      if (skip(el) || !shown(el)) { if (!el.matches('h2, script, style, template') && depth < 2 && el.children.length) visit(el, depth + 1); return; }
      const kids = [...el.children].filter(k => shown(k) && !skip(k));
      const d = getComputedStyle(el).display;
      // Rows of small controls (filter chips, buttons) arrive as one piece; only card-sized items arrive one at a time.
      const cards = kids.length >= 3 && kids.length <= 40 && /grid|flex/.test(d) && kids.every(k => k.getBoundingClientRect().height >= 80);
      if (cards) kids.forEach(k => below(k) && block(k, i++));
      else if (el.querySelector('h2.mrv') && depth < 4) visit(el, depth + 1);
      else if (below(el)) block(el, i++);
    });
    visit(sec, 0);
  });
  if (!items.length) return;
  root.classList.add('mo');

  // Reveal by position on scroll, so jump links and fast flicks never leave anything hidden.
  // The motion classes come off once the entrance ends, so the page's own hover effects work as before.
  let pending = items;
  const done = el => setTimeout(() => el.classList.remove('mup', 'on'), 1800 + (+el.style.getPropertyValue('--mi') || 0) * 110);
  const tick = () => {
    const vh = innerHeight;
    // At the very bottom nothing can scroll further up, so everything left shows.
    const end = scrollY + vh >= document.documentElement.scrollHeight - 4;
    pending = pending.filter(el => {
      if (end || el.getBoundingClientRect().top < vh * .9) { el.classList.add('on'); if (el.classList.contains('mup')) done(el); return false; }
      return true;
    });
    if (!pending.length) { removeEventListener('scroll', onScroll); removeEventListener('resize', onScroll); }
  };
  let rq = 0;
  const onScroll = () => { if (!rq) rq = requestAnimationFrame(() => { rq = 0; tick(); }); };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  // Printing or find-in-page should never meet hidden text.
  addEventListener('beforeprint', () => items.forEach(el => el.classList.add('on')));
  tick();
})();
