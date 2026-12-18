// Request limits in front of every server address (/api/...). They run before any
// database work, so a flood of requests from one address is turned away cheaply.
// Cloudflare already absorbs large network floods; this catches the smaller,
// targeted kind: password guessing, form spam and scripts hammering one route.
//
// The limits are generous on purpose. A whole classroom or event venue can share
// one campus address, so normal use must never come near them. The database
// checks in accounts.mjs and support.mjs still apply behind these.

// Each rule: which requests it covers, the binding that counts them, and the
// part of the key that keeps its count separate from the others.
const RULES = [
  // Sign-in on any organizer tool.
  { name: 'login', binding: 'LOGIN_LIMITER', match: (method, path) => method === 'POST' && /^\/api\/(tm|campaigns)\/login\/?$/.test(path) },
  // A visitor opening a new help chat.
  { name: 'chat-new', binding: 'FORM_LIMITER', match: (method, path) => method === 'POST' && /^\/api\/support\/threads\/?$/.test(path) },
  // A visitor writing in an open help chat.
  { name: 'chat-message', binding: 'FORM_LIMITER', match: (method, path) => method === 'POST' && /^\/api\/support\/threads\/[^/]+\/messages\/?$/.test(path) },
  // A newsletter Join box, an unsubscribe or a resubscribe.
  { name: 'newsletter', binding: 'FORM_LIMITER', match: (method, path) => method === 'POST' && /^\/api\/newsletter\/(join|unsubscribe|resubscribe)\/?$/.test(path) },
  // A message from the Contact page.
  { name: 'contact', binding: 'FORM_LIMITER', match: (method, path) => method === 'POST' && /^\/api\/contact\/send\/?$/.test(path) },
  // Everything else under /api.
  { name: 'api', binding: 'API_LIMITER', match: () => true },
];

// The email sender signs in with its own token and sends in bursts.
const EXEMPT = /^\/api\/campaigns\/runner\//;

function tooMany() {
  return new Response(JSON.stringify({ error: 'Too many requests. Wait a minute and try again.' }), {
    status: 429,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'retry-after': '60' },
  });
}

// Returns a 429 response when the request is over its limit, otherwise null.
export async function limitRequest(request, env) {
  const path = new URL(request.url).pathname;
  if (!path.startsWith('/api/') || EXEMPT.test(path)) return null;
  const rule = RULES.find(r => r.match(request.method, path));
  const limiter = env[rule.binding];
  // Local runs without the binding, and a limiter that errors, never block anyone.
  if (!limiter?.limit) return null;
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  try {
    const { success } = await limiter.limit({ key: `${rule.name}:${ip}` });
    return success ? null : tooMany();
  } catch (error) {
    console.error('Rate limiter failed', error?.message || error);
    return null;
  }
}

// ---------- Bot check (Cloudflare Turnstile) ----------
// Turned on by two settings: TURNSTILE_SITE_KEY (public, in wrangler.jsonc) and
// TURNSTILE_SECRET (a Worker secret). Without the secret nothing is checked, so
// local runs and the first deploy keep working.

export const turnstileSiteKey = env => (env.TURNSTILE_SECRET && env.TURNSTILE_SITE_KEY) || null;

// Returns true when the visitor passed the check, or when the check is off.
export async function passedBotCheck(request, env, token) {
  if (!turnstileSiteKey(env)) return true;
  if (typeof token !== 'string' || !token || token.length > 2048) return false;
  const form = new FormData();
  form.append('secret', env.TURNSTILE_SECRET);
  form.append('response', token);
  const ip = request.headers.get('cf-connecting-ip');
  if (ip) form.append('remoteip', ip);
  let result;
  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
    result = await response.json();
  } catch (error) {
    // If Cloudflare cannot be reached, let the visitor through: the request
    // limits and the hourly chat limit still apply.
    console.error('Bot check unreachable', error?.message || error);
    return true;
  }
  return result?.success === true;
}
