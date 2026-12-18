// Builds the People pages from people/people.json:
//   people.html (overview), subeb.html (all sub executives) and ebm-<slug>.html (one page per executive).
// Run from this folder: node build-people.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const data = JSON.parse(readFileSync('people/people.json', 'utf8'));
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const SKIP = new Set(['of', 'and', '&', 'the']);
const isPlaceholder = n => n === 'Name Surname' || /'s Name$/.test(n) || /^Sub Executive \d+$/.test(n);
const initials = (name, title) => {
  if (/^Sub Executive (\d+)$/.test(name)) return name.match(/\d+$/)[0];
  // Placeholder names show the role's letters (VPI for Vice President, Internal); real names show the person's initials.
  const src = isPlaceholder(name) ? title.replace(/,/g, ' ') : name.replace(/,.*/, '');
  return src.split(/\s+/).filter(w => w && !SKIP.has(w.toLowerCase())).slice(0, isPlaceholder(name) ? 3 : 2).map(w => w[0].toUpperCase()).join('');
};
const subSlug = (p, i) => `sub-${String(i + 1).padStart(2, '0')}`;
const photoFor = slug => ['jpg', 'webp'].map(x => `a/people/${slug}.${x}`).find(p => existsSync(p)) || null;
const face = (name, title, slug, extra = '') => {
  const ph = photoFor(slug);
  return `<div class="face${extra}">${ph ? `<img src="${ph}" alt="${esc(name)}" loading="lazy">` : `<span class="blob" aria-hidden="true"></span><span class="blob b2" aria-hidden="true"></span><span class="ini" aria-hidden="true">${esc(initials(name, title))}</span>`}</div>`;
};
const team = Object.fromEntries(data.teams.map(t => [t.slug, t]));
// Sub executives are not grouped by team. Each card takes the next colour in this cycle (seven colours over four columns, so no stripes form), and carries its team tags.
const CYCLE = ['crimson', 'amber', 'rose', 'plum', 'coral', 'cream', 'sand'];
const subs = data.subExecutives.map((p, i) => ({ ...p, teams: (p.teams || []).filter(t => team[t]), color: CYCLE[i % CYCLE.length], slug: subSlug(p, i), email: p.email || `${subSlug(p, i)}@nsumibc.example`, linkedin: p.linkedin || '#' }));
const tagsOf = s => `<ul class="roles" aria-label="Teams">${s.teams.map(t => `<li class="role-tag t-${team[t].color}"><i aria-hidden="true"></i>${esc(team[t].name)}</li>`).join('')}</ul>`;
const teamCount = t => subs.filter(s => s.teams.includes(t.slug)).length;

const ICONS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <symbol id="arrow" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></symbol>
  <symbol id="back" viewBox="0 0 24 24"><path d="M19 12H5M11 6l-6 6 6 6"/></symbol>
  <symbol id="out" viewBox="0 0 24 24"><path d="M7 17 17 7M8 7h9v9"/></symbol>
  <symbol id="chev" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></symbol>
  <symbol id="mail" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/></symbol>
  <symbol id="in" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 10v7M8 7v.01M12 17v-4a2 2 0 0 1 4 0v4M12 10v7"/></symbol>
  <symbol id="pin" viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></symbol>
  <symbol id="search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></symbol>
  <symbol id="share" viewBox="0 0 24 24"><path d="M12 15V3M7.5 7.5 12 3l4.5 4.5M5 12v6a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3v-6"/></symbol>
</defs></svg>`;

const NAV = [['10-home.html', 'Home'], ['about.html', 'About'], ['events.html', 'Events'], ['people.html', 'People'], ['journal.html', 'Journal'], ['faculty-advisor.html', 'Faculty Advisor'], ['partners.html', 'Partners'], ['#contact', 'Contact']];
// The People menu item opens a dropdown with one entry per panel (the same markup is patched into the hand-made pages and build-events.mjs).
const PANELS = [['people.html#executives', '#ef6a72', 'Executive Body', 'The seven who lead'], ['people.html#sub-executives', '#ef9d9d', 'Sub Executives', 'All 31, on one page'], ['people.html#senior', '#e8bdb8', 'Senior Members', 'The honour roll'], ['people.html#general', '#f4efe4', 'General Members', 'The whole community'], ['hall-of-fame.html', '#fbe3dc', 'Hall of Fame', 'Past EBs and sub EBs']];
const PEOPLE_MENU = `<div class="dd-menu">${PANELS.map(([h, c, l, s]) => `<a href="${h}" style="--d:${c}"><i aria-hidden="true"></i><span>${l}<small>${s}</small></span></a>`).join('')}</div>`;
const PEOPLE_SUB = `<div class="sheet-sub">${PANELS.map(([h, c, l]) => `<a href="${h}" style="--d:${c}"><i aria-hidden="true"></i>${l}</a>`).join('')}</div>`;
const navLink = sheet => ([h, l]) => { const a = `<a href="${h}"${l === 'People' ? ' aria-current="page"' : ''}>${sheet && l === 'About' ? 'About us' : l}</a>`; return l !== 'People' ? a : sheet ? a + PEOPLE_SUB : `<div class="dd">${a}${PEOPLE_MENU}</div>`; };
const head = (title, desc, bodyClass = '') => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="theme-color" content="#170d12">
<link rel="icon" href="a/img/mibc-logo.webp">
<link rel="preload" href="a/fonts/dm-sans.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="a/base.css">
<link rel="stylesheet" href="a/lp.css">
<link rel="stylesheet" href="a/site.css">
<link rel="stylesheet" href="a/people.css">
<link rel="stylesheet" href="a/nav-dd.css">
</head>
<body${bodyClass ? ` class="${bodyClass}"` : ''}>
<script>if (new URLSearchParams(location.search).has("still")) document.documentElement.classList.add("is-capture");</script>
${ICONS}
<a class="skip" href="#main">Skip to content</a>
<header class="top">
  <a href="10-home.html" aria-label="NSU MIBC home"><img class="logo" src="a/img/mibc-logo.webp" alt="MIBC" width="384" height="275"></a>
  <nav aria-label="Main">${NAV.map(navLink(false)).join('')}</nav>
  <button class="burger press" type="button" aria-expanded="false" aria-controls="sheet" aria-label="Open menu"><span></span><span></span></button>
</header>
<nav class="sheet" id="sheet" aria-label="Menu">${NAV.map(navLink(true)).join('')}</nav>
`;
const crumbs = items => `<nav class="crumbs" aria-label="Breadcrumb">${items.map(([h, l], i) => i === items.length - 1 ? `<span aria-current="page">${esc(l)}</span>` : `<a href="${h}">${esc(l)}</a><svg class="ico" aria-hidden="true"><use href="#chev"/></svg>`).join('')}</nav>`;
const foot = (pageScript = '') => `
<footer class="close" id="contact">
  <div class="wrap">
    <div class="close-row">
      <h2 id="close-h">Follow the club <span class="serif">beyond borders.</span></h2>
      <ul class="socials" aria-labelledby="close-h">
        <li><a href="https://www.instagram.com/nsumibc/">Instagram<svg class="ico"><use href="#out"/></svg></a></li>
        <li><a href="https://www.linkedin.com/company/nsumibc/">LinkedIn<svg class="ico"><use href="#out"/></svg></a></li>
        <li><a href="https://www.facebook.com/NSUMIBC">Facebook<svg class="ico"><use href="#out"/></svg></a></li>
        <li><a href="mailto:info@nsumibc.online">Write to us<svg class="ico"><use href="#out"/></svg></a></li>
      </ul>
    </div>
    <div class="fmeta">
      <div><h3>Club</h3><p>Marketing &amp; International Business Club, North South University, Bashundhara, Dhaka</p></div>
      <div><h3>Explore</h3><a href="10-home.html">Home</a><a href="about.html">About</a><a href="events.html">Events</a><a href="people.html">People</a><a href="journal.html">Journal</a><a href="faculty-advisor.html">Faculty Advisor</a></div>
      <div><h3>Contact</h3><a href="mailto:info@nsumibc.online">info@nsumibc.online</a><a href="#">Back to top</a></div>
      <div><h3>Newsletter</h3><label class="flab" for="nm">Your email</label><form id="nf" novalidate><input id="nm" type="email" placeholder="you@northsouth.edu" autocomplete="email"><button class="btn press" type="submit">Join</button></form><p class="msg" id="nmsg" role="status"></p></div>
    </div>
  </div>
  <span class="wordmark" id="wordmark" aria-hidden="true">MI<span class="wm-b">B</span>C</span>
  <p class="credits">Names, titles, contacts and photographs are placeholders until the club supplies them. Group photographs are Wikimedia Commons stand-ins.</p>
</footer>
<nav class="concepts" aria-label="Pages"><span>Page</span><a href="10-home.html">Home</a><a href="about.html">About</a><a href="events.html">Events</a><a href="people.html">People</a></nav>
<script>
(() => {
  const burger = document.querySelector('.burger'), sheet = document.getElementById('sheet');
  const setMenu = open => { burger.setAttribute('aria-expanded', open); burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu'); sheet.classList.toggle('open', open); document.documentElement.style.overflow = open ? 'hidden' : ''; };
  burger.addEventListener('click', () => setMenu(burger.getAttribute('aria-expanded') !== 'true'));
  sheet.querySelectorAll('a').forEach(a => a.addEventListener('click', () => setMenu(false)));
  addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });
  const more = document.getElementById('roll-more');
  if (more) more.addEventListener('click', () => { const all = more.closest('.roll-box').classList.toggle('all'); more.setAttribute('aria-expanded', all); more.textContent = all ? 'Show fewer' : more.dataset.all; });
  const wm = document.getElementById('wordmark'), ft = document.getElementById('contact');
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) { const rise = () => { const r = ft.getBoundingClientRect(); wm.style.setProperty('--w', Math.min(1, Math.max(0, (innerHeight - r.top) / (r.height * .9))).toFixed(3)); }; let rq = 0; addEventListener('scroll', () => { if (!rq) rq = requestAnimationFrame(() => { rq = 0; rise(); }); }, { passive: true }); rise(); }
  document.getElementById('nf').addEventListener('submit', e => { e.preventDefault(); document.getElementById('nmsg').textContent = /^\\S+@\\S+\\.\\S+$/.test(document.getElementById('nm').value.trim()) ? 'Saved on this page. Delivery connects when the sign-up backend is live.' : 'Enter an email like name@northsouth.edu.'; });
})();
${pageScript}
</script>
<script src="a/motion.js" defer></script>
</body>
</html>
`;

/* ---------- people.html ---------- */
const ex = data.executives;
const rank = i => String(i + 1).padStart(2, '0');
// Every executive gets the same card at the same size: role, name and what they do. Listed in the club's order, with no card bigger than another.
const shareBtn = (p, cls) => `<button class="${cls} press" type="button" data-share="${p.slug}" aria-label="Share ${esc(p.name)}'s card"><svg class="ico" aria-hidden="true"><use href="#share"/></svg></button>`;
const exCard = p => `<div class="eb-w" id="${p.slug}"><a class="eb t-${p.color}" href="ebm-${p.slug}.html">
        ${face(p.name, p.title, p.slug)}
        <div class="eb-bd">
          <p class="eb-role">${esc(p.title)}</p>
          <h3>${esc(p.name)}</h3>
          <p class="eb-line">${esc(p.bio[0])}</p>
          <span class="eb-cta">Read profile<span class="go" aria-hidden="true"><svg class="ico"><use href="#arrow"/></svg></span></span>
        </div>
      </a>${shareBtn(p, 'share-fab')}</div>`;
// Sub executives: every card is the same club pass, in list order, with chat-style team tags.
const subCard = (s, i = 0) => `<article class="pass t-${s.color}" id="${s.slug}" style="--d:${i % 4}" data-teams="${s.teams.join(' ')}" data-q="${esc((s.name + ' ' + (s.position || '') + ' ' + s.teams.map(t => team[t].name).join(' ')).toLowerCase())}">
      <div class="pass-top" aria-hidden="true"><span class="slot"></span><span class="lbl">MIBC<em>Sub executive</em></span><span class="no">No.${s.slug.slice(4)}</span></div>
      ${face(s.name, s.position || '', s.slug)}
      <div class="bd"><h3>${esc(s.name)}</h3>${s.position ? `<p class="pos">${esc(s.position)}</p>` : ''}${tagsOf(s)}
        <div class="pass-foot"><div class="contact"><a class="icon-btn press" href="mailto:${esc(s.email)}" aria-label="Email ${esc(s.name)}"><svg class="ico"><use href="#mail"/></svg></a><a class="icon-btn press" href="${esc(s.linkedin)}" aria-label="${esc(s.name)} on LinkedIn"><svg class="ico"><use href="#in"/></svg></a>${shareBtn(s, 'icon-btn')}</div><span class="bars" aria-hidden="true"></span></div>
      </div>
    </article>`;
const seniors = data.groups.senior.names || [];
const hof = (data.hallOfFame && data.hallOfFame.seasons) || [];
// Hero curtain call: the seven executives side by side under the stage light, all the same height, in the club's order.
const PASS_MOTION = `
(() => {
  const cards = [...document.querySelectorAll('.pass')];
  const still = document.documentElement.classList.contains('is-capture') || matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (still || !cards.length) return;
  document.documentElement.classList.add('reveal');
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  cards.forEach(c => io.observe(c));
  if (!matchMedia('(pointer: fine)').matches) return;
  cards.forEach(c => {
    c.addEventListener('pointermove', e => { const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; c.style.setProperty('--ry', ((x - .5) * 9).toFixed(2) + 'deg'); c.style.setProperty('--rx', ((.5 - y) * 9).toFixed(2) + 'deg'); c.style.setProperty('--x', (x * 100).toFixed(1) + '%'); c.style.setProperty('--y', (y * 100).toFixed(1) + '%'); });
    c.addEventListener('pointerleave', () => { c.style.removeProperty('--rx'); c.style.removeProperty('--ry'); });
  });
})();`;
const SHARE_JS = readFileSync('people/share.js', 'utf8');
const spotlight = `
document.querySelectorAll('.names li').forEach(li => li.addEventListener('click', () => { document.querySelectorAll('.names li.on').forEach(o => o !== li && o.classList.remove('on')); li.classList.toggle('on'); }));
(() => {
  if (!matchMedia('(pointer: fine)').matches) return;
  document.querySelectorAll('.eb').forEach(c => c.addEventListener('pointermove', e => { const r = c.getBoundingClientRect(); c.style.setProperty('--x', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%'); c.style.setProperty('--y', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%'); }));
})();`;
writeFileSync('people.html', head('Our People | NSU MIBC', `Meet the people of NSU MIBC: the executive body, ${subs.length} sub executives, our senior members and our general members.`) + `
<main id="main" class="people">
  <section class="hero stage" aria-labelledby="h1">
    <span class="beam" aria-hidden="true"></span>
    ${crumbs([['10-home.html', 'Home'], ['', 'Our people']])}
    <h1 id="h1">The people behind <span class="serif">every stage.</span></h1>
    <p class="lede">Students from across North South University who plan, design and run everything MIBC does. Here is who they are, from the executive body to every general member.</p>
    <div class="lineup" aria-label="The executive body">${ex.map((p, k) => `<a class="t-${p.color}" href="ebm-${p.slug}.html" style="--i:${k}" title="${esc(p.title)}" aria-label="${esc(p.title)}"><span>${esc(initials(p.name, p.title))}</span></a>`).join("")}<span class="floor" aria-hidden="true"></span></div>
    <nav class="jump" aria-label="Panels on this page">${PANELS.map(([h, c, l], i) => `<a href="${h.includes('#') ? h.replace('people.html', '') : '#' + h.replace('.html', '')}" style="--d:${c}"><span>${rank(i)}</span>${l}</a>`).join('')}</nav>
  </section>

  <section class="sec" id="executives" aria-labelledby="ex-h">
    <div class="sec-h"><h2 id="ex-h">The executive <span class="serif">body.</span></h2><p>Seven members lead the club together: the President, the General Secretary, the Treasurer and four Vice Presidents. Open a card for their full profile and contact.</p></div>
    <div class="ebm">
      ${ex.map(exCard).join('\n      ')}
    </div>
  </section>

  <section class="sec" id="sub-executives" aria-labelledby="sub-h">
    <div class="sec-h"><h2 id="sub-h">${subs.length} sub <span class="serif">executives.</span></h2><p>The people who run the work behind every event, all together here. The tags under each name show the teams they work in, and many work in more than one.</p></div>
    <div class="pass-grid">${subs.map(subCard).join('')}</div>
    <p class="more-link"><a class="lnk" href="subeb.html">Search by name or filter by team<svg class="ico" aria-hidden="true"><use href="#arrow"/></svg></a></p>
  </section>

  <section class="sec t-rose" id="senior" aria-labelledby="sr-h">
    <div class="sec-h"><h2 id="sr-h">Our senior <span class="serif">members.</span></h2><p>${esc(data.groups.senior.blurb)}</p></div>
    <div class="roll-box">
      <span class="roll-tab">Senior members<b>${seniors.length}</b></span>
      <ul class="names">${seniors.map((n, i) => `<li class="t-${CYCLE[i % CYCLE.length]}" style="--i:${i}"><span class="mono" aria-hidden="true">${esc(initials(n, ''))}</span><span class="nm">${esc(n)}</span></li>`).join('')}</ul>
      ${seniors.length > 12 ? `<button class="btn ghost press roll-more" id="roll-more" type="button" aria-expanded="false" data-all="Show all ${seniors.length}">Show all ${seniors.length}</button>` : ''}
    </div>
  </section>

  <section class="sec t-amber" id="general" aria-labelledby="gn-h">
    <div class="group flip">
      <div class="frame"><img src="${data.groups.general.photo}" alt="General members of MIBC together" loading="lazy"></div>
      <div><h2 id="gn-h">Our general <span class="serif">members.</span></h2><p>${esc(data.groups.general.blurb)}</p><div class="tags"><span>Volunteers</span><span>Competitors</span><span>Community</span></div></div>
    </div>
  </section>

  <section class="sec" id="hall-of-fame" aria-labelledby="hf-h">
    <a class="hof-band press" href="hall-of-fame.html">
      <span class="hof-band-yrs" aria-hidden="true">${hof.map(s => `<span>${esc(s.season)}</span>`).join('')}</span>
      <span class="hof-band-bd"><h2 id="hf-h">Hall of <span class="serif">Fame.</span></h2><span class="hof-band-p">Every executive body and sub executive team from past seasons, one season at a time.</span></span>
      <span class="go" aria-hidden="true"><svg class="ico"><use href="#arrow"/></svg></span>
    </a>
  </section>
</main>` + foot(spotlight + PASS_MOTION + SHARE_JS));

/* ---------- hall-of-fame.html ---------- */
const hofId = s => `s-${s.season.replace(/[^0-9a-z]+/gi, '-')}`;
const hofSlug = t => t.toLowerCase().replace(/vice president/, 'vp').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// Photo: an explicit "photo" path, else a/people/hof/<season>/<slug>.jpg or .webp if it exists, else an empty frame waiting for one.
const hofPic = (s, photo, slug, name) => {
  const src = photo || ['jpg', 'webp'].map(x => `a/people/hof/${s.season}/${slug}.${x}`).find(p => existsSync(p));
  return `<span class="hof-pic">${src ? `<img src="${esc(src)}" alt="${esc(name)}" loading="lazy">` : `<svg class="hof-ph" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="9" r="3.6"/><path d="M5 20c.8-3.6 3.6-5.6 7-5.6s6.2 2 7 5.6"/></svg>`}</span>`;
};
writeFileSync('hall-of-fame.html', head('Hall of Fame | NSU MIBC', 'Past executive bodies and sub executives of NSU MIBC, season by season.') + `
<main id="main" class="people hof">
  <section class="hero stage" aria-labelledby="h1" style="padding-bottom:2.4rem">
    <span class="beam" aria-hidden="true"></span>
    ${crumbs([['10-home.html', 'Home'], ['people.html', 'Our people'], ['', 'Hall of Fame']])}
    <h1 id="h1">Hall of <span class="serif">Fame.</span></h1>
    <p class="lede">The people who led MIBC before us. Each season keeps its executive body and its sub executives together, newest first.</p>
    <nav class="hof-index" aria-label="Seasons">${hof.map(s => `<a href="#${hofId(s)}">${esc(s.season)}</a>`).join('')}</nav>
  </section>
${hof.map(s => `
  <section class="sec hof-season" id="${hofId(s)}" aria-labelledby="${hofId(s)}-h" data-assumed>
    <h2 class="hof-year" id="${hofId(s)}-h"><span class="sr-only">Season </span>${esc(s.season)}</h2>
    <h3 class="hof-h">Executive body</h3>
    <ol class="hof-eb">${s.executives.map(e => `<li>${hofPic(s, e.photo, hofSlug(e.title), e.name)}<span class="hof-role">${esc(e.title)}</span><span class="hof-name">${esc(e.name)}</span></li>`).join('')}</ol>
    <h3 class="hof-h">Sub executives <b>${s.subExecutives.length}</b></h3>
    <ul class="hof-subs">${s.subExecutives.map((n, i) => { const p = typeof n === 'string' ? { name: n } : n; return `<li>${hofPic(s, p.photo, `sub-${String(i + 1).padStart(2, '0')}`, p.name)}<span>${esc(p.name)}</span></li>`; }).join('')}</ul>
  </section>`).join('')}
  <section class="sec flush">
    <p class="hof-note">Names and seasons on this page are placeholders until the club confirms its records. Served on a past EB or sub EB? Write to <a class="lnk" href="mailto:info@nsumibc.online">info@nsumibc.online</a> so we can add you.</p>
    <div style="margin-top:clamp(2rem,6vh,3.5rem)"><a class="btn ghost press" href="people.html"><svg class="ico"><use href="#back"/></svg>Back to our people</a></div>
  </section>
</main>` + foot());

/* ---------- subeb.html ---------- */
writeFileSync('subeb.html', head('Sub Executives | NSU MIBC', `All ${subs.length} NSU MIBC sub executives on one page, with their photo, teams and contact.`) + `
<main id="main" class="people">
  <section class="hero stage" aria-labelledby="h1" style="padding-bottom:2.4rem">
    <span class="beam" aria-hidden="true"></span>
    ${crumbs([['10-home.html', 'Home'], ['people.html', 'Our people'], ['', 'Sub executives']])}
    <h1 id="h1">${subs.length} sub <span class="serif">executives.</span></h1>
    <p class="lede">The people who run the work behind every event, all on one page. The tags on each pass show every team they work in. Find someone by name or pick a team.</p>
  </section>
  <div class="tools" role="search">
    <label class="search"><svg class="ico" aria-hidden="true"><use href="#search"/></svg><input id="q" type="search" placeholder="Search by name or team" aria-label="Search sub executives"></label>
    <div class="chips" role="group" aria-label="Filter by team"><button class="chip all press" type="button" aria-pressed="true" data-d="all">Everyone<span class="num">${subs.length}</span></button>${data.teams.map(t => `<button class="chip t-${t.color} press" type="button" aria-pressed="false" data-d="${t.slug}"><i aria-hidden="true"></i>${esc(t.name)}<span class="num">${teamCount(t)}</span></button>`).join('')}</div>
  </div>
  <section class="sec all-subs" aria-labelledby="all-h" style="padding-top:clamp(2rem,5vh,3rem)">
    <h2 class="sr-only" id="all-h">All sub executives</h2>
    <p class="showing" id="showing" role="status">Showing all ${subs.length}</p>
    <div class="pass-grid">${subs.map(subCard).join('')}</div>
    <p class="empty" id="empty" hidden>No one matches that search. Try a first name or a team.</p>
    <div style="margin-top:clamp(3rem,8vh,5rem)"><a class="btn ghost press" href="people.html"><svg class="ico"><use href="#back"/></svg>Back to our people</a></div>
  </section>
</main>` + foot(`
(() => {
  const q = document.getElementById('q'), chips = [...document.querySelectorAll('.chip')], cards = [...document.querySelectorAll('.pass')], empty = document.getElementById('empty'), showing = document.getElementById('showing');
  const names = ${JSON.stringify(Object.fromEntries(data.teams.map(t => [t.slug, t.name])))};
  let pick = 'all';
  const apply = () => {
    const v = q.value.trim().toLowerCase(); let n = 0;
    cards.forEach(c => { const ok = (pick === 'all' || c.dataset.teams.split(' ').includes(pick)) && (!v || c.dataset.q.includes(v)); c.hidden = !ok; if (ok) n++; });
    empty.hidden = n > 0;
    showing.textContent = pick === 'all' && !v ? 'Showing all ' + cards.length : 'Showing ' + n + (pick === 'all' ? '' : ' in ' + names[pick]);
  };
  chips.forEach(c => c.addEventListener('click', () => { pick = c.dataset.d; chips.forEach(x => x.setAttribute('aria-pressed', x === c)); apply(); }));
  q.addEventListener('input', apply);
  const h = location.hash.slice(1); const pre = chips.find(c => c.dataset.d === h); if (pre) pre.click();
})();` + PASS_MOTION + SHARE_JS));

/* ---------- ebm-<slug>.html ---------- */
ex.forEach((p, i) => {
  const prev = ex[(i - 1 + ex.length) % ex.length], next = ex[(i + 1) % ex.length];
  writeFileSync(`ebm-${p.slug}.html`, head(`${p.title} | NSU MIBC`, `${p.name}, ${p.title} of the Marketing and International Business Club, North South University.`) + `
<main id="main">
  <section class="profile t-${p.color}" aria-labelledby="h1">
    ${crumbs([['10-home.html', 'Home'], ['people.html', 'Our people'], ['', p.title]])}
    <div class="pf">
      ${face(p.name, p.title, p.slug)}
      <div>
        <h1 id="h1">${esc(p.name)}</h1>
        <p class="role">${esc(p.title)}</p>
        <button class="btn ghost press share-me" type="button" data-share="${p.slug}"><svg class="ico" aria-hidden="true"><use href="#share"/></svg>Share this card</button>
        <div class="bio">${p.bio.map(b => `<p>${esc(b)}</p>`).join('')}</div>
        <div class="reach">
          <a href="mailto:${esc(p.email)}"><svg class="ico"><use href="#mail"/></svg><span><small>Email</small>${esc(p.email)}</span><svg class="ico arr"><use href="#arrow"/></svg></a>
          <a href="${esc(p.linkedin)}"><svg class="ico"><use href="#in"/></svg><span><small>LinkedIn</small>View profile</span><svg class="ico arr"><use href="#out"/></svg></a>
          <div><svg class="ico"><use href="#pin"/></svg><span><small>Find them at</small>MIBC, North South University, Bashundhara</span></div>
        </div>
      </div>
    </div>
  </section>
  <section class="sec others" aria-labelledby="o-h">
    <div class="sec-h"><h2 id="o-h">The rest of the <span class="serif">executive body.</span></h2><p>Seven members lead MIBC together. Meet the others.</p></div>
    <div class="row">${ex.filter(o => o.slug !== p.slug).map(o => `<a class="mini t-${o.color}" href="ebm-${o.slug}.html">${face(o.name, o.title, o.slug)}<b>${esc(o.title)}</b></a>`).join('')}</div>
    <div class="pager"><a class="btn ghost press" href="ebm-${prev.slug}.html"><svg class="ico"><use href="#back"/></svg>${esc(prev.title)}</a><a class="btn ghost press" href="people.html">All our people</a><a class="btn ghost press" href="ebm-${next.slug}.html">${esc(next.title)}<svg class="ico"><use href="#arrow"/></svg></a></div>
  </section>
</main>` + foot(SHARE_JS));
});

await import('./build-share-pages.mjs').then(m => m.default({ ex, subs, team, esc, photoFor, initials }));
console.log(`Built people.html, subeb.html and ${ex.length} executive pages (${subs.length} sub executives, ${data.teams.length} team tags, ${seniors.length} senior names), story.html and ${ex.length + subs.length} share links in p/.`);
