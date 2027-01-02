
/* Share a person's story picture (share/<slug>.jpg) and copy their link (p/<slug>.html).
   Phones open the share sheet with the picture, ready for an Instagram or Facebook story; the copied link goes in a Link sticker.
   Computers, and places where the share menu is blocked, show the picture in a preview to save, with the link to copy. Arriving at people.html#<slug> scrolls to that card and makes it glow. */
(() => {
  // Inline on the site pages; loaded as people/share.js on the personal pages in p/, where pictures and links sit one folder up.
  const src = document.currentScript && document.currentScript.src;
  const root = new URL(src ? '..' : '.', src || location.href);
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.setAttribute('role', 'status');
  document.body.append(toast);
  let timer;
  const say = (msg, action) => {
    toast.replaceChildren(Object.assign(document.createElement('p'), { textContent: msg }));
    if (action) { const b = Object.assign(document.createElement('button'), { type: 'button', className: 'btn press', textContent: action.label }); b.addEventListener('click', action.run); toast.append(b); }
    toast.classList.add('on');
    clearTimeout(timer);
    timer = setTimeout(() => toast.classList.remove('on'), action ? 12000 : 6500);
  };
  const cache = new Map();
  const picture = slug => {
    if (!cache.has(slug)) cache.set(slug, fetch(new URL('share/' + slug + '.jpg', root)).then(r => { if (!r.ok) throw new Error('missing'); return r.blob(); }).then(b => new File([b], 'nsu-mibc-' + slug + '.jpg', { type: 'image/jpeg' })));
    return cache.get(slug);
  };
  const STICKER = 'In your story, add a Link sticker and paste it.';
  // Start loading the picture as soon as a finger or pointer lands on the button, so the share sheet can open on release.
  document.addEventListener('pointerdown', e => { const b = e.target.closest('[data-share]'); if (b) picture(b.dataset.share).catch(() => {}); });
  // Preview: used on computers, and wherever the share menu is not allowed (for example inside a framed preview).
  // The picture is a real image, so a long-press (phone) or right-click (computer) saves it even where downloads are blocked.
  let dlg;
  const preview = (slug, link, ok) => {
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.className = 'share-dlg';
      dlg.setAttribute('aria-labelledby', 'sd-h');
      dlg.innerHTML = '<div class="sd-pic"><img alt=""></div><div class="sd-bd"><h2 id="sd-h">Share this card</h2><p>Save the picture, post it as a story, then add a Link sticker with this link. On a phone, press and hold the picture to save it. On a computer, use Download.</p><div class="sd-link"><code></code><button class="btn press sd-copy" type="button">Copy link</button></div><div class="sd-act"><a class="btn press sd-dl" download>Download picture</a><button class="btn ghost press sd-x" type="button">Close</button></div></div>';
      dlg.querySelector('.sd-x').addEventListener('click', () => dlg.close());
      dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
      dlg.querySelector('.sd-copy').addEventListener('click', () => { const b = dlg.querySelector('.sd-copy'); navigator.clipboard.writeText(dlg.dataset.link).then(() => { b.textContent = 'Copied'; }, () => { b.textContent = 'Select and copy'; }); });
      document.body.append(dlg);
    }
    const src = new URL('share/' + slug + '.jpg', root).href;
    dlg.dataset.link = link;
    dlg.querySelector('img').src = src;
    dlg.querySelector('img').alt = 'Story picture for this card';
    dlg.querySelector('code').textContent = link;
    dlg.querySelector('.sd-copy').textContent = ok ? 'Copied' : 'Copy link';
    const dl = dlg.querySelector('.sd-dl');
    dl.href = src; dl.download = 'nsu-mibc-' + slug + '.jpg';
    dl.hidden = window.top !== window; // framed previews block downloads; press-and-hold or right-click still works
    dlg.showModal();
  };
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-share]');
    if (!b) return;
    e.preventDefault();
    const slug = b.dataset.share;
    const link = new URL('p/' + slug + '.html', root).href;
    const copied = navigator.clipboard ? navigator.clipboard.writeText(link).then(() => true, () => false) : Promise.resolve(false);
    // No share menu here (most computers, framed previews): show the preview straight away instead of waiting for the picture.
    if (!navigator.canShare || !navigator.share) { preview(slug, link, await copied); return; }
    let file = null;
    try { file = await picture(slug); } catch {}
    const ok = await copied;
    const lead = ok ? 'Link copied. ' : '';
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file] }).then(() => say(lead + STICKER), err => { if (err.name !== 'AbortError') preview(slug, link, ok); });
      if (ok) say(lead + 'Pick Instagram or Facebook, then add a Link sticker and paste it.');
      return;
    }
    preview(slug, link, ok);
  });

  const arrive = () => {
    const id = decodeURIComponent(location.hash.slice(1));
    const el = id && document.getElementById(id);
    if (!el || !el.matches('.pass, .eb-w')) return;
    el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    el.classList.add('hl');
    setTimeout(() => el.classList.remove('hl'), 3200);
  };
  addEventListener('hashchange', arrive);
  if (document.readyState === 'complete') arrive(); else addEventListener('load', arrive);
})();
