/* SB — leaderboard client.
   One read when the game boots, one read when the result card opens, one submit
   when a run ends. No polling, no error message ever shown to a player: if the
   endpoint fails we keep the last board we had, or hide the panel. */
(function () {
  "use strict";
  var BASE = "https://sb-leaderboard.alimorsy01208301149.workers.dev";
  var EP = "bennu";
  var NAME_KEY = "sb.lb.name";
  var LB = { board: null, note: "", sort: "asc", lastError: null, submitted: 0 };

  function name() {
    try { return localStorage.getItem(NAME_KEY) || "زينو"; } catch (e) { return "زينو"; }
  }
  function setName(n) {
    n = String(n || "").trim().slice(0, 16) || "زينو";
    try { localStorage.setItem(NAME_KEY, n); } catch (e) {}
    return n;
  }
  function clean(rows) {
    if (!rows || !rows.length) return [];
    return rows.map(function (r) {
      return { rank: r.rank, name: String(r.name || "").slice(0, 16), score: r.score, at: r.at };
    });
  }
  function apply(data) {
    if (!data || !data.ok || !Array.isArray(data.board)) return false;
    LB.board = clean(data.board);
    LB.note = data.note || "";
    LB.sort = data.sort || "asc";
    LB.lastError = null;
    document.dispatchEvent(new CustomEvent("sb:board", { detail: { board: LB.board, note: LB.note } }));
    return true;
  }
  LB.read = function (limit) {
    if (!window.fetch) return Promise.resolve(null);
    return fetch(BASE + "/api/scores?ep=" + encodeURIComponent(EP) + "&limit=" + (limit || 20), { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("http " + r.status); return r.json(); })
      .then(function (d) { apply(d); return LB.board; })
      .catch(function (e) { LB.lastError = String(e && e.message || e); return LB.board; });
  };
  LB.submit = function (payload) {
    if (!window.fetch) return Promise.resolve(null);
    var body = {
      ep: EP,
      name: setName(payload && payload.name ? payload.name : name()),
      score: Math.max(0, Math.min(999999, Math.round((payload && payload.score) || 0)))
    };
    LB.submitted++;
    return fetch(BASE + "/api/scores", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    })
      .then(function (r) { if (!r.ok) throw new Error("http " + r.status); return r.json(); })
      .then(function (d) { apply(d); return LB.board; })
      .catch(function (e) { LB.lastError = String(e && e.message || e); return LB.board; });
  };
  /* one renderer for every board on the page: the result card and the home panel */
  LB.render = function () {
    var hosts = document.querySelectorAll("[data-board]");
    for (var i = 0; i < hosts.length; i++) {
      var host = hosts[i], rows = LB.board;
      if (!rows || !rows.length) {
        host.innerHTML = "";
        var wrap = host.closest ? host.closest("[data-board-wrap]") : null;
        if (wrap) wrap.hidden = !!(LB.board && !LB.board.length);
        continue;
      }
      var wrap2 = host.closest ? host.closest("[data-board-wrap]") : null;
      if (wrap2) wrap2.hidden = false;
      host.innerHTML = rows.slice(0, 10).map(function (r) {
        var me = r.name === name();
        return '<li class="' + (me ? "is-me" : "") + '"><span class="r">' + r.rank + '</span><span class="n">' +
          String(r.name).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }) +
          "</span><b>" + r.score + "</b></li>";
      }).join("");
    }
  };
  document.addEventListener("sb:board", function () { LB.render(); });
  document.addEventListener("sb:lang", function () { LB.render(); });
  function boot() {
    LB.render();
    /* the home panel reads once on load; the game reads on its own boot */
    if (!window.SB_GAME && document.querySelector("[data-board]")) LB.read(10);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
  LB.name = name;
  LB.setName = setName;
  LB.state = LB;
  window.SB_LEADERBOARD = LB;
})();
