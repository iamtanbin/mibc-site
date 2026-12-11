// Live Cloudflare usage dashboard. Secrets: CF_API_TOKEN (Account Analytics:Read, D1:Read), DASHBOARD_KEY.
const days = 8;
const ymd = (d) => d.toISOString().slice(0, 10);
const nums = (map, dates, f) => dates.map((d) => map.get(d)?.[f] ?? 0);

async function gql(token, query) {
  const r = await fetch("https://api.cloudflare.com/client/v4/graphql", {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ query }),
  });
  const j = await r.json();
  if (j.errors?.length) throw new Error(j.errors[0].message);
  return j.data.viewer.accounts[0];
}

async function usage(env) {
  const ids = env.ACCOUNT_IDS.split(",").map((s) => s.trim()).filter(Boolean);
  const now = new Date();
  const dates = Array.from({ length: days }, (_, i) => ymd(new Date(now - (days - 1 - i) * 864e5)));
  const req = new Map(), rows = new Map();
  let dbBytes = 0;
  const skipped = [];
  for (const id of ids) {
    try {
      const a = await gql(env.CF_API_TOKEN, `query{viewer{accounts(filter:{accountTag:"${id}"}){
        w:workersInvocationsAdaptive(limit:1000,filter:{date_geq:"${dates[0]}",date_leq:"${dates[days - 1]}"}){dimensions{date}sum{requests}}
        d:d1AnalyticsAdaptiveGroups(limit:1000,filter:{date_geq:"${dates[0]}",date_leq:"${dates[days - 1]}"}){dimensions{date}sum{rowsRead rowsWritten}}}}}`);
      for (const x of a.w) { const o = req.get(x.dimensions.date) ?? { requests: 0 }; o.requests += x.sum.requests; req.set(x.dimensions.date, o); }
      for (const x of a.d) { const o = rows.get(x.dimensions.date) ?? { r: 0, w: 0 }; o.r += x.sum.rowsRead; o.w += x.sum.rowsWritten; rows.set(x.dimensions.date, o); }
      try { // optional: needs D1:Read, size just stays 0 without it
        const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${id}/d1/database`, { headers: { authorization: `Bearer ${env.CF_API_TOKEN}` } });
        const j = await r.json();
        if (j.success) dbBytes += j.result.reduce((s, d) => s + (d.file_size || 0), 0);
      } catch {}
    } catch (e) { skipped.push(`${id.slice(0, 6)}: ${e.message}`); }
  }
  return {
    taken: now.toISOString().slice(0, 16).replace("T", " "),
    days: dates.map((d) => d.slice(5)),
    req: nums(req, dates, "requests"),
    read: nums(rows, dates, "r"),
    write: nums(rows, dates, "w"),
    dbBytes, skipped,
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/usage") {
      if (url.searchParams.get("key") !== env.DASHBOARD_KEY) return Response.json({ error: "unauthorized" }, { status: 401 });
      try { return Response.json(await usage(env), { headers: { "cache-control": "no-store" } }); }
      catch (e) { return Response.json({ error: e.message }, { status: 500 }); }
    }
    return env.ASSETS.fetch(request);
  },
};
