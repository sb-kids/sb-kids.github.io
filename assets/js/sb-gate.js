/* The gate for unfinished pages.
   Load data/gates.js before this file, and load both before anything else on the page.

   Locked: the page is replaced by a card that says it is still being built.
   Unlocked: one visit to the unlock URL sets a device flag for 400 days.
   The token itself is never in this file, only its SHA-256 hash. */
(function () {
  var G = window.SB_GATES || { pages: {}, badge: {} };
  var TOKEN_HASH = "e18fcf0af75166a69e5978a651fa41acce26c23546f878c3b673038a903243e9";
  var KEY = "sb.wip.ok";
  var MAX_AGE = 400 * 24 * 60 * 60 * 1000;

  function pageName() {
    var parts = location.pathname.split("/");
    var last = parts[parts.length - 1];
    return last || "index.html";
  }

  function entryFor(name) {
    var pages = G.pages || {};
    if (pages[name]) return pages[name];
    for (var k in pages) {
      if (Object.prototype.hasOwnProperty.call(pages, k) && name.length >= k.length && name.slice(-k.length) === k) return pages[k];
    }
    return null;
  }

  function badgeText(kind) {
    var b = (G.badge || {})[kind] || { ar: "تحت الإنشاء", en: "Under construction" };
    var ar = (document.documentElement.lang || "ar").indexOf("ar") === 0;
    return ar ? b.ar : b.en;
  }

  function isUnlocked() {
    try {
      if (localStorage.getItem(KEY) !== "1") return false;
      var at = parseInt(localStorage.getItem(KEY + ".at") || "0", 10);
      if (at && Date.now() - at > MAX_AGE) return false;
      return true;
    } catch (e) { return false; }
  }

  function unlock() {
    try {
      localStorage.setItem(KEY, "1");
      localStorage.setItem(KEY + ".at", String(Date.now()));
    } catch (e) {}
  }

  function lockAgain() {
    try {
      localStorage.removeItem(KEY);
      localStorage.removeItem(KEY + ".at");
    } catch (e) {}
  }

  function sha256(text) {
    if (!window.crypto || !crypto.subtle || !window.TextEncoder) return Promise.resolve(null);
    return crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)).then(function (buf) {
      var bytes = new Uint8Array(buf), out = "";
      for (var i = 0; i < bytes.length; i++) out += ("0" + bytes[i].toString(16)).slice(-2);
      return out;
    }).catch(function () { return null; });
  }

  function tokenFromUrl() {
    var m = /[?&]k=([A-Za-z0-9_-]+)/.exec(location.search);
    return m ? m[1] : null;
  }

  function stripToken() {
    try {
      var clean = location.pathname + location.search.replace(/([?&])k=[^&]*/, "$1").replace(/[?&]$/, "") + location.hash;
      history.replaceState(null, "", clean);
    } catch (e) {}
  }

  var CSS = ""
    + "#sb-gate-veil{position:fixed;inset:0;z-index:2147483000;background:#04070f;display:flex;align-items:center;justify-content:center;padding:24px}"
    + "#sb-gate-card{max-width:520px;width:100%;background:#0a1220;border:1px solid #1d2f4a;border-radius:18px;padding:26px 22px;text-align:center;color:#e8f2ff;font-family:Cairo,system-ui,sans-serif}"
    + "#sb-gate-card h1{font-size:20px;margin:0 0 10px;font-weight:800}"
    + "#sb-gate-card p{font-size:14px;line-height:1.8;margin:0 0 18px;color:#a9c2de}"
    + "#sb-gate-card a{display:inline-block;background:#12c2b4;color:#03110f;font-weight:800;font-size:14px;text-decoration:none;padding:11px 20px;border-radius:12px}"
    + ".sb-wip-ribbon{position:fixed;pointer-events:none;z-index:2147482000;background:#ffb020;color:#20160a;font:800 11px/1 Cairo,system-ui,sans-serif;padding:7px 11px;border-radius:999px;box-shadow:0 4px 14px rgba(0,0,0,.35);white-space:nowrap;max-width:46vw}"
    + ".sb-wip-ribbon[data-sb-corner=bl]{left:10px;right:auto;bottom:10px;top:auto}"
    + ".sb-wip-ribbon[data-sb-corner=br]{right:10px;left:auto;bottom:10px;top:auto}"
    + ".sb-wip-ribbon[data-sb-corner=tl]{left:10px;right:auto;top:10px;bottom:auto}"
    + ".sb-wip-ribbon[data-sb-corner=tr]{right:10px;left:auto;top:10px;bottom:auto}"
    + ".sb-wip-badge{display:inline-block;margin-inline-start:8px;background:#ffb020;color:#20160a;font:800 11px/1 Cairo,system-ui,sans-serif;padding:4px 8px;border-radius:999px;vertical-align:middle}"
    + "a[data-sb-wip-locked]{opacity:.55;pointer-events:none}";

  function addStyle() {
    var s = document.createElement("style");
    s.id = "sb-gate-style";
    s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }

  function showVeil(entry) {
    var label = badgeText(entry.badge);
    var wrap = document.createElement("div");
    wrap.id = "sb-gate-veil";
    wrap.setAttribute("role", "dialog");
    wrap.setAttribute("aria-label", label);
    wrap.innerHTML = '<div id="sb-gate-card"><h1>' + label + '</h1>'
      + '<p>الصفحة دي لسه بتتبني. بنجرّبها الأول قبل ما تفتح للكل، عشان اللي هيشوفها تكون شغالة ١٠٠٪.</p>'
      + '<a href="episodes.html">رجوع للحلقات</a></div>';
    document.body.appendChild(wrap);
    var old = document.getElementById("sb-gate-content");
    if (old) old.style.display = "none";
  }

  // The badge must never sit on top of a control. It takes the first screen
  // corner that no button, link or input is using, re-checked on resize and
  // once the page's own controls (game HUDs, overlays) have appeared.
  var CORNERS = ["bl", "br", "tl", "tr"];

  function ribbonClash(r) {
    var a = r.getBoundingClientRect(), hits = 0;
    var els = document.querySelectorAll("a[href],button,input,select,textarea,[role=button]");
    for (var i = 0; i < els.length; i++) {
      var e = els[i];
      if (r.contains(e)) continue;
      var s = window.getComputedStyle(e);
      if (s.display === "none" || s.visibility === "hidden" || parseFloat(s.opacity) < 0.05) continue;
      var b = e.getBoundingClientRect();
      if (b.width < 2 || b.height < 2) continue;
      if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0 &&
          Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0) hits++;
    }
    return hits;
  }

  function placeRibbon(r) {
    for (var i = 0; i < CORNERS.length; i++) {
      r.setAttribute("data-sb-corner", CORNERS[i]);
      if (!ribbonClash(r)) return CORNERS[i];
    }
    return r.getAttribute("data-sb-corner");
  }

  function addRibbon(entry) {
    if (entry && entry.ribbon === false) return;   // the page carries its own chip
    if (document.querySelector(".sb-wip-ribbon")) return;
    var r = document.createElement("div");
    r.className = "sb-wip-ribbon";
    r.textContent = badgeText(entry.badge);
    document.body.appendChild(r);
    placeRibbon(r);
    var re = function () { placeRibbon(r); };
    window.addEventListener("resize", re);
    window.addEventListener("orientationchange", re);
    setTimeout(re, 1500);
    setTimeout(re, 5000);
  }

  function badgeLinks(locked) {
    var anchors = document.querySelectorAll("a[href]");
    for (var i = 0; i < anchors.length; i++) {
      var a = anchors[i];
      var href = a.getAttribute("href") || "";
      var name = href.split("?")[0].split("#")[0].split("/").pop();
      var e = entryFor(name);
      if (!e || e.status !== "wip") continue;
      if (!a.querySelector(".sb-wip-badge")) {
        var b = document.createElement("span");
        b.className = "sb-wip-badge";
        b.textContent = badgeText(e.badge);
        a.appendChild(b);
      }
      if (locked) {
        a.setAttribute("data-sb-wip-locked", "1");
        a.setAttribute("aria-disabled", "true");
        a.addEventListener("click", function (ev) { ev.preventDefault(); });
      }
    }
  }

  function watchClicks() {
    document.addEventListener("click", function (ev) {
      var a = ev.target && ev.target.closest ? ev.target.closest("a[href]") : null;
      if (!a) return;
      var name = (a.getAttribute("href") || "").split("?")[0].split("#")[0].split("/").pop();
      var e = entryFor(name);
      if (!e || e.status !== "wip" || isUnlocked()) return;
      ev.preventDefault();
      ev.stopPropagation();
      var old = document.getElementById("sb-gate-toast");
      if (old) old.remove();
      var t = document.createElement("div");
      t.id = "sb-gate-toast";
      t.textContent = badgeText(e.badge) + " — لسه بتتبني";
      t.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);bottom:24px;z-index:2147483001;background:#0a1220;border:1px solid #1d2f4a;color:#e8f2ff;font:700 13px/1.4 Cairo,system-ui,sans-serif;padding:12px 18px;border-radius:12px";
      document.body.appendChild(t);
      setTimeout(function () { if (t.parentNode) t.remove(); }, 2600);
    }, true);
  }

  function boot() {
    addStyle();
    watchClicks();
    var name = pageName();
    var entry = entryFor(name);
    var selfWip = !!(entry && entry.status === "wip");

    if (selfWip) {
      var meta = document.createElement("meta");
      meta.name = "robots";
      meta.content = "noindex,nofollow";
      document.head.appendChild(meta);
    }

    if (isUnlocked()) {
      if (selfWip) addRibbon(entry);
      badgeLinks(false);
      sweep(false);
      return;
    }

    var tok = tokenFromUrl();
    if (tok) {
      sha256(tok).then(function (h) {
        if (h && h === TOKEN_HASH) {
          unlock();
          stripToken();
          if (selfWip) addRibbon(entry);
          badgeLinks(false);
        } else {
          if (selfWip) showVeil(entry);
          badgeLinks(true);
        }
      });
      return;
    }

    if (selfWip) showVeil(entry);
    badgeLinks(true);
    sweep(true);
  }

  /* links are often written into the page after it loads (the library fills its
     cards from data), so keep checking for a little while */
  function sweep(locked) {
    var n = 0;
    var t = setInterval(function () {
      badgeLinks(locked);
      if (++n >= 12) clearInterval(t);
    }, 1200);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();

  window.SB_GATE = {
    entry: function (name) { return entryFor(name || pageName()); },
    unlocked: isUnlocked,
    lock: function () { lockAgain(); location.reload(); },
    badgeText: badgeText
  };
})();
