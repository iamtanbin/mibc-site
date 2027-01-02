// The Journal. Organizers write stories on /organizer/journal/ (super admins
// only, addresses under /api/tm/journal/). Visitors read them on /journal and
// /journal/<slug>.
//
// The stories are placed inside the page before it is sent, which also gives each
// story its own title, description and picture when its link is shared. While no
// story is published, the pages show the sample stories in site/a/journal.js.

import { MAX_HTML, cleanHtml, decode, escapeHtml, stripTags, transform } from './email-html.mjs';

const SECTIONS = ['News', 'Features', 'Guides', 'Opinion'];
const PAGES = new Set(['/journal', '/journal.html', '/article', '/article.html']);
const COVER = /^\/n\/i\/[0-9a-f]{32}\.(png|jpg|gif|webp)$/;
const OWN_PICTURE = /https?:\/\/[^/"\s]+(\/n\/i\/[0-9a-f]{32}\.(?:png|jpg|gif|webp))/g;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export class JournalError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' },
  });
}

const line = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const dhakaDay = value => new Date(value).toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });

// ---------- Story text ----------

// On top of the email rules: no colours, sizes or alignment, because the page has
// its own look. Our own pictures are kept without a domain, so they survive a move.
export async function cleanStory(html) {
  const safe = await cleanHtml(html);
  const plain = await transform(new HTMLRewriter().on('*', {
    element(el) {
      const tag = el.tagName;
      if (tag === 'span' || tag === 'div' || tag === 'u') { el.removeAndKeepContent(); return; }
      el.removeAttribute('style');
      if (tag === 'h1') el.tagName = 'h2';
      if (tag === 'a') {
        el.removeAttribute('data-btn');
        if (!el.hasAttribute('href')) { el.removeAndKeepContent(); return; }
        el.setAttribute('target', '_blank');
        el.setAttribute('rel', 'noopener');
      }
      if (tag === 'img') { el.removeAttribute('width'); el.setAttribute('loading', 'lazy'); }
    },
  }), safe);
  return plain.replace(/(<img\b[^>]*)/g, tag => tag.replace(OWN_PICTURE, '$1'))
    .replace(/<(p|h2|h3|blockquote)>(?:\s|&nbsp;|\u00a0|<br\s*\/?>)*<\/\1>/g, '').trim();
}

const wordsIn = html => decode(stripTags(html.replace(/<\/(p|h2|h3|li|td|th)>|<br\s*\/?>/g, ' '))).split(/\s+/).filter(Boolean).length;

// Reads and cleans what the Write screen sends.
async function readStory(request) {
  const body = await request.json().catch(() => ({}));
  const html = String(body.body ?? '');
  if (html.length > MAX_HTML) throw new JournalError(413, 'This story is too long. Split it into two stories.');
  const cover = String(body.cover ?? '').replace(/^https?:\/\/[^/]+/, '');
  const text = await cleanStory(html);
  return {
    title: line(body.title, 90),
    dek: line(body.dek, 220),
    body: text,
    words: wordsIn(text),
    section: SECTIONS.includes(body.section) ? body.section : 'News',
    author: line(body.author, 80) || 'MIBC Editorial Team',
    cover: COVER.test(cover) ? cover : '',
    cover_alt: line(body.coverAlt, 200),
    credit: line(body.credit, 120),
  };
}

// The first thing missing before readers can see it, or null.
function missing(story) {
  if (!story.title) return 'Write a headline first.';
  if (!story.dek) return 'Write a summary before publishing.';
  if (!story.words) return 'Write the story before publishing.';
  if (!story.cover) return 'Add a cover photo before publishing.';
  if (!story.cover_alt) return 'Describe the photo before publishing. Readers who cannot see it will hear this.';
  return null;
}

// ---------- Organizer side (called from worker/ticketing.mjs, super admins only) ----------

const COLUMNS = ['title', 'dek', 'body', 'words', 'section', 'author', 'cover', 'cover_alt', 'credit'];

const toRow = row => ({
  id: row.id, title: row.title, section: row.section, cover: row.cover, coverAlt: row.cover_alt,
  publishedAt: row.published_at, updatedAt: row.updated_at, url: row.slug ? `/journal/${row.slug}` : null,
});
// The editor only accepts full picture addresses.
const toStory = (row, origin) => ({
  ...toRow(row), status: row.status, dek: row.dek, author: row.author, credit: row.credit,
  body: row.body.replace(/(<img\b[^>]*src=")(\/n\/i\/)/g, `$1${origin}$2`),
});

async function find(env, id) {
  const row = await env.DB.prepare('SELECT * FROM journal_stories WHERE id = ?').bind(id).first();
  if (!row) throw new JournalError(404, 'This story no longer exists.');
  return row;
}

async function list(env) {
  const { results } = await env.DB.prepare(`SELECT id, slug, status, title, section, cover, cover_alt, published_at, updated_at
    FROM journal_stories ORDER BY position, id`).all();
  return json({
    drafts: results.filter(row => row.status === 'draft').sort((a, b) => b.updated_at - a.updated_at).map(toRow),
    published: results.filter(row => row.status === 'published').map(toRow),
  });
}

export function slugify(title) {
  const full = title.normalize('NFKD').replace(/[\u0300-\u036f'’]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  // Long headlines are cut at a word.
  return full.length <= 70 ? full : full.slice(0, 71).replace(/-[^-]*$/, '');
}

async function freeSlug(env, row) {
  const base = slugify(row.title) || `story-${row.id}`;
  for (let n = 1; n < 100; n += 1) {
    const slug = n === 1 ? base : `${base}-${n}`;
    if (!await env.DB.prepare('SELECT 1 FROM journal_stories WHERE slug = ?').bind(slug).first()) return slug;
  }
  return `${base}-${row.id}-${Date.now()}`;
}

async function publish(env, row, username) {
  const problem = missing(row);
  if (problem) throw new JournalError(400, problem);
  if (row.status === 'published') return row;
  const now = Date.now();
  return env.DB.prepare(`UPDATE journal_stories SET status = 'published', slug = ?, published_at = COALESCE(published_at, ?), updated_at = ?, updated_by = ?,
    position = (SELECT COALESCE(MIN(position), 1) - 1 FROM journal_stories WHERE status = 'published') WHERE id = ? RETURNING *`)
    .bind(row.slug || await freeSlug(env, row), now, now, username, row.id).first();
}

async function move(env, row, direction) {
  if (row.status !== 'published' || !['up', 'down'].includes(direction)) throw new JournalError(400, 'Only published stories can be arranged.');
  const up = direction === 'up';
  const other = await env.DB.prepare(`SELECT id, position FROM journal_stories WHERE status = 'published' AND position ${up ? '<' : '>'} ?
    ORDER BY position ${up ? 'DESC' : 'ASC'} LIMIT 1`).bind(row.position).first();
  if (!other) return;
  const place = env.DB.prepare('UPDATE journal_stories SET position = ? WHERE id = ?');
  await env.DB.batch([place.bind(other.position, row.id), place.bind(row.position, other.id)]);
}

export async function handleJournalAdmin(request, env, path, username) {
  const { method } = request;
  const { origin } = new URL(request.url);
  const now = Date.now();

  if (path === 'journal/stories' && method === 'GET') return list(env);
  if (path === 'journal/stories' && method === 'POST') {
    const story = await readStory(request);
    if (!story.title) throw new JournalError(400, 'Write a headline first.');
    const row = await env.DB.prepare(`INSERT INTO journal_stories (${COLUMNS.join(', ')}, created_at, updated_at, updated_by)
      VALUES (${COLUMNS.map(() => '?').join(', ')}, ?, ?, ?) RETURNING *`)
      .bind(...COLUMNS.map(name => story[name]), now, now, username).first();
    return json({ story: toStory(row, origin) }, 201);
  }
  // The story as readers would see it. Nothing is saved.
  if (path === 'journal/preview' && method === 'POST') {
    const story = await readStory(request);
    return json({ article: toArticle({ ...story, slug: '', title: story.title || 'Headline', published_at: now }) });
  }

  const match = path.match(/^journal\/stories\/(\d+)(?:\/(publish|unpublish|move))?$/);
  if (!match) return null;
  const row = await find(env, Number(match[1]));
  const action = match[2];

  if (!action && method === 'GET') return json({ story: toStory(row, origin) });
  if (!action && method === 'PUT') {
    const story = await readStory(request);
    const problem = row.status === 'published' ? missing(story) : !story.title && 'Write a headline first.';
    if (problem) throw new JournalError(400, problem);
    const saved = await env.DB.prepare(`UPDATE journal_stories SET ${COLUMNS.map(name => `${name} = ?`).join(', ')}, updated_at = ?, updated_by = ? WHERE id = ? RETURNING *`)
      .bind(...COLUMNS.map(name => story[name]), now, username, row.id).first();
    return json({ story: toStory(saved, origin) });
  }
  if (!action && method === 'DELETE') {
    const gone = await env.DB.prepare("DELETE FROM journal_stories WHERE id = ? AND status = 'draft'").bind(row.id).run();
    if (!gone.meta?.changes) throw new JournalError(409, 'Unpublish this story before deleting it.');
    return json({ ok: true });
  }
  if (method !== 'POST') return null;
  if (action === 'publish') return json({ story: toStory(await publish(env, row, username), origin) });
  if (action === 'unpublish') {
    await env.DB.prepare("UPDATE journal_stories SET status = 'draft', updated_at = ?, updated_by = ? WHERE id = ?").bind(now, username, row.id).run();
    return json({ ok: true });
  }
  if (action === 'move') {
    await move(env, row, (await request.json().catch(() => ({}))).direction);
    return list(env);
  }
  return null;
}

// ---------- Public pages ----------

export const isJournalPage = path => PAGES.has(path) || /^\/journal\/[^/]+$/.test(path);

// The shape site/a/journal.js works with.
const toArticle = row => ({
  slug: row.slug, section: row.section, title: row.title, dek: row.dek, author: row.author,
  date: dhakaDay(row.published_at), photo: row.cover, imageAlt: row.cover_alt, credit: row.credit,
  tags: [], minutes: Math.max(1, Math.round(row.words / 200)),
  ...(row.body === undefined ? {} : { html: row.body }),
});

async function load(env, slug) {
  try {
    const { results } = await env.DB.prepare(`SELECT slug, section, title, dek, author, published_at, cover, cover_alt, credit, words
      FROM journal_stories WHERE status = 'published' ORDER BY position LIMIT 200`).all();
    if (!results.length) return null; // Nothing published: the pages keep their samples.
    const articles = results.map(toArticle);
    const row = slug && await env.DB.prepare("SELECT * FROM journal_stories WHERE slug = ? AND status = 'published'").bind(slug).first();
    const story = row ? toArticle(row) : null;
    if (story) {
      const at = articles.findIndex(item => item.slug === slug);
      if (at < 0) articles.push(story); else articles[at] = story;
    }
    return { articles, story };
  } catch (error) {
    console.error('Journal stories unavailable', error?.message || error);
    return { articles: [], failed: true };
  }
}

// Story pages sit one level down (/journal/<slug>), so "a/base.css" becomes "/a/base.css".
const rooted = name => ({
  element(el) {
    const value = el.getAttribute(name);
    if (value && !/^(?:[a-z][a-z0-9+.-]*:|[/#?])/i.test(value)) el.setAttribute(name, `/${value.replace(/^\.\//, '')}`);
  },
});

export async function serveJournal(request, env) {
  const url = new URL(request.url);
  const nested = url.pathname.startsWith('/journal/');
  const onArticle = nested || url.pathname.startsWith('/article');
  const old = url.searchParams.get('s');
  // Links shared before stories had their own address.
  if (!nested && onArticle && old && SLUG.test(old)) return new Response(null, { status: 302, headers: { location: `/journal/${old}`, 'cache-control': 'no-cache' } });
  const slug = nested ? url.pathname.slice('/journal/'.length) : null;

  // A fresh request, or the browser could be told its older copy is still current.
  const response = await env.ASSETS.fetch(new Request(nested ? `${url.origin}/article` : url.href, { method: request.method, redirect: 'manual' }));
  if (response.status !== 200 || !(response.headers.get('content-type') || '').includes('text/html')) return response;

  const data = await load(env, slug && SLUG.test(slug) ? slug : null);
  const headers = new Headers(response.headers);
  headers.delete('etag');
  headers.delete('last-modified');
  headers.set('cache-control', 'no-cache');

  const page = new HTMLRewriter();
  if (nested) page.on('[href]', rooted('href')).on('[src]', rooted('src'));
  if (data) {
    const live = JSON.stringify({ articles: data.articles, failed: data.failed }).replace(/</g, '\\u003c');
    page.on('script[src="a/journal.js"]', { element(el) { el.before(`<script>window.JOURNAL_LIVE=${live}</script>`, { html: true }); } });
  }
  const story = data?.story;
  if (story) {
    const tag = (name, value) => `<meta property="${name}" content="${escapeHtml(value)}">`;
    const address = `${url.origin}/journal/${story.slug}`;
    const tags = [
      `<link rel="canonical" href="${address}">`,
      tag('og:type', 'article'), tag('og:site_name', 'The MIBC Journal'), tag('og:title', story.title), tag('og:description', story.dek), tag('og:url', address),
      tag('og:image', `${url.origin}${story.photo}`), tag('og:image:alt', story.imageAlt), '<meta name="twitter:card" content="summary_large_image">',
    ].join('');
    page
      .on('title', { element(el) { el.setInnerContent(`${story.title} | The MIBC Journal`); } })
      .on('meta[name="description"]', { element(el) { el.setAttribute('content', story.dek); } })
      .on('head', { element(el) { el.append(tags, { html: true }); } });
  }
  const status = data?.failed ? 503 : nested && data && !story ? 404 : 200;
  return page.transform(new Response(response.body, { status, headers }));
}
