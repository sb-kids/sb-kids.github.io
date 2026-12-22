/* SB owner worker.
   Holds the GitHub token. The panel never sees it.

   Routes (all require the X-Owner-Key header):
     GET  /content        -> { content, sha }
     POST /save           -> { content, sha }  commits data/content.json
     POST /revert         -> restores the version before the last panel commit

   Secrets: GH_TOKEN (fine-grained, contents:write on this one repo), OWNER_KEY. */

const REPO = "sb-kids/sb-kids.github.io";
const PATH = "data/content.json";
const BRANCH = "main";
const ALLOWED_ORIGIN = "https://sb-kids.github.io";

function cors(extra) {
  return Object.assign({
    "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,X-Owner-Key",
    "Access-Control-Max-Age": "86400",
    "Cache-Control": "no-store"
  }, extra || {});
}
function json(obj, status) {
  return new Response(JSON.stringify(obj), { status: status || 200, headers: cors({ "Content-Type": "application/json; charset=utf-8" }) });
}
function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let out = 0;
  for (let i = 0; i < a.length; i++) out |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return out === 0;
}

/* ---------- validation: the server is the authority ---------- */
function vStr(v, max) {
  if (typeof v !== "string") return null;
  const s = v.trim();
  if (!s || s.length > max) return null;
  return s;
}
function vLink(v) {
  if (typeof v !== "string") return null;
  const s = v.trim();
  if (!s || s.length > 400) return null;
  if (s.indexOf("assets/") === 0) return s;
  if (/^https:\/\/[^\s]+$/.test(s)) return s;
  return null;
}

function validate(content, knownEpisodes, knownPages) {
  const errors = [];
  const out = { version: 1, updated: new Date().toISOString(), site: {}, episodes: {}, episodeOrder: [], pages: {} };
  if (!content || typeof content !== "object") return { errors: ["not an object"] };

  const s = content.site || {};
  if (s.heroLine !== undefined) { const v = vStr(s.heroLine, 200); v ? out.site.heroLine = v : errors.push("site.heroLine"); }
  if (s.heroLead !== undefined) { const v = vStr(s.heroLead, 900); v ? out.site.heroLead = v : errors.push("site.heroLead"); }
  if (s.heroLineEn !== undefined) { const v = vStr(s.heroLineEn, 300); v ? out.site.heroLineEn = v : errors.push("site.heroLineEn"); }
  if (s.subscribe !== undefined) {
    const sub = s.subscribe || {};
    const url = sub.url === "" ? "" : vLink(sub.url);
    if (url === null) errors.push("site.subscribe.url");
    else out.site.subscribe = { url: url };
    if (sub.label !== undefined) { const v = vStr(sub.label, 80); if (v) out.site.subscribe.label = v; else errors.push("site.subscribe.label"); }
    if (sub.labelEn !== undefined) { const v = vStr(sub.labelEn, 80); if (v) out.site.subscribe.labelEn = v; else errors.push("site.subscribe.labelEn"); }
  }

  const eps = content.episodes || {};
  for (const id of Object.keys(eps)) {
    if (!knownEpisodes.includes(id)) { errors.push("unknown episode " + id); continue; }
    const v = eps[id] || {};
    const e = {};
    if (v.title !== undefined) { const t = vStr(v.title, 160); if (t) e.title = t; else errors.push(id + ".title"); }
    if (v.short !== undefined) { const t = vStr(v.short, 800); if (t) e.short = t; else errors.push(id + ".short"); }
    if (v.video !== undefined) { const t = vLink(v.video); if (t) e.video = t; else errors.push(id + ".video"); }
    if (v.cover !== undefined) { const t = vLink(v.cover); if (t && t.indexOf("assets/") === 0) e.cover = t; else errors.push(id + ".cover"); }
    if (v.status !== undefined) {
      if (["published", "hidden", "draft"].includes(v.status)) e.status = v.status;
      else errors.push(id + ".status");
    }
    out.episodes[id] = e;
  }

  if (Array.isArray(content.episodeOrder)) {
    out.episodeOrder = content.episodeOrder.filter((id) => knownEpisodes.includes(id));
  }

  const pages = content.pages || {};
  for (const page of Object.keys(pages)) {
    if (!/^[A-Za-z0-9_.-]+\.html$/.test(page)) { errors.push("page " + page); continue; }
    const v = pages[page] || {};
    const e = {};
    if (v.status !== undefined) { if (v.status === "wip" || v.status === "live") e.status = v.status; else errors.push("page " + page + ".status"); }
    if (v.badge !== undefined) { if (v.badge === "build" || v.badge === "maintenance") e.badge = v.badge; else errors.push("page " + page + ".badge"); }
    if (!knownPages.includes(page) && e.status === undefined) { errors.push("page " + page + " has no status"); continue; }
    out.pages[page] = e;
  }
  return { errors, content: out };
}

/* ---------- github ---------- */
async function gh(env, path, init) {
  const r = await fetch("https://api.github.com" + path, Object.assign({}, init, {
    headers: Object.assign({
      "Authorization": "Bearer " + env.GH_TOKEN,
      "Accept": "application/vnd.github+json",
      "User-Agent": "sb-owner-worker",
      "X-GitHub-Api-Version": "2022-11-28"
    }, (init && init.headers) || {})
  }));
  const text = await r.text();
  let body = null;
  try { body = JSON.parse(text); } catch (e) { body = { raw: text.slice(0, 400) }; }
  return { ok: r.ok, status: r.status, body };
}

async function readContent(env) {
  const r = await gh(env, `/repos/${REPO}/contents/${PATH}?ref=${BRANCH}`);
  if (!r.ok) return { error: "github " + r.status };
  const b64 = (r.body.content || "").replace(/\n/g, "");
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const text = new TextDecoder("utf-8").decode(bytes);
  let content = null;
  try { content = JSON.parse(text); } catch (e) { content = null; }
  return { content, sha: r.body.sha, text };
}

async function putContent(env, content, sha, message) {
  const text = JSON.stringify(content, null, 2) + "\n";
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  const b64 = btoa(bin);
  const r = await gh(env, `/repos/${REPO}/contents/${PATH}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, content: b64, sha, branch: BRANCH })
  });
  return r;
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { headers: cors() });
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");
    if (origin && origin !== ALLOWED_ORIGIN) return json({ error: "origin" }, 403);

    const key = request.headers.get("X-Owner-Key") || "";
    if (!env.OWNER_KEY || !safeEqual(key, env.OWNER_KEY)) return json({ error: "unauthorized" }, 401);

    if (url.pathname === "/content" && request.method === "GET") {
      const r = await readContent(env);
      if (r.error) return json({ error: r.error }, 502);
      return json({ content: r.content, sha: r.sha });
    }

    if (url.pathname === "/save" && request.method === "POST") {
      let body;
      try { body = await request.json(); } catch (e) { return json({ error: "bad json" }, 400); }
      const current = await readContent(env);
      if (current.error) return json({ error: current.error }, 502);
      if (!body.sha || body.sha !== current.sha) return json({ error: "stale", message: "الملف اتغير من مكان تاني، حدّث الصفحة" }, 409);

      const knownEpisodes = body.knownEpisodes || [];
      const knownPages = body.knownPages || [];
      const v = validate(body.content, knownEpisodes, knownPages);
      if (v.errors.length) return json({ error: "invalid", fields: v.errors }, 422);

      const who = (body.summary || "edit").toString().slice(0, 80);
      const r = await putContent(env, v.content, current.sha, "owner panel: " + who);
      if (!r.ok) return json({ error: "github " + r.status, detail: r.body }, 502);
      return json({ ok: true, commit: r.body.commit && r.body.commit.sha, sha: r.body.content && r.body.content.sha });
    }

    if (url.pathname === "/gate-token" && request.method === "GET") {
      if (!env.GATE_TOKEN) return json({ error: "no token" }, 503);
      return json({ token: env.GATE_TOKEN });
    }

    if (url.pathname === "/upload" && request.method === "POST") {
      let body;
      try { body = await request.json(); } catch (e) { return json({ error: "bad json" }, 400); }
      const path = String(body.path || "");
      if (!/^assets\/covers\/[A-Za-z0-9._-]+\.(jpg|jpeg|png|webp)$/.test(path)) return json({ error: "bad path" }, 422);
      const data = String(body.data || "");
      if (!data || data.length > 7000000) return json({ error: "too big" }, 413);
      const cur = await gh(env, `/repos/${REPO}/contents/${path}?ref=${BRANCH}`);
      const payload = { message: "owner panel: cover " + path.split("/").pop(), content: data, branch: BRANCH };
      if (cur.ok && cur.body && cur.body.sha) payload.sha = cur.body.sha;
      const up = await gh(env, `/repos/${REPO}/contents/${path}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      if (!up.ok) return json({ error: "github " + up.status }, 502);
      return json({ ok: true, path: path });
    }

    if (url.pathname === "/revert" && request.method === "POST") {
      const list = await gh(env, `/repos/${REPO}/commits?path=${encodeURIComponent(PATH)}&per_page=5`);
      if (!list.ok) return json({ error: "github " + list.status }, 502);
      const commits = list.body || [];
      const panel = commits.find((c) => {
        const m = c.commit.message || "";
        return m.indexOf("owner panel:") === 0 && m.indexOf("revert") === -1 && m.indexOf("\u0631\u062c\u0651\u0639") === -1;
      });
      if (!panel || !panel.parents || !panel.parents.length) return json({ error: "nothing to revert" }, 404);
      const parentSha = panel.parents[0].sha;
      const prev = await gh(env, `/repos/${REPO}/contents/${PATH}?ref=${parentSha}`);
      if (!prev.ok) return json({ error: "github " + prev.status }, 502);
      const pbin = atob((prev.body.content || "").replace(/\n/g, ""));
      const pbytes = new Uint8Array(pbin.length);
      for (let i = 0; i < pbin.length; i++) pbytes[i] = pbin.charCodeAt(i);
      const text = new TextDecoder("utf-8").decode(pbytes);
      let content;
      try { content = JSON.parse(text); } catch (e) { return json({ error: "previous file is not json" }, 500); }
      const cur = await readContent(env);
      if (cur.error) return json({ error: cur.error }, 502);
      const r = await putContent(env, content, cur.sha, "owner panel: رجّع آخر نسخة");
      if (!r.ok) return json({ error: "github " + r.status }, 502);
      return json({ ok: true, commit: r.body.commit && r.body.commit.sha });
    }

    return json({ error: "not found" }, 404);
  }
};
