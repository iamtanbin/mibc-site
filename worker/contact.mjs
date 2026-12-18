// The Contact page (site/contact.html): a visitor picks one of four doors and
// sends a short message. It is stored for the organizer Messages screen
// (/organizer/messages/), and a copy goes to the club inbox through the email
// queue (worker/mail.mjs), with Reply-To set to the visitor so the team can
// answer straight from the inbox.
//
// Public addresses (no sign in):
//   GET  /api/contact/config   whether the bot check is on
//   POST /api/contact/send     one message
// Organizer addresses are under /api/tm/contact/ (super admins only).

import { passedBotCheck, turnstileSiteKey } from './protect.mjs';
import { sha256Hex } from './ticketing-shared.mjs';
import { cleanEmail } from './newsletter.mjs';
import { wake } from './mail.mjs';

export const PUBLIC_CONTACT_API = '/api/contact/';

const DAY = 24 * 3600 * 1000;
const PER_HOUR = 5;             // Messages one address may send in an hour.
const ALERTS_PER_DAY = 60;      // Inbox copies a day. Past this, messages still reach the Messages screen.
const MAX_MESSAGE = 2000;
const STATUSES = ['new', 'answered', 'archived'];

// Each door's label and its own fields: [key, label, required, max length].
export const DOORS = {
  partner: { label: 'Partner with us', fields: [['organization', 'Organization', true, 120], ['kind', 'Interested in', false, 40]] },
  events: { label: 'Events', fields: [['event', 'Event', false, 60]] },
  press: { label: 'Press and media', fields: [['outlet', 'Outlet', true, 120], ['deadline', 'Deadline', false, 40]] },
  hi: { label: 'Just say hi', fields: [] },
};

export class ContactError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' },
  });
}

async function readBody(request) {
  try { return await request.json(); } catch { return {}; }
}

const line = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const block = (value, max) => String(value ?? '').replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
const escapeHtml = text => String(text ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ---------- Visitor side ----------

async function send(request, env) {
  const body = await readBody(request);
  // A hidden field people never see. Bots that fill every box get a quiet "sent".
  if (line(body.website, 200)) return json({ ok: true }, 201);

  const door = Object.hasOwn(DOORS, body.door) ? body.door : null;
  if (!door) throw new ContactError(400, 'Pick a door first');
  const name = line(body.name, 80);
  const email = cleanEmail(body.email);
  const message = block(body.message, MAX_MESSAGE);
  if (!name) throw new ContactError(400, 'Tell us your name');
  if (!email) throw new ContactError(400, 'That email address looks wrong');
  if (message.length < 5) throw new ContactError(400, 'Write a few words in your message');
  const details = {};
  for (const [key, label, required, max] of DOORS[door].fields) {
    const value = line(body.details?.[key], max);
    if (required && !value) throw new ContactError(400, `Fill in ${label.toLowerCase()}`);
    if (value) details[key] = value;
  }
  if (!await passedBotCheck(request, env, body.turnstile)) {
    throw new ContactError(403, 'The security check did not pass. Reload the page and try again.');
  }

  const now = Date.now();
  const ipHash = await sha256Hex(`contact:${request.headers.get('cf-connecting-ip') || 'unknown'}`);
  const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM contact_messages WHERE ip_hash = ? AND created_at > ?')
    .bind(ipHash, now - 3600_000).first();
  if ((recent?.n ?? 0) >= PER_HOUR) throw new ContactError(429, 'You have sent a few messages already. Try again in an hour.');

  const row = await env.DB.prepare(`INSERT INTO contact_messages (door, name, email, message, details, ip_hash, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`).bind(door, name, email, message, JSON.stringify(details), ipHash, now, now).first();
  await queueAlert(env, { id: row.id, door, name, email, message, details }).catch(error => console.error('Contact alert failed', error?.message || error));
  return json({ ok: true }, 201);
}

// Puts one email to the club inbox in the queue. Skipped when the sender is not
// set up or today's allowance of inbox copies is used.
async function queueAlert(env, msg) {
  if (!env.MAIL_RUNNER_TOKEN) return;
  const sent = await env.DB.prepare("SELECT COUNT(*) AS n FROM emails WHERE kind = 'contact' AND created_at > ?").bind(Date.now() - DAY).first();
  if ((sent?.n ?? 0) >= ALERTS_PER_DAY) return;
  const { subject, text, html } = renderAlert(msg);
  const now = Date.now();
  const email = await env.DB.prepare(`INSERT INTO emails (event_id, kind, subject, body, html, state, created_by, created_at, updated_at)
    VALUES (0, 'contact', ?, ?, ?, 'running', 'website', ?, ?) RETURNING id`).bind(subject, text, html, now, now).first();
  const inbox = cleanEmail(env.CONTACT_INBOX) || 'info@nsumibc.online';
  await env.DB.batch([
    env.DB.prepare("INSERT INTO email_recipients (email_id, name, email) VALUES (?, 'NSU MIBC', ?)").bind(email.id, inbox),
    env.DB.prepare('UPDATE contact_messages SET email_id = ? WHERE id = ?').bind(email.id, msg.id),
  ]);
  await wake(env);
}

function renderAlert({ door, name, email, message, details }) {
  const info = DOORS[door];
  const rows = [['From', `${name} <${email}>`], ...info.fields.filter(([key]) => details[key]).map(([key, label]) => [label, details[key]])];
  const subject = `[${info.label}] ${name}${details.organization ? `, ${details.organization}` : details.outlet ? `, ${details.outlet}` : ''}`.slice(0, 200);
  const text = `New message from the Contact page (${info.label}).\n\n${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\n${message}\n\nReply to this email to answer ${name}. Mark it answered on the Messages screen when done.\n`;
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f4efe4;font-family:Arial,sans-serif;color:#250a12;">
<table role="presentation" width="100%" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:12px;"><tr><td style="padding:28px;">
<p style="margin:0 0 6px;font-size:13px;color:#a52c35;font-weight:700;">${escapeHtml(info.label)}</p>
<h1 style="margin:0 0 18px;font-size:22px;">New message from ${escapeHtml(name)}</h1>
<table role="presentation" style="margin:0 0 18px;font-size:14px;">${rows.map(([k, v]) => `<tr><td style="padding:3px 16px 3px 0;color:#7a6468;">${escapeHtml(k)}</td><td style="padding:3px 0;">${escapeHtml(v)}</td></tr>`).join('')}</table>
<div style="padding:16px;border-left:3px solid #a52c35;background:#fbf6f2;font-size:15px;line-height:1.55;white-space:pre-wrap;">${escapeHtml(message)}</div>
<p style="margin:18px 0 0;font-size:13px;color:#7a6468;">Reply to this email to answer ${escapeHtml(name)}. Mark it answered on the Messages screen when done.</p>
</td></tr></table></body></html>`;
  return { subject, text, html };
}

// What the sender gets for one inbox copy. Called from worker/mail.mjs.
export async function contactJob(env, row) {
  const msg = await env.DB.prepare('SELECT name, email FROM contact_messages WHERE email_id = ?').bind(row.email_id).first();
  return {
    id: row.id,
    to: { name: row.name || 'NSU MIBC', email: row.email },
    subject: row.subject,
    text: row.body,
    html: row.html,
    ...(msg ? { replyTo: { name: msg.name, email: msg.email } } : {}),
  };
}

export async function handlePublicContact(request, env) {
  try {
    if (!env.DB) throw new ContactError(503, 'Messages are not available right now');
    const path = new URL(request.url).pathname.slice(PUBLIC_CONTACT_API.length).replace(/\/$/, '');
    if (path === 'config' && request.method === 'GET') return json({ turnstileSiteKey: turnstileSiteKey(env) });
    if (path === 'send' && request.method === 'POST') return await send(request, env);
    throw new ContactError(404, 'Not found');
  } catch (error) {
    if (error instanceof ContactError) return json({ error: error.message }, error.status);
    console.error('Contact API error', error);
    return json({ error: 'Something went wrong. Try again, or write to info@nsumibc.online.' }, 500);
  }
}

// ---------- Organizer side (called from worker/ticketing.mjs, super admins only) ----------

function toMessage(row) {
  let details = {};
  try { details = JSON.parse(row.details || '{}'); } catch { /* keep empty */ }
  return {
    id: row.id, door: row.door, name: row.name, email: row.email, message: row.message, details,
    status: row.status, createdAt: row.created_at, updatedAt: row.updated_at, handledBy: row.handled_by,
  };
}

export async function contactSummary(env) {
  const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM contact_messages WHERE status = 'new'").first();
  return { new: row?.n ?? 0 };
}

async function list(env, url) {
  const status = STATUSES.includes(url.searchParams.get('status')) ? url.searchParams.get('status') : 'new';
  const door = Object.hasOwn(DOORS, url.searchParams.get('door')) ? url.searchParams.get('door') : null;
  const { results } = await env.DB.prepare(`SELECT * FROM contact_messages WHERE status = ? AND (? IS NULL OR door = ?)
    ORDER BY created_at DESC LIMIT 200`).bind(status, door, door).all();
  const counts = await env.DB.prepare('SELECT status, door, COUNT(*) AS n FROM contact_messages GROUP BY status, door').all();
  return json({
    messages: results.map(toMessage),
    counts: counts.results,
    doors: Object.fromEntries(Object.entries(DOORS).map(([key, value]) => [key, { label: value.label, fields: value.fields.map(([k, l]) => [k, l]) }])),
  });
}

export async function handleContactAdmin(request, env, path, username) {
  const method = request.method;
  if (path === 'contact/summary' && method === 'GET') return json(await contactSummary(env));
  if (path === 'contact/messages' && method === 'GET') return list(env, new URL(request.url));
  const match = path.match(/^contact\/messages\/(\d+)$/);
  if (!match) return null;
  const id = Number(match[1]);
  if (method === 'PATCH') {
    const status = (await readBody(request)).status;
    if (!STATUSES.includes(status)) throw new ContactError(400, 'Unknown status');
    const row = await env.DB.prepare('UPDATE contact_messages SET status = ?, updated_at = ?, handled_by = ? WHERE id = ? RETURNING *')
      .bind(status, Date.now(), username, id).first();
    if (!row) throw new ContactError(404, 'Message not found');
    return json({ message: toMessage(row) });
  }
  if (method === 'DELETE') {
    const result = await env.DB.prepare('DELETE FROM contact_messages WHERE id = ?').bind(id).run();
    if (!result.meta?.changes) throw new ContactError(404, 'Message not found');
    return json({ ok: true });
  }
  return null;
}
