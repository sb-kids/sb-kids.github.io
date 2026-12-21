/* SB — Bennu interactive lab (three.js r134, UMD build, no bundler). */
(function () {
  "use strict";
  var canvas = document.getElementById("scene");
  var loader = document.getElementById("loader");

  function fail(msg) {
    if (loader) loader.innerHTML = '<div class="no-webgl">' + msg + "</div>";
  }
  var hasWebGL = (function () {
    try {
      var c = document.createElement("canvas");
      return !!(window.WebGLRenderingContext && (c.getContext("webgl") || c.getContext("experimental-webgl")));
    } catch (e) { return false; }
  })();
  if (!hasWebGL || !window.THREE) {
    fail("المتصفح بتاعك مش بيدعم WebGL، فالتجربة ثلاثية الأبعاد مش هتشتغل هنا. جرّب Chrome أو Safari حديث.");
    return;
  }

  /* ---------- renderer / scene ---------- */
  var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  if (THREE.sRGBEncoding !== undefined) renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping || THREE.NoToneMapping;
  renderer.toneMappingExposure = 1.0;

  var scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x02030a, 0.035);

  var camera = new THREE.PerspectiveCamera(42, 1, 0.05, 300);
  camera.position.set(0.4, 1.15, 3.6);

  var controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.enablePan = false;
  controls.minDistance = 1.5;
  controls.maxDistance = 9;
  controls.rotateSpeed = 0.5;
  controls.zoomSpeed = 0.7;
  controls.target.set(0, 0, 0);

  scene.add(new THREE.AmbientLight(0x22384a, 0.55));
  var key = new THREE.DirectionalLight(0xfff1d8, 1.05); key.position.set(4.5, 3.2, 2.4); scene.add(key);
  var rim = new THREE.DirectionalLight(0x4be3d3, 0.7); rim.position.set(-3.6, -1.2, -3.2); scene.add(rim);
  var gold = new THREE.PointLight(0xd9b26a, 0.6, 26); gold.position.set(0, 3, -4); scene.add(gold);

  /* ---------- starfield ---------- */
  (function stars() {
    var n = 2600, pos = new Float32Array(n * 3);
    for (var i = 0; i < n; i++) {
      var r = 26 + Math.random() * 34, t = Math.random() * Math.PI * 2, p = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(p) * Math.cos(t);
      pos[i * 3 + 1] = r * Math.cos(p);
      pos[i * 3 + 2] = r * Math.sin(p) * Math.sin(t);
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    var m = new THREE.PointsMaterial({ color: 0xd8ecff, size: 0.16, sizeAttenuation: true, transparent: true, opacity: 0.85 });
    scene.add(new THREE.Points(g, m));
  })();

  /* ---------- asteroid (top-shaped, equatorial ridge, boulders) ---------- */
  function noise(x, y, z) {
    return Math.sin(x * 3.1 + y * 1.7) * 0.5 + Math.sin(y * 4.3 + z * 2.1) * 0.3 + Math.sin(z * 5.7 + x * 2.9) * 0.2;
  }

  var asteroid = new THREE.Group();
  scene.add(asteroid);

  var geo = new THREE.SphereGeometry(1, 132, 100);
  var pos = geo.attributes.position, v = new THREE.Vector3();
  for (var i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    var ridge = Math.exp(-Math.pow(v.y / 0.27, 2)) * 0.14;
    var r = (1 + ridge) * (1 + 0.06 * noise(v.x * 3, v.y * 3, v.z * 3) + 0.028 * noise(v.x * 8, v.y * 8, v.z * 8) + 0.012 * noise(v.x * 19, v.y * 19, v.z * 19));
    v.multiplyScalar(r);
    v.y *= 0.88;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();

  var rockMat = new THREE.MeshStandardMaterial({ color: 0x2a2521, roughness: 0.99, metalness: 0.02 });
  var surface = new THREE.Mesh(geo, rockMat);
  asteroid.add(surface);

  (function boulders() {
    var count = 260;
    var bGeo = new THREE.DodecahedronGeometry(1, 0);
    var bMat = new THREE.MeshStandardMaterial({ color: 0x1f1c19, roughness: 1, metalness: 0 });
    var mesh = new THREE.InstancedMesh(bGeo, bMat, count);
    var m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    for (var i = 0; i < count; i++) {
      var t = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
      var dir = new THREE.Vector3(Math.sin(ph) * Math.cos(t), Math.cos(ph), Math.sin(ph) * Math.sin(t)).normalize();
      var rad = 1.0 + Math.exp(-Math.pow(dir.y / 0.27, 2)) * 0.14;
      p.copy(dir).multiplyScalar(rad * 0.99);
      p.y *= 0.88;
      var sc = 0.012 + Math.random() * 0.038;
      s.set(sc, sc * (0.7 + Math.random() * 0.5), sc);
      q.setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6));
      m4.compose(p, q, s);
      mesh.setMatrixAt(i, m4);
    }
    asteroid.add(mesh);
  })();

  /* Nightingale site marker — northern crater, 140 m wide on a 490 m asteroid */
  var site = new THREE.Group();
  var ring = new THREE.Mesh(
    new THREE.RingGeometry(0.11, 0.15, 48),
    new THREE.MeshBasicMaterial({ color: 0x4be3d3, transparent: true, opacity: 0.75, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  site.add(ring);
  var nrm = new THREE.Vector3(0.45, 0.72, 0.53).normalize();
  site.position.copy(nrm).multiplyScalar(0.995);
  site.position.y *= 0.88;
  site.lookAt(nrm.clone().multiplyScalar(2));
  site.rotateX(Math.PI / 2);
  site.visible = false;
  asteroid.add(site);

  /* ---------- spacecraft ---------- */
  var ship = new THREE.Group();
  scene.add(ship);

  var metal = new THREE.MeshStandardMaterial({ color: 0xcfc8b8, roughness: 0.45, metalness: 0.75 });
  var darkMetal = new THREE.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.6, metalness: 0.6 });
  var panelMat = new THREE.MeshStandardMaterial({ color: 0x1c3f66, roughness: 0.35, metalness: 0.55, emissive: 0x061a2c });

  var body = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.24, 0.3), metal);
  ship.add(body);
  var bus = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.16, 24), darkMetal);
  bus.rotation.x = Math.PI / 2; bus.position.z = -0.02; ship.add(bus);

  [-1, 1].forEach(function (sgn) {
    var panel = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.015, 0.26), panelMat);
    panel.position.x = sgn * 0.56; panel.rotation.z = sgn * 0.05; ship.add(panel);
    var arm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 8), metal);
    arm.rotation.z = Math.PI / 2; arm.position.x = sgn * 0.24; ship.add(arm);
  });

  var dish = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.02, 0.05, 28, 1, true), metal);
  dish.position.set(0, 0.19, 0.02); ship.add(dish);

  /* TAGSAM arm: shoulder -> forearm -> head */
  var shoulder = new THREE.Group();
  shoulder.position.set(0.02, -0.16, 0.02);
  ship.add(shoulder);
  var upper = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.36, 10), metal);
  upper.position.y = -0.18; shoulder.add(upper);

  var elbow = new THREE.Group();
  elbow.position.y = -0.36; shoulder.add(elbow);
  var fore = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.3, 10), metal);
  fore.position.y = -0.15; elbow.add(fore);

  var head = new THREE.Group();
  head.position.y = -0.3; elbow.add(head);
  var headMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.09, 24), darkMetal);
  head.add(headMesh);
  var pad = new THREE.Mesh(new THREE.CircleGeometry(0.075, 24), new THREE.MeshStandardMaterial({ color: 0x8e9aa6, roughness: 0.8 }));
  pad.rotation.x = Math.PI / 2; pad.position.y = -0.05; head.add(pad);

  ship.scale.setScalar(0.9);
  ship.visible = false;
  ship.position.set(0, 2.05, 0);

  /* ---------- sample particles ---------- */
  var PUFF = 260;
  var puffGeo = new THREE.BufferGeometry();
  var puffPos = new Float32Array(PUFF * 3);
  var puffVel = [];
  for (var k = 0; k < PUFF; k++) {
    puffPos[k * 3] = 0; puffPos[k * 3 + 1] = 0; puffPos[k * 3 + 2] = 0;
    puffVel.push(new THREE.Vector3((Math.random() - 0.5) * 0.5, Math.random() * 0.55, (Math.random() - 0.5) * 0.5));
  }
  puffGeo.setAttribute("position", new THREE.BufferAttribute(puffPos, 3));
  var puff = new THREE.Points(puffGeo, new THREE.PointsMaterial({ color: 0xcfc0a8, size: 0.017, transparent: true, opacity: 0 }));
  scene.add(puff);

  /* ---------- return capsule ---------- */
  var capsule = new THREE.Group();
  var shell = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.085, 0.2, 24), new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.55, metalness: 0.4 }));
  capsule.add(shell);
  var shield = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 24), new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.9 }));
  shield.position.y = -0.11; capsule.add(shield);
  var chute = new THREE.Mesh(
    new THREE.ConeGeometry(0.34, 0.3, 20, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xd9b26a, transparent: true, opacity: 0.55, side: THREE.DoubleSide, wireframe: true })
  );
  chute.position.y = 0.3; capsule.add(chute);
  capsule.visible = false;
  scene.add(capsule);

  /* ---------- state ---------- */
  var S = {
    stage: "orbit",
    t: 0,
    spin: 0.09,
    shipAngle: 0,
    shipRadius: 2.15,
    shipHeight: 2.05,
    armTarget: 0,
    arm: 0,
    puffT: -1,
    collecting: false,
    capsuleT: -1,
    sampleFocus: 0,
    reduced: window.matchMedia("(prefers-reduced-motion: reduce)").matches
  };
  window.__SB_LAB_STATE__ = S;

  window.__SB_LAB = { THREE: THREE, scene: scene, camera: camera, controls: controls, asteroid: asteroid, ship: ship, shoulder: shoulder, elbow: elbow, head: head, capsule: capsule, puff: puff, puffVel: puffVel, site: site, S: S, renderer: renderer };

  /* ---------- resize ---------- */
  function resize() {
    var w = canvas.clientWidth || window.innerWidth;
    var h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener("resize", resize);
  resize();

  /* ---------- sample cluster (stage 6) ---------- */
  var sampleGroup = new THREE.Group();
  sampleGroup.visible = false;
  scene.add(sampleGroup);

  var MINERALS = [
    { id: "clay", label: "طين (سربنتين)", color: 0x6d7f74, size: 0.2,
      text: "أغلب العينة معادن طينية، وأشهرها السربنتين — نفس نوع الصخر اللي بيتكوّن عند الأحزمة المحيطية على الأرض لما صخر الوشاح يلتقي ماء. وجوده في كويكب معناه إن الماء كان موجود هناك." },
    { id: "phosphate", label: "فوسفات", color: 0x9fd8e6, size: 0.14,
      text: "فوسفات مغنيسيوم-صوديوم بحبيبات نقية وكبيرة، وهي حاجة ما شافهاش الجهاز وقت ما المركبة كانت عند بينو. الفوسفات القابل للذوبان في الماء بيدخل في كيمياء الحياة زي ما نعرفها، ووجودها بيرجّح إن بينو ممكن يكون جزء من عالم محيطي قديم." },
    { id: "carbon", label: "كربون ونيتروجين", color: 0x2c2b28, size: 0.18,
      text: "الغبار الراجع غني بالكربون والنيتروجين ومركبات عضوية — المكونات الأساسية للحياة زي ما نعرفها على الأرض." },
    { id: "sulfide", label: "كبريتيدات وأكاسيد حديد", color: 0xb08a5a, size: 0.12,
      text: "معادن زي كبريتيد الحديد وأكاسيد الحديد بتظهر جنب الطين، وده من نتايج تفاعل الصخر مع الماء الساخن." },
    { id: "sugars", label: "سكريات وجزيئات عضوية", color: 0xd9b26a, size: 0.1,
      text: "أبحاث اتنشرت في 2025 أعلنت وجود جزيئات أساسية للحياة في عينة بينو، ومعاها دلائل على تاريخ ماء مالح قديم — الوسط اللي ممكن المركبات دي تتقابل فيه وتتجمّع." },
    { id: "presolar", label: "حبيبات أقدم من الشمس", color: 0xe8e2d0, size: 0.07,
      text: "ضمن نتايج ديسمبر 2025 اتأكد وجود حبيبات ما قبل الشمسية (presolar grains) — مادة اتكوّنت قبل الشمس نفسها ودخلت في تكوين الكويكب." }
  ];

  MINERALS.forEach(function (m, idx) {
    var g = new THREE.IcosahedronGeometry(m.size, 1);
    var mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: m.color, roughness: 0.6, metalness: 0.15 }));
    var a = (idx / MINERALS.length) * Math.PI * 2;
    mesh.position.set(Math.cos(a) * 0.5, Math.sin(a * 1.7) * 0.22, Math.sin(a) * 0.36);
    mesh.userData.mineral = m.id;
    sampleGroup.add(mesh);
  });

  /* ---------- stage model ---------- */
  var STAGES = [
    { id: "orbit", label: "استكشاف الكويكب",
      body: "بينو مش كورة. شكله زي بلبل بيلف، وله حافة مرتفعة عند خط الاستواء العلماء لسه مش متأكدين إزاي اتكوّنت. اسحب بالماوس أو بإصبعك ولف حواليه.",
      kv: [["القطر", "≈ 490 م"], ["الدورة حول نفسه", "4.3 ساعة"], ["البعد عن الشمس", "≈ 168 مليون كم"], ["عمر المادة", "4.5 مليار سنة"]],
      actions: [{ label: "لف تلقائي", act: function () { S.spin = S.spin > 0.5 ? 0.09 : 1.1; } }] },
    { id: "ship", label: "التحكم في المركبة",
      body: "OSIRIS-REx لفّت حوالين بينو في مدارات قريبة جدًا. استخدم الأزرار تحرّك المركبة في مدارها، أو اسحب لتشوفها من زاوية تانية.",
      kv: [["الإطلاق", "8 سبتمبر 2016"], ["الوصول", "3 ديسمبر 2018"], ["أول مدار", "31 ديسمبر 2018"], ["الرحيل", "10 مايو 2021"]],
      actions: [
        { label: "دوّر المركبة", act: function () { S.shipAngle += Math.PI / 3; } },
        { label: "قرّب المدار", act: function () { S.shipRadius = S.shipRadius > 1.7 ? 1.6 : 2.3; } }
      ] },
    { id: "arm", label: "ذراع TAGSAM",
      body: "ذراع TAGSAM هو الجزء اللي بينزل للمركبة من جسمها وينتهي برأس فيه وسادة لمس. حرّك الشريط وشوف الذراع وهي بتتفرّد وتتطبق على السطح.",
      kv: [["مفاصل الذراع", "3"], ["رأس اللمس", "وسادة دائرية"], ["موقع العينة", "Nightingale"], ["عرض الفوهة", "140 م"]],
      actions: [{ label: "ذراع مفرودة", act: function () { S.armTarget = 1; } }, { label: "ذراع مطبقة", act: function () { S.armTarget = 0; } }],
      slider: true },
    { id: "collect", label: "جمع العينة",
      body: "في 20 أكتوبر 2020 المركبة نزلت للموقع، لمست السطح لثواني، ورأس TAGSAM نفخ غاز نيتروجين رفع بيه الغبار والحجارة. اضغط تشغيل وشوف المحاكاة.",
      kv: [["التاريخ", "20 أكتوبر 2020"], ["الموقع", "Nightingale"], ["نوع المناورة", "Touch-And-Go"], ["العينة", "121.6 جرام"]],
      actions: [{ label: "شغّل جمع العينة", act: function () { startCollect(); } }] },
    { id: "capsule", label: "عودة الكبسولة",
      body: "بعد سنتين ونص من الرحلة، المركبة أطلقت كبسولة صغيرة فيها العينة. الكبسولة دخلت الغلاف الجوي ونزلت بمظلة في صحراء يوتا.",
      kv: [["الإطلاق", "24 سبتمبر 2023"], ["مكان الهبوط", "يوتا، الولايات المتحدة"], ["مدة الرحلة", "2.5 سنة"], ["الجهة", "NASA Johnson"]],
      actions: [{ label: "شغّل العودة", act: function () { startCapsule(); } }] },
    { id: "sample", label: "مكونات العينة",
      body: "العينة اللي رجعت مش تراب عادي. دوس على أي معدن وشوف إيه اللي العلماء لقوه، وليه كل واحد فيهم مهم.",
      kv: [["الوزن", "121.6 جرام"], ["أكبر عينة كويكب", "حتى الآن"], ["المختبر", "NASA Johnson"], ["التوزيع", "علماء حول العالم"]],
      actions: [{ label: "كل المعادن", act: function () { highlightMineral(null); } }],
      chips: true }
  ];

  var bar = document.getElementById("stage-bar");
  var panelTitle = document.getElementById("lab-title");
  var panelBody = document.getElementById("lab-body");
  var panelKv = document.getElementById("lab-kv");
  var panelActions = document.getElementById("lab-actions");
  var panelEyebrow = document.getElementById("lab-eyebrow");
  var chipsHost = document.getElementById("lab-chips");
  var hint = document.getElementById("lab-hint");

  STAGES.forEach(function (st, i) {
    var b = document.createElement("button");
    b.textContent = (i + 1) + ". " + st.label;
    b.setAttribute("data-stage", st.id);
    b.addEventListener("click", function () { setStage(st.id); });
    bar.appendChild(b);
  });

  function setStage(id) {
    var st = STAGES.filter(function (s) { return s.id === id; })[0] || STAGES[0];
    S.stage = st.id;
    Array.prototype.forEach.call(bar.children, function (b) {
      b.classList.toggle("is-on", b.getAttribute("data-stage") === st.id);
    });
    panelEyebrow.textContent = "المرحلة " + (STAGES.indexOf(st) + 1) + " من " + STAGES.length;
    panelTitle.textContent = st.label;
    panelBody.textContent = st.body;
    panelKv.innerHTML = (st.kv || []).map(function (p) {
      return "<div>" + p[0] + " <b>" + p[1] + "</b></div>";
    }).join("");
    panelActions.innerHTML = "";
    (st.actions || []).forEach(function (a) {
      var btn = document.createElement("button");
      btn.className = "btn btn-ghost";
      btn.textContent = a.label;
      btn.addEventListener("click", a.act);
      panelActions.appendChild(btn);
    });
    if (st.slider) {
      var range = document.createElement("input");
      range.type = "range"; range.min = 0; range.max = 100; range.value = Math.round(S.armTarget * 100);
      range.style.cssText = "width:100%;margin-top:6px;accent-color:#4be3d3";
      range.addEventListener("input", function () { S.armTarget = range.value / 100; });
      panelActions.appendChild(range);
    }

    chipsHost.style.display = st.chips ? "flex" : "none";
    if (st.chips) {
      chipsHost.innerHTML = "";
      MINERALS.forEach(function (m) {
        var c = document.createElement("button");
        c.textContent = m.label;
        c.addEventListener("click", function () { highlightMineral(m.id, c); });
        chipsHost.appendChild(c);
      });
    }

    /* scene reset per stage */
    S.collecting = false;
    S.capsuleT = -1;
    S.puffT = -1;
    puff.material.opacity = 0;
    sampleGroup.visible = false;
    asteroid.visible = true;
    site.visible = st.id === "collect" || st.id === "orbit";
    ship.visible = st.id === "ship" || st.id === "arm" || st.id === "collect";
    capsule.visible = false;
    S.spin = 0.09;
    controls.minDistance = 1.5;
    controls.maxDistance = 9;
    controls.target.set(0, 0, 0);

    if (st.id === "orbit") {
      camera.position.set(0.5, 1.35, 4.1);
      S.arm = 0; S.armTarget = 0;
    } else if (st.id === "ship") {
      S.shipRadius = 2.15; S.shipHeight = 0.35;
      camera.position.set(0.6, 1.6, 3.9);
    } else if (st.id === "arm") {
      S.shipRadius = 1.35; S.shipHeight = 0.55; S.armTarget = 0.5;
      camera.position.set(0.2, 1.05, 2.3);
    } else if (st.id === "collect") {
      S.shipRadius = 0.55; S.shipHeight = 1.95; S.armTarget = 0;
      camera.position.set(0.9, 2.75, 5.4); controls.target.set(0, 1.15, 0);
    } else if (st.id === "capsule") {
      camera.position.set(0.4, 1.7, 3.8);
    } else if (st.id === "sample") {
      asteroid.visible = false;
      sampleGroup.visible = true; sampleGroup.scale.setScalar(0.72);
      camera.position.set(0, 0.12, 2.05);
      controls.minDistance = 0.7; controls.maxDistance = 3;
      controls.target.set(0, 0.05, 0);
    }
    hint.textContent = st.id === "sample"
      ? "اسحب عشان تلف العينة · دوس على أي معدن"
      : "اسحب بإصبعك أو بالماوس عشان تلف · إصبعين للتقريب";
  }

  function highlightMineral(id, btn) {
    Array.prototype.forEach.call(chipsHost.children, function (c) { c.classList.remove("is-on"); });
    sampleGroup.children.forEach(function (mesh) {
      var on = id && mesh.userData.mineral === id;
      mesh.material.emissive = new THREE.Color(on ? 0x2a6f68 : 0x000000);
      mesh.material.emissiveIntensity = on ? 1 : 0;
      mesh.scale.setScalar(on ? 1.25 : 1);
    });
    if (!id) {
      panelBody.textContent = STAGES[STAGES.length - 1].body;
      return;
    }
    if (btn) btn.classList.add("is-on");
    var m = MINERALS.filter(function (x) { return x.id === id; })[0];
    if (m) panelBody.textContent = m.text;
  }

  function startCollect() {
    setStage("collect");
    S.collecting = true;
    S.collectT = 0;
    S.armTarget = 0;
  }

  function startCapsule() {
    setStage("capsule");
    S.capsuleT = 0;
    capsule.visible = true;
  }

  /* ---------- animation loop ---------- */
  var clock = new THREE.Clock();
  var startAngle = 0;

  function frame() {
    requestAnimationFrame(frame);
    var dt = Math.min(clock.getDelta(), 0.05);
    if (S.reduced) dt *= 0.35;

    asteroid.rotation.y += S.spin * dt;

    /* ship orbit */
    if (ship.visible) {
      if (S.stage === "ship" || S.stage === "arm") {
        S.shipAngle += dt * 0.35;
        ship.position.set(Math.cos(S.shipAngle) * S.shipRadius, S.shipHeight, Math.sin(S.shipAngle) * S.shipRadius);
        ship.lookAt(0, 0, 0);
        ship.rotateX(Math.PI / 2);
      } else if (S.stage === "collect") {
        ship.position.set(0, S.shipHeight, 0.1);
        ship.rotation.set(0, 0, 0);
      }
    }

    /* arm */
    S.arm += (S.armTarget - S.arm) * Math.min(1, dt * 4);
    shoulder.rotation.x = -0.18 - S.arm * 0.55;
    elbow.rotation.x = S.arm * 1.15;
    head.rotation.x = -S.arm * 0.35;

    /* collect sequence */
    if (S.collecting) {
      S.collectT += dt;
      var t = S.collectT;
      if (t < 2.4) {
        S.shipHeight = 2.0 - 0.95 * (t / 2.4);
        S.armTarget = Math.min(1, t / 1.9);
      } else if (t < 3.0) {
        if (S.puffT < 0) { S.puffT = 0; puff.material.opacity = 0.9; puff.position.set(0, 0.96, 0.1); }
      } else if (t < 6.0) {
        S.armTarget = Math.max(0, 1 - (t - 3) / 1.6);
        S.shipHeight = 1.05 + 0.95 * Math.min(1, (t - 3) / 2.2);
      } else {
        S.collecting = false;
        panelKv.innerHTML = '<div>العينة المجمّعة <b style="color:#4be3d3">121.6 جرام</b></div>';
      }
    }

    /* puff particles */
    if (S.puffT >= 0 && S.puffT < 3.2) {
      S.puffT += dt;
      var arr = puff.geometry.attributes.position.array;
      for (var i = 0; i < PUFF; i++) {
        var vel = puffVel[i];
        arr[i * 3] += vel.x * dt;
        arr[i * 3 + 1] += vel.y * dt;
        arr[i * 3 + 2] += vel.z * dt;
        vel.y -= 0.18 * dt;
      }
      puff.geometry.attributes.position.needsUpdate = true;
      puff.material.opacity = Math.max(0, 0.9 - S.puffT / 3.2);
    }

    /* capsule return */
    if (S.capsuleT >= 0) {
      S.capsuleT += dt;
      var ct = Math.min(1, S.capsuleT / 6);
      var ease = 1 - Math.pow(1 - ct, 3);
      capsule.position.set(0.1 + ease * 0.4, 1.0 - ease * 1.4, ease * 2.6);
      capsule.rotation.z = Math.sin(ct * 8) * 0.12 * (1 - ct);
      capsule.rotation.x = Math.sin(ct * 6) * 0.08;
      chute.visible = S.capsuleT > 2.6;
      chute.scale.setScalar(0.4 + Math.min(1, (S.capsuleT - 2.6) / 1.5) * 0.7);
      shell.material.emissive = new THREE.Color(S.capsuleT < 2.4 ? 0x8a2b12 : 0x000000);
      shell.material.emissiveIntensity = S.capsuleT < 2.4 ? 1.2 * (1 - S.capsuleT / 2.4) : 0;
      if (S.capsuleT > 6.2) {
        S.capsuleT = -1;
        panelKv.innerHTML = '<div>هبطت <b style="color:#4be3d3">24 سبتمبر 2023</b></div>';
      }
    }

    /* sample idle motion */
    if (sampleGroup.visible) {
      sampleGroup.rotation.y += dt * 0.35;
      sampleGroup.children.forEach(function (m, i) {
        m.position.y += Math.sin(S.t * 1.6 + i) * 0.0006;
      });
    }
    S.t += dt;

    controls.update();
    renderer.render(scene, camera);
  }

  (function mobilePanel() {
    if (window.innerWidth > 760) return;
    var panel = document.getElementById("lab-panel");
    var body = document.getElementById("lab-body");
    var kv = document.getElementById("lab-kv");
    var t = document.createElement("button");
    t.className = "btn btn-ghost";
    t.textContent = "إخفاء التفاصيل";
    t.style.cssText = "padding:7px 12px;font-size:12px;margin-top:4px";
    t.addEventListener("click", function () {
      var hidden = body.style.display === "none";
      body.style.display = hidden ? "" : "none";
      kv.style.display = hidden ? "" : "none";
      t.textContent = hidden ? "إخفاء التفاصيل" : "إظهار التفاصيل";
    });
    panel.appendChild(t);
  })();

  var wanted = (new URLSearchParams(location.search).get("stage") || "").toLowerCase();
  setStage(STAGES.some(function (x) { return x.id === wanted; }) ? wanted : "orbit");
  frame();
  setTimeout(function () { if (loader) loader.classList.add("hide"); }, 450);
  setTimeout(function () { if (loader) loader.style.display = "none"; }, 1400);
})();
