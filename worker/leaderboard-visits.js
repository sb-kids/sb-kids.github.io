// Routes to merge into the sb-leaderboard worker (Cloudflare, D1).
// Nothing here is deployed yet: the live worker's source lives only in the
// dashboard editor, so this file is the patch to paste there, not a second worker.
//
// Bindings used: env.DB (the D1 database the leaderboard already uses).
// New secret needed on that worker: OWNER_KEY (same value as sb-owner's).

const VISITS_DDL = `CREATE TABLE IF NOT EXISTS visits (
  id    TEXT PRIMARY KEY,   -- sha256(day | sid)  one row per browser per day
  day   TEXT NOT NULL,      -- YYYY-MM-DD, UTC
  ts    INTEGER NOT NULL,
  path  TEXT,
  ref   TEXT,               -- referrer hostname, "direct" or "internal"
  iph   TEXT                -- sha256(ip + salt), never the raw address
)`;

async function sha256hex(s) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function cors(origin) {
  return {
    "access-control-allow-origin": origin || "*",
    "access-control-allow-headers": "content-type,x-owner-key",
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "cache-control": "no-store"
  };
}

async function ensureTable(env) {
  await env.DB.prepare(VISITS_DDL).run();
}

// POST /api/hit  { sid, path, ref, test }
async function recordHit(request, env, url) {
  const body = await request.json().catch(() => ({}));
  // test traffic never counts: the site sends this from harness runs
  if (body.test === true || url.searchParams.get("test") === "1") {
    return json({ ok: true, counted: false, reason: "test" });
  }
  const sid = String(body.sid || "").slice(0, 64);
  if (!sid) return json({ ok: true, counted: false, reason: "no-sid" });
  await ensureTable(env);
  const day = new Date().toISOString().slice(0, 10);
  const id = await sha256hex(day + "|" + sid);
  const ip = request.headers.get("cf-connecting-ip") || "";
  const iph = ip ? (await sha256hex("sb|" + ip)).slice(0, 16) : "";
  let ref = String(body.ref || "").slice(0, 80);
  const host = url.hostname;
  if (!ref) ref = "direct";
  if (ref === "sb-kids.github.io" || ref === host) ref = "internal";
  const path = String(body.path || "/").split("?")[0].slice(0, 60);
  const res = await env.DB.prepare(
    "INSERT OR IGNORE INTO visits (id, day, ts, path, ref, iph) VALUES (?, ?, ?, ?, ?, ?)"
  ).bind(id, day, Date.now(), path, ref, iph).run();
  return json({ ok: true, counted: (res.meta && res.meta.changes) === 1 });
}

// GET /api/visits  -> the public number only
async function publicTotal(env) {
  await ensureTable(env);
  const day = new Date().toISOString().slice(0, 10);
  const total = await env.DB.prepare("SELECT COUNT(*) AS n FROM visits").first();
  const today = await env.DB.prepare("SELECT COUNT(*) AS n FROM visits WHERE day = ?").bind(day).first();
  return json({ total: (total && total.n) || 0, today: (today && today.n) || 0 });
}

// GET /api/visits/stats  -> owner only
async function ownerStats(request, env) {
  const key = request.headers.get("x-owner-key") || "";
  if (!env.OWNER_KEY || key !== env.OWNER_KEY) return json({ ok: false, error: "forbidden" }, 403);
  await ensureTable(env);
  const day = new Date().toISOString().slice(0, 10);
  const total = await env.DB.prepare("SELECT COUNT(*) AS n FROM visits").first();
  const today = await env.DB.prepare("SELECT COUNT(*) AS n FROM visits WHERE day = ?").bind(day).first();
  const days = await env.DB.prepare(
    "SELECT day, COUNT(*) AS n FROM visits GROUP BY day ORDER BY day DESC LIMIT 30"
  ).all();
  const sources = await env.DB.prepare(
    "SELECT ref, COUNT(*) AS n FROM visits GROUP BY ref ORDER BY n DESC LIMIT 20"
  ).all();
  const paths = await env.DB.prepare(
    "SELECT path, COUNT(*) AS n FROM visits GROUP BY path ORDER BY n DESC LIMIT 15"
  ).all();
  return json({
    ok: true,
    total: (total && total.n) || 0,
    today: (today && today.n) || 0,
    days: days.results || [],
    sources: sources.results || [],
    paths: paths.results || []
  });
}

function json(obj, status) {
  return new Response(JSON.stringify(obj), {
    status: status || 200,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
}

// Merge into the existing fetch handler, before the /api/scores branches:
//
//   if (request.method === "OPTIONS") return new Response(null, { headers: cors(request.headers.get("origin")) });
//   const url = new URL(request.url);
//   if (url.pathname === "/api/hit" && request.method === "POST") {
//     const r = await recordHit(request, env, url);
//     const h = new Headers(r.headers); Object.entries(cors(request.headers.get("origin"))).forEach(([k, v]) => h.set(k, v));
//     return new Response(r.body, { status: r.status, headers: h });
//   }
//   if (url.pathname === "/api/visits") { ...publicTotal(env) with cors... }
//   if (url.pathname === "/api/visits/stats") { ...ownerStats(request, env) with cors... }
