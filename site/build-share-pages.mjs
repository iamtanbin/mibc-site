// Called by build-people.mjs. Writes:
//   story.html: every person's story picture (1080 x 1920) and link preview (1200 x 630). ?f=<slug> shows one story, ?f=<slug>&og its preview.
//   p/<slug>.html: the page a shared link opens. Facebook, WhatsApp, Messenger and LinkedIn read its preview tags.
//   A sub executive gets a page of their own (styles in a/person.css); an executive's link goes straight on to their card.
// Then run: node render-share.mjs   (turns story.html into share/<slug>.jpg and share/<slug>-og.jpg)
import { writeFileSync, mkdirSync, readdirSync, unlinkSync, existsSync } from 'node:fs';

// Link previews need full addresses that really load. Change this to https://nsumibc.online when the site moves there.
const SITE = 'https://mibc-site.tanbinislam35.workers.dev';

export default ({ ex, subs, esc, photoFor, initials, subPic, icons, term: TERM }) => {
  const people = [
    ...ex.map((p, i) => ({ slug: p.slug, name: p.name, color: p.color, kind: 'Executive body', no: `EB.${String(i + 1).padStart(2, '0')}`, badge: p.title, proud: 'Proud to lead NSU MIBC', line: p.bio[0], role: p.title, ini: initials(p.name, p.title), photo: photoFor(p.slug) })),
    ...subs.map(s => ({ ...s, sub: true, role: s.position ? `${s.position}, Sub Executive` : 'Sub Executive', badge: s.position || 'Sub Executive', proud: 'Proud to be part of NSU MIBC' })),
  ];
  // Long names step down in size so they never run past the pass.
  const nameSize = n => (n.length > 24 ? 'xl' : n.length > 15 ? 'l' : '');
  const face = p => p.photo ? `<img src="${p.photo}" alt="">` : `<span class="blob" aria-hidden="true"></span><span class="blob b2" aria-hidden="true"></span><span class="ini">${esc(p.ini)}</span>`;
  // Name size in a picture: as big as 'max' allows, smaller for long names and for names with one very long word.
  const longest = n => Math.max(...n.split(/\s+/).map(w => w.length), 6);
  const fit = (n, max, width) => Math.round(Math.min(n.length > 26 ? max * .66 : n.length > 18 ? max * .8 : max, width / (longest(n) * .58)));
  const url = p => `nsumibc.online/p/${p.slug}`;

  const story = p => `<figure data-f="${p.slug}"><figcaption>${esc(p.no)} ${esc(p.role)}</figcaption>
  <div class="story t-${p.color}"><span class="glow"></span>
    <div class="brand"><img src="a/img/mibc-logo.webp" alt="MIBC"><span class="yr">NSU MIBC ${TERM}</span></div>
    <div class="ticket">
      <span class="slot"></span><span class="notch l"></span><span class="notch r"></span>
      <div class="tt"><span class="lbl">MIBC<em>${esc(p.kind)}</em></span><span class="no">${esc(p.no)}</span></div>
      <div class="photo face">${face(p)}<span class="badge"><i></i>${esc(p.badge)}</span></div>
      <div class="info">
        <p class="proud">${esc(p.proud)}</p>
        <h2 class="${nameSize(p.name)}">${esc(p.name)}</h2>
        <p class="line2">${esc(p.line)}</p>
      </div>
      <div class="foot"><span class="pill"><i></i>${url(p)}</span><span class="bars"></span></div>
    </div>
    <p class="tag-line">Marketing &amp; International Business Club, North South University</p>
  </div>
  <div class="og t-${p.color}"><span class="glow"></span>
    <div class="photo face">${face(p)}</div>
    <div class="og-bd">
      <div class="brand"><img src="a/img/mibc-logo.webp" alt="MIBC"><span class="yr">${esc(p.no)}</span></div>
      <p class="proud">${esc(p.kind)}, NSU MIBC ${TERM}</p>
      <h2 class="${nameSize(p.name)}">${esc(p.name)}</h2>
      <p class="og-role">${esc(p.badge)}</p>
      <span class="pill"><i></i>Meet the whole team at nsumibc.online</span>
    </div>
  </div></figure>`;

  const subStory = p => `<figure data-f="${p.slug}"><figcaption>${esc(p.name)}, ${esc(p.role)}</figcaption>
  <div class="story full t-${p.color}"><div class="ph">${subPic(p)}</div><img class="logo" src="a/img/mibc-logo.webp" alt="MIBC">
    <div class="who"><span class="soft">${p.slug && photoFor(p.slug) ? '<i></i><i></i>' : ''}</span><p class="big" style="--fs:${fit(p.name, 168, 920)}px">${esc(p.name)}</p><p class="r">${esc(p.badge)}</p><p class="y">NSU MIBC, fiscal year ${esc(TERM)}</p></div>
  </div>
  <div class="og full t-${p.color}"><div class="ph">${subPic(p)}</div>
    <div class="who"><img class="logo" src="a/img/mibc-logo.webp" alt="MIBC"><p class="big" style="--fs:${fit(p.name, 104, 544)}px">${esc(p.name)}</p><p class="r">${esc(p.badge)}</p><p class="y">Fiscal year ${esc(TERM)}</p></div>
  </div></figure>`;

  // A sub executive's own page.
  const ico = i => `<svg class="ico" aria-hidden="true"><use href="#${i}"/></svg>`;
  const personal = p => `<body class="t-${p.color}">
${icons}
<main class="me">
  <div class="ph">${subPic(p, '../')}</div>
  <div class="bd">
    <a class="home" href="../" aria-label="NSU MIBC home"><img class="logo" src="../a/img/mibc-logo.webp" alt="NSU MIBC" width="384" height="275"></a>
    <div class="who"><span class="soft" aria-hidden="true">${photoFor(p.slug) ? '<i></i><i></i>' : ''}</span>
      <h1 style="--l:${longest(p.name)}">${esc(p.name)}</h1>
      <p class="role">${esc(p.badge)}</p>
      <p class="club">NSU MIBC, fiscal year ${esc(TERM)}</p>
      <div class="go"><button class="main press" type="button" data-share="${p.slug}">${ico('share')}Share this card</button><a class="press" href="${esc(p.facebook)}">${ico('fb')}Facebook</a><a class="press" href="${esc(p.linkedin)}">${ico('in')}LinkedIn</a><a class="press" href="mailto:${esc(p.email)}">${ico('mail')}Email</a></div>
    </div>
    <a class="all" href="../people.html#sub-executives">Meet all our sub executives${ico('arrow')}</a>
  </div>
</main>
<script src="../people/share.js"></script>
</body>`;

  writeFileSync('story.html', `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Story pictures | NSU MIBC</title>
<meta name="description" content="The share pictures for every MIBC executive and sub executive.">
<link rel="icon" href="a/img/mibc-logo.webp">
<link rel="stylesheet" href="a/base.css">
<link rel="stylesheet" href="a/lp.css">
<link rel="stylesheet" href="a/people.css">
<link rel="stylesheet" href="a/story.css">
</head>
<body>
<main class="gallery">
${people.map(p => p.sub ? subStory(p) : story(p)).join('\n')}
</main>
<script>
const q = new URLSearchParams(location.search), f = q.get('f');
if (f) { document.body.classList.add('one'); if (q.has('og')) document.body.classList.add('show-og'); document.querySelector('figure[data-f="' + f + '"]')?.classList.add('sel'); }
</script>
</body>
</html>
`);

  mkdirSync('p', { recursive: true });
  for (const old of readdirSync('p')) if (old.endsWith('.html') && !people.some(p => `${p.slug}.html` === old)) unlinkSync(`p/${old}`);
  for (const p of people) {
    const title = `${p.name}, ${p.role} | NSU MIBC`;
    const desc = `${p.proud}. Meet ${p.name} and the whole team of the Marketing & International Business Club, North South University.`;
    const to = `../people.html#${p.slug}`;
    writeFileSync(`p/${p.slug}.html`, `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${SITE}/p/${p.slug}">
<meta property="og:type" content="profile">
<meta property="og:site_name" content="NSU MIBC">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${SITE}/p/${p.slug}">
<meta property="og:image" content="${SITE}/share/${p.slug}-og.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(p.name)}'s MIBC card">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="../a/img/mibc-logo.webp">
${p.sub ? `<meta name="theme-color" content="#240c15">
${['base', 'lp', 'site', 'people', 'person'].map(c => `<link rel="stylesheet" href="../a/${c}.css">`).join('\n')}
</head>
${personal(p)}` : `<meta http-equiv="refresh" content="0; url=${to}">
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#170d12;color:#f4efe4;font:500 1.05rem/1.5 system-ui,sans-serif}a{color:#f0a3a3}</style>
</head>
<body>
<p>Opening ${esc(p.name)}'s card. <a href="${to}">Go now</a></p>
<script>location.replace(${JSON.stringify(to)});</script>
</body>`}
</html>
`);
  }
  if (!existsSync('share')) mkdirSync('share');
};
