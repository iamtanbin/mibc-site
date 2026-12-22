// Formatted email content, shared by event emails and the newsletter: what
// formatting is allowed, how it looks in an inbox, and the plain text copy.
// The editor (components/organizer/email-format.ts) writes the same small set.

export const MAX_HTML = 100_000;

export const escapeHtml = text => String(text ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const decode = text => String(text)
  .replace(/&nbsp;/g, ' ').replace(/\u00a0/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
export const stripTags = html => html.replace(/<[^>]*>/g, '');

const DROP = new Set(['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'textarea', 'select', 'option', 'svg', 'math', 'link', 'meta', 'base', 'template', 'noscript', 'video', 'audio', 'canvas', 'frame', 'frameset', 'title', 'head']);
const KEEP = new Set(['p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'sup', 'sub', 'h1', 'h2', 'h3', 'ul', 'ol', 'li', 'a', 'img', 'hr', 'blockquote', 'div', 'span', 'table', 'tbody', 'thead', 'tr', 'td', 'th']);
const ATTRIBUTES = { a: ['href', 'data-btn'], img: ['src', 'alt', 'width'], ol: ['start'], td: ['colspan', 'rowspan'], th: ['colspan', 'rowspan'] };
const NUMBERS = ['width', 'start', 'colspan', 'rowspan'];

// The only styles a message may carry. Anything else, such as fonts, is dropped
// so every email looks like it came from the same club.
const STYLES = {
  color: /^#[0-9a-f]{6}$/i,
  'background-color': /^#[0-9a-f]{6}$/i,
  'font-size': /^(13|19|26)px$/,
  'text-align': /^(center|right|justify)$/,
  border: /^0$/,
};
function cleanStyle(value) {
  return String(value ?? '').split(';').map(part => {
    const at = part.indexOf(':');
    const name = part.slice(0, at).trim().toLowerCase();
    const text = part.slice(at + 1).trim();
    return at > 0 && Object.hasOwn(STYLES, name) && STYLES[name].test(text) ? `${name}:${text};` : '';
  }).join('');
}

export const transform = (rewriter, html) => rewriter.transform(new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } })).text();

// Keeps only simple formatting, links and pictures. Everything an email client
// would not show, or that could run code, is removed.
export async function cleanHtml(html) {
  const rewriter = new HTMLRewriter()
    .on('*', {
      element(el) {
        const tag = el.tagName;
        if (DROP.has(tag)) { el.remove(); return; }
        if (!KEEP.has(tag)) { el.removeAndKeepContent(); return; }
        const allowed = ATTRIBUTES[tag] ?? [];
        const style = cleanStyle(el.getAttribute('style'));
        for (const [name] of [...el.attributes]) if (!allowed.includes(name)) el.removeAttribute(name);
        if (style) el.setAttribute('style', style);
        for (const name of NUMBERS) if (el.hasAttribute(name) && !/^\d{1,4}$/.test(el.getAttribute(name))) el.removeAttribute(name);
        if (tag === 'a' && !/^(https?:\/\/|mailto:)/i.test((el.getAttribute('href') || '').trim())) el.removeAttribute('href');
        if (tag === 'img' && !/^https?:\/\//i.test((el.getAttribute('src') || '').trim())) el.remove();
      },
    })
    .onDocument({ comments(comment) { comment.remove(); }, doctype() {} });
  return transform(rewriter, String(html ?? '').slice(0, MAX_HTML));
}

const SHARED = {
  a: 'color:#a52c35;text-decoration:underline;',
  sup: 'font-size:11px;line-height:0;',
  sub: 'font-size:11px;line-height:0;',
  hr: 'border:0;border-top:1px solid #eadfd7;margin:28px 0;',
  img: 'display:block;max-width:100%;height:auto;border:0;',
  table: 'border-collapse:collapse;width:100%;margin:0 0 16px;',
  td: 'border:1px solid #d9cfc8;padding:8px 10px;vertical-align:top;',
  th: 'border:1px solid #d9cfc8;padding:8px 10px;vertical-align:top;text-align:left;font-weight:700;',
};

// Newsletters: every paragraph has space under it.
export const NEWSLETTER_STYLE = {
  ...SHARED,
  h1: 'margin:0 0 16px;font-size:28px;line-height:1.2;font-weight:700;color:#250a12;',
  h2: 'margin:28px 0 12px;font-size:21px;line-height:1.3;font-weight:700;color:#250a12;',
  h3: 'margin:24px 0 8px;font-size:17px;line-height:1.35;font-weight:700;color:#250a12;',
  p: 'margin:0 0 16px;',
  ul: 'margin:0 0 16px;padding-left:22px;',
  ol: 'margin:0 0 16px;padding-left:22px;',
  li: 'margin:0 0 6px;',
  img: `${SHARED.img}border-radius:8px;margin:0 0 16px;`,
  blockquote: 'margin:0 0 16px;padding:4px 0 4px 16px;border-left:3px solid #a52c35;color:#5a4a4d;',
};

// Event emails: like Gmail, a new line is just a new line and a blank line is a gap.
export const LETTER_STYLE = {
  ...SHARED,
  h1: 'margin:0 0 8px;font-size:24px;line-height:1.25;font-weight:700;color:#250a12;',
  h2: 'margin:0 0 6px;font-size:19px;line-height:1.3;font-weight:700;color:#250a12;',
  h3: 'margin:0 0 4px;font-size:16px;line-height:1.4;font-weight:700;color:#250a12;',
  p: 'margin:0;',
  ul: 'margin:0;padding-left:26px;',
  ol: 'margin:0;padding-left:26px;',
  li: 'margin:0 0 4px;',
  hr: 'border:0;border-top:1px solid #dddddd;margin:16px 0;',
  table: 'border-collapse:collapse;width:100%;margin:0;',
  blockquote: 'margin:0;padding:2px 0 2px 14px;border-left:3px solid #a52c35;color:#5a4a4d;',
};

const BUTTON = 'display:inline-block;padding:13px 26px;background:#a52c35;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:700;';

// Email programs ignore style sheets, so each tag gets its look written on it.
// The message's own colours, sizes and alignment come last and win.
export function applyStyle(el, styles) {
  const base = el.tagName === 'a' && el.hasAttribute('data-btn') ? BUTTON : styles[el.tagName];
  if (base) el.setAttribute('style', `${base}${el.getAttribute('style') || ''}`);
}

// A plain text copy for email programs that do not show HTML, and for spam filters.
export function toText(html) {
  return decode(stripTags(html
    .replace(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (all, href, inner) => {
      const label = decode(stripTags(inner)).trim();
      const link = decode(href);
      return escapeHtml(label && label !== link ? `${label} (${link.replace(/^mailto:/i, '')})` : link);
    })
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<(ul|ol)\b[^>]*>/gi, '\n')
    .replace(/<li[^>]*>/gi, '- ')
    .replace(/<hr[^>]*>/gi, '\n----\n')
    .replace(/<\/t[dh]>/gi, '  ')
    .replace(/<\/(p|div|h[1-3]|li|ul|ol|blockquote|tr)>/gi, '\n')))
    .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

// ---------- Event emails ----------

export const PLACEHOLDERS = ['name', 'team', 'event', 'date', 'time', 'venue'];
const FIELD = /\{\s*([a-z]+)\s*\}/gi;

// Words in {brackets} that nothing will fill in, such as a misspelt {nmae}.
export function unknownPlaceholders(text) {
  return [...new Set([...String(text).matchAll(/\{[^{}<>]{0,40}\}/g)].map(match => match[0])
    .filter(word => !PLACEHOLDERS.includes(word.slice(1, -1).trim().toLowerCase())))];
}

// Cleans the message and writes its look in, ready to be filled per person.
export async function prepareLetter(html) {
  const styled = new HTMLRewriter().on('*', { element(el) { applyStyle(el, LETTER_STYLE); } });
  return transform(styled, await cleanHtml(html));
}

const balanced = html => {
  const open = [];
  for (const [, close, tag] of html.matchAll(/<(\/?)([a-z0-9]+)\b[^>]*>/gi)) {
    if (/^(br|img|hr)$/i.test(tag)) continue;
    if (!close) open.push(tag);
    else if (open.pop() !== tag) return false;
  }
  return !open.length;
};

// Fills the placeholders. A line whose placeholder has no value is left out, so
// an event without a venue has no blank "Venue:" line.
export function fillLetter(html, values) {
  const missing = text => [...text.matchAll(FIELD)].some(([, key]) => PLACEHOLDERS.includes(key.toLowerCase()) && !values[key.toLowerCase()]);
  return html
    .replace(/<(p|li|h[1-3])\b[^>]*>([\s\S]*?)<\/\1>/gi, (block, tag, inner) => {
      if (!missing(inner)) return block;
      const lines = inner.split(/<br\s*\/?>/i);
      if (!lines.every(balanced)) return block;
      const kept = lines.filter(line => !missing(line));
      return kept.length ? block.replace(inner, () => kept.join('<br>')) : '';
    })
    .replace(FIELD, (all, key) => (PLACEHOLDERS.includes(key.toLowerCase()) ? escapeHtml(values[key.toLowerCase()] ?? '') : all));
}
