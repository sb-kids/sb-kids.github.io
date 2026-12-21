/* SB — Zeno's body language, face and voice.
   Ten whole-body actions with anticipation → action → settle, each with its own
   sound, driven by the game's events. Runs on any rig that exposes the same
   userData hooks (head, body, armL, armR, mouth, brows, tips). */
(function () {
  "use strict";
  var Z = {};
  var rig = null, AUD = null, T = 0, action = null, idleT = 0, lastIdle = 0;

  /* tiny tween helper: run steps of [duration, props] */
  function makeRunner() {
    return { list: [], t: 0 };
  }
  function ease(t) { return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t; }

  function base() {
    var u = rig.userData;
    return {
      y: u.body.position.y, rz: u.body.rotation.z, rx: u.body.rotation.x,
      hy: u.head.rotation.y, hx: u.head.rotation.x, hz: u.head.rotation.z,
      alx: u.armL.rotation.x, alz: u.armL.rotation.z,
      arx: u.armR.rotation.x, arz: u.armR.rotation.z,
      sy: u.body.scale.y, sx: u.body.scale.x
    };
  }
  var B = null;
  function pose(p, w) {
    var u = rig.userData, b = B || (B = base());
    w = w === undefined ? 1 : w;
    function L(a, b2) { return a + (b2 - a) * w; }
    u.body.position.y = L(b.y, p.y === undefined ? b.y : p.y);
    u.body.rotation.z = L(b.rz, p.rz === undefined ? b.rz : p.rz);
    u.body.rotation.x = L(b.rx, p.rx === undefined ? b.rx : p.rx);
    u.head.rotation.y = L(b.hy, p.hy === undefined ? b.hy : p.hy);
    u.head.rotation.x = L(b.hx, p.hx === undefined ? b.hx : p.hx);
    u.head.rotation.z = L(b.hz, p.hz === undefined ? b.hz : p.hz);
    u.armL.rotation.x = L(b.alx, p.alx === undefined ? b.alx : p.alx);
    u.armL.rotation.z = L(b.alz, p.alz === undefined ? b.alz : p.alz);
    u.armR.rotation.x = L(b.arx, p.arx === undefined ? b.arx : p.arx);
    u.armR.rotation.z = L(b.arz, p.arz === undefined ? b.arz : p.arz);
    u.body.scale.y = L(b.sy, p.sy === undefined ? b.sy : p.sy);
    u.body.scale.x = L(b.sx, p.sx === undefined ? b.sx : p.sx);
  }

  /* faces: mouth arc + brows */
  var FACES = {
    happy:    { mouth: [1, 1, 0], brow: 0.0 },
    excited:  { mouth: [1.25, 1.9, 0], brow: -0.06 },
    laugh:    { mouth: [1.35, 2.4, 0], brow: -0.03 },
    sad:      { mouth: [1.0, 1.0, Math.PI], brow: 0.03 },
    cry:      { mouth: [1.1, 1.4, Math.PI], brow: 0.05 },
    surprised:{ mouth: [0.55, 1.9, 0], brow: -0.08 },
    think:    { mouth: [0.8, 0.7, 0.4], brow: -0.02 },
    proud:    { mouth: [1.15, 1.2, 0], brow: -0.02 },
    sulk:     { mouth: [0.9, 0.8, Math.PI], brow: 0.04 }
  };
  Z.face = function (name) {
    if (!rig) return;
    var f = FACES[name] || FACES.happy, u = rig.userData;
    if (u.mouth) {
      u.mouth.scale.set(f.mouth[0], f.mouth[1], 1);
      u.mouth.rotation.z = f.mouth[2] ? Math.PI : 0;
    }
    if (u.brows) for (var i = 0; i < u.brows.length; i++) u.brows[i].position.y = 0.062 + f.brow;
  };

  /* actions: list of {d: seconds, p: pose, face: name, s: sound} */
  var ACTIONS = {
    idle:    [{ d: .6, p: {}, face: "happy" }],
    wave:    [{ d: .18, p: { arx: -0.9, arz: -0.5 }, face: "happy" },
              { d: .22, p: { arx: -1.5, arz: -0.9 }, face: "happy" },
              { d: .18, p: { arx: -1.5, arz: -0.5 } }, { d: .18, p: { arx: -1.5, arz: -0.9 } },
              { d: .18, p: { arx: -1.5, arz: -0.5 } }, { d: .3, p: {}, face: "happy" }],
    laugh:   [{ d: .14, p: { y: -0.03, sy: .96 }, face: "laugh" },
              { d: .16, p: { y: 0.04, hx: -0.35, rx: -0.12 }, face: "laugh" },
              { d: .16, p: { y: 0.0, hx: -0.15, rx: 0.05 }, face: "laugh" },
              { d: .16, p: { y: 0.04, hx: -0.35, rx: -0.12 }, face: "laugh" },
              { d: .16, p: { y: 0.0, hx: -0.15, rx: 0.05 }, face: "laugh" },
              { d: .3, p: {}, face: "happy" }],
    cheer:   [{ d: .16, p: { y: -0.05, sy: .92 }, face: "excited" },
              { d: .22, p: { y: 0.12, alx: -2.2, arx: -2.2, alz: -0.4, arz: 0.4 }, face: "excited" },
              { d: .18, p: { y: 0.0, alx: -2.2, arx: -2.2 }, face: "excited" },
              { d: .2, p: { y: 0.1, alx: -2.4, arx: -2.4 }, face: "excited" },
              { d: .3, p: {}, face: "proud" }],
    jump:    [{ d: .18, p: { y: -0.06, sy: .88, sx: 1.08 }, face: "excited" },
              { d: .26, p: { y: 0.18, sy: 1.06, sx: .96 }, face: "excited" },
              { d: .22, p: { y: 0.02, sy: .92, sx: 1.06 }, face: "happy" },
              { d: .26, p: {}, face: "happy" }],
    bump:    [{ d: .1, p: { rx: -0.22, y: 0.03 }, face: "surprised" },
              { d: .16, p: { rx: 0.16, y: -0.02 }, face: "surprised" },
              { d: .2, p: { rx: -0.06 }, face: "sad" }, { d: .3, p: {}, face: "happy" }],
    knocked: [{ d: .1, p: { rx: 0.3, rz: 0.18, y: -0.02 }, face: "surprised" },
              { d: .26, p: { rx: 0.14, rz: 0.1 }, face: "sad" },
              { d: .34, p: {}, face: "sad" }],
    sulk:    [{ d: .3, p: { hx: 0.28, hy: 0.2, y: -0.03, alx: 0.9, arx: 0.9, alz: 0.6, arz: -0.6 }, face: "sulk" },
              { d: 1.1, p: { hx: 0.3, hy: 0.18, y: -0.03, alx: 0.9, arx: 0.9, alz: 0.6, arz: -0.6 }, face: "sulk" },
              { d: .3, p: {}, face: "happy" }],
    cry:     [{ d: .25, p: { hx: 0.3, y: -0.04, sy: .95 }, face: "cry" },
              { d: .3, p: { hx: 0.34, y: -0.05, sy: .93 }, face: "cry" },
              { d: .3, p: { hx: 0.28, y: -0.04, sy: .96 }, face: "cry" },
              { d: .5, p: {}, face: "sad" }],
    think:   [{ d: .25, p: { hz: 0.22, hy: -0.18, arx: -1.1, arz: 0.4 }, face: "think" },
              { d: .9, p: { hz: 0.26, hy: -0.2, arx: -1.15, arz: 0.4 }, face: "think" },
              { d: .3, p: {}, face: "happy" }],
    dance:   [{ d: .16, p: { rz: 0.18, y: 0.03, alx: -1.4, arx: -1.4, alz: -0.6, arz: 0.6 }, face: "excited" },
              { d: .16, p: { rz: -0.18, y: 0.0, alx: -1.0, arx: -1.8 }, face: "excited" },
              { d: .16, p: { rz: 0.18, y: 0.03, alx: -1.8, arx: -1.0 }, face: "excited" },
              { d: .16, p: { rz: -0.18, y: 0.0, alx: -1.4, arx: -1.4 }, face: "excited" },
              { d: .16, p: { rz: 0.14, y: 0.05, alx: -2.0, arx: -2.0 }, face: "excited" },
              { d: .3, p: {}, face: "proud" }],
    nod:     [{ d: .16, p: { hx: 0.2 }, face: "happy" }, { d: .16, p: { hx: -0.05 } }, { d: .2, p: {}, face: "happy" }]
  };

  var SOUNDS = {
    wave: function (a) { a.tick(760, 0.09, 0.16); setTimeout(function () { a.tick(980, 0.09, 0.14); }, 110); },
    laugh: function (a) { [520, 470, 520, 470].forEach(function (f, i) { setTimeout(function () { a.tick(f, 0.07, 0.13); }, i * 110); }); },
    cheer: function (a) { [660, 830, 990, 1320].forEach(function (f, i) { setTimeout(function () { a.tick(f, 0.14, 0.16); }, i * 100); }); },
    jump: function (a) { a.tick(420, 0.1, 0.12); setTimeout(function () { a.tick(760, 0.1, 0.12); }, 120); },
    bump: function (a) { a.impact(); },
    knocked: function (a) { a.impact(); setTimeout(function () { a.tick(220, 0.16, 0.12); }, 140); },
    sulk: function (a) { a.tick(300, 0.2, 0.1); setTimeout(function () { a.tick(240, 0.22, 0.1); }, 180); },
    cry: function (a) { [420, 360, 300].forEach(function (f, i) { setTimeout(function () { a.tick(f, 0.24, 0.1); }, i * 220); }); },
    think: function (a) { a.tick(600, 0.07, 0.09); },
    dance: function (a) { [520, 660, 520, 660, 780].forEach(function (f, i) { setTimeout(function () { a.tick(f, 0.08, 0.12); }, i * 130); }); },
    nod: function (a) { a.tick(640, 0.07, 0.1); }
  };

  Z.attach = function (rigObj, audio) {
    rig = rigObj; AUD = audio || window.SB_AUDIO;
    B = base();
    Z.face("happy");
    return Z;
  };

  Z.play = function (name) {
    if (!rig || !ACTIONS[name]) return;
    action = { name: name, steps: ACTIONS[name], i: 0, t: 0 };
    if (SOUNDS[name] && AUD) SOUNDS[name](AUD);
  };
  Z.update = function (dt) {
    if (!rig) return;
    T += dt;
    if (action) {
      var st = action.steps[action.i];
      action.t += dt;
      var k = Math.min(1, action.t / st.d);
      pose(st.p, ease(k));
      if (st.face) Z.face(st.face);
      if (action.t >= st.d) { action.i++; action.t = 0; if (action.i >= action.steps.length) { action = null; B = null; Z.face("happy"); } }
    } else {
      /* gentle idle breathing + the occasional small action */
      var u = rig.userData;
      u.body.position.y = Math.sin(T * 1.6) * 0.006;
      u.head.rotation.z = Math.sin(T * 0.9) * 0.04;
      u.armL.rotation.x = Math.sin(T * 1.2) * 0.05;
      u.armR.rotation.x = -Math.sin(T * 1.2) * 0.05;
      idleT += dt;
      if (idleT - lastIdle > 7.5) { lastIdle = idleT; Z.play(["wave", "think", "nod", "laugh"][Math.floor(Math.random() * 4)]); }
    }
  };

  /* voice: the browser's Arabic voice when it exists, a warm blip when it does not */
  Z.speak = function (text) {
    if (!text || !AUD || AUD.muted) return;
    try {
      if (!window.speechSynthesis) { if (AUD.blip) AUD.blip(); return; }
      var voices = window.speechSynthesis.getVoices() || [];
      var ar = null;
      for (var i = 0; i < voices.length; i++) if (/^ar/i.test(voices[i].lang)) { ar = voices[i]; break; }
      if (!ar) { if (AUD.blip) AUD.blip(); return; }
      var u = new SpeechSynthesisUtterance(text);
      u.voice = ar; u.lang = ar.lang; u.rate = 1.06; u.pitch = 1.35; u.volume = 0.9;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    } catch (e) { if (AUD.blip) AUD.blip(); }
  };
  window.SB_ZENO = Z;
})();
