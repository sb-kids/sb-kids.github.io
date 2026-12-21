/* SB game — scene builders (three.js r134, UMD, no bundler). */
(function () {
  "use strict";
  var SB = (window.SB_WORLD = window.SB_WORLD || {});
  var T = window.SB_TEX;

  /* r134 core build here has no CapsuleGeometry: build one from a cylinder and
     two half-spheres, concatenated into a single non-indexed geometry. */
  if (!THREE.CapsuleGeometry) {
    THREE.CapsuleGeometry = function (radius, length, capSeg, radialSeg) {
      var parts = [
        new THREE.CylinderGeometry(radius, radius, length, radialSeg || 12, 1, true),
        new THREE.SphereGeometry(radius, radialSeg || 12, (capSeg || 6), 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.SphereGeometry(radius, radialSeg || 12, (capSeg || 6), 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)
      ];
      parts[1].translate(0, length / 2, 0);
      parts[2].translate(0, -length / 2, 0);
      var total = 0, i;
      for (i = 0; i < parts.length; i++) { if (parts[i].index) parts[i] = parts[i].toNonIndexed(); total += parts[i].attributes.position.count; }
      var pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = new Float32Array(total * 2), off = 0;
      for (i = 0; i < parts.length; i++) {
        var pa = parts[i].attributes.position.array, na = parts[i].attributes.normal.array, ua = parts[i].attributes.uv ? parts[i].attributes.uv.array : null;
        pos.set(pa, off * 3); nor.set(na, off * 3);
        if (ua) uv.set(ua, off * 2);
        off += parts[i].attributes.position.count;
      }
      var g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
      g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      return g;
    };
  }


  SB.renderer = function (canvas) {
    var r = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: "high-performance", alpha: false });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    if (THREE.sRGBEncoding !== undefined) r.outputEncoding = THREE.sRGBEncoding;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = false;
    r.setClearColor(0x01030a, 1);
    return r;
  };

  /* environment for metal reflections: a tiny procedural star-and-sun box */
  SB.envMap = function (renderer) {
    var pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    var c = document.createElement("canvas");
    c.width = 512; c.height = 256;
    var g = c.getContext("2d");
    var grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, "#05070f"); grad.addColorStop(0.45, "#0a1622");
    grad.addColorStop(0.5, "#132436"); grad.addColorStop(1, "#02040a");
    g.fillStyle = grad; g.fillRect(0, 0, 512, 256);
    var sun = g.createRadialGradient(360, 70, 0, 360, 70, 90);
    sun.addColorStop(0, "rgba(255,248,232,1)"); sun.addColorStop(0.25, "rgba(255,236,200,0.55)");
    sun.addColorStop(1, "rgba(255,230,190,0)");
    g.fillStyle = sun; g.beginPath(); g.arc(360, 70, 90, 0, 6.2832); g.fill();
    var earth = g.createRadialGradient(120, 150, 0, 120, 150, 60);
    earth.addColorStop(0, "rgba(90,150,200,0.65)"); earth.addColorStop(1, "rgba(20,60,110,0)");
    g.fillStyle = earth; g.beginPath(); g.arc(120, 150, 60, 0, 6.2832); g.fill();
    var tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    if (THREE.sRGBEncoding !== undefined) tex.encoding = THREE.sRGBEncoding;
    var rt = pmrem.fromEquirectangular(tex);
    tex.dispose(); pmrem.dispose();
    return rt.texture;
  };

  /* ---------- starfield + faint galactic band ---------- */
  SB.space = function (scene) {
    var group = new THREE.Group();
    var n = 1500, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), siz = new Float32Array(n);
    var r = Math.random;
    for (var i = 0; i < n; i++) {
      var rad = 190 + r() * 200, t = r() * Math.PI * 2, p = Math.acos(2 * r() - 1);
      pos[i * 3] = rad * Math.sin(p) * Math.cos(t);
      pos[i * 3 + 1] = rad * Math.cos(p) * 0.6;
      pos[i * 3 + 2] = rad * Math.sin(p) * Math.sin(t);
      var warm = r();
      col[i * 3] = 0.78 + warm * 0.22;
      col[i * 3 + 1] = 0.84 + warm * 0.14;
      col[i * 3 + 2] = 1.0;
      siz[i] = 0.6 + Math.pow(r(), 2) * 2.6;
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.setAttribute("asize", new THREE.BufferAttribute(siz, 1));
    /* a soft round sprite: hard square points alias into a visible lattice when the
       frame is scaled, which is exactly what the grid was */
    var sc = document.createElement("canvas");
    sc.width = sc.height = 64;
    var sg = sc.getContext("2d");
    var grd = sg.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, "rgba(255,255,255,1)");
    grd.addColorStop(0.35, "rgba(235,245,255,0.75)");
    grd.addColorStop(1, "rgba(200,225,255,0)");
    sg.fillStyle = grd; sg.fillRect(0, 0, 64, 64);
    var sprite = new THREE.CanvasTexture(sc);
    var mat = new THREE.PointsMaterial({
      size: 2.2, sizeAttenuation: true, vertexColors: true, map: sprite,
      transparent: true, opacity: 0.95, depthWrite: false, alphaTest: 0.02,
      blending: THREE.AdditiveBlending
    });
    group.add(new THREE.Points(g, mat));

    /* soft band of dust across the sky */
    var bc = document.createElement("canvas");
    bc.width = 1024; bc.height = 512;
    var bg = bc.getContext("2d"), br = Math.random;
    for (var k = 0; k < 220; k++) {
      var x = br() * 1024, y = 256 + Math.sin(x * 0.006) * 90 + (br() - 0.5) * 120;
      var rr = 40 + br() * 150;
      var grd2 = bg.createRadialGradient(x, y, 0, x, y, rr);
      grd2.addColorStop(0, "rgba(" + (40 + br() * 40 | 0) + "," + (60 + br() * 50 | 0) + "," + (110 + br() * 70 | 0) + ",0.05)");
      grd2.addColorStop(1, "rgba(0,0,0,0)");
      bg.fillStyle = grd2; bg.beginPath(); bg.arc(x, y, rr, 0, 6.2832); bg.fill();
    }
    var btex = new THREE.CanvasTexture(bc);
    if (THREE.sRGBEncoding !== undefined) btex.encoding = THREE.sRGBEncoding;
    var dome = new THREE.Mesh(
      new THREE.SphereGeometry(340, 32, 20),
      new THREE.MeshBasicMaterial({ map: btex, side: THREE.BackSide, transparent: true, opacity: 0.9, depthWrite: false })
    );
    group.add(dome);
    scene.add(group);
    group.userData.dome = dome;
    return group;
  };

  /* ---------- Bennu: rubble-pile top shape with real surface maps ---------- */
  SB.bennu = function (opts) {
    opts = opts || {};
    var detail = opts.detail === undefined ? 6 : opts.detail;
    var group = new THREE.Group();

    var geo = new THREE.IcosahedronGeometry(1, detail);
    var pos = geo.attributes.position, v = new THREE.Vector3();
    var noise = T.fbm;
    for (var i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).normalize();
      var ridge = Math.exp(-Math.pow(v.y / 0.26, 2)) * 0.17;
      var big = (noise(v.x * 1.6 + 3, v.y * 1.6, v.z * 1.6, 4) - 0.5) * 0.30;
      var mid = (noise(v.x * 4.2, v.y * 4.2 + 7, v.z * 4.2, 4) - 0.5) * 0.13;
      var fine = (noise(v.x * 11, v.y * 11, v.z * 11 + 2, 3) - 0.5) * 0.045;
      var rad = 1 + ridge + big + mid + fine;
      v.multiplyScalar(rad);
      v.y *= 0.87;
      v.x *= 1.03;
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    geo.computeBoundingSphere();

    var albedo = new THREE.CanvasTexture(T.bennuAlbedo(opts.albedo || 1024));
    if (THREE.sRGBEncoding !== undefined) albedo.encoding = THREE.sRGBEncoding;
    albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
    albedo.repeat.set(2, 1);
    var normal = new THREE.CanvasTexture(T.heightToNormal(T.bennuHeight(opts.height || 512), 2.4));
    normal.wrapS = normal.wrapT = THREE.RepeatWrapping;
    normal.repeat.set(4, 2);
    var rough = new THREE.CanvasTexture(T.bennuRoughness(T.bennuAlbedo(256)));
    rough.wrapS = rough.wrapT = THREE.RepeatWrapping;

    var mat = new THREE.MeshStandardMaterial({
      map: albedo, normalMap: normal, roughnessMap: rough,
      color: 0xb9b0a4, roughness: 0.98, metalness: 0.02,
      normalScale: new THREE.Vector2(1.5, 1.5)
    });
    var surface = new THREE.Mesh(geo, mat);
    surface.name = "bennu-surface";
    group.add(surface);

    /* boulders scattered over the whole body, aligned to the surface */
    var count = opts.boulders === undefined ? 900 : opts.boulders;
    var bGeo = new THREE.IcosahedronGeometry(1, 1);
    var bp = bGeo.attributes.position;
    for (var b = 0; b < bp.count; b++) {
      var bv = new THREE.Vector3().fromBufferAttribute(bp, b);
      var s = 1 + (T.fbm(bv.x * 2.3 + 5, bv.y * 2.3, bv.z * 2.3, 3) - 0.5) * 0.55;
      bv.multiplyScalar(s); bp.setXYZ(b, bv.x, bv.y, bv.z);
    }
    bGeo.computeVertexNormals();
    var bMat = new THREE.MeshStandardMaterial({ color: 0x8d8578, roughness: 0.95, metalness: 0.02, flatShading: true });
    var boulders = new THREE.InstancedMesh(bGeo, bMat, count);
    var r = T.rng(31337), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3();
    var up = new THREE.Vector3(0, 1, 0);
    for (var n2 = 0; n2 < count; n2++) {
      var t = r() * Math.PI * 2, ph = Math.acos(2 * r() - 1);
      var dir = new THREE.Vector3(Math.sin(ph) * Math.cos(t), Math.cos(ph), Math.sin(ph) * Math.sin(t)).normalize();
      var rr2 = 1 + Math.exp(-Math.pow(dir.y / 0.26, 2)) * 0.17;
      p.copy(dir).multiplyScalar(rr2 * 0.985);
      p.y *= 0.87; p.x *= 1.03;
      var size = 0.008 + Math.pow(r(), 3) * 0.055;
      sc.set(size, size * (0.7 + r() * 0.6), size);
      q.setFromUnitVectors(up, dir.clone().normalize());
      var spin = new THREE.Quaternion().setFromAxisAngle(up, r() * 6.2832);
      q.multiply(spin);
      m4.compose(p, q, sc);
      boulders.setMatrixAt(n2, m4);
    }
    boulders.instanceMatrix.needsUpdate = true;
    group.add(boulders);

    /* a handful of big boulders that break the silhouette */
    var bigGeo = new THREE.IcosahedronGeometry(1, 1);
    var bigMat = new THREE.MeshStandardMaterial({ color: 0x7d7568, roughness: 0.94, metalness: 0.02, flatShading: true });
    var bigs = new THREE.InstancedMesh(bigGeo, bigMat, 26);
    for (var m = 0; m < 26; m++) {
      var t2 = r() * Math.PI * 2, ph2 = Math.acos(2 * r() - 1);
      var d2 = new THREE.Vector3(Math.sin(ph2) * Math.cos(t2), Math.cos(ph2), Math.sin(ph2) * Math.sin(t2)).normalize();
      var rad2 = 1 + Math.exp(-Math.pow(d2.y / 0.26, 2)) * 0.17;
      p.copy(d2).multiplyScalar(rad2 * 0.97); p.y *= 0.87; p.x *= 1.03;
      var s2 = 0.05 + r() * 0.07;
      sc.set(s2, s2 * (0.6 + r() * 0.7), s2);
      q.setFromUnitVectors(up, d2.clone().normalize());
      m4.compose(p, q, sc);
      bigs.setMatrixAt(m, m4);
    }
    bigs.instanceMatrix.needsUpdate = true;
    group.add(bigs);

    return { group: group, surface: surface, boulders: boulders, bigs: bigs, material: mat };
  };

  /* ---------- the Nightingale sample site: a lit ellipse on the surface ---------- */
  SB.site = function (radius) {
    var g = new THREE.Group();
    var ring = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.78, radius, 64),
      new THREE.MeshBasicMaterial({ color: 0x4be3d3, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2;
    var inner = new THREE.Mesh(
      new THREE.CircleGeometry(radius * 0.74, 48),
      new THREE.MeshBasicMaterial({ color: 0x4be3d3, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false })
    );
    inner.rotation.x = -Math.PI / 2;
    g.add(ring); g.add(inner);
    ring.material.depthTest = false; ring.material.transparent = true;
    inner.material.depthTest = false;
    ring.renderOrder = 8; inner.renderOrder = 7;
    /* a thin beacon so the site is findable at phone size */
    var beam = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.06, radius * 0.16, radius * 2.6, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x8ff0e0, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
    beam.position.y = radius * 1.3; beam.renderOrder = 9;
    g.add(beam);
    g.userData.ring = ring; g.userData.inner = inner; g.userData.beam = beam;
    return g;
  };

  /* ---------- capsule interior: window frame, console, sticks, hull ---------- */
  SB.cockpit = function (opts) {
    opts = opts || {};
    var g = new THREE.Group();
    var hullTex = new THREE.CanvasTexture(T.hull(512));
    if (THREE.sRGBEncoding !== undefined) hullTex.encoding = THREE.sRGBEncoding;
    hullTex.wrapS = hullTex.wrapT = THREE.RepeatWrapping;
    hullTex.repeat.set(2, 2);
    var hullMat = new THREE.MeshStandardMaterial({ map: hullTex, color: 0x9aa6b4, roughness: 0.62, metalness: 0.55 });
    var trimMat = new THREE.MeshStandardMaterial({ color: 0x2a3340, roughness: 0.45, metalness: 0.8 });
    var goldMat = new THREE.MeshStandardMaterial({ color: 0xb98f43, roughness: 0.34, metalness: 0.95 });

    /* hull shell around the camera: five walls, the window side stays open so
       the view through the aperture is real space, not the inside of a box */
    var shell = new THREE.Group();
    var W_ = 4.6, H_ = 2.9, Zc = -1.7;
    function wall(w, h, pos, rot) {
      var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), hullMat);
      m.position.set(pos[0], pos[1], pos[2]);
      if (rot) m.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
      shell.add(m);
      return m;
    }
    wall(W_, H_, [0, 0.15, 0.6], [0, Math.PI, 0]);            /* behind the camera */
    wall(4.4, H_, [-2.3, 0.15, Zc], [0, Math.PI / 2, 0]);     /* left */
    wall(4.4, H_, [2.3, 0.15, Zc], [0, -Math.PI / 2, 0]);     /* right */
    wall(W_, 4.4, [0, 1.6, Zc], [Math.PI / 2, 0, 0]);         /* ceiling */
    wall(W_, 4.4, [0, -1.3, Zc], [-Math.PI / 2, 0, 0]);       /* floor */
    g.add(shell);

    /* window: rounded-rect frame with a real aperture */
    function rounded(w, h, r) {
      var s = new THREE.Shape();
      s.moveTo(-w / 2 + r, -h / 2);
      s.lineTo(w / 2 - r, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
      s.lineTo(w / 2, h / 2 - r); s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
      s.lineTo(-w / 2 + r, h / 2); s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
      s.lineTo(-w / 2, -h / 2 + r); s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
      return s;
    }
    var outer = rounded(2.44, 1.72, 0.26), hole = rounded(2.06, 1.36, 0.2);
    outer.holes.push(hole);
    var frameGeo = new THREE.ExtrudeGeometry(outer, { depth: 0.16, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 12 });
    var frame = new THREE.Mesh(frameGeo, trimMat);
    frame.position.set(0, 0.08, -1.62);
    g.add(frame);
    /* thin gold trim around the aperture — a solid face here would block the view */
    var lipOuter = rounded(2.14, 1.44, 0.22), lipHole = rounded(2.02, 1.32, 0.19);
    lipOuter.holes.push(lipHole);
    var lip = new THREE.Mesh(new THREE.ExtrudeGeometry(lipOuter, { depth: 0.03, bevelEnabled: false, curveSegments: 12 }), goldMat);
    lip.position.set(0, 0.08, -1.52);
    g.add(lip);
    /* glass */
    var glass = new THREE.Mesh(new THREE.PlaneGeometry(2.06, 1.36), new THREE.MeshBasicMaterial({
      color: 0x9fd6ff, transparent: true, opacity: 0.035, depthWrite: false
    }));
    glass.position.set(0, 0.08, -1.66);
    g.add(glass);

    /* dashboard */
    var dash = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.62, 0.8), hullMat);
    dash.position.set(0, -0.92, -1.35);
    dash.rotation.x = -0.22;
    g.add(dash);
    var dashTop = new THREE.Mesh(new THREE.BoxGeometry(2.95, 0.06, 0.84), goldMat);
    dashTop.position.set(0, -0.6, -1.31);
    dashTop.rotation.x = -0.22;
    g.add(dashTop);

    /* three screens with live readouts */
    var screens = [];
    var screenData = [
      { x: -0.78, w: 0.62, accent: "#4be3d3" },
      { x: 0.0, w: 0.72, accent: "#d9b26a" },
      { x: 0.78, w: 0.62, accent: "#7fd0ff" }
    ];
    for (var i = 0; i < screenData.length; i++) {
      var sd = screenData[i];
      var tex = new THREE.CanvasTexture(T.screen(384, 192, sd.accent));
      if (THREE.sRGBEncoding !== undefined) tex.encoding = THREE.sRGBEncoding;
      var sm = new THREE.Mesh(new THREE.PlaneGeometry(sd.w, sd.w * 0.5), new THREE.MeshBasicMaterial({ map: tex }));
      sm.position.set(sd.x, -0.72, -1.72);
      sm.rotation.x = -0.22;
      g.add(sm);
      screens.push({ mesh: sm, tex: tex });
    }

    /* hand controllers */
    function stick(x) {
      var s = new THREE.Group();
      var base = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.05, 16), trimMat);
      base.position.y = -0.02; s.add(base);
      var rod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.16, 12), goldMat);
      rod.position.y = 0.08; s.add(rod);
      var knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 20, 14), trimMat);
      knob.position.y = 0.17; s.add(knob);
      var led = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 10), new THREE.MeshBasicMaterial({ color: 0x4be3d3 }));
      led.position.set(0, 0.17, 0.04); s.add(led);
      s.position.set(x, -0.6, -1.28);
      return s;
    }
    var stickL = stick(-0.52), stickR = stick(0.52);
    g.add(stickL); g.add(stickR);

    /* ceiling strip + side panels */
    var strip = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.03, 0.09), new THREE.MeshBasicMaterial({ color: 0x9fe9ff }));
    strip.position.set(0, 1.2, -1.4); g.add(strip);
    var stripGlow = new THREE.PointLight(0x9fe9ff, 0.55, 4.2); stripGlow.position.set(0, 1.1, -1.3); g.add(stripGlow);

    for (var sgn = -1; sgn <= 1; sgn += 2) {
      var panel = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.5, 1.7), hullMat);
      panel.position.set(sgn * 1.62, -0.1, -1.4);
      panel.rotation.y = sgn * 0.12;
      g.add(panel);
      var rail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.2, 10), goldMat);
      rail.rotation.z = Math.PI / 2; rail.rotation.y = Math.PI / 2;
      rail.position.set(sgn * 1.5, 0.42, -1.2);
      g.add(rail);
      for (var b = 0; b < 5; b++) {
        var btn = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.05), b % 2 ? goldMat : trimMat);
        btn.position.set(sgn * 1.55, -0.35 + b * 0.12, -1.0);
        g.add(btn);
      }
    }
    /* hatch outline on the right wall */
    var hatch = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.34, 40), goldMat);
    hatch.position.set(1.55, 0.1, -1.9);
    hatch.rotation.y = -Math.PI / 2;
    g.add(hatch);

    /* interior fill light so Zeno and the console read */
    var fill = new THREE.PointLight(0x8fd8ff, 0.9, 6); fill.position.set(0, 0.2, -0.6); g.add(fill);

    return { group: g, frame: frame, screens: screens, stickL: stickL, stickR: stickR, glass: glass };
  };

  /* ---------- Zeno in the pilot seat ---------- */
  SB.zeno = function () {
    var g = new THREE.Group();
    var BLUE = 0x3aa7d8, BLUE_D = 0x2b7fae, WHITE = 0xf2f6fa, NAVY = 0x22314a, GREY = 0xd6dee6, GOLD = 0xd9b26a;
    function mat(c, rough, metal) { return new THREE.MeshStandardMaterial({ color: c, roughness: rough === undefined ? 0.6 : rough, metalness: metal || 0.05 }); }
    var skin = mat(BLUE, 0.55), hoodie = mat(WHITE, 0.75), pants = mat(NAVY, 0.7), shoe = mat(GREY, 0.5), gold = mat(GOLD, 0.35, 0.85);

    var body = new THREE.Group(); g.add(body);
    /* torso */
    var torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.16, 8, 16), hoodie);
    torso.position.set(0, 0.30, 0); torso.rotation.x = 0.12; body.add(torso);
    /* hood */
    var hood = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.035, 10, 20), hoodie);
    hood.position.set(0, 0.42, -0.03); hood.rotation.x = Math.PI / 2; body.add(hood);
    /* badge on the back */
    var badge = new THREE.Mesh(new THREE.CircleGeometry(0.045, 24), gold);
    badge.position.set(0, 0.32, 0.118); badge.rotation.y = Math.PI; body.add(badge);
    /* the episode outfit, in 3D: chest control panel, blue trim, life-support pack */
    var panel = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, 0.02), mat(0xd8e2ea, 0.5, 0.3));
    panel.position.set(0, 0.31, 0.115); panel.rotation.x = 0.12; body.add(panel);
    var led1 = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), new THREE.MeshBasicMaterial({ color: 0x4be3d3 }));
    led1.position.set(-0.022, 0.315, 0.128); body.add(led1);
    var led2 = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffc46b }));
    led2.position.set(0.0, 0.315, 0.128); body.add(led2);
    var pack = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.19, 0.08), mat(0xe6edf3, 0.55, 0.25));
    pack.position.set(0, 0.3, -0.13); body.add(pack);
    var packTrim = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.03, 0.09), gold);
    packTrim.position.set(0, 0.38, -0.13); body.add(packTrim);
    var stripe = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.16, 0.01), mat(0x2f6ba8, 0.5, 0.2));
    stripe.position.set(-0.075, 0.3, 0.075); stripe.rotation.x = 0.12; body.add(stripe);
    var stripe2 = stripe.clone(); stripe2.position.x = 0.075; body.add(stripe2);
    /* head */
    var head = new THREE.Group(); head.position.set(0, 0.55, 0.01); body.add(head);
    var skull = new THREE.Mesh(new THREE.SphereGeometry(0.115, 28, 20), skin);
    skull.scale.set(1, 0.96, 0.94); head.add(skull);
    /* ears */
    for (var e = -1; e <= 1; e += 2) {
      var ear = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.11, 14), skin);
      ear.position.set(e * 0.115, 0.01, 0); ear.rotation.z = e * -1.15; head.add(ear);
    }
    /* antennae with glowing tips */
    var tips = [];
    for (var a = -1; a <= 1; a += 2) {
      var stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.13, 8), skin);
      stalk.position.set(a * 0.045, 0.14, 0); stalk.rotation.z = a * 0.35; head.add(stalk);
      var tip = new THREE.Mesh(new THREE.SphereGeometry(0.022, 14, 12), new THREE.MeshBasicMaterial({ color: 0xffd98a }));
      tip.position.set(a * 0.07, 0.21, 0); head.add(tip); tips.push(tip);
    }
    /* eyes: two white discs with dark pupils, on the front of the face */
    for (var p = -1; p <= 1; p += 2) {
      var white = new THREE.Mesh(new THREE.SphereGeometry(0.038, 16, 12), mat(0xffffff, 0.3));
      white.position.set(p * 0.042, 0.012, 0.093); head.add(white);
      var pupil = new THREE.Mesh(new THREE.SphereGeometry(0.019, 14, 12), mat(0x14212e, 0.25));
      pupil.position.set(p * 0.045, 0.01, 0.121); head.add(pupil);
    }
    /* helmet ring (he is in his suit) */
    var helmet = new THREE.Mesh(new THREE.SphereGeometry(0.145, 26, 18), new THREE.MeshPhysicalMaterial({
      color: 0xcfe9ff, transparent: true, opacity: 0.16, roughness: 0.06, metalness: 0.0, side: THREE.DoubleSide
    }));
    helmet.position.copy(head.position); helmet.scale.set(1.05, 1, 1.02); body.add(helmet);
    var visor = new THREE.Mesh(new THREE.SphereGeometry(0.152, 24, 16, -0.9, 1.8, 0.55, 1.0), new THREE.MeshStandardMaterial({
      color: 0xd9b26a, metalness: 0.95, roughness: 0.18, transparent: true, opacity: 0.92, side: THREE.DoubleSide
    }));
    visor.position.copy(head.position); body.add(visor);
    var ring = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.014, 10, 28), mat(GREY, 0.4, 0.4));
    ring.position.set(0, 0.47, 0.01); ring.rotation.x = Math.PI / 2; body.add(ring);

    /* arms reaching for the sticks */
    var armL = new THREE.Group(), armR = new THREE.Group();
    armL.position.set(-0.115, 0.4, 0); armR.position.set(0.115, 0.4, 0);
    body.add(armL); body.add(armR);
    [armL, armR].forEach(function (arm, idx) {
      var s = idx === 0 ? -1 : 1;
      var upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.16, 6, 12), hoodie);
      upper.position.set(s * 0.03, -0.08, 0.07); upper.rotation.set(0.9, 0, s * 0.25); arm.add(upper);
      var fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.14, 6, 12), hoodie);
      fore.position.set(s * 0.02, -0.16, 0.19); fore.rotation.set(1.5, 0, s * 0.1); arm.add(fore);
      var hand = new THREE.Mesh(new THREE.SphereGeometry(0.036, 14, 12), mat(GREY, 0.5));
      hand.position.set(s * 0.01, -0.17, 0.27); arm.add(hand);
    });
    /* legs */
    for (var l = -1; l <= 1; l += 2) {
      var thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.14, 6, 12), pants);
      thigh.position.set(l * 0.06, 0.1, 0.06); thigh.rotation.x = 1.15; body.add(thigh);
      var shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.12, 6, 12), pants);
      shin.position.set(l * 0.06, 0.02, 0.16); shin.rotation.x = 0.5; body.add(shin);
      var boot = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.11), shoe);
      boot.position.set(l * 0.06, -0.02, 0.2); body.add(boot);
    }
    /* mouth: an arc that smiles, frowns or opens */
    var mouth = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.007, 8, 18, Math.PI), mat(0x14212e, 0.4));
    mouth.position.set(0, -0.028, 0.105); mouth.rotation.z = Math.PI; head.add(mouth);
    /* eyebrows for the surprised / thinking faces */
    var brows = [];
    for (var bw = -1; bw <= 1; bw += 2) {
      var brow = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.007, 0.008), mat(0x14212e, 0.5));
      brow.position.set(bw * 0.042, 0.062, 0.104); head.add(brow); brows.push(brow);
    }
    g.userData.head = head;
    g.userData.body = body;
    g.userData.tips = tips;
    g.userData.mouth = mouth;
    g.userData.brows = brows;
    g.userData.armL = armL;
    g.userData.armR = armR;
    return g;
  };

  /* soft vertical falloff for the lamp shafts: bright at the lamp, gone at the far end */
  function beamGrad() {
    if (beamGrad._t) return beamGrad._t;
    var c = document.createElement("canvas"); c.width = 4; c.height = 64;
    var x = c.getContext("2d");
    var gr = x.createLinearGradient(0, 64, 0, 0);
    gr.addColorStop(0, "rgba(255,255,255,0)");
    gr.addColorStop(0.55, "rgba(255,240,210,0.18)");
    gr.addColorStop(1, "rgba(255,248,232,0.85)");
    x.fillStyle = gr; x.fillRect(0, 0, 4, 64);
    var t = new THREE.CanvasTexture(c);
    beamGrad._t = t; return t;
  }

  /* ---------- launch pad, booster stack, floodlights ---------- */
  SB.pad = function () {
    var g = new THREE.Group();
    var steel = new THREE.MeshStandardMaterial({ color: 0x2f3742, roughness: 0.62, metalness: 0.7 });
    var white = new THREE.MeshStandardMaterial({ color: 0xdfe6ec, roughness: 0.5, metalness: 0.1 });
    var concrete = new THREE.MeshStandardMaterial({ color: 0x1b2028, roughness: 0.95, metalness: 0.05 });

    /* ground: dark, matte, with a real horizon instead of a lit dish */
    var ground = new THREE.Mesh(new THREE.CircleGeometry(330, 96), new THREE.MeshStandardMaterial({ color: 0x070a10, roughness: 1, metalness: 0 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; g.add(ground);

    /* night sky backdrop with a gradient and a horizon glow */
    (function sky() {
      var c = document.createElement("canvas");
      c.width = 32; c.height = 256;
      var sg = c.getContext("2d");
      var grd = sg.createLinearGradient(0, 0, 0, 256);
      grd.addColorStop(0, "#01030a");
      grd.addColorStop(0.45, "#04080f");
      grd.addColorStop(0.72, "#081320");
      grd.addColorStop(0.9, "#0d2135");
      grd.addColorStop(0.98, "#163a56");
      grd.addColorStop(1, "#0a1622");
      sg.fillStyle = grd; sg.fillRect(0, 0, 32, 256);
      var tex = new THREE.CanvasTexture(c);
      if (THREE.sRGBEncoding !== undefined) tex.encoding = THREE.sRGBEncoding;
      var dome = new THREE.Mesh(new THREE.CylinderGeometry(330, 330, 210, 64, 1, true),
        new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, depthWrite: false }));
      dome.position.y = 103; g.add(dome);
      /* thin haze band right at the seam so the ground edge never shows as a line */
      var haze = new THREE.Mesh(new THREE.CylinderGeometry(329, 329, 12, 64, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x0c1e30, transparent: true, opacity: 0.55, side: THREE.BackSide, depthWrite: false }));
      haze.position.y = 5.5; g.add(haze);
    })();

    var padBase = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 4.0, 0.45, 48), concrete);
    padBase.position.y = 0.06; g.add(padBase);
    var deck = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 2.7, 0.12, 48), steel);
    deck.position.y = 0.34; g.add(deck);
    /* pad markings */
    for (var m = 0; m < 12; m++) {
      var ang0 = (m / 12) * Math.PI * 2;
      var mark = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.02, 0.12), new THREE.MeshStandardMaterial({ color: 0x8a7a52, roughness: 0.8, emissive: 0x2a2213, emissiveIntensity: 0.4 }));
      mark.position.set(Math.cos(ang0) * 3.1, 0.31, Math.sin(ang0) * 3.1);
      mark.rotation.y = -ang0; g.add(mark);
    }

    /* service tower with cross bracing and a beacon */
    var tower = new THREE.Group();
    var H = 9.2;
    for (var i = 0; i < 4; i++) {
      var leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, H, 0.14), steel);
      leg.position.set(i < 2 ? -0.75 : 0.75, H / 2, i % 2 ? -0.75 : 0.75);
      tower.add(leg);
    }
    for (var y = 0.9; y < H; y += 0.9) {
      var bx = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.05, 0.05), steel); bx.position.set(0, y, 0.75); tower.add(bx);
      var bz = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 1.5), steel); bz.position.set(-0.75, y, 0); tower.add(bz);
      if (y % 1.8 < 0.1) {
        var diag = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.04, 0.04), steel);
        diag.position.set(0, y + 0.45, 0.75); diag.rotation.z = 0.68; tower.add(diag);
        var diag2 = diag.clone(); diag2.position.z = -0.75; diag2.rotation.z = -0.68; tower.add(diag2);
      }
    }
    var beacon = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff5a4a }));
    beacon.position.set(0, H + 0.15, 0); tower.add(beacon);
    var beaconLight = new THREE.PointLight(0xff5a4a, 0.6, 8); beaconLight.position.copy(beacon.position); tower.add(beaconLight);
    tower.position.set(-2.3, 0, 0.2);
    g.add(tower);
    var arm = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 0.1), steel);
    arm.position.set(-1.35, 5.4, 0.2); g.add(arm);

    /* Atlas-style stack */
    var stack = new THREE.Group();
    var core = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 5.4, 40), white);
    core.position.y = 0.55 + 2.7; stack.add(core);
    var band = new THREE.Mesh(new THREE.CylinderGeometry(0.63, 0.63, 0.22, 40), new THREE.MeshStandardMaterial({ color: 0x14181f, roughness: 0.5, metalness: 0.4 }));
    band.position.y = 0.55 + 4.3; stack.add(band);
    var cone = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.1, 40), white);
    cone.position.y = 0.55 + 5.4 + 0.55; stack.add(cone);
    /* interstage ring, stage seam, conduits, roll pattern, engines: the parts that stop it reading as a tube */
    var ringMat = new THREE.MeshStandardMaterial({ color: 0x10151c, roughness: 0.45, metalness: 0.6 });
    var interstage = new THREE.Mesh(new THREE.CylinderGeometry(0.625, 0.625, 0.5, 40), ringMat);
    interstage.position.y = 0.55 + 5.15; stack.add(interstage);
    var seam = new THREE.Mesh(new THREE.CylinderGeometry(0.622, 0.622, 0.05, 40), ringMat);
    seam.position.y = 0.55 + 2.4; stack.add(seam);
    for (var cn = 0; cn < 2; cn++) {
      var conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 4.9, 8), new THREE.MeshStandardMaterial({ color: 0xb9c2cc, roughness: 0.7, metalness: 0.2 }));
      conduit.position.set(Math.cos(cn * Math.PI + 0.9) * 0.625, 0.55 + 2.6, Math.sin(cn * Math.PI + 0.9) * 0.625); stack.add(conduit);
    }
    var flag = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.26, 0.01), new THREE.MeshStandardMaterial({ color: 0x1b3f7a, roughness: 0.8 }));
    flag.position.set(0, 0.55 + 3.6, 0.625); stack.add(flag);
    var flag2 = flag.clone(); flag2.position.set(0, 0.55 + 3.25, 0.625); flag2.scale.set(0.7, 0.55, 1); flag2.material = new THREE.MeshStandardMaterial({ color: 0xd8dee6, roughness: 0.8 }); stack.add(flag2);
    /* engine bells */
    var bellMat = new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.35, metalness: 0.85 });
    for (var eb = 0; eb < 5; eb++) {
      var ba = (eb / 5) * Math.PI * 2;
      var bell = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.2, 0.42, 16, 1, true), bellMat);
      bell.position.set(Math.cos(ba) * (eb === 0 ? 0 : 0.36), 0.36, Math.sin(ba) * (eb === 0 ? 0 : 0.36)); stack.add(bell);
    }
    for (var s2b = -1; s2b <= 1; s2b += 2) {
      var bbell = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 0.36, 16, 1, true), bellMat);
      bbell.position.set(s2b * 0.82, 0.4, 0); stack.add(bbell);
    }
    for (var s2 = -1; s2 <= 1; s2 += 2) {
      var booster = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 4.3, 28), white);
      booster.position.set(s2 * 0.86, 0.55 + 2.15, 0); stack.add(booster);
      var noseB = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.62, 24), white);
      noseB.position.set(s2 * 0.86, 0.55 + 4.3 + 0.31, 0); stack.add(noseB);
    }
    g.add(stack);

    var payload = new THREE.Group();
    payload.position.y = 0.55 + 5.4 + 1.15;
    stack.add(payload);

    /* fairing: two halves + an ogive nose, so the stack ends in a rocket nose */
    var fairing = new THREE.Group();
    fairing.position.y = 0.55 + 5.4 + 0.28;
    var fairWhite = new THREE.MeshStandardMaterial({ color: 0xe6ebf1, roughness: 0.42, metalness: 0.08 });
    var fairBase = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.74, 0.28, 40), ringMat);
    fairBase.position.y = 0.15; fairing.add(fairBase);
    var halves = [];
    for (var hh = 0; hh < 2; hh++) {
      var half = new THREE.Group();
      var shell = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 2.7, 24, 1, true, hh * Math.PI, Math.PI), fairWhite);
      shell.position.y = 1.35; half.add(shell);
      var nose = new THREE.Mesh(new THREE.SphereGeometry(0.7, 24, 16, hh * Math.PI, Math.PI, 0, Math.PI / 2), fairWhite);
      nose.position.y = 2.7; nose.scale.y = 1.9; half.add(nose);
      var stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.71, 0.71, 0.13, 24, 1, true, hh * Math.PI, Math.PI), ringMat);
      stripe.position.y = 0.62; half.add(stripe);
      half.position.x = hh === 0 ? 0 : 0;
      fairing.add(half); halves.push(half);
    }
    stack.add(fairing);

    /* floodlights with visible beams and a warm pool of light on the deck */
    for (var k = 0; k < 4; k++) {
      var ang = (k / 4) * Math.PI * 2 + 0.6;
      var px = Math.cos(ang) * 6.4, pz = Math.sin(ang) * 6.4;
      var post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 2.4, 10), steel);
      post.position.set(px, 1.2, pz); g.add(post);
      var head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.14), steel);
      head.position.set(px, 2.42, pz); head.lookAt(0, 3.4, 0); g.add(head);
      var lamp = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.14), new THREE.MeshBasicMaterial({ color: 0xfff1d0 }));
      lamp.position.copy(head.position); lamp.lookAt(0, 3.4, 0); lamp.translateZ(0.08); g.add(lamp);
      var pl = new THREE.PointLight(0xffe3b0, 0.65, 14); pl.position.set(px, 2.5, pz); g.add(pl);
      /* a thin, faint shaft so the lamp reads in the dark without fogging the shot */
      var beam = new THREE.Mesh(new THREE.ConeGeometry(0.42, 5.4, 20, 1, true), new THREE.MeshBasicMaterial({
        color: 0xffe0a8, map: beamGrad(), transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false
      }));
      beam.position.set(px * 0.7, 3.3, pz * 0.7);
      beam.lookAt(0, 3.2, 0); beam.rotateX(Math.PI / 2);
      g.add(beam);
    }

    var plume = new THREE.Group();
    var flame = new THREE.Mesh(new THREE.ConeGeometry(0.7, 3.4, 28, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffb257, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
    flame.position.y = -1.7; flame.rotation.x = Math.PI; plume.add(flame);
    var inner = new THREE.Mesh(new THREE.ConeGeometry(0.34, 2.1, 20, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xfff6e0, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
    inner.position.y = -1.05; inner.rotation.x = Math.PI; plume.add(inner);
    plume.position.y = 0.55; plume.visible = false;
    g.add(plume);
    var plumeLight = new THREE.PointLight(0xffb060, 0, 26); plumeLight.position.set(0, -1.2, 0); g.add(plumeLight);

    return { group: g, stack: stack, payload: payload, fairing: fairing, halves: halves, plume: plume, flame: flame, inner: inner, plumeLight: plumeLight, tower: tower };
  };

  /* ---------- Earth: real Blue Marble texture + clouds + atmosphere ---------- */
  SB.earth = function (radius, tex) {
    var g = new THREE.Group();
    var map = tex.map;
    if (THREE.sRGBEncoding !== undefined) map.encoding = THREE.sRGBEncoding;
    var globe = new THREE.Mesh(new THREE.SphereGeometry(radius, 64, 48), new THREE.MeshStandardMaterial({
      map: map, roughness: 0.86, metalness: 0.0,
      emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.62
    }));
    globe.rotation.y = -1.9;
    g.add(globe);
    if (tex.clouds) {
      var ct = tex.clouds;
      if (THREE.sRGBEncoding !== undefined) ct.encoding = THREE.sRGBEncoding;
      var clouds = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.012, 56, 40), new THREE.MeshStandardMaterial({
        map: ct, transparent: true, opacity: 0.6, roughness: 1, metalness: 0, depthWrite: false,
        emissive: 0xffffff, emissiveMap: ct, emissiveIntensity: 0.35
      }));
      clouds.rotation.y = -1.9; g.add(clouds);
      g.userData.clouds = clouds;
    }
    var atmo = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.045, 48, 32), new THREE.MeshBasicMaterial({
      color: 0x5ab0f0, transparent: true, opacity: 0.2, side: THREE.BackSide, depthWrite: false
    }));
    g.add(atmo);
    g.userData.globe = globe;
    return g;
  };

  /* ---------- TAGSAM arm: base, two booms, sample head ---------- */
  SB.arm = function () {
    var g = new THREE.Group();
    var metal = new THREE.MeshStandardMaterial({ color: 0xdfe6ee, roughness: 0.35, metalness: 0.7 });
    var dark = new THREE.MeshStandardMaterial({ color: 0x2b3440, roughness: 0.5, metalness: 0.6 });
    var gold = new THREE.MeshStandardMaterial({ color: 0xc79a4b, roughness: 0.32, metalness: 0.9 });

    var pivot = new THREE.Group(); g.add(pivot);
    var base = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.12, 20), dark);
    base.rotation.x = Math.PI / 2; pivot.add(base);
    var boom1 = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.62, 16), metal);
    boom1.position.set(0, -0.31, 0); pivot.add(boom1);
    var joint = new THREE.Mesh(new THREE.SphereGeometry(0.055, 18, 14), gold);
    joint.position.set(0, -0.62, 0); pivot.add(joint);
    var wrist = new THREE.Group(); wrist.position.set(0, -0.62, 0); pivot.add(wrist);
    var boom2 = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.5, 14), metal);
    boom2.position.set(0, -0.25, 0); wrist.add(boom2);
    var headG = new THREE.Group(); headG.position.set(0, -0.52, 0); wrist.add(headG);
    var head = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.16, 24), metal);
    headG.add(head);
    var ring = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.014, 10, 26), gold);
    ring.rotation.x = Math.PI / 2; ring.position.y = -0.08; headG.add(ring);
    var glow = new THREE.Mesh(new THREE.CircleGeometry(0.115, 24), new THREE.MeshBasicMaterial({ color: 0x4be3d3, transparent: true, opacity: 0.0, side: THREE.DoubleSide }));
    glow.rotation.x = -Math.PI / 2; glow.position.y = -0.085; headG.add(glow);

    g.userData = { pivot: pivot, wrist: wrist, head: headG, glow: glow, boom1: boom1, boom2: boom2 };
    return g;
  };

  /* ---------- flight hazards: a small body and a satellite ---------- */

  /* ---------- an enemy: a pilot inside a ship, not a floating target ---------- */
  SB.enemy = function () {
    /* built along +Z with the nose at +Z, which is the direction the player's
       camera looks from: the pilot faces him, the engines trail behind */
    var g = new THREE.Group();
    var hull = new THREE.MeshStandardMaterial({ color: 0x6e2b36, roughness: 0.55, metalness: 0.5, emissive: 0x2a0a10, emissiveIntensity: 0.35 });
    var trim = new THREE.MeshStandardMaterial({ color: 0xd8b46a, roughness: 0.3, metalness: 0.9 });
    var body = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.3, 0.8, 14), hull);
    body.rotation.x = Math.PI / 2; g.add(body);          /* narrow end at +Z */
    var nose = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.34, 14), hull);
    nose.rotation.x = Math.PI / 2; nose.position.z = 0.57; g.add(nose);
    for (var s2 = -1; s2 <= 1; s2 += 2) {
      var wing = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.05, 0.24), hull);
      wing.position.set(s2 * 0.4, -0.02, -0.12); wing.rotation.z = s2 * 0.16; g.add(wing);
      var tip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.04, 0.2), trim);
      tip.position.set(s2 * 0.72, s2 * -0.1, -0.12); g.add(tip);
    }
    /* canopy and the pilot behind it, on the side that faces the player */
    var glassMat = new THREE.MeshStandardMaterial({ color: 0x8fd8ff, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.32 });
    var canopy = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), glassMat);
    canopy.position.set(0, 0.13, 0.12); canopy.scale.set(1, 0.85, 1.2); g.add(canopy);
    var pilotMat = new THREE.MeshStandardMaterial({ color: 0x7ad6a0, roughness: 0.7, emissive: 0x1d5c3a, emissiveIntensity: 0.55 });
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), pilotMat);
    head.position.set(0, 0.19, 0.16); g.add(head);
    var eyeMat = new THREE.MeshBasicMaterial({ color: 0xffe06a });
    for (var e = -1; e <= 1; e += 2) {
      var eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), eyeMat);
      eye.position.set(e * 0.035, 0.2, 0.24); g.add(eye);
    }
    var engine = new THREE.Mesh(new THREE.CircleGeometry(0.09, 14), new THREE.MeshBasicMaterial({ color: 0xff7a4d }));
    engine.position.set(0, 0, -0.42); engine.rotation.y = Math.PI; g.add(engine);
    var warn = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.38, 24), new THREE.MeshBasicMaterial({ color: 0xff4d4d, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
    warn.position.set(0, 0, 0.1); g.add(warn);
    g.userData = { warn: warn, engine: engine, spin: new THREE.Vector3(0, 0.6, 0), pilot: head };
    return g;
  };


  /* ---------- the lab: the capsule on a bench, three instruments to read ---------- */
  SB.lab = function () {
    var g = new THREE.Group();
    var benchMat = new THREE.MeshStandardMaterial({ color: 0x1b2430, roughness: 0.75, metalness: 0.25 });
    var metal = new THREE.MeshStandardMaterial({ color: 0xcfd8e2, roughness: 0.3, metalness: 0.85 });
    var bench = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.16, 1.8), benchMat);
    bench.position.y = -0.9; g.add(bench);
    var back = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.6, 0.12), benchMat);
    back.position.set(0, 0.0, -1.0); g.add(back);

    /* the returned capsule, open, on the bench */
    var capsule = new THREE.Group();
    var body = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.34, 24), metal);
    capsule.add(body);
    var lid = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.06, 24), metal);
    lid.position.set(0.42, 0.2, 0); lid.rotation.z = 0.5; capsule.add(lid);
    var soil = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.05, 24), new THREE.MeshStandardMaterial({ color: 0x5a5148, roughness: 1 }));
    soil.position.y = 0.16; capsule.add(soil);
    capsule.position.set(-1.15, -0.66, 0.12);
    g.add(capsule);
    g.userData.capsule = capsule;

    /* three instruments, each a lit pad with its own colour */
    var defs = [
      { key: "carbon", color: 0x4be3d3, x: -0.82 },
      { key: "clay", color: 0x6fa8ff, x: 0 },
      { key: "phos", color: 0xffc46b, x: 0.82 }
    ];
    var pads = [];
    defs.forEach(function (d) {
      var pad = new THREE.Group();
      var ring = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.3, 30), new THREE.MeshBasicMaterial({ color: d.color, transparent: true, opacity: 0.75, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2; pad.add(ring);
      var plate = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.05, 24), new THREE.MeshStandardMaterial({ color: 0x243244, roughness: 0.5, metalness: 0.5, emissive: d.color, emissiveIntensity: 0.25 }));
      plate.position.y = -0.02; pad.add(plate);
      var column = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.5, 0.06), metal);
      column.position.set(0, 0.3, -0.22); pad.add(column);
      pad.position.set(d.x, -0.78, 0.25);
      pad.userData = { key: d.key, color: d.color, ring: ring, done: false };
      g.add(pad); pads.push(pad);
    });
    g.userData.pads = pads;
    return g;
  };

  SB.pickup = function (kind) {
    var g = new THREE.Group();
    var col = { bomb: 0xffb15a, laser: 0x4be3d3, oxygen: 0x9fe9ff, shield: 0xc9a0ff }[kind] || 0xffffff;
    var core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 0), new THREE.MeshStandardMaterial({
      color: col, roughness: 0.35, metalness: 0.5, emissive: col, emissiveIntensity: 0.85, flatShading: true
    }));
    g.add(core);
    var halo = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.3, 28), new THREE.MeshBasicMaterial({
      color: col, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    halo.rotation.x = -Math.PI / 2; g.add(halo);
    /* a small glyph so the kind reads without text */
    var glyphMat = new THREE.MeshBasicMaterial({ color: 0x061018 });
    if (kind === "bomb") {
      var ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.03, 8, 18), glyphMat);
      ring.rotation.x = Math.PI / 2; ring.position.z = 0.15; g.add(ring);
    } else if (kind === "laser") {
      var bar = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.16, 0.02), glyphMat);
      bar.position.z = 0.16; g.add(bar);
    } else if (kind === "oxygen") {
      var c1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.02), glyphMat); c1.position.z = 0.16; g.add(c1);
      var c2 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.02), glyphMat); c2.position.z = 0.16; g.add(c2);
    } else {
      var hex = new THREE.Mesh(new THREE.RingGeometry(0.07, 0.1, 6), glyphMat);
      hex.position.z = 0.16; g.add(hex);
    }
    g.userData = { core: core, halo: halo, kind: kind };
    return g;
  };

  SB.hazard = function (kind) {
    var g = new THREE.Group();
    if (kind === "rock") {
      var geo = new THREE.IcosahedronGeometry(1, 1);
      var p = geo.attributes.position, v = new THREE.Vector3();
      for (var i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        v.multiplyScalar(0.75 + T.fbm(v.x * 2.1 + 3, v.y * 2.1, v.z * 2.1, 3) * 0.6);
        p.setXYZ(i, v.x, v.y, v.z);
      }
      geo.computeVertexNormals();
      var m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x8a8175, roughness: 0.95, metalness: 0.02, flatShading: true }));
      g.add(m);
      g.userData.spin = new THREE.Vector3((Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 1.2);
    } else {
      var body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.7), new THREE.MeshStandardMaterial({ color: 0xc9a45c, roughness: 0.42, metalness: 0.85 }));
      g.add(body);
      var panelMat = new THREE.MeshStandardMaterial({ color: 0x1d3f7a, roughness: 0.3, metalness: 0.6, emissive: 0x0a1c3a, emissiveIntensity: 0.4 });
      for (var s = -1; s <= 1; s += 2) {
        var panel = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.02, 0.44), panelMat);
        panel.position.x = s * 0.72; g.add(panel);
      }
      var dish = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe6e9ee, roughness: 0.35, metalness: 0.5, side: THREE.DoubleSide }));
      dish.position.y = 0.3; dish.rotation.x = Math.PI; g.add(dish);
      g.userData.spin = new THREE.Vector3(0.2, 0.5, 0.1);
    }
    return g;
  };
})();
