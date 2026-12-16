// One account list and one sign-in for every organizer tool. Accounts live in
// the organizers table with a role: 'super' can do everything, 'helper' only
// what helperMay() lists. The campaign service trusts what this file says.
import { randomHex, sha256Hex, verifyPassword } from './ticketing-shared.mjs';

const COOKIE = 'mibc_session';
const SESSION_HOURS = 24;
const WINDOW = 15 * 60 * 1000;
const MAX_PER_ACCOUNT = 8;
const MAX_PER_NETWORK = 30;
// Compared against when a username does not exist, so timing does not reveal it.
const DUMMY_HASH = 'pbkdf2_sha256$100000$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

export class AccountError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function token(request) {
  const match = (request.headers.get('cookie') || '').match(/(?:^|;\s*)mibc_session=([0-9a-f]{64})(?:;|$)/);
  return match?.[1] ?? null;
}

function cookie(request, value, maxAge) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE}=${value}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

const toUser = row => ({ username: row.username, role: row.role === 'super' ? 'super' : 'helper', name: row.display_name || row.username });

export async function sessionUser(request, env) {
  const id = token(request);
  if (!id) return null;
  const row = await env.DB.prepare(
    'SELECT o.username, o.role, o.display_name FROM sessions s JOIN organizers o ON o.username = s.username WHERE s.id = ? AND s.expires_at > ?',
  ).bind(await sha256Hex(id), Date.now()).first();
  return row ? toUser(row) : null;
}

// Returns { user, cookie } or throws an AccountError.
export async function signIn(request, env, rawName, rawPassword) {
  // The old email sign-ins ended in @nsumibc.online, so accept that too.
  const username = String(rawName ?? '').trim().toLowerCase().replace(/@nsumibc\.online$/, '').slice(0, 64);
  const password = String(rawPassword ?? '').slice(0, 256);
  if (!username || !password) throw new AccountError(400, 'Enter your ID and password');

  const now = Date.now();
  const network = `ip:${request.headers.get('cf-connecting-ip') || 'local'}`;
  const count = async key => (await env.DB.prepare('SELECT COUNT(*) AS count FROM login_failures WHERE username = ? AND failed_at > ?')
    .bind(key, now - WINDOW).first())?.count ?? 0;
  if (await count(username) >= MAX_PER_ACCOUNT || await count(network) >= MAX_PER_NETWORK) {
    throw new AccountError(429, 'Too many attempts. Try again in 15 minutes.');
  }

  const row = await env.DB.prepare('SELECT username, password_hash, role, display_name FROM organizers WHERE username = ?').bind(username).first();
  const valid = await verifyPassword(password, row?.password_hash ?? DUMMY_HASH);
  if (!row || !valid) {
    await env.DB.batch([
      env.DB.prepare('INSERT INTO login_failures (username, failed_at) VALUES (?, ?)').bind(username, now),
      env.DB.prepare('INSERT INTO login_failures (username, failed_at) VALUES (?, ?)').bind(network, now),
      env.DB.prepare('DELETE FROM login_failures WHERE failed_at < ?').bind(now - 24 * 3600 * 1000),
    ]);
    throw new AccountError(401, 'Wrong ID or password');
  }

  const id = randomHex(32);
  await env.DB.batch([
    env.DB.prepare('INSERT INTO sessions (id, username, expires_at) VALUES (?, ?, ?)').bind(await sha256Hex(id), username, now + SESSION_HOURS * 3600 * 1000),
    env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now),
    env.DB.prepare('DELETE FROM login_failures WHERE username = ?').bind(username),
  ]);
  return { user: toUser(row), cookie: cookie(request, id, SESSION_HOURS * 3600) };
}

// Returns the cookie that clears the browser's copy.
export async function signOut(request, env) {
  const id = token(request);
  if (id) await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(await sha256Hex(id)).run();
  return cookie(request, '', 0);
}

// What a helper may change. Reading is open to them; anything not listed here
// is for super admins only. Paths are relative to the tool's API.
const HELPER_WRITES = [
  ['POST', /^checkin$/],
  ['POST', /^mail\/resend$/],
  ['POST', /^attendees\/\d+\/attendance$/],
  ['PATCH', /^attendees\/\d+$/],
  ['PUT', /^attendees\/\d+\/ticket$/],
  ['PATCH', /^support\/\d+$/],
  ['POST', /^support\/\d+\/messages$/],
];

export function helperMay(method, path) {
  return method === 'GET' || method === 'HEAD' || HELPER_WRITES.some(([verb, pattern]) => verb === method && pattern.test(path));
}

export const SUPER_ONLY = 'Only a super admin can do this';
