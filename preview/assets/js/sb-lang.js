/* SB — one language switch for the whole site.
   Arabic is the default; a saved choice wins. Everything else reads from
   data/i18n.js, and episodes carry their own `en` block in data/episodes.js. */
(function () {
  "use strict";
  var D = window.SB_I18N || { ar: {}, en: {} };
  var KEY = "sb.lang";
  function saved() {
    try { var v = localStorage.getItem(KEY); return v === "ar" || v === "en" ? v : null; } catch (e) { return null; }
  }
  var L = { lang: saved() || "ar" };

  function dig(obj, parts) {
    var cur = obj;
    for (var i = 0; i < parts.length && cur != null; i++) cur = cur[parts[i]];
    return cur;
  }
  L.t = function (key, lang) {
    var parts = String(key).split(".");
    var v = dig(D[lang || L.lang] || {}, parts);
    if (v === undefined || v === null) v = dig(D.ar || {}, parts);
    return v === undefined || v === null ? key : v;
  };
  /* a data record with an optional `en` twin: en.title falls back to title */
  L.field = function (obj, name, lang) {
    if (!obj) return "";
    var l = lang || L.lang;
    if (l === "en") {
      if (obj.en && obj.en[name] != null) return obj.en[name];
      if (obj[name + "En"] != null) return obj[name + "En"];
    }
    return obj[name] == null ? "" : obj[name];
  };
  /* arrays of objects (facts, timeline, watchFor) get the same treatment */
  L.list = function (obj, name, lang) {
    if (!obj) return [];
    var l = lang || L.lang;
    if (l === "en" && obj.en && obj.en[name]) return obj.en[name];
    return obj[name] || [];
  };

  L.apply = function () {
    var d = D[L.lang] || {};
    var html = document.documentElement;
    html.lang = d.htmlLang || L.lang;
    html.dir = d.dir || (L.lang === "ar" ? "rtl" : "ltr");
    if (document.body) document.body.setAttribute("data-lang", L.lang);
    var nodes = document.querySelectorAll("[data-i18n]");
    for (var i = 0; i < nodes.length; i++) {
      var k = nodes[i].getAttribute("data-i18n");
      var attr = nodes[i].getAttribute("data-i18n-attr");
      var val = L.t(k);
      if (attr) nodes[i].setAttribute(attr, val); else nodes[i].textContent = val;
    }
    var btns = document.querySelectorAll("[data-lang-switch]");
    for (var b = 0; b < btns.length; b++) {
      btns[b].textContent = L.t("chrome.switch");
      btns[b].setAttribute("aria-label", L.t("chrome.switchLabel"));
    }
    if (document.body && document.body.getAttribute("data-title")) {
      document.title = L.t(document.body.getAttribute("data-title"));
    }
  };
  L.set = function (lang, quiet) {
    if (lang !== "ar" && lang !== "en") return;
    L.lang = lang;
    try { localStorage.setItem(KEY, lang); } catch (e) {}
    L.apply();
    if (!quiet) document.dispatchEvent(new CustomEvent("sb:lang", { detail: { lang: lang } }));
  };
  L.toggle = function () { L.set(L.lang === "ar" ? "en" : "ar"); };

  /* the switch lives in the header on every page, and in the game's settings */
  document.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target.closest("[data-lang-switch]") : null;
    if (t) { e.preventDefault(); L.toggle(); }
  }, true);
  document.addEventListener("pointerdown", function (e) {
    var t = e.target && e.target.closest ? e.target.closest("[data-lang-switch]") : null;
    if (t) { e.preventDefault(); }
  }, true);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { L.apply(); });
  else L.apply();
  window.SB_LANG = L;
})();
