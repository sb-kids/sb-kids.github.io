import * as THREE from '../vendor/three.module.js';
import { M, box, textPlane } from '../kit.js?v=decc9276';
import { glowSprite, clamp, lerp } from '../util.js?v=decc9276';
import { interact, tween, runTweens, light } from '../levels.js?v=decc9276';

/* =========================================================
   WORLD 1 — سور الشجر  (the hedge maze)
   dawn, clipped hedges, gravel, four trees carrying numbers, a stone screen
   that sets a sum, and three doors carrying the same mark three ways.
   ========================================================= */

function noiseTexture(base, spec, size = 128, rep = 6) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d');
  x.fillStyle = base;
  x.fillRect(0, 0, size, size);
  for (let i = 0; i < 2600; i++) {
    x.fillStyle = spec[i % spec.length];
    const r = 0.6 + Math.random() * 2.2;
    x.beginPath();
    x.arc(Math.random() * size, Math.random() * size, r, 0, Math.PI * 2);
    x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rep, rep);
  return t;
}

function skyTexture() {
  const c = document.createElement('canvas');
  c.width = 8; c.height = 256;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#f4cfa8');
  g.addColorStop(0.42, '#e8c49a');
  g.addColorStop(0.75, '#c9a887');
  g.addColorStop(1, '#8f7f6e');
  x.fillStyle = g; x.fillRect(0, 0, 8, 256);
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
}

function eyeTexture(variant) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 64;
  const x = c.getContext('2d');
  x.clearRect(0, 0, 128, 64);
  x.strokeStyle = '#e8dcc0';
  x.lineWidth = 3;
  x.beginPath();
  x.moveTo(6, 32);
  x.quadraticCurveTo(64, 4, 122, 32);
  x.quadraticCurveTo(64, 60, 6, 32);
  x.stroke();
  const r = variant === 'open' ? 15 : variant === 'true' ? 11 : 12;
  x.fillStyle = variant === 'painted' ? '#b9a882' : '#e8dcc0';
  x.beginPath(); x.arc(64, 32, r, 0, Math.PI * 2); x.fill();
  if (variant === 'true') { x.fillStyle = '#0f120c'; x.beginPath(); x.arc(64, 32, 4.5, 0, Math.PI * 2); x.fill(); }
  const t = new THREE.CanvasTexture(c);
  return t;
}


// a leaf card: one small alpha-cut plane, instanced along the hedge tops and faces
function leafTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  x.clearRect(0, 0, 64, 64);
  const g = x.createLinearGradient(0, 8, 0, 56);
  g.addColorStop(0, '#6f8048');
  g.addColorStop(0.55, '#4e6032');
  g.addColorStop(1, '#3a4a26');
  x.fillStyle = g;
  x.beginPath();
  x.moveTo(32, 4);
  x.quadraticCurveTo(60, 26, 32, 60);
  x.quadraticCurveTo(4, 26, 32, 4);
  x.fill();
  x.strokeStyle = 'rgba(30,40,20,0.5)';
  x.lineWidth = 1.5;
  x.beginPath(); x.moveTo(32, 8); x.lineTo(32, 56); x.stroke();
  return new THREE.CanvasTexture(c);
}

export function worldHedge(game) {
  const T = game.T;
  const lvl = { id: 'w1', tweens: [], interactables: [], colliders: [], group: new THREE.Group(), ambience: 'dawn' };
  const g = lvl.group;

  // ---- palette: olive hedge, warm sand, pale gold, stone grey
  const hedgeMat = new THREE.MeshStandardMaterial({
    map: noiseTexture('#4a5a32', ['#3d4c28', '#55663a', '#2f3d22', '#60704a'], 128, 4),
    roughness: 0.95, metalness: 0.0, color: 0x8f9d70
  });
  const hedgeTop = new THREE.MeshStandardMaterial({
    map: noiseTexture('#4c5c34', ['#41502a', '#57683e', '#374522'], 128, 3),
    color: 0x6d7c50, roughness: 0.98, metalness: 0.0
  });
  const gravelMat = new THREE.MeshStandardMaterial({
    map: noiseTexture('#9c8768', ['#8a775a', '#ab9576', '#7d6c52'], 128, 22),
    color: 0x8a7a62, roughness: 1.0, metalness: 0.0
  });
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0x3f5230, roughness: 0.96, metalness: 0.0, flatShading: true });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xa89c8a, roughness: 0.85, metalness: 0.0 });
  const polishedMat = new THREE.MeshStandardMaterial({ color: 0x8d8478, roughness: 0.22, metalness: 0.05 });
  const brassMat = M.metal(0xb08a4a, 0.35, 0.9, 1.0);
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6d543a, roughness: 0.8, metalness: 0.0 });

  // ---- sky and ground
  const sky = new THREE.Mesh(new THREE.SphereGeometry(90, 24, 16), new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide }));
  g.add(sky);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), gravelMat);
  ground.rotation.x = -Math.PI / 2;
  g.add(ground);

  // ---- dawn light: one fixed low direction, long shadows
  g.add(new THREE.HemisphereLight(0xf2d9b8, 0x4a4436, 0.75));
  const sun = light(0, 0xffd9a8, 11, 40, new THREE.Vector3(-14, 9, 16));
  g.add(sun);
  const fill = light(0, 0x9fb0c8, 8, 30, new THREE.Vector3(12, 6, -10));
  g.add(fill);

  lvl.bounds = { x1: -20, x2: 20, z1: -22, z2: 20 };
  lvl.fog = { color: 0xd9c3a6, density: 0.018 };
  lvl.spawn = { x: 0, z: 15, yaw: 0, pitch: -0.02 };

  // ---- hedge walls: a corridor, a crossing, four alcoves, then the courtyard
  const H = 2.2, TH = 0.7;
  const leafTex = leafTexture();
  const leafGeo = new THREE.PlaneGeometry(0.14, 0.14);
  const leafMat = new THREE.MeshStandardMaterial({
    map: leafTex, transparent: true, alphaTest: 0.45, side: THREE.DoubleSide,
    roughness: 0.95, metalness: 0.0, color: 0x8f9d70
  });
  const wall = (cx, cz, w, d) => {
    const m = box(w, H, d, hedgeMat);
    m.position.set(cx, H / 2, cz);
    g.add(m);
    const cap = box(w, 0.16, d, hedgeTop);
    cap.position.set(cx, H + 0.06, cz);
    g.add(cap);
    lvl.colliders.push({ x1: cx - w / 2, x2: cx + w / 2, z1: cz - d / 2, z2: cz + d / 2 });

  };
  // entry corridor
  wall(-2.2, 11.5, TH, 9);
  wall(2.2, 11.5, TH, 9);
  // crossing corridor east-west
  wall(-11, 7.4, 14, TH);
  wall(11, 7.4, 14, TH);
  wall(-11, 1.6, 14, TH);
  wall(11, 1.6, 14, TH);
  // side walls of the crossing
  wall(-18.2, 4.5, TH, 6.6);
  wall(18.2, 4.5, TH, 6.6);
  // the approach to the courtyard
  wall(-2.6, -2.4, TH, 9);
  wall(2.6, -2.4, TH, 9);
  // courtyard edge walls
  wall(-7.5, -8.2, 6, TH);
  wall(7.5, -8.2, 6, TH);
  wall(-11.4, -13, TH, 11);
  wall(11.4, -13, TH, 11);
  // the back wall the three doors stand in
  wall(0, -18.6, 23, TH);

  // ---- the four trees, each hiding its number a different way
  const tree = (x, z, scale = 1) => {
    const grp = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.34 * scale, 0.46 * scale, 4.2 * scale, 10), woodMat);
    trunk.position.y = 2.1 * scale;
    grp.add(trunk);
    // foliage, not boulders: flat-shaded clumps in varied greens, each one
    // turned and squashed differently so no two read as the same ball
    for (let i = 0; i < 6; i++) {
      const cm = canopyMat.clone();
      cm.color.offsetHSL((Math.random() - 0.5) * 0.02, 0, (Math.random() - 0.5) * 0.09);
      const r = (1.15 - i * 0.09) * scale;
      const canopy = new THREE.Mesh(new THREE.SphereGeometry(r, 7, 5), cm);
      const a = (i / 6) * Math.PI * 2 + Math.random();
      canopy.position.set(Math.cos(a) * 0.55 * scale, (3.5 + (i % 3) * 0.55) * scale, Math.sin(a) * 0.55 * scale);
      canopy.scale.set(1 + Math.random() * 0.35, 0.62 + Math.random() * 0.18, 1 + Math.random() * 0.35);
      canopy.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      grp.add(canopy);
    }
    grp.position.set(x, 0, z);
    g.add(grp);
    lvl.colliders.push({ x1: x - 0.55 * scale, x2: x + 0.55 * scale, z1: z - 0.55 * scale, z2: z + 0.55 * scale });
    return grp;
  };

  const plate = (text, w = 0.5, h = 0.3) => {
    const p = new THREE.Group();
    const back = box(w + 0.08, h + 0.08, 0.04, brassMat);
    p.add(back);
    const face = textPlane(text, { w: 256, h: 160, bg: '#b08a4a', color: '#1d1508', size: 84, pw: w, ph: h });
    face.position.z = 0.03;
    p.add(face);
    return p;
  };

  const numbers = [3, 8, 4, 9];
  const trees = [
    { x: -8.5, z: 4.5, face: 0, mode: 'front' },
    { x: 8.5, z: 4.5, face: Math.PI, mode: 'back' },
    { x: -8.5, z: -0.5, face: 0, mode: 'high' },
    { x: 8.5, z: -0.5, face: 0, mode: 'ground' }
  ];
  const collected = new Set();
  trees.forEach((t, i) => {
    tree(t.x, t.z);
    const n = numbers[i];
    const pl = plate(String(n));
    let py = 1.55;
    if (t.mode === 'back') { pl.position.set(t.x, 1.55, t.z - 0.5); pl.rotation.y = Math.PI; }
    else if (t.mode === 'high') { py = 3.4; pl.position.set(t.x, py, t.z + 0.5); }
    else if (t.mode === 'ground') { py = 0.12; pl.position.set(t.x + 0.7, py, t.z + 0.4); pl.rotation.x = -Math.PI / 2.4; }
    else { pl.position.set(t.x, py, t.z + 0.5); }
    if (t.mode !== 'back' && t.mode !== 'ground') pl.rotation.y = 0;
    g.add(pl);
    interact(lvl, pl, T('w1_read'), () => {
      if (collected.has(n)) return;
      collected.add(n);
      game.audio.click();
      game.say(T('w1_num') + ' ' + n, 1600);
    }, { id: 'n' + n });
  });

  // ---- the philosophy board at the head of the corridor
  // the sign is a gateway across the path, square to the walker: he meets it whole,
  // centred, at a size he can read without stepping up to it
  const boardW = 2.9, boardH = 1.05;
  for (const sx of [-1, 1]) {
    const post = box(0.12, 2.5, 0.12, woodMat);
    post.position.set(sx * (boardW / 2 - 0.1), 1.25, 10.6);
    g.add(post);
    lvl.colliders.push({ x1: sx * (boardW / 2 - 0.1) - 0.12, x2: sx * (boardW / 2 - 0.1) + 0.12, z1: 10.45, z2: 10.75 });
  }
  const boardBack = box(boardW + 0.14, boardH + 0.14, 0.08, woodMat);
  boardBack.position.set(0, 1.78, 10.62);
  g.add(boardBack);
  const board = textPlane(T('w1_board'), { w: 1024, h: 372, bg: '#efe4cf', color: '#2a2318', size: 96, pw: boardW, ph: boardH, grid: false });
  board.position.set(0, 1.78, 10.69);
  g.add(board);

  // ---- the courtyard floor: stone, with a polished apron in front of the doors
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(20, 6), polishedMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(0, 0.02, -15.2);
  g.add(apron);

  // ---- the stone screen
  const screenBody = box(2.0, 1.2, 0.18, stoneMat);
  screenBody.position.set(0, 1.1, -12.4);
  g.add(screenBody);
  const screenFace = textPlane(T('w1_screen0'), { w: 768, h: 432, bg: '#3a3630', color: '#f0e6d2', size: 46, pw: 1.84, ph: 1.04 });
  screenFace.position.set(0, 1.12, -12.3);
  g.add(screenFace);
  const screenLeg = box(0.5, 0.5, 0.5, stoneMat);
  screenLeg.position.set(0, 0.25, -12.4);
  g.add(screenLeg);
  lvl.colliders.push({ x1: -1.0, x2: 1.0, z1: -12.5, z2: -12.3 });

  let screenStage = 0;
  const setScreen = (text) => {
    const st = screenFace.userData.screen;
    if (st) st.redraw((x, w, h) => {
      x.fillStyle = '#3a3630'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#f0e6d2';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      const lines = String(text).split('\n');
      const size = lines.length > 2 ? 40 : 48;
      x.font = '600 ' + size + 'px Cairo, system-ui, sans-serif';
      const lh = size * 1.5;
      lines.forEach((ln, i) => x.fillText(ln, w / 2, h / 2 + (i - (lines.length - 1) / 2) * lh));
    });
  };
  interact(lvl, screenBody, T('w1_screen'), () => {
    if (screenStage === 0) { screenStage = 1; setScreen(T('w1_screen1')); game.audio.chime(); }
    else if (screenStage === 1) { screenStage = 2; setScreen(T('w1_screen2')); game.audio.chime(); }
  }, { id: 'screen' });

  // ---- the three doors: same build, one mark slot, three different eyes
  const variants = ['painted', 'open', 'true'];
  const shuffled = variants.slice().sort(() => Math.random() - 0.5);
  const doorX = [-5.2, 0, 5.2];
  const doors = [];
  doorX.forEach((x, i) => {
    const grp = new THREE.Group();
    const frame = box(1.9, 2.9, 0.3, M.metal(0x8f8776, 0.7, 0.35, 0.5));
    frame.position.set(x, 1.45, -18.4);
    g.add(frame);
    const leaf = box(1.5, 2.6, 0.12, woodMat);
    leaf.position.set(x, 1.3, -18.2);
    g.add(leaf);
    // threshold light strip: off until the choice is confirmed
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 0.05), M.emissive(0xffd9a0, 0.0));
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(x, 0.015, -17.9);
    g.add(strip);
    // handle
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.26, 10), brassMat);
    handle.rotation.z = Math.PI / 2;
    handle.position.set(x + 0.52, 1.1, -18.1);
    g.add(handle);
    // the mark slot: 5x5cm on the leaf at eye height
    const variant = shuffled[i];
    const markMat = new THREE.MeshBasicMaterial({ map: eyeTexture(variant), transparent: true });
    const mark = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.17), markMat);
    mark.position.set(x, 1.62, -18.13);
    g.add(mark);
    // its reflection on the polished apron, if it has one
    let refl = null;
    if (variant !== 'open') {
      const rm = new THREE.MeshBasicMaterial({ map: eyeTexture(variant), transparent: true, opacity: 0.5 });
      refl = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.2), rm);
      refl.rotation.x = -Math.PI / 2;
      refl.rotation.z = variant === 'true' ? Math.PI : 0;
      refl.position.set(x, 0.03, -16.4);
      g.add(refl);
    }
    doors.push({ x, variant, leaf, strip, mark });
    interact(lvl, leaf, T('w1_open'), () => {
      if (lvl._done) return;
      if (variant === 'true') {
        lvl._done = true;
        game.audio.door();
        strip.material.emissiveIntensity = 2.2;
        tween(lvl, 1.4, k => { leaf.position.z = -18.2 - k * 1.4; });
        game.choose('w1', 'eye', { label: T('w1_eye') });
        setTimeout(() => game.goto('l1', { variant: 'hedge' }), 1600);
      } else {
        // a wrong door: it opens on a blocked hedge and he walks back in
        game.audio.buzz();
        game.flash('#c9a887', 120);
        tween(lvl, 0.6, k => { leaf.position.z = -18.2 - Math.sin(k * Math.PI) * 0.35; });
        setTimeout(() => { game.engine.pos.z = 14; game.engine.pos.x = 0; game.engine.vel.set(0, 0); }, 700);
      }
    }, { id: 'd' + i });
  });

  lvl.debugState = () => ({
    answer: 'd' + doors.findIndex(d => d.variant === 'true'),
    collected: Array.from(collected),
    screenStage,
    done: !!lvl._done
  });
  lvl.onEnter = () => {
    game.fadeFromBlack(1400);
    game.setLevelTitle(T('w1_name'), 1);
    setScreen(T('w1_screen0'));
  };
  lvl.update = (dt) => runTweens(lvl, dt);
  return lvl;
}
