/* SB — visitor counter, site side.
   One hit per browser per day, then the number is read back and shown where the
   page asks for it: <span data-sb-visits>0</span>. Nothing here fakes a number:
   if the API is unreachable the element keeps whatever it already shows. */
(function () {
  var API = "https://sb-leaderboard.alimorsy01208301149.workers.dev";
  var DAY = "sb.visit.day";      // localStorage: last day this browser was counted
  var SID = "sb.visit.sid";      // localStorage: stable id for this browser
  var CACHE = "sb.visit.cache";  // localStorage: {t, total} for 5 minutes

  // never count harness runs or a page that opts out
  if (/[?&]sb-test=1/.test(location.search)) return;
  if (document.documentElement.hasAttribute("data-no-visits")) return;

  function today() {
    var d = new Date();
    return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
  }

  function sid() {
    var s = null;
    try { s = localStorage.getItem(SID); } catch (e) {}
    if (!s) {
      s = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
      try { localStorage.setItem(SID, s); } catch (e) {}
    }
    return s;
  }

  function sendHit() {
    var day = today();
    try { if (localStorage.getItem(DAY) === day) return; } catch (e) {}
    var ref = "";
    try { ref = document.referrer ? new URL(document.referrer).hostname : ""; } catch (e) {}
    fetch(API + "/api/hit", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sid: sid(), path: location.pathname, ref: ref }),
      keepalive: true
    }).then(function (r) {
      if (!r.ok) return;
      try { localStorage.setItem(DAY, day); localStorage.removeItem(CACHE); } catch (e) {}
      // this visitor's own visit just landed: show the number that includes it
      loadTotal();
    }).catch(function () {});
  }

  function fmt(n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  var lastTotal = null;

  function paint(total) {
    lastTotal = total;
    var els = document.querySelectorAll("[data-sb-visits]");
    for (var i = 0; i < els.length; i++) els[i].textContent = fmt(total);
    return els.length;
  }

  // the footer is built by the page's own script, so the element can appear
  // after this file runs: keep trying briefly, and stop once it is filled
  function paintWhenReady(total) {
    lastTotal = total;
    if (paint(total)) return;
    var tries = 0;
    var t = setInterval(function () {
      tries++;
      if (paint(lastTotal) || tries > 20) clearInterval(t);
    }, 250);
  }

  function loadTotal() {
    var cached = null;
    try { cached = JSON.parse(localStorage.getItem(CACHE) || "null"); } catch (e) {}
    if (cached && cached.total != null) paintWhenReady(cached.total);
    if (cached && Date.now() - cached.t < 300000) return;
    fetch(API + "/api/visits", { cache: "no-store" })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d || typeof d.total !== "number") return;
        paintWhenReady(d.total);
        try { localStorage.setItem(CACHE, JSON.stringify({ t: Date.now(), total: d.total })); } catch (e) {}
      }).catch(function () {});
  }

  function boot() { sendHit(); loadTotal(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
