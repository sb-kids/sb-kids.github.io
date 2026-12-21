/* SB game audio — everything is synthesised with Web Audio, so the site ships
   no sound files. Starts only after the first user gesture (browser rule). */
(function () {
  "use strict";
  var A = { ctx: null, master: null, muted: false, ambient: null, roar: null, level: 0.72, ducked: false };
  try { A.muted = localStorage.getItem("sb.game.muted") === "1"; } catch (e) {}

  A.init = function () {
    if (A.ctx) { if (A.ctx.state === "suspended") A.ctx.resume(); return; }
    var C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    A.ctx = new C();
    A.master = A.ctx.createGain();
    A.master.gain.value = A.muted ? 0 : A.level;
    A.master.connect(A.ctx.destination);
  };
  A.setMuted = function (m) {
    A.muted = !!m;
    try { localStorage.setItem("sb.game.muted", m ? "1" : "0"); } catch (e) {}
    if (A.master) A.master.gain.setTargetAtTime(m ? 0 : (A.ducked ? A.level * 0.4 : A.level), A.ctx.currentTime, 0.05);
    return A.muted;
  };
  function now() { return A.ctx ? A.ctx.currentTime : 0; }
  function env(g, t, a, d, peak) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function osc(type, freq, t, dur) {
    var o = A.ctx.createOscillator(), g = A.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    o.connect(g); g.connect(A.master);
    o.start(t); o.stop(t + dur + 0.05);
    return { o: o, g: g };
  }

  /* the first tap has to make a sound on its own */
  A.hello = function () {
    if (!A.ctx || !A.master) return;
    var t = now();
    [523.25, 659.25, 783.99].forEach(function (f, i) {
      var n = osc("sine", f, t + i * 0.07, 0.16);
      env(n.g, t + i * 0.07, 0.01, 0.14, 0.22);
    });
  };

  /* short UI tick */
  A.tick = function (freq, dur, vol) {
    if (!A.ctx) return;
    var t = now(), n = osc("sine", freq || 880, t, dur || 0.06);
    env(n.g, t, 0.004, dur || 0.06, vol || 0.18);
  };
  A.blip = function () {
    if (!A.ctx) return;
    var t = now();
    var n = osc("triangle", 520, t, 0.12);
    n.o.frequency.exponentialRampToValueAtTime(660, t + 0.09);
    env(n.g, t, 0.01, 0.12, 0.13);
  };
  A.countdown = function (step) { A.tick(420 + step * 90, 0.12, 0.22); };
  A.window = function () { A.tick(1180, 0.16, 0.26); setTimeout(function () { A.tick(1480, 0.14, 0.2); }, 90); };
  A.laser = function () {
    if (!A.ctx) return;
    var t = now(), n = osc("sawtooth", 1400, t, 0.16), f = A.ctx.createBiquadFilter();
    f.type = "bandpass"; f.frequency.value = 1800; f.Q.value = 4;
    n.o.disconnect(); n.o.connect(f); f.connect(n.g);
    n.o.frequency.exponentialRampToValueAtTime(320, t + 0.14);
    env(n.g, t, 0.004, 0.15, 0.16);
  };
  A.impact = function () {
    if (!A.ctx) return;
    var t = now(), n = osc("square", 120, t, 0.3), f = A.ctx.createBiquadFilter();
    f.type = "lowpass"; f.frequency.value = 420;
    n.o.disconnect(); n.o.connect(f); f.connect(n.g);
    n.o.frequency.exponentialRampToValueAtTime(48, t + 0.28);
    env(n.g, t, 0.006, 0.3, 0.3);
  };
  A.boom = function () {
    if (!A.ctx) return;
    var t = now(), n = osc("sawtooth", 220, t, 0.4), f = A.ctx.createBiquadFilter();
    f.type = "lowpass"; f.frequency.value = 900;
    n.o.disconnect(); n.o.connect(f); f.connect(n.g);
    n.o.frequency.exponentialRampToValueAtTime(60, t + 0.35);
    env(n.g, t, 0.005, 0.4, 0.22);
  };
  A.grab = function () {
    if (!A.ctx) return;
    var t = now(), n = osc("sine", 300, t, 0.2);
    n.o.frequency.exponentialRampToValueAtTime(520, t + 0.18);
    env(n.g, t, 0.01, 0.2, 0.2);
  };
  A.release = function () {
    if (!A.ctx) return;
    var t = now(), n = osc("sine", 460, t, 0.25);
    n.o.frequency.exponentialRampToValueAtTime(180, t + 0.22);
    env(n.g, t, 0.01, 0.25, 0.16);
  };
  A.confirm = function () {
    if (!A.ctx) return;
    [660, 880, 1180].forEach(function (f, i) { setTimeout(function () { A.tick(f, 0.18, 0.2); }, i * 110); });
  };
  /* engine: filtered noise + low saw, gain follows thrust */
  A.engine = function (on) {
    if (!A.ctx || !A.master) return;
    if (!on && !A.roar) return;
    if (on && !A.roar) {
      var t = now();
      var len = A.ctx.sampleRate * 2, buf = A.ctx.createBuffer(1, len, A.ctx.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * 0.6;
      var src = A.ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      var lp = A.ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 420; lp.Q.value = 0.8;
      var g = A.ctx.createGain(); g.gain.value = 0.0001;
      src.connect(lp); lp.connect(g); g.connect(A.master);
      src.start(t);
      var sub = osc("sawtooth", 46, t, 9999), sg = sub.g;
      sub.o.frequency.value = 46;
      sg.gain.setValueAtTime(0.0001, t);
      A.roar = { src: src, g: g, sub: sub, sg: sg, lp: lp };
      g.gain.setTargetAtTime(0.22, t, 0.25);
      sg.gain.setTargetAtTime(0.09, t, 0.25);
    } else if (!on && A.roar) {
      var t2 = now(), r = A.roar;
      r.g.gain.setTargetAtTime(0.0001, t2, 0.3);
      r.sg.gain.setTargetAtTime(0.0001, t2, 0.3);
      setTimeout(function () { try { r.src.stop(); r.sub.o.stop(); } catch (e) {} }, 900);
      A.roar = null;
    }
  };
  A.thrust = function (level) {
    if (!A.roar) return;
    var t = now();
    A.roar.g.gain.setTargetAtTime(0.1 + level * 0.2, t, 0.08);
    A.roar.lp.frequency.setTargetAtTime(320 + level * 500, t, 0.1);
  };
  /* quiet bed so space is never silent */
  /* the running drone is kept on A._amb: A.ambient is this function, so using the
     same name for the state made the guard `!A.ambient` always false and the
     ambience never started */
  A._amb = null;
  A.ambient = function (on) {
    if (!A.ctx) return;
    if (on && !A._amb) {
      var t = now(), g = A.ctx.createGain(); g.gain.value = 0.0001;
      g.connect(A.master);
      var a = A.ctx.createOscillator(), b = A.ctx.createOscillator();
      a.type = "sine"; b.type = "sine";
      a.frequency.value = 55; b.frequency.value = 82.5;
      var lfo = A.ctx.createOscillator(), lg = A.ctx.createGain();
      lfo.frequency.value = 0.07; lg.gain.value = 6;
      lfo.connect(lg); lg.connect(b.frequency);
      a.connect(g); b.connect(g); a.start(t); b.start(t); lfo.start(t);
      g.gain.setTargetAtTime(0.05, t, 1.2);
      A._amb = { g: g, a: a, b: b, lfo: lfo };
    } else if (!on && A._amb) {
      var t2 = now(), s = A._amb;
      s.g.gain.setTargetAtTime(0.0001, t2, 0.8);
      setTimeout(function () { try { s.a.stop(); s.b.stop(); s.lfo.stop(); } catch (e) {} }, 2200);
      A._amb = null;
    }
  };
  /* Zeno talking: pull the bed down so the narration sits clearly above it on a phone speaker */
  A.duck = function (on) {
    A.ducked = !!on;
    if (!A.ctx || !A.master || A.muted) return;
    A.master.gain.setTargetAtTime(on ? A.level * 0.4 : A.level, A.ctx.currentTime, 0.08);
  };
  window.SB_AUDIO = A;
})();
