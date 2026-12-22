/* Owner-editable content over the defaults.
   Load data/gates.js first, then this, then assets/js/sb-gate.js.

   Everything here is optional and every field is validated before it is applied.
   If the file is missing, not JSON, or a field is the wrong type, that field keeps
   the value from data/episodes.js / data/gates.js, so a bad save can never take
   the site down. window.SB_CONTENT.ok tells you whether the file was applied. */
(function () {
  var out = { ok: false, applied: 0, rejected: [], error: null };

  function str(v, max) {
    if (typeof v !== "string") return null;
    var s = v.trim();
    if (!s || s.length > max) return null;
    return s;
  }
  function bool(v) {
    return typeof v === "boolean" ? v : null;
  }
  function link(v) {
    if (typeof v !== "string") return null;
    var s = v.trim();
    if (!s || s.length > 400) return null;
    if (s.indexOf("assets/") === 0) return s;
    if (/^https:\/\/[^\s]+$/.test(s)) return s;
    return null;
  }
  function reject(what, why) { out.rejected.push(what + ": " + why); }

  try {
    var x = new XMLHttpRequest();
    x.open("GET", "data/content.json?cb=" + encodeURIComponent(window.SB_BUILD || String(Date.now())), false);
    x.send(null);
    if (x.status < 200 || x.status >= 300) {
      out.error = "http " + x.status;
    } else {
      var j = JSON.parse(x.responseText);
      if (!j || typeof j !== "object") throw new Error("not an object");

      /* ---- site texts ---- */
      var site = (window.SB_DATA && window.SB_DATA.site) || null;
      var s = j.site && typeof j.site === "object" ? j.site : {};
      if (site) {
        var hl = str(s.heroLine, 200);
        if (hl) { site.heroLine = hl; out.applied++; } else if (s.heroLine !== undefined) reject("site.heroLine", "bad text");
        var hd = str(s.heroLead, 900);
        if (hd) { site.heroLead = hd; out.applied++; } else if (s.heroLead !== undefined) reject("site.heroLead", "bad text");
        var tg = str(s.tagline, 200);
        if (tg) { site.tagline = tg; out.applied++; } else if (s.tagline !== undefined) reject("site.tagline", "bad text");
        if (site.en && typeof site.en === "object") {
          var ehl = str(s.heroLineEn, 300);
          if (ehl) { site.en.heroLine = ehl; out.applied++; }
          var ehd = str(s.heroLeadEn, 1200);
          if (ehd) { site.en.heroLead = ehd; out.applied++; }
        }
        if (s.subscribe && typeof s.subscribe === "object") {
          var su = link(s.subscribe.url);
          var sl = str(s.subscribe.label, 80);
          var sl2 = str(s.subscribe.labelEn, 80);
          if (s.subscribe.url !== undefined && !su && s.subscribe.url !== "") reject("site.subscribe.url", "must be https");
          if (su) { site.subscribe = site.subscribe || {}; site.subscribe.url = su; out.applied++; }
          else if (s.subscribe.url === "") { site.subscribe = site.subscribe || {}; site.subscribe.url = ""; out.applied++; }
          if (sl) { site.subscribe = site.subscribe || {}; site.subscribe.label = sl; out.applied++; }
          if (sl2) { site.subscribe = site.subscribe || {}; site.subscribe.labelEn = sl2; out.applied++; }
        }
      }

      /* ---- episodes: edit fields by id ---- */
      var eps = (window.SB_DATA && Array.isArray(window.SB_DATA.episodes)) ? window.SB_DATA.episodes : null;
      var byId = {};
      if (eps) eps.forEach(function (e) { if (e && e.id) byId[e.id] = e; });
      var ec = j.episodes && typeof j.episodes === "object" ? j.episodes : {};
      Object.keys(ec).forEach(function (id) {
        var ep = byId[id];
        if (!ep) { reject("episode " + id, "no such episode in defaults"); return; }
        var v = ec[id] || {};
        var t = str(v.title, 160); if (t) { ep.title = t; out.applied++; } else if (v.title !== undefined) reject(id + ".title", "bad text");
        var sh = str(v.short, 800); if (sh) { ep.short = sh; out.applied++; } else if (v.short !== undefined) reject(id + ".short", "bad text");
        var vd = link(v.video); if (vd) { ep.video = vd; out.applied++; } else if (v.video !== undefined) reject(id + ".video", "must be https or assets/");
        var cv = link(v.cover); if (cv && cv.indexOf("assets/") === 0) { ep.cover = cv; out.applied++; } else if (v.cover !== undefined) reject(id + ".cover", "must be an assets/ path");
        var st = (v.status === "published" || v.status === "hidden" || v.status === "draft") ? v.status : null;
        if (st) { ep.status = st; out.applied++; } else if (v.status !== undefined) reject(id + ".status", "must be published, hidden or draft");
      });

      /* ---- order ---- */
      if (Array.isArray(j.episodeOrder) && eps) {
        var want = j.episodeOrder.filter(function (id) { return byId[id]; });
        if (want.length) {
          var rest = eps.filter(function (e) { return want.indexOf(e.id) === -1; });
          var sorted = want.map(function (id) { return byId[id]; }).concat(rest);
          eps.length = 0;
          sorted.forEach(function (e) { eps.push(e); });
          out.applied++;
        }
      }

      /* ---- pages ---- */
      var gates = window.SB_GATES;
      var pc = j.pages && typeof j.pages === "object" ? j.pages : {};
      if (gates && gates.pages) {
        Object.keys(pc).forEach(function (page) {
          if (!/^[A-Za-z0-9_.-]+\.html$/.test(page)) { reject("page " + page, "bad name"); return; }
          var v = pc[page] || {};
          var status = v.status === "wip" || v.status === "live" ? v.status : null;
          var badge = v.badge === "build" || v.badge === "maintenance" ? v.badge : null;
          if (!status && v.status !== undefined) { reject("page " + page + ".status", "must be wip or live"); return; }
          var cur = gates.pages[page] || { badge: "build" };
          gates.pages[page] = { status: status || cur.status || "live", badge: badge || cur.badge || "build" };
          out.applied++;
        });
      }

      out.ok = true;
    }
  } catch (e) {
    out.ok = false;
    out.error = String((e && e.message) || e);
  }

  /* a removed episode must not leave a dead page behind: its link lands on a notice */
  try {
    var here = (location.pathname.split("/").pop() || "");
    var q = /[?&]ep=([A-Za-z0-9_-]+)/.exec(location.search);
    if (out.ok && here === "episode.html" && q && window.SB_DATA && Array.isArray(window.SB_DATA.episodes)) {
      var found = null;
      window.SB_DATA.episodes.forEach(function (e) { if (e && e.id === q[1]) found = e; });
      if (found && found.status && found.status !== "published") {
        document.addEventListener("DOMContentLoaded", function () {
          var main = document.querySelector("main") || document.body;
          main.innerHTML = '<section style="max-width:560px;margin:12vh auto;text-align:center;font-family:Cairo,system-ui,sans-serif">'
            + '<h1 style="font-size:22px;margin:0 0 12px">الحلقة دي مش متاحة دلوقتي</h1>'
            + '<p style="color:#9fb6d2;line-height:1.9;margin:0 0 20px">صاحب الموقع شالها من المكتبة. تقدر ترجع للحلقات المتاحة.</p>'
            + '<a href="episodes.html" style="display:inline-block;background:#12c2b4;color:#03110f;font-weight:800;padding:11px 20px;border-radius:12px;text-decoration:none">رجوع للحلقات</a></section>';
        });
      }
    }
  } catch (e) {}

  window.SB_CONTENT = out;
})();
