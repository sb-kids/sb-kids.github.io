/* SB — language: one switch for the whole site.
   Saved choice wins, otherwise the browser language decides, Arabic by default. */
(function () {
  "use strict";
  var D = window.SB_I18N || { ar: {}, en: {} };
  var KEY = "sb.lang";
  function pick() {
    var saved = null;
    try { saved = localStorage.getItem(KEY); } catch (e) {}
    if (saved === "ar" || saved === "en") return saved;
    var nav = (navigator.language || "ar").toLowerCase();
    return nav.indexOf("ar") === 0 ? "ar" : "en";
  }
  var L = { lang: pick() };
  L.t = function (key) {
    var parts = String(key).split("."), cur = D[L.lang];
    for (var i = 0; i < parts.length && cur; i++) cur = cur[parts[i]];
    if (cur === undefined) { cur = D.ar; for (var j = 0; j < parts.length && cur; j++) cur = cur[parts[j]]; }
    return cur === undefined ? key : cur;
  };
  L.apply = function () {
    var d = D[L.lang] || {};
    document.documentElement.lang = L.lang;
    document.documentElement.dir = d.dir || "rtl";
    document.body.setAttribute("data-lang", L.lang);
    var nodes = document.querySelectorAll("[data-i18n]");
    for (var i = 0; i < nodes.length; i++) {
      var k = nodes[i].getAttribute("data-i18n");
      var attr = nodes[i].getAttribute("data-i18n-attr");
      var val = L.t(k);
      if (attr) nodes[i].setAttribute(attr, val); else nodes[i].textContent = val;
    }
    var btns = document.querySelectorAll("[data-lang-switch]");
    for (var b = 0; b < btns.length; b++) btns[b].textContent = L.t("switch");
  };
  L.set = function (lang) {
    if (lang !== "ar" && lang !== "en") return;
    L.lang = lang;
    try { localStorage.setItem(KEY, lang); } catch (e) {}
    L.apply();
    if (window.SB_APP && window.SB_APP.remount) window.SB_APP.remount();
    document.dispatchEvent(new CustomEvent("sb:lang", { detail: { lang: lang } }));
  };
  L.toggle = function () { L.set(L.lang === "ar" ? "en" : "ar"); };
  window.SB_LANG = L;
  if (document.body) L.apply();
  else document.addEventListener("DOMContentLoaded", L.apply);
})();
