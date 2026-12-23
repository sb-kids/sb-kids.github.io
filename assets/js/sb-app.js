/* SB — shared UI + page renderers. Plain JS, no build step.
   Everything on the site is driven by data/episodes.js: no page hardcodes a
   topic, an episode or a category. */
(function () {
  "use strict";
  var DATA = window.SB_DATA || { site: {}, episodes: [] };
  var EPISODES = DATA.episodes || [];
  var SITE = DATA.site || {};
  var L = window.SB_LANG || { lang: "ar", t: function (k) { return k; }, field: function (o, n) { return o ? (o[n] == null ? "" : o[n]) : ""; }, list: function (o, n) { return (o && o[n]) || []; } };
  function T(k) { return L.t(k); }
  var SUB_URL = "https://www.tiktok.com/@sb23132";
  var SUB_MARK = '<svg class="sub-mark" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M16.6 5.8a5.2 5.2 0 0 1-1.2-3.3h-3.1v12.2a2.6 2.6 0 1 1-2.6-2.6c.3 0 .5 0 .8.1V9.1a5.7 5.7 0 1 0 4.9 5.6V8.9a8.2 8.2 0 0 0 4.4 1.3V7.1a5 5 0 0 1-3.2-1.3z" fill="currentColor"/></svg>';
  function F(o, n) { return L.field(o, n); }
  function LST(o, n) { return L.list(o, n); }

  function qs(sel, root) { return (root || document).querySelector(sel); }
  function qsa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function byId(id) {
    for (var i = 0; i < EPISODES.length; i++) if (EPISODES[i].id === id) return EPISODES[i];
    return null;
  }
  function param(name) { return new URLSearchParams(location.search).get(name); }
  function published() {
    return EPISODES.filter(function (e) { return e.status === "published" || !e.status; });
  }
  function featured() {
    var list = published();
    for (var i = 0; i < list.length; i++) if (list[i].featured) return list[i];
    return list[0] || EPISODES[0] || null;
  }
  function withExperience() {
    return EPISODES.filter(function (e) { return !!e.experience; });
  }

  /* Generated cover for any episode without a cover image: no broken cards,
     no build step, and the number stays visible. */
  function placeholderCover(ep) {
    var num = String(ep.number || 0).padStart(2, "0");
    var label = esc(ep.categoryLabel || "SB");
    var svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" width="800" height="500">' +
      '<defs><radialGradient id="b" cx="28%" cy="18%" r="95%">' +
      '<stop offset="0" stop-color="#152546"/><stop offset="0.55" stop-color="#080f22"/><stop offset="1" stop-color="#02030a"/>' +
      '</radialGradient><linearGradient id="n" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#2a3f63"/><stop offset="1" stop-color="#0b1430"/></linearGradient></defs>' +
      '<rect width="800" height="500" fill="url(#b)"/>' +
      '<circle cx="590" cy="200" r="128" fill="none" stroke="#4be3d3" stroke-width="1.2" opacity="0.35"/>' +
      '<circle cx="590" cy="200" r="170" fill="none" stroke="#d9b26a" stroke-width="0.8" opacity="0.18"/>' +
      '<text x="56" y="300" font-family="Helvetica,Arial,sans-serif" font-size="210" font-weight="bold" fill="url(#n)" stroke="#d9b26a" stroke-opacity="0.28" stroke-width="1.6">' + num + '</text>' +
      '<text x="60" y="352" font-family="Helvetica,Arial,sans-serif" font-size="17" letter-spacing="6" fill="#d9b26a" opacity="0.9">EPISODE ' + num + '</text>' +
      '<text x="60" y="392" font-family="Helvetica,Arial,sans-serif" font-size="18" fill="#8fa6bb">' + label + '</text>' +
      '<rect x="60" y="418" width="120" height="2" fill="#4be3d3" opacity="0.5"/></svg>';
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }
  function coverOf(ep) {
    if (ep && ep.cover) {
      var en = document.documentElement.lang === "en";
      if (ep.cover.indexOf("bennu-game-card.png") !== -1 && en) return "assets/covers/bennu-game-card-en.png";
      return ep.cover;
    }
    return placeholderCover(ep || {});
  }

  /* Typographic cover for the shared surfaces: no topic imagery, works for
     any episode, any category. */
  function typeCoverHTML(ep) {
    return '<span class="tc-num">' + String(ep.number || 0).padStart(2, "0") + "</span>" +
      '<span class="tc-cat">' + esc(ep.categoryLabel || "SB") + "</span>" +
      '<span class="tc-title">' + esc(ep.title || "") + "</span>" +
      '<span class="tc-rule"></span>';
  }

  /* ---------------- header / footer ---------------- */
  function navItems() {
    return [
      { href: "index.html", label: T("nav.home"), key: "home" },
      { href: "episodes.html", label: T("nav.episodes"), key: "episodes" },
      { href: "index.html#about", label: T("nav.about"), key: "about" }
    ];
  }

  function mountChrome(active) {
    var NAV = navItems();
    var expList = withExperience();
    var expHref = expList.length ? expList[0].experience : null;

    var host = qs("#site-header");
    if (host) {
      var links = NAV.map(function (n) {
        return '<a href="' + n.href + '" class="' + (n.key === active ? "is-active" : "") + '">' + n.label + "</a>";
      }).join("");
      if (active === "experience") links += '<a href="episodes.html" class="is-active">' + esc(T("nav.experiences")) + "</a>";
      var cta = expHref ? '<a class="nav-cta" href="' + esc(expHref) + '">' + esc(T("chrome.cta")) + "</a>" : "";
      var mcta = expHref ? '<a class="nav-cta" href="' + esc(expHref) + '" style="margin-top:10px;display:block;text-align:center">' + esc(T("chrome.cta")) + "</a>" : "";

      host.className = "site-header";
      host.innerHTML =
        '<div class="wrap header-inner">' +
          '<a class="brand" href="index.html" aria-label="SB">' +
            '<span class="brand-mark">SB</span>' +
            '<span class="brand-text"><span>' + esc(T("chrome.brand")) + "</span></span>" +
          "</a>" +
          '<nav class="nav">' + links + "</nav>" + cta +
          '<a class="sub-btn" href="' + SUB_URL + '" target="_blank" rel="noopener noreferrer" aria-label="' + esc(T("chrome.subscribeLabel")) + '">' +
            SUB_MARK +
            '<span class="sub-label"><span class="sub-long">' + esc(T("chrome.subscribe")) + '</span><span class="sub-short">' + esc(T("chrome.subscribeShort")) + "</span></span>" +
          "</a>" +
          '<button class="lang-switch" type="button" data-lang-switch>' + esc(T("chrome.switch")) + "</button>" +
          '<button class="burger" aria-label="' + esc(T("chrome.menu")) + '" aria-expanded="false"><span></span></button>' +
        "</div>" +
        '<nav class="mobile-nav" id="mobile-nav">' +
          '<div class="mnav-head"><button type="button" class="mnav-close" aria-label="اقفل القائمة">✕</button></div>' +
          links + mcta + "</nav>";

      var burger = qs(".burger", host);
      var mnav = qs("#mobile-nav", host);
      function setMenu(open) {
        mnav.classList.toggle("open", open);
        burger.setAttribute("aria-expanded", open ? "true" : "false");
      }
      burger.addEventListener("click", function () { setMenu(!mnav.classList.contains("open")); });
      var mclose = qs(".mnav-close", mnav);
      if (mclose) mclose.addEventListener("click", function () { setMenu(false); burger.focus(); });
      qsa("a", mnav).forEach(function (a) {
        a.addEventListener("click", function () { setMenu(false); });
      });
      document.addEventListener("keydown", function (e) {
        if (e.key === "Escape" && mnav.classList.contains("open")) setMenu(false);
      });

      var onScroll = function () { host.classList.toggle("is-stuck", window.scrollY > 24); };
      onScroll();
      window.addEventListener("scroll", onScroll, { passive: true });
    }

    var fhost = qs("#site-footer");
    if (fhost) {
      var epLinks = published().slice(0, 4).map(function (e) {
        return '<li><a href="episode.html?ep=' + encodeURIComponent(e.id) + '">EP ' +
          String(e.number).padStart(2, "0") + " · " + esc(F(e, "title")) + "</a></li>";
      }).join("");
      fhost.className = "site-footer";
      fhost.innerHTML =
        '<div class="wrap">' +
          '<div class="footer-grid">' +
            "<div>" +
              '<a class="brand" href="index.html"><span class="brand-mark">SB</span>' +
              '<span class="brand-text"><span>' + esc(T("chrome.brand")) + "</span></span></a>" +
              "<p>" + esc(F(SITE, "tagline")) + " — " + esc(T("footer.tagline")) + "</p>" +
            "</div>" +
            "<div><h5>" + esc(T("footer.site")) + "</h5><ul>" +
              '<li><a href="index.html">' + esc(T("footer.home")) + "</a></li>" +
              '<li><a href="episodes.html">' + esc(T("footer.library")) + "</a></li>" +
              '<li><a href="index.html#about">' + esc(T("footer.about")) + "</a></li>" +
              '<li><a href="references.html">' + esc(T("refs.title")) + "</a></li>" +
            "</ul></div>" +
            "<div><h5>" + esc(T("footer.episodes")) + "</h5><ul>" + (epLinks || "<li>—</li>") + "</ul></div>" +
          "</div>" +
          '<div class="footer-bottom"><span>© ' + new Date().getFullYear() + " " + esc(T("footer.rights")) + "</span>" +
          '<span class="footer-visits">' + esc(T("footer.visits")) + " <b data-sb-visits>—</b></span>" +
          "<span>" + esc(T("footer.sourcesNote")) + "</span></div>" +
        "</div>";
    }
  }

  /* ---------------- episode card ---------------- */
  function card(ep) {
    var soon = ep.status !== "published" && ep.status !== undefined;
    var a = document.createElement("a");
    a.className = "card-ep" + (soon ? " is-soon" : "");
    a.href = soon ? "episodes.html" : "episode.html?ep=" + encodeURIComponent(ep.id);
    a.innerHTML =
      '<div class="cover">' +
        '<img src="' + esc(coverOf(ep)) + '" alt="' + esc(F(ep, "title")) + '" loading="lazy">' +
        '<span class="num">EP ' + String(ep.number).padStart(2, "0") + "</span>" +
        (soon ? '<span class="soon-flag">' + esc(T("card.soon")) + "</span>" : "") +
      "</div>" +
      '<div class="body">' +
        "<h3>" + esc(F(ep, "title")) + "</h3>" +
        "<p>" + esc(F(ep, "short")) + "</p>" +
        '<div class="row"><span class="chip ' + (soon ? "soon" : "") + '">' + esc(F(ep, "categoryLabel")) + "</span>" +
        "<span>" + (soon ? esc(T("card.soon")) : (F(ep, "duration") ? esc(F(ep, "duration")) + " · " : "") + esc(T("card.watch"))) + "</span></div>" +
      "</div>";
    return a;
  }
  function renderGrid(host, list) {
    host.innerHTML = "";
    list.forEach(function (ep) { host.appendChild(card(ep)); });
  }

  /* ---------------- reveal + stars ---------------- */
  function observeReveals() {
    var items = qsa(".reveal");
    if (!("IntersectionObserver" in window)) {
      items.forEach(function (n) { n.classList.add("in"); });
      return;
    }
    var fired = false;
    var io = new IntersectionObserver(function (entries) {
      fired = true;
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    items.forEach(function (n) { io.observe(n); });
    /* if the observer never delivers (old browser, headless, no frames),
       reveal everything so nothing stays invisible */
    setTimeout(function () {
      if (!fired) items.forEach(function (n) { n.classList.add("in"); });
    }, 1200);
  }

  function starfield() {
    var c = qs("#stars");
    if (!c) return;
    var ctx = c.getContext("2d");
    var stars = [], w = 0, h = 0, dpr = Math.min(window.devicePixelRatio || 1, 2);
    function size() {
      var r = c.getBoundingClientRect();
      w = r.width; h = r.height;
      c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      stars = [];
      var n = Math.round((w * h) / 9000);
      for (var i = 0; i < n; i++) {
        stars.push({ x: Math.random() * w, y: Math.random() * h, r: Math.random() * 1.3 + 0.25, a: Math.random(), s: Math.random() * 0.02 + 0.004 });
      }
    }
    function draw() {
      ctx.clearRect(0, 0, w, h);
      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        s.a += s.s; if (s.a > 1 || s.a < 0.15) s.s *= -1;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(210,240,255," + Math.max(0.12, Math.min(0.85, s.a)) + ")";
        ctx.fill();
      }
      requestAnimationFrame(draw);
    }
    size();
    window.addEventListener("resize", size);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) draw();
  }

  function setupReadMore(el) {
    if (!el) return;
    el.classList.add("clamp");
    requestAnimationFrame(function () {
      if (el.scrollHeight <= el.clientHeight + 8) { el.classList.remove("clamp"); return; }
      var b = document.createElement("button");
      b.type = "button";
      b.className = "read-more";
      b.textContent = T("readMore.more");
      b.addEventListener("click", function () {
        var clamped = el.classList.toggle("clamp");
        b.textContent = clamped ? T("readMore.more") : T("readMore.less");
      });
      el.parentNode.insertBefore(b, el.nextSibling);
    });
  }

  /* ---------------- page: home ---------------- */
  function pageHome() {
    var hero = qs("#hero-line");
    if (hero) {
      var line = esc(F(SITE, "heroLine"));
      hero.innerHTML = L.lang === "ar" ? line.replace("تقدر تدخله", "<em>تقدر تدخله</em>") : line;
    }
    var lead = qs("#hero-lead"); if (lead) lead.textContent = F(SITE, "heroLead");

    var pillars = qs("#pillars");
    if (pillars) {
      pillars.innerHTML = (SITE.pillars || []).map(function (p) {
        return '<div class="pillar reveal"><span class="ic">' + p.icon + "</span><b>" + esc(F(p, "title")) + "</b><span>" + esc(F(p, "text")) + "</span></div>";
      }).join("");
    }

    var feat = featured();


    var expList = withExperience();
    var heroExp = qs("#hero-experience");
    if (heroExp) {
      if (expList.length) heroExp.href = expList[0].experience;
      else heroExp.style.display = "none";
    }

    var stats = qs("#hero-stats");
    if (stats) {
      var cats = {};
      EPISODES.forEach(function (e) { var c = F(e, "categoryLabel"); if (c) cats[c] = 1; });
      /* the visible pillars are the site's channels; fall back to episode categories */
      var channels = (SITE.pillars && SITE.pillars.length) || Object.keys(cats).length;
      var computed = [
        { value: String(published().length), label: T("home.stats.episodes") },
        { value: String(expList.length), label: T("home.stats.experiences") },
        { value: String(channels), label: channels === 1 ? T("home.stats.channel") : T("home.stats.channels") }
      ];
      stats.innerHTML = computed.map(function (s) {
        return "<div><b>" + esc(s.value) + "</b><span>" + esc(s.label) + "</span></div>";
      }).join("");
    }

    if (feat) {
      qsa("[data-featured-title]").forEach(function (n) { n.textContent = F(feat, "title"); });
      qsa("[data-featured-link]").forEach(function (n) { n.href = "episode.html?ep=" + encodeURIComponent(feat.id); });
      var fv = qs("#featured-visual"); if (fv) fv.innerHTML = typeCoverHTML(feat);
      var feyebrow = qs("#featured-eyebrow");
      if (feyebrow) feyebrow.textContent = T("home.episodeN") + " " + String(feat.number).padStart(2, "0") + " · " + F(feat, "categoryLabel");
      var flead = qs("#featured-lead"); if (flead) flead.textContent = F(feat, "summary") || F(feat, "short");
      var fpoints = qs("#featured-points");
      if (fpoints) {
        fpoints.innerHTML = LST(feat, "facts").slice(0, 3).map(function (f) {
          return "<li><strong style=\"color:#eaf3fa\">" + esc(f.value) + "</strong> — " + esc(f.label) + "</li>";
        }).join("");
      }
      var fcta = qs("#featured-experience");
      if (fcta) {
        if (feat.experience) fcta.href = feat.experience;
        else fcta.style.display = "none";
      }
    }

    /* experience teaser only when at least one episode has one */
    var expSection = qs("#experience-section");
    if (expSection) {
      if (!expList.length) {
        expSection.hidden = true;
      } else {
        expSection.hidden = false;
        var ex = expList[0];
        var t = qs("#experience-title"); if (t) t.textContent = T("home.expTitle") + " " + F(ex, "title").split("—")[0].trim();
        var l = qs("#experience-lead");
        if (l) l.textContent = T("home.expLead") + F(ex, "title") + ".";
        var c = qs("#experience-cta"); if (c) c.href = ex.experience;
        var xv = qs("#experience-visual"); if (xv) xv.innerHTML = typeCoverHTML(ex);
      }
    }

    var grid = qs("#home-episodes");
    if (grid) renderGrid(grid, EPISODES.slice(0, 4));
  }

  /* ---------------- page: episodes ---------------- */
  function pageEpisodes() {
    var grid = qs("#all-episodes");
    if (!grid) return;
    renderGrid(grid, EPISODES);

    /* categories come from the data, so a new category appears by typing it */
    var cats = [];
    EPISODES.forEach(function (e) { var c = F(e, "categoryLabel"); if (c && cats.indexOf(c) < 0) cats.push(c); });
    var bar = qs("#filters");
    if (bar) {
      bar.innerHTML = '<button class="is-on" data-cat="*">' + esc(T("episodes.all")) + "</button>" +
        cats.map(function (c) { return '<button data-cat="' + esc(c) + '">' + esc(c) + "</button>"; }).join("");
      qsa("button", bar).forEach(function (b) {
        b.addEventListener("click", function () {
          qsa("button", bar).forEach(function (x) { x.classList.remove("is-on"); });
          b.classList.add("is-on");
          var c = b.getAttribute("data-cat");
          renderGrid(grid, c === "*" ? EPISODES : EPISODES.filter(function (e) { return F(e, "categoryLabel") === c; }));
        });
      });
    }
  }

  /* ---------------- page: single episode ---------------- */
  function pageEpisode() {
    var id = param("ep") || (published()[0] && published()[0].id) || (EPISODES[0] && EPISODES[0].id);
    var ep = byId(id) || EPISODES[0];
    if (!ep) return;
    document.title = F(ep, "title") + " — SB";

    var set = function (sel, val, prop) {
      qsa(sel).forEach(function (n) {
        if (prop === "html") n.innerHTML = val;
        else if (prop === "src") n.src = val;
        else n.textContent = val;
      });
    };
    set("[data-ep-number]", "EP " + String(ep.number).padStart(2, "0"));
    set("[data-ep-title]", F(ep, "title"));
    set("[data-ep-sub]", F(ep, "summary") || F(ep, "short"));
    var subEn = qs("[data-ep-subtitle]");
    if (subEn) {
      var subEnText = F(ep, "subtitleEn");
      subEn.textContent = subEnText || "";
      subEn.hidden = !subEnText;
    }
    set("[data-ep-cat]", F(ep, "categoryLabel"));
    set("[data-ep-dur]", F(ep, "duration"));
    set("[data-ep-date]", F(ep, "published"));
    set("#ep-bg", coverOf(ep), "src");
    var eyebrow = qs("[data-ep-eyebrow]");
    if (eyebrow) eyebrow.textContent = F(ep, "overline")
      ? F(ep, "overline") + " · " + T("episode.eyebrow") + " " + String(ep.number).padStart(2, "0")
      : T("episode.eyebrow") + " " + String(ep.number).padStart(2, "0") + (F(ep, "categoryLabel") ? " · " + F(ep, "categoryLabel") : "");
    var crumb = qs("[data-ep-crumb]");
    if (crumb) crumb.textContent = F(ep, "title");
    var hero = qs(".ep-hero");
    if (hero && !ep.cover) hero.classList.add("no-cover");
    setupReadMore(qs("#ep-sub"));

    /* the experience CTA exists only for episodes that actually have one */
    var cta = qs("#ep-experience");
    if (cta) {
      if (ep.experience) {
        cta.href = ep.experience;
        cta.style.display = "";
      } else {
        /* no experience yet: keep the slot visible and say so plainly */
        cta.removeAttribute("href");
        cta.classList.add("is-soon");
        cta.setAttribute("aria-disabled", "true");
        cta.textContent = T("episode.expSoon");
        cta.style.display = "";
        var note = qs("#ep-experience-note");
        if (!note) {
          note = document.createElement("p");
          note.id = "ep-experience-note";
          note.className = "ep-exp-note";
          cta.parentNode.insertBefore(note, cta.nextSibling);
        }
        note.textContent = F(ep, "experienceNote") || T("episode.expSoonNote");
      }
      if (ep.tiktok && !qs("#ep-tiktok")) {
        var tl = document.createElement("a");
        tl.id = "ep-tiktok";
        tl.className = "btn btn-ghost ep-tiktok";
        tl.href = ep.tiktok;
        tl.target = "_blank";
        tl.rel = "noopener noreferrer";
        tl.textContent = T("episode.watchTT");
        cta.parentNode.insertBefore(tl, cta.nextSibling);
      }
    }

    var shell = qs("#player");
    var video = qs("#ep-video");
    var overlay = qs("#player-overlay");
    if (video) {
      video.poster = ep.poster || coverOf(ep);
      if (ep.video) video.src = ep.video;
      if (ep.vertical && ep.video && shell) shell.classList.add("is-vertical");
      if (!ep.video && shell) {
        video.style.display = "none";
        if (overlay) overlay.style.display = "none";
        shell.classList.add("no-video");
        if (ep.poster || ep.cover) shell.style.backgroundImage = 'url("' + (ep.poster || ep.cover) + '")';
        var note;
        if (ep.youtube) {
          note = document.createElement("a");
          note.className = "video-note video-yt";
          note.href = ep.youtube;
          note.target = "_blank";
          note.rel = "noopener noreferrer";
          note.textContent = T("episode.watchYT");
        } else {
          note = document.createElement("div");
          note.className = "video-note";
          note.textContent = T("episode.noVideo");
        }
        shell.appendChild(note);
      }
      if (overlay) {
        var pimg = qs("#poster-img");
        if (pimg) pimg.src = ep.poster || coverOf(ep);
        overlay.addEventListener("click", function () {
          overlay.classList.add("hide");
          var p = video.play();
          if (p && p.catch) p.catch(function () { overlay.classList.remove("hide"); });
        });
      }
      video.addEventListener("play", function () { if (overlay) overlay.classList.add("hide"); });
      video.addEventListener("ended", function () { if (overlay) overlay.classList.remove("hide"); });
      /* a local player and a channel copy can both exist: offer the channel too */
      if (ep.youtube && ep.video && shell && !qs(".video-yt")) {
        var yl = document.createElement("a");
        yl.className = "video-yt video-yt-inline";
        yl.href = ep.youtube;
        yl.target = "_blank";
        yl.rel = "noopener noreferrer";
        yl.textContent = T("episode.watchYT");
        shell.parentNode.insertBefore(yl, shell.nextSibling);
      }
    }

    var facts = qs("#ep-facts");
    if (facts) {
      facts.innerHTML = LST(ep, "facts").map(function (f) {
        return '<div class="fact"><b>' + esc(f.value) + "</b><span>" + esc(f.label) + "</span></div>";
      }).join("");
      if (!LST(ep, "facts").length) {
        facts.style.display = "none";
        var fh = facts.parentNode ? facts.parentNode.querySelector("h3") : null;
        if (fh) fh.style.display = "none";
        var fn = facts.parentNode ? facts.parentNode.querySelector("p") : null;
        if (fn && fn.getAttribute("data-i18n") === "episode.factsNote") fn.style.display = "none";
      }
    }
    var tlTitle = qs("#timeline-title");
    if (tlTitle) tlTitle.textContent = F(ep, "timelineTitle") || T("episode.timeline");
    var tl = qs("#ep-timeline");
    if (tl) {
      tl.innerHTML = LST(ep, "timeline").map(function (t) {
        return "<li><time>" + esc(t.date) + "</time><b>" + esc(t.title) + "</b><p>" + esc(t.text) + "</p></li>";
      }).join("");
      var tlCol = tl.closest(".ep-body > div");
      if (tlCol && !LST(ep, "timeline").length) tlCol.style.display = "none";
    }
    var wf = qs("#ep-watchfor");
    if (wf) {
      wf.innerHTML = LST(ep, "watchFor").map(function (w) { return "<li>" + esc(w) + "</li>"; }).join("");
      var wfSection = wf.closest("section");
      if (wfSection && !LST(ep, "watchFor").length) wfSection.style.display = "none";
    }
    var src = qs("#ep-sources");
    if (src) {
      var slist = ep.sources || [];
      src.innerHTML = slist.map(function (s) {
        var note = L.lang === "en" ? (s.noteEn || s.note || "") : (s.note || "");
        return '<li class="src"><a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.label) + "</a>" +
          (s.credit ? '<span class="src-credit">' + esc(s.credit) + "</span>" : "") +
          (note ? '<span class="src-note">' + esc(note) + "</span>" : "") + "</li>";
      }).join("");
      var caveat = qs("#ep-caveat");
      if (caveat) {
        var cavText = F(ep, "sourcesCaveat");
        caveat.textContent = cavText || "";
        caveat.hidden = !cavText;
      }
      var all = qs("#ep-sources-all");
      if (all) { all.href = "references.html"; all.hidden = !slist.length; }
    }

    var rel = qs("#ep-related");
    if (rel) {
      var others = EPISODES.filter(function (e) { return e.id !== ep.id; }).slice(0, 4);
      renderGrid(rel, others);
    }
  }

  /* ---------------- page: references ---------------- */
  function pageReferences() {
    var host = qs("#refs-episodes");
    if (host) {
      host.innerHTML = EPISODES.map(function (ep) {
        var list = ep.sources || [];
        if (!list.length) return "";
        return '<div class="ref-block">' +
          '<div class="ref-head"><span class="chip gold">EP ' + String(ep.number).padStart(2, "0") + "</span>" +
          "<h3>" + esc(F(ep, "title")) + "</h3></div>" +
          '<ul class="src-list">' + list.map(function (s) {
            var note = L.lang === "en" ? (s.noteEn || s.note || "") : (s.note || "");
            return '<li class="src"><a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.label) + "</a>" +
              (s.credit ? '<span class="src-credit">' + esc(s.credit) + "</span>" : "") +
              (note ? '<span class="src-note">' + esc(note) + "</span>" : "") + "</li>";
          }).join("") + "</ul></div>";
      }).join("");
    }
    var ch = qs("#refs-credits");
    if (ch) {
      ch.innerHTML = (SITE.credits || []).map(function (c) {
        var what = L.lang === "en" ? (c.whatEn || c.what) : c.what;
        var who = L.lang === "en" ? (c.whoEn || c.who) : c.who;
        var lic = L.lang === "en" ? (c.licenseEn || c.license) : c.license;
        return '<li class="credit"><div><b>' + esc(what) + "</b><span>" + esc(who) + "</span></div>" +
          '<a href="' + esc(c.url) + '" target="_blank" rel="noopener">' + esc(lic || T("refs.openSource")) + "</a></li>";
      }).join("");
    }
  }

  /* ---------------- boot ---------------- */
  function render() {
    var page = document.body.getAttribute("data-page") || "home";
    mountChrome(page === "episode" ? "episodes" : page);
    if (page === "home") pageHome();
    if (page === "episodes") pageEpisodes();
    if (page === "episode") pageEpisode();
    if (page === "references") pageReferences();
  }
  document.addEventListener("DOMContentLoaded", function () {
    render();
    starfield();
    observeReveals();
  });
  /* switching language re-renders every string without a reload */
  document.addEventListener("sb:lang", function () {
    L.apply();
    render();
  });

  window.SB = { data: DATA, episodes: EPISODES, byId: byId, param: param, coverOf: coverOf, qs: qs, qsa: qsa };
})();
