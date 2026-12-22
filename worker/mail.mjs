// The one email queue, for information and ticket emails of any event. The
// GitHub Actions sender (.github/workflows/mail-sender.yml) asks this API for
// the next person, sends through the club's Hostinger mailbox and reports back.
// Workers cannot send through Hostinger SMTP themselves: its servers sit on
// Cloudflare IPs, which Worker sockets may not connect to.

import { MAX_HTML, PLACEHOLDERS, prepareLetter, stripTags, toText, unknownPlaceholders } from './email-html.mjs';
import { storeMailImage } from './mail-images.mjs';
import { renderEmail, ticketFileNameFor } from './mail-template.mjs';
import { sha256Hex } from './ticketing-shared.mjs';
import { joinLink, newsletterJob } from './newsletter.mjs';
import { contactJob } from './contact.mjs';

const STUCK_MS = 10 * 60 * 1000;
const DAY = 24 * 3600 * 1000;
const MAX_FAILURES_IN_ROW = 3;
// Newsletters stop this many emails before the daily limit, so ticket and
// event emails always have room.
const NEWSLETTER_RESERVE = 300;
const MAX_RECIPIENTS = 5000;
const WORKFLOW = 'https://api.github.com/repos/iamtanbin/mibc-site/actions/workflows/mail-sender.yml/dispatches';

export class MailError extends Error {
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

export async function loadEventRow(env, ev) {
  const row = await env.DB.prepare('SELECT id, name, event_date, event_time, venue FROM events WHERE id = ?').bind(ev).first();
  if (!row) throw new MailError(404, 'Event not found');
  return { id: row.id, name: row.name, eventDate: row.event_date, eventTime: row.event_time, venue: row.venue };
}

const dailyLimit = env => Number(env.MAIL_DAILY_LIMIT) || 2700;

// Emails started in the last 24 hours, which is how the mailbox counts.
export async function quota(env) {
  const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM email_recipients WHERE started_at > ?').bind(Date.now() - DAY).first();
  return { used: row?.n ?? 0, limit: dailyLimit(env) };
}

// Who an audience means. Test users are never part of it.
async function audience(env, ev, wanted, ticket) {
  const type = ['all', 'leaders', 'teams', 'people'].includes(wanted?.type) ? wanted.type : 'all';
  if (ticket && type === 'leaders') throw new MailError(400, 'Every person gets their own ticket, so tickets cannot go to leaders only');
  const { results } = await env.DB.prepare(
    "SELECT id, name, email, team, leader, ticket_ready_at FROM attendees WHERE event_id = ? AND source != 'test' ORDER BY id",
  ).bind(ev).all();
  const teams = new Set(Array.isArray(wanted?.teams) ? wanted.teams : []);
  const ids = new Set(Array.isArray(wanted?.ids) ? wanted.ids.map(Number) : []);
  const chosen = results.filter(person => (type === 'all' ? true
    : type === 'leaders' ? person.leader
      : type === 'teams' ? teams.has(person.team) && (ticket || !wanted.leadersOnly || person.leader)
        : ids.has(person.id)));
  return {
    people: chosen.filter(person => person.email),
    missingEmail: chosen.filter(person => !person.email).length,
  };
}

// Starts the sender at once. Without the token someone starts it on GitHub.
export async function wake(env) {
  if (!env.GITHUB_DISPATCH_TOKEN) return false;
  try {
    const response = await fetch(WORKFLOW, {
      method: 'POST',
      headers: { authorization: `Bearer ${env.GITHUB_DISPATCH_TOKEN}`, accept: 'application/vnd.github+json', 'user-agent': 'mibc-site' },
      body: JSON.stringify({ ref: 'main' }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

const insertRecipients = (env, emailId, people, test = 0) => env.DB.prepare(`INSERT INTO email_recipients (email_id, attendee_id, name, email, team, test)
  SELECT ?, json_extract(value, '$.id'), json_extract(value, '$.name'), json_extract(value, '$.email'), json_extract(value, '$.team'), ? FROM json_each(?)`)
  .bind(emailId, test, JSON.stringify(people));

const cleanSubject = value => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);

// The formatted message from the editor, cleaned and styled. Too long is an
// error: cutting it short would send people half an email.
async function letterFrom(body) {
  if (typeof body.html !== 'string') return null;
  if (body.html.length > MAX_HTML) throw new MailError(413, 'This message is too long to send as one email. Shorten it or link to a document.');
  return prepareLetter(body.html);
}

// Exactly what one person will receive, for the preview under the editor.
async function renderPreview(request, env, ev) {
  const body = await readBody(request);
  const event = await loadEventRow(env, ev);
  const letter = await letterFrom(body);
  const subject = cleanSubject(body.subject);
  const row = await env.DB.prepare("SELECT name, email, team FROM attendees WHERE id = ? AND event_id = ? AND source != 'test'").bind(Number(body.personId) || 0, ev).first();
  const person = row ?? { name: 'Test Person', email: '', team: null };
  const member = row?.email ? await env.DB.prepare("SELECT 1 FROM newsletter_subscribers WHERE email = ? AND status = 'subscribed'").bind(row.email).first().catch(() => null) : null;
  const joinUrl = member ? null : `${new URL(request.url).origin}/newsletter`;
  const full = { ...event, emailSubject: subject || ' ', emailBody: ' ', emailHtml: letter || ' ', joinUrl };
  const rendered = renderEmail(person, full);
  const words = `${subject} ${stripTags(letter ?? '')}`;
  const used = PLACEHOLDERS.filter(key => new RegExp(`\\{\\s*${key}\\s*\\}`, 'i').test(words));
  const values = { event: event.name, date: event.eventDate, time: event.eventTime, venue: event.venue };
  return json({
    subject: subject ? rendered.subject : '', html: rendered.html, to: { name: person.name, email: person.email ?? '' },
    attachment: body.ticket ? ticketFileNameFor(person, full) : null,
    used, empty: used.filter(key => key in values && !values[key]), unknown: unknownPlaceholders(words),
  });
}

async function create(request, env, ev, username) {
  const body = await readBody(request);
  const subject = cleanSubject(body.subject);
  const html = await letterFrom(body);
  // The plain text is kept beside the formatted message for the record.
  const text = html === null ? String(body.body ?? '').replace(/\r\n?/g, '\n').trim().slice(0, 8000)
    : toText(html).slice(0, 8000) || (/<img\b/i.test(html) ? '(picture)' : '');
  const ticket = body.ticket ? 1 : 0;
  if (!env.MAIL_RUNNER_TOKEN) throw new MailError(409, 'The email sender is not set up yet');
  if (!subject || !text) throw new MailError(400, 'Write a subject and a message');
  if (html !== null) {
    const [unknown] = unknownPlaceholders(`${subject} ${stripTags(html)}`);
    if (unknown) throw new MailError(400, `Nothing will fill in ${unknown}. Use ${PLACEHOLDERS.map(key => `{${key}}`).join(', ')}, or remove the brackets.`);
  }
  await loadEventRow(env, ev);

  let people;
  const test = typeof body.test === 'string' ? body.test.trim().toLowerCase() : '';
  if (test) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(test)) throw new MailError(400, 'That email address looks wrong');
    // A ticket test goes to a throwaway person, so no real QR code leaves the list.
    const sample = ticket ? await env.DB.prepare("SELECT id, name, team FROM attendees WHERE event_id = ? AND email = ? AND source = 'test' AND ticket_ready_at IS NOT NULL").bind(ev, test).first() : null;
    if (ticket && !sample) throw new MailError(409, 'The test ticket is not drawn yet. Try again.');
    people = [{ id: sample?.id ?? null, name: sample?.name ?? 'Test Person', email: test, team: sample?.team ?? null }];
  } else {
    ({ people } = await audience(env, ev, body.audience, ticket));
    if (!people.length) throw new MailError(409, 'Nobody with an email address is in that choice');
    if (people.length > MAX_RECIPIENTS) throw new MailError(413, `Send to at most ${MAX_RECIPIENTS} people at a time`);
    if (ticket && people.some(person => !person.ticket_ready_at)) throw new MailError(409, 'Some tickets are not drawn yet. Draw them first.');
  }

  const email = await env.DB.prepare('INSERT INTO emails (event_id, subject, body, html, ticket, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id')
    .bind(ev, subject, text, html, ticket, username, Date.now()).first();
  await insertRecipients(env, email.id, people, test ? 1 : 0).run();
  return json({ id: email.id, queued: people.length, started: await wake(env) }, 201);
}

async function list(env, ev) {
  const { results } = await env.DB.prepare(`SELECT e.id, e.subject, e.ticket, e.state, e.last_error, e.created_by, e.created_at,
      COUNT(r.id) AS total, COALESCE(SUM(r.status = 'sent'), 0) AS sent, COALESCE(SUM(r.status = 'failed'), 0) AS failed, COALESCE(MAX(r.test), 0) AS test
    FROM emails e LEFT JOIN email_recipients r ON r.email_id = e.id WHERE e.event_id = ? GROUP BY e.id ORDER BY e.id DESC LIMIT 50`).bind(ev).all();
  return json({ emails: results, quota: await quota(env), auto: Boolean(env.GITHUB_DISPATCH_TOKEN) });
}

async function change(env, ev, id, action) {
  const email = await env.DB.prepare('SELECT id FROM emails WHERE id = ? AND event_id = ?').bind(id, ev).first();
  if (!email) throw new MailError(404, 'Email not found');
  if (action === 'pause') {
    await env.DB.prepare("UPDATE emails SET state = 'paused' WHERE id = ?").bind(id).run();
    return list(env, ev);
  }
  if (action === 'retry') await env.DB.prepare("UPDATE email_recipients SET status = 'pending', error = NULL, claim = NULL WHERE email_id = ? AND status = 'failed'").bind(id).run();
  await env.DB.prepare("UPDATE emails SET state = 'running', failures_in_row = 0, last_error = NULL WHERE id = ?").bind(id).run();
  await wake(env);
  return list(env, ev);
}

// Sends one person their ticket again, using the event's latest ticket email.
async function resend(request, env, ev) {
  const id = Number((await readBody(request)).id);
  const person = await env.DB.prepare('SELECT id, name, email, team, ticket_ready_at FROM attendees WHERE id = ? AND event_id = ?').bind(id, ev).first();
  if (!person) throw new MailError(404, 'Attendee not found');
  if (!person.email) throw new MailError(409, 'Add an email address first');
  if (!person.ticket_ready_at) throw new MailError(409, 'This person has no ticket yet');
  const email = await env.DB.prepare(`SELECT e.id, e.state FROM emails e WHERE e.event_id = ? AND e.ticket = 1
    AND EXISTS (SELECT 1 FROM email_recipients r WHERE r.email_id = e.id AND r.test = 0) ORDER BY e.id DESC LIMIT 1`).bind(ev).first();
  if (!email) throw new MailError(409, 'Send the ticket email to this event once first');
  const queued = await env.DB.prepare("SELECT 1 FROM email_recipients WHERE email_id = ? AND attendee_id = ? AND status IN ('pending', 'sending')").bind(email.id, id).first();
  await env.DB.batch([
    ...(queued ? [] : [insertRecipients(env, email.id, [person])]),
    env.DB.prepare("UPDATE emails SET state = 'running' WHERE id = ? AND state = 'done'").bind(email.id),
  ]);
  await wake(env);
  return json({ queued: true, state: email.state === 'paused' ? 'paused' : 'running' });
}

async function recipients(env, ev, id) {
  const { results } = await env.DB.prepare(`SELECT r.name, COALESCE(a.email, r.email) AS email, r.status, r.error FROM email_recipients r
    JOIN emails e ON e.id = r.email_id LEFT JOIN attendees a ON a.id = r.attendee_id AND r.test = 0
    WHERE e.id = ? AND e.event_id = ? AND r.status = 'failed' ORDER BY r.id LIMIT 200`).bind(id, ev).all();
  return json({ failed: results });
}

export async function handleMailApi(request, env, path, username, ev) {
  const method = request.method;
  if (path === 'mail/resend' && method === 'POST') return resend(request, env, ev);
  if (path === 'emails' && method === 'GET') return list(env, ev);
  if (path === 'emails' && method === 'POST') return create(request, env, ev, username);
  if (path === 'emails/render' && method === 'POST') return renderPreview(request, env, ev);
  if (path === 'emails/image' && method === 'POST') {
    const { status = 201, ...result } = await storeMailImage(request, env);
    return json(result, status);
  }
  if (path === 'emails/preview' && method === 'POST') {
    const body = await readBody(request);
    const { people, missingEmail } = await audience(env, ev, body.audience, body.ticket);
    return json({ count: people.length, missingEmail, noTicket: body.ticket ? people.filter(person => !person.ticket_ready_at).map(person => person.id) : [] });
  }
  const match = path.match(/^emails\/(\d+)(?:\/(pause|resume|retry))?$/);
  if (match && match[2] && method === 'POST') return change(env, ev, Number(match[1]), match[2]);
  if (match && !match[2] && method === 'GET') return recipients(env, ev, Number(match[1]));
  return null;
}

// The sender authenticates with the MAIL_RUNNER_TOKEN shared secret.
async function runnerAuthorized(request, env) {
  const header = request.headers.get('authorization') || '';
  if (!env.MAIL_RUNNER_TOKEN || !header.startsWith('Bearer ')) return false;
  const [given, wanted] = await Promise.all([sha256Hex(header.slice(7)), sha256Hex(env.MAIL_RUNNER_TOKEN)]);
  return given === wanted;
}

function base64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  return btoa(binary);
}

async function fail(env, id, message) {
  await env.DB.prepare("UPDATE email_recipients SET status = 'failed', error = ? WHERE id = ?").bind(message, id).run();
}

const finish = (env, emailId) => env.DB.prepare(`UPDATE emails SET state = 'done' WHERE id = ? AND state = 'running'
  AND NOT EXISTS (SELECT 1 FROM email_recipients WHERE email_id = ? AND status IN ('pending', 'sending'))`).bind(emailId, emailId).run();

async function jobFor(env, recipientId, origin) {
  const row = await env.DB.prepare(`SELECT r.id, r.email_id, r.attendee_id, r.subscriber_id, r.name, r.team, COALESCE(a.email, r.email) AS email, r.test, a.token, a.name AS attendee_name, a.team AS attendee_team,
      e.subject, e.body, e.ticket, e.event_id, e.kind, e.html, e.preheader
    FROM email_recipients r JOIN emails e ON e.id = r.email_id LEFT JOIN attendees a ON a.id = r.attendee_id WHERE r.id = ?`).bind(recipientId).first();
  if (row.kind === 'newsletter' || row.kind === 'newsletter_test') return json(await newsletterJob(env, row, origin));
  if (row.kind === 'contact') return json(await contactJob(env, row));
  // Someone taken off the list, or a deleted event, must not jam the queue.
  const found = await loadEventRow(env, row.event_id).catch(() => null);
  if (!found || (row.attendee_id && !row.token)) {
    await fail(env, row.id, 'No longer on the list');
    await finish(env, row.email_id);
    return json({ wait: true });
  }
  // Corrections made on the list since the email was queued are used.
  const person = { name: row.attendee_name ?? row.name, team: row.attendee_team ?? row.team, email: row.email };
  const event = { ...found, emailSubject: row.subject, emailBody: row.body, emailHtml: row.html };
  // Event emails end with a one-click link to join the newsletter, unless the person already gets it.
  if (row.email) {
    const member = await env.DB.prepare("SELECT 1 FROM newsletter_subscribers WHERE email = ? AND status = 'subscribed'").bind(String(row.email).toLowerCase()).first().catch(() => null);
    if (!member) event.joinUrl = await joinLink(env, origin, row.id);
  }
  let attachment;
  if (row.ticket) {
    const image = row.token && env.TICKET_IMAGES ? await env.TICKET_IMAGES.get(row.token, 'arrayBuffer') : null;
    if (!image) {
      await fail(env, row.id, 'No ticket image for this person');
      await finish(env, row.email_id);
      return json({ wait: true });
    }
    attachment = { filename: ticketFileNameFor(person, event), contentType: 'image/jpeg', base64: base64(image) };
  }
  const { subject, text, html } = renderEmail(person, event);
  return json({ id: row.id, to: { name: person.name, email: person.email }, subject, text, html, attachment });
}

// Hands the next person to the sender. Returns { stop } when there is nothing
// to do, { wait } when a send is still in flight, or the email to send.
// The sender repeats its claimId when it did not get a usable reply, so it
// receives the same person again rather than leaving them stuck.
async function claim(request, env) {
  const now = Date.now();
  const origin = new URL(request.url).origin;
  const body = await readBody(request);
  const claimId = /^[0-9a-f-]{36}$/.test(String(body.claimId)) ? String(body.claimId) : null;
  if (claimId) {
    const again = await env.DB.prepare("SELECT id FROM email_recipients WHERE status = 'sending' AND claim = ?").bind(claimId).first();
    if (again) return jobFor(env, again.id, origin);
  }
  // A send that never reported back may or may not have gone out. Mark it failed
  // so a person checks the inbox before retrying, rather than sending twice.
  await env.DB.prepare("UPDATE email_recipients SET status = 'failed', error = ? WHERE status = 'sending' AND started_at < ?")
    .bind('Interrupted while sending. Check the inbox before retrying.', now - STUCK_MS).run();
  // Newsletter readers who unsubscribed, bounced or were removed since it was queued are skipped.
  await env.DB.prepare(`UPDATE email_recipients SET status = 'skipped', error = 'Unsubscribed before it was sent'
    WHERE status = 'pending' AND subscriber_id IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM newsletter_subscribers s WHERE s.id = email_recipients.subscriber_id AND s.status = 'subscribed')`).run();
  const { used, limit } = await quota(env);
  if (used >= limit) return json({ stop: true, state: 'daily limit reached' });
  const newsletterRoom = used < limit - NEWSLETTER_RESERVE ? 1 : 0;

  // Tests first, then event emails, then newsletters.
  const person = await env.DB.prepare(`UPDATE email_recipients SET status = 'sending', started_at = ?, claim = ?, error = NULL
    WHERE id = (SELECT r.id FROM email_recipients r JOIN emails e ON e.id = r.email_id
      WHERE e.state = 'running' AND r.status = 'pending' AND (e.kind != 'newsletter' OR ?)
      ORDER BY r.test DESC, e.kind = 'newsletter', e.id, r.id LIMIT 1)
    AND status = 'pending' AND NOT EXISTS (SELECT 1 FROM email_recipients WHERE status = 'sending')
    RETURNING id`).bind(now, claimId, newsletterRoom).first();
  if (person) return jobFor(env, person.id, origin);

  const busy = await env.DB.prepare("SELECT COUNT(*) AS n FROM email_recipients WHERE status = 'sending'").first();
  if (busy?.n) return json({ wait: true });
  await env.DB.prepare("UPDATE emails SET state = 'done' WHERE state = 'running' AND NOT EXISTS (SELECT 1 FROM email_recipients r WHERE r.email_id = emails.id AND r.status = 'pending')").run();
  return json({ stop: true, state: 'idle' });
}

// The sender reports each result. serverProblem means the mailbox or connection
// failed, so the person goes back in the queue and that email pauses.
async function report(request, env) {
  const body = await readBody(request);
  const id = Number(body.id);
  if (!Number.isInteger(id)) throw new MailError(400, 'Missing id');
  const row = await env.DB.prepare(`SELECT r.status, r.email_id, r.attendee_id, r.subscriber_id, r.test, e.ticket, e.failures_in_row
    FROM email_recipients r JOIN emails e ON e.id = r.email_id WHERE r.id = ?`).bind(id).first();
  if (!row || row.status !== 'sending') return json({ ok: true, ignored: true });

  if (body.ok) {
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare("UPDATE email_recipients SET status = 'sent', sent_at = ?, error = NULL WHERE id = ?").bind(now, id),
      env.DB.prepare('UPDATE emails SET failures_in_row = 0, last_error = NULL WHERE id = ?').bind(row.email_id),
      ...(row.ticket ? [env.DB.prepare("UPDATE attendees SET mail_status = 'sent', mail_sent_at = ? WHERE id = ?").bind(now, row.attendee_id)] : []),
    ]);
  } else {
    const message = String(body.error || 'Unknown error').slice(0, 300);
    if (body.serverProblem) {
      await env.DB.batch([
        env.DB.prepare("UPDATE email_recipients SET status = 'pending', error = ? WHERE id = ?").bind(message, id),
        env.DB.prepare("UPDATE emails SET state = 'paused', last_error = ? WHERE id = ?").bind(`Paused: ${message}`, row.email_id),
      ]);
    } else {
      const failures = row.failures_in_row + 1;
      await env.DB.batch([
        env.DB.prepare("UPDATE email_recipients SET status = 'failed', error = ? WHERE id = ?").bind(message, id),
        env.DB.prepare('UPDATE emails SET failures_in_row = ?, last_error = ?, state = CASE WHEN ? THEN \'paused\' ELSE state END WHERE id = ?')
          .bind(failures, message, failures >= MAX_FAILURES_IN_ROW ? 1 : 0, row.email_id),
        // The mail server refused this reader's address, so later newsletters skip it.
        ...(row.subscriber_id ? [env.DB.prepare("UPDATE newsletter_subscribers SET status = 'bounced', updated_at = ? WHERE id = ? AND status = 'subscribed'").bind(Date.now(), row.subscriber_id)] : []),
      ]);
    }
  }
  await finish(env, row.email_id);
  const left = await env.DB.prepare("SELECT COUNT(*) AS n FROM email_recipients r JOIN emails e ON e.id = r.email_id WHERE e.state = 'running' AND r.status = 'pending'").first();
  return json({ ok: true, stop: !left?.n });
}

export async function handleRunnerApi(request, env, path) {
  if (!(await runnerAuthorized(request, env))) throw new MailError(401, 'Unauthorized');
  if (path === 'mail/runner/claim' && request.method === 'POST') return claim(request, env);
  if (path === 'mail/runner/report' && request.method === 'POST') return report(request, env);
  throw new MailError(404, 'Not found');
}
