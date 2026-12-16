// The public site forwards only campaign API calls to the isolated email service.
// Sign-in happens here, against the one organizer account list; the service is
// told who is asking and never sees the browser's cookie.
import { AccountError, sessionUser, signIn, signOut } from "../accounts.mjs";

const reply = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...headers },
  });
// The email tool calls a super admin "admin".
const toMe = (user) => ({ username: user.username, name: user.name, role: user.role === "super" ? "admin" : "helper" });

async function account(request, env, path) {
  if (request.method !== "POST") return null;
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin)
    return reply({ error: "Cross-origin request blocked" }, 403);
  if (path === "login") {
    const body = await request.json().catch(() => ({}));
    const { user, cookie } = await signIn(request, env, body.username, body.password);
    return reply(toMe(user), 200, { "set-cookie": cookie });
  }
  if (path === "logout") return reply({ ok: true }, 200, { "set-cookie": await signOut(request, env) });
  return null;
}

export async function campaignGateway(request, env) {
  if ((!env.CAMPAIGN_SERVICE && !env.CAMPAIGN_API_ORIGIN) || !env.CAMPAIGN_GATEWAY_TOKEN)
    return new Response(
      JSON.stringify({ error: "Campaign service activation is pending" }),
      {
        status: 503,
        headers: {
          "content-type": "application/json",
          "cache-control": "no-store",
        },
      },
    );
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/campaigns\/?/, "").replace(/\/$/, "");
  // The email sender signs in with its own token, not an organizer account.
  let me = null;
  if (!path.startsWith("runner/")) {
    try {
      const answered = await account(request, env, path);
      if (answered) return answered;
      const user = await sessionUser(request, env);
      if (!user) return reply({ error: "Please sign in" }, 401);
      me = toMe(user);
    } catch (error) {
      if (error instanceof AccountError) return reply({ error: error.message }, error.status);
      console.error("Sign-in failed", error.message);
      return reply({ error: "Something went wrong. Try again." }, 500);
    }
  }
  const headers = new Headers(request.headers);
  headers.delete("cookie");
  // Never pass on an identity the browser made up.
  for (const name of ["x-campaign-user", "x-campaign-role", "x-campaign-name"]) headers.delete(name);
  if (me) {
    headers.set("x-campaign-user", me.username);
    headers.set("x-campaign-role", me.role);
    headers.set("x-campaign-name", encodeURIComponent(me.name));
  }
  headers.set("x-campaign-gateway", env.CAMPAIGN_GATEWAY_TOKEN);
  // Preserve the client address for login throttling across the service boundary.
  headers.set(
    "x-campaign-client-ip",
    request.headers.get("cf-connecting-ip") || "unknown",
  );
  try {
    // Workers in one account cannot fetch each other over workers.dev, so use
    // the service binding when it is set and the public address otherwise.
    const origin = env.CAMPAIGN_API_ORIGIN || "https://campaigns.internal";
    const send = env.CAMPAIGN_SERVICE ? (u, init) => env.CAMPAIGN_SERVICE.fetch(u, init) : fetch;
    return await send(
      `${origin}${url.pathname}${url.search}`,
      {
        method: request.method,
        duplex: "half",
        headers,
        body: ["GET", "HEAD"].includes(request.method)
          ? undefined
          : request.body,
        redirect: "manual",
      },
    );
  } catch {
    return new Response(
      JSON.stringify({ error: "Campaign service is temporarily unavailable" }),
      {
        status: 503,
        headers: {
          "content-type": "application/json",
          "cache-control": "no-store",
        },
      },
    );
  }
}
export async function serveAdmin(request, env) {
  // The old email tool is retired: emails and team lists live inside events now.
  if (env.DB) return Response.redirect(new URL("/organizer/emails/", request.url).href, 302);
  const response = await env.ASSETS.fetch(request);
  const headers = new Headers(response.headers);
  headers.set("x-robots-tag", "noindex, nofollow");
  headers.set("cache-control", "no-store");
  headers.set(
    "content-security-policy",
    "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
  );
  headers.set("referrer-policy", "no-referrer");
  return new Response(response.body, { status: response.status, headers });
}
