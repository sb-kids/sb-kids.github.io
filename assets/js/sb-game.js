/* SB — playable mission (three.js r134, UMD). One game per episode, defined in
   data/episodes.js under `game`. Stages: launch → flight → sampling → result. */
(function () {
  "use strict";
  var W = window.SB_WORLD, T = window.SB_TEX;
  var q = new URLSearchParams(location.search);
  var epId = q.get("ep") || q.get("id") || "bennu";
  var eps = (window.SB_DATA && window.SB_DATA.episodes) || [];
  var EP = null;
  for (var i = 0; i < eps.length; i++) if (eps[i].id === epId) EP = eps[i];
  var CFG = (EP && EP.game) || {};
  var NAME = CFG.target || "بينو";
  var SITE = CFG.site || "Nightingale";
  var GNAME = CFG.title || "مهمة بينو";
  var GNAME_EN = CFG.titleEn || "Mission Bennu";
  var FACTS = CFG.facts || ["بينو كويكب عرضه نص كيلومتر، ودورته حول نفسه 4.3 ساعة."];

  var BUILD = "build 2026-12-22 · 16:37";
  var $ = function (s) { return document.querySelector(s); };
  var LG = window.SB_LANG || null;
  function TR(k, fallback) { var v = LG ? LG.t(k) : k; return v === k && fallback ? fallback : v; }
  function isEN() { return !!(LG && LG.lang === "en"); }
  /* the game's own sentences: Arabic is the source, English lives in i18n.msg */
  function M(ar) {
    if (!isEN()) return ar;
    var EN = (window.SB_I18N && window.SB_I18N.en) || {};
    var d = (EN.game && EN.game.msg) || EN.msg || {};
    if (d[ar]) return d[ar];
    /* messages built from a prefix + a value ("محاولة 2 من 3") */
    var best = "", out = null;
    for (var k in d) {
      if (k.length > best.length && ar.indexOf(k) === 0) { best = k; out = d[k]; }
    }
    if (out) return out + ar.slice(best.length);
    return ar;
  }
  var body = document.body;
  var el = {
    loader: $("#g-loading"), bar: $("#g-loadbar"), stageName: $("#g-stagename"),
    objective: $("#g-objective"), fact: $("#g-fact"), fuel: $("#g-fuel"), fuelBar: $("#g-fuelbar"),
    hull: $("#g-hull"), hullBar: $("#g-hullbar"), attempts: $("#g-attempts"), progress: $("#g-progress"), progressBar: $("#g-progressbar"),
    arm: $("#g-arm"), armBar: $("#g-armbar"), align: $("#g-align"), toast: $("#g-toast"), ring: $("#g-ring"),
    ringArc: $("#g-ring-arc"), launch: $("#g-launch"), timer: $("#g-timer"), lights: $("#g-lights"),
    result: $("#g-result"), resultTitle: $("#g-result-title"), resultBody: $("#g-result-body"),
    retry: $("#g-retry"), back: $("#g-back"), rotate: $("#g-rotate"), flash: $("#g-flash"),
    fire: $("#g-fire"), score: $("#g-score"), stageTag: $("#g-stagetag"),
    start: $("#g-start"), play: $("#g-play"), openSettings: $("#g-open-settings"),
    settings: $("#g-settings"), setSound: $("#g-set-sound"), setQuality: $("#g-set-quality"), setVoice: $("#g-set-voice"),
    setFull: $("#g-set-full"), setLang: $("#g-set-lang"), closeSettings: $("#g-close-settings"),
    audio: $("#g-audio"), full: $("#g-full"), armZone: $("#g-armzone"), startAudio: $("#g-start-audio"), nameInput: $("#g-name"),
    bombs: $("#g-bombs"), laserLvl: $("#g-laserlvl"), shield: $("#g-shieldt"), bombBtn: $("#g-bomb"), mark: $("#g-mark"),
    chapter: $("#g-chapter"), chapterName: $("#g-chaptername"), edge: $("#g-edge"), boss: $("#g-boss"), bossBar: $("#g-bossbar"), bossHp: $("#g-bosshp"),
    scope: $("#g-scope"), scImg: $("#sc-img"), scField: $("#sc-field"), scCredit: $("#sc-credit"), scWall: $("#sc-wall"), scFocus: $("#sc-focus"), scMsg: $("#sc-msg"),
    boardWrap: document.querySelector("[data-board-wrap]"), labPanel: $("#g-lab"),
    loadPct: $("#g-loadpct"), loadNote: $("#g-loadnote"), build: $("#g-build"), startNote: $("#g-start-audio")
  };

  var hasWebGL = (function () {
    try { var c = document.createElement("canvas"); return !!(window.WebGLRenderingContext && (c.getContext("webgl") || c.getContext("experimental-webgl"))); }
    catch (e) { return false; }
  })();
  if (!hasWebGL || !window.THREE) {
    if (el.loader) el.loader.innerHTML = '<div class="g-nogl">المتصفح مش بيدعم WebGL، فالتجربة مش هتشتغل هنا. جرّب Chrome أو Safari حديث.</div>';
    return;
  }

  var canvas = $("#g-canvas");
  var renderer = W.renderer(canvas);
  canvas.addEventListener("webglcontextlost", function (e) {
    e.preventDefault();
    if (el.toast) toast("الرسم اتوقف لحظة… بنحاول نرجّعه", 4000);
  }, false);
  canvas.addEventListener("webglcontextrestored", function () {
    try { renderer.setPixelRatio(basePR); resize(); } catch (err) {}
    if (el.toast) toast("رجعنا", 1500);
  }, false);
  var basePR = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(basePR);
  var env = W.envMap(renderer);

  /* ---------- ground scene ---------- */
  var sceneGround = new THREE.Scene();
  sceneGround.fog = new THREE.FogExp2(0x060a12, 0.012);
  var camG = new THREE.PerspectiveCamera(46, 1, 0.1, 400);
  camG.position.set(6.4, 5.4, 15.6);
  camG.lookAt(0, 5.4, 0);
  sceneGround.add(new THREE.HemisphereLight(0x1a2b3f, 0x02040a, 0.28));
  var sunG = new THREE.DirectionalLight(0x9fc4e8, 0.55); sunG.position.set(-8, 12, 6); sceneGround.add(sunG);
  var moonRim = new THREE.DirectionalLight(0xffd9a0, 0.16); moonRim.position.set(6, 3, -8); sceneGround.add(moonRim);
  var pad = W.pad();
  sceneGround.add(pad.group);
  var groundStars = W.space(sceneGround);

  /* ---------- space scene ---------- */
  var sceneSpace = new THREE.Scene();
  sceneSpace.fog = null;
  var camS = new THREE.PerspectiveCamera(55, 1, 0.05, 900);
  camS.position.set(0, 0, 0);
  sceneSpace.add(camS);   /* camera children (reticle, bolts, sparks) only render if the camera is in the graph */
  sceneSpace.add(new THREE.AmbientLight(0x14202c, 0.55));
  var hemi = new THREE.HemisphereLight(0x14283c, 0x000000, 0.14); sceneSpace.add(hemi);
  var sunS = new THREE.DirectionalLight(0xfff4e2, 3.1); sunS.position.set(-1.1, 0.55, -0.4).normalize().multiplyScalar(60); sceneSpace.add(sunS);
  /* one hard sun, a real terminator, and almost nothing on the shadow side */
  var fill = new THREE.DirectionalLight(0x1a3550, 0.12); fill.position.set(1, -0.35, 0.9); sceneSpace.add(fill);
  var space = W.space(sceneSpace);

  var sceneLab = new THREE.Scene();
  sceneLab.fog = null;
  var camL = new THREE.PerspectiveCamera(48, 1, 0.05, 200);
  camL.position.set(0, 0.15, 3.4);
  camL.lookAt(0, -0.35, 0);
  sceneLab.add(camL);
  sceneLab.add(new THREE.AmbientLight(0x2a3d52, 0.9));
  var labKey = new THREE.DirectionalLight(0xdff0ff, 1.5); labKey.position.set(1.6, 3.2, 3.4); sceneLab.add(labKey);
  var labRim = new THREE.PointLight(0x4be3d3, 0.7, 8); labRim.position.set(-2.2, 0.4, 1.6); sceneLab.add(labRim);
  var lab = W.lab();
  sceneLab.add(lab);

  var cockpit = W.cockpit();
  sceneSpace.add(cockpit.group);
  var zeno = W.zeno();
  /* he sits at the left seat, at crew scale, behind the console edge */
  zeno.position.set(-0.84, -0.66, -1.74);
  zeno.rotation.y = 0.34;
  zeno.scale.setScalar(0.72);
  (function seat() {
    var seatMat = new THREE.MeshStandardMaterial({ color: 0x2a3340, roughness: 0.72, metalness: 0.35, envMap: env, envMapIntensity: 0.4 });
    var pan = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.06, 0.32), seatMat);
    pan.position.set(-0.84, -0.74, -1.74); sceneSpace.add(pan);
    var back = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 0.06), seatMat);
    back.position.set(-0.84, -0.54, -1.9); back.rotation.x = -0.12; sceneSpace.add(back);
    var post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.3, 12), seatMat);
    post.position.set(-0.84, -0.9, -1.74); sceneSpace.add(post);
  })();
  /* his materials match the cabin: matte cloth, the same environment, no plastic highlight */
  zeno.traverse(function (o) {
    if (!o.isMesh || !o.material || !o.material.isMeshStandardMaterial) return;
    o.material.envMap = env;
    o.material.envMapIntensity = 0.35;
    if (o.material.roughness < 0.7) o.material.roughness = 0.78;
    if (o.material.metalness > 0.2) o.material.metalness = 0.25;
    o.material.needsUpdate = true;
  });
  var consoleGlow = new THREE.PointLight(0x8fe3ff, 0.5, 2.4);
  consoleGlow.position.set(-0.5, -0.9, -1.35);
  sceneSpace.add(consoleGlow);
  var zShadow = new THREE.Mesh(new THREE.CircleGeometry(0.22, 32), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false }));
  zShadow.rotation.x = -Math.PI / 2;
  zShadow.position.set(-0.84, -0.93, -1.74); zShadow.scale.setScalar(0.8);
  sceneSpace.add(zShadow);
  var zenoLight = new THREE.PointLight(0xbfe4ff, 0.7, 3.2);
  zenoLight.position.set(-0.75, -0.2, -1.25);
  sceneSpace.add(zenoLight);
  sceneSpace.add(zeno);
  if (ZENO) ZENO.attach(zeno, window.SB_AUDIO);
  var arm = W.arm();
  arm.position.set(0.34, -0.04, -1.35);
  arm.scale.setScalar(0.95);
  arm.visible = false;
  sceneSpace.add(arm);
  var armLight = new THREE.PointLight(0xdff2ff, 0.7, 2.0);
  armLight.position.set(0.06, -0.5, -0.75);
  sceneSpace.add(armLight);

  /* asteroid + site live in their own group so the whole body can drift */
  var bennuGroup = new THREE.Group();
  sceneSpace.add(bennuGroup);
  var bennu = null, standIn = null, siteMarker = W.site(0.2);
  bennuGroup.add(siteMarker);
  siteMarker.position.set(0.28, 0.86, 0.34);
  siteMarker.lookAt(0.28 * 3, 0.86 * 3, 0.34 * 3);

  /* earth for the departure shot */
  var earth = null;

  /* ---------- state ---------- */
  var S = {
    stage: "load", t: 0, fuel: 100, hull: 100, progress: 0, score: 0,
    oxygen: 100, leak: 0, stageWarn: 0, attempts: 3, attempt: 1, exploding: 0,
    launchScore: 0, hits: 0, kills: 0, samples: 0, enemies: [], bullets: [], enemyT: 8,
    fx: [], pickups: [], pickT: 4, bombs: 0, laserLvl: 0, shield: 0,
    marked: null, markPoint: null, chapter: 1, chapterScores: [], labDone: 0, labRead: {}, pendingNext: null,
    ship: { x: 0, y: 0, vx: 0, vy: 0 },
    armPos: 0, armDir: 0, holding: false, stowed: false,
    aim: { x: 0, y: -0.05 },
    launchQ: 0, launchVerdict: "", hazards: [], shots: [], spawnT: 0, hitT: 0,
    quality: 1, frames: 0, frameT: 0, running: false
  };
  var CHAPTERS = [
    { n: 1, ar: "الإطلاق", en: "Launch", objAr: "انطلق من سطح بينو في الوقت المناسب، وافتح طريقك في الفضا", objEn: "Launch from Bennu's surface on time and clear your path through space" },
    { n: 2, ar: "العينة والرجوع", en: "Sample and return", objAr: "ظبّط المركبة على موقع Nightingale، نزّل الذراع، وخُد العينة", objEn: "Line up on Nightingale, lower the arm and take the sample" },
    { n: 3, ar: "المعمل", en: "The lab", objAr: "افحص العينة: الكربون، طين الماء، والفوسفات", objEn: "Analyse the sample: carbon, water-bearing clay and phosphate" }
  ];
  function chapterInfo(n) { for (var i = 0; i < CHAPTERS.length; i++) if (CHAPTERS[i].n === n) return CHAPTERS[i]; return CHAPTERS[0]; }
  function loadProgress() {
    try {
      var raw = localStorage.getItem("sb.game.progress");
      if (!raw) return;
      var pr = JSON.parse(raw);
      if (pr && pr.chapter >= 1 && pr.chapter <= 3) { S.chapter = pr.chapter; S.chapterScores = pr.scores || []; S.labDone = pr.labDone || 0; S.labRead = pr.labRead || {}; }
    } catch (e) {}
  }
  function saveProgress() {
    try { localStorage.setItem("sb.game.progress", JSON.stringify({ chapter: S.chapter, scores: S.chapterScores, labDone: S.labDone, labRead: S.labRead || {} })); } catch (e) {}
  }
  function paintChapter() {
    loadZ();
    if (el.chapter) el.chapter.textContent = (isEN() ? "Ch " : "فصل ") + S.chapter + "/3";
    if (el.chapterName) el.chapterName.textContent = isEN() ? chapterInfo(S.chapter).en : chapterInfo(S.chapter).ar;
    var info = chapterInfo(S.chapter);
    if (el.objective) el.objective.textContent = isEN() ? info.objEn : info.objAr;
  }
  var RAW_AUD = window.SB_AUDIO || {};
  function sfx(name, a) { try { if (RAW_AUD && typeof RAW_AUD[name] === "function") RAW_AUD[name](a); } catch (e) {} }
  var AUD = { init: function () { sfx("init"); }, setMuted: function (m) { sfx("setMuted", m); }, tick: function (f, d, v) { sfx("tick", f, d, v); },
    blip: function () { sfx("blip"); }, engine: function (on) { sfx("engine", on); }, ambient: function (on) { sfx("ambient", on); },
    laser: function () { sfx("laser"); }, boom: function () { sfx("boom"); }, impact: function () { sfx("impact"); },
    grab: function () { sfx("grab"); }, release: function () { sfx("release"); }, confirm: function () { sfx("confirm"); },
    window: function () { sfx("window"); }, countdown: function (n) { sfx("countdown", n); }, thrust: function (v) { sfx("thrust", v); },
    ctx: null, muted: false };
  Object.defineProperty(AUD, "ctx", { get: function () { return RAW_AUD.ctx || null; } });
  var Z = {};
  function loadZ() { Z = zenoPack(); }
  function zenoPack() {
    if (isEN() && EP && EP.en && EP.en.game && EP.en.game.zeno) return EP.en.game.zeno;
    return CFG.zeno || {};
  }
  var ZENO = window.SB_ZENO;
  var zEl = $("#g-zeno"), zText = $("#g-zeno-text"), zTimer = null, zLast = "";
  function zenoAct(name) { if (ZENO) ZENO.play(name); }
  var VOICE = { last: null, ok: null };
  function voiceFor(lang) {
    var syn = window.speechSynthesis;
    if (!syn || !syn.getVoices) return null;
    var vs = syn.getVoices() || [];
    var want = lang === "en" ? /^en/i : /^ar/i;
    for (var i = 0; i < vs.length; i++) if (want.test(vs[i].lang || "")) return vs[i];
    return null;
  }
  function stopVoice() {
    try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {}
    VOICE.last = null;
  }
  function speak(text) {
    if (!SET.voice || !text) return false;
    var syn = window.speechSynthesis;
    if (!syn || typeof window.SpeechSynthesisUtterance !== "function") return false;
    try {
      var v = voiceFor(isEN() ? "en" : "ar");
      if (!v) return false;                       /* no voice in this language: stay quiet, never speak the wrong one */
      syn.cancel();                               /* a new line cuts the one before it */
      var u = new SpeechSynthesisUtterance(text);
      u.voice = v; u.lang = v.lang; u.rate = 1.06; u.pitch = 1.5; u.volume = 0.95;
      u.onstart = function () { VOICE.last = text; };
      syn.speak(u);
      return true;
    } catch (e) { return false; }
  }
  /* ---------- Zeno's voice: real clips first, speech synthesis only as the fallback ---------- */
  var CLIPS = { dir: "assets/audio/zeno/", cache: {}, cur: null, failed: {} };
  function clip(id) {
    if (!id || CLIPS.failed[id]) return null;
    if (CLIPS.cache[id] !== undefined) return CLIPS.cache[id];
    try {
      var a = new Audio();
      a.src = CLIPS.dir + id + ".mp3";
      a.preload = "auto";
      a.addEventListener("error", function () { CLIPS.failed[id] = true; CLIPS.cache[id] = null; });
      CLIPS.cache[id] = a;
      return a;
    } catch (e) { CLIPS.failed[id] = true; return null; }
  }
  function stopClips() {
    if (CLIPS.cur) {
      try { CLIPS.cur.pause(); CLIPS.cur.currentTime = 0; } catch (e) {}
      CLIPS.cur = null;
    }
    var RA = window.SB_AUDIO || {};
    if (typeof RA.duck === "function") { try { RA.duck(false); } catch (e) {} }
  }
  function playClip(id) {
    if (!SET.voice || !SET.sound) return false;
    var a = clip(id);
    if (!a) return false;
    try {
      a.currentTime = 0;
      a.volume = 1;
      var RA = window.SB_AUDIO || {};
      if (typeof RA.duck === "function") { try { RA.duck(true); } catch (e) {} }
      a.onended = function () { if (CLIPS.cur === a) { CLIPS.cur = null; if (typeof RA.duck === "function") RA.duck(false); } };
      var pr = a.play();
      if (pr && pr.catch) pr.catch(function () { CLIPS.cur = null; });
      CLIPS.cur = a;
      return true;
    } catch (e) { return false; }
  }
  function say(text, ms, id) {
    text = M(text);
    if (!text || text === zLast) return;
    zLast = text;
    if (zText) zText.textContent = text;
    if (zEl) zEl.classList.add("show");
    if (body) body.classList.add("zeno-talking");
    AUD.blip();
    if (ZENO) ZENO.speak(text);
    stopClips(); stopVoice();                    /* a new line always cuts the one before it */
    var spoke = isEN() ? speak(text) : (playClip(id) || speak(text));
    S.zenoLog = S.zenoLog || [];
    S.zenoLog.push({ t: Math.round(clock), line: text.slice(0, 90), spoke: spoke, oxygen: Math.round(S.oxygen), enemies: S.enemies.length, hazards: S.hazards.length, locked: !!(S.marked && markedAlive()) });
    if (S.zenoLog.length > 40) S.zenoLog.shift();
    clearTimeout(zTimer);
    zTimer = setTimeout(function () { if (zEl) zEl.classList.remove("show"); if (body) body.classList.remove("zeno-talking"); zLast = ""; }, ms || 4200);
  }
  var keys = {};
  var input = { up: 0, down: 0, left: 0, right: 0, fire: 0 };

  function setStage(name) {
    if (name !== "launch" && name !== "flight") stopClips();
    if (name !== "lab" && typeof closeScope === "function") closeScope();
    S.stage = name; S.t = 0;
    if (name === "launch" && !S.ignited) planLights();
    body.setAttribute("data-stage", name);
    var names = { lab: TR("game.stage5", "المعمل"), load: "تحميل", launch: TR("game.stage1", "الإطلاق"), flight: TR("game.stage2", "الرحلة"), approach: TR("game.stage3", "الاقتراب"), result: TR("game.stage4", "النتيجة") };
    if (el.stageName) el.stageName.textContent = names[name] || "";
    if (el.stageTag) el.stageTag.textContent = name === "approach" ? TR("game.stageTag", "المرحلة") + " 3" : TR("game.stageTag", "المرحلة") + (name === "flight" ? " 2" : " 1");
  }
  function toast(text, ms) {
    if (!el.toast) return;
    text = M(text);
    el.toast.textContent = text;
    el.toast.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.toast.classList.remove("show"); }, ms || 1500);
  }
  function pct(v) { return Math.max(0, Math.min(100, v)); }

  function resize() {
    var w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camG.aspect = w / h; camG.updateProjectionMatrix();
    camS.aspect = w / h; camS.updateProjectionMatrix();
    var portrait = h > w * 1.05;
    if (el.rotate) el.rotate.classList.toggle("on", portrait && w < 900);
  }
  window.addEventListener("resize", resize);
  window.addEventListener("orientationchange", function () { setTimeout(resize, 220); });

  /* ---------- settings that persist ---------- */
  var SET = { sound: true, voice: true, quality: "high" };
  try { var raw = localStorage.getItem("sb.game.settings"); if (raw) { var j = JSON.parse(raw); if (j && typeof j === "object") { SET.sound = j.sound !== false; SET.voice = j.voice !== false; SET.quality = j.quality === "low" ? "low" : "high"; } } } catch (e) {}
  function saveSet() { try { localStorage.setItem("sb.game.settings", JSON.stringify(SET)); } catch (e) {} }
  function applyQuality() {
    var pr = SET.quality === "low" ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(pr);
    resize();
    if (bennu) bennuGroup.traverse(function (o) { if (o.isInstancedMesh) o.visible = SET.quality !== "low"; });
    if (earth && earth.userData.clouds) earth.userData.clouds.visible = SET.quality !== "low";
    if (groundStars && groundStars.points) groundStars.points.visible = true;
    S.quality = SET.quality === "low" ? 0.5 : 1;
  }
  function paintSettings() {
    if (el.setSound) { el.setSound.textContent = SET.sound ? TR("game.on", "شغال") : TR("game.off", "مقفول"); el.setSound.setAttribute("aria-pressed", SET.sound ? "true" : "false"); }
    if (el.setLang) el.setLang.textContent = isEN() ? "العربية" : "English";
    if (el.setVoice) { el.setVoice.textContent = SET.voice ? TR("game.on", "شغال") : TR("game.off", "مقفول"); el.setVoice.setAttribute("aria-pressed", SET.voice ? "true" : "false"); }
    if (el.setQuality) { el.setQuality.textContent = SET.quality === "low" ? TR("game.low", "منخفضة") : TR("game.high", "عالية"); el.setQuality.setAttribute("aria-pressed", SET.quality === "low" ? "false" : "true"); }
    if (el.setFull) { var fs = !!document.fullscreenElement; el.setFull.textContent = fs ? TR("game.fsOn", "شغالة") : TR("game.fsOff", "مقفولة"); el.setFull.setAttribute("aria-pressed", fs ? "true" : "false"); }
  }

  /* ---------- audio: unlocked by the first touch anywhere, state always visible ---------- */
  var audioLive = false;
  function paintAudio() {
    var A = window.SB_AUDIO || {};
    var st = A.ctx ? A.ctx.state : "none";
    var gain = A.master ? A.master.gain.value : 0;
    /* "on" means the player can actually hear it: running, unmuted, and a gain that is not zero */
    audioLive = st === "running" && !A.muted && gain > 0.01;
    if (el.audio) { el.audio.textContent = audioLive ? TR("game.soundLive", "الصوت شغال") : TR("game.soundTap", "دوس لتشغيل الصوت"); el.audio.classList.toggle("live", audioLive); }
    if (el.startAudio) el.startAudio.textContent = audioLive ? TR("game.soundLive", "الصوت شغال") : TR("game.audioNote", "الصوت هيتشغل أول ما تدوس ابدأ");
  }
  function unlockAudio() {
    /* resume inside the gesture itself: Android Chrome will not start a context
       that was resumed after an await */
    try { AUD.init(); } catch (e) {}
    try { if (AUD.ctx && AUD.ctx.state === "suspended") AUD.ctx.resume(); } catch (e) {}
    try { if (window.SB_AUDIO && window.SB_AUDIO.muted) { window.SB_AUDIO.setMuted(false); SET.sound = true; saveSet(); } } catch (e) {}
    setTimeout(paintAudio, 60); setTimeout(paintAudio, 400);
    paintAudio();
  }
  document.addEventListener("pointerdown", function () { unlockAudio(); }, { passive: true });
  document.addEventListener("touchstart", function () { unlockAudio(); }, { passive: true });
  document.addEventListener("keydown", function () { unlockAudio(); });

  /* ---------- fullscreen ---------- */
  function toggleFull() {
    var d = document, root = d.documentElement;
    var isFs = !!(d.fullscreenElement || d.webkitFullscreenElement);
    try {
      if (!isFs) {
        var rq = root.requestFullscreen || root.webkitRequestFullscreen;
        if (rq) { var pr = rq.call(root); if (pr && pr.then) pr.then(lockLandscape, lockLandscape); else lockLandscape(); }
      } else {
        var ex = d.exitFullscreen || d.webkitExitFullscreen;
        if (ex) ex.call(d);
      }
    } catch (e) {}
    paintSettings();
  }
  function lockLandscape() {
    try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock("landscape").catch(function () {}); } catch (e) {}
  }
  ["fullscreenchange", "webkitfullscreenchange"].forEach(function (ev) {
    document.addEventListener(ev, function () { setTimeout(resize, 60); paintSettings(); });
  });
  if (el.full) el.full.addEventListener("pointerdown", function (e) { if (e.preventDefault) e.preventDefault(); if (e.stopPropagation) e.stopPropagation(); toggleFull(); });
  if (el.setFull) el.setFull.addEventListener("pointerdown", function (e) { if (e.preventDefault) e.preventDefault(); if (e.stopPropagation) e.stopPropagation(); toggleFull(); });

  /* ---------- input: every control is a held pointer, never a hover or a click ---------- */
  var keys = {};
  var input = { up: 0, down: 0, left: 0, right: 0, fire: 0, armup: 0, armdn: 0 };
  var held = {};
  var zenoReactT = 0;
  var reactI = 0;
  function react(tag) {
    if (!ZENO) return;
    if (clock - zenoReactT < 0.55) return;
    zenoReactT = clock;
    var sets = {
      up: ["nod", "wave"], down: ["think", "nod"], left: ["wave", "nod"], right: ["wave", "think"],
      fire: ["cheer", "laugh"], armdn: ["think", "nod"], armup: ["nod", "cheer"]
    };
    var pick = (sets[tag] || ["nod"]);
    zenoAct(pick[reactI++ % pick.length]);
  }
  function bindHold(node, key) {
    if (!node) return;
    node.style.touchAction = "none";
    function down(e) {
      /* a Touch object has no preventDefault/stopPropagation: guard before calling */
      if (e && e.cancelable && typeof e.preventDefault === "function") e.preventDefault();
      if (e && typeof e.stopPropagation === "function") e.stopPropagation();
      unlockAudio();
      held[key] = e && e.pointerId != null ? e.pointerId : "t";
      try { if (e && e.pointerId != null && node.setPointerCapture) node.setPointerCapture(e.pointerId); } catch (err) {}
      input[key] = 1; node.classList.add("on");
      react(key);
    }
    function up(e) {
      if (e && e.cancelable && typeof e.preventDefault === "function") e.preventDefault();
      input[key] = 0; node.classList.remove("on"); held[key] = null;
    }
    node.addEventListener("pointerdown", down, { passive: false });
    node.addEventListener("pointerup", up, { passive: false });
    node.addEventListener("pointercancel", up, { passive: false });
    node.addEventListener("lostpointercapture", up, { passive: false });
    node.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    /* browsers without pointer events still get a held touch */
    node.addEventListener("touchstart", function (e) { e.preventDefault(); down(e.changedTouches ? e.changedTouches[0] : e); }, { passive: false });
    node.addEventListener("touchend", function (e) { e.preventDefault(); up(e); }, { passive: false });
    node.addEventListener("touchcancel", function (e) { e.preventDefault(); up(e); }, { passive: false });
    node.addEventListener("mousedown", function (e) { if (!window.PointerEvent) down(e); });
    node.addEventListener("mouseup", function (e) { if (!window.PointerEvent) up(e); });
    node.addEventListener("mouseleave", function (e) { if (!window.PointerEvent) up(e); });
  }
  ["up", "down", "left", "right", "fire"].forEach(function (k) { bindHold($("#g-" + k), k); });
  var fireBtn = $("#g-grab"), throwBtn = $("#g-throw"), armUp = $("#g-armup"), armDn = $("#g-armdn");
  bindHold(armUp, "armup"); bindHold(armDn, "armdn");
  /* a tap on the arm buttons must move the arm a real step: holding still moves it smoothly,
     but he should never have to discover that a press alone does nothing */
  function armStep(delta) {
    if (S.stage !== "approach") return;
    S.armPos = Math.max(0, Math.min(1, S.armPos + delta));
    AUD.tick(delta > 0 ? 560 : 720, 0.06, 0.08);
  }
  if (armDn) bindTap(armDn, function () { armStep(0.42); });
  if (armUp) bindTap(armUp, function () { armStep(-0.42); });
  function bindTap(node, fn) {
    if (!node) return;
    node.style.touchAction = "none";
    var done = 0;
    node.addEventListener("pointerdown", function (e) {
      if (typeof e.preventDefault === "function") e.preventDefault();
      if (typeof e.stopPropagation === "function") e.stopPropagation();
      unlockAudio();
      var now = performance.now(); if (now - done < 220) return; done = now;
      fn();
    }, { passive: false });
    node.addEventListener("click", function (e) { if (!window.PointerEvent) fn(); });
  }
  bindTap(fireBtn, function () { act("grab"); });
  bindTap($("#g-bomb"), function () { useBomb(); });
  bindTap(throwBtn, function () { act("throw"); });
  window.addEventListener("keydown", function (e) {
    if (e.key === "ArrowUp" || e.key === "w") input.up = 1;
    if (e.key === "ArrowDown" || e.key === "s") input.down = 1;
    if (e.key === "ArrowLeft" || e.key === "a") input.left = 1;
    if (e.key === "ArrowRight" || e.key === "d") input.right = 1;
    if (e.key === " ") { input.fire = 1; e.preventDefault(); }
    if (e.key === "e" || e.key === "Enter") act("grab");
    if (e.key === "q") act("throw");
  });
  window.addEventListener("keyup", function (e) {
    if (e.key === "ArrowUp" || e.key === "w") input.up = 0;
    if (e.key === "ArrowDown" || e.key === "s") input.down = 0;
    if (e.key === "ArrowLeft" || e.key === "a") input.left = 0;
    if (e.key === "ArrowRight" || e.key === "d") input.right = 0;
    if (e.key === " ") input.fire = 0;
  });
  function act(what) {
    if (what === "grab") grab();
    if (what === "throw") throwSample();
  }
  /* ---------- real progress: bytes, not finished files ---------- */
  var ASSETS = [
    { u: "assets/models/bennu-shape.glb", b: 886088, f: 0 },
    { u: "assets/models/OSIRIS-REx.glb", b: 1281308, f: 0 },
    { u: "assets/models/bennu-mosaic-768.jpg", b: 107477, f: 0 },
    { u: "assets/models/earth_atmos_1024.jpg", b: 73372, f: 0 },
    { u: "assets/models/earth_clouds_512.jpg", b: 36840, f: 0 }
  ];
  function assetFor(url) {
    if (!url) return null;
    for (var i = 0; i < ASSETS.length; i++) if (url.indexOf(ASSETS[i].u) >= 0) return ASSETS[i];
    return null;
  }
  (function hookXHR() {
    var X = window.XMLHttpRequest;
    if (!X || !X.prototype) return;
    var op = X.prototype.open, se = X.prototype.send;
    X.prototype.open = function (m, u) { this.__sbUrl = u; return op.apply(this, arguments); };
    X.prototype.send = function () {
      var self = this, a = assetFor(self.__sbUrl);
      if (a) {
        self.addEventListener("progress", function (e) {
          if (e.lengthComputable && e.total) a.f = Math.min(1, e.loaded / e.total);
        });
        self.addEventListener("load", function () { a.f = 1; });
        self.addEventListener("error", function () { a.err = true; });
      }
      return se.apply(this, arguments);
    };
  })();
  function progressPct() {
    var tot = 0, got = 0;
    for (var i = 0; i < ASSETS.length; i++) { tot += ASSETS[i].b; got += ASSETS[i].b * (ASSETS[i].f || 0); }
    return tot ? Math.round((got / tot) * 100) : 0;
  }
  var lastPct = -1, lastPctAt = 0, stalled = false;
  function paintProgress() {
    /* models stream in behind the player: nothing about them is shown, and
       nothing waits for them. This only tracks readiness for the stages that
       need a model, so a missing one can degrade to a stand-in. */
    var p = progressPct();
    S.assetsPct = p;
    S.modelsReady = p >= 100;
  }
  setInterval(paintProgress, 400);

  /* ---------- load the real models ---------- */
  var gltf = new THREE.GLTFLoader();
  if (THREE.DRACOLoader) {
    var draco = new THREE.DRACOLoader();
    draco.setDecoderPath("assets/vendor/draco/");
    gltf.setDRACOLoader(draco);
  }
  var texLoader = new THREE.TextureLoader();
  var mosaicTex = null, surfaceNormal = new THREE.CanvasTexture(T.heightToNormal(T.bennuHeight(512), 1.1));
  surfaceNormal.wrapS = surfaceNormal.wrapT = THREE.RepeatWrapping;
  surfaceNormal.repeat.set(3, 2);
  texLoader.load("assets/models/bennu-mosaic-768.jpg", function (t) {
    if (THREE.sRGBEncoding !== undefined) t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 8;
    t.wrapS = THREE.RepeatWrapping;
    mosaicTex = t;
    if (bennu && bennu.mesh) { bennu.mesh.material.map = t; bennu.mesh.material.needsUpdate = true; }
  });
  var need = 3, got = 0;
  function tickLoad() {
    got++;
    if (el.bar) el.bar.style.width = Math.round((got / need) * 100) + "%";
    if (got >= need) ready();
  }
  function fail(err) {
    /* a model that will not load never stops the game: the stage it belongs to
       uses a lightweight stand-in instead */
    S.degraded = true;
    console.error("SB asset error: " + (err && (err.message || err.type || err)));
  }

  /* Bennu: the real shape model and the real global mosaic, both from NASA */
  function prepBennu(root) {
    var geo = null;
    root.traverse(function (o) { if (o.isMesh && !geo) geo = o.geometry; });
    if (!geo) return;
    geo = geo.index ? geo.toNonIndexed() : geo.clone();
    geo.computeBoundingSphere();
    var c = geo.boundingSphere.center.clone(), rad = geo.boundingSphere.radius;
    geo.translate(-c.x, -c.y, -c.z);
    geo.scale(1 / rad, 1 / rad, 1 / rad);
    /* spherical UVs so the real mosaic lands on the real shape */
    var pos = geo.attributes.position, uv = new Float32Array(pos.count * 2);
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      uv[i * 2] = 0.5 + Math.atan2(z, x) / (Math.PI * 2);
      uv[i * 2 + 1] = 0.5 - Math.asin(Math.max(-1, Math.min(1, y))) / Math.PI;
    }
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.computeVertexNormals();

    var mat = new THREE.MeshStandardMaterial({
      map: mosaicTex, color: 0xffffff, roughness: 0.97, metalness: 0.0,
      normalMap: surfaceNormal, normalScale: new THREE.Vector2(0.85, 0.85)
    });
    if (mosaicTex) mosaicTex.wrapS = THREE.RepeatWrapping;
    var mesh = new THREE.Mesh(geo, mat);
    mesh.name = "bennu";
    bennuGroup.add(mesh);
    bennu = { mesh: mesh, geo: geo };
    if (standIn) { bennuGroup.remove(standIn); standIn = null; S.usingStandIn = false; }

    /* angular, half-buried boulders, clustered where the real ones are dense:
       the equatorial ridge and the Nightingale area */
    var count = 900;
    var bGeo = new THREE.IcosahedronGeometry(1, 0);
    var bp = bGeo.attributes.position, bv = new THREE.Vector3(), r0 = T.rng(555);
    for (var b = 0; b < bp.count; b++) {
      bv.fromBufferAttribute(bp, b);
      bv.multiplyScalar(0.62 + r0() * 0.72);
      bv.x *= 0.85 + r0() * 0.5; bv.y *= 0.7 + r0() * 0.7; bv.z *= 0.85 + r0() * 0.5;
      bp.setXYZ(b, bv.x, bv.y, bv.z);
    }
    bGeo.computeVertexNormals();
    var bMat = new THREE.MeshStandardMaterial({ color: 0x7b7266, roughness: 1.0, metalness: 0.0, flatShading: true });
    var inst = new THREE.InstancedMesh(bGeo, bMat, count);
    var m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), nrm = new THREE.Vector3();
    var upv = new THREE.Vector3(0, 1, 0), r = T.rng(4242);
    var vcount = pos.count;
    for (var k = 0; k < count; k++) {
      var vi = Math.floor(r() * vcount);
      p.set(pos.getX(vi), pos.getY(vi), pos.getZ(vi));
      nrm.copy(p).normalize();
      var band = Math.exp(-Math.pow(nrm.y / 0.22, 2));
      if (r() > 0.42 + band * 0.5) { k--; continue; }
      var size = 0.005 + Math.pow(r(), 3) * 0.045;
      sc.set(size * (0.8 + r() * 0.8), size * (0.55 + r() * 0.7), size * (0.8 + r() * 0.8));
      qt.setFromUnitVectors(upv, nrm);
      qt.multiply(new THREE.Quaternion().setFromAxisAngle(upv, r() * 6.2832));
      p.addScaledVector(nrm, -size * 0.62);        /* sunk into the surface */
      m4.compose(p, qt, sc);
      inst.setMatrixAt(k, m4);
    }
    inst.instanceMatrix.needsUpdate = true;
    bennuGroup.add(inst);

    var vi2 = Math.floor(vcount * 0.62);
    var sp = new THREE.Vector3(pos.getX(vi2), pos.getY(vi2), pos.getZ(vi2));
    siteMarker.position.copy(sp.clone().multiplyScalar(1.015));
    siteMarker.lookAt(sp.clone().multiplyScalar(3));
    S.sitePos = sp.clone().normalize();

    bennuGroup.position.set(0.55, 1.35, -13.5);
    bennuGroup.scale.setScalar(2.6);
    bennuGroup.rotation.set(0.35, -0.6, 0.1);
  }

  /* the spacecraft Basel sent — kept as-is, materials tuned for PBR */
  function prepShip(root) {
    root.traverse(function (o) {
      if (!o.isMesh) return;
      o.frustumCulled = false;
      var mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach(function (m) {
        if (!m) return;
        var n = (m.name || "").toLowerCase();
        if (n.indexOf("goldfoil") >= 0 || n.indexOf("bronze") >= 0) { m.metalness = 0.92; m.roughness = 0.32; }
        else if (n.indexOf("black") >= 0) { m.metalness = 0.35; m.roughness = 0.55; }
        else if (n.indexOf("solar") >= 0) { m.metalness = 0.6; m.roughness = 0.3; }
        else { m.metalness = 0.55; m.roughness = 0.42; }
        m.envMap = env; m.envMapIntensity = 1.15;
        m.needsUpdate = true;
      });
    });
    var box = new THREE.Box3().setFromObject(root);
    var size = new THREE.Vector3(), center = new THREE.Vector3();
    box.getSize(size); box.getCenter(center);
    root.position.sub(center);
    var holder = new THREE.Group();
    holder.add(root);
    var span = Math.max(size.x, size.y, size.z);
    holder.scale.setScalar(2.6 / span);
    pad.payload.add(holder);
    holder.visible = false;
    S.shipModel = holder;
  }

  gltf.load("assets/models/bennu-shape.glb", function (g) { prepBennu(g.scene); paintProgress(); }, null, fail);
  gltf.load("assets/models/OSIRIS-REx.glb", function (g) { prepShip(g.scene); paintProgress(); }, null, fail);
  texLoader.load("assets/models/earth_atmos_1024.jpg", function (map) {
    texLoader.load("assets/models/earth_clouds_512.jpg", function (clouds) {
      earth = W.earth(2.2, { map: map, clouds: clouds });
      earth.position.set(-16, 3.4, -34);
      sceneSpace.add(earth);
      tickLoad();
    }, null, function () { earth = W.earth(2.2, { map: map }); earth.position.set(-16, 3.4, -34); sceneSpace.add(earth); tickLoad(); });
  }, null, fail);
  /* ---------- boot: the front door. Nothing runs before ابدأ ---------- */
  var missionStarted = false;
  function ready() {
    /* the launch stage needs the rocket, the pad and the sky: none of it is a
       download, so the front door opens immediately and the models stream in
       while he is still on the pad */
    paintProgress();
    if (window.SB_LEADERBOARD && window.SB_LEADERBOARD.read) { try { window.SB_LEADERBOARD.read(20); } catch (e) {} }
    if (el.play) { el.play.disabled = false; el.play.textContent = TR("game.start", "ابدأ"); }
    var gt = isEN() && EP && EP.en && EP.en.game && EP.en.game.title ? EP.en.game.title : GNAME;
    document.title = gt + " — SB";
    paintSettings(); paintAudio();
    var st = document.getElementById("g-start-title");
    if (st) st.textContent = isEN() && EP && EP.en && EP.en.game && EP.en.game.title ? EP.en.game.title : GNAME;
    if (el.build) el.build.textContent = BUILD;
  }
  function startMission() {
    dbgInit();
    if (missionStarted) return;
    missionStarted = true;
    unlockAudio();
    try { AUD.hello(); } catch (e) {}
    setTimeout(unlockAudio, 120);
    setTimeout(function () { try { AUD.ambient(true); } catch (e) {} paintAudio(); }, 200);
    if (el.start) el.start.classList.add("gone");
    loadProgress();
    /* a new start always begins at chapter 1: saved progress is still written, but it
       no longer decides where starting the game lands */
    S.chapter = 1;
    loadZ();
    paintChapter();
    if (S.chapter === 3 && missionStarted) {
      /* resuming saved progress: the loop has to start here too, or nothing is ever drawn */
      if (el.play) el.play.disabled = false;
      S.running = true; last = 0;
      requestAnimationFrame(loop);
      beginLab();
      return;
    }
    if (S.chapter === 2) { setStage("approach"); beginApproach(); }
    if (el.settings) el.settings.classList.remove("on");
    if (S.running) return;
    S.running = true;
    setStage("launch");
    resize();
    S.launchQ = 0;
    last = 0;
    requestAnimationFrame(loop);
    setInterval(function () {
      if (el.fact && FACTS.length) el.fact.textContent = FACTS[Math.floor(Math.random() * FACTS.length)];
    }, 7000);
    if (el.fact && FACTS.length) el.fact.textContent = FACTS[0];
    paintChapter();
    Z = zenoPack();
    zenoAct("wave"); say(Z.hello || "أنا زينو، وهكون معاك في المهمة. أول حاجة: العد التنازلي.", 4200, "hello");
    var obj = (isEN() && EP && EP.en && EP.en.game && EP.en.game.objective) || CFG.objective || ("روح لـ" + NAME + " وجيب عينة من موقع " + SITE);
    if (el.objective) el.objective.textContent = obj;
    AUD.ambient(true);
  }
  if (el.play) bindTap(el.play, startMission);
  if (el.openSettings) bindTap(el.openSettings, function () { if (el.settings) el.settings.classList.add("on"); paintSettings(); });
  if (el.closeSettings) bindTap(el.closeSettings, function () { if (el.settings) el.settings.classList.remove("on"); });
  if (el.setVoice) bindTap(el.setVoice, function () {
    SET.voice = !SET.voice; saveSet(); paintSettings();
    if (!SET.voice) stopVoice();
    else say(isEN() ? "My voice is back." : "رجعت أتكلم تاني.", 2200, "voice_back");
  });
  if (el.setSound) bindTap(el.setSound, function () {
    SET.sound = !SET.sound; saveSet();
    if (AUD.setMuted) AUD.setMuted(!SET.sound);
    if (SET.sound) unlockAudio();
    paintSettings(); paintAudio();
  });
  if (el.setQuality) bindTap(el.setQuality, function () {
    SET.quality = SET.quality === "low" ? "high" : "low"; saveSet(); applyQuality(); paintSettings();
  });
  if (el.setLang) bindTap(el.setLang, function () {
    if (window.SB_LANG && window.SB_LANG.toggle) window.SB_LANG.toggle();
    if (el.setLang) el.setLang.textContent = isEN() ? "العربية" : "English";
  });
  document.addEventListener("sb:lang", function () {
    Z = zenoPack();
    paintSettings(); paintAudio();
    if (el.play) el.play.textContent = TR("game.start", "ابدأ");
    if (el.stageName) el.stageName.textContent = ({ launch: TR("game.stage1", "الإطلاق"), flight: TR("game.stage2", "الرحلة"), approach: TR("game.stage3", "الاقتراب"), result: TR("game.stage4", "النتيجة") })[S.stage] || "";
    var st2 = document.getElementById("g-start-title");
    if (st2) st2.textContent = isEN() && EP && EP.en && EP.en.game && EP.en.game.title ? EP.en.game.title : GNAME;
  });
  SET.sound = SET.sound !== false;
  if (AUD.setMuted) AUD.setMuted(!SET.sound);
  applyQuality();
  paintSettings();
  ready();

  var last = 0, clock = 0;
  var loopErrors = 0;
  function loop(ts) {
    requestAnimationFrame(loop);           /* re-arm first: one bad frame must not kill the game */
    try {
      var dt = Math.min(0.12, (ts - (last || ts)) / 1000);
      last = ts; clock += dt;
      S.t += dt;
      if (ZENO) ZENO.update(dt);
      if (S.stage === "launch") updateLaunch(dt);
      else if (S.stage === "flight") { updateFlight(dt); oxygenTick(dt); }
      else if (S.stage === "approach") { updateApproach(dt); oxygenTick(dt); }
      else if (S.stage === "lab") { updateLab(dt); }
      render();
      hud();
    } catch (err) {
      loopErrors++;
      if (loopErrors < 4) console.error("SB frame error: " + (err && err.message));
      if (loopErrors === 3 && el.toast) toast("في مشكلة في الرسم، بنحاول نكمل", 2000);
    }
  }

  function render() {
    if (S.stage === "launch") renderer.render(sceneGround, camG);
    else if (S.stage === "lab") renderer.render(sceneLab, camL);
    else renderer.render(sceneSpace, camS);
  }
  function updateLab(dt) {
    if (!lab) return;
    var pads = lab.userData.pads || [];
    for (var i = 0; i < pads.length; i++) {
      var p = pads[i];
      var base = p.userData.done ? 0.85 : 0.55;
      p.userData.ring.material.opacity = base + Math.sin(clock * 3 + i) * 0.2;
      p.rotation.y = Math.sin(clock * 0.6 + i) * 0.05;
    }
    if (lab.userData.capsule) lab.userData.capsule.rotation.y += dt * 0.15;
  }

  function hud() {
    if (el.fuelBar) el.fuelBar.style.width = pct(S.fuel) + "%";
    if (el.hullBar) el.hullBar.style.width = pct(S.oxygen) + "%";
    if (el.hull) el.hull.textContent = Math.round(S.oxygen);
    if (el.attempts) el.attempts.textContent = TR("game.attempts", "محاولة") + " " + S.attempt + "/" + S.attempts;
    if (el.progressBar) el.progressBar.style.width = pct(S.progress) + "%";
    if (el.armBar) el.armBar.style.width = Math.round(S.armPos * 100) + "%";
    if (el.score) el.score.textContent = S.score;
    if (el.bossBar) el.bossBar.style.width = S.boss ? Math.max(0, (S.boss.hp / S.boss.maxHp) * 100) + "%" : "0%";
    if (el.bossHp) el.bossHp.textContent = S.boss ? S.boss.hp + "/" + S.boss.maxHp : "";
  }

  /* ---------- stage 1: countdown on the pad ---------- */
  /* ---------- F1 start: three lights on an uneven rhythm, then the lights go out ---------- */
  function planLights() {
    S.lightPlan = [0.75 + Math.random() * 0.85, 0.5 + Math.random() * 0.95, 0.6 + Math.random() * 0.95];
    S.lightGap = 0.45 + Math.random() * 1.15;
    S.lightT = 0; S.lights = 0; S.lightsOut = false; S.reaction = null; S.t0 = 0;
    if (el.timer) el.timer.textContent = "";
    paintLights();
  }
  function paintLights() {
    if (!el.lights) return;
    var dots = el.lights.children;
    for (var i = 0; i < dots.length; i++) dots[i].classList.toggle("on", !S.lightsOut && i < S.lights);
  }
  function launchMiss() {
    S.attempt++;
    if (el.timer) el.timer.textContent = "";
    if (S.attempt > S.attempts) { endMission(false, isEN() ? "No reaction - out of attempts" : "مفيش رد خالص — خلصت المحاولات", false); return; }
    AUD.tick(200, 0.24, 0.12); zenoAct("sulk");
    toast(isEN() ? "No reaction - attempt lost" : "مفيش رد… المحاولة دي راحت", 2400);
    say(Z.launchMiss || "مفيش رد. ركّز على النور وجرّب تاني.", 3000, "no_reaction");
    planLights();
  }
  function updateLaunch(dt) {
    if (!S.ignited && !S.lightsOut) {
      S.lightT += dt;
      var cum = 0, n = 0;
      for (var li = 0; li < S.lightPlan.length; li++) { cum += S.lightPlan[li]; if (S.lightT >= cum) n = li + 1; }
      if (n !== S.lights) { S.lights = n; paintLights(); AUD.countdown(n); }
      if (S.lightT >= cum + S.lightGap) {
        S.lightsOut = true; paintLights(); S.t0 = performance.now();
        AUD.tick(1240, 0.07, 0.1);
        if (el.timer) el.timer.textContent = isEN() ? "GO" : "دلوقتي";
        toast(isEN() ? "Lights out - press!" : "النور طفي — دوس!", 900);
      }
    } else if (!S.ignited && S.lightsOut && !S.reaction) {
      if (performance.now() - S.t0 > 4000) launchMiss();
    }
    if (S.ignited) {
      var rise = Math.min(1, S.igniteT / 2.4);
      pad.stack.position.y = rise * rise * 26;
      pad.plume.visible = true;
      var flick = 0.82 + Math.sin(clock * 42) * 0.12 + Math.random() * 0.06;
      pad.flame.scale.set(flick, 1 + rise * 0.8, flick);
      pad.inner.scale.set(flick, 1 + rise * 0.6, flick);
      pad.plumeLight.intensity = 2.4 * flick * (1 - rise * 0.5);
      camG.position.x = 6.4 + Math.sin(clock * 18) * 0.05 * (1 - rise);
      camG.position.y = 5.2 + rise * 8.5 + Math.sin(clock * 23) * 0.04 * (1 - rise);
      camG.lookAt(0, 5.4 + rise * 26, 0);
      pad.group.rotation.y += dt * 0.02;
      /* fairing jettison, then the spacecraft is what you are flying */
      if (pad.halves) {
        var jet = Math.min(1, Math.max(0, (S.igniteT - 0.45) / 1.2));
        pad.halves[0].rotation.z = jet * 1.25;
        pad.halves[1].rotation.z = -jet * 1.25;
        pad.halves[0].position.x = -jet * 2.6;
        pad.halves[1].position.x = jet * 2.6;
        if (jet > 0.02 && S.shipModel && !S.shipModel.visible) { S.shipModel.visible = true; AUD.beep && AUD.beep(); }
      }
      if (S.igniteT > 3.1) beginFlight();
    }
  }
  var G4 = 0;
  function ignite(verdict, acc) {
    if (typeof acc === "number") S.launchScore = acc;
    if (S.ignited) return;
    S.ignited = true; S.igniteT = 0;
    S.launchVerdict = verdict;
    AUD.init(); AUD.engine(true); AUD.ambient(true);
    var ls = typeof S.launchScore === "number" ? S.launchScore : 50;
    var rt = S.reaction || 0;
    if (verdict === "slow") { S.fuel = 74; toast((isEN() ? "Launched late - " : "اتأخرت — ") + rt + (isEN() ? " ms, less fuel" : " مللي، وقود أقل"), 2400); zenoAct("sulk"); say(Z.launchLate || "اتأخرت شوية… الوقود أقل.", 3400, "launch_slow"); }
    else if (verdict === "ok") { S.fuel = 86; toast((isEN() ? "Launched - " : "إطلاق — ") + rt + (isEN() ? " ms" : " مللي"), 2000); zenoAct("cheer"); say(Z.launchEarly || "إطلاق كويس. تقدر تبقى أسرع من كده.", 3400, "launch_ok"); }
    else { S.fuel = 96; toast((isEN() ? "Fast! " : "سريع! ") + rt + (isEN() ? " ms" : " مللي"), 2000); zenoAct("cheer"); say(Z.launchPerfect || "إطلاق مثالي! ده أحسن وقود ممكن نبدأ بيه.", 3400, "launch_perfect"); }
    if (el.launch) el.launch.classList.add("used");
    S.igniteT = 0;
    var t0 = performance.now();
    (function rise() {
      S.igniteT = (performance.now() - t0) / 1000;
      if (S.igniteT < 3.2) requestAnimationFrame(rise);
    })();
  }
  function bestReaction() {
    try { var b = localStorage.getItem("sb.game.bestReaction"); return b ? parseInt(b, 10) : null; } catch (e) { return null; }
  }
  function saveReaction(ms) {
    try {
      var b = bestReaction();
      if (b === null || ms < b) { localStorage.setItem("sb.game.bestReaction", String(ms)); return true; }
    } catch (e) {}
    return false;
  }
  if (el.launch) bindTap(el.launch, function () {
    if (S.stage !== "launch" || S.ignited) return;
    if (!S.lightsOut) {                        /* jump start: the attempt is spent */
      S.attempt++;
      AUD.tick(170, 0.26, 0.14); zenoAct("sulk");
      if (el.timer) el.timer.textContent = "";
      if (S.attempt > S.attempts) { endMission(false, isEN() ? "Jump start - out of attempts" : "جريت قبل النور — خلصت المحاولات", false); return; }
      toast(isEN() ? "Jump start! That attempt is gone" : "جريت قبل النور! المحاولة دي راحت", 2600);
      say(Z.falseStart || "بدري! لسه النور ما طفاش. المحاولة دي راحت.", 3200, "false_start");
      planLights();
      return;
    }
    if (S.reaction) return;
    var ms = Math.round(performance.now() - S.t0);
    S.reaction = ms;
    S.launchScore = Math.max(0, Math.min(100, Math.round(100 - Math.max(0, ms - 180) / 5)));
    if (el.timer) el.timer.textContent = ms + (isEN() ? " ms" : " مللي");
    toast((isEN() ? "Reaction " : "وقت رد فعلك ") + ms + (isEN() ? " ms" : " مللي"), 2600);
    saveReaction(ms);
    var v = ms <= 260 ? "perfect" : (ms <= 430 ? "ok" : "slow");
    ignite(v, S.launchScore);
  });

  /* ---------- stage 2: the flight, dodge and shoot ---------- */
  function beginFlight() {
    setStage("flight");
    S.rampT = 0;
    S.progress = 0; S.score = 0; S.rampT = 0; S.hazards.forEach(clearHazard); S.hazards = [];
    S.ship.x = 0; S.ship.y = 0; S.ship.vx = 0; S.ship.vy = 0;
    S.aim.x = 0; S.aim.y = -0.02;
    S.spawnT = 0.6; S.hitT = 0;
    bennuGroup.visible = false;
    if (earth) { earth.visible = true; earth.position.set(-3.2, 0.9, -26); earth.scale.setScalar(1); }
    if (el.objective) el.objective.textContent = isEN()
      ? "Clear a path: dodge the debris and hit the objects with the laser"
      : "افتح طريقك: اتجنّب الحطام واضرب الأجسام بالليزر";
    toast("الرحلة بدأت — حرّك المركبة وضرب بالليزر", 2400);
    AUD.engine(false); AUD.ambient(true);
    say(Z.flight || "دلوقتي بينا وبين بينو مسافة. حطّ عينك على الحطام واضرب بالليزر.", 5200, "flight_start");
  }
  function clearHazard(h) {
    sceneSpace.remove(h.mesh);
    if (h.mesh.geometry) h.mesh.geometry.dispose && h.mesh.geometry.dispose();
  }
  var reticle = null, laser = null;
  function ensureAim() {
    if (reticle) return;
    reticle = new THREE.Group();
    var ring = new THREE.Mesh(new THREE.RingGeometry(0.075, 0.095, 44), new THREE.MeshBasicMaterial({ color: 0x4be3d3, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthTest: false }));
    var dot = new THREE.Mesh(new THREE.CircleGeometry(0.014, 14), new THREE.MeshBasicMaterial({ color: 0xffe6a8, depthTest: false }));
    for (var tk = 0; tk < 4; tk++) {
      var tick = new THREE.Mesh(new THREE.PlaneGeometry(0.02, 0.05), new THREE.MeshBasicMaterial({ color: 0x9ff2ff, transparent: true, opacity: 0.9, depthTest: false, side: THREE.DoubleSide }));
      var ang2 = tk * Math.PI / 2;
      tick.position.set(Math.cos(ang2) * 0.13, Math.sin(ang2) * 0.13, 0);
      tick.rotation.z = ang2 + Math.PI / 2;
      reticle.add(tick);
    }
    reticle.userData.ring = ring;
    reticle.add(ring); reticle.add(dot);
    reticle.position.set(0, 0, -1.2);
    reticle.renderOrder = 10;
    camS.add(reticle);
    var g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(6), 3));
    laser = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0x9ff2ff, transparent: true, opacity: 0 }));
    camS.add(laser);
  }

  /* ---------- difficulty: everything climbs with the time spent in this chapter ---------- */
  function ramp() {
    var t = S.rampT || 0;
    var f = 1 + Math.min(2.2, Math.max(0, (t - 6) / 32));   /* flat for the first six seconds, then steady */
    return {
      t: t,
      f: f,
      hazardEvery: Math.max(0.22, (0.58 + Math.random() * 0.42) / f),
      speed: (1 + 0.55 * Math.min(1, t / 60)),
      enemyEvery: Math.max(2.2, (8 + Math.random() * 5) / f)
    };
  }
  function spawnHazard() {
    var kind = Math.random() < 0.62 ? "rock" : "sat";
    var mesh = W.hazard(kind);
    var z = -34 - Math.random() * 10;
    var spread = 3.4;
    mesh.position.set((Math.random() - 0.5) * spread * 2, (Math.random() - 0.5) * spread * 1.1 - 0.2, z);
    var sc = (kind === "rock" ? 0.55 : 0.42) * (0.7 + Math.random() * 0.8);
    mesh.scale.setScalar(sc);
    sceneSpace.add(mesh);
    S.hazards.push({ mesh: mesh, kind: kind, vz: (4.6 + Math.random() * 2.2) * ramp().speed, alive: true, hp: 1 });
  }

  /* ---------- the boss: a big hull at the end of the flight that throws projectiles ---------- */
  function bossMesh() {
    var g = new THREE.Group();
    var hullMat = new THREE.MeshStandardMaterial({ color: 0x232a33, roughness: 0.44, metalness: 0.8, flatShading: true, emissive: 0x0c1220, emissiveIntensity: 0.45 });
    var plateMat = new THREE.MeshStandardMaterial({ color: 0x1e2f4d, roughness: 0.38, metalness: 0.82, emissive: 0x0a1626, emissiveIntensity: 0.5 });
    var darkMat = new THREE.MeshStandardMaterial({ color: 0x0f141b, roughness: 0.66, metalness: 0.5, emissive: 0x080c12, emissiveIntensity: 0.6 });
    var trimMat = new THREE.MeshStandardMaterial({ color: 0x8a6a2e, roughness: 0.32, metalness: 0.85, emissive: 0x3a2a08, emissiveIntensity: 0.8 });
    var edgeMat = new THREE.MeshStandardMaterial({ color: 0xffd27a, emissive: 0xffb733, emissiveIntensity: 1.15, roughness: 0.35, metalness: 0.3 });
    var blueMat = new THREE.MeshStandardMaterial({ color: 0xbfe6ff, emissive: 0x63b8ff, emissiveIntensity: 1.3, roughness: 0.3, metalness: 0.2 });
    var coreMat = new THREE.MeshBasicMaterial({ color: 0xffe6b0 });
    coreMat.toneMapped = false;

    /* main hull: long armoured body */
    var hull = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), hullMat);
    hull.scale.set(1.62, 0.82, 1.18);
    g.add(hull);

    /* dorsal spine with a lit strip along the top */
    var spine = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 2.05), plateMat);
    spine.position.set(0, 0.62, -0.05); g.add(spine);
    var strip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 1.75), edgeMat);
    strip.position.set(0, 0.79, -0.05); g.add(strip);

    /* bridge block at the front top, lit windows */
    var bridge = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.34, 0.62), plateMat);
    bridge.position.set(0, 0.6, 0.42); g.add(bridge);
    var glass = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.1, 0.1), edgeMat);
    glass.position.set(0, 0.62, 0.74); g.add(glass);

    /* armour plating across the front and flanks */
    for (var i = 0; i < 10; i++) {
      var a = -1.15 + i * 0.256;
      var pl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.075, 0.5), i % 3 === 0 ? trimMat : plateMat);
      pl.position.set(Math.sin(a) * 1.18, -0.02 + Math.cos(a * 1.7) * 0.3, 0.78 + Math.abs(Math.sin(a)) * 0.16);
      pl.rotation.set(0.5 + Math.cos(a) * 0.18, a * 0.5, a * 0.35);
      g.add(pl);
    }
    for (var j = 0; j < 6; j++) {
      var sp = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.06, 0.62), j % 2 ? darkMat : plateMat);
      sp.position.set((j < 3 ? -1 : 1) * (0.95 + (j % 3) * 0.16), 0.16 - (j % 3) * 0.18, -0.5 - (j % 3) * 0.18);
      sp.rotation.y = (j < 3 ? 1 : -1) * 0.5;
      g.add(sp);
    }

    /* lit rim edge all round the hull */
    var rim = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.045, 6, 40), edgeMat);
    rim.rotation.x = Math.PI / 2; rim.scale.set(1, 0.84, 1); g.add(rim);
    var rim2 = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.035, 6, 32), trimMat);
    rim2.position.z = 0.42; rim2.scale.set(1, 0.8, 1); g.add(rim2);

    /* the core it shoots from, under the eyes */
    var socket = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.07, 8, 22), trimMat);
    socket.position.set(0, -0.32, 0.92); g.add(socket);
    var barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.55, 10), darkMat);
    barrel.rotation.x = Math.PI / 2; barrel.position.set(0, -0.32, 1.12); g.add(barrel);
    var muzzle = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.04, 8, 16), edgeMat);
    muzzle.position.set(0, -0.32, 1.38); g.add(muzzle);
    var core = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), coreMat);
    core.position.set(0, -0.32, 1.0); g.add(core);
    g.userData.core = core;

    /* three eyes, kept brighter than everything else */
    var eyeMat = new THREE.MeshBasicMaterial({ color: 0xff2a10 });
    eyeMat.toneMapped = false;
    for (var k = -1; k <= 1; k++) {
      var hood = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.055, 8, 18), darkMat);
      hood.position.set(k * 0.5, 0.2, 0.94); g.add(hood);
      var eye = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), eyeMat);
      eye.position.set(k * 0.5, 0.2, 1.02);
      g.add(eye);
    }

    /* engine pods and fins at the back */
    [-1, 1].forEach(function (sgn) {
      var p = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 1.5, 10), plateMat);
      p.rotation.x = Math.PI / 2; p.position.set(sgn * 1.5, -0.12, -0.25); g.add(p);
      var glow = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 12), blueMat);
      glow.rotation.x = Math.PI / 2; glow.position.set(sgn * 1.5, -0.12, -1.02); g.add(glow);
      var fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.62), darkMat);
      fin.position.set(sgn * 1.15, 0.34, -0.7); fin.rotation.z = sgn * 0.35; g.add(fin);
    });
    var belly = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.1, 1.2), darkMat);
    belly.position.set(0, -0.72, 0.05); g.add(belly);

    var key = new THREE.PointLight(0xcfe2ff, 1.7, 18); key.position.set(0.9, 1.5, 5.0); g.add(key);
    var rimL = new THREE.PointLight(0x4f8bff, 1.0, 14); rimL.position.set(-2.4, -0.9, -3.0); g.add(rimL);
    g.userData.eyes = eyeMat;
    return g;
  }
  var BOSS_SCALE = 3.3;
  function spawnBoss() {
    var m = bossMesh();
    m.position.set(0, -0.1, -42);
    m.scale.setScalar(BOSS_SCALE);
    sceneSpace.add(m);
    S.boss = { mesh: m, hp: 9, maxHp: 9, t: 0, cool: 2.4, burst: 0, entering: true, hitFlash: 0 };
    S.bossSpawned = true;
    if (el.boss) el.boss.classList.add("on");
    AUD.tick(180, 0.5, 0.22); zenoAct("knocked");
    toast(isEN() ? "That is the big one - it throws at you" : "دي الكبيرة — بترمي عليك", 2600);
    say(isEN() ? "The big one is here. Keep moving and hit it between its shots." : "الكبيرة وصلت. اتحرك واضربها بين ضرباتها.", 3400);
  }
  function bossFire() {
    var b = S.boss;
    if (!b) return;
    var from = new THREE.Vector3();
    b.mesh.getWorldPosition(from);
    var tx = S.ship.x * 6.2, ty = S.ship.y * 3.6;
    var ang = Math.atan2(ty - from.y, tx - from.x);
    b.burst = (b.burst || 0) + 1;
    var hurt = b.hp <= b.maxHp * 0.5;
    if (b.burst % 3 === 0) {
      /* a fan: he has to move out of the line, not stand still */
      for (var i = -1; i <= 1; i++) enemyBullet(from, Math.cos(ang + i * 0.28) * 6.2, Math.sin(ang + i * 0.28) * 3.2, 8.6);
    } else if (hurt && b.burst % 2 === 0) {
      for (var j = -2; j <= 2; j++) enemyBullet(from, Math.cos(ang + j * 0.2) * 5.4, Math.sin(ang + j * 0.2) * 2.8, 8.0);
    } else {
      enemyBullet(from, Math.cos(ang) * 7.0, Math.sin(ang) * 3.6, 9.6);
    }
    AUD.laser();
  }
  function updateBoss(dt) {
    var b = S.boss;
    if (!b) return;
    b.t += dt;
    var m = b.mesh;
    if (b.entering) {
      m.position.z += (-26 - m.position.z) * Math.min(1, dt * 1.2);
      if (m.position.z > -26.6) b.entering = false;
    } else {
      m.position.x = Math.sin(b.t * 0.55) * 2.4;
      m.position.y = -0.15 + Math.sin(b.t * 1.1) * 0.55;
      m.position.z = -26 + Math.sin(b.t * 0.35) * 1.2;
      m.rotation.z = Math.sin(b.t * 0.8) * 0.12;
      b.cool -= dt;
      if (b.cool <= 0) {
        bossFire();
        b.cool = (b.hp <= b.maxHp * 0.5 ? 1.5 : 2.2) + Math.random() * 0.5;
      }
    }
    if (b.hitFlash > 0) { b.hitFlash -= dt; m.scale.setScalar(BOSS_SCALE * (1 + b.hitFlash * 0.12)); }
    if (m.userData.eyes) m.userData.eyes.color.setHex(b.hp <= b.maxHp * 0.5 ? 0xff2a12 : 0xff5a3c);
  }
  function killBoss() {
    var b = S.boss;
    if (!b) return;
    breakApart(b.mesh, { pieces: 30, scale: BOSS_SCALE, color: 0x2a3d5c, flashColor: 0xffd070 });
    sceneSpace.remove(b.mesh);
    S.boss = null;
    S.score += 220; S.kills++;
    if (el.boss) el.boss.classList.remove("on");
    AUD.boom();
    toast(isEN() ? "The big one is down!" : "الكبيرة اتكسرت!", 2600);
    say(isEN() ? "You took the big one down. The way to Bennu is clear." : "كسّرتها! الطريق لبينو بقى مفتوح.", 3200);
    S.progress = 100;
  }
  function spawnEnemy() {
    var m = W.enemy();
    var side = Math.random() < 0.78 ? 1 : -1;   /* Zeno sits on the left: keep the sky over there readable */
    m.position.set(side * (1.6 + Math.random() * 1.2), (Math.random() - 0.5) * 1.2, -30 - Math.random() * 4);
    m.scale.setScalar(2.4);
    sceneSpace.add(m);
    S.enemies.push({ mesh: m, hp: 4, state: "approach", t: 0, baseX: m.position.x, cool: 0, hitFlash: 0 });
    zenoAct("think");
    toast("مركبة غريبة! هتضرب", 1600);
    say(Z.enemy || "مركبة غريبة جاية عليك! اضربها قبل ما تضربك.", 3200, "enemy_spawn");
    AUD.tick(520, 0.1, 0.12);
  }
  function enemyBullet(from, vx, vy, speed) {
    var b = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff6b4d }));
    b.position.copy(from.position);
    sceneSpace.add(b);
    S.bullets.push({ mesh: b, vz: speed || 12.5, vx: vx || 0, vy: vy || 0 });
    AUD.laser();
  }
  function removeEnemy(e) {
    sceneSpace.remove(e.mesh);
    var i = S.enemies.indexOf(e); if (i >= 0) S.enemies.splice(i, 1);
  }
  /* ---------- manual targeting: he taps the thing he wants, the laser goes there ---------- */
  function targetList() {
    var list = [];
    if (S.boss) list.push({ obj: S.boss.mesh, boss: true });
    for (var i = 0; i < S.enemies.length; i++) list.push({ obj: S.enemies[i].mesh, enemy: S.enemies[i] });
    for (var h = 0; h < S.hazards.length; h++) if (S.hazards[h].alive) list.push({ obj: S.hazards[h].mesh, hazard: S.hazards[h] });
    return list;
  }
  function rootOf(obj, objs) {
    var o = obj;
    while (o && objs.indexOf(o) < 0) o = o.parent;
    return o;
  }
  function markAt(clientX, clientY) {
    if (S.stage !== "flight") return;
    var rect = canvas.getBoundingClientRect();
    var nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    var ny = -((clientY - rect.top) / rect.height) * 2 + 1;
    var ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(nx, ny), camS);
    var list = targetList();
    var objs = list.map(function (t) { return t.obj; });
    var hits = objs.length ? ray.intersectObjects(objs, true) : [];
    if (!hits.length) { clearMark(true); return; }
    var root = rootOf(hits[0].object, objs);
    for (var i = 0; i < list.length; i++) {
      if (list[i].obj === root) {
        S.marked = list[i];
        S.markPoint = new THREE.Vector3(nx, ny, -1.2);
        AUD.tick(1180, 0.08, 0.16);
        zenoAct("nod");
        toast(list[i].enemy ? "قفلت على المركبة" : "قفلت على الجسم", 1000);
        if (el.mark) el.mark.classList.add("on");
        return;
      }
    }
    clearMark(true);
  }
  function clearMark(announce) {
    if (S.marked && announce) toast("الهدف خرج من القفل", 1200);
    S.marked = null; S.markPoint = null;
    if (el.mark) el.mark.classList.remove("on");
  }
  /* ---------- auto-lock: the game picks the target, he never taps ---------- */
  function lockCandidates() {
    var list = targetList(), out = [];
    for (var i = 0; i < list.length; i++) {
      var t = list[i];
      var wp = new THREE.Vector3();
      t.obj.getWorldPosition(wp);
      if (wp.z > -2) continue;                       /* must be in front of the ship */
      var pv = wp.clone().project(camS);
      if (pv.z > 1) continue;                        /* behind the camera */
      if (Math.abs(pv.x) > 0.6 || Math.abs(pv.y) > 0.55) continue;  /* inside the firing cone */
      var dist = Math.sqrt(wp.x * wp.x + wp.y * wp.y + wp.z * wp.z);
      var centred = Math.abs(pv.x) * 2 + Math.abs(pv.y);
      out.push({ t: t, score: dist + centred * 8 + (t.enemy ? -2.5 : 0) });
    }
    out.sort(function (a, b) { return a.score - b.score; });
    return out;
  }
  function updateLock() {
    if (S.stage !== "flight") { if (S.marked) clearMark(false); return; }
    var cands = lockCandidates();
    var best = cands.length ? cands[0].t : null;
    if (!best) { if (S.marked) { clearMark(false); if (el.mark) el.mark.classList.remove("on"); } S.lockOn = false; return; }
    if (!S.marked || S.marked.obj !== best.obj) {
      S.marked = best;
      if (el.mark) el.mark.classList.add("on");
      AUD.tick(1180, 0.05, 0.09);
    }
    S.lockOn = true;
  }
  function markedAlive() {
    if (!S.marked) return false;
    if (S.marked.boss) return !!S.boss;
    if (S.marked.enemy) return S.enemies.indexOf(S.marked.enemy) >= 0;
    if (S.marked.hazard) return S.hazards.indexOf(S.marked.hazard) >= 0 && S.marked.hazard.alive;
    return false;
  }
  function paintMark() {
    if (!el.mark) return;
    if (!S.marked || !markedAlive()) { if (S.marked && !markedAlive()) clearMark(true); el.mark.classList.remove("on"); return; }
    var pos = new THREE.Vector3();
    S.marked.obj.getWorldPosition(pos);
    var v = pos.clone().project(camS);
    if (v.z > 1) { el.mark.classList.remove("on"); return; }
    var rect = canvas.getBoundingClientRect();
    var x = rect.left + (v.x * 0.5 + 0.5) * rect.width;
    var y = rect.top + (-v.y * 0.5 + 0.5) * rect.height;
    el.mark.style.transform = "translate(-50%,-50%) translate(" + Math.round(x) + "px," + Math.round(y) + "px)";
    el.mark.classList.add("on");
  }
  if (canvas) {
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", function (e) {
      if (typeof e.preventDefault === "function") e.preventDefault();
      unlockAudio();
      if (S.stage === "lab") labTap(e.clientX, e.clientY);
    }, { passive: false });
  }

  /* ---------- pickups: fly into them, they show up in the HUD, the bomb has a button ---------- */
  function spawnPickup() {
    var r = Math.random();
    var kind = r < 0.3 ? "bomb" : (r < 0.55 ? "laser" : (r < 0.82 ? "oxygen" : "shield"));
    var m = W.pickup(kind);
    m.position.set((Math.random() - 0.5) * 2.6, (Math.random() - 0.5) * 1.1, -28 - Math.random() * 6);
    m.scale.setScalar(1.4);
    sceneSpace.add(m);
    S.pickups.push({ mesh: m, kind: kind, vz: 4.4 + Math.random() * 1.6 });
  }
  function collectPickup(p) {
    if (p.kind === "bomb") { S.bombs = Math.min(3, S.bombs + 1); toast("قنبلة! عندك " + S.bombs, 1200); }
    else if (p.kind === "laser") { S.laserLvl = Math.min(3, S.laserLvl + 1); toast("ليزر أقوى — مستوى " + (S.laserLvl + 1), 1200); }
    else if (p.kind === "oxygen") { S.oxygen = Math.min(100, S.oxygen + 25); toast("أكسجين +25", 1100); }
    else { S.shield = 8; toast("درع 8 ثواني", 1200); }
    AUD.confirm(); zenoAct("cheer");
    sceneSpace.remove(p.mesh);
    var i = S.pickups.indexOf(p); if (i >= 0) S.pickups.splice(i, 1);
    paintItems();
  }
  function paintItems() {
    if (el.bombs) el.bombs.textContent = S.bombs;
    if (el.laserLvl) el.laserLvl.textContent = "L" + (S.laserLvl + 1);
    if (el.shield) el.shield.textContent = S.shield > 0 ? Math.ceil(S.shield) + "ث" : "—";
    if (el.bombBtn) { el.bombBtn.textContent = (isEN() ? "Bomb " : "قنبلة ") + S.bombs; el.bombBtn.classList.toggle("is-off", S.bombs <= 0); }
  }
  function useBomb() {
    if (S.stage !== "flight" || S.bombs <= 0) return;
    S.bombs--;
    paintItems();
    AUD.boom();
    for (var i = S.enemies.length - 1; i >= 0; i--) {
      var e = S.enemies[i];
      breakApart(e.mesh, { pieces: 14, scale: 1.6, color: 0x8c3f4c, flashColor: 0xffb060 });
      removeEnemy(e); S.kills++; S.score += 20;
    }
    for (var h = S.hazards.length - 1; h >= 0; h--) {
      var hz = S.hazards[h];
      if (hz.mesh.position.z > -18) {
        breakApart(hz.mesh, { pieces: 10, scale: 1.1, color: hz.kind === "rock" ? 0x8a8175 : 0xc9a45c });
        hz.alive = false; clearHazard(hz); S.hazards.splice(h, 1); S.score += 5;
      }
    }
    S.shield = Math.max(S.shield, 1.5);
    toast("قنبلة! الطريق اتفتح", 1500);
    zenoAct("cheer");
  }
  function updatePickups(dt) {
    S.pickT -= dt;
    if (S.pickT <= 0 && S.pickups.length < 3) { spawnPickup(); S.pickT = 4.5 + Math.random() * 2.5; }
    if (S.shield > 0) S.shield = Math.max(0, S.shield - dt);
    for (var i = S.pickups.length - 1; i >= 0; i--) {
      var p = S.pickups[i];
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.y += dt * 1.6;
      p.mesh.rotation.z += dt * 0.8;
      if (p.mesh.userData.halo) p.mesh.userData.halo.material.opacity = 0.35 + Math.sin(clock * 5 + p.mesh.position.x) * 0.18;
      var dx = Math.abs(p.mesh.position.x - S.ship.x * 6.2);
      var dy = Math.abs(p.mesh.position.y - S.ship.y * 3.6);
      if (p.mesh.position.z > -3.4 && dx < 1.1 && dy < 0.9) { collectPickup(p); continue; }
      if (p.mesh.position.z > 2.5) { sceneSpace.remove(p.mesh); S.pickups.splice(i, 1); }
    }
    paintItems();
  }

  function updateEnemies(dt) {
    S.enemyT -= dt;
    if (S.enemyT <= 0 && S.enemies.length < Math.max(3, Math.round(2 + ramp().f)) && S.progress < 96) { spawnEnemy(); S.enemyT = ramp().enemyEvery; }
    for (var i = S.enemies.length - 1; i >= 0; i--) {
      var e = S.enemies[i], m = e.mesh;
      e.t += dt;
      var px = S.ship.x * 6.2, py = S.ship.y * 3.6;
      if (e.hitFlash > 0) { e.hitFlash -= dt; m.scale.setScalar(1 + e.hitFlash * 0.35); }
      if (e.state === "approach") {
        m.position.z += dt * 6.2;
        m.position.x += ((px + (e.baseX > 0 ? 1.4 : -1.4)) - m.position.x) * dt * 0.9;
        m.position.y += (py * 0.6 - m.position.y) * dt * 0.9;
        m.rotation.y = Math.atan2(px - m.position.x, 8) * 0.6;
        m.rotation.z = Math.sin(clock * 2) * 0.16;
        if (m.position.z > -13.5) { e.state = "strafe"; e.t = 0; }
      } else if (e.state === "strafe") {
        m.position.x = Math.max(0.5, Math.min(2.6, e.baseX + Math.sin(clock * 1.7 + e.baseX) * 1.2));
        m.position.y = py * 0.6 + Math.sin(clock * 1.1 + e.baseX) * 0.5;
        m.rotation.z = Math.sin(clock * 3 + e.baseX) * 0.35;
        m.rotation.y = Math.sin(clock * 1.2) * 0.3;
        if (e.t > 1.2) { e.state = "aim"; e.t = 0; zenoAct("knocked"); toast("خد بالك — بتصوّب عليك!", 1100); AUD.tick(880, 0.09, 0.14); }
      } else if (e.state === "aim") {
        var k = Math.min(1, e.t / 0.9);
        m.userData.warn.material.opacity = 0.35 + Math.sin(clock * 18) * 0.3;
        m.userData.warn.scale.setScalar(1 + k * 0.6);
        m.rotation.z = Math.sin(clock * 6) * 0.12;
        if (e.t > 0.8) { enemyBullet(m, -2.2); enemyBullet(m, 2.2); m.userData.warn.material.opacity = 0; e.state = "strafe"; e.t = 0; e.cool = clock; }
      } else if (e.state === "retreat") {
        m.position.z -= dt * 3.2;
        m.position.y += dt * 0.6;
        m.userData.warn.material.opacity = 0;
        if (e.t > 1.1) { e.state = "strafe"; e.t = 0; }
      }
    }
    for (var b = S.bullets.length - 1; b >= 0; b--) {
      var bl = S.bullets[b];
      bl.mesh.position.z += bl.vz * dt;
      if (bl.vx) bl.mesh.position.x += bl.vx * dt;
      if (bl.vy) bl.mesh.position.y += bl.vy * dt;
      bl.mesh.position.x += (S.ship.x * 6.2 - bl.mesh.position.x) * dt * 0.9;
      bl.mesh.position.y += (S.ship.y * 3.6 - bl.mesh.position.y) * dt * 0.9;
      if (bl.mesh.position.z > -2.0) {
        sceneSpace.remove(bl.mesh); S.bullets.splice(b, 1);
        takeHit(16);
        toast("ضربوك! الأكسجين بينزل", 1400);
      } else if (bl.mesh.position.z > 4) { sceneSpace.remove(bl.mesh); S.bullets.splice(b, 1); }
    }
  }

  /* ---------- Zeno as part of play: every line is tied to a real state change ---------- */
  var ZFX = { treatUsed: false, warnT: 0, delayT: 0, offT: 0, dodgeT: 0 };
  function resetZfx() { ZFX = { treatUsed: false, warnT: 0, delayT: 0, offT: 0, dodgeT: 0 }; }
  function edgeWarn(side, ms) {
    if (!el.edge) return;
    el.edge.setAttribute("data-side", side);
    el.edge.classList.add("on");
    clearTimeout(edgeWarn._t);
    edgeWarn._t = setTimeout(function () { if (el.edge) el.edge.classList.remove("on"); }, ms || 1200);
  }
  function zenoEffects(dt) {
    if (S.stage !== "flight") return;
    ZFX.warnT += dt; ZFX.delayT += dt; ZFX.offT += dt; ZFX.dodgeT += dt;
    /* 1. oxygen reserve: once, and only when the gauge is really low */
    if (!ZFX.treatUsed && S.oxygen < 45 && S.oxygen > 10) {
      ZFX.treatUsed = true;
      S.oxygen = Math.min(100, S.oxygen + 8);
      AUD.grab();
      toast(isEN() ? "Zeno opened the reserve" : "زينو فتح الاحتياطي", 1600);
      say(isEN() ? "Oxygen low - I opened the reserve, 8% back." : "الأكسجين قل — فتحتلك الاحتياطي، رجعتلك 8%.", 3400, "oxygen_reserve");
    }
    /* 2. a hazard he cannot see: an arrow on the side it is really on */
    if (ZFX.warnT > 2.2) {
      for (var i = 0; i < S.hazards.length; i++) {
        var h = S.hazards[i];
        if (!h.alive || h.warned) continue;
        var hp2 = new THREE.Vector3(); h.mesh.getWorldPosition(hp2); hp2.project(camS);
        if (hp2.z < 1 && Math.abs(hp2.x) > 0.85) {
          h.warned = true; ZFX.warnT = 0;
          var right = hp2.x > 0;
          edgeWarn(right ? "right" : "left", 1500);
          AUD.tick(760, 0.1, 0.12);
          say(right ? (isEN() ? "Watch it - something coming from your right." : "خد بالك — حاجة جاية من يمينك.")
                    : (isEN() ? "Watch it - something coming from your left." : "خد بالك — حاجة جاية من شمالك."), 2600, right ? "hazard_right" : "hazard_left");
          break;
        }
      }
    }
    /* 3. an enemy about to fire: he really delays the shot */
    if (ZFX.delayT > 1.5) {
      for (var j = 0; j < S.enemies.length; j++) {
        var en = S.enemies[j];
        if (en.state === "aim" && en.t > 0.55 && !en.warnedShot) {
          en.warnedShot = true; en.t = 0; ZFX.delayT = 0;
          AUD.tick(680, 0.09, 0.1);
          say(isEN() ? "It is aiming - I slowed it, fire now!" : "بيصوّب عليك — أخّرته، اضرب دلوقتي!", 2400, "enemy_aiming");
          break;
        }
      }
    }
    /* 4. an enemy out of the cone: he really puts the lock on it */
    if (ZFX.offT > 2.5) {
      for (var k = 0; k < S.enemies.length; k++) {
        var e2 = S.enemies[k];
        var p2 = new THREE.Vector3(); e2.mesh.getWorldPosition(p2); p2.project(camS);
        if (p2.z < 1 && (Math.abs(p2.x) > 0.7 || Math.abs(p2.y) > 0.6)) {
          ZFX.offT = 0;
          S.marked = { obj: e2.mesh, enemy: e2 };
          if (el.mark) el.mark.classList.add("on");
          AUD.tick(1180, 0.06, 0.1);
          say(isEN() ? "One is off screen - I put the lock on it." : "فيه واحد بره الشاشة — قفلتلك عليه.", 2600, "enemy_offscreen");
          break;
        }
      }
    }
  }

  function updateFlight(dt) {
    zenoEffects(dt);
    S.rampT = (S.rampT || 0) + dt;
    ensureAim();
    var speed = 1.15;
    S.ship.vx += (input.right - input.left) * dt * 3.2;
    S.ship.vy += (input.up - input.down) * dt * 3.2;
    S.ship.vx *= Math.pow(0.02, dt); S.ship.vy *= Math.pow(0.02, dt);
    S.ship.x += S.ship.vx * dt * speed; S.ship.y += S.ship.vy * dt * speed;
    S.ship.x = Math.max(-0.55, Math.min(0.55, S.ship.x));
    S.ship.y = Math.max(-0.32, Math.min(0.32, S.ship.y));
    if (Math.abs(S.ship.x) > 0.01 || Math.abs(S.ship.y) > 0.01) S.fuel = Math.max(0, S.fuel - dt * 1.6);
    S.progress = Math.min(S.boss ? 96 : 100, S.progress + dt * 2.9);
    /* cockpit leans with the ship, Zeno leans too */
    cockpit.group.position.x = -S.ship.x * 0.06;
    cockpit.group.rotation.z = S.ship.vx * 0.012;
    zeno.rotation.z = -S.ship.vx * 0.03;
    if (zeno.userData.head) zeno.userData.head.rotation.y = -S.ship.x * 0.4;
    if (earth) { earth.position.x += (S.ship.x * 2 - earth.position.x) * dt * 0.5; earth.scale.setScalar(Math.max(0.2, 1 - S.progress / 130)); }
    /* reticle */
    S.aim.x += (input.right - input.left) * dt * 0.5;
    S.aim.y += (input.up - input.down) * dt * 0.5;
    S.aim.x = Math.max(-1.1, Math.min(1.1, S.aim.x));
    S.aim.y = Math.max(-0.55, Math.min(0.55, S.aim.y));
    updateLock();
    if (S.marked && markedAlive()) {
      var lpv = new THREE.Vector3();
      S.marked.obj.getWorldPosition(lpv); lpv.project(camS);
      reticle.position.set(lpv.x, lpv.y, -1.2);     /* the reticle snaps onto the locked target */
    } else {
      reticle.position.set(S.aim.x, S.aim.y - 0.05, -1.2);
    }
    /* fire */
    if (input.fire && clock - (S.lastShot || 0) > 0.2) { S.lastShot = clock; shoot(); AUD.laser(); }
    /* a clean dodge, said only when a hazard has really gone past him */
    if (ZFX.dodgeT > 5) {
      for (var dz = 0; dz < S.hazards.length; dz++) {
        var hz = S.hazards[dz];
        if (hz.alive && hz.mesh.position.z > 1.2) {
          ZFX.dodgeT = 0;
          say(isEN() ? "Nice dodge." : "عدّت من جنبك.", 1600, "dodge");
          break;
        }
      }
    }
    if (AUD.thrust) AUD.thrust(Math.min(1, Math.abs(input.left - input.right) + Math.abs(input.up - input.down)));
    /* hazards */
    S.spawnT -= dt;
    if (S.spawnT <= 0 && S.progress < 96) { spawnHazard(); S.spawnT = ramp().hazardEvery; }
    for (var i = S.hazards.length - 1; i >= 0; i--) {
      var h = S.hazards[i];
      if (!h.alive) continue;
      h.mesh.position.z += h.vz * dt;
      h.mesh.rotation.x += h.mesh.userData.spin.x * dt;
      h.mesh.rotation.y += h.mesh.userData.spin.y * dt;
      /* the ship's own position moves it out of the way: without this the
         dodge controls would do nothing and every hit would be unavoidable */
      var rel = h.mesh.position.clone();
      rel.x -= S.ship.x * 6.2; rel.y -= S.ship.y * 3.6;
      var d = rel.length();
      if (d < 1.4) {
        h.alive = false; clearHazard(h); S.hazards.splice(i, 1);
        takeHit(18);
      } else if (h.mesh.position.z > 2) { h.alive = false; clearHazard(h); S.hazards.splice(i, 1); }
    }
    updateEnemies(dt);
    if (S.progress >= 96 && !S.bossSpawned) spawnBoss();
    updateBoss(dt);
    paintMark();
    updatePickups(dt);
    updateFx(dt);
    if (laser) laser.material.opacity = Math.max(0, laser.material.opacity - dt * 6);
    if (S.progress >= 100) {
      if (S.chapter === 1) chapterCard(1, function () { S.chapter = 2; saveProgress(); paintChapter(); beginApproach(); });
      else beginApproach();
    }
  }

  /* damage is a leak, not a number: every hit makes the next one worse */
  var OXY_WARN = [70, 42, 20];
  function takeHit(base) {
    if (S.shield > 0) {
      S.shield = 0; paintItems();
      AUD.tick(1200, 0.12, 0.18);
      toast("الدرع صدّها!", 1200);
      zenoAct("nod");
      return;
    }
    S.hits++;
    S.leak = Math.min(3, S.leak + 1);
    S.oxygen = Math.max(0, S.oxygen - (base || 10));
    S.hitT = clock;
    AUD.impact();
    if (S.leak >= 3) { zenoAct("cry"); say("تسريب كبير! الأكسجين بينزل بسرعة.", 3200, "hit_3"); }
    else if (S.leak === 2) { zenoAct("knocked"); say("خبطة تانية! التسريب زاد.", 2800, "hit_2"); }
    else { zenoAct("knocked"); say("خبطة! بدأ تسريب في الأكسجين.", 2800, "hit_1"); }
    toast("خبطة! تسريب " + S.leak + "/3", 1300);
  }
  function oxygenTick(dt) {
    if (S.exploding || S.dead) return;
    if (S.leak > 0) {
      var rate = [0, 1.5, 3.1, 5.4][S.leak];
      S.oxygen = Math.max(0, S.oxygen - rate * dt);
    }
    var lvl = S.oxygen > OXY_WARN[0] ? 0 : (S.oxygen > OXY_WARN[1] ? 1 : (S.oxygen > OXY_WARN[2] ? 2 : 3));
    if (lvl !== S.stageWarn) {
      S.stageWarn = lvl;
      if (lvl === 1) { AUD.tick(660, 0.12, 0.12); say("الأكسجين بدأ يخلص. خد بالك.", 3000, "oxygen_65"); zenoAct("think"); }
      if (lvl === 2) { AUD.tick(440, 0.2, 0.16); say("الأكسجين أقل من النص! اتجنّب أي خبطة.", 3200, "oxygen_40"); zenoAct("knocked"); }
      if (lvl === 3) { AUD.tick(300, 0.3, 0.2); say("خلصنا! أي خبطة كمان ونفرقع.", 3200, "oxygen_20"); zenoAct("cry"); }
    }
    if (el.hullBar) el.hullBar.style.background = S.oxygen > 55 ? "" : (S.oxygen > 25 ? "linear-gradient(90deg,#ffb347,#ff7a45)" : "linear-gradient(90deg,#ff4d4d,#ff8080)");
    cockpitDim(lvl);
    if (S.oxygen <= 0) explode();
  }
  var cabinLights = null;
  function cockpitDim(lvl) {
    if (!cabinLights) cabinLights = { glow: consoleGlow, zeno: zenoLight };
    var k = [1, 0.78, 0.55, 0.35][Math.min(3, lvl)];
    cabinLights.glow.intensity = 0.5 * k;
    cabinLights.zeno.intensity = 0.7 * k;
    fill.intensity = 0.12 * k;
  }
  var boomPts = null;
  function explode() {
    if (S.exploding) return;
    S.exploding = 1;
    AUD.boom(); AUD.engine(false); AUD.ambient(false);
    zenoAct("cry");
    var n = 260, pos = new Float32Array(n * 3), vel = [];
    for (var i = 0; i < n; i++) {
      var v = new THREE.Vector3((Math.random() - 0.5), (Math.random() - 0.5), (Math.random() - 0.5)).normalize().multiplyScalar(0.6 + Math.random() * 1.6);
      vel.push(v);
      pos[i * 3] = 0; pos[i * 3 + 1] = 0; pos[i * 3 + 2] = -1.4;
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    boomPts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffb060, size: 0.06, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false }));
    camS.add(boomPts);
    var t0 = clock;
    (function spread() {
      if (!boomPts) return;
      if (clock - t0 > 1.6) { camS.remove(boomPts); boomPts = null; return; }
      var a = boomPts.geometry.attributes.position;
      for (var i = 0; i < n; i++) {
        a.setXYZ(i, a.getX(i) + vel[i].x * 0.08, a.getY(i) + vel[i].y * 0.08, a.getZ(i) + vel[i].z * 0.08);
      }
      a.needsUpdate = true;
      boomPts.material.opacity = Math.max(0, 1 - (clock - t0) / 1.6);
      requestAnimationFrame(spread);
    })();
    if (el.flash) { el.flash.classList.add("on"); setTimeout(function () { el.flash.classList.remove("on"); }, 420); }
    setTimeout(function () { loseAttempt("الأكسجين خلص والمركبة انفجرت"); }, 900);
  }
  function loseAttempt(reason) {
    S.exploding = 0; S.dead = true;
    if (boomPts) { camS.remove(boomPts); boomPts = null; }
    try { endMission(false, reason, S.attempt < S.attempts); }
    catch (e) { console.error('endMission failed: ' + e.message); }
  }

  /* ---------- what a shot looks like: bolt out, flash at the muzzle, spark where it lands ---------- */
  var boltMat = new THREE.MeshBasicMaterial({ color: 0x9ff2ff });
  function muzzleFlash(from) {
    var m = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ color: 0xd8fbff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.copy(from); camS.add(m);
    S.fx.push({ mesh: m, t: 0, dur: 0.12, kind: "flash" });
  }
  function boltTo(from, to, gold) {
    var m = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), gold ? new THREE.MeshBasicMaterial({ color: 0xffd27a }) : boltMat);
    m.position.copy(from); camS.add(m);
    S.fx.push({ mesh: m, from: from.clone(), to: to.clone(), t: 0, dur: 0.16, kind: "bolt" });
  }
  function sparkAt(at, gold) {
    var n = 10, pos = new Float32Array(n * 3), vel = [];
    for (var i = 0; i < n; i++) {
      pos[i * 3] = at.x; pos[i * 3 + 1] = at.y; pos[i * 3 + 2] = at.z;
      vel.push(new THREE.Vector3((Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.3));
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    var pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: gold ? 0xffd27a : 0x9ff2ff, size: 0.02, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false }));
    camS.add(pts);
    S.fx.push({ mesh: pts, vel: vel, t: 0, dur: 0.26, kind: "spark" });
  }
  function updateFx(dt) {
    for (var i = S.fx.length - 1; i >= 0; i--) {
      var f = S.fx[i];
      f.t += dt;
      var k = Math.min(1, f.t / f.dur);
      if (f.kind === "bolt") {
        f.mesh.position.lerpVectors(f.from, f.to, k);
        f.mesh.scale.setScalar(1 - k * 0.55);
      } else if (f.kind === "flash") {
        f.mesh.material.opacity = 0.9 * (1 - k);
        f.mesh.scale.setScalar(1 + k * 1.4);
      } else if (f.kind === "blast") {
        f.mesh.scale.setScalar(1 + k * 3.4);
        f.mesh.material.opacity = 0.95 * (1 - k);
      } else if (f.kind === "debris") {
        f.mesh.position.addScaledVector(f.vel, dt);
        f.vel.y -= 1.6 * dt;
        f.mesh.rotation.x += f.spin.x * dt;
        f.mesh.rotation.y += f.spin.y * dt;
        f.mesh.rotation.z += f.spin.z * dt;
        f.mesh.scale.setScalar(Math.max(0.01, 1 - k * 0.7));
      } else if (f.kind === "spark") {
        var a = f.mesh.geometry.attributes.position;
        for (var j = 0; j < f.vel.length; j++) a.setXYZ(j, a.getX(j) + f.vel[j].x * 0.05, a.getY(j) + f.vel[j].y * 0.05, a.getZ(j) + f.vel[j].z * 0.05);
        a.needsUpdate = true;
        f.mesh.material.opacity = 1 - k;
      }
      if (f.t >= f.dur) { camS.remove(f.mesh); S.fx.splice(i, 1); }
    }
    if (reticle && reticle.userData.ring) {
      var lock = !!(S.marked && markedAlive());
      reticle.userData.ring.material.color.setHex(lock ? 0xffd27a : 0x2b6f7d);
      reticle.userData.ring.material.opacity = lock ? 1 : 0.45;
      if (reticle.userData.dot) reticle.userData.dot.material.opacity = lock ? 1 : 0.35;
      reticle.scale.setScalar(lock ? 1.28 : 0.82);
    }
  }

  /* ---------- destruction: pieces fly off, flash, debris falls ---------- */
  var debrisMat = null;
  function breakApart(obj, opts) {
    opts = opts || {};
    if (!obj) return;
    var pos = new THREE.Vector3();
    obj.getWorldPosition(pos);
    var col = opts.color || 0xb9a98e;
    if (!debrisMat) debrisMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.9, metalness: 0.15, flatShading: true });
    var n = opts.pieces || 12;
    var scale = opts.scale || 1;
    for (var i = 0; i < n; i++) {
      var piece = new THREE.Mesh(new THREE.IcosahedronGeometry(0.035 * scale * (0.6 + Math.random()), 0), debrisMat);
      piece.position.copy(pos);
      piece.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      sceneSpace.add(piece);
      S.fx.push({
        mesh: piece, t: 0, dur: 1.1 + Math.random() * 0.5, kind: "debris",
        vel: new THREE.Vector3((Math.random() - 0.5) * 3.2 * scale, (Math.random() - 0.5) * 2.6 * scale, (Math.random() - 0.5) * 2.2 * scale),
        spin: new THREE.Vector3((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6)
      });
    }
    /* the flash at the point of destruction */
    var flash = new THREE.Mesh(new THREE.SphereGeometry(0.18 * scale, 14, 10), new THREE.MeshBasicMaterial({
      color: opts.flashColor || 0xffd8a0, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false
    }));
    flash.position.copy(pos);
    sceneSpace.add(flash);
    S.fx.push({ mesh: flash, t: 0, dur: 0.34, kind: "blast" });
    AUD.boom();
  }

  function shoot() {
    ensureAim();
    var a = new THREE.Vector3(S.aim.x, S.aim.y - 0.05, -1.2);
    var p = laser.geometry.attributes.position;
    p.setXYZ(0, 0.02, -0.45, -1.5); p.setXYZ(1, a.x, a.y, a.z); p.needsUpdate = true;
    laser.material.opacity = 0.95;
    S.shotCount = (S.shotCount || 0) + 1;
    var from = new THREE.Vector3(0.02, -0.45, -1.3);
    var to = new THREE.Vector3(aimX, aimY, -1.2);
    muzzleFlash(from);
    boltTo(from, to, false);
    /* the shot travels along the aim ray: only what is on that line, in front
       of the camera, can be hit. No screen-space guessing, no hits behind him. */
    var aimX = S.aim.x, aimY = S.aim.y - 0.05;
    if (S.marked && markedAlive()) {
      var mp = new THREE.Vector3();
      S.marked.obj.getWorldPosition(mp);
      var mv = mp.clone().project(camS);
      if (mv.z < 1) { aimX = mv.x; aimY = mv.y; }
    }
    var ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(aimX, aimY), camS);
    ray.far = 200;
    var targets = [];
    for (var ei = 0; ei < S.enemies.length; ei++) targets.push({ obj: S.enemies[ei].mesh, enemy: S.enemies[ei] });
    if (S.boss) targets.push({ obj: S.boss.mesh, boss: true });
    for (var hi = 0; hi < S.hazards.length; hi++) { if (S.hazards[hi].alive) targets.push({ obj: S.hazards[hi].mesh, hazard: S.hazards[hi] }); }
    var objs = targets.map(function (t) { return t.obj; });
    var hits = objs.length ? ray.intersectObjects(objs, true) : [];
    var firstHit = null, firstEntry = null;
    if (hits.length) {
      var rootObj = hits[0].object;
      while (rootObj && objs.indexOf(rootObj) < 0) rootObj = rootObj.parent;
      for (var ti = 0; ti < targets.length; ti++) if (targets[ti].obj === rootObj) { firstHit = hits[0]; firstEntry = targets[ti]; break; }
    }
    if (firstEntry && firstEntry.boss && S.boss) {
      var bs = S.boss;
      bs.hp -= 1; bs.hitFlash = 0.18;
      sparkAt(to, true); AUD.impact();
      S.score += 6;
      if (bs.hp <= 0) killBoss();
      else { toast(isEN() ? "Hit! " + bs.hp + " left" : "ضربة! فاضل " + bs.hp, 900); }
      return;
    }
    if (firstEntry && firstEntry.enemy) {
      var en = firstEntry.enemy;
      en.hp -= 1 + Math.min(1, S.laserLvl || 0); en.hitFlash = 0.22; en.state = "retreat"; en.t = 0;
      AUD.impact(); zenoAct("cheer");
      sparkAt(to, true);
      if (en.hp > 0) {
        /* first hit: it breaks open, shrinks and darkens, so the next one reads as the finisher */
        en.mesh.scale.multiplyScalar(0.82);
        en.mesh.traverse(function (o) {
          if (o.material && o.material.color) { o.material = o.material.clone(); o.material.color.multiplyScalar(0.6); }
        });
        breakApart(en.mesh, { pieces: 5, scale: 0.8, color: 0x8c3f4c, flashColor: 0xffb060 });
        sparkAt(to, true);
        AUD.impact();
      }
      if (en.hp <= 0) {
        breakApart(en.mesh, { pieces: 14, scale: 1.5, color: 0x8c3f4c, flashColor: 0xffb060 });
        removeEnemy(en); S.kills++; S.score += 25;
        toast("أسقطت مركبة معادية!", 1200);
        say(Z.kill || "أسقطتها! المركبة دي كانت جاية تضربنا.", 2600, "enemy_kill");
      } else {
        toast("ضربة! فاضل " + en.hp + " من 4", 1000);
        say(Z.enemyHit || "ضربتها! بس لسه فيها.", 2200, "enemy_hit");
      }
      return;
    }
    if (firstEntry && firstEntry.hazard) {
      var hit = firstEntry.hazard;
      hit.alive = false;
      S.score += hit.kind === "rock" ? 10 : 15;
      breakApart(hit.mesh, { pieces: hit.kind === "rock" ? 12 : 9, scale: hit.kind === "rock" ? 1.2 : 1.0, color: hit.kind === "rock" ? 0x8a8175 : 0xc9a45c });
      clearHazard(hit);
      var idx = S.hazards.indexOf(hit); if (idx >= 0) S.hazards.splice(idx, 1);
      zenoAct("laugh");
      toast(hit.kind === "rock" ? "الجسم اتفتّت!" : "القمر الصناعي اتفرقع!", 900);
      say(hit.kind === "rock" ? (Z.hitRock || "جسم صغير اتفتّت. الأجسام دي بقايا من أول تكوّن المجموعة الشمسية.") : (Z.hitSat || "قمر صناعي. الحطام المداري بيلف الأرض بسرعة 7-8 كم/ث."), 4200, hit.kind === "rock" ? "hit_rock" : "hit_sat");
      return;
    }
    sparkAt(to, false);
  }

  /* ---------- stage 3: approach and sampling ---------- */
  function beginApproach() {
    setStage("approach");
    bennuGroup.visible = true;
    if (!bennu && !standIn) {
      standIn = W.bennu({ detail: 5 });
      standIn.scale.setScalar(1.0);
      bennuGroup.add(standIn);
      S.usingStandIn = true;
    }
    bennuGroup.position.set(0.55, 1.35, -13.5);
    bennuGroup.rotation.set(0.35, -0.6, 0.1);
    S.ship.x = 0; S.ship.y = 0; S.ship.vx = 0; S.ship.vy = 0;
    S.armPos = 0; S.holding = false; S.stowed = false;
    arm.visible = true;
    if (earth) earth.visible = false;
    S.hazards.forEach(clearHazard); S.hazards = [];
    for (var q2 = S.enemies.length - 1; q2 >= 0; q2--) removeEnemy(S.enemies[q2]);
    for (var q3 = S.bullets.length - 1; q3 >= 0; q3--) { sceneSpace.remove(S.bullets[q3].mesh); S.bullets.splice(q3, 1); }
    for (var q4 = S.pickups.length - 1; q4 >= 0; q4--) { sceneSpace.remove(S.pickups[q4].mesh); S.pickups.splice(q4, 1); }
    for (var q5 = S.fx.length - 1; q5 >= 0; q5--) { camS.remove(S.fx[q5].mesh); S.fx.splice(q5, 1); }
    clearMark(false);
    if (reticle) reticle.visible = false;
    if (laser) laser.material.opacity = 0;
    if (el.objective) el.objective.textContent = isEN()
      ? "Bring the ship to " + SITE + ", lower the arm and pull the sample"
      : "قرّب المركبة من موقع " + SITE + "، نزّل الذراع واسحب العينة";
    toast("وصلت " + NAME + " — ظبّط المركبة على الموقع", 2400);
    AUD.engine(false);
    zenoAct("think"); say(Z.arrive || ("وصلنا " + NAME + ". ظبّط المركبة على موقع " + SITE + " ونزّل الذراع."), 5200, "arrive");
    if (el.stageTag) el.stageTag.textContent = TR("game.stageTag", "المرحلة") + " 3";
  }
  var sampleMesh = null;
  function ensureSample() {
    if (sampleMesh) return sampleMesh;
    var g = new THREE.Group();
    var m = new THREE.MeshStandardMaterial({ color: 0x8b8172, roughness: 0.95, metalness: 0.03, flatShading: true });
    for (var i = 0; i < 5; i++) {
      var rock = new THREE.Mesh(new THREE.IcosahedronGeometry(0.02 + Math.random() * 0.02, 0), m);
      rock.position.set((Math.random() - 0.5) * 0.07, (Math.random() - 0.5) * 0.05, (Math.random() - 0.5) * 0.07);
      rock.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      g.add(rock);
    }
    return g;
  }
  function siteScreen() {
    if (!bennu || !S.sitePos) return { x: 0, y: 0 };
    var w = new THREE.Vector3().copy(siteMarker.position).applyMatrix4(bennuGroup.matrixWorld);
    var v = w.clone().project(camS);
    return { x: v.x, y: v.y, z: v.z, world: w };
  }
  function updateApproach(dt) {
    S.ship.vx += (input.right - input.left) * dt * 2.4;
    S.ship.vy += (input.up - input.down) * dt * 2.4;
    S.ship.vx *= Math.pow(0.03, dt); S.ship.vy *= Math.pow(0.03, dt);
    S.ship.x = Math.max(-0.5, Math.min(0.5, S.ship.x + S.ship.vx * dt));
    S.ship.y = Math.max(-0.35, Math.min(0.35, S.ship.y + S.ship.vy * dt));
    if (Math.abs(S.ship.x) > 0.004 || Math.abs(S.ship.y) > 0.004) S.fuel = Math.max(0, S.fuel - dt * 1.1);

    var targetZ = -10.5 + Math.sin(clock * 0.6) * 0.15;
    bennuGroup.position.z += (targetZ - bennuGroup.position.z) * dt * 1.2;
    bennuGroup.position.x = 0.55 - S.ship.x * 7.4;
    bennuGroup.position.y = 1.35 - S.ship.y * 5.2;
    bennuGroup.rotation.y += dt * 0.03;

    /* arm: 0 = stowed, 1 = fully down */
    var dir = (input.armup ? -1 : 0) + (input.armdn ? 1 : 0);
    S.armPos = Math.max(0, Math.min(1, S.armPos + dir * dt * 0.85));
    var ang = -1.15 + S.armPos * 1.7;
    arm.userData.pivot.rotation.x = ang;
    arm.userData.wrist.rotation.x = -ang * 0.55 + 0.1;
    arm.rotation.z = Math.sin(clock * 1.2) * 0.01;
    cockpit.group.position.x = -S.ship.x * 0.05;
    zeno.rotation.z = -S.ship.vx * 0.02;
    if (zeno.userData.head) zeno.userData.head.rotation.y = -0.2 + Math.sin(clock * 0.5) * 0.12;

    /* the arm has a target band and a timing window: line it up, catch the window */
    S.winCycle = (S.winCycle || 0) + dt;
    var cyc = S.winCycle % 5.0;
    S.windowOpen = cyc > 0.7 && cyc < 2.1;
    if (el.armZone) el.armZone.classList.toggle("open", !!S.windowOpen);
    if (S.windowOpen && !S.wasOpen) { AUD.tick(1180, 0.07, 0.12); toast("دلوقتي! ظبّط الذراع في المنطقة", 900); }
    S.wasOpen = S.windowOpen;

    /* is the site under the window centre? */
    var sp = siteScreen();
    var dx = Math.abs(sp.x), dy = Math.abs(sp.y);
    S.aligned = dx < 0.3 && dy < 0.3;
    if (S.aligned !== S.wasAligned) {
      S.wasAligned = S.aligned;
      if (el.align) { el.align.textContent = S.aligned ? "الموقع تحت المركبة ✓" : "حرّك المركبة لحد ما الموقع يبقى في النص"; el.align.classList.toggle("on", S.aligned); }
      if (S.aligned) { AUD.tick(1040, 0.07, 0.12); zenoAct("nod"); }
    }
    S.reach = S.armPos;
    var ready = S.aligned && S.armPos > 0.3 && !S.holding;
    if (arm.userData.glow) arm.userData.glow.material.opacity = ready ? 0.55 + Math.sin(clock * 6) * 0.25 : 0.0;
    if (ready && !S.prompted) { S.prompted = true; toast("دوس «اسحب» عشان تاخد العينة", 1600); AUD.tick(880, 0.08, 0.16); }
    if (!ready) S.prompted = false;

    if (S.holding && S.armPos < 0.22 && !S.stowed) {
      S.stowed = true;
      AUD.confirm(); zenoAct("dance");
      say(Z.stow || "اتخزنت! العينة دي فيها طين مائي وفوسفات وكربون.", 5000, "stow");
      chapterCard(2, function () { beginLab(); });
    }
    if (el.armBar) el.armBar.style.width = Math.round(S.armPos * 100) + "%";
    if (siteMarker.userData.ring) siteMarker.userData.ring.material.opacity = 0.6 + Math.sin(clock * 3.4) * 0.3;
    if (siteMarker.userData.beam) siteMarker.userData.beam.material.opacity = 0.2 + Math.sin(clock * 2.2) * 0.12;
  }

  /* the grab is one idea: site under the ship, arm down, press. The timing window
     only decides the bonus. A miss costs nothing, so he can always try again. */
  function grab() {
    if (S.stage !== "approach" || S.holding || S.stowed) return;
    var sp = siteScreen();
    var centred = Math.abs(sp.x) < 0.3 && Math.abs(sp.y) < 0.3;
    var lowered = S.armPos > 0.3;
    if (centred && lowered) {
      S.holding = true;
      sampleMesh = ensureSample();
      arm.userData.head.add(sampleMesh);
      sampleMesh.position.set(0, -0.09, 0);
      var bonus = !!S.windowOpen;
      S.score += bonus ? 60 : 35;
      AUD.grab(); zenoAct("cheer");
      toast(bonus
        ? (isEN() ? "Perfect grab - inside the window" : "عينة مثالية! جوه النافذة")
        : (isEN() ? "Sample in the arm - raise it to stow" : "العينة في الذراع — ارفع الذراع عشان تخزّنها"), 2200);
      say(Z.grab || "إيدك على العينة! ارفع الذراع لفوق عشان نخزّنها.", 3800, "grab");
      return;
    }
    /* a miss costs nothing: one short line that says what to fix */
    AUD.tick(420, 0.1, 0.08); zenoAct("think");
    var why = !centred
      ? (isEN() ? "Move until the site sits in the middle" : "حرّك لحد ما الموقع يبقى في النص")
      : (isEN() ? "Lower the arm first, then grab" : "نزّل الذراع الأول وبعدين اسحب");
    say(isEN() ? "Not lined up yet. Move to the middle and lower the arm." : "لسه مش مظبوط. قرّب من النص، ونزّل الدراع.", 2600, "arm_miss");
  }
  function throwSample() {
    if (S.stage !== "approach") return;
    if (!S.holding) { toast("مفيش عينة في إيدك", 1000); return; }
    S.holding = false; S.score = Math.max(0, S.score - 20); AUD.release(); zenoAct("sulk");
    if (sampleMesh) {
      arm.userData.head.remove(sampleMesh);
      var w = new THREE.Vector3(); arm.userData.head.getWorldPosition(w);
      sampleMesh.position.copy(w); sceneSpace.add(sampleMesh);
      var drift = sampleMesh;
      var t0 = clock;
      (function fly() {
        if (clock - t0 > 2.4 || S.stage !== "approach") return;
        drift.position.z -= 0.06; drift.position.y -= 0.02; drift.rotation.x += 0.04;
        requestAnimationFrame(fly);
      })();
      sampleMesh = null;
    }
    toast("رميت العينة في الفضا! ارجع جيب واحدة تانية", 1800);
    say(Z.throwLine || "رميتها! العينة دي مادة عمرها 4.5 مليار سنة.", 3800, "throw");
  }

  /* ---------- chapter 3: the lab ---------- */
  var LAB_FACTS = {
    carbon: {
      ar: "كربون غني: العينة فيها كربون أكثر من أي عينة كويكب قبلها، وبعضه في جزيئات عضوية.",
      en: "Carbon-rich: the sample holds more carbon than any asteroid sample before it, some of it in organic molecules.",
      shortAr: "كربون عضوي", shortEn: "Organic carbon"
    },
    clay: {
      ar: "طين فيه ماء: معادن طينية متحجرة فيها ماء، وده دليل على ماء سائل كان على الجسم الأصلي.",
      en: "Water-bearing clay: hydrated clay minerals, evidence of liquid water on the parent body.",
      shortAr: "طين مائي", shortEn: "Water-bearing clay"
    },
    phos: {
      ar: "فوسفات: حبيبات فوسفات مش متوقعة، وده يرجّح وجود بيئة مائية قديمة.",
      en: "Phosphate: unexpected phosphate grains, pointing to an ancient watery environment.",
      shortAr: "فوسفات", shortEn: "Phosphate"
    }
  };
  /* ---------- chapter 3: the microscope ---------- */
  var SCOPE = { i: 0, sharp: false, done: 0, list: [] };
  /* Two of the twelve are real CC-licensed photographs, shown exactly as published and
     unmodified, with author and licence under the eyepiece. The other ten are our own
     drawn illustrations, built to the feature that decides the answer in the spotting key.
     Nothing here claims to be a photographed slide. */
  /* Eleven real photographed meteorites. Every one is a Commons file shipped exactly as
     downloaded: no crop, no grade, so the "unmodified" line on each credit stays true.
     rock-11 is a cut slice photographed as an object, not through a lens, so it is kept
     out of the first slot of every run. */
  var SPECIMENS = [
    { img: "assets/lab/rock-01.jpg", real: true, who: "Solar Anamnesis", lic: "CC0",
      src: "https://commons.wikimedia.org/wiki/File:NWA_5930_Meteorite_Thin_Section_Chondrule_-_Image_7.jpg",
      ar: "كوندرول أوليفين مشبّك", en: "Barred-olivine chondrule",
      siteAr: "نيزك NWA 5930", siteEn: "NWA 5930 meteorite",
      d1ar: "كوندرول زجاجي", d1en: "Glassy chondrule",
      d2ar: "كوندرول إشعاعي بيروكسيني", d2en: "Radial pyroxene chondrule",
      factAr: "قضبان أوليفين متوازية جوه دايرة واحدة. القضبان بتبان لما الصهارة تتبرد بسرعة كبيرة، فالبلورات مالحقتش تكبر غير في اتجاه واحد.",
      factEn: "Parallel olivine bars inside one circle. The bars appear when the melt cools fast, so the crystals only had time to grow in one direction." },
    { img: "assets/lab/rock-02.jpg", real: true, who: "Solaranamnesis", lic: "CC0",
      src: "https://commons.wikimedia.org/wiki/File:Northwest_Africa_(NWA)_2224_Meteorite_Thin_Section.jpg",
      ar: "مقطع كامل لكوندرايت كربوني", en: "Whole section of a carbonaceous chondrite",
      siteAr: "نيزك NWA 2224 — CV3", siteEn: "NWA 2224 meteorite — CV3",
      d1ar: "كوندرايت عادي", d1en: "Ordinary chondrite",
      d2ar: "أكوندريت", d2en: "Achondrite",
      factAr: "الكور الصغيرة اللي جوه أرضية داكنة دي كوندرولات، والأرضية اللي بينهم هي المصفوفة — فيها طين ومادة عضوية وماء متحجّر.",
      factEn: "The small round bodies in a dark groundmass are chondrules; the groundmass between them is the matrix, holding clay, organic matter and water." },
    { img: "assets/lab/rock-03.jpg", real: true, who: "North Creaton (courtesy Keith D. Lemons)", lic: "CC BY-SA 4.0",
      src: "https://commons.wikimedia.org/wiki/File:Hart_CK3_Chondrule-5mmFOV-01.jpg",
      ar: "كوندرول واحد كبير", en: "One large chondrule",
      siteAr: "نيزك Hart — CK3", siteEn: "Hart meteorite — CK3",
      d1ar: "تجمّع غني بالكالسيوم والألومنيوم (CAI)", d1en: "Calcium-aluminium-rich inclusion (CAI)",
      d2ar: "حبيبة أوليفين منفردة", d2en: "Single olivine grain",
      factAr: "كوندرول واحد بحجم حبة رمل، حواليه هالة من الغبار. الكوندرولات من أقدم الحاجات اللي اتصلّبت في النظام الشمسي.",
      factEn: "One chondrule the size of a grain of sand, wrapped in a dust rim. Chondrules are among the oldest solids that ever set in the solar system." },
    { img: "assets/lab/rock-04.jpg", real: true, who: "Jeff Barton", lic: "CC BY 2.0",
      src: "https://commons.wikimedia.org/wiki/File:JaH_026_type_L3.1_xpolar.jpg",
      ar: "كوندرايت عادي تحت ضوء مستقطب", en: "Ordinary chondrite in cross-polarised light",
      siteAr: "نيزك JaH 026 — L3.1", siteEn: "JaH 026 meteorite — L3.1",
      d1ar: "كوندرايت كربوني", d1en: "Carbonaceous chondrite",
      d2ar: "أكوندريت", d2en: "Achondrite",
      factAr: "الألوان دي مش ألوان الصخر. دي ألوان البلورات تحت ضوء مستقطب متقاطع: كل لون معناه اتجاه بلورة مختلف، والرمادي معناه إن الحبيبة مش بلورة.",
      factEn: "These are not the rock's colours. They are crystal colours under crossed polarisers: each colour is a different crystal orientation, and grey means the grain is not a crystal." },
    { img: "assets/lab/rock-05.jpg", real: true, who: "Bérczi Szaniszló", lic: "CC BY-SA 3.0",
      src: "https://commons.wikimedia.org/wiki/File:Glassy_chondrule.jpg",
      ar: "كوندرول زجاجي", en: "Glassy chondrule",
      siteAr: "شريحة نيزك", siteEn: "meteorite thin section",
      d1ar: "كوندرول أوليفين مشبّك", d1en: "Barred-olivine chondrule",
      d2ar: "حبيبة كوارتز", d2en: "Quartz grain",
      factAr: "سطح أملس زي الزجاج وشقوق رفيعة جواه. الصهارة بردت بسرعة كبيرة، فمالحقتش البلورات تتكوّن — ده زجاج بركاني مش بلورة.",
      factEn: "A glassy smooth body with fine cracks. The melt cooled too fast for crystals to form, so this is volcanic glass, not a crystal." },
    { img: "assets/lab/rock-06.jpg", real: true, who: "Camilacaviedescameron", lic: "CC BY-SA 4.0",
      src: "https://commons.wikimedia.org/wiki/File:Condrito_Ordinario_chileno_bajo_el_microscopio_con_luz_transmitida,_nicoles_cruzados.jpg",
      ar: "مقطع كامل لكوندرايت عادي", en: "Whole section of an ordinary chondrite",
      siteAr: "نيزك تشيلي — L6", siteEn: "Chilean meteorite — L6",
      d1ar: "كوندرايت كربوني CV3", d1en: "CV3 carbonaceous chondrite",
      d2ar: "كوندرايت CK", d2en: "CK chondrite",
      factAr: "الـL6 معناها إن الصخر اتسخّن جامد جوه الكويكب الأم بعد ما اتكوّن، فمعالم الكوندرولات بقت باهتة ومندمجة في بعضها.",
      factEn: "L6 means the rock was strongly heated inside its parent asteroid after it formed, so the chondrule outlines have blurred and merged." },
    { img: "assets/lab/rock-07.jpg", real: true, who: "Ringwoodit", lic: "CC BY-SA 4.0",
      src: "https://commons.wikimedia.org/wiki/File:Schockader_mit_Ringwoodit.jpg",
      ar: "عرق صدمي فيه رينجوودايت", en: "Shock vein with ringwoodite",
      siteAr: "شريحة نيزك", siteEn: "meteorite thin section",
      d1ar: "عرق كربونات", d1en: "Carbonate vein",
      d2ar: "كوندرول زجاجي", d2en: "Glassy chondrule",
      factAr: "الشق الداكن ده عرق صدمة. ارتطام هائل دفع حبيبات الأوليفين لضغط عالي جداً، فاتحوّلت لرينجوودايت — معدن بيشيل ماء جوه تركيبته.",
      factEn: "The dark cut is a shock vein. A huge impact drove olivine grains to very high pressure and they turned into ringwoodite, a mineral that carries water inside its structure." },
    { img: "assets/lab/rock-08.jpg", real: true, who: "Steve Jurvetson", lic: "CC BY 2.0",
      src: "https://commons.wikimedia.org/wiki/File:CV3_Carbonaceous_Chondrule_%E2%80%94_5x_Zoom_(50868372247).jpg",
      ar: "كوندرول كربوني بتكبير عالي", en: "Carbonaceous chondrule at 5x zoom",
      siteAr: "كوندرايت CV3", siteEn: "CV3 chondrite",
      d1ar: "تجمّع غني بالكالسيوم والألومنيوم (CAI)", d1en: "Calcium-aluminium-rich inclusion (CAI)",
      d2ar: "كوندرول زجاجي", d2en: "Glassy chondrule",
      factAr: "كوندرول كبير في وسط مصفوفة داكنة. الاسم نفسه جاي من اليوناني chondros — حبة، لأنها بتبان كورة صغيرة.",
      factEn: "A large chondrule in a dark matrix. The name comes from the Greek chondros, a grain, because it reads as a small round body." },
    { img: "assets/lab/rock-09.jpg", real: true, who: "Estephend", lic: "CC BY 4.0",
      src: "https://commons.wikimedia.org/wiki/File:Microscopic_photo_of_a_meteorite_slice.jpg",
      ar: "كوندرولات متزاحمة في شريحة", en: "Packed chondrules in a section",
      siteAr: "شريحة نيزك", siteEn: "meteorite slice",
      d1ar: "كوندرول زجاجي", d1en: "Glassy chondrule",
      d2ar: "عرق صدمي", d2en: "Shock vein",
      factAr: "كوندرولات ورا بعض، كل واحد ليه حدوده. الصخر ده اتجمع من كور صغيرة اتلزقت في بعضها، مش من صهارة واحدة كبيرة.",
      factEn: "Chondrules shoulder to shoulder, each with its own edge. The rock accreted from small round bodies that stuck together, not from one big melt." },
    { img: "assets/lab/rock-10.jpg", real: true, who: "Steve Jurvetson", lic: "CC BY 2.0",
      src: "https://commons.wikimedia.org/wiki/File:CV3_Carbonaceous_Chondrules_(50867554858).jpg",
      ar: "كوندرولات على سطح مقطوع", en: "Chondrules on a cut surface",
      siteAr: "كوندرايت CV3", siteEn: "CV3 chondrite",
      d1ar: "مقطع كامل لكوندرايت كربوني", d1en: "Whole section of a carbonaceous chondrite",
      d2ar: "كوندرول أوليفين مشبّك", d2en: "Barred-olivine chondrule",
      factAr: "ده سطح مقطوع مش شريحة رقيقة، فالنور بيرتد منه مش بيعدّي منه. برضه الكوندرولات والـCAI بتبان بالشكل واللون.",
      factEn: "A cut surface, not a thin section, so light reflects off it instead of passing through. Chondrules and CAIs still read by shape and colour." },
    { img: "assets/lab/rock-11.jpg", real: true, who: "Ahmad Fairuz", lic: "CC BY 4.0",
      src: "https://commons.wikimedia.org/wiki/File:10499_-_Detailed_Slice.png",
      ar: "شريحة نيزك كاملة", en: "Whole meteorite slice",
      siteAr: "نيزك — سطح مقطوع", siteEn: "meteorite — cut slice",
      d1ar: "مقطع كامل لكوندرايت كربوني", d1en: "Whole section of a carbonaceous chondrite",
      d2ar: "كوندرول واحد كبير", d2en: "One large chondrule",
      factAr: "السطح المقطوع بيوريك الشكل العام: حبيبات فاتحة في أرضية داكنة، وقشرة رقيقة على الحدود. ده منظر بالعين، مش من خلال الميكروسكوب.",
      factEn: "A cut face shows the whole sample at once: pale grains in a dark groundmass and a thin crust at the edge. This is the eye's view, not the microscope's." }
  ];
  function scopeOptions(correct) {
    var out = [isEN() ? correct.en : correct.ar];
    var d1 = isEN() ? correct.d1en : correct.d1ar, d2 = isEN() ? correct.d2en : correct.d2ar;
    if (d1 && d1 !== out[0]) out.push(d1);
    if (d2 && d2 !== out[0] && out.length < 3) out.push(d2);
    var pool = SPECIMENS.map(function (x) { return isEN() ? x.en : x.ar; });
    for (var i = 0; i < pool.length && out.length < 4; i++) if (out.indexOf(pool[i]) < 0) out.push(pool[i]);
    for (var j = out.length - 1; j > 0; j--) { var k = Math.floor(Math.random() * (j + 1)); var t = out[j]; out[j] = out[k]; out[k] = t; }
    return out;
  }
  /* ---------- the cover on the slide: he wipes it off before the focus means anything ---------- */
  var DUST = { on: false, ctx: null, cells: {}, need: 14 };
  function paintScopeStats() {
    var box = document.getElementById("sc-stats");
    if (!box) return;
    var total = SCOPE.list && SCOPE.list.length ? SCOPE.list.length : 5;
    var n = Math.min(total, SCOPE.i + 1);
    box.textContent = (isEN() ? "Specimen " + n + "/" + total + " · errors " + (SCOPE.err || 0)
                              : "العينة " + n + "/" + total + " · أخطاء " + (SCOPE.err || 0));
  }
  function resetDust() {
    var cv = document.getElementById("sc-dust");
    if (!cv) return;
    var w = el.scField ? el.scField.clientWidth : 0, h = el.scField ? el.scField.clientHeight : 0;
    if (!w || !h) { setTimeout(resetDust, 150); return; }
    cv.width = w; cv.height = h;
    cv.style.opacity = "1"; cv.style.transition = "none"; cv.style.pointerEvents = "auto";
    var ctx = cv.getContext("2d");
    if (!ctx) return;
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, w, h);
    var g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, "#2b3038"); g.addColorStop(0.5, "#3b3327"); g.addColorStop(1, "#232a31");
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    for (var i = 0; i < 1600; i++) {
      var x = Math.random() * w, y = Math.random() * h, r = Math.random() * 2.4 + 0.4;
      ctx.fillStyle = "rgba(" + (150 + (Math.random() * 70 | 0)) + "," + (140 + (Math.random() * 60 | 0)) + "," + (118 + (Math.random() * 50 | 0)) + "," + (0.10 + Math.random() * 0.26).toFixed(2) + ")";
      ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
    }
    DUST.on = true; DUST.ctx = ctx; DUST.cells = {};
    cv.onpointerdown = function (e) {
      if (cv.setPointerCapture && e.pointerId !== undefined) { try { cv.setPointerCapture(e.pointerId); } catch (err) {} }
      dustWipe(e);
      cv.onpointermove = dustWipe;
    };
    cv.onpointerup = function () { cv.onpointermove = null; };
    cv.onpointercancel = function () { cv.onpointermove = null; };
  }
  function dustWipe(e) {
    if (!DUST.on) return;
    if (e.cancelable) e.preventDefault();
    var cv = e.currentTarget || document.getElementById("sc-dust");
    if (!cv) return;
    var r = cv.getBoundingClientRect();
    if (!r.width || !r.height) return;
    var x = e.clientX - r.left, y = e.clientY - r.top;
    var ctx = DUST.ctx;
    if (!ctx) return;
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath(); ctx.arc(x, y, 26, 0, 6.2832); ctx.fill();
    var cx = Math.min(5, Math.max(0, Math.floor(x / (r.width / 6))));
    var cy = Math.min(3, Math.max(0, Math.floor(y / (r.height / 4))));
    DUST.cells[cx + "," + cy] = 1;
    var n = 0; for (var k in DUST.cells) if (DUST.cells.hasOwnProperty(k)) n++;
    if (el.scMsg && n < DUST.need) el.scMsg.textContent = (isEN() ? "Keep wiping — " : "كمّل مسح — ") + Math.round(n / 24 * 100) + "%";
    if (n >= DUST.need) dustDone();
  }
  function dustDone() {
    if (!DUST.on) return;
    DUST.on = false;
    var cv = document.getElementById("sc-dust");
    if (cv) { cv.onpointerdown = null; cv.onpointermove = null; cv.onpointerup = null; cv.style.transition = "opacity .35s"; cv.style.opacity = "0"; cv.style.pointerEvents = "none"; }
    SCOPE.cleared = true;
    if (el.scFocus) { el.scFocus.disabled = false; el.scFocus.value = 0; }
    if (el.scImg) el.scImg.style.filter = "blur(18px) saturate(1.05) brightness(.55)";
    if (el.scMsg) el.scMsg.textContent = isEN() ? "There it is. Now move the focus until it is sharp." : "بانت. دلوقتي حرّك التركيز لحد ما تبقى واضحة.";
    AUD.tick(720, 0.08, 0.1);
  }

  function paintScope() {
    var sp = SPECIMENS[SCOPE.list.length ? SCOPE.list[SCOPE.i] : SCOPE.i];
    if (!sp) return;
    if (el.scImg) el.scImg.src = sp.img;
    SCOPE.sharp = false;
    SCOPE.cleared = false;
    if (el.scFocus) { el.scFocus.value = 0; el.scFocus.disabled = true; }
    if (el.scImg) el.scImg.style.filter = "blur(18px) saturate(1.05) brightness(.55)";
    if (el.scField) el.scField.classList.toggle("real", !!sp.real);
    paintScopeStats();
    resetDust();
    if (el.scCredit) {
      el.scCredit.innerHTML = sp.real
        ? (isEN() ? "Photo: " : "صورة: ") + '<a href="' + sp.src + '" target="_blank" rel="noopener">' + sp.who + "</a>" +
          (isEN() ? " — licence " : " — رخصة ") + sp.lic + (isEN() ? " — Wikimedia Commons — unmodified" : " — ويكيميديا كومنز — بدون تعديل")
        : (isEN() ? "Illustration drawn for SB — not a photographed slide." : "رسمة اتعملت لـ SB — مش صورة شريحة حقيقية.");
    }
    if (el.scMsg) el.scMsg.textContent = isEN() ? "The slide is covered. Wipe it with your finger first." : "الشريحة مغطّية. امسح الغطا بإيدك الأول.";
    if (el.scWall) {
      el.scWall.innerHTML = "";
      scopeOptions(sp).forEach(function (label) {
        var b = document.createElement("button");
        b.type = "button";
        b.textContent = label;
        b.addEventListener("click", function () { scopePick(label, sp, b); });
        el.scWall.appendChild(b);
      });
    }
  }
  function scopePick(label, sp, btn) {
    if (!SCOPE.cleared) { if (el.scMsg) el.scMsg.textContent = isEN() ? "Wipe the cover off first." : "امسح الغطا الأول."; return; }
    if (!SCOPE.sharp) { if (el.scMsg) el.scMsg.textContent = TR("game.scopeSharpen", "حرّك التركيز لحد ما الصورة تبقى واضحة"); return; }
    if (label !== (isEN() ? sp.en : sp.ar)) {
      btn.classList.add("wrong");
      SCOPE.err = (SCOPE.err || 0) + 1; paintScopeStats();
      AUD.tick(300, 0.12, 0.1); zenoAct("think");
      if (el.scMsg) el.scMsg.textContent = TR("game.scopeWrong", "مش دي. بص تاني.");
      setTimeout(function () { btn.classList.remove("wrong"); }, 700);
      return;
    }
    btn.classList.add("right");
    AUD.confirm(); zenoAct("cheer");
    S.score += 45; SCOPE.done++;
    if (el.scMsg) el.scMsg.textContent = TR("game.scopeRight", "صح! ") + (isEN() ? sp.en : sp.ar) + " — " + (isEN() ? sp.siteEn : sp.siteAr);
    say(isEN() ? sp.factEn : sp.factAr, 4200);
    setTimeout(function () {
      if (SCOPE.i + 1 < (SCOPE.list.length || SPECIMENS.length)) { SCOPE.i++; paintScope(); }
      else showCompounds();
    }, 1400);
  }
  /* ---------- the memory phase: ten seconds with every specimen and its name ---------- */
  var STUDY_SECS = 10;
  function openStudy(cb) {
    var ov = document.getElementById("g-study"), grid = document.getElementById("g-study-grid");
    if (!ov || !grid) { cb(); return; }
    grid.innerHTML = "";
    /* the cut slice (last entry) always comes last: it is the weakest image and
       it must not be the first thing he sees in a run */
    var order = SPECIMENS.map(function (_, i) { return i; }).filter(function (i) { return i !== SPECIMENS.length - 1; });
    order.push(SPECIMENS.length - 1);
    order.forEach(function (i) {
      var sp = SPECIMENS[i];
      var fig = document.createElement("figure");
      fig.className = "st-card";
      var im = document.createElement("img");
      im.src = sp.img; im.alt = isEN() ? sp.en : sp.ar; im.loading = "eager";
      fig.appendChild(im);
      var cap = document.createElement("figcaption");
      cap.textContent = isEN() ? sp.en : sp.ar;
      fig.appendChild(cap);
      grid.appendChild(fig);
    });
    ov.classList.add("on");
    var num = document.getElementById("g-study-t"), fill = document.getElementById("g-study-fill");
    var left = STUDY_SECS;
    if (num) num.textContent = String(left);
    if (fill) fill.style.width = "100%";
    AUD.tick(760, 0.08, 0.1);
    var iv = setInterval(function () {
      left -= 0.1;
      if (left < 0) left = 0;
      if (num) num.textContent = String(Math.ceil(left));
      if (fill) fill.style.width = (left / STUDY_SECS * 100).toFixed(1) + "%";
      if (left <= 0) { clearInterval(iv); ov.classList.remove("on"); setTimeout(cb, 280); }
    }, 100);
  }

  /* ---------- what the sample actually carries, from the three returned-sample papers ---------- */
  var COMPOUNDS = [
    { ar: "<b>أحماض أمينية</b> ١٤ من الـ٢٠ اللي بتكوّن البروتين في الحياة، والجليسين أكترهم (٤٤ نانومول/جرام). وفي الإجمالي ٣٣ حمض أميني، منهم ١٩ مش من البروتين.",
      en: "<b>Amino acids</b> 14 of the 20 that build proteins in life, glycine the most abundant (44 nmol/g). 33 amino acids in all, 19 of them not from proteins." },
    { ar: "<b>سكريات</b> ريبوز وجلوكوز، ومعاهم ليكسوز وزايلوز وأرابينوز وجالاكتوز.",
      en: "<b>Sugars</b> ribose and glucose, with lyxose, xylose, arabinose and galactose." },
    { ar: "<b>الريبوز موجود، والديوكسي ريبوز — سكر الـDNA — مش موجود.</b> يعني العينة فيها اللي بتعمل RNA، ومفيهاش اللي بتعمل DNA.",
      en: "<b>Ribose is there. Deoxyribose, the DNA sugar, is not.</b> The sample carries what makes RNA, not what makes DNA." },
    { ar: "<b>قواعد نيتروجينية</b> الخمسة كلهم: أدينين وجوانين وسيتوزين وثايمين ويوراسيل، ومعاهم زانثين وهيبوزانثين وإيزوسيتوزين و٥-ميثيل سيتوزين.",
      en: "<b>Nucleobases</b> all five canonical ones: adenine, guanine, cytosine, thymine, uracil, plus xanthine, hypoxanthine, isocytosine and 5-methylcytosine." },
    { ar: "<b>نيتروجين كتير</b> أمونيا وأمينات وفورمالدهيد وأحماض كربوكسيلية وهيدروكربونات عطرية متعددة الحلقات ويوريا — حوالي ١٠٠٠٠ مركب فيه نيتروجين.",
      en: "<b>Plenty of nitrogen</b> ammonia, amines, formaldehyde, carboxylic acids, polycyclic aromatic hydrocarbons and urea, around 10,000 nitrogen-bearing compounds." },
    { ar: "<b>ومفيش بروتينات.</b> الأحماض الأمينية موجودة، البروتين لأ — البروتين الخلية هي اللي بتعمله، مش الصخر.",
      en: "<b>And no proteins.</b> Amino acids, yes. Proteins no. A protein is made by a cell, not by a rock." }
  ];
  function showCompounds() {
    var ov = document.getElementById("g-comp"), list = document.getElementById("g-comp-list");
    if (!ov || !list) { endMission(true, isEN() ? "Five specimens identified. That is the lab done." : "خمس عينات اتعرّفوا. كده المعمل خلص."); return; }
    list.innerHTML = COMPOUNDS.map(function (c) { return "<li>" + (isEN() ? c.en : c.ar) + "</li>"; }).join("");
    var lead = document.getElementById("g-comp-lead");
    if (lead) lead.textContent = (isEN()
      ? "Published results from the Bennu sample — every line backed by a paper on the episode page. You finished with " + (SCOPE.err || 0) + (SCOPE.err === 1 ? " error." : " errors.")
      : "نتايج تحليل عينة بينو المنشورة — كل سطر وراه ورقة علمية في صفحة الحلقة. خلّصت بـ " + (SCOPE.err || 0) + " أخطاء.");
    ov.classList.add("on");
    say(isEN() ? "Look at what came back inside it. Everything life needs to start — except the protein." : "بص العينة فيها إيه. كل حاجة الحياة محتاجاها عشان تبدأ… ما عدا البروتين.", 5200, "compounds");
    var ok = document.getElementById("g-comp-ok");
    if (ok) ok.onclick = function () {
      ov.classList.remove("on");
      showSubscribe();
    };
  }

  /* ---------- the end of the mission: the subscribe step, played as part of the game ---------- */
  function missionStats() {
    var box = document.getElementById("g-sub-stats");
    if (!box) return;
    var lab = SCOPE.done || 0, err = SCOPE.err || 0;
    var cells = [
      [isEN() ? "Specimens" : "عينات", lab + "/5"],
      [isEN() ? "Errors" : "أخطاء", String(err)],
      [isEN() ? "Kills" : "ضربات", String(S.kills || 0)],
      [isEN() ? "Oxygen left" : "أكسجين فاضل", Math.round(S.oxygen) + "%"]
    ];
    box.innerHTML = cells.map(function (c) { return "<span>" + c[0] + " <b>" + c[1] + "</b></span>"; }).join("");
  }
  function showSubscribe() {
    var ov = document.getElementById("g-sub");
    if (!ov) { endMission(true, isEN() ? "Five specimens identified and the sample analysed. That is the lab done." : "خمس عينات اتعرّفوا والعينة اتحللت. كده المعمل خلص."); return; }
    missionStats();
    ov.classList.add("on");
    var cfg = (window.SB_DATA && SB_DATA.site && SB_DATA.site.subscribe) || {};
    var url = cfg.url || "";
    var go = document.getElementById("g-sub-go"), skip = document.getElementById("g-sub-skip");
    if (go) {
      go.textContent = url ? (isEN() ? (cfg.labelEn || "Subscribe") : (cfg.label || "اشترك")) : (isEN() ? "See the other episodes" : "شوف باقي الحلقات");
      go.onclick = function () {
        if (url) { try { window.open(url, "_blank", "noopener"); } catch (e) { location.href = url; } }
        else { location.href = "episodes.html"; }
        finishMission();
      };
    }
    if (skip) skip.onclick = finishMission;
    say(isEN() ? "That is the mission. If you want the next one, it is one tap away." : "كده المهمة خلصت. لو عايز اللي بعدها، هي على بعد دوسة.", 4200, "subscribe");
  }
  function finishMission() {
    var ov = document.getElementById("g-sub");
    if (ov) ov.classList.remove("on");
    endMission(true, isEN() ? "Five specimens identified and the sample analysed. That is the lab done." : "خمس عينات اتعرّفوا والعينة اتحللت. كده المعمل خلص.");
  }

  function openScope() {
    SCOPE.i = 0; SCOPE.done = 0; SCOPE.err = 0; SCOPE.cleared = false;
    SCOPE.list = SPECIMENS.map(function (_, k) { return k; });
    for (var q = SCOPE.list.length - 1; q > 0; q--) { var r = Math.floor(Math.random() * (q + 1)); var t = SCOPE.list[q]; SCOPE.list[q] = SCOPE.list[r]; SCOPE.list[r] = t; }
    SCOPE.list = SCOPE.list.slice(0, 5);
    if (SCOPE.list[0] === SPECIMENS.length - 1) {
      for (var w = 1; w < SCOPE.list.length; w++) if (SCOPE.list[w] !== SPECIMENS.length - 1) { var tmp = SCOPE.list[0]; SCOPE.list[0] = SCOPE.list[w]; SCOPE.list[w] = tmp; break; }
    }
    if (el.scope) el.scope.classList.add("on");
    paintScope();
  }
  function closeScope() { if (el.scope) el.scope.classList.remove("on"); }
  if (el.scFocus) el.scFocus.addEventListener("input", function () {
    if (!SCOPE.cleared) {
      if (el.scMsg) el.scMsg.textContent = isEN() ? "Wipe the cover off the slide first." : "امسح الغطا عن الشريحة الأول.";
      el.scFocus.value = 0;
      return;
    }
    var v = +el.scFocus.value;
    var blur = Math.max(0, (100 - v) / 100) * 18;
    var bright = 0.55 + 0.45 * Math.min(1, v / 84);
    SCOPE.sharp = v >= 84;
    if (el.scImg) el.scImg.style.filter = "blur(" + blur.toFixed(1) + "px) saturate(1.05) brightness(" + bright.toFixed(2) + ")";
    if (SCOPE.sharp && el.scMsg) el.scMsg.textContent = isEN() ? "Sharp. Now identify it from the wall chart." : "واضحة. عرّفها من الشارت.";
  });

  /* If the device cannot draw, the chapter still has to be readable: the written
     specimen cards come back instead of a black rectangle. */
  var LAB_FELL_BACK = false;
  function labFallback(why) {
    if (LAB_FELL_BACK || S.stage !== "lab") return;
    LAB_FELL_BACK = true;
    if (el.scope) el.scope.classList.remove("on");
    var box = document.getElementById("g-lab-fail");
    if (!box) {
      box = document.createElement("div");
      box.id = "g-lab-fail";
      box.setAttribute("role", "status");
      box.textContent = "في مشكلة في عرض المعمل على الجهاز ده. حدّث الصفحة وجرّب تاني، ولو لسه واقفة قولّي.";
      document.body.appendChild(box);
    }
    box.style.display = "block";
    dbg("fallback: " + why);
  }
  function labWatchdog() {
    setTimeout(function () {
      if (S.stage !== "lab") return;
      var scopeOk = !!(el.scope && el.scope.classList.contains("on") && el.scope.getBoundingClientRect().height > 40);
      var drawn = 0;
      try { drawn = renderer.info.render.calls; } catch (e) {}
      if (!scopeOk) labFallback("scope did not mount");
      else if (!drawn) labFallback("no frames drawn");
    }, 1600);
  }
  /* ?debug=1 puts the live state on screen, so one screenshot is enough to see why it failed */
  var DBG = /[?&]debug=1/.test(location.search), dbgEl = null, dbgLast = "";
  function dbg(msg) { dbgLast = msg; if (dbgEl) dbgEl.textContent = dbgText(); }
  function dbgText() {
    var gl = "?";
    try { gl = renderer.getContext().isContextLost() ? "LOST" : "ok"; } catch (e) { gl = "err"; }
    var calls = 0; try { calls = renderer.info.render.calls; } catch (e) {}
    var cw = 0, ch = 0; try { cw = renderer.domElement.width; ch = renderer.domElement.height; } catch (e) {}
    return "stage=" + S.stage + " running=" + (!!S.running) + " gl=" + gl + " calls=" + calls +
      " canvas=" + cw + "x" + ch + " scope=" + (el.scope ? (el.scope.classList.contains("on") ? "on" : "off") : "missing") +
      " lab=" + (document.body.classList.contains("lab-fallback") ? "fallback" : "scene") +
      (dbgLast ? " | " + dbgLast : "");
  }
  function dbgInit() {
    if (!DBG) return;
    dbgEl = document.createElement("div");
    dbgEl.style.cssText = "position:fixed;left:8px;top:8px;z-index:9999;max-width:92vw;padding:6px 8px;border-radius:8px;background:rgba(0,0,0,.82);color:#7fe6ff;font:11px/1.45 monospace;direction:ltr;text-align:left;pointer-events:none;white-space:pre-wrap";
    document.body.appendChild(dbgEl);
    window.addEventListener("error", function (e) { dbg("ERR " + (e && e.message ? e.message : "unknown")); });
    setInterval(function () { dbgEl.textContent = dbgText(); }, 900);
    dbgEl.textContent = dbgText();
  }

  /* ---------- the way out: always on screen, and the phone's back button goes to the library ---------- */
  var EXIT_URL = "episodes.html";
  function exitNow() { try { location.replace(EXIT_URL); } catch (e) { location.href = EXIT_URL; } }
  function wireExit() {
    var a = document.getElementById("g-exit");
    if (a) a.addEventListener("click", function (ev) { ev.preventDefault(); exitNow(); });
    if (window.history && history.pushState) {
      try { history.pushState({ sbExit: 1 }, ""); } catch (e) {}
      window.addEventListener("popstate", function () { setTimeout(exitNow, 0); });
    }
    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape" || ev.keyCode === 27) exitNow();
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wireExit);
  else wireExit();

  /* ---------- fullscreen on the first touch: no button to hunt for ---------- */
  var FS_TRIED = false;
  function enterFullscreenOnce() {
    if (FS_TRIED) return;
    FS_TRIED = true;
    var d = document;
    if (d.fullscreenElement || d.webkitFullscreenElement) return;
    try { toggleFull(); } catch (e) {}
  }
  function wireFullscreen() {
    var opts = { passive: true };
    document.addEventListener("pointerdown", enterFullscreenOnce, opts);
    document.addEventListener("touchstart", enterFullscreenOnce, opts);
    document.addEventListener("click", enterFullscreenOnce, opts);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wireFullscreen);
  else wireFullscreen();

  function beginLab() {
    setStage("lab");
    S.chapter = 3; saveProgress(); paintChapter();
    if (bennuGroup) bennuGroup.visible = false;
    if (earth) earth.visible = false;
    lab.children.forEach(function (c) { if (c.userData && c.userData.pads) c.userData.pads.forEach(function (p) { p.userData.done = false; }); });
    S.labDone = 0; saveProgress();
    LAB_FELL_BACK = false;
    document.body.classList.remove("lab-fallback");
    AUD.ambient(true);
    zenoAct("think");
    say("قبل ما نبدأ: بص في العينات دي كويس. عشر ثواني وهتختفي، وبعدها هتدوّر على كل واحدة بالاسم.", 5200, "study");
    openStudy(function () {
      openScope();
      labWatchdog();
      say(Z.lab || "وصلنا المعمل. حرّك التركيز لحد ما العينة تبان واضحة، وبعدها عرّفها من الشارت.", 4600, "lab");
    });
  }
  function paintLab() {
    if (!el.labPanel) return;
    el.labPanel.innerHTML = ["carbon", "clay", "phos"].map(function (k) {
      var f = LAB_FACTS[k], done = (S.labRead && S.labRead[k]);
      return '<li class="' + (done ? "done" : "") + '"><b>' + (isEN() ? f.shortEn : f.shortAr) + "</b><span>" + (done ? (isEN() ? f.en : f.ar) : (isEN() ? "not analysed yet" : "لسه ما اتحللش")) + "</span></li>";
    }).join("");
  }
  function analysePad(pad) {
    if (S.stage !== "lab") return;
    var key = pad.userData.key;
    S.labRead = S.labRead || {};
    if (S.labRead[key]) return;
    S.labRead[key] = true;
    S.labDone = Object.keys(S.labRead).length;
    pad.userData.ring.material.opacity = 1;
    pad.userData.done = true;
    AUD.confirm(); zenoAct("cheer");
    var f = LAB_FACTS[key];
    toast(isEN() ? f.shortEn + " ✓" : f.shortAr + " ✓", 1600);
    say(isEN() ? f.en : f.ar, 5200);
    paintLab();
    saveProgress();
    if (S.labDone >= 3) setTimeout(function () { endMission(true, isEN() ? "The capsule is analysed: carbon, water-bearing clay and phosphate." : "العينة اتحللت: كربون، طين فيه ماء، وفوسفات."); }, 1400);
  }
  function labTap(clientX, clientY) {
    var rect = canvas.getBoundingClientRect();
    var nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    var ny = -((clientY - rect.top) / rect.height) * 2 + 1;
    var ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(nx, ny), camL);
    var pads = [];
    lab.traverse(function (o) { if (o.userData && o.userData.pads) pads = o.userData.pads; });
    var hits = ray.intersectObjects(pads, true);
    if (!hits.length) return;
    var root = hits[0].object;
    while (root && pads.indexOf(root) < 0) root = root.parent;
    if (root) analysePad(root);
  }

  /* ---------- chapter cards: each chapter has its own objective, score and result ---------- */
  function chapterScore() {
    var base = Math.round((S.oxygen + S.fuel) / 2) - S.hits * 6 + S.kills * 4 + S.score * 0.4;
    return Math.max(0, base);
  }
  function chapterCard(n, next) {
    S.chapterScores[n - 1] = chapterScore();
    saveProgress();
    S.pendingNext = next;
    setStage("result");
    if (el.resultTitle) el.resultTitle.textContent = (isEN() ? "Chapter " : "خلص الفصل ") + n + (isEN() ? " done" : "");
    var info = chapterInfo(n);
    if (el.resultBody) {
      el.resultBody.innerHTML =
        '<p class="g-res-line">' + (isEN() ? info.objEn : info.objAr) + "</p>" +
        '<div class="g-res-grid">' +
        "<div><span>" + TR("game.rChapter", "نتيجة الفصل") + "</span><b>" + S.chapterScores[n - 1] + "</b></div>" +
        "<div><span>" + TR("game.rReaction", "وقت رد الفعل") + "</span><b>" + (S.reaction ? S.reaction + (isEN() ? " ms" : " مللي") : "—") + "</b></div>" +
        "<div><span>" + TR("game.rOxygen", "أكسجين باقي") + "</span><b>" + Math.round(S.oxygen) + "%</b></div>" +
        "<div><span>" + TR("game.rKills", "أعداء أسقطتهم") + "</span><b>" + S.kills + "</b></div>" +
        "<div><span>" + TR("game.rHits", "خبطات") + "</span><b>" + S.hits + "</b></div>" +
        "</div>" +
        '<p class="g-res-note">' + (isEN() ? "Chapter " + (n + 1) + " comes next." : "الفصل اللي بعده: " + chapterInfo(n + 1).ar) + "</p>";
    }
    if (el.retry) { el.retry.textContent = TR("game.continue", "كمّل"); el.retry.setAttribute("data-next", "1"); }
    if (el.boardWrap) el.boardWrap.hidden = true;
    if (el.result) el.result.classList.add("on");
    AUD.confirm();
  }

  /* ---------- result ---------- */
  function runScore() {
    /* lower is better and the reaction time is the backbone of it, so the board
       number still means "how fast were you" once the mission penalties are in */
    var rt = S.reaction || 1200;
    var p = rt + (100 - S.oxygen) * 2 + (100 - S.fuel) + S.hits * 60 + (S.attempt - 1) * 150 - S.samples * 40;
    return Math.max(0, Math.round(p));
  }
  function bestScore() {
    try { var b = localStorage.getItem("sb.game.best"); return b ? parseInt(b, 10) : null; } catch (e) { return null; }
  }
  function saveBest(v) {
    try { var b = bestScore(); if (b === null || v < b) { localStorage.setItem("sb.game.best", String(v)); return true; } } catch (e) {}
    return false;
  }
  /* the seam: a hosted leaderboard plugs in here and nowhere else */
  function submitScore(payload) {
    S.lastSubmit = payload;
    var LB = window.SB_LEADERBOARD;
    if (LB && typeof LB.submit === "function") {
      try {
        /* the submit response is the fresh top 20: no second read needed */
        LB.submit({ score: payload.score, name: LB.name() }).then(function (board) {
          if (!board) LB.read(20);
        });
      } catch (e) {}
    }
    return payload;
  }
  function endMission(win, reason, canRetry) {
    if (S.stage === "result") return;
    setStage("result");
    if (reticle) reticle.visible = false;
    var mass = win ? Math.round(60 + S.score * 0.9 + S.fuel * 0.6) : 0;
    if (win) S.samples++;
    var total = runScore();
    var isBest = saveBest(total);
    /* the board records the reaction time itself: milliseconds, lowest wins */
    submitScore({ score: S.reaction || 0, reaction: S.reaction || 0, mission: total, oxygen: Math.round(S.oxygen), hits: S.hits, kills: S.kills, samples: S.samples, attempt: S.attempt, build: BUILD, at: new Date().toISOString() });
    if (el.resultTitle) el.resultTitle.textContent = win ? TR("game.resultTitleWin", "المهمة نجحت") : (canRetry ? TR("game.resultTitleLose", "خسرنا المحاولة") : TR("game.resultTitleEnd", "خلصت المحاولات"));
    if (el.resultBody) {
      el.resultBody.innerHTML =
        '<p class="g-res-line">' + M(reason || "") + "</p>" +
        '<div class="g-res-grid">' +
        '<div><span>' + TR("game.rReaction", "وقت رد الفعل") + "</span><b>" + (S.reaction ? S.reaction + (isEN() ? " ms" : " مللي") : "—") + "</b></div>" +
        '<div><span>' + TR("game.rOxygen", "أكسجين باقي") + "</span><b>" + Math.round(S.oxygen) + "%</b></div>" +
        '<div><span>' + TR("game.rHits", "خبطات") + "</span><b>" + S.hits + "</b></div>" +
        '<div><span>' + TR("game.rKills", "أعداء أسقطتهم") + "</span><b>" + S.kills + "</b></div>" +
        '<div><span>' + TR("game.rSample", "العينة") + "</span><b>" + (win ? mass + (isEN() ? " g" : " جرام") : "—") + "</b></div>" +
        '<div><span>' + TR("game.rAttempt", "المحاولة") + "</span><b>" + S.attempt + "/" + S.attempts + "</b></div>" +
        "</div>" +
        '<p class="g-res-score">' + TR("game.runScore", "نتيجتك") + ": <b>" + total + "</b> · " + TR("game.lowerBetter", "أقل رقم أحسن") + (isBest ? " · " + TR("game.best", "أحسن نتيجة ليك") : (bestScore() !== null ? " · " + TR("game.bestEver", "أحسن نتيجة") + ": " + bestScore() : "")) + "</p>" +
        '<p class="g-res-note">' + (bestReaction() !== null ? (isEN() ? "Your best reaction: " : "أسرع رد فعل ليك: ") + bestReaction() + (isEN() ? " ms" : " مللي") + " · " : "") + M(win
          ? "العينة الحقيقية اللي رجعت من بينو كان وزنها 121.6 جرام — أكبر من المطلوب بالضعف."
          : (canRetry ? "المحاولة دي خلصت. جرّب تاني — الإطلاق في الوقت المناسب بيديك أكسجين ووقود أكتر." : "خلصت المحاولات. ده اللي وصلت له في المهمة.")) + "</p>";
    }
    if (el.retry) el.retry.textContent = canRetry || win ? TR("game.retry", "جرّب تاني") : TR("game.newMission", "ابدأ مهمة جديدة");
    if (el.retry) el.retry.setAttribute("data-retry", canRetry ? "1" : "0");
    if (win) AUD.confirm(); else AUD.impact();
    if (el.nameInput) el.nameInput.value = (window.SB_LEADERBOARD ? window.SB_LEADERBOARD.name() : "زينو");
    if (window.SB_LEADERBOARD && !S.submittedThisRun) {
      S.submittedThisRun = true;
      try { window.SB_LEADERBOARD.read(20); } catch (e) {}
    }
    if (el.result) el.result.classList.add("on");
    if (el.stageName) el.stageName.textContent = "النتيجة";
  }
  function restartMission(nextAttempt) {
    if (el.result) el.result.classList.remove("on");
    S.oxygen = 100; S.leak = 0; S.stageWarn = 0; S.fuel = 100; S.hull = 100;
    S.score = 0; S.hits = 0; S.kills = 0; S.progress = 0; S.launchScore = 0;
    S.hazards.forEach(clearHazard); S.hazards = [];
    for (var r2 = S.enemies.length - 1; r2 >= 0; r2--) removeEnemy(S.enemies[r2]);
    for (var r3 = S.bullets.length - 1; r3 >= 0; r3--) { sceneSpace.remove(S.bullets[r3].mesh); S.bullets.splice(r3, 1); }
    for (var r4 = S.pickups.length - 1; r4 >= 0; r4--) { sceneSpace.remove(S.pickups[r4].mesh); S.pickups.splice(r4, 1); }
    if (S.boss) { sceneSpace.remove(S.boss.mesh); S.boss = null; }
    S.bossSpawned = false;
    if (el.boss) el.boss.classList.remove("on");
    S.bombs = 0; S.laserLvl = 0; S.shield = 0; paintItems(); clearMark(false);
    S.attempt = nextAttempt || 1;
    S.submittedThisRun = false;
    S.launchQ = 0; S.launchMissed = false; S.ignited = false; S.lastStep = -1;
    resetZfx();
    S.rampT = 0;
    S.reaction = null; S.lightsOut = false; S.lights = 0; S.lightT = 0; S.windowCue = false;
    if (el.lights) { for (var lz = 0; lz < el.lights.children.length; lz++) el.lights.children[lz].classList.remove("on"); }
    if (el.timer) el.timer.textContent = "";
    S.exploding = 0; S.dead = false; S.holding = false; S.stowed = false; S.armPos = 0;
    if (boomPts) { camS.remove(boomPts); boomPts = null; }
    if (sampleMesh) { arm.userData.head.remove(sampleMesh); sampleMesh = null; }
    arm.visible = false;
    if (el.launch) { el.launch.textContent = "انطلاق"; el.launch.classList.remove("used"); }
    if (el.ringArc) el.ringArc.style.strokeDashoffset = 2 * Math.PI * 46;
    if (el.stageTag) el.stageTag.textContent = "المرحلة 1";
    cockpitDim(0);
    setStage("launch");
    toast("محاولة " + S.attempt + " من " + S.attempts, 1600);
    zenoAct("wave"); say(Z.hello || "يلا نجرب تاني. ركّز على النور وجرّب تاني.", 3200, "retry");
  }
  if (el.nameInput) {
    el.nameInput.addEventListener("change", function () {
      if (!window.SB_LEADERBOARD) return;
      var n = window.SB_LEADERBOARD.setName(el.nameInput.value);
      el.nameInput.value = n;
      if (S.lastSubmit) window.SB_LEADERBOARD.submit({ score: S.lastSubmit.score, name: n });
    });
  }
  bindTap(el.retry, function () {
    if (el.retry.getAttribute("data-next") === "1" && S.pendingNext) {
      var next = S.pendingNext;
      S.pendingNext = null;
      el.retry.removeAttribute("data-next");
      if (el.result) el.result.classList.remove("on");
      next();
      return;
    }
    var again = el.retry.getAttribute("data-retry") !== "0";
    if (again) restartMission(S.attempt + 1 <= S.attempts ? S.attempt + 1 : 1);
    else restartMission(1);
  });

  /* expose a couple of hooks for the page and for tests */
  window.SB_GAME = {
    state: S, camera: camS, stage: function () { return S.stage; },
    debug: function () {
      return {
        stage: S.stage, running: !!S.running, started: !!missionStarted,
        audio: AUD.ctx ? AUD.ctx.state : "none", sound: !!SET.sound, quality: SET.quality,
        ship: { x: +S.ship.x.toFixed(3), y: +S.ship.y.toFixed(3) },
        armPos: +S.armPos.toFixed(3), holding: !!S.holding, windowOpen: !!S.windowOpen, aligned: !!S.aligned,
        shots: S.shotCount || 0, hazards: S.hazards.length, hull: Math.round(S.hull),
        fuel: Math.round(S.fuel), progress: Math.round(S.progress), score: S.score,
        fullscreen: !!document.fullscreenElement,
        oxygen: Math.round(S.oxygen), leak: S.leak, attempt: S.attempt, attempts: S.attempts,
        exploding: !!S.exploding, enemies: S.enemies.length, bullets: S.bullets.length, kills: S.kills,
        pickups: S.pickups.length, bombs: S.bombs, laserLvl: S.laserLvl, shield: +S.shield.toFixed(1), fx: S.fx.length,
        marked: !!S.marked, markedAlive: markedAlive(), launchScore: S.launchScore, runScore: runScore(), best: (function(){try{return localStorage.getItem('sb.game.best');}catch(e){return null;}})()
      };
    },
    ramp: ramp, spawnBoss: spawnBoss, killBoss: killBoss, enemies: function () { return S.enemies.map(function (e) { return { hp: e.hp, state: e.state }; }); }, bullets: function () { return S.bullets.length; }, boss: function () { return S.boss ? { hp: S.boss.hp, maxHp: S.boss.maxHp, x: +S.boss.mesh.position.x.toFixed(2), z: +S.boss.mesh.position.z.toFixed(2) } : null; }, voice: function () { return { cur: CLIPS.cur ? CLIPS.cur.src.split("/").pop() : null, playing: CLIPS.cur ? !CLIPS.cur.paused : false, t: CLIPS.cur ? +CLIPS.cur.currentTime.toFixed(2) : 0, cached: Object.keys(CLIPS.cache).length, failed: Object.keys(CLIPS.failed) }; }, say: say, setStage: setStage, start: startMission, grab: grab, throwSample: throwSample,
    takeHit: takeHit, restart: restartMission, runScore: runScore, markAt: markAt, clearMark: clearMark,
    beginLab: function () { beginLab(); }, openScope: openScope, scope: function () { return { i: SCOPE.i, sharp: SCOPE.sharp, done: SCOPE.done }; }, chapterCard: chapterCard, removeEnemy: removeEnemy, clearHazard: clearHazard, beginFlight: beginFlight, beginApproach: beginApproach, spawnEnemy: spawnEnemy, spawnHazard: spawnHazard, updateLock: updateLock,
    paintChapter: paintChapter, loadZ: loadZ, z: function () { return Z; }, ep: function () { return EP; }, isEN: isEN,
    labPads: function () {
      var out = [], r = canvas.getBoundingClientRect();
      (lab.userData.pads || []).forEach(function (p) {
        var v = p.getWorldPosition(new THREE.Vector3()).project(camL);
        out.push({ key: p.userData.key, x: r.left + (v.x * 0.5 + 0.5) * r.width, y: r.top + (-v.y * 0.5 + 0.5) * r.height });
      });
      return out;
    },
    ignite: ignite, shoot: shoot, beginFlight: beginFlight, beginApproach: beginApproach
  };
})();
