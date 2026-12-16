// Organizer accounts, managed by super admins from the Team page.
import { hashPassword, randomHex } from './ticketing-shared.mjs';

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});

async function list(env, extra = {}) {
  const { results } = await env.DB.prepare('SELECT username, role, display_name AS name FROM organizers ORDER BY role DESC, username').all();
  return json({ accounts: results, ...extra });
}

async function setPassword(env, username, insert) {
  const password = `${randomHex(3)}-${randomHex(3)}-${randomHex(3)}`;
  const hash = await hashPassword(password);
  await env.DB.batch([insert(hash), env.DB.prepare('DELETE FROM sessions WHERE username = ?').bind(username)]);
  // Shown once, so the super admin can pass it on.
  return list(env, { username, password });
}

export async function handleTeamApi(request, env, path, me) {
  const method = request.method;
  if (path === 'team' && method === 'GET') return list(env);
  if (path === 'team' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const username = String(body.username ?? '').trim().toLowerCase();
    const name = String(body.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 80) || null;
    const role = body.role === 'super' ? 'super' : 'helper';
    if (!/^[a-z0-9._-]{3,64}$/.test(username)) return json({ error: 'Use 3 or more letters or numbers for the ID' }, 400);
    if (await env.DB.prepare('SELECT 1 FROM organizers WHERE username = ?').bind(username).first()) return json({ error: 'That ID is taken' }, 409);
    return setPassword(env, username, hash => env.DB.prepare('INSERT INTO organizers (username, password_hash, created_at, role, display_name) VALUES (?, ?, ?, ?, ?)')
      .bind(username, hash, Date.now(), role, name));
  }
  const match = path.match(/^team\/([a-z0-9._-]+)(\/reset)?$/);
  if (!match) return null;
  const [, username, reset] = match;
  if (username === me) return json({ error: 'Ask another super admin to change your own account' }, 409);
  if (reset && method === 'POST') return setPassword(env, username, hash => env.DB.prepare('UPDATE organizers SET password_hash = ? WHERE username = ?').bind(hash, username));
  if (!reset && method === 'DELETE') {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM sessions WHERE username = ?').bind(username),
      env.DB.prepare('DELETE FROM organizers WHERE username = ?').bind(username),
    ]);
    return list(env);
  }
  return null;
}
