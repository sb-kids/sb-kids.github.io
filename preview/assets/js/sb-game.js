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
  var FACTS = CFG.facts || ["بينو كويكب عرضه نص كيلومتر، ودورته حول نفسه 4.3 ساعة."];

  var $ = function (s) { return document.querySelector(s); };
  var body = document.body;
  var el = {
    loader: $("#g-loading"), bar: $("#g-loadbar"), stageName: $("#g-stagename"),
    objective: $("#g-objective"), fact: $("#g-fact"), fuel: $("#g-fuel"), fuelBar: $("#g-fuelbar"),
    hull: $("#g-hull"), hullBar: $("#g-hullbar"), progress: $("#g-progress"), progressBar: $("#g-progressbar"),
    arm: $("#g-arm"), armBar: $("#g-armbar"), toast: $("#g-toast"), ring: $("#g-ring"),
    ringArc: $("#g-ring-arc"), launch: $("#g-launch"), timer: $("#g-timer"),
    result: $("#g-result"), resultTitle: $("#g-result-title"), resultBody: $("#g-result-body"),
    retry: $("#g-retry"), back: $("#g-back"), rotate: $("#g-rotate"),
    fire: $("#g-fire"), score: $("#g-score"), stageTag: $("#g-stagetag")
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
  var basePR = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(basePR);
  var env = W.envMap(renderer);

  /* ---------- ground scene ---------- */
  var sceneGround = new THREE.Scene();
  sceneGround.fog = new THREE.FogExp2(0x060a12, 0.012);
  var camG = new THREE.PerspectiveCamera(46, 1, 0.1, 400);
  camG.position.set(4.2, 3.4, 10.5);
  camG.lookAt(0, 3.6, 0);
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
  sceneSpace.add(new THREE.AmbientLight(0x0a141d, 0.28));
  var hemi = new THREE.HemisphereLight(0x14283c, 0x000000, 0.14); sceneSpace.add(hemi);
  var sunS = new THREE.DirectionalLight(0xfff4e2, 3.1); sunS.position.set(-1.1, 0.55, -0.4).normalize().multiplyScalar(60); sceneSpace.add(sunS);
  /* one hard sun, a real terminator, and almost nothing on the shadow side */
  var fill = new THREE.DirectionalLight(0x1a3550, 0.12); fill.position.set(1, -0.35, 0.9); sceneSpace.add(fill);
  var space = W.space(sceneSpace);

  var cockpit = W.cockpit();
  sceneSpace.add(cockpit.group);
  var zeno = W.zeno();
  zeno.position.set(-0.72, -0.5, -1.6);
  zeno.rotation.y = 0.62;
  zeno.scale.setScalar(0.6);
  var zShadow = new THREE.Mesh(new THREE.CircleGeometry(0.22, 32), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false }));
  zShadow.rotation.x = -Math.PI / 2;
  zShadow.position.set(-0.72, -1.18, -1.6);
  sceneSpace.add(zShadow);
  var zenoLight = new THREE.PointLight(0xbfe4ff, 0.7, 3.2);
  zenoLight.position.set(-0.75, -0.2, -1.25);
  sceneSpace.add(zenoLight);
  sceneSpace.add(zeno);
  if (ZENO) ZENO.attach(zeno, window.SB_AUDIO);
  var arm = W.arm();
  arm.position.set(0.02, -0.72, -1.5);
  sceneSpace.add(arm);

  /* asteroid + site live in their own group so the whole body can drift */
  var bennuGroup = new THREE.Group();
  sceneSpace.add(bennuGroup);
  var bennu = null, siteMarker = W.site(0.13);
  bennuGroup.add(siteMarker);
  siteMarker.position.set(0.28, 0.86, 0.34);
  siteMarker.lookAt(0.28 * 3, 0.86 * 3, 0.34 * 3);

  /* earth for the departure shot */
  var earth = null;

  /* ---------- state ---------- */
  var S = {
    stage: "load", t: 0, fuel: 100, hull: 100, progress: 0, score: 0,
    ship: { x: 0, y: 0, vx: 0, vy: 0 },
    armPos: 0, armDir: 0, holding: false, stowed: false,
    aim: { x: 0, y: -0.05 },
    launchQ: 0, launchVerdict: "", hazards: [], shots: [], spawnT: 0, hitT: 0,
    quality: 1, frames: 0, frameT: 0, running: false
  };
  var AUD = window.SB_AUDIO || { init: function () {}, setMuted: function () {}, tick: function () {}, blip: function () {} };
  var Z = (CFG.zeno || {});
  var ZENO = window.SB_ZENO;
  var zEl = $("#g-zeno"), zText = $("#g-zeno-text"), zTimer = null, zLast = "";
  function zenoAct(name) { if (ZENO) ZENO.play(name); }
  function say(text, ms) {
    if (!text || text === zLast) return;
    zLast = text;
    if (zText) zText.textContent = text;
    if (zEl) zEl.classList.add("show");
    AUD.blip();
    if (ZENO) ZENO.speak(text);
    clearTimeout(zTimer);
    zTimer = setTimeout(function () { if (zEl) zEl.classList.remove("show"); zLast = ""; }, ms || 4200);
  }
  var keys = {};
  var input = { up: 0, down: 0, left: 0, right: 0, fire: 0 };

  function setStage(name) {
    S.stage = name; S.t = 0;
    body.setAttribute("data-stage", name);
    if (el.stageName) el.stageName.textContent = ({ load: "تحميل", launch: "الإطلاق", flight: "الرحلة", approach: "الاقتراب", result: "النتيجة" })[name] || "";
  }
  function toast(text, ms) {
    if (!el.toast) return;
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

  /* ---------- input: thumbs, mouse, keyboard ---------- */
  function bindHold(node, key) {
    if (!node) return;
    var down = function (e) { e.preventDefault(); input[key] = 1; node.classList.add("on"); };
    var up = function (e) { if (e) e.preventDefault(); input[key] = 0; node.classList.remove("on"); };
    node.addEventListener("pointerdown", down);
    node.addEventListener("pointerup", up);
    node.addEventListener("pointercancel", up);
    node.addEventListener("pointerleave", up);
  }
  ["up", "down", "left", "right", "fire"].forEach(function (k) { bindHold($("#g-" + k), k); });
  var fireBtn = $("#g-grab"), throwBtn = $("#g-throw"), armUp = $("#g-armup"), armDn = $("#g-armdn");
  bindHold(armUp, "armup"); bindHold(armDn, "armdn");
  if (fireBtn) fireBtn.addEventListener("click", function () { act("grab"); });
  if (throwBtn) throwBtn.addEventListener("click", function () { act("throw"); });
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
  texLoader.load("assets/models/bennu-mosaic.jpg", function (t) {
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
    if (got >= need) start();
  }
  function fail(err) {
    if (el.loader) el.loader.innerHTML = '<div class="g-nogl">مش قادر أحمّل ملفات المشهد. تأكد إن النت شغال وجرّب تحديث الصفحة.</div>';
    console.error("SB game load error: " + (err && (err.message || err.type || err)) + " | " + (err && err.stack ? err.stack.split("\n")[1] : ""));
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
    S.shipModel = holder;
  }

  gltf.load("assets/models/bennu-shape.glb", function (g) { prepBennu(g.scene); tickLoad(); }, null, fail);
  gltf.load("assets/models/OSIRIS-REx.glb", function (g) { prepShip(g.scene); tickLoad(); }, null, fail);
  texLoader.load("assets/models/earth_atmos_2048.jpg", function (map) {
    texLoader.load("assets/models/earth_clouds_1024.png", function (clouds) {
      earth = W.earth(2.2, { map: map, clouds: clouds });
      earth.position.set(-16, 3.4, -34);
      sceneSpace.add(earth);
      tickLoad();
    }, null, function () { earth = W.earth(2.2, { map: map }); earth.position.set(-16, 3.4, -34); sceneSpace.add(earth); tickLoad(); });
  }, null, fail);
  /* ---------- boot ---------- */
  function start() {
    if (S.running) return;
    S.running = true;
    if (el.loader) el.loader.classList.add("gone");
    setStage("launch");
    resize();
    S.launchQ = 0;
    requestAnimationFrame(loop);
    setInterval(function () {
      if (el.fact && FACTS.length) el.fact.textContent = FACTS[Math.floor(Math.random() * FACTS.length)];
    }, 7000);
    if (el.fact && FACTS.length) el.fact.textContent = FACTS[0];
    zenoAct("wave"); say(Z.hello || "أنا زينو، وهكون معاك في المهمة. أول حاجة: العد التنازلي.", 4200);
    if (el.objective) el.objective.textContent = CFG.objective || ("روح لـ" + NAME + " وجيب عينة من موقع " + SITE);
  }

  var last = 0, clock = 0;
  function loop(ts) {
    var dt = Math.min(0.12, (ts - (last || ts)) / 1000);
    last = ts; clock += dt;
    S.t += dt;
    if (ZENO) ZENO.update(dt);
    if (S.stage === "launch") updateLaunch(dt);
    else if (S.stage === "flight") updateFlight(dt);
    else if (S.stage === "approach") updateApproach(dt);
    render();
    hud();
    requestAnimationFrame(loop);
  }

  function render() {
    if (S.stage === "launch") renderer.render(sceneGround, camG);
    else renderer.render(sceneSpace, camS);
  }

  function hud() {
    if (el.fuelBar) el.fuelBar.style.width = pct(S.fuel) + "%";
    if (el.hullBar) el.hullBar.style.width = pct(S.hull) + "%";
    if (el.progressBar) el.progressBar.style.width = pct(S.progress) + "%";
    if (el.armBar) el.armBar.style.width = Math.round(S.armPos * 100) + "%";
    if (el.score) el.score.textContent = S.score;
  }

  /* ---------- stage 1: countdown on the pad ---------- */
  function updateLaunch(dt) {
    if (S.launchQ < 1) {
      S.launchQ = Math.min(1, S.launchQ + dt / 4.6);
      if (el.ringArc) {
        var len = 2 * Math.PI * 46;
        el.ringArc.style.strokeDasharray = len;
        el.ringArc.style.strokeDashoffset = len * (1 - S.launchQ);
      }
      if (el.timer) el.timer.textContent = Math.max(0, (4.6 * (1 - S.launchQ))).toFixed(1);
      var step = Math.floor(S.launchQ * 9);
      if (step !== S.lastStep) { S.lastStep = step; AUD.countdown(step); }
      if (S.launchQ >= 0.6 && !S.windowCue) { S.windowCue = true; AUD.window(); say(Z.window || "دلوقتي! دوس انطلاق", 2600); }
      if (S.launchQ >= 1 && !S.ignited) ignite("late");
    }
    if (S.ignited) {
      var rise = Math.min(1, S.igniteT / 2.4);
      pad.stack.position.y = rise * rise * 26;
      pad.plume.visible = true;
      var flick = 0.82 + Math.sin(clock * 42) * 0.12 + Math.random() * 0.06;
      pad.flame.scale.set(flick, 1 + rise * 0.8, flick);
      pad.inner.scale.set(flick, 1 + rise * 0.6, flick);
      pad.plumeLight.intensity = 2.4 * flick * (1 - rise * 0.5);
      camG.position.x = 3.6 + Math.sin(clock * 18) * 0.05 * (1 - rise);
      camG.position.y = 3.2 + rise * 8.5 + Math.sin(clock * 23) * 0.04 * (1 - rise);
      camG.lookAt(0, 3.6 + rise * 26, 0);
      pad.group.rotation.y += dt * 0.02;
      if (S.igniteT > 3.1) beginFlight();
    }
  }
  var G4 = 0;
  function ignite(verdict) {
    if (S.ignited) return;
    S.ignited = true; S.igniteT = 0;
    S.launchVerdict = verdict;
    AUD.init(); AUD.engine(true); AUD.ambient(true);
    if (verdict === "early") { S.fuel = 74; S.hull = 100; toast("بدري! المحركات اتأخرت وخسرت وقود", 2200); zenoAct("sulk"); say(Z.launchEarly || "بدري شوية… خسرنا وقود. المرة الجاية استنى الإشارة.", 3800); }
    else if (verdict === "late") { S.fuel = 82; toast("فاتت النافذة… الإطلاق اتحرق", 2200); zenoAct("sulk"); say(Z.launchLate || "فاتتنا النافذة، بس طلعنا. الوقود أقل.", 3800); }
    else { S.fuel = 100; toast("إطلاق مثالي! كل الوقود معاك", 2000); zenoAct("cheer"); say(Z.launchPerfect || "إطلاق مثالي! ده أحسن وقود ممكن نبدأ بيه.", 3800); }
    if (el.launch) el.launch.classList.add("used");
    S.igniteT = 0;
    var t0 = performance.now();
    (function rise() {
      S.igniteT = (performance.now() - t0) / 1000;
      if (S.igniteT < 3.2) requestAnimationFrame(rise);
    })();
  }
  if (el.launch) el.launch.addEventListener("click", function () {
    if (S.stage !== "launch" || S.ignited) return;
    var v = S.launchQ < 0.6 ? "early" : (S.launchQ > 0.84 ? "late" : "perfect");
    ignite(v);
  });

  /* ---------- stage 2: the flight, dodge and shoot ---------- */
  function beginFlight() {
    setStage("flight");
    S.progress = 0; S.score = 0; S.hazards.forEach(clearHazard); S.hazards = [];
    S.ship.x = 0; S.ship.y = 0; S.ship.vx = 0; S.ship.vy = 0;
    S.aim.x = 0; S.aim.y = -0.02;
    S.spawnT = 0.6; S.hitT = 0;
    bennuGroup.visible = false;
    if (earth) { earth.visible = true; earth.position.set(-3.2, 0.9, -26); earth.scale.setScalar(1); }
    if (el.objective) el.objective.textContent = "افتح طريقك: دodge الحطام وضرب الأجسام بالليزر";
    toast("الرحلة بدأت — حرّك المركبة وضرب بالليزر", 2400);
    AUD.engine(false); AUD.ambient(true);
    say(Z.flight || "دلوقتي بينا وبين بينو مسافة. حطّ عينك على الحطام واضرب بالليزر.", 5200);
  }
  function clearHazard(h) {
    sceneSpace.remove(h.mesh);
    if (h.mesh.geometry) h.mesh.geometry.dispose && h.mesh.geometry.dispose();
  }
  var reticle = null, laser = null;
  function ensureAim() {
    if (reticle) return;
    reticle = new THREE.Group();
    var ring = new THREE.Mesh(new THREE.RingGeometry(0.055, 0.068, 40), new THREE.MeshBasicMaterial({ color: 0x4be3d3, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthTest: false }));
    var dot = new THREE.Mesh(new THREE.CircleGeometry(0.008, 12), new THREE.MeshBasicMaterial({ color: 0xffe6a8, depthTest: false }));
    reticle.add(ring); reticle.add(dot);
    reticle.position.set(0, 0, -1.2);
    reticle.renderOrder = 10;
    camS.add(reticle);
    var g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(6), 3));
    laser = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0x9ff2ff, transparent: true, opacity: 0 }));
    camS.add(laser);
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
    S.hazards.push({ mesh: mesh, kind: kind, vz: 5.2 + Math.random() * 2.6, alive: true, hp: 1 });
  }

  function updateFlight(dt) {
    ensureAim();
    var speed = 1.15;
    S.ship.vx += (input.right - input.left) * dt * 3.2;
    S.ship.vy += (input.up - input.down) * dt * 3.2;
    S.ship.vx *= Math.pow(0.02, dt); S.ship.vy *= Math.pow(0.02, dt);
    S.ship.x += S.ship.vx * dt * speed; S.ship.y += S.ship.vy * dt * speed;
    S.ship.x = Math.max(-0.55, Math.min(0.55, S.ship.x));
    S.ship.y = Math.max(-0.32, Math.min(0.32, S.ship.y));
    if (Math.abs(S.ship.x) > 0.01 || Math.abs(S.ship.y) > 0.01) S.fuel = Math.max(0, S.fuel - dt * 1.6);
    S.progress = Math.min(100, S.progress + dt * 2.9);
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
    reticle.position.set(S.aim.x, S.aim.y - 0.05, -1.2);
    /* fire */
    if (input.fire && clock - (S.lastShot || 0) > 0.2) { S.lastShot = clock; shoot(); AUD.laser(); }
    if (AUD.thrust) AUD.thrust(Math.min(1, Math.abs(input.left - input.right) + Math.abs(input.up - input.down)));
    /* hazards */
    S.spawnT -= dt;
    if (S.spawnT <= 0 && S.progress < 96) { spawnHazard(); S.spawnT = 0.85 + Math.random() * 0.7; }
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
        S.hull = Math.max(0, S.hull - 26); S.hitT = clock; AUD.impact(); zenoAct("knocked");
        toast("خبطة! الهيكل اتضرر", 1200);
        if (S.hull <= 0) return endMission(false, "المركبة اتضررت قبل ما توصل " + NAME);
      } else if (h.mesh.position.z > 2) { h.alive = false; clearHazard(h); S.hazards.splice(i, 1); }
    }
    if (laser) laser.material.opacity = Math.max(0, laser.material.opacity - dt * 6);
    if (S.progress >= 100) beginApproach();
  }

  function shoot() {
    ensureAim();
    var a = new THREE.Vector3(S.aim.x, S.aim.y - 0.05, -1.2);
    var p = laser.geometry.attributes.position;
    p.setXYZ(0, 0.02, -0.45, -1.5); p.setXYZ(1, a.x, a.y, a.z); p.needsUpdate = true;
    laser.material.opacity = 0.95;
    var hit = null, best = 0.34;
    for (var i = 0; i < S.hazards.length; i++) {
      var h = S.hazards[i];
      if (!h.alive) continue;
      var v = h.mesh.position.clone().project(camS);
      var dist = Math.hypot((v.x - a.x * 0.92), (v.y - a.y * 0.92) * 0.8);
      if (dist < best) { best = dist; hit = h; }
    }
    if (hit) {
      hit.alive = false;
      S.score += hit.kind === "rock" ? 10 : 15;
      sceneSpace.remove(hit.mesh);
      var idx = S.hazards.indexOf(hit); if (idx >= 0) S.hazards.splice(idx, 1);
      AUD.boom(); zenoAct("laugh");
      toast(hit.kind === "rock" ? "ضربة على جسم صغير" : "قمر صناعي متضرر", 900);
      say(hit.kind === "rock" ? (Z.hitRock || "جسم صغير اتفتّت. الأجسام دي بقايا من أول تكوّن المجموعة الشمسية.") : (Z.hitSat || "قمر صناعي. الحطام المداري بيلف الأرض بسرعة 7-8 كم/ث."), 4200);
    }
  }
  /* ---------- stage 3: approach and sampling ---------- */
  function beginApproach() {
    setStage("approach");
    bennuGroup.visible = true;
    bennuGroup.position.set(0.55, 1.35, -13.5);
    bennuGroup.rotation.set(0.35, -0.6, 0.1);
    S.ship.x = 0; S.ship.y = 0; S.ship.vx = 0; S.ship.vy = 0;
    S.armPos = 0; S.holding = false; S.stowed = false;
    if (earth) earth.visible = false;
    S.hazards.forEach(clearHazard); S.hazards = [];
    if (reticle) reticle.visible = false;
    if (laser) laser.material.opacity = 0;
    if (el.objective) el.objective.textContent = "قرّب المركبة من موقع " + SITE + "، نزّل الذراع واسحب العينة";
    toast("وصلت " + NAME + " — ظبّط المركبة على الموقع", 2400);
    AUD.engine(false);
    zenoAct("think"); say(Z.arrive || ("وصلنا " + NAME + ". ظبّط المركبة على موقع " + SITE + " ونزّل الذراع."), 5200);
    if (el.stageTag) el.stageTag.textContent = "المرحلة 3";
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
    var ang = -0.55 + S.armPos * 1.55;
    arm.userData.pivot.rotation.x = ang;
    arm.userData.wrist.rotation.x = -ang * 0.55 + 0.1;
    arm.rotation.z = Math.sin(clock * 1.2) * 0.01;
    cockpit.group.position.x = -S.ship.x * 0.05;
    zeno.rotation.z = -S.ship.vx * 0.02;
    if (zeno.userData.head) zeno.userData.head.rotation.y = -0.2 + Math.sin(clock * 0.5) * 0.12;

    /* is the site under the window centre? */
    var sp = siteScreen();
    var dx = Math.abs(sp.x), dy = Math.abs(sp.y);
    S.aligned = dx < 0.16 && dy < 0.16;
    S.reach = S.armPos;
    var ready = S.aligned && S.armPos > 0.62 && !S.holding;
    if (arm.userData.glow) arm.userData.glow.material.opacity = ready ? 0.55 + Math.sin(clock * 6) * 0.25 : 0.0;
    if (ready && !S.prompted) { S.prompted = true; toast("دوس «اسحب» عشان تاخد العينة", 1600); AUD.tick(880, 0.08, 0.16); }
    if (!ready) S.prompted = false;

    if (S.holding && S.armPos < 0.22 && !S.stowed) {
      S.stowed = true;
      AUD.confirm(); zenoAct("dance");
      say(Z.stow || "اتخزنت! العينة دي فيها طين مائي وفوسفات وكربون.", 5000);
      endMission(true, "العينة اتخزنت في الكبسولة");
    }
    if (el.armBar) el.armBar.style.width = Math.round(S.armPos * 100) + "%";
  }

  function grab() {
    if (S.stage !== "approach" || S.holding || S.stowed) return;
    var sp = siteScreen();
    if (Math.abs(sp.x) < 0.16 && Math.abs(sp.y) < 0.16 && S.armPos > 0.62) {
      S.holding = true;
      sampleMesh = ensureSample();
      arm.userData.head.add(sampleMesh);
      sampleMesh.position.set(0, -0.09, 0);
      S.score += 40; AUD.grab(); zenoAct("cheer");
      toast("العينة في الذراع — ارفع الذراع عشان تخزّنها", 2200);
      say(Z.grab || "إيدك على العينة! ارفع الذراع لفوق عشان نخزّنها.", 3800);
    } else if (S.armPos <= 0.62) {
      toast("نزّل الذراع أكتر", 1200);
    } else {
      toast("الموقع مش تحت المركبة — حرّك يمين أو شمال", 1500);
    }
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
    say(Z.throwLine || "رميتها! العينة دي مادة عمرها 4.5 مليار سنة.", 3800);
  }

  /* ---------- result ---------- */
  function endMission(win, reason) {
    if (S.stage === "result") return;
    setStage("result");
    if (reticle) reticle.visible = false;
    var mass = win ? Math.round(60 + S.score * 0.9 + S.fuel * 0.6) : 0;
    if (el.resultTitle) el.resultTitle.textContent = win ? "المهمة نجحت" : "المهمة فشلت";
    if (el.resultBody) {
      el.resultBody.innerHTML =
        '<p class="g-res-line">' + (reason || "") + "</p>" +
        '<div class="g-res-grid">' +
        '<div><span>العينة</span><b>' + (win ? mass + " جرام" : "—") + "</b></div>" +
        '<div><span>النقاط</span><b>' + S.score + "</b></div>" +
        '<div><span>الوقود الفاضي</span><b>' + Math.round(S.fuel) + "%</b></div>" +
        '<div><span>سلامة الهيكل</span><b>' + Math.round(S.hull) + "%</b></div>" +
        "</div>" +
        '<p class="g-res-note">' + (win
          ? "العينة الحقيقية اللي رجعت من بينو كان وزنها 121.6 جرام — أكبر من المطلوب بالضعف."
          : "جرّب تاني: الإطلاق في الوقت المناسب بيديك وقود أكتر للرحلة.") + "</p>";
    }
    if (win) AUD.confirm(); else AUD.impact();
    if (el.result) el.result.classList.add("on");
    if (el.stageName) el.stageName.textContent = "النتيجة";
  }
  if (el.retry) el.retry.addEventListener("click", function () { location.reload(); });

  /* expose a couple of hooks for the page and for tests */
  window.SB_GAME = {
    state: S, stage: function () { return S.stage; },
    setStage: setStage, start: start, grab: grab, throwSample: throwSample,
    ignite: ignite, shoot: shoot, beginFlight: beginFlight, beginApproach: beginApproach
  };
})();
