// The Journal (site/journal.html and site/article.html). Stories are written in
// Sanity (studio-mibc/) and read here when a visitor opens a page, so a published
// story appears within about a minute and nothing has to be deployed.
//
// The stories are placed inside the page before it is sent, which also gives each
// story its own title, description and picture when its link is shared. Until the
// first story is published, the pages show the sample stories in site/a/journal.js.

const IMAGES = 'https://cdn.sanity.io/';
const FRESH = 60 * 1000;
const SECTIONS = ['News', 'Features', 'Guides', 'Opinion'];
const PAGES = new Set(['/journal', '/journal.html', '/article', '/article.html']);

// A story counts as published once its date has passed, so a future date schedules it.
const LIVE = '_type == "story" && defined(slug.current) && publishedAt <= $now';
const FIELDS = `"slug": slug.current, section, title, dek, author, publishedAt, "image": image.asset->url,
  "imageAlt": image.alt, "credit": image.credit, tags, "words": length(string::split(pt::text(body), " "))`;
const LIST = `*[${LIVE}] | order(publishedAt desc) [0...200] { ${FIELDS} }`;
const STORY = `*[${LIVE} && slug.current == $slug] | order(publishedAt desc) [0] { ${FIELDS}, source,
  body[] { ..., _type == "image" => { "url": asset->url, alt, caption } } }`;

export const isJournalPage = path => PAGES.has(path);

const escapeHtml = text => String(text ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const sized = (url, size) => `${url}?${size}&auto=format`;
const imageUrl = url => (String(url ?? '').startsWith(IMAGES) ? url : null);

function safeLink(href) {
  try {
    const url = new URL(href);
    return ['https:', 'http:', 'mailto:'].includes(url.protocol) ? url.href : null;
  } catch { return null; }
}

// ---------- Story text ----------

function spans(block) {
  const links = new Map((block.markDefs || []).map(mark => [mark._key, mark]));
  return (block.children || []).map(child => {
    let html = escapeHtml(child.text).replace(/\n/g, '<br>');
    for (const mark of child.marks || []) {
      if (mark === 'strong' || mark === 'em') html = `<${mark}>${html}</${mark}>`;
      const href = safeLink(links.get(mark)?.href);
      if (href) html = `<a href="${escapeHtml(href)}" target="_blank" rel="noopener">${html}</a>`;
    }
    return html;
  }).join('');
}

// Turns Sanity's text blocks into the small set of blocks article.html draws:
// { h } for a heading in the contents list, { html } for everything else.
export function toBlocks(body) {
  const out = [];
  let list = null;
  for (const block of body || []) {
    if (block._type === 'block' && block.listItem) {
      const tag = block.listItem === 'number' ? 'ol' : 'ul';
      if (list?.tag !== tag) out.push(list = { tag, items: [] });
      list.items.push(`<li>${spans(block)}</li>`);
      continue;
    }
    list = null;
    if (block._type === 'image') {
      const url = imageUrl(block.url);
      if (url) out.push({ html: `<figure><img src="${escapeHtml(sized(url, 'w=1200&fit=max'))}" alt="${escapeHtml(block.alt)}" loading="lazy">${block.caption ? `<figcaption>${escapeHtml(block.caption)}</figcaption>` : ''}</figure>` });
      continue;
    }
    if (block._type !== 'block') continue;
    const text = (block.children || []).map(child => child.text).join('').trim();
    if (!text) continue;
    if (block.style === 'h2') out.push({ h: text });
    else if (block.style === 'h3') out.push({ html: `<h3>${spans(block)}</h3>` });
    else if (block.style === 'blockquote') out.push({ html: `<blockquote><p>${spans(block)}</p></blockquote>` });
    else out.push({ html: `<p>${spans(block)}</p>` });
  }
  return out.map(item => (item.tag ? { html: `<${item.tag}>${item.items.join('')}</${item.tag}>` } : item));
}

const dhakaDay = value => new Date(value).toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });

export function toArticle(row) {
  const href = safeLink(row.source?.url);
  return {
    slug: row.slug,
    section: SECTIONS.includes(row.section) ? row.section : 'News',
    title: row.title || 'Untitled',
    dek: row.dek || '',
    author: row.author || 'MIBC Editorial Team',
    date: dhakaDay(row.publishedAt),
    photo: imageUrl(row.image),
    imageAlt: row.imageAlt || '',
    credit: row.credit || '',
    tags: row.tags || [],
    minutes: Math.max(1, Math.round((row.words || 0) / 200)),
    ...(href ? { source: { url: href, label: row.source.label || href } } : {}),
    ...(row.body ? { body: toBlocks(row.body) } : {}),
  };
}

// ---------- Reading from Sanity ----------

const kept = new Map();

async function query(env, groq, params = {}) {
  const key = JSON.stringify([groq, params]);
  const old = kept.get(key);
  if (old && Date.now() - old.at < FRESH) return old.result;
  try {
    const url = new URL(env.SANITY_API);
    url.searchParams.set('query', groq);
    // Whole minutes, so Sanity can answer repeat questions from its cache.
    const now = new Date(Math.floor(Date.now() / FRESH) * FRESH).toISOString();
    for (const [name, value] of Object.entries({ ...params, now })) url.searchParams.set(`$${name}`, JSON.stringify(value));
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error(`Sanity answered ${response.status}`);
    const { result } = await response.json();
    if (kept.size > 100) kept.clear();
    kept.set(key, { at: Date.now(), result });
    return result;
  } catch (error) {
    console.error('Journal stories unavailable', error?.message || error);
    if (old) return old.result; // The last good copy beats an empty page.
    throw error;
  }
}

async function load(env, slug) {
  try {
    const list = (await query(env, LIST)).map(toArticle);
    if (!list.length) return null; // Nothing published yet: the pages keep their samples.
    // Only ask for stories in the list, so made-up links cost nothing.
    const at = slug ? list.findIndex(story => story.slug === slug) : -1;
    if (at >= 0) {
      const row = await query(env, STORY, { slug });
      if (row) list[at] = toArticle(row);
    }
    return { articles: list, story: at >= 0 ? list[at] : null };
  } catch {
    return { articles: [], failed: true };
  }
}

// ---------- The page ----------

export async function serveJournal(request, env) {
  const url = new URL(request.url);
  // Without these the browser could be told its older copy is still current.
  const plain = new Request(request);
  plain.headers.delete('if-none-match');
  plain.headers.delete('if-modified-since');
  const response = await env.ASSETS.fetch(plain);
  if (response.status !== 200 || !(response.headers.get('content-type') || '').includes('text/html')) return response;

  const onArticle = url.pathname.startsWith('/article');
  const data = await load(env, onArticle ? url.searchParams.get('s') : null);
  const headers = new Headers(response.headers);
  headers.delete('etag');
  headers.delete('last-modified');
  headers.set('cache-control', 'no-cache');
  if (!data) return new Response(response.body, { headers });

  const status = data.failed ? 503 : onArticle && !data.story ? 404 : 200;
  const json = JSON.stringify({ articles: data.articles, failed: data.failed }).replace(/</g, '\\u003c');
  let page = new HTMLRewriter().on('script[src="a/journal.js"]', {
    element(element) { element.before(`<script>window.JOURNAL_LIVE=${json}</script>`, { html: true }); },
  });
  const story = data.story;
  if (story) {
    const tag = (name, value) => `<meta property="${name}" content="${escapeHtml(value)}">`;
    const tags = [
      tag('og:type', 'article'), tag('og:site_name', 'The MIBC Journal'), tag('og:title', story.title), tag('og:description', story.dek),
      tag('og:url', `${url.origin}/article?s=${encodeURIComponent(story.slug)}`),
      ...(story.photo ? [tag('og:image', sized(story.photo, 'w=1200&h=630&fit=crop')), '<meta name="twitter:card" content="summary_large_image">'] : []),
    ].join('');
    page = page
      .on('title', { element(element) { element.setInnerContent(`${story.title} | The MIBC Journal`); } })
      .on('meta[name="description"]', { element(element) { element.setAttribute('content', story.dek); } })
      .on('head', { element(element) { element.append(tags, { html: true }); } });
  }
  return page.transform(new Response(response.body, { status, headers }));
}
