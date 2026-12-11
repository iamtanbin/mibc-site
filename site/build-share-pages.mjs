// Called by build-people.mjs. Writes:
//   story.html: every person's story picture (1080 x 1920) and link preview (1200 x 630). ?f=<slug> shows one story, ?f=<slug>&og its preview.
//   p/<slug>.html: one small link page per person. Facebook, WhatsApp, Messenger and LinkedIn read its preview tags; visitors go straight on to their card.
// Then run: node render-share.mjs   (turns story.html into share/<slug>.jpg and share/<slug>-og.jpg)
import { writeFileSync, mkdirSync, readdirSync, unlinkSync, existsSync } from 'node:fs';

const SITE = 'https://nsumibc.online';
const TERM = '2026–27';

export default ({ ex, subs, team, esc, photoFor, initials }) => {
  const people = [
    ...ex.map((p, i) => ({ slug: p.slug, name: p.name, color: p.color, kind: 'Executive body', no: `EB.${String(i + 1).padStart(2, '0')}`, badge: p.title, proud: 'Proud to lead NSU MIBC', line: p.bio[0], role: p.title, ini: initials(p.name, p.title), photo: photoFor(p.slug) })),
    ...subs.map(s => ({ slug: s.slug, name: s.name, color: s.color, kind: 'Sub executive', no: `No.${s.slug.slice(4)}`, badge: s.position || 'Sub Executive', proud: 'Proud to be part of NSU MIBC', tags: s.teams, role: s.position ? `${s.position}, Sub Executive` : 'Sub Executive', ini: initials(s.name, s.position || ''), photo: photoFor(s.slug) })),
  ];
  // Long names step down in size so they never run past the pass.
  const nameSize = n => (n.length > 24 ? 'xl' : n.length > 15 ? 'l' : '');
  const face = p => p.photo ? `<img src="${p.photo}" alt="">` : `<span class="blob" aria-hidden="true"></span><span class="blob b2" aria-hidden="true"></span><span class="ini">${esc(p.ini)}</span>`;
  const tags = p => p.tags ? `<ul class="roles">${p.tags.map(t => `<li class="role-tag t-${team[t].color}"><i></i>${esc(team[t].name)}</li>`).join('')}</ul>` : '';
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
        ${p.line ? `<p class="line2">${esc(p.line)}</p>` : tags(p)}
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
      <p class="og-role">${esc(p.tags ? p.tags.map(t => team[t].name).join(", ") : p.badge)}</p>
      <span class="pill"><i></i>Meet the whole team at nsumibc.online</span>
    </div>
  </div></figure>`;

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
${people.map(story).join('\n')}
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
<meta http-equiv="refresh" content="0; url=${to}">
<link rel="icon" href="../a/img/mibc-logo.webp">
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#170d12;color:#f4efe4;font:500 1.05rem/1.5 system-ui,sans-serif}a{color:#f0a3a3}</style>
</head>
<body>
<p>Opening ${esc(p.name)}'s card. <a href="${to}">Go now</a></p>
<script>location.replace(${JSON.stringify(to)});</script>
</body>
</html>
`);
  }
  if (!existsSync('share')) mkdirSync('share');
};
