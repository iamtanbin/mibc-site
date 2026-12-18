// The club newsletter: subscribers, newsletter campaigns, open and click
// tracking, and unsubscribe. Newsletters go through the same queue and sender as
// event emails (worker/mail.mjs), so they share the mailbox's daily limit, and
// event emails are always sent first.
//
// Public addresses (no sign in):
//   POST /api/newsletter/join          a Join box on the website, or the link in event emails
//   GET  /api/newsletter/status        what the /newsletter page shows
//   POST /api/newsletter/unsubscribe   the page's button, and Gmail's one-click unsubscribe
//   POST /api/newsletter/resubscribe
//   GET  /n/o/<row>/<sig>.gif          open tracking pixel
//   GET  /n/c/<row>/<sig>?u=<link>     click tracking, then a redirect to the link
// Organizer addresses are under /api/tm/newsletter/ (super admins only).

import { MailError, quota, wake } from './mail.mjs';
import { randomHex } from './ticketing-shared.mjs';

export const PUBLIC_NEWSLETTER_API = '/api/newsletter/';
export const TRACK_PREFIX = '/n/';

const DAY = 24 * 3600 * 1000;
const PAGE_SIZE = 50;
const MAX_IMPORT = 5000;
const IMPORT_CHUNK = 500;
const MAX_HTML = 100_000;
const STATUSES = ['subscribed', 'unsubscribed', 'bounced'];
const GIF = Uint8Array.from(atob('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'), c => c.charCodeAt(0));

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow', ...headers },
  });
}

async function readBody(request) {
  try { return await request.json(); } catch { return {}; }
}

const escapeHtml = text => String(text ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function cleanEmail(value) {
  const email = String(value ?? '').trim().toLowerCase();
  return email.length <= 254 && /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>".]{2,}$/.test(email) ? email : null;
}

const cleanName = value => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 120) || null;

// Tags are short lower case words, stored as ",alumni,faculty,".
export function cleanTags(value) {
  const list = Array.isArray(value) ? value : String(value ?? '').split(/[,;|]/);
  const tags = [...new Set(list.map(tag => String(tag).toLowerCase().replace(/[^a-z0-9 _-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 30)).filter(Boolean))].slice(0, 12);
  return tags.length ? `,${tags.join(',')},` : '';
}

const tagList = stored => String(stored || '').split(',').filter(Boolean);
const likeText = text => String(text).replace(/[\\%_]/g, match => `\\${match}`);

function maskEmail(email) {
  const [user, domain] = String(email).split('@');
  return `${user.slice(0, 2)}${'*'.repeat(Math.max(1, Math.min(6, user.length - 2)))}@${domain}`;
}

// ---------- Signed links ----------
// Tracking and join links carry a short signature, so nobody can make the site
// redirect to their own address or count fake clicks.

let signingKey = null;
function keyFor(env) {
  signingKey ??= crypto.subtle.importKey('raw', new TextEncoder().encode(`mibc-newsletter:${env.MAIL_RUNNER_TOKEN || env.NEWSLETTER_KEY || 'local-only'}`),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return signingKey;
}

export async function sign(env, text) {
  const signature = await crypto.subtle.sign('HMAC', await keyFor(env), new TextEncoder().encode(text));
  return [...new Uint8Array(signature).slice(0, 12)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

// The one-click join link at the end of event emails.
export async function joinLink(env, origin, recipientId) {
  return `${origin}/newsletter?j=${recipientId}.${await sign(env, `j:${recipientId}`)}`;
}

// ---------- Message content ----------

const DROP = new Set(['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'textarea', 'select', 'option', 'svg', 'math', 'link', 'meta', 'base', 'template', 'noscript', 'video', 'audio', 'canvas', 'frame', 'frameset', 'title', 'head']);
const KEEP = new Set(['p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'h1', 'h2', 'h3', 'ul', 'ol', 'li', 'a', 'img', 'hr', 'blockquote', 'div', 'span']);
const ATTRIBUTES = { a: ['href', 'data-btn'], img: ['src', 'alt', 'width'] };

const transform = (rewriter, html) => rewriter.transform(new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } })).text();

// Keeps only simple formatting, links and pictures. Everything an email client
// would not show, or that could run code, is removed.
export function cleanHtml(html) {
  const rewriter = new HTMLRewriter()
    .on('*', {
      element(el) {
        const tag = el.tagName;
        if (DROP.has(tag)) { el.remove(); return; }
        if (!KEEP.has(tag)) { el.removeAndKeepContent(); return; }
        const allowed = ATTRIBUTES[tag] ?? [];
        for (const [name] of [...el.attributes]) if (!allowed.includes(name)) el.removeAttribute(name);
        if (tag === 'a' && !/^(https?:\/\/|mailto:)/i.test((el.getAttribute('href') || '').trim())) el.removeAttribute('href');
        if (tag === 'img' && !/^https?:\/\//i.test((el.getAttribute('src') || '').trim())) el.remove();
        if (tag === 'img' && el.hasAttribute('width') && !/^\d{1,4}$/.test(el.getAttribute('width'))) el.removeAttribute('width');
      },
    })
    .onDocument({ comments(comment) { comment.remove(); }, doctype() {} });
  return transform(rewriter, String(html ?? '').slice(0, MAX_HTML));
}

const STYLE = {
  h1: 'margin:0 0 16px;font-size:28px;line-height:1.2;font-weight:700;color:#250a12;',
  h2: 'margin:28px 0 12px;font-size:21px;line-height:1.3;font-weight:700;color:#250a12;',
  h3: 'margin:24px 0 8px;font-size:17px;line-height:1.35;font-weight:700;color:#250a12;',
  p: 'margin:0 0 16px;',
  ul: 'margin:0 0 16px;padding-left:22px;',
  ol: 'margin:0 0 16px;padding-left:22px;',
  li: 'margin:0 0 6px;',
  a: 'color:#a52c35;text-decoration:underline;',
  img: 'display:block;max-width:100%;height:auto;border:0;border-radius:8px;margin:0 0 16px;',
  hr: 'border:0;border-top:1px solid #eadfd7;margin:28px 0;',
  blockquote: 'margin:0 0 16px;padding:4px 0 4px 16px;border-left:3px solid #a52c35;color:#5a4a4d;',
};
const BUTTON = 'display:inline-block;padding:13px 26px;background:#a52c35;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:700;';

const decode = text => String(text)
  .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const stripTags = html => html.replace(/<[^>]*>/g, '');

// A plain text copy for email programs that do not show HTML, and for spam filters.
function toText(html) {
  return decode(stripTags(html
    .replace(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (all, href, inner) => {
      const label = decode(stripTags(inner)).trim();
      const link = decode(href);
      return label && label !== link ? `${label} (${link})` : link;
    })
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li[^>]*>/gi, '- ')
    .replace(/<hr[^>]*>/gi, '\n----\n')
    .replace(/<\/(p|div|h[1-3]|li|ul|ol|blockquote)>/gi, '\n')))
    .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

const firstName = name => String(name || '').trim().split(/\s+/)[0] || 'there';
export const fillName = (text, name) => String(text ?? '').replace(/\{name\}/gi, firstName(name));

// The full email around the message: header, message, footer with unsubscribe.
// With track on, links and an invisible picture report opens and clicks.
export async function renderNewsletter(env, { subject, preheader, html, name, origin, recipientId, token, emailId, track }) {
  const content = String(html ?? '').replace(/\{name\}/gi, escapeHtml(firstName(name)));
  const rewriter = new HTMLRewriter().on('*', {
    async element(el) {
      const tag = el.tagName;
      const isButton = tag === 'a' && el.hasAttribute('data-btn');
      const style = isButton ? BUTTON : STYLE[tag];
      if (style) el.setAttribute('style', style);
      if (tag === 'a') {
        el.setAttribute('target', '_blank');
        const href = (el.getAttribute('href') || '').trim();
        if (track && /^https?:\/\//i.test(href)) {
          el.setAttribute('href', `${origin}/n/c/${recipientId}/${await sign(env, `c:${recipientId}:${href}`)}?u=${encodeURIComponent(href)}`);
        }
      }
    },
  });
  const body = await transform(rewriter, content);
  const unsubscribe = token ? `${origin}/newsletter?t=${token}&e=${emailId}` : `${origin}/newsletter`;
  const pixel = track ? `<img src="${origin}/n/o/${recipientId}/${await sign(env, `o:${recipientId}`)}.gif" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0;">` : '';
  const title = escapeHtml(fillName(subject, name));
  const hidden = preheader ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#f5efdf;">${escapeHtml(fillName(preheader, name))}${'&#8199;&#847; '.repeat(40)}</div>` : '';

  const full = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${title}</title>
<style>@media (max-width:620px){.wrap{width:100%!important}.pad{padding:28px 20px!important}.head{padding:20px!important}}</style></head>
<body style="margin:0;padding:0;background:#f5efdf;">
${hidden}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f5efdf;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" class="wrap" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;background:#ffffff;border-radius:14px;overflow:hidden;">
<tr><td class="head" style="background:#250a12;padding:22px 32px;font-family:Arial,Helvetica,sans-serif;">
<a href="${origin}/" style="text-decoration:none;color:#ffffff;font-size:20px;font-weight:700;letter-spacing:.06em;">NSU MIBC</a>
<span style="color:#ef9d9d;font-size:13px;padding-left:8px;">Newsletter</span>
</td></tr>
<tr><td class="pad" style="padding:36px 32px 20px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.6;color:#2b1d20;">
${body}
</td></tr>
<tr><td style="padding:20px 32px 28px;border-top:1px solid #f0e6dd;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.55;color:#6f6266;">
You are getting this because you joined the NSU MIBC newsletter.<br>
Marketing &amp; International Business Club, North South University, Dhaka.<br>
<a href="${unsubscribe}" style="color:#6f6266;text-decoration:underline;">Unsubscribe</a> &nbsp;&middot;&nbsp; <a href="${origin}/" style="color:#6f6266;text-decoration:underline;">Visit the website</a>
</td></tr>
</table>
${pixel}
</td></tr></table>
</body></html>`;

  const text = `${toText(content)}\n\n--\nNSU MIBC newsletter\nUnsubscribe: ${unsubscribe}\n`;
  return { subject: fillName(subject, name).replace(/\s+/g, ' ').trim(), html: full, text, unsubscribe };
}

// What the sender gets for one newsletter row. Called from worker/mail.mjs.
export async function newsletterJob(env, row, origin) {
  const subscriber = row.subscriber_id
    ? await env.DB.prepare('SELECT name, token FROM newsletter_subscribers WHERE id = ?').bind(row.subscriber_id).first()
    : null;
  const name = subscriber?.name ?? row.name ?? '';
  const rendered = await renderNewsletter(env, {
    subject: row.subject, preheader: row.preheader, html: row.html, name, origin,
    recipientId: row.id, token: subscriber?.token, emailId: row.email_id, track: row.kind === 'newsletter',
  });
  const headers = subscriber ? {
    'List-Unsubscribe': `<${origin}/api/newsletter/unsubscribe?t=${subscriber.token}&e=${row.email_id}>, <mailto:${env.SMTP_USER || 'info@nsumibc.online'}?subject=Unsubscribe>`,
    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
  } : undefined;
  return { id: row.id, to: { name: name || '', email: row.email }, subject: rendered.subject, text: rendered.text, html: rendered.html, headers };
}

// ---------- Ready-made layouts ----------

const STARTERS = {
  event: {
    subject: 'Registration is open for [Event name]',
    preheader: 'Dates, venue and how to sign up.',
    html: `<h1>Registration is open for [Event name]</h1>
<p>Hi {name},</p>
<p>Write two or three lines about the event: what it is, who it is for, and why it is worth joining.</p>
<ul><li><strong>Date:</strong> </li><li><strong>Venue:</strong> </li><li><strong>Registration closes:</strong> </li></ul>
<p><a data-btn href="https://">Register now</a></p>
<p>See you there,<br>NSU MIBC</p>`,
  },
  roundup: {
    subject: 'This month at MIBC',
    preheader: 'What happened, what is next and who won.',
    html: `<h1>This month at MIBC</h1>
<p>Hi {name},</p>
<p>A short hello and the one thing you most want readers to know this month.</p>
<h2>What happened</h2>
<p>One or two lines about each event or project.</p>
<h2>Coming up</h2>
<ul><li><strong>[Event]</strong>: date and one line about it</li><li><strong>[Event]</strong>: date and one line about it</li></ul>
<hr>
<h2>From the Journal</h2>
<p>Link a story from the club Journal here.</p>
<p><a data-btn href="https://">Read more</a></p>
<p>Warm regards,<br>NSU MIBC</p>`,
  },
  results: {
    subject: 'Results are out: [Event name]',
    preheader: 'Congratulations to the winners.',
    html: `<h1>[Event name] results</h1>
<p>Hi {name},</p>
<p>Thank you to every team that took part. Here are this year's winners.</p>
<ol><li><strong>Champion:</strong> </li><li><strong>First runner up:</strong> </li><li><strong>Second runner up:</strong> </li></ol>
<p><a data-btn href="https://">See the photos</a></p>
<p>Warm regards,<br>NSU MIBC</p>`,
  },
  blank: { subject: '', preheader: '', html: '<p>Hi {name},</p><p></p><p>Warm regards,<br>NSU MIBC</p>' },
};

// ---------- Public addresses ----------

async function join(request, env) {
  const body = await readBody(request);
  // A hidden field people never fill in. Bots that fill it are told it worked.
  if (body.website) return json({ ok: true });
  let email = cleanEmail(body.email);
  let name = cleanName(body.name);
  let source = 'website';
  const link = String(body.j ?? '').match(/^(\d+)\.([0-9a-f]{24})$/);
  if (link) {
    if (link[2] !== await sign(env, `j:${link[1]}`)) throw new MailError(400, 'This link is not valid. Use the Join box on the website instead.');
    const row = await env.DB.prepare('SELECT name, email FROM email_recipients WHERE id = ?').bind(Number(link[1])).first();
    if (!row) throw new MailError(404, 'This link has expired. Use the Join box on the website instead.');
    email = cleanEmail(row.email);
    name = cleanName(row.name);
    source = 'event email';
  }
  if (!email) throw new MailError(400, 'Enter an email like name@northsouth.edu.');
  const now = Date.now();
  // Joining again turns a past unsubscribe back on, because the person asked for it.
  await env.DB.prepare(`INSERT INTO newsletter_subscribers (email, name, status, source, token, created_at, updated_at)
    VALUES (?, ?, 'subscribed', ?, ?, ?, ?)
    ON CONFLICT(email) DO UPDATE SET status = 'subscribed', unsubscribed_at = NULL, unsub_email_id = NULL,
      name = COALESCE(newsletter_subscribers.name, excluded.name), updated_at = excluded.updated_at`)
    .bind(email, name, source, randomHex(16), now, now).run();
  return json({ ok: true, email: link ? maskEmail(email) : undefined });
}

const tokenOf = (url, body) => {
  const token = String(url.searchParams.get('t') ?? body.t ?? '');
  return /^[0-9a-f]{32}$/.test(token) ? token : null;
};

async function status(env, url) {
  const token = tokenOf(url, {});
  if (token) {
    const row = await env.DB.prepare('SELECT email, status FROM newsletter_subscribers WHERE token = ?').bind(token).first();
    if (!row) throw new MailError(404, 'This link is not valid any more.');
    return json({ email: maskEmail(row.email), status: row.status });
  }
  const link = String(url.searchParams.get('j') ?? '').match(/^(\d+)\.([0-9a-f]{24})$/);
  if (link && link[2] === await sign(env, `j:${link[1]}`)) {
    const row = await env.DB.prepare(`SELECT r.email, s.status FROM email_recipients r
      LEFT JOIN newsletter_subscribers s ON s.email = r.email COLLATE NOCASE WHERE r.id = ?`).bind(Number(link[1])).first();
    if (row) return json({ email: maskEmail(row.email), status: row.status ?? 'none' });
  }
  throw new MailError(404, 'This link is not valid any more.');
}

async function setStatus(request, env, url, wanted) {
  // Mail programs send one-click unsubscribes as a form, not JSON.
  const body = (request.headers.get('content-type') || '').includes('json') ? await readBody(request) : {};
  const token = tokenOf(url, body);
  if (!token) throw new MailError(400, 'This link is not valid.');
  const emailId = Number(url.searchParams.get('e') ?? body.e) || null;
  const now = Date.now();
  const row = wanted === 'unsubscribed'
    ? await env.DB.prepare(`UPDATE newsletter_subscribers SET status = 'unsubscribed', unsubscribed_at = ?, unsub_email_id = ?, updated_at = ?
        WHERE token = ? RETURNING status`).bind(now, emailId, now, token).first()
    : await env.DB.prepare(`UPDATE newsletter_subscribers SET status = 'subscribed', unsubscribed_at = NULL, unsub_email_id = NULL, updated_at = ?
        WHERE token = ? RETURNING status`).bind(now, token).first();
  if (!row) throw new MailError(404, 'This link is not valid any more.');
  return json({ ok: true, status: row.status });
}

async function trackRequest(request, env, url, ctx) {
  const open = url.pathname.match(/^\/n\/o\/(\d+)\/([0-9a-f]{24})\.gif$/);
  if (open) {
    const id = Number(open[1]);
    if (open[2] === await sign(env, `o:${id}`)) {
      ctx?.waitUntil?.(env.DB.prepare("UPDATE email_recipients SET opens = opens + 1, opened_at = COALESCE(opened_at, ?) WHERE id = ? AND status = 'sent'")
        .bind(Date.now(), id).run().catch(() => undefined));
    }
    return new Response(GIF, { headers: { 'content-type': 'image/gif', 'cache-control': 'no-store, private', 'x-robots-tag': 'noindex' } });
  }
  const click = url.pathname.match(/^\/n\/c\/(\d+)\/([0-9a-f]{24})$/);
  const target = url.searchParams.get('u') || '';
  if (click && /^https?:\/\//i.test(target) && click[2] === await sign(env, `c:${click[1]}:${target}`)) {
    const id = Number(click[1]);
    const now = Date.now();
    ctx?.waitUntil?.(env.DB.batch([
      env.DB.prepare("UPDATE email_recipients SET clicks = clicks + 1, clicked_at = COALESCE(clicked_at, ?), opened_at = COALESCE(opened_at, ?) WHERE id = ? AND status = 'sent'").bind(now, now, id),
      env.DB.prepare(`INSERT INTO newsletter_links (email_id, url, clicks) SELECT email_id, ?, 1 FROM email_recipients WHERE id = ? AND status = 'sent'
        ON CONFLICT(email_id, url) DO UPDATE SET clicks = clicks + 1`).bind(target.slice(0, 1000), id),
    ]).catch(() => undefined));
    return new Response(null, { status: 302, headers: { location: target, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
  }
  return new Response('This link is not valid.', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
}

export async function handlePublicNewsletter(request, env, ctx) {
  const url = new URL(request.url);
  try {
    if (!env.DB) throw new MailError(503, 'The newsletter is not connected yet.');
    if (url.pathname.startsWith(TRACK_PREFIX)) return await trackRequest(request, env, url, ctx);
    const path = url.pathname.slice(PUBLIC_NEWSLETTER_API.length).replace(/\/$/, '');
    if (request.method !== 'GET' && path !== 'unsubscribe') {
      const origin = request.headers.get('origin');
      if (origin && origin !== url.origin) throw new MailError(403, 'Cross origin request blocked');
    }
    if (path === 'join' && request.method === 'POST') return await join(request, env);
    if (path === 'status' && request.method === 'GET') return await status(env, url);
    if (path === 'unsubscribe' && request.method === 'POST') return await setStatus(request, env, url, 'unsubscribed');
    // Older mail programs open the unsubscribe address in a browser instead of posting to it.
    if (path === 'unsubscribe' && request.method === 'GET') return Response.redirect(`${url.origin}/newsletter${url.search}`, 302);
    if (path === 'resubscribe' && request.method === 'POST') return await setStatus(request, env, url, 'subscribed');
    throw new MailError(404, 'Not found');
  } catch (error) {
    if (error instanceof MailError) return json({ error: error.message }, error.status);
    console.error('Newsletter error', error?.message || error);
    return json({ error: 'Something went wrong. Try again in a minute.' }, 500);
  }
}

// ---------- Organizer: subscribers ----------

const toSubscriber = row => ({
  id: row.id, email: row.email, name: row.name ?? '', tags: tagList(row.tags), status: row.status, source: row.source,
  createdAt: row.created_at, unsubscribedAt: row.unsubscribed_at ?? null,
});

function filters(url) {
  const parts = [];
  const args = [];
  const wanted = url.searchParams.get('status');
  if (STATUSES.includes(wanted)) { parts.push('status = ?'); args.push(wanted); }
  const tag = cleanTags(url.searchParams.get('tag') ?? '').split(',').filter(Boolean)[0];
  if (tag) { parts.push('tags LIKE ?'); args.push(`%,${tag},%`); }
  const q = String(url.searchParams.get('q') ?? '').trim().slice(0, 100);
  if (q) { parts.push("(email LIKE ? ESCAPE '\\' OR name LIKE ? ESCAPE '\\')"); args.push(`%${likeText(q)}%`, `%${likeText(q)}%`); }
  return { where: parts.length ? `WHERE ${parts.join(' AND ')}` : '', args };
}

async function listSubscribers(env, url) {
  const { where, args } = filters(url);
  const page = Math.max(0, Number(url.searchParams.get('page')) || 0);
  const [total, rows] = await Promise.all([
    env.DB.prepare(`SELECT COUNT(*) AS n FROM newsletter_subscribers ${where}`).bind(...args).first(),
    env.DB.prepare(`SELECT * FROM newsletter_subscribers ${where} ORDER BY id DESC LIMIT ? OFFSET ?`).bind(...args, PAGE_SIZE, page * PAGE_SIZE).all(),
  ]);
  return json({ subscribers: rows.results.map(toSubscriber), total: total?.n ?? 0, page, pageSize: PAGE_SIZE });
}

const csvCell = value => {
  const text = String(value ?? '');
  // A leading = + - @ would run as a formula in a spreadsheet.
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

async function exportSubscribers(env, url) {
  const { where, args } = filters(url);
  const { results } = await env.DB.prepare(`SELECT * FROM newsletter_subscribers ${where} ORDER BY id`).bind(...args).all();
  const lines = [['Email', 'Name', 'Tags', 'Status', 'Source', 'Joined'].join(',')];
  for (const row of results) lines.push([row.email, row.name, tagList(row.tags).join('; '), row.status, row.source, new Date(row.created_at).toISOString().slice(0, 10)].map(csvCell).join(','));
  return new Response(`${lines.join('\r\n')}\r\n`, {
    headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="mibc-newsletter-subscribers.csv"', 'cache-control': 'no-store' },
  });
}

async function addSubscriber(request, env) {
  const body = await readBody(request);
  const email = cleanEmail(body.email);
  if (!email) throw new MailError(400, 'That email address looks wrong');
  const now = Date.now();
  const row = await env.DB.prepare(`INSERT INTO newsletter_subscribers (email, name, tags, status, source, token, created_at, updated_at)
    VALUES (?, ?, ?, 'subscribed', 'manual', ?, ?, ?) ON CONFLICT(email) DO NOTHING RETURNING *`)
    .bind(email, cleanName(body.name), cleanTags(body.tags), randomHex(16), now, now).first();
  if (!row) throw new MailError(409, 'This email is already on the list');
  return json({ subscriber: toSubscriber(row) }, 201);
}

// Adds people from a sheet. Nobody who unsubscribed is signed up again, and
// existing people keep their status; they only gain the chosen tag.
async function importSubscribers(request, env) {
  const body = await readBody(request);
  const rows = Array.isArray(body.rows) ? body.rows.slice(0, MAX_IMPORT) : [];
  const tag = cleanTags(body.tag).split(',').filter(Boolean)[0] || '';
  const seen = new Set();
  const people = [];
  let invalid = 0;
  for (const row of rows) {
    const email = cleanEmail(row?.email);
    if (!email) { invalid += 1; continue; }
    if (seen.has(email)) continue;
    seen.add(email);
    people.push({ email, name: cleanName(row.name), token: randomHex(16) });
  }
  const before = await env.DB.prepare('SELECT COUNT(*) AS n FROM newsletter_subscribers').first();
  const now = Date.now();
  for (let index = 0; index < people.length; index += IMPORT_CHUNK) {
    const chunk = JSON.stringify(people.slice(index, index + IMPORT_CHUNK));
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO newsletter_subscribers (email, name, tags, status, source, token, created_at, updated_at)
        SELECT json_extract(value, '$.email'), json_extract(value, '$.name'), ?, 'subscribed', 'import', json_extract(value, '$.token'), ?, ?
        FROM json_each(?) WHERE true ON CONFLICT(email) DO NOTHING`).bind(tag ? `,${tag},` : '', now, now, chunk),
      ...(tag ? [env.DB.prepare(`UPDATE newsletter_subscribers SET tags = CASE WHEN tags = '' THEN ? ELSE tags || ? END, updated_at = ?
        WHERE email IN (SELECT json_extract(value, '$.email') FROM json_each(?)) AND tags NOT LIKE ?`).bind(`,${tag},`, `${tag},`, now, chunk, `%,${tag},%`)] : []),
    ]);
  }
  const after = await env.DB.prepare('SELECT COUNT(*) AS n FROM newsletter_subscribers').first();
  const added = (after?.n ?? 0) - (before?.n ?? 0);
  return json({ added, existing: people.length - added, invalid, duplicates: rows.length - invalid - people.length });
}

async function updateSubscriber(request, env, id) {
  const body = await readBody(request);
  const sets = ['updated_at = ?'];
  const args = [Date.now()];
  if ('name' in body) { sets.push('name = ?'); args.push(cleanName(body.name)); }
  if ('tags' in body) { sets.push('tags = ?'); args.push(cleanTags(body.tags)); }
  if ('status' in body) {
    if (!['subscribed', 'unsubscribed'].includes(body.status)) throw new MailError(400, 'Choose subscribed or unsubscribed');
    sets.push('status = ?', 'unsubscribed_at = ?');
    args.push(body.status, body.status === 'unsubscribed' ? Date.now() : null);
  }
  const row = await env.DB.prepare(`UPDATE newsletter_subscribers SET ${sets.join(', ')} WHERE id = ? RETURNING *`).bind(...args, id).first();
  if (!row) throw new MailError(404, 'Subscriber not found');
  return json({ subscriber: toSubscriber(row) });
}

async function deleteSubscriber(env, id) {
  const result = await env.DB.prepare('DELETE FROM newsletter_subscribers WHERE id = ?').bind(id).run();
  if (!result.meta.changes) throw new MailError(404, 'Subscriber not found');
  return json({ ok: true });
}

async function summary(env) {
  const now = Date.now();
  const start = now - 30 * DAY;
  const [counts, joins, leaves, tagRows, usage] = await Promise.all([
    env.DB.prepare('SELECT status, COUNT(*) AS n FROM newsletter_subscribers GROUP BY status').all(),
    env.DB.prepare('SELECT CAST((created_at - ?) / ? AS INTEGER) AS day, COUNT(*) AS n FROM newsletter_subscribers WHERE created_at >= ? GROUP BY day').bind(start, DAY, start).all(),
    env.DB.prepare('SELECT CAST((unsubscribed_at - ?) / ? AS INTEGER) AS day, COUNT(*) AS n FROM newsletter_subscribers WHERE unsubscribed_at >= ? GROUP BY day').bind(start, DAY, start).all(),
    env.DB.prepare("SELECT tags FROM newsletter_subscribers WHERE status = 'subscribed' AND tags != ''").all(),
    quota(env),
  ]);
  const byStatus = Object.fromEntries(STATUSES.map(name => [name, 0]));
  for (const row of counts.results) byStatus[row.status] = row.n;
  const days = (rows) => { const list = Array(30).fill(0); for (const row of rows) if (row.day >= 0 && row.day < 30) list[row.day] = row.n; return list; };
  const tags = {};
  for (const row of tagRows.results) for (const tag of tagList(row.tags)) tags[tag] = (tags[tag] ?? 0) + 1;
  return json({
    counts: byStatus,
    start,
    joins: days(joins.results),
    leaves: days(leaves.results),
    tags: Object.entries(tags).map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count),
    quota: usage,
    auto: Boolean(env.GITHUB_DISPATCH_TOKEN),
  });
}

// ---------- Organizer: campaigns ----------

const STATS = `COUNT(r.id) AS total,
  COALESCE(SUM(r.status = 'sent'), 0) AS sent,
  COALESCE(SUM(r.status = 'failed'), 0) AS failed,
  COALESCE(SUM(r.status = 'skipped'), 0) AS skipped,
  COALESCE(SUM(r.status IN ('pending', 'sending')), 0) AS waiting,
  COALESCE(SUM(r.opened_at IS NOT NULL), 0) AS opened,
  COALESCE(SUM(r.clicked_at IS NOT NULL), 0) AS clicked,
  (SELECT COUNT(*) FROM newsletter_subscribers s WHERE s.unsub_email_id = e.id) AS unsubscribed`;

const toCampaign = row => ({
  id: row.id, subject: row.subject, preheader: row.preheader ?? '', html: row.html, audience: row.audience ?? '',
  state: row.state, sendAt: row.send_at ?? null, startedAt: row.started_at ?? null, createdBy: row.created_by, createdAt: row.created_at,
  updatedAt: row.updated_at ?? row.created_at, lastError: row.last_error ?? null,
  stats: { total: row.total ?? 0, sent: row.sent ?? 0, failed: row.failed ?? 0, skipped: row.skipped ?? 0, waiting: row.waiting ?? 0, opened: row.opened ?? 0, clicked: row.clicked ?? 0, unsubscribed: row.unsubscribed ?? 0 },
});

async function loadCampaign(env, id) {
  const row = await env.DB.prepare(`SELECT e.*, ${STATS} FROM emails e LEFT JOIN email_recipients r ON r.email_id = e.id
    WHERE e.id = ? AND e.kind = 'newsletter' GROUP BY e.id`).bind(id).first();
  if (!row) throw new MailError(404, 'Newsletter not found');
  return toCampaign(row);
}

async function listCampaigns(env) {
  const { results } = await env.DB.prepare(`SELECT e.id, e.subject, e.audience, e.state, e.send_at, e.started_at, e.created_by, e.created_at, e.updated_at, e.last_error, ${STATS}
    FROM emails e LEFT JOIN email_recipients r ON r.email_id = e.id WHERE e.kind = 'newsletter' GROUP BY e.id ORDER BY e.id DESC LIMIT 200`).all();
  return json({ campaigns: results.map(row => ({ ...toCampaign(row), html: undefined })), quota: await quota(env), auto: Boolean(env.GITHUB_DISPATCH_TOKEN) });
}

async function createCampaign(request, env, username) {
  const body = await readBody(request);
  let start = STARTERS[body.template] ?? STARTERS.blank;
  if (body.copyOf) {
    const source = await env.DB.prepare("SELECT subject, preheader, html, audience FROM emails WHERE id = ? AND kind = 'newsletter'").bind(Number(body.copyOf)).first();
    if (!source) throw new MailError(404, 'Newsletter not found');
    start = { ...source, subject: source.subject };
  }
  const now = Date.now();
  const row = await env.DB.prepare(`INSERT INTO emails (event_id, kind, subject, body, html, preheader, audience, state, created_by, created_at, updated_at)
    VALUES (0, 'newsletter', ?, '', ?, ?, ?, 'draft', ?, ?, ?) RETURNING id`)
    .bind(start.subject ?? '', start.html ?? '', start.preheader ?? '', start.audience ?? '', username, now, now).first();
  return json({ campaign: await loadCampaign(env, row.id) }, 201);
}

async function saveCampaign(request, env, id) {
  const body = await readBody(request);
  const current = await env.DB.prepare("SELECT state, updated_at, created_at FROM emails WHERE id = ? AND kind = 'newsletter'").bind(id).first();
  if (!current) throw new MailError(404, 'Newsletter not found');
  if (current.state !== 'draft') throw new MailError(409, 'This newsletter is already sending or sent, so it cannot be changed. Duplicate it to send a new version.');
  if (body.updatedAt && Number(body.updatedAt) !== (current.updated_at ?? current.created_at)) {
    throw new MailError(409, 'Someone else changed this newsletter. Reload to see their version.');
  }
  const html = await cleanHtml(body.html);
  const now = Date.now();
  await env.DB.prepare('UPDATE emails SET subject = ?, preheader = ?, html = ?, audience = ?, updated_at = ? WHERE id = ?')
    .bind(String(body.subject ?? '').replace(/\s+/g, ' ').trim().slice(0, 200), String(body.preheader ?? '').replace(/\s+/g, ' ').trim().slice(0, 200),
      html, cleanTags(body.audience).split(',').filter(Boolean)[0] || '', now, id).run();
  return json({ updatedAt: now, html });
}

async function audienceCount(env, tag) {
  const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM newsletter_subscribers WHERE status = 'subscribed' AND (? = '' OR tags LIKE ?)")
    .bind(tag, `%,${tag},%`).first();
  return row?.n ?? 0;
}

function ready(campaign) {
  if (!campaign.subject.trim()) throw new MailError(400, 'Write a subject first');
  if (!campaign.html.replace(/<[^>]*>/g, '').trim()) throw new MailError(400, 'Write the message first');
  if (/href="https?:\/\/"/.test(campaign.html)) throw new MailError(400, 'A link or button has no address yet. Click it in the editor and add the link.');
  if (/\[(Event name|Event)\]/.test(`${campaign.subject} ${campaign.html}`)) throw new MailError(400, 'Replace the words in [square brackets] first');
}

// Copies the matching subscribers onto the queue and starts sending, in one step,
// so the sender never sees a running newsletter without its people.
async function startCampaign(env, id, fromState) {
  const now = Date.now();
  const row = await env.DB.prepare("SELECT audience FROM emails WHERE id = ? AND kind = 'newsletter'").bind(id).first();
  const tag = row?.audience || '';
  const [, started] = await env.DB.batch([
    env.DB.prepare(`INSERT INTO email_recipients (email_id, subscriber_id, name, email, test)
      SELECT ?, s.id, COALESCE(s.name, ''), s.email, 0 FROM newsletter_subscribers s
      WHERE s.status = 'subscribed' AND (? = '' OR s.tags LIKE ?) AND EXISTS (SELECT 1 FROM emails WHERE id = ? AND state = ?)`)
      .bind(id, tag, `%,${tag},%`, id, fromState),
    env.DB.prepare("UPDATE emails SET state = 'running', started_at = ?, send_at = COALESCE(send_at, ?), failures_in_row = 0, last_error = NULL WHERE id = ? AND state = ?")
      .bind(now, now, id, fromState),
  ]);
  return started.meta.changes > 0;
}

async function sendCampaign(request, env, id) {
  const body = await readBody(request);
  const campaign = await loadCampaign(env, id);
  if (campaign.state !== 'draft') throw new MailError(409, 'This newsletter was already sent or scheduled');
  ready(campaign);
  const count = await audienceCount(env, campaign.audience);
  if (!count) throw new MailError(409, campaign.audience ? `Nobody subscribed has the tag "${campaign.audience}"` : 'Nobody is subscribed yet');
  const at = Number(body.at) || 0;
  if (at > Date.now() + 60_000) {
    if (at > Date.now() + 90 * DAY) throw new MailError(400, 'Choose a time in the next 90 days');
    await env.DB.prepare("UPDATE emails SET state = 'scheduled', send_at = ? WHERE id = ? AND state = 'draft'").bind(at, id).run();
    return json({ campaign: await loadCampaign(env, id), scheduled: true });
  }
  await startCampaign(env, id, 'draft');
  return json({ campaign: await loadCampaign(env, id), started: await wake(env) });
}

async function testCampaign(request, env, id, username) {
  const body = await readBody(request);
  const to = cleanEmail(body.to);
  if (!to) throw new MailError(400, 'That email address looks wrong');
  if (!env.MAIL_RUNNER_TOKEN) throw new MailError(409, 'The email sender is not set up yet');
  const campaign = await loadCampaign(env, id);
  if (!campaign.subject.trim() || !campaign.html.replace(/<[^>]*>/g, '').trim()) throw new MailError(400, 'Write a subject and a message first');
  const now = Date.now();
  const row = await env.DB.prepare(`INSERT INTO emails (event_id, kind, subject, body, html, preheader, state, created_by, created_at, updated_at)
    VALUES (0, 'newsletter_test', ?, '', ?, ?, 'running', ?, ?, ?) RETURNING id`)
    .bind(`[Test] ${campaign.subject}`, campaign.html, campaign.preheader, username, now, now).first();
  await env.DB.prepare("INSERT INTO email_recipients (email_id, name, email, test) VALUES (?, '', ?, 1)").bind(row.id, to).run();
  return json({ started: await wake(env) });
}

async function changeCampaign(env, id, action) {
  const campaign = await loadCampaign(env, id);
  const move = (from, to) => env.DB.prepare('UPDATE emails SET state = ? WHERE id = ? AND state = ?').bind(to, id, from).run();
  if (action === 'unschedule') {
    if (campaign.state !== 'scheduled') throw new MailError(409, 'This newsletter is not scheduled');
    await move('scheduled', 'draft');
  } else if (action === 'pause') {
    await move('running', 'paused');
  } else if (action === 'resume') {
    await env.DB.prepare("UPDATE emails SET state = 'running', failures_in_row = 0, last_error = NULL WHERE id = ? AND state IN ('paused', 'done')").bind(id).run();
    await wake(env);
  } else if (action === 'retry') {
    await env.DB.batch([
      env.DB.prepare("UPDATE email_recipients SET status = 'pending', error = NULL, claim = NULL WHERE email_id = ? AND status = 'failed'").bind(id),
      env.DB.prepare("UPDATE emails SET state = 'running', failures_in_row = 0, last_error = NULL WHERE id = ?").bind(id),
    ]);
    await wake(env);
  }
  return json({ campaign: await loadCampaign(env, id) });
}

async function deleteCampaign(env, id) {
  const result = await env.DB.prepare("DELETE FROM emails WHERE id = ? AND kind = 'newsletter' AND state IN ('draft', 'scheduled')").bind(id).run();
  if (!result.meta.changes) throw new MailError(409, 'Only drafts and scheduled newsletters can be deleted. Sent ones keep their report.');
  return json({ ok: true });
}

async function campaignReport(env, id) {
  const [campaign, links] = await Promise.all([
    loadCampaign(env, id),
    env.DB.prepare('SELECT url, clicks FROM newsletter_links WHERE email_id = ? ORDER BY clicks DESC LIMIT 20').bind(id).all(),
  ]);
  return json({ campaign, links: links.results });
}

const PEOPLE_FILTERS = {
  all: '',
  opened: 'AND r.opened_at IS NOT NULL',
  clicked: 'AND r.clicked_at IS NOT NULL',
  unopened: "AND r.status = 'sent' AND r.opened_at IS NULL",
  failed: "AND r.status = 'failed'",
  unsubscribed: 'AND s.unsub_email_id = r.email_id',
};

async function campaignPeople(env, id, url) {
  const show = PEOPLE_FILTERS[url.searchParams.get('show')] !== undefined ? url.searchParams.get('show') : 'all';
  const page = Math.max(0, Number(url.searchParams.get('page')) || 0);
  const from = `FROM email_recipients r LEFT JOIN newsletter_subscribers s ON s.id = r.subscriber_id WHERE r.email_id = ? ${PEOPLE_FILTERS[show]}`;
  const [total, rows] = await Promise.all([
    env.DB.prepare(`SELECT COUNT(*) AS n ${from}`).bind(id).first(),
    env.DB.prepare(`SELECT r.email, r.name, r.status, r.error, r.sent_at, r.opened_at, r.clicked_at, r.opens, r.clicks ${from} ORDER BY r.id LIMIT ? OFFSET ?`)
      .bind(id, PAGE_SIZE, page * PAGE_SIZE).all(),
  ]);
  return json({ people: rows.results, total: total?.n ?? 0, page, pageSize: PAGE_SIZE });
}

async function preview(request, env) {
  const body = await readBody(request);
  const origin = new URL(request.url).origin;
  const html = await cleanHtml(body.html);
  const rendered = await renderNewsletter(env, { subject: body.subject, preheader: body.preheader, html, name: body.name || 'Nadia Rahman', origin, track: false });
  return json({ html: rendered.html, subject: rendered.subject });
}

export async function handleNewsletterAdmin(request, env, path, username) {
  const method = request.method;
  const url = new URL(request.url);
  if (path === 'newsletter/summary' && method === 'GET') return summary(env);
  if (path === 'newsletter/preview' && method === 'POST') return preview(request, env);
  if (path === 'newsletter/subscribers' && method === 'GET') return listSubscribers(env, url);
  if (path === 'newsletter/subscribers' && method === 'POST') return addSubscriber(request, env);
  if (path === 'newsletter/subscribers.csv' && method === 'GET') return exportSubscribers(env, url);
  if (path === 'newsletter/subscribers/import' && method === 'POST') return importSubscribers(request, env);
  const person = path.match(/^newsletter\/subscribers\/(\d+)$/);
  if (person && method === 'PATCH') return updateSubscriber(request, env, Number(person[1]));
  if (person && method === 'DELETE') return deleteSubscriber(env, Number(person[1]));
  if (path === 'newsletter/campaigns' && method === 'GET') return listCampaigns(env);
  if (path === 'newsletter/campaigns' && method === 'POST') return createCampaign(request, env, username);
  const campaign = path.match(/^newsletter\/campaigns\/(\d+)(?:\/([a-z]+))?$/);
  if (campaign) {
    const id = Number(campaign[1]);
    const action = campaign[2];
    if (!action && method === 'GET') return campaignReport(env, id);
    if (!action && method === 'PUT') return saveCampaign(request, env, id);
    if (!action && method === 'DELETE') return deleteCampaign(env, id);
    if (action === 'people' && method === 'GET') return campaignPeople(env, id, url);
    if (action === 'send' && method === 'POST') return sendCampaign(request, env, id);
    if (action === 'test' && method === 'POST') return testCampaign(request, env, id, username);
    if (['pause', 'resume', 'retry', 'unschedule'].includes(action) && method === 'POST') return changeCampaign(env, id, action);
  }
  return null;
}

// ---------- Schedule ----------

// Runs every few minutes (the Worker's cron trigger): starts newsletters whose time has come.
export async function startDueNewsletters(env) {
  if (!env.DB) return;
  const { results } = await env.DB.prepare("SELECT id FROM emails WHERE kind = 'newsletter' AND state = 'scheduled' AND send_at <= ? ORDER BY send_at LIMIT 5")
    .bind(Date.now()).all();
  let started = false;
  for (const row of results) started = (await startCampaign(env, row.id, 'scheduled')) || started;
  if (started) await wake(env);
}
