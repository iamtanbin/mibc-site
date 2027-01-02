// Builds one page per flagship event from events/events.json: event-<slug>.html.
// Any value left as null in the JSON shows as a TBA placeholder. Run from this folder: node build-events.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const { events } = JSON.parse(readFileSync('events/events.json', 'utf8'));
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const TBA = (what = 'TBA') => `<span class="tba">${what}</span>`;
const val = (x, what) => (x === null || x === undefined || x === '' ? TBA(what) : esc(x));
const img = (base, alt, sizes, extra = '') => `<img src="a/photos/${base}-960.jpg" srcset="a/photos/${base}-500.jpg 500w, a/photos/${base}-960.jpg 960w" sizes="${sizes}" alt="${esc(alt)}" loading="lazy" decoding="async"${extra}>`;

const ICONS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <symbol id="arrow" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></symbol>
  <symbol id="back" viewBox="0 0 24 24"><path d="M19 12H5M11 6l-6 6 6 6"/></symbol>
  <symbol id="out" viewBox="0 0 24 24"><path d="M7 17 17 7M8 7h9v9"/></symbol>
  <symbol id="chev" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></symbol>
</defs></svg>`;
const NAV = [['10-home.html', 'Home'], ['about.html', 'About'], ['events.html', 'Events'], ['people.html', 'People'], ['journal.html', 'Journal'], ['faculty-advisor.html', 'Faculty Advisor'], ['partners.html', 'Partners'], ['contact.html', 'Contact']];
const PEOPLE_MENU = "<div class=\"dd-menu\"><a href=\"people.html#executives\" style=\"--d:#ef6a72\"><i aria-hidden=\"true\"></i><span>Executive Body<small>The seven who lead</small></span></a><a href=\"people.html#sub-executives\" style=\"--d:#ef9d9d\"><i aria-hidden=\"true\"></i><span>Sub Executives<small>All 31, on one page</small></span></a><a href=\"people.html#senior\" style=\"--d:#e8bdb8\"><i aria-hidden=\"true\"></i><span>Senior Members<small>The honour roll</small></span></a><a href=\"people.html#general\" style=\"--d:#f4efe4\"><i aria-hidden=\"true\"></i><span>General Members<small>The whole community</small></span></a><a href=\"hall-of-fame.html\" style=\"--d:#fbe3dc\"><i aria-hidden=\"true\"></i><span>Hall of Fame<small>Past EBs and sub EBs</small></span></a></div>", PEOPLE_SUB = "<div class=\"sheet-sub\"><a href=\"people.html#executives\" style=\"--d:#ef6a72\"><i aria-hidden=\"true\"></i>Executive Body</a><a href=\"people.html#sub-executives\" style=\"--d:#ef9d9d\"><i aria-hidden=\"true\"></i>Sub Executives</a><a href=\"people.html#senior\" style=\"--d:#e8bdb8\"><i aria-hidden=\"true\"></i>Senior Members</a><a href=\"people.html#general\" style=\"--d:#f4efe4\"><i aria-hidden=\"true\"></i>General Members</a><a href=\"hall-of-fame.html\" style=\"--d:#fbe3dc\"><i aria-hidden=\"true\"></i>Hall of Fame</a></div>";
const navLinks = sheet => NAV.map(([h, t]) => { const a = `<a href="${h}"${t === 'Events' ? ' aria-current="page"' : ''}>${sheet && t === 'About' ? 'About us' : t}</a>`; return t !== 'People' ? a : sheet ? a + PEOPLE_SUB : `<div class="dd">${a}${PEOPLE_MENU}</div>`; }).join('');

const LABELS = {
  competition: { totals: [['editions', 'Editions held'], ['participants', 'Total participants'], ['universities', 'Universities taken part'], ['prizePool', 'Combined prize pool']], nums: [['participants', 'Participants'], ['teams', 'Teams'], ['universities', 'Universities'], ['prizePool', 'Prize pool']], theme: 'Theme or case' },
  sessions: { totals: [['editions', 'Editions held'], ['participants', 'Total attendees'], ['speakers', 'Speakers hosted'], ['sessions', 'Sessions run']], nums: [['participants', 'Attendees'], ['speakers', 'Speakers'], ['sessions', 'Sessions']], theme: 'Topic' }
};
const PLACES = ['Champion', '1st runner-up', '2nd runner-up'];

const tabLabel = (e, ed) => e.kind === 'sessions' ? (ed.year ? `${ed.year} · ${ed.theme}` : ed.theme || ed.label) : (ed.year ? `${ed.label} · ${ed.year}` : ed.label);
const edTitle = (e, ed) => e.kind === 'sessions' ? esc(ed.theme || ed.label) : `${esc(ed.label)}${ed.year ? `, ${esc(ed.year)}` : ''}`;

function edition(e, ed, i) {
  const L = LABELS[e.kind];
  const people = e.kind === 'sessions'
    ? `<p class="sub">Speakers</p><ol class="podium">${(ed.speakerList || []).map(s => `<li><span class="place" aria-hidden="true">${(s && s.name ? s.name[0] : '·')}</span><span><b>${s && s.name ? esc(s.name) : TBA('Speaker name TBA')}</b><small>${s && s.role ? esc(s.role) : TBA('Role and company TBA')}</small></span><em></em></li>`).join('')}</ol>`
    : `<p class="sub">Winners</p><ol class="podium">${(ed.podium || []).map((w, k) => `<li><span class="place" aria-hidden="true">${k + 1}</span><span><b>${w && w.team ? esc(w.team) : TBA('Team name TBA')}</b><small>${PLACES[k]} · ${w && w.uni ? esc(w.uni) : TBA('University TBA')}</small></span><em>${w && w.prize ? esc(w.prize) : TBA('Prize TBA')}</em></li>`).join('')}</ol>`;
  return `
      <div class="ed" id="ed-${i}" role="tabpanel" aria-labelledby="tab-${i}" tabindex="0"${i ? ' hidden' : ''}>
        <div class="pic img-line">${img(ed.photo, '', '(max-width: 1100px) 88vw, 44vw')}<span>${esc(tabLabel(e, ed))}</span></div>
        <div>
          <h3>${edTitle(e, ed)}</h3>
          <dl class="meta"><dt>${L.theme}</dt><dd>${val(ed.theme)}</dd><dt>Dates</dt><dd>${val(ed.dates)}</dd><dt>Venue</dt><dd>${val(ed.venue)}</dd></dl>
          <div class="nums${L.nums.length === 3 ? ' n3' : ''}">${L.nums.map(([k, t]) => `<div><b>${val(ed[k])}</b><small>${t}</small></div>`).join('')}</div>
          ${people}
        </div>
      </div>`;
}

function table(e) {
  const comp = e.kind !== 'sessions';
  const cols = comp ? ['Edition', 'Year', 'Dates', 'Participants', 'Prize pool', 'Champion'] : ['Edition', 'Year', 'Topic', 'Dates', 'Attendees', 'Speakers'];
  const rows = e.editions.map((ed, i) => {
    const cells = comp
      ? [ed.year, ed.dates, ed.participants, ed.prizePool, ed.podium && ed.podium[0] && ed.podium[0].team]
      : [ed.year, ed.theme, ed.dates, ed.participants, ed.speakers];
    return `<tr><td><a class="lnk" href="#editions" data-ed="ed-${i}">${esc(comp ? ed.label : ed.year || 'Earlier edition')}</a></td>${cells.map((c, k) => `<td data-l="${cols[k + 1]}">${val(c)}</td>`).join('')}</tr>`;
  }).join('\n          ');
  return `<table class="tbl"><thead><tr>${cols.map(c => `<th scope="col">${c}</th>`).join('')}</tr></thead>
        <tbody>
          ${rows}
        </tbody></table>`;
}

for (const e of events) {
  const L = LABELS[e.kind];
  const others = events.filter(o => o !== e);
  const desc = `${e.name}, a flagship event of the Marketing and International Business Club, North South University: its main focus, a brief history and every previous edition with participants, winners, prize pool and dates.`;
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(e.name)} | NSU MIBC</title>
<meta name="description" content="${esc(desc)}">
<meta name="theme-color" content="#170d12">
<link rel="icon" href="a/img/mibc-logo.webp">
<link rel="preload" href="a/fonts/dm-sans.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="a/base.css">
<link rel="stylesheet" href="a/lp.css">
<link rel="stylesheet" href="a/site.css">
<link rel="stylesheet" href="a/event.css">
<!-- Generated by build-events.mjs from events/events.json. Edit the JSON, not this file. -->
<link rel="stylesheet" href="a/nav-dd.css">
</head>
<body style="--ac:${e.accent};--sf:${e.soft}">
<script>if (new URLSearchParams(location.search).has("still")) document.documentElement.classList.add("is-capture");</script>
${ICONS}
<a class="skip" href="#main">Skip to content</a>
<header class="top">
  <a href="10-home.html" aria-label="NSU MIBC home"><img class="logo" src="a/img/mibc-logo.webp" alt="MIBC" width="384" height="275"></a>
  <nav aria-label="Main">${navLinks(false)}</nav>
  <button class="burger press" type="button" aria-expanded="false" aria-controls="sheet" aria-label="Open menu"><span></span><span></span></button>
</header>
<nav class="sheet" id="sheet" aria-label="Menu">${navLinks(true)}</nav>

<main id="main">
  <section class="ehero" aria-labelledby="h1">
    <div>
      <nav class="crumbs" aria-label="Breadcrumb"><a href="10-home.html">Home</a><svg class="ico" aria-hidden="true"><use href="#chev"/></svg><a href="events.html">Events</a><svg class="ico" aria-hidden="true"><use href="#chev"/></svg><span aria-current="page">${esc(e.name)}</span></nav>
      <div class="hd"><span class="no">${e.no} / 04</span>${e.tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>
      <h1 id="h1">${esc(e.name)}</h1>
      <p class="focus">Main focus: <b>${esc(e.focus)}</b></p>
      <div class="status">
        <span class="pill"><i aria-hidden="true"></i>${esc(e.status)}</span>
        <div class="btns"><a class="btn press" href="#newsletter">Get updates<svg class="ico"><use href="#arrow"/></svg></a><a class="btn ghost press" href="#editions">Past editions</a></div>
      </div>
    </div>
    <figure class="shot"><div class="ph img-line">${img(e.photo, e.photoAlt, '(max-width: 1100px) 88vw, 40vw', ' fetchpriority="high"').replace(' loading="lazy"', '')}</div><img class="logo${e.logoDark ? ' dark' : ''}" src="${e.logo}" alt="${esc(e.name)} logo" decoding="async"></figure>
  </section>

  <div class="totals" role="list" aria-label="${esc(e.name)} across every edition">
    ${L.totals.map(([k, t]) => `<div role="listitem"><b>${val(e.totals[k])}</b><small>${t}</small></div>`).join('\n    ')}
  </div>
  <p class="totals-note">Across every edition of ${esc(e.name)} so far.</p>

  <section class="sec" aria-labelledby="hist-h">
    <div class="story">
      <div>
        <h2 id="hist-h">How ${esc(e.name)} <span class="serif">began.</span></h2>
        <p class="lead">${esc(e.intro)}</p>
        ${e.history ? `<p class="lead">${esc(e.history)}</p>` : `<p class="slot">The story of ${esc(e.name)} goes here: when and why it started, who started it and how it has grown since.</p>`}
        <div class="facts">${e.facts.map(([k, v]) => `<div><small>${esc(k)}</small><b>${esc(v)}</b></div>`).join('')}</div>
      </div>
      <ol class="miles" aria-label="Milestones">
        ${e.milestones.map(m => `<li><span class="yr">${val(m.year, 'Year TBA')}</span><b>${esc(m.title)}</b>${m.text ? `<p>${esc(m.text)}</p>` : `<p>${TBA('Details to come')}</p>`}</li>`).join('\n        ')}
      </ol>
    </div>
  </section>

  <section class="sec" aria-labelledby="run-h">
    <div class="sec-hd"><div><h2 id="run-h">Three steps from <span class="serif">brief to stage.</span></h2></div></div>
    <ol class="steps">${e.rounds.map(([t, s]) => `<li><b>${esc(t)}</b><span>${esc(s)}</span></li>`).join('')}</ol>
  </section>

  <section class="sec" id="editions" aria-labelledby="ed-h">
    <div class="sec-hd"><div><h2 id="ed-h">Every edition, <span class="serif">on the record.</span></h2></div><p>${e.kind === 'sessions' ? 'Pick an edition to see its topic, dates, attendees and speakers.' : 'Pick an edition to see its dates, participants, prize pool and winners.'}</p></div>
    <div class="tabs" role="tablist" aria-label="Editions">
      ${e.editions.map((ed, i) => `<button type="button" role="tab" id="tab-${i}" aria-controls="ed-${i}" aria-selected="${!i}" tabindex="${i ? -1 : 0}">${esc(tabLabel(e, ed))}</button>`).join('\n      ')}
    </div>${e.editions.map((ed, i) => edition(e, ed, i)).join('')}
    <div class="glance">
      <h3>All editions at a glance</h3>
      ${table(e)}
    </div>
  </section>

  <section class="sec gal" aria-labelledby="gal-h">
    <div class="sec-hd"><div><h2 id="gal-h">Moments from <span class="serif">past editions.</span></h2></div><div class="strip-ctl"><button type="button" class="press" data-strip="-1" aria-label="Previous photos"><svg class="ico"><use href="#back"/></svg></button><button type="button" class="press" data-strip="1" aria-label="Next photos"><svg class="ico"><use href="#arrow"/></svg></button></div></div>
    <div class="strip" id="strip" tabindex="0" aria-label="Photo gallery">
      ${e.gallery.map(g => `<figure class="img-line">${img(g, '', '(max-width: 760px) 78vw, 30vw')}</figure>`).join('\n      ')}
    </div>
  </section>

  <section class="sec" aria-labelledby="more-h">
    <div class="sec-hd"><div><h2 id="more-h">More flagship <span class="serif">events.</span></h2></div><a class="lnk" href="events.html">All events<svg class="ico"><use href="#arrow"/></svg></a></div>
    <div class="others">
      ${others.map(o => `<a href="event-${o.slug}.html" style="--c:${o.accent}"><span class="top-row"><img class="${o.logoDark ? 'dark' : ''}" src="${o.logo}" alt="" loading="lazy" decoding="async"><svg class="ico" aria-hidden="true"><use href="#arrow"/></svg></span><span><b>${esc(o.name)}</b><span>${esc(o.tags[0])}</span></span></a>`).join('\n      ')}
    </div>
  </section>
</main>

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
      <div id="newsletter"><h3>Newsletter</h3><label class="flab" for="nm">Your email</label><form id="nf" novalidate><input id="nm" type="email" placeholder="you@northsouth.edu" autocomplete="email"><button class="btn press" type="submit">Join</button></form><p class="msg" id="nmsg" role="status"></p></div>
    </div>
  </div>
  <span class="wordmark" id="wordmark" aria-hidden="true">MI<span class="wm-b">B</span>C</span>
  <p class="credits">History, edition details, numbers and winners are placeholders until the club supplies them. Photographs are Wikimedia Commons stand-ins.</p>
</footer>
<nav class="concepts" aria-label="Pages"><span>Page</span><a href="10-home.html">Home</a><a href="about.html">About</a><a href="events.html" aria-current="page">Events</a><a href="people.html">People</a></nav>
<script src="a/event.js" defer></script>
<script src="a/motion.js" defer></script>
</body>
</html>
`;
  writeFileSync(`event-${e.slug}.html`, html);
  console.log(`event-${e.slug}.html`);
}
