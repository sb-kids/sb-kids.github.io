/* SB — the site's superpower: a living mascot + a light ambient layer.
   Self-contained, no dependencies, no external art. Loaded on every page. */
(function () {
  "use strict";

  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var fine = window.matchMedia && window.matchMedia("(pointer: fine)").matches;
  var phone = window.matchMedia && window.matchMedia("(max-width: 560px)").matches;
  var page = (document.body && document.body.getAttribute("data-page")) || "home";

  var store = {
    get: function (k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
  };
  function qs(s, r) { return (r || document).querySelector(s); }

  /* ---------------- ambient layer ---------------- */
  var ambient = document.createElement("div");
  ambient.className = "sb-ambient";
  ambient.setAttribute("aria-hidden", "true");
  ambient.innerHTML =
    '<i class="sb-blob b1"></i><i class="sb-blob b2"></i><i class="sb-blob b3"></i>' +
    '<span class="sb-glow"></span>';
  document.body.appendChild(ambient);

  var glow = qs(".sb-glow", ambient);
  if (fine && !reduce && glow) {
    var gx = 0, gy = 0, ticking = false;
    document.addEventListener("pointermove", function (e) {
      gx = e.clientX; gy = e.clientY;
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        glow.style.transform = "translate3d(" + gx + "px," + gy + "px,0) translate(-50%,-50%)";
        ticking = false;
      });
    }, { passive: true });
  } else if (glow) {
    glow.style.display = "none";
  }

  /* ---------------- tap burst ---------------- */
  var burstHost = document.createElement("div");
  burstHost.className = "sb-burst";
  burstHost.setAttribute("aria-hidden", "true");
  document.body.appendChild(burstHost);

  var lastBurst = 0;
  function burst(x, y) {
    if (reduce) return;
    var now = Date.now();
    if (now - lastBurst < 140) return;
    lastBurst = now;
    var n = 9;
    for (var i = 0; i < n; i++) {
      var s = document.createElement("i");
      var a = (Math.PI * 2 * i) / n + Math.random() * 0.5;
      var d = 26 + Math.random() * 34;
      s.style.setProperty("--dx", Math.cos(a) * d + "px");
      s.style.setProperty("--dy", Math.sin(a) * d + "px");
      s.style.left = x + "px";
      s.style.top = y + "px";
      s.style.background = i % 3 === 0 ? "#f0c67a" : i % 3 === 1 ? "#5ce6d6" : "#8fd0ff";
      burstHost.appendChild(s);
      (function (el) { window.setTimeout(function () { el.remove(); }, 720); })(s);
    }
  }

  /* ---------------- mascot ---------------- */
  /* One line per page, and only where it says something the page itself does not.
     The episode library and the lab already explain themselves, so Zeno stands
     there quietly instead of repeating them. */
  var TIPS = {
    home: "أنا زينو، مساعد الموقع. اضغط عليّ لو احتجت حاجة."
  };

  /* ---------------- the character rig ----------------
     All of the character's art lives here, in one string. The animation layer
     never draws anything: it only moves these class hooks, so the drawing can be
     redrawn or replaced (new proportions, new reference) without touching a single
     keyframe. A new rig only has to keep the hooks and the 100x100 box:
       .sb-body-g              whole body   (sway, squash, lean)
       .sb-g-head              head         (nods, tilts)
       .sb-eyes                eyes         (blink)
       .sb-spark               the gold star
       .sb-arm-l / .sb-arm-r   shoulders
       .sb-fore-l / .sb-fore-r elbows
       .sb-leg-l / .sb-leg-r   hips
       .sb-shin-l / .sb-shin-r knees
       .sb-wear-<slot>         empty groups an outfit fills (behind, front, ...)
       .sb-shadow              ground shadow */
  var RIG = {
    viewBox: "0 0 100 124",
    markup:
        '<defs><linearGradient id="sbSkin" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="#8fe0fb"/>' +
        '<stop offset="1" stop-color="#3aa6dd"/></linearGradient>' +
        '<linearGradient id="sbHood" x1="0" y1="0" x2=".2" y2="1"><stop offset="0" stop-color="#ffffff"/>' +
        '<stop offset="1" stop-color="#e9f2fa"/></linearGradient></defs>' +
        '<ellipse class="sb-shadow" cx="50" cy="119" rx="20" ry="3.8" fill="#000" opacity=".3"/><g class="sb-body-g">' +
        '<g class="sb-wear-behind"></g><g class="sb-leg sb-leg-l">' +
        '<path class="sb-limb" d="M44.2 78 L44.2 94.0" stroke="#182742" stroke-width="12"/>' +
        '<path class="sb-stripe" d="M39.800000000000004 80 L39.800000000000004 94.0" stroke="#4a9bd8" stroke-width="1.6' +
        '"/><g class="sb-shin sb-shin-l">' +
        '<path class="sb-limb" d="M44.2 94.0 L44.2 106.0" stroke="#182742" stroke-width="10.6"/><g class="sb-shoe">' +
        '<rect x="30.6" y="103.4" width="19" height="12.4" rx="5.4" fill="#f6faff" stroke="#2f6ba8" stroke-width="1.1"/' +
        '><rect x="31.400000000000002" y="110.80000000000001" width="17.4" height="4.2" rx="2.1" fill="#2f6ba8"/>' +
        '<rect x="33.0" y="105.4" width="7" height="2.2" rx="1.1" fill="#7fe6ff"/></g><g class="sb-wear-shin-l"></g>' +
        '</g><g class="sb-wear-leg-l"></g></g><g class="sb-leg sb-leg-r">' +
        '<path class="sb-limb" d="M55.8 78 L55.8 94.0" stroke="#182742" stroke-width="12"/>' +
        '<path class="sb-stripe" d="M60.199999999999996 80 L60.199999999999996 94.0" stroke="#4a9bd8" stroke-width="1.6' +
        '"/><g class="sb-shin sb-shin-r">' +
        '<path class="sb-limb" d="M55.8 94.0 L55.8 106.0" stroke="#182742" stroke-width="10.6"/><g class="sb-shoe">' +
        '<rect x="50.4" y="103.4" width="19" height="12.4" rx="5.4" fill="#f6faff" stroke="#2f6ba8" stroke-width="1.1"/' +
        '><rect x="51.199999999999996" y="110.80000000000001" width="17.4" height="4.2" rx="2.1" fill="#2f6ba8"/>' +
        '<rect x="52.8" y="105.4" width="7" height="2.2" rx="1.1" fill="#7fe6ff"/></g><g class="sb-wear-shin-r"></g>' +
        '</g><g class="sb-wear-leg-r"></g></g><g class="sb-arm sb-arm-l">' +
        '<path class="sb-limb" d="M35.0 53.0 L29.6 66.0" stroke="#c9daea" stroke-width="10.6"/>' +
        '<circle cx="35.0" cy="53.0" r="6" fill="#c9daea"/><g class="sb-wear-arm-l"></g><g class="sb-fore sb-fore-l">' +
        '<path class="sb-limb" d="M29.6 66.0 L27.2 76.4" stroke="#c9daea" stroke-width="9.6"/>' +
        '<rect x="23.400000000000002" y="72.2" width="7" height="3.2" rx="1.5" fill="#2f6ba8"/>' +
        '<circle class="sb-hand" cx="26.8" cy="79.80000000000001" r="5.4" fill="url(#sbSkin)"/>' +
        '<g class="sb-wear-fore-l"></g></g></g><g class="sb-arm sb-arm-r">' +
        '<path class="sb-limb" d="M65.0 53.0 L70.4 66.0" stroke="#c9daea" stroke-width="10.6"/>' +
        '<circle cx="65.0" cy="53.0" r="6" fill="#c9daea"/><g class="sb-wear-arm-r"></g><g class="sb-fore sb-fore-r">' +
        '<path class="sb-limb" d="M70.4 66.0 L72.8 76.4" stroke="#c9daea" stroke-width="9.6"/>' +
        '<rect x="69.39999999999999" y="72.2" width="7" height="3.2" rx="1.5" fill="#2f6ba8"/>' +
        '<circle class="sb-hand" cx="73.2" cy="79.80000000000001" r="5.4" fill="url(#sbSkin)"/>' +
        '<g class="sb-wear-fore-r"></g></g></g>' +
        '<path class="sb-torso" d="M50 45.4c10 0 17 4 18 10.8 1 6.6 1.2 15 1 21.4-3.8 3.4-10.8 4.8-19 4.8s-15.2-1.4-19-' +
        '4.8c-.2-6.4 0-14.8 1-21.4C33 49.4 40 45.4 50 45.4z" fill="url(#sbHood)" stroke="#b9cee0" stroke-width="1.2"/>' +
        '<path class="sb-hood" d="M32.4 51.6c1.8-5.6 7.8-8.6 17.6-8.6s15.8 3 17.6 8.6c-3.6-2.8-9.6-4.4-17.6-4.4s-14 1.6' +
        '-17.6 4.4z" fill="#dce8f3" stroke="#b9cee0" stroke-width="1"/>' +
        '<path class="sb-collar" d="M40 51.4c2.6-3 6-4.4 10-4.4s7.4 1.4 10 4.4" fill="none" stroke="#2f6ba8" stroke-wid' +
        'th="1.6" stroke-linecap="round"/>' +
        '<path class="sb-hem" d="M32.4 78.6c4 3.2 10.4 4.2 17.6 4.2s13.6-1 17.6-4.2" fill="none" stroke="#2f6ba8" strok' +
        'e-width="1.8" stroke-linecap="round"/>' +
        '<path class="sb-zip" d="M50 47.4v34" stroke="#b9cee0" stroke-width="1.2"/><g class="sb-badge">' +
        '<circle cx="50" cy="60.4" r="7.4" fill="#0f3b66" stroke="#7fe6ff" stroke-width="1"/>' +
        '<path d="M52.8 57.6c-1.8-1.6-5.2-1.4-5.4.8-.2 1.9 5.2 1.6 5.2 3.7 0 1.9-3.3 2.2-5.2.8" fill="none" stroke="#ff' +
        'ffff" stroke-width="1.3" stroke-linecap="round"/>' +
        '<path d="M55 56.6l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" fill="#f0c67a"/></g><g class="sb-wear-torso"></g>' +
        '<g class="sb-back">' +
        '<path class="sb-torso" d="M50 45.4c10 0 17 4 18 10.8 1 6.6 1.2 15 1 21.4-3.8 3.4-10.8 4.8-19 4.8s-15.2-1.4-19-' +
        '4.8c-.2-6.4 0-14.8 1-21.4C33 49.4 40 45.4 50 45.4z" fill="#f2f7fc" stroke="#b9cee0" stroke-width="1.2"/>' +
        '<path class="sb-hood" d="M32.4 51.6c1.8-5.6 7.8-8.6 17.6-8.6s15.8 3 17.6 8.6c-3.6-2.8-9.6-4.4-17.6-4.4s-14 1.6' +
        '-17.6 4.4z" fill="#dce8f3" stroke="#b9cee0" stroke-width="1"/>' +
        '<path class="sb-collar" d="M40 51.4c2.6-3 6-4.4 10-4.4s7.4 1.4 10 4.4" fill="none" stroke="#2f6ba8" stroke-wid' +
        'th="1.6" stroke-linecap="round"/>' +
        '<path class="sb-hem" d="M32.4 78.6c4 3.2 10.4 4.2 17.6 4.2s13.6-1 17.6-4.2" fill="none" stroke="#2f6ba8" strok' +
        'e-width="1.8" stroke-linecap="round"/>' +
        '<path class="sb-zip" d="M50 47.4v34" stroke="#b9cee0" stroke-width="1.2"/><g class="sb-badge">' +
        '<circle cx="50" cy="60.4" r="7.4" fill="#0f3b66" stroke="#7fe6ff" stroke-width="1"/>' +
        '<path d="M52.8 57.6c-1.8-1.6-5.2-1.4-5.4.8-.2 1.9 5.2 1.6 5.2 3.7 0 1.9-3.3 2.2-5.2.8" fill="none" stroke="#ff' +
        'ffff" stroke-width="1.3" stroke-linecap="round"/>' +
        '<path d="M55 56.6l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" fill="#f0c67a"/></g>' +
        '<path d="M50 46.4v34" stroke="#b9cee0" stroke-width="1.6"/>' +
        '<path d="M33 78.6c3.8 3 10.4 4 17 4s13.2-1 17-4" fill="none" stroke="#2f6ba8" stroke-width="1.8"/></g>' +
        '<g class="sb-g-head"><rect class="sb-neck" x="45" y="42" width="10" height="11" rx="4" fill="#2f9fd6"/>' +
        '<ellipse cx="50" cy="46.4" rx="9" ry="3.6" fill="#2f9fd6" opacity=".32"/>' +
        '<ellipse class="sb-head" cx="50" cy="26" rx="18.6" ry="19.6" fill="url(#sbSkin)"/>' +
        '<path class="sb-head-shade" d="M50 6.4c10.3 0 18.6 8.8 18.6 19.6S60.3 45.6 50 45.6c5.8 0 10.3-8.8 10.3-19.6S55' +
        '.8 6.4 50 6.4z" fill="#2f9fd6" opacity=".16"/>' +
        '<path class="sb-ear" d="M32.6 22.4 Q19.8 17.2 19.8 21.6 Q18.4 25.6 29.8 33.8 Z" fill="url(#sbSkin)" stroke="#2' +
        'f9fd6" stroke-width="1"/>' +
        '<path d="M31.4 24.4 Q24.4 21.4 22.8 24.4 Q22.6 26.8 30.2 31.4 Z" fill="#f39ac6" opacity=".9"/>' +
        '<path class="sb-ear" d="M67.4 22.4 Q80.2 17.2 80.2 21.6 Q81.6 25.6 70.2 33.8 Z" fill="url(#sbSkin)" stroke="#2' +
        'f9fd6" stroke-width="1"/>' +
        '<path d="M68.6 24.4 Q75.6 21.4 77.2 24.4 Q77.4 26.8 69.8 31.4 Z" fill="#f39ac6" opacity=".9"/>' +
        '<path class="sb-ant" d="M44.5 8.6 C43.1 4.2 39.5 2.6 36.0 2.4" fill="none" stroke="#6ecdec" stroke-width="2.5"' +
        ' stroke-linecap="round"/><circle class="sb-ant-tip" cx="36.0" cy="2.4" r="3.7" fill="#7fe6ff"/>' +
        '<path class="sb-ant" d="M55.5 8.6 C56.9 4.2 60.5 2.6 64.0 2.4" fill="none" stroke="#6ecdec" stroke-width="2.5"' +
        ' stroke-linecap="round"/><circle class="sb-ant-tip" cx="64.0" cy="2.4" r="3.7" fill="#7fe6ff"/>' +
        '<g class="sb-eyes sb-eyes-open"><ellipse cx="42.6" cy="27" rx="7.6" ry="8.4" fill="#ffffff"/>' +
        '<ellipse cx="57.4" cy="27" rx="7.6" ry="8.4" fill="#ffffff"/>' +
        '<ellipse cx="43.4" cy="27.8" rx="4.8" ry="5.6" fill="#123f6b"/>' +
        '<ellipse cx="58.2" cy="27.8" rx="4.8" ry="5.6" fill="#123f6b"/>' +
        '<circle cx="41.4" cy="25" r="2.1" fill="#ffffff"/><circle cx="56.2" cy="25" r="2.1" fill="#ffffff"/>' +
        '<circle cx="45.6" cy="30.2" r="1.1" fill="#ffffff" opacity=".75"/>' +
        '<circle cx="60.4" cy="30.2" r="1.1" fill="#ffffff" opacity=".75"/></g><g class="sb-eyes sb-eyes-closed">' +
        '<path d="M36.4 27.2q6.2-5 12.4 0" fill="none" stroke="#123f6b" stroke-width="2" stroke-linecap="round"/>' +
        '<path d="M51.2 27.2q6.2-5 12.4 0" fill="none" stroke="#123f6b" stroke-width="2" stroke-linecap="round"/></g>' +
        '<g class="sb-eyes sb-eyes-sleepy"><ellipse cx="42.6" cy="27" rx="7.6" ry="8.4" fill="#ffffff"/>' +
        '<ellipse cx="57.4" cy="27" rx="7.6" ry="8.4" fill="#ffffff"/>' +
        '<ellipse cx="43.4" cy="29.6" rx="4.4" ry="3.8" fill="#123f6b"/>' +
        '<ellipse cx="58.2" cy="29.6" rx="4.4" ry="3.8" fill="#123f6b"/>' +
        '<rect x="35" y="18.6" width="15.6" height="7.6" rx="2.2" fill="url(#sbSkin)"/>' +
        '<rect x="49.4" y="18.6" width="15.6" height="7.6" rx="2.2" fill="url(#sbSkin)"/>' +
        '<path d="M35 26.2h15.6M49.4 26.2h15.6" stroke="#2f9fd6" stroke-width="1.2" stroke-linecap="round"/></g>' +
        '<g class="sb-face">' +
        '<path class="sb-nose" d="M49 33.4h2" fill="none" stroke="#2f9fd6" stroke-width="1.6" stroke-linecap="round"/>' +
        '<g class="sb-brows sb-brows-n">' +
        '<path d="M37.8 20q4.8-2 9-.6M53.2 19.4q4.4-1.4 9 .6" fill="none" stroke="#1c6d9c" stroke-width="1.7" stroke-li' +
        'necap="round"/></g><g class="sb-brows sb-brows-up">' +
        '<path d="M37.6 18q5-2.8 9.4-.8M53 17.2q4.4-2 9.4.8" fill="none" stroke="#1c6d9c" stroke-width="1.7" stroke-lin' +
        'ecap="round"/></g><g class="sb-brows sb-brows-one">' +
        '<path d="M37.6 17.8q5-3 9.4-.6M53.2 20.8q4.4-1.2 8.8.4" fill="none" stroke="#1c6d9c" stroke-width="1.7" stroke' +
        '-linecap="round"/></g><g class="sb-brows sb-brows-flat">' +
        '<path d="M38 20.8h9M53 20.8h9" fill="none" stroke="#1c6d9c" stroke-width="1.7" stroke-linecap="round"/></g>' +
        '<g class="sb-brows sb-brows-down">' +
        '<path d="M37.8 18.8q4.8 2 9 .6M53.2 19.4q4.4 1.4 9-.6" fill="none" stroke="#1c6d9c" stroke-width="1.7" stroke-' +
        'linecap="round"/></g>' +
        '<path class="sb-m sb-m-happy" d="M43.4 37c2.3 4.4 10.9 4.4 13.2 0" fill="none" stroke="#1b4a78" stroke-width="' +
        '2.2" stroke-linecap="round"/><g class="sb-m sb-m-open">' +
        '<path d="M42.6 36.2h14.8c-.8 6-4.8 8.4-7.4 8.4s-6.6-2.4-7.4-8.4z" fill="#6b2130"/>' +
        '<path d="M46 42.4c1.4 2 6.6 2 8 0-1.4 2.8-6.6 2.8-8 0z" fill="#e8738f"/></g>' +
        '<ellipse class="sb-m sb-m-o" cx="50" cy="39.6" rx="2.9" ry="3.5" fill="#6b2130"/>' +
        '<path class="sb-m sb-m-small" d="M45.6 38.2c1.7 2.3 7.1 2.3 8.8 0" fill="none" stroke="#1b4a78" stroke-width="' +
        '1.7" stroke-linecap="round"/>' +
        '<path class="sb-m sb-m-flat" d="M45.4 39.2h9.2" fill="none" stroke="#1b4a78" stroke-width="2.2" stroke-linecap' +
        '="round"/><g class="sb-m sb-m-grin">' +
        '<path d="M42.6 36h14.8c-.7 5.4-4.5 7.6-7.4 7.6s-6.7-2.2-7.4-7.6z" fill="#6b2130"/>' +
        '<path d="M43.2 36.2h13.6" stroke="#ffffff" stroke-width="1.6"/></g>' +
        '<ellipse class="sb-m sb-m-tiny" cx="50" cy="39.4" rx="2" ry="2.4" fill="#6b2130"/></g>' +
        '<g class="sb-wear-head"></g></g><g class="sb-spark">' +
        '<path d="M78 34l1.5 4.1 4.1 1.5-4.1 1.5L78 45.2l-1.5-4.1L72.4 39.6l4.1-1.5z" fill="#f0c67a"/></g>' +
        '</g>'
  };

  var mascot = document.createElement("div");
  mascot.className = "sb-mascot";
  mascot.innerHTML =
    '<div class="sb-tipbar"><p class="sb-tip" id="sb-tip"></p></div>' +
    '<button type="button" class="sb-sound" id="sb-sound" aria-pressed="false" aria-label="صوت زينو">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true">' +
        '<path class="spk" d="M4 9.2h3.4L12.4 5v14L7.4 14.8H4z"/>' +
        '<path class="wv" d="M15.2 9.2a4.1 4.1 0 0 1 0 5.6M17.8 6.6a7.6 7.6 0 0 1 0 10.8"/>' +
        '<path class="cut" d="M4.6 4.2 19.4 19"/>' +
      '</svg>' +
    '</button>' +
    '<button type="button" class="sb-menu-btn" id="sb-menu-btn" aria-label="خيارات زينو" aria-expanded="false">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="18" cy="12" r="1.9"/></svg>' +
    '</button>' +
    '<button type="button" class="sb-figure" id="sb-figure" aria-label="مساعد SB — اضغط للخيارات السريعة">' +
      '<span class="sb-figure-in">' +
        '<svg viewBox="' + RIG.viewBox + '" class="sb-svg" aria-hidden="true">' + RIG.markup +
        '</svg>' +
        '<span class="sb-prop" id="sb-prop" aria-hidden="true"></span>' +
      '</span>' +
    '</button>' +
    '<div class="sb-bubble" id="sb-bubble" role="dialog" aria-label="مساعد SB" hidden>' +
      '<button type="button" class="sb-close" id="sb-close" aria-label="اقفل">✕</button>' +
      '<div class="sb-menu">' +
        '<button type="button" class="sb-act gold" data-act="read">اقرا أكتر</button>' +
        '<button type="button" class="sb-act" data-act="exp">عِش التجربة</button>' +
        '<button type="button" class="sb-act" data-act="top">رجعني فوق</button>' +
      '</div>' +
      '<div class="sb-mini">' +
        '<button type="button" data-act="mute">اسكت النصايح</button>' +
        '<button type="button" data-act="hide">اقفل المساعد</button>' +
      '</div>' +
    '</div>';
  document.body.appendChild(mascot);

  /* On an episode page the dock would sit on top of the film and its controls,
     so there he stands in the flow just under the player instead. */
  var playerShell = document.querySelector(".player-shell");
  if (playerShell && playerShell.parentNode) {
    mascot.classList.add("is-inline");
    document.body.classList.add("sb-inline-mascot");
    playerShell.parentNode.insertBefore(mascot, playerShell.nextSibling);
  }

  var scrim = document.createElement("div");
  scrim.className = "sb-scrim";
  document.body.appendChild(scrim);

  /* ---------------- wardrobe, props and moves ----------------
     An outfit is a map of rig slot -> SVG string, drawn in the same 100x100 box as
     the character (behind = behind the body, front = over it; a richer rig can add
     more slots). A move is a CSS class plus how long it lasts, with an optional
     prop. Adding an episode's look = one entry here. */
  var OUTFITS = {
    astronaut:     {
      "behind": '<rect x="63" y="47" width="29" height="43" rx="12" fill="#22578a" stroke="#9fe9ff" stroke-width="2.2"/><rect x="89" y="54" width="4.4" height="28" rx="2.2" fill="#f0c67a" opacity=".95"/><rect x="68" y="51" width="18" height="3.6" rx="1.8" fill="#9fe9ff" opacity=".55"/><rect x="85" y="57" width="6" height="16" rx="3" fill="#0f2c49" stroke="#7fe6ff" stroke-opacity=".6" stroke-width="1.1"/><rect x="85" y="77" width="6" height="11" rx="3" fill="#0f2c49" stroke="#7fe6ff" stroke-opacity=".6" stroke-width="1.1"/>',
      "torso": '<path d="M50 44.6c10.4 0 17.6 4.2 18.6 11 1 6.8 1.2 15.4 1 21.8-4 3.6-11.2 5-19.6 5s-15.6-1.4-19.6-5c-.2-6.4 0-15 1-21.8C32.4 48.8 39.6 44.6 50 44.6z" fill="#eef7ff" stroke="#9fe9ff" stroke-width="2"/><rect x="41" y="57" width="18" height="14" rx="3" fill="#dbeaf6" stroke="#8fd0ff" stroke-width="1.2"/><circle cx="45" cy="61.6" r="1.9" fill="#7fe6ff"/><circle cx="50" cy="61.6" r="1.9" fill="#f0c67a"/><circle cx="55" cy="61.6" r="1.9" fill="#f06a6a"/><rect x="43.6" y="66.4" width="12.8" height="2" rx="1" fill="#8fd0ff"/><rect x="31.4" y="73.6" width="37.2" height="3.2" rx="1.6" fill="#f0c67a"/><rect x="31.4" y="69.6" width="37.2" height="2.2" rx="1.1" fill="#7fe6ff" opacity=".85"/><rect x="59.6" y="54" width="7.6" height="5.6" rx="1.3" fill="#f0c67a"/><rect x="59.6" y="54" width="2.8" height="5.6" rx="1.3" fill="#12314f" opacity=".55"/>',
      "head": '<circle cx="50" cy="26" r="23.6" fill="none" stroke="#eef6ff" stroke-width="5.4"/><circle cx="50" cy="26" r="23.6" fill="none" stroke="#9fe9ff" stroke-width="1.4"/><circle cx="50" cy="26" r="21.4" fill="#bfefff" fill-opacity=".1" stroke="#7fe6ff" stroke-opacity=".55" stroke-width="1.2"/><path d="M30.4 19.4c3.4-8.6 10.6-13.6 18.4-13.6" fill="none" stroke="#ffffff" stroke-opacity=".92" stroke-width="3.4" stroke-linecap="round"/><ellipse cx="36" cy="14" rx="5" ry="2.5" fill="#ffffff" fill-opacity=".6" transform="rotate(-30 36 14)"/><circle cx="71.4" cy="17" r="3.2" fill="#f0c67a" stroke="#e0a94e" stroke-width=".8"/><rect x="68.6" y="30" width="3.4" height="7" rx="1.7" fill="#dbeaf6" stroke="#9fe9ff" stroke-width=".8"/><ellipse cx="50" cy="51" rx="13.4" ry="4.8" fill="#eef6ff" stroke="#9fe9ff" stroke-width="2"/>',
      "arm-l": '<path d="M35 53 L29.6 66" stroke="#eef7ff" stroke-width="13"/>',
      "arm-r": '<path d="M65 53 L70.4 66" stroke="#eef7ff" stroke-width="13"/>',
      "fore-l": '<rect x="24.4" y="70.4" width="7.4" height="4.4" rx="2.2" fill="#2f6ba8"/><circle cx="27.2" cy="80.4" r="6.6" fill="#eef7ff" stroke="#9fe9ff" stroke-width="1.8"/>',
      "fore-r": '<rect x="68.2" y="70.4" width="7.4" height="4.4" rx="2.2" fill="#2f6ba8"/><circle cx="72.8" cy="80.4" r="6.6" fill="#eef7ff" stroke="#9fe9ff" stroke-width="1.8"/>',
      "leg-l": '<path d="M44.2 78 L44.2 100" stroke="#eef7ff" stroke-width="14.4"/><path d="M39.4 80 L39.4 98" stroke="#2f6ba8" stroke-width="1.8"/>',
      "leg-r": '<path d="M55.8 78 L55.8 100" stroke="#eef7ff" stroke-width="14.4"/><path d="M60.6 80 L60.6 98" stroke="#2f6ba8" stroke-width="1.8"/>',
      "shin-l": '<rect x="29.4" y="100.4" width="21.4" height="16.6" rx="5.6" fill="#eef7ff" stroke="#9fe9ff" stroke-width="1.8"/><rect x="30.4" y="112.4" width="19.4" height="4.4" rx="2.2" fill="#2f6ba8"/>',
      "shin-r": '<rect x="49.2" y="100.4" width="21.4" height="16.6" rx="5.6" fill="#eef7ff" stroke="#9fe9ff" stroke-width="1.8"/><rect x="50.2" y="112.4" width="19.4" height="4.4" rx="2.2" fill="#2f6ba8"/>',
    },
    scientist:     {
      "torso": '<path d="M50 46c9.6 0 15.6 3.2 16.6 9.6 1.8 11 2.2 25 1.8 35-3.8 3.2-10.4 4.6-18.4 4.6s-14.6-1.4-18.4-4.6c-.4-10 0-24 1.8-35C34.4 49.2 40.4 46 50 46z" fill="#ffffff" stroke="#c8d8e6" stroke-width="1.4"/><path d="M44 46.6l6 12 6-12" fill="none" stroke="#c8d8e6" stroke-width="2.2" stroke-linejoin="round"/><circle cx="50" cy="66" r="1.5" fill="#c8d8e6"/><circle cx="50" cy="73" r="1.5" fill="#c8d8e6"/><circle cx="50" cy="80" r="1.5" fill="#c8d8e6"/><rect x="36" y="66" width="7" height="6" rx="1.4" fill="#eef4fa" stroke="#c8d8e6" stroke-width=".9"/>',
      "head": '<circle cx="42.6" cy="27.4" r="9.4" fill="#bfe9ff" fill-opacity=".16" stroke="#2f6ba8" stroke-width="1.7"/><circle cx="57.4" cy="27.4" r="9.4" fill="#bfe9ff" fill-opacity=".16" stroke="#2f6ba8" stroke-width="1.7"/><path d="M51.6 26.4c-1.6-1.4-3.2-1.4-4.8 0" fill="none" stroke="#2f6ba8" stroke-width="1.7"/><path d="M33.2 25.6l-3.6-1.4M66.8 25.6l3.6-1.4" stroke="#2f6ba8" stroke-width="1.7" stroke-linecap="round"/>',
      "arm-l": '<path d="M35 53 L29.6 66" stroke="#ffffff" stroke-width="12"/><rect x="24.6" y="70.6" width="6.6" height="4" rx="2" fill="#c8d8e6"/>',
      "arm-r": '<path d="M65 53 L70.4 66" stroke="#ffffff" stroke-width="12"/><rect x="68.8" y="70.6" width="6.6" height="4" rx="2" fill="#c8d8e6"/>',
    },
    doctor:     {
      "torso": '<path d="M50 46c9.6 0 15.6 3.2 16.6 9.6 1.8 11 2.2 25 1.8 35-3.8 3.2-10.4 4.6-18.4 4.6s-14.6-1.4-18.4-4.6c-.4-10 0-24 1.8-35C34.4 49.2 40.4 46 50 46z" fill="#ffffff" stroke="#c8d8e6" stroke-width="1.4"/><path d="M44 46.6l6 12 6-12" fill="none" stroke="#c8d8e6" stroke-width="2.2" stroke-linejoin="round"/><circle cx="50" cy="66" r="1.5" fill="#c8d8e6"/><circle cx="50" cy="73" r="1.5" fill="#c8d8e6"/><circle cx="50" cy="80" r="1.5" fill="#c8d8e6"/><rect x="36" y="66" width="7" height="6" rx="1.4" fill="#eef4fa" stroke="#c8d8e6" stroke-width=".9"/><path d="M42.4 47c0 9 3.4 14.4 7.6 14.4s7.6-5.4 7.6-14.4" fill="none" stroke="#12314f" stroke-width="2.2"/><circle cx="57.4" cy="63.4" r="3.6" fill="#dbeaf6" stroke="#12314f" stroke-width="1.6"/><circle cx="57.4" cy="63.4" r="1.5" fill="#7fe6ff"/><path d="M50 47v9" stroke="#12314f" stroke-width="2"/>',
      "arm-l": '<path d="M35 53 L29.6 66" stroke="#ffffff" stroke-width="12"/><rect x="24.6" y="70.6" width="6.6" height="4" rx="2" fill="#c8d8e6"/>',
      "arm-r": '<path d="M65 53 L70.4 66" stroke="#ffffff" stroke-width="12"/><rect x="68.8" y="70.6" width="6.6" height="4" rx="2" fill="#c8d8e6"/>',
    },
    scholar: {
      "torso": '<path d="M50 45.4c10 0 17 4 18 10.8 1 6.6 1.2 15 1 21.4-3.8 3.4-10.8 4.8-19 4.8s-15.2-1.4-19-4.8c-.2-6.4 0-14.8 1-21.4C33 49.4 40 45.4 50 45.4z" fill="#1b2f4d" stroke="#0f1e33" stroke-width="1.8"/><path d="M50 46.4 45.4 49.4 50 64 54.6 49.4Z" fill="#eef7ff"/><path d="M50 46.2 41.6 50.6 50 66Z" fill="#27466e" stroke="#f0c67a" stroke-width="1"/><path d="M50 46.2 58.4 50.6 50 66Z" fill="#27466e" stroke="#f0c67a" stroke-width="1"/><path d="M43 47.4c2.2 1.8 4.4 2.4 7 2.4s4.8-.6 7-2.4" fill="none" stroke="#dbeaf6" stroke-width="2.4" stroke-linecap="round"/><rect x="56.6" y="61.2" width="6" height="3.2" rx="1" fill="#f0c67a"/><circle cx="50" cy="70.6" r="1.3" fill="#f0c67a"/><circle cx="50" cy="76.4" r="1.3" fill="#f0c67a"/><path d="M33.4 78.2c4 3 10.2 4 16.6 4s12.6-1 16.6-4" fill="none" stroke="#f0c67a" stroke-width="1.4" opacity=".85"/>',
      "head": '<rect x="34.2" y="21.8" width="14" height="10.6" rx="2.6" fill="none" stroke="#f0c67a" stroke-width="1.5"/><rect x="51.8" y="21.8" width="14" height="10.6" rx="2.6" fill="none" stroke="#f0c67a" stroke-width="1.5"/><path d="M48.2 26.4h3.6" stroke="#f0c67a" stroke-width="1.5" stroke-linecap="round"/><path d="M34.2 25 30.8 23.8M65.8 25 69.2 23.8" stroke="#f0c67a" stroke-width="1.5" stroke-linecap="round"/>',
      "arm-l": '<path d="M35 53 29.6 66" stroke="#1b2f4d" stroke-width="12.4"/>',
      "arm-r": '<path d="M65 53 70.4 66" stroke="#1b2f4d" stroke-width="12.4"/>',
      "fore-l": '<path d="M29.6 66 27.2 76.4" stroke="#1b2f4d" stroke-width="10.6"/><rect x="23.6" y="71.6" width="7.2" height="3.4" rx="1.7" fill="#eef7ff"/><g transform="rotate(-20 26.8 79.4)"><rect x="14.8" y="76.2" width="19" height="5" rx="2.5" fill="#f6faff" stroke="#9fb6c8" stroke-width="1"/><rect x="19.2" y="76.2" width="2" height="5" fill="#dbeaf6"/><rect x="26.4" y="76.2" width="2" height="5" fill="#dbeaf6"/></g>',
      "fore-r": '<path d="M70.4 66 72.8 76.4" stroke="#1b2f4d" stroke-width="10.6"/><rect x="69.2" y="71.6" width="7.2" height="3.4" rx="1.7" fill="#eef7ff"/>',
      "leg-l": '<path d="M44.2 78 44.2 96" stroke="#16233a" stroke-width="12.6"/>',
      "leg-r": '<path d="M55.8 78 55.8 96" stroke="#16233a" stroke-width="12.6"/>',
      "shin-l": '<path d="M44.2 96 44.2 106" stroke="#16233a" stroke-width="11"/><rect x="30.4" y="103.2" width="19.4" height="12.8" rx="5.6" fill="#0f1e33" stroke="#27466e" stroke-width="1.1"/><rect x="31.4" y="110.8" width="17.4" height="4.2" rx="2.1" fill="#dbeaf6"/>',
      "shin-r": '<path d="M55.8 96 55.8 106" stroke="#16233a" stroke-width="11"/><rect x="50.2" y="103.2" width="19.4" height="12.8" rx="5.6" fill="#0f1e33" stroke="#27466e" stroke-width="1.1"/><rect x="51.2" y="110.8" width="17.4" height="4.2" rx="2.1" fill="#dbeaf6"/>'
    },
    explorer:     {
      "behind": '<rect x="64" y="50" width="25" height="34" rx="10" fill="#a8814f" stroke="#7d5c33" stroke-width="1.8"/><rect x="66" y="54" width="21" height="9" rx="3" fill="#c9a06a"/><path d="M64 70h25" stroke="#7d5c33" stroke-width="1.6"/>',
      "torso": '<path d="M50 46c9.6 0 15.6 3.2 16.6 9.6 1 7 1.2 15 1 22-3.6 3.4-10.2 4.8-17.6 4.8s-14-1.4-17.6-4.8c-.2-7 0-15 1-22C34.4 49.2 40.4 46 50 46z" fill="#c9a06a" stroke="#8a6a3f" stroke-width="1.6"/><path d="M50 47v34" stroke="#8a6a3f" stroke-width="1.4"/><rect x="36" y="62" width="9" height="8" rx="1.6" fill="#b8905c" stroke="#8a6a3f" stroke-width="1"/><rect x="55" y="62" width="9" height="8" rx="1.6" fill="#b8905c" stroke="#8a6a3f" stroke-width="1"/>',
      "head": '<ellipse cx="50" cy="13.4" rx="23" ry="5.4" fill="#d8b07c" stroke="#8a6a3f" stroke-width="1.6"/><path d="M34 13.4c0-7.6 7-11.4 16-11.4s16 3.8 16 11.4z" fill="#c9a06a" stroke="#8a6a3f" stroke-width="1.6"/><path d="M34.6 11.4c4-2 9.6-3 15.4-3s11.4 1 15.4 3" fill="none" stroke="#8a6a3f" stroke-width="2.4"/>',
      "arm-l": '<path d="M35.5 54 L30 67" stroke="#c9a06a" stroke-width="10.4"/>',
      "arm-r": '<path d="M64.5 54 L70 67" stroke="#c9a06a" stroke-width="10.4"/>',
      "leg-l": '<path d="M44.6 80 L44.6 104" stroke="#8a6a3f" stroke-width="11.6"/>',
      "leg-r": '<path d="M55.4 80 L55.4 104" stroke="#8a6a3f" stroke-width="11.6"/>',
    },
    engineer:     {
      "torso": '<path d="M50 46c9.6 0 15.6 3.2 16.6 9.6 1 7 1.2 15 1 22-3.6 3.4-10.2 4.8-17.6 4.8s-14-1.4-17.6-4.8c-.2-7 0-15 1-22C34.4 49.2 40.4 46 50 46z" fill="#f0c67a" stroke="#c99b45" stroke-width="1.6"/><path d="M34 62h32M34 72h32" stroke="#e8eef4" stroke-width="3.4"/><path d="M50 47v34" stroke="#c99b45" stroke-width="1.4"/>',
      "head": '<path d="M33 13.6c0-8.2 7-12.6 17-12.6s17 4.4 17 12.6z" fill="#f0c67a" stroke="#c99b45" stroke-width="1.6"/><rect x="29.4" y="12.6" width="41.2" height="4.8" rx="2.4" fill="#f0c67a" stroke="#c99b45" stroke-width="1.4"/><path d="M50 1.6v11" stroke="#c99b45" stroke-width="1.6"/>',
      "arm-l": '<path d="M35.5 54 L30 67" stroke="#f0c67a" stroke-width="10.4"/>',
      "arm-r": '<path d="M64.5 54 L70 67" stroke="#f0c67a" stroke-width="10.4"/>',
    }
  };

  var PROPS = {
    rocket:
      '<svg viewBox="0 0 40 62" class="sb-prop-svg">' +
        '<path class="flame" d="M20 52c5 4 5 9 0 9s-5-5 0-9z" fill="#f0c67a"/>' +
        '<path d="M14 38l-6 13 7-2z" fill="#22c4b0"/><path d="M26 38l6 13-7-2z" fill="#22c4b0"/>' +
        '<path d="M20 4c6 6 8 16 8 26 0 6-3 9-8 9s-8-3-8-9c0-10 2-20 8-26z" fill="#dbeaf6" stroke="#5ce6d6" stroke-opacity=".5" stroke-width="1.4"/>' +
        '<circle cx="20" cy="23" r="4.4" fill="#0d2542" stroke="#5ce6d6" stroke-width="1.6"/>' +
      '</svg>',
    puff:
      '<svg viewBox="0 0 44 34" class="sb-prop-svg">' +
        '<circle cx="12" cy="20" r="7" fill="#dff3ff" opacity=".85"/>' +
        '<circle cx="23" cy="13" r="8" fill="#dff3ff" opacity=".92"/>' +
        '<circle cx="33" cy="21" r="6" fill="#dff3ff" opacity=".8"/>' +
        '<circle cx="22" cy="25" r="5" fill="#dff3ff" opacity=".75"/>' +
      '</svg>',
    flask:
      '<svg viewBox="0 0 34 44" class="sb-prop-svg">' +
        '<path d="M13 6h8v12l8 18c1 3-1 6-4 6H9c-3 0-5-3-4-6l8-18z" fill="#dff3ff" fill-opacity=".2" stroke="#5ce6d6" stroke-width="1.6"/>' +
        '<path d="M11 30h12l4 8H7z" fill="#5ce6d6" fill-opacity=".55"/>' +
        '<circle class="bub" cx="15" cy="26" r="2" fill="#5ce6d6"/>' +
        '<circle class="bub b2" cx="21" cy="23" r="1.6" fill="#f0c67a"/>' +
      '</svg>',
    glass:
      '<svg viewBox="0 0 40 40" class="sb-prop-svg">' +
        '<circle cx="17" cy="17" r="11" fill="#dff3ff" fill-opacity=".16" stroke="#5ce6d6" stroke-width="2"/>' +
        '<path d="M25 25l9 9" stroke="#f0c67a" stroke-width="4" stroke-linecap="round"/>' +
      '</svg>',
    scroll:
      '<svg viewBox="0 0 46 34" class="sb-prop-svg">' +
        '<rect x="8" y="7" width="30" height="20" rx="3" fill="#f6e7c8"/>' +
        '<rect x="4" y="5" width="8" height="24" rx="4" fill="#e2c79a"/>' +
        '<rect x="34" y="5" width="8" height="24" rx="4" fill="#e2c79a"/>' +
        '<path d="M15 14h16M15 19h12" stroke="#8a6b3f" stroke-width="1.8" stroke-linecap="round"/>' +
      '</svg>'
  };

  /* moves that are gentle enough to keep even when the visitor asked for less motion */
  var CALM = { float: 1, think: 1, scroll: 1, mix: 1, greet: 1 };

  var MOVES = {
    greet:  { cls: "ps-greet",  ms: 1800 },
    float:  { cls: "mv-float",  ms: 2600 },
    rocket: { cls: "mv-rocket", ms: 2600, prop: "rocket" },
    oxygen: { cls: "mv-oxygen", ms: 2000, prop: "puff", recover: 800 },
    mix:    { cls: "mv-mix",    ms: 2400, prop: "flask" },
    think:  { cls: "mv-think",  ms: 2400, prop: "glass" },
    scroll: { cls: "mv-scroll", ms: 2400, prop: "scroll" }
  };

  function currentCharacter() {
    var q = new URLSearchParams(location.search);
    var id = (page === "episode" || page === "experience") ? (q.get("ep") || q.get("id")) : null;
    if (!id) return null;
    var eps = (window.SB_DATA && window.SB_DATA.episodes) || [];
    for (var i = 0; i < eps.length; i++) if (eps[i].id === id) return eps[i].character || null;
    return null;
  }
  var CHARACTER = currentCharacter();

  /* An outfit is a plain map: slot name -> SVG string. Every .sb-wear-<slot>
     group in the rig gets its string, so a new rig can add or drop slots and this
     code keeps working. */
  function dressIn(root, outfit) {
    var slots = root.querySelectorAll('[class*="sb-wear-"]');
    for (var i = 0; i < slots.length; i++) {
      var m = /sb-wear-([a-z-]+)/.exec(slots[i].getAttribute("class") || "");
      slots[i].innerHTML = (m && outfit && outfit[m[1]]) || "";
    }
  }
  function dress(outfit) { dressIn(mascot, outfit); }
  if (CHARACTER && CHARACTER.outfit && OUTFITS[CHARACTER.outfit]) {
    dress(OUTFITS[CHARACTER.outfit]);
    mascot.setAttribute("data-outfit", CHARACTER.outfit);
  }

  var propEl = qs("#sb-prop", mascot);
  var moveTimer = null, recoverTimer = null, cycleTimer = null, lastMove = null;

  function playMove(key) {
    if (!key || !MOVES[key]) return;
    if (reduce && !CALM[key]) return;
    var mv = MOVES[key];
    window.clearTimeout(moveTimer);
    window.clearTimeout(recoverTimer);
    mascot.classList.remove("mv-float", "mv-rocket", "mv-oxygen", "mv-mix", "mv-think", "mv-scroll", "mv-recover");
    if (propEl) {
      propEl.className = "sb-prop" + (mv.prop ? " p-" + mv.prop : "");
      propEl.innerHTML = mv.prop ? PROPS[mv.prop] || "" : "";
    }
    void mascot.offsetWidth;
    mascot.classList.add(mv.cls);
    moveTimer = window.setTimeout(function () {
      mascot.classList.remove(mv.cls);
      if (propEl) { propEl.innerHTML = ""; propEl.className = "sb-prop"; }
      if (mv.recover) {
        mascot.classList.add("mv-recover");
        recoverTimer = window.setTimeout(function () { mascot.classList.remove("mv-recover"); }, mv.recover);
      }
    }, mv.ms);
    lastMove = key;
  }

  function nextMove() {
    var list = (CHARACTER && CHARACTER.moves) || [];
    if (reduce) list = list.filter(function (k) { return CALM[k]; });
    if (!list.length) list = ["greet", "think"];
    if (!list.length) return null;
    var pick = list[Math.floor(Math.random() * list.length)];
    if (list.length > 1 && pick === lastMove) pick = list[(list.indexOf(pick) + 1) % list.length];
    return pick;
  }

  if (CHARACTER && (CHARACTER.moves || []).length) {
    var every = CHARACTER.moveEvery || 9000;
    var tick = function () {
      cycleTimer = null;
      if (mascot.style.display !== "none" && !document.hidden) playMove(nextMove());
      cycleTimer = window.setTimeout(tick, every + Math.random() * 2500);
    };
    cycleTimer = window.setTimeout(tick, Math.max(3400, every * 0.45));
  }

  var figure = qs("#sb-figure", mascot);
  var bubble = qs("#sb-bubble", mascot);
  var tipEl = qs("#sb-tip", mascot);

  /* a full-screen page can opt out of the dock with <body data-no-mascot> */
  if (store.get("sb.mascot.hidden") === "1" || document.body.hasAttribute("data-no-mascot")) {
    mascot.style.display = "none";
    document.documentElement.classList.add("sb-no-dock");
  }
  if (store.get("sb.tips.muted") === "1") { mascot.classList.add("is-quiet"); tipEl.textContent = ""; }

  var slimTimer = null;
  function collapse() {
    if (!bubble.hidden) return;
    mascot.classList.add("is-slim");
    document.documentElement.classList.add("sb-slim");
  }
  function expand() {
    window.clearTimeout(slimTimer);
    mascot.classList.remove("is-slim");
    document.documentElement.classList.remove("sb-slim");
  }
  /* Zeno only takes the wider strip while he has something to say */
  function say(text, holdMs) {
    if (!text) return false;
    tipEl.textContent = text;
    mascot.classList.remove("is-quiet");
    expand();
    window.clearTimeout(slimTimer);
    slimTimer = window.setTimeout(collapse, holdMs || 6000);
    return true;
  }

  function setTip() {
    tipEl.textContent = TIPS[page] || "";
    /* labels follow what the page actually has, so no button is a dead end */
    var readBtn = qs('[data-act="read"]', mascot);
    var expBtn = qs('[data-act="exp"]', mascot);
    if (readBtn) {
      readBtn.textContent = qs(".read-more") ? "اقرا أكتر"
        : (page === "episodes" ? "فوق للفلاتر" : "كل الحلقات");
    }
    if (expBtn) {
      expBtn.textContent = qs("#ep-experience") ? "عِش التجربة"
        : page === "experience" ? "رجوع للحلقة"
        : page === "home" ? "الحلقة المميزة" : "شوف الحلقات";
    }
    return TIPS[page] || "";
  }
  var openingLine = setTip();
  if (mascot.style.display !== "none") {
    if (openingLine && store.get("sb.tips.muted") !== "1") {
      expand();
      slimTimer = window.setTimeout(collapse, 6000);
    } else {
      tipEl.textContent = "";
      mascot.classList.add("is-quiet");   /* nothing to say on this page: no empty line either */
      collapse();
    }
  }

  /* The quick actions live in a sheet that rises from the dock, over a scrim.
     Zeno himself and his tip line sit in the dock, so neither ever lands on the
     page's own words. Close the sheet with its X, the scrim, Escape or the figure. */
  function bubbleHits() { return false; }
  function placeBubble() { return true; }

  var hideTimer = null;
  function openBubble() {
    if (mascot.style.display === "none") return;
    expand();
    bubble.hidden = false;
    scrim.classList.add("is-on");
    var close = qs("#sb-close", mascot);
    if (close) close.focus({ preventScroll: true });
  }
  function closeBubble() {
    bubble.hidden = true;
    scrim.classList.remove("is-on");
    window.clearTimeout(hideTimer);
    window.clearTimeout(slimTimer);
    slimTimer = window.setTimeout(collapse, 1400);
  }

  var resizeTick = null;
  function toggleBubble() {
    if (bubble.hidden) openBubble(); else closeBubble();
  }

  scrim.addEventListener("click", function () { closeBubble(); });
  var closeBtn = qs("#sb-close", mascot);
  if (closeBtn) closeBtn.addEventListener("click", function (e) { e.stopPropagation(); closeBubble(); });

  figure.addEventListener("click", function (e) {
    e.stopPropagation();
    react("happy");
    if (CHARACTER) playMove(nextMove());
  });
  /* the quick menu has its own button now: a tap on Zeno is only his voice */
  var menuBtn = qs("#sb-menu-btn", mascot);
  if (menuBtn) {
    menuBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      react("happy");
      toggleBubble();
      menuBtn.setAttribute("aria-expanded", bubble.hidden ? "false" : "true");
    });
  }
  document.addEventListener("click", function (e) {
    if (!bubble.hidden && !mascot.contains(e.target)) closeBubble();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") closeBubble();
  });

  /* reactions */
  var reactTimer = null;
  function react(kind) {
    if (reduce) return;
    var cls = kind === "scroll" ? "react-scroll" : "react-happy";
    figure.classList.remove("react-happy", "react-scroll");
    /* force restart */
    void figure.offsetWidth;
    figure.classList.add(cls);
    window.clearTimeout(reactTimer);
    reactTimer = window.setTimeout(function () { figure.classList.remove(cls); }, kind === "scroll" ? 900 : 700);
  }

  var lastHover = 0;
  document.addEventListener("pointerover", function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    if (t.closest("a,button,.ep-card,.chip,.filters button") && !mascot.contains(t)) {
      var now = Date.now();
      if (now - lastHover > 900) { lastHover = now; react("happy"); }
    }
  }, { passive: true });

  var scrollTick = null;
  window.addEventListener("scroll", function () {
    if (scrollTick) return;
    scrollTick = window.setTimeout(function () { scrollTick = null; }, 500);
    react("scroll");
  }, { passive: true });

  document.addEventListener("pointerdown", function (e) {
    if (mascot.contains(e.target)) return;
    burst(e.clientX, e.clientY);
  }, { passive: true });

  /* quick actions */
  function goExperience() {
    if (page === "experience") {
      if (window.history.length > 1) { window.history.back(); return true; }
      location.href = "episodes.html"; return true;
    }
    var cta = qs("#ep-experience");
    if (cta) {
      var href = cta.getAttribute("href");
      if (href && href !== "#") { location.href = href; return true; }
      cta.click(); return true;
    }
    if (page === "home") {
      var feat = qs("#featured-section");
      if (feat) { feat.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }); return true; }
    }
    return false;
  }
  function goRead() {
    var rm = qs(".read-more");
    if (rm) { if (/اقرا/.test(rm.textContent)) rm.click(); rm.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" }); return true; }
    return false;
  }
  function goTop() { window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" }); }

  qs(".sb-menu", mascot).addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (!b) return;
    var act = b.getAttribute("data-act");
    closeBubble();
    if (act === "top") { goTop(); return; }
    if (act === "exp") {
      if (goExperience()) return;
      location.href = page === "episodes" ? "#library-top" : "episodes.html";
      return;
    }
    if (act === "read") {
      if (goRead()) return;
      if (page === "episodes") { goTop(); return; }
      location.href = "episodes.html";
    }
  });

  qs(".sb-mini", mascot).addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (!b) return;
    var act = b.getAttribute("data-act");
    if (act === "mute") {
      var muted = store.get("sb.tips.muted") === "1";
      store.set("sb.tips.muted", muted ? "0" : "1");
      b.textContent = muted ? "اسكت النصايح" : "شغّل النصايح";
      mascot.classList.toggle("is-quiet", !muted);
    } else if (act === "hide") {
      store.set("sb.mascot.hidden", "1");
      mascot.style.display = "none";
      document.documentElement.classList.add("sb-no-dock");
      ambient.style.opacity = "0.55";
    }
  });

  /* Zeno says hello on his own: a wave inside the first two seconds, every page */
  if (mascot.style.display !== "none" && store.get("sb.mascot.hidden") !== "1") {
    window.setTimeout(function () {
      if (!document.hidden) playMove("greet");
    }, 1100);
  }

  /* the tip is one quiet line inside the dock: it needs no popup and can never
     land on the page's own buttons (the dock reserves its own space) */

  /* used by the character sheet page: a plain copy of the rig to place anywhere */
  function cloneFigure() {
    var f = figure.cloneNode(true);
    f.removeAttribute("id");
    f.classList.remove("react-happy", "react-scroll");
    return f;
  }
  window.SB_LIFE = {
    react: react, burst: burst, playMove: playMove,
    character: CHARACTER, outfits: Object.keys(OUTFITS), moves: Object.keys(MOVES),
    cloneFigure: cloneFigure,
    dressIn: function (root, key) { dressIn(root, OUTFITS[key] || null); },
    openBubble: openBubble, closeBubble: closeBubble, say: say
  };
})();

/* ---------------- Zeno's voice (site shell only) ----------------
   Six recorded lines live in assets/audio/zeno. The home screen starts with
   hello, then pick, then sub; an episode page starts with intro, then game,
   then sub. Once the pool is spent he cycles zeno_tap. Nothing plays before a
   tap, a new tap cuts the line that is playing, and the mute is the same key the
   game uses, so one preference covers the whole site. */
(function () {
  "use strict";
  var figure = document.getElementById("sb-figure");
  if (!figure) return;
  var DIR = "assets/audio/zeno/";
  var isEpisode = !!document.querySelector(".player-shell") || /episode\.html/i.test(location.pathname);
  var POOL = isEpisode ? ["ep_intro", "ep_game", "home_sub"] : ["home_hello", "home_pick", "home_sub"];
  var TAIL = "zeno_tap";
  var KEY = "sb.game.muted";
  var audio = new Audio();
  audio.preload = "none";
  var step = 0, playing = false;

  function isMuted() { try { return localStorage.getItem(KEY) === "1"; } catch (e) { return false; } }
  function paint() {
    var b = document.getElementById("sb-sound");
    if (!b) return;
    var m = isMuted();
    b.setAttribute("aria-pressed", m ? "true" : "false");
    b.classList.toggle("is-off", m);
    b.setAttribute("aria-label", m ? "صوت زينو مقفول — اضغط لتشغيله" : "صوت زينو شغال — اضغط لكتمه");
  }
  function stop() {
    playing = false;
    try { if (!audio.paused) audio.pause(); } catch (e) {}
    try { audio.currentTime = 0; } catch (e) {}
    figure.classList.remove("is-talking");
  }
  function speak() {
    if (isMuted()) { paint(); return; }
    var name = step < POOL.length ? POOL[step++] : TAIL;
    stop();
    audio.src = DIR + name + ".mp3";
    playing = true;
    figure.classList.add("is-talking");
    var p = audio.play();
    if (p && p.catch) p.catch(function () { playing = false; figure.classList.remove("is-talking"); });
  }
  audio.addEventListener("ended", stop);
  audio.addEventListener("error", stop);
  audio.addEventListener("pause", function () { if (!playing) figure.classList.remove("is-talking"); });
  figure.addEventListener("click", speak);

  var btn = document.getElementById("sb-sound");
  if (btn) btn.addEventListener("click", function (e) {
    e.stopPropagation();
    var m = !isMuted();
    try { localStorage.setItem(KEY, m ? "1" : "0"); } catch (err) {}
    if (window.SB_AUDIO && typeof window.SB_AUDIO.setMuted === "function") window.SB_AUDIO.setMuted(m);
    if (m) stop();
    paint();
  });
  window.addEventListener("storage", function (e) { if (e.key === KEY) paint(); });
  paint();
  window.SB_ZENO_VOICE = { speak: speak, stop: stop, muted: isMuted };
})();
