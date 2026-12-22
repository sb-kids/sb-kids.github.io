import * as THREE from './vendor/three.module.js?v=760d3354';
import {
  M, box, makeRoom, ceilingPanel, dustField, textPlane, makeDoor,
  makeConsole, makeCrate, makePipe
} from './kit.js?v=760d3354';
import { glowSprite, clamp, lerp, lightPoolTexture } from './util.js?v=760d3354';
import { CONFIG } from './config.js?v=760d3354';
import { interact, tween, runTweens, setScreen, light } from './levels.js?v=760d3354';
import { modelProp } from './models.js?v=760d3354';

/* =========================================================
   THE THREE OPENING ROOMS
   1 shapes  - the room states a rule, the doors carry shapes
   2 mirror  - the reflection is out of date
   3 dark    - the room is only lit while he stands still
   ========================================================= */

/* ---------- shared: shape plates, contact shadows, room dressing ---------- */
function shapeGeo(kind, s = 0.3) {
  const sh = new THREE.Shape();
  if (kind === 'square') {
    sh.moveTo(-s, -s); sh.lineTo(s, -s); sh.lineTo(s, s); sh.lineTo(-s, s); sh.closePath();
  } else if (kind === 'triangle') {
    sh.moveTo(0, s * 1.15); sh.lineTo(s, -s * 0.85); sh.lineTo(-s, -s * 0.85); sh.closePath();
  } else if (kind === 'circle') {
    sh.absarc(0, 0, s, 0, Math.PI * 2, false);
  } else if (kind === 'cross') {
    const a = s * 0.36;
    sh.moveTo(-a, -s); sh.lineTo(a, -s); sh.lineTo(a, -a); sh.lineTo(s, -a);
    sh.lineTo(s, a); sh.lineTo(a, a); sh.lineTo(a, s); sh.lineTo(-a, s);
    sh.lineTo(-a, a); sh.lineTo(-s, a); sh.lineTo(-s, -a); sh.lineTo(-a, -a);
    sh.closePath();
  } else if (kind === 'hexagon') {
    for (let i = 0; i < 6; i++) {
      const ang = Math.PI / 2 + i * Math.PI / 3;
      const x = Math.cos(ang) * s, y = Math.sin(ang) * s;
      if (i) sh.lineTo(x, y); else sh.moveTo(x, y);
    }
    sh.closePath();
  } else {
    const R = s * 1.15, r = s * 0.5;
    for (let i = 0; i < 10; i++) {
      const ang = Math.PI / 2 + i * Math.PI / 5;
      const rad = i % 2 ? r : R;
      const x = Math.cos(ang) * rad, y = Math.sin(ang) * rad;
      if (i) sh.lineTo(x, y); else sh.moveTo(x, y);
    }
    sh.closePath();
  }
  return new THREE.ExtrudeGeometry(sh, {
    depth: 0.05, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012,
    bevelSegments: 1, curveSegments: 20
  });
}

// one plate, one light, one size. every option carries exactly this, or the
// graphics have told the player which door to pick.
function shapePlate(kind, s = 0.3) {
  const g = new THREE.Group();
  const back = new THREE.Mesh(new THREE.BoxGeometry(s * 2.9, s * 2.9, 0.05), M.metal(0x101a2a, 0.7, 0.5, 0.5));
  g.add(back);
  // the silhouette is emissive so the same shape reads identically at a metre and
  // at five, on the rule plate and on a door
  const mesh = new THREE.Mesh(shapeGeo(kind, s), M.emissive(0xeaf4ff, 2.4));
  mesh.position.z = 0.03;
  g.add(mesh);
  const gl = glowSprite(0x8fc4ff, s * 3.4, 0.26);
  gl.position.z = 0.06;
  g.add(gl);
  g.userData.plate = mesh;
  g.userData.glow = gl;
  return g;
}

function shadowDecal(w, d, op = 0.5) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 3, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,' + op + ')');
  g.addColorStop(0.5, 'rgba(0,0,0,' + (op * 0.5) + ')');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: 1 })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.008;
  m.renderOrder = 1;
  return m;
}

// a prop that sits on the floor instead of hovering above it
function seated(lvl, mesh, x, z, w, d, op) {
  mesh.position.x = x; mesh.position.z = z;
  lvl.group.add(mesh);
  const sh = shadowDecal(w, d, op === undefined ? 0.5 : op);
  sh.position.x = x; sh.position.z = z;
  lvl.group.add(sh);
  return mesh;
}

function dressRoom(lvl, o) {
  // ceiling structure, so the ceiling is not one flat plane
  const beams = o.beams === undefined ? 3 : o.beams;
  for (let i = 0; i < beams; i++) {
    const z = lerp(o.z1 + 1.5, o.z2 - 1.5, beams === 1 ? 0.5 : i / (beams - 1));
    const b = box(o.w, 0.14, 0.22, M.metal(0x1b2740, 0.7, 0.6, 0.6));
    b.position.set(0, o.h - 0.12, z);
    lvl.group.add(b);
  }
  // wall conduit runs at two heights, breaking the tile repeat
  for (const side of [-1, 1]) {
    const p = makePipe(0.045, o.d - 0.8, 'z', 0x22304a);
    p.position.set(side * (o.w / 2 - 0.12), 2.72, 0);
    lvl.group.add(p);
    const p2 = makePipe(0.028, o.d - 1.6, 'z', 0x1b2740);
    p2.position.set(side * (o.w / 2 - 0.2), 0.34, 0);
    lvl.group.add(p2);
  }
  // floor trench
  const trench = new THREE.Mesh(
    new THREE.PlaneGeometry(0.34, o.d - 2.4),
    new THREE.MeshStandardMaterial({ color: 0x05080f, roughness: 0.9, metalness: 0.2 })
  );
  trench.rotation.x = -Math.PI / 2;
  trench.position.set(o.trenchX || 0, 0.004, 0);
  lvl.group.add(trench);
}

function keyLighting(lvl, o) {
  // one key direction from the spawn side, so the far wall falls away
  const key = light(0, o.keyColor || 0x9dc4ff, o.keyInt || 26, o.keyDist || 18, new THREE.Vector3(o.keyX, o.keyY || 3.4, o.keyZ));
  lvl.group.add(key);
  const fill = light(0, 0x3f6699, 19, 22, new THREE.Vector3(-o.keyX * 0.7, 2.2, o.keyZ - 5));
  lvl.group.add(fill);
  const amb = new THREE.AmbientLight(0x25384f, 3.5);
  lvl.group.add(amb);
  // a soft wash on every wall, so no side of a room is a black void: the wall
  // panels are metal and take almost no diffuse light, so a light alone leaves
  // them black. Each card is a gradient, which reads as light from the ceiling.
  const halfW = (o.w || 10) / 2, halfD = (o.d || 12) / 2;
  for (const s of [-1, 1]) {
    lvl.group.add(light(0, 0x7ba0cb, o.washInt || 12, 14, new THREE.Vector3(s * (halfW - 1.2), 2.1, o.keyZ - 2.0)));
  }
  const washCard = (x, z, ry, len) => {
    const card = new THREE.Mesh(
      new THREE.PlaneGeometry(len * 0.92, o.h * 0.9),
      new THREE.MeshBasicMaterial({ map: lightPoolTexture(), color: 0x7396c4, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: o.washOpacity === undefined ? 0.55 : o.washOpacity, toneMapped: false })
    );
    card.position.set(x, o.h * 0.52, z);
    card.rotation.y = ry;
    lvl.group.add(card);
  };
  washCard(0, -halfD + 0.05, 0, o.w);
  washCard(0, halfD - 0.05, Math.PI, o.w);
  washCard(-halfW + 0.05, 0, Math.PI / 2, o.d);
  washCard(halfW - 0.05, 0, -Math.PI / 2, o.d);
  const p = ceilingPanel(o.keyX * 0.5, o.keyZ, 1.7, 0.6, o.h - 0.06, 0xd8ecff, 0.95);
  lvl.group.add(p);
  const p2 = ceilingPanel(-o.keyX * 0.5, o.keyZ - 6.4, 1.7, 0.6, o.h - 0.06, 0xc8dcf5, 0.7);
  lvl.group.add(p2);
  lvl.group.add(light(0, 0x8fb0d8, 10, 14, new THREE.Vector3(0, o.h - 0.5, o.keyZ - 6.4)));
}

function thePod(lvl, x, z) {
  const g = new THREE.Group();
  const bodyMat = M.metal(0x2c3d58, 0.6, 0.62, 0.55);
  const trimMat = M.metal(0x1a2740, 0.7, 0.7, 0.5);
  const base = box(1.34, 0.34, 2.5, bodyMat);
  base.position.y = 0.17;
  g.add(base);
  const lip = box(1.42, 0.08, 2.58, trimMat);
  lip.position.y = 0.36;
  g.add(lip);
  const pad = box(1.08, 0.13, 2.16, M.metal(0x121c2c, 0.85, 0.3, 0.4));
  pad.position.y = 0.46;
  g.add(pad);
  const head = box(1.34, 0.86, 0.1, trimMat);
  head.position.set(0, 0.78, -1.22);
  g.add(head);
  const strip = box(0.5, 0.02, 0.02, M.emissive(0x5ce6d6, 1.1));
  strip.position.set(0, 1.06, -1.16);
  g.add(strip);
  for (const s of [-1, 1]) {
    const rail = box(0.07, 0.26, 2.5, trimMat);
    rail.position.set(s * 0.7, 0.5, 0);
    g.add(rail);
  }
  const sh = shadowDecal(2.1, 3.2, 0.62);
  sh.position.set(0, 0.01, 0);
  g.add(sh);
  g.position.set(x, 0, z);
  lvl.group.add(g);
  // the real model arrives over the top of the placeholder
  modelProp(lvl.group, 'assets/models/vintage_day_bed/model.gltf', {
    x, z, ry: Math.PI, w: 1.5, h: 1.0, d: 2.7,
    onReady: () => { g.visible = false; }
  });
  lvl.colliders.push({ x1: x - 0.75, x2: x + 0.75, z1: z - 1.3, z2: z + 1.3 });
  return g;
}

/* ---------- shared: a door that carries a shape ---------- */
function shapeDoor(lvl, x, z, ry, kind) {
  const d = makeDoor({ w: 1.5, h: 2.45, glow: 0x5a7ba8, led: 0x5a7ba8 });
  d.position.set(x, 0, z);
  d.rotation.y = ry;
  lvl.group.add(d);
  // a lit lintel over every door: the same strip on all three, so it marks the
  // doorway without telling the player which one is right
  const lintel = box(1.5 + 0.54, 0.05, 0.07, M.emissive(0xcfe6ff, 0.85));
  lintel.position.set(x + Math.sin(ry) * 0.07, 2.45 + 0.3, z + Math.cos(ry) * 0.07);
  lintel.rotation.y = ry;
  lvl.group.add(lintel);
  const plate = shapePlate(kind, 0.34);
  plate.position.set(x + Math.sin(ry) * 0.03, 1.62, z + Math.cos(ry) * 0.03);
  plate.rotation.y = ry;
  lvl.group.add(plate);
  const sh = shadowDecal(2.0, 1.0, 0.5);
  sh.position.set(x, 0.01, z + 0.42 * Math.cos(ry));
  lvl.group.add(sh);
  return { door: d, plate, kind, id: kind };
}

/* ---------- shared: death and the visible re-deal ---------- */
function wrongDoor(game, levelId, hazardPos) {
  game.engine.setInputEnabled(false);
  game.audio.sparks();
  game.flash('#ff4a2a', 240);
  game.engine.shake(0.09, 0.35);
  // the hazard is readable for a beat before it takes him
  const g = glowSprite(0xff5a2a, 3.2, 0.0);
  g.position.copy(hazardPos);
  game.current.group.add(g);
  const t0 = performance.now();
  const grow = () => {
    const k = Math.min(1, (performance.now() - t0) / 380);
    g.material.opacity = k * 0.85;
    if (k < 1) requestAnimationFrame(grow);
    else {
      game.flash('#000000', 90);
      setTimeout(() => game.goto(levelId, { variant: 'redeal', redeal: true }), 140);
    }
  };
  requestAnimationFrame(grow);
}

/* =========================================================
   LEVEL 1 — THE RULE
   ========================================================= */
export function levelShapes(game) {
  const T = game.T;
  const W = 10, D = 13, H = 3.6;
  const lvl = { id: 'l1', tweens: [], interactables: [], colliders: [], group: new THREE.Group(), ambience: 'room' };
  const R = makeRoom({ w: W, d: D, h: H, wall: '#0e1a2c', floor: '#080e18', trim: 0x2f5f96, floorRough: 0.42 });
  lvl.group.add(R.group);
  lvl.bounds = { x1: -W / 2, x2: W / 2, z1: -D / 2, z2: D / 2 };
  lvl.spawn = { x: 0.4, z: 4.9, yaw: 0.04, pitch: -0.04 };
  lvl.fog = { color: 0x05090f, density: 0.045 };

  keyLighting(lvl, { h: H, w: W, d: D, keyX: -2.6, keyZ: 3.4, keyInt: 13, keyDist: 17 });
  dressRoom(lvl, { w: W, d: D, h: H, z1: -D / 2, z2: D / 2, beams: 4, trenchX: 2.6 });

  // he wakes in the pod, and it sits on the floor now
  thePod(lvl, 0.4, 5.6);

  // scale: a bench, crates, a console against the side wall
  const bench = box(0.62, 0.14, 2.2, M.metal(0x2a3a52, 0.6, 0.6, 0.6));
  bench.position.y = 0.86;
  lvl.group.add(bench);
  for (const dz of [-0.9, 0.9]) {
    const leg = box(0.1, 0.8, 0.1, M.metal(0x1d2a40, 0.7, 0.7, 0.5));
    leg.position.set(-4.2, 0.4, dz + 1.6);
    lvl.group.add(leg);
  }
  bench.position.set(-4.2, 0.86, 1.6);
  const benchFb = new THREE.Group();
  benchFb.position.y = 0.86;
  modelProp(lvl.group, 'assets/models/painted_wooden_bench/model.gltf', {
    x: -4.2, z: 1.6, ry: Math.PI / 2, w: 2.2, h: 0.95, d: 0.7,
    fallback: benchFb
  });
  lvl.group.add(shadowDecal(1.2, 2.6, 0.5).translateX(-4.2).translateZ(1.6));
  lvl.colliders.push({ x1: -4.55, x2: -3.85, z1: 0.4, z2: 2.8 });

  const crate1 = makeCrate(0.72); crate1.position.y = 0.36;
  modelProp(lvl.group, 'assets/models/wooden_crate_01/model.gltf', {
    x: 3.7, z: 2.2, ry: 0.4, w: 0.86, h: 0.82, d: 0.86, fallback: crate1
  });
  lvl.group.add(shadowDecal(1.2, 1.2, 0.55).translateX(3.7).translateZ(2.2));
  lvl.colliders.push({ x1: 3.3, x2: 4.1, z1: 1.8, z2: 2.6 });
  const crate2 = makeCrate(0.5); crate2.position.y = 0.25;
  modelProp(lvl.group, 'assets/models/wooden_crate_01/model.gltf', {
    x: 4.1, z: -0.4, ry: 1.1, w: 0.62, h: 0.58, d: 0.62, fallback: crate2
  });
  lvl.group.add(shadowDecal(0.9, 0.9, 0.5).translateX(4.1).translateZ(-0.4));

  // ---- the three doors, identical but for the shape
  const defs = [
    { id: 'square', kind: 'square', x: -2.9 },
    { id: 'triangle', kind: 'triangle', x: 0 },
    { id: 'circle', kind: 'circle', x: 2.9 }
  ];
  const doors = defs.map(d => shapeDoor(lvl, d.x, -D / 2 + 0.06, 0, d.kind));
  lvl.colliders.push({ x1: -W / 2, x2: W / 2, z1: -D / 2 - 1, z2: -D / 2 + 0.12 });

  // ---- the rule, on a plinth he has to walk to and press
  const plinth = box(0.7, 1.0, 0.7, M.metal(0x1b2740, 0.65, 0.6, 0.55));
  plinth.position.set(-2.6, 0.5, -1.2);
  lvl.group.add(plinth);
  lvl.group.add(shadowDecal(1.3, 1.3, 0.55).translateX(-2.6).translateZ(-1.2));
  lvl.colliders.push({ x1: -2.95, x2: -2.25, z1: -1.55, z2: -0.85 });
  const rulePlate = shapePlate('triangle', 0.26);
  rulePlate.position.set(-2.6, 1.28, -1.2);
  rulePlate.rotation.x = -0.5;
  rulePlate.userData.glow.material.opacity = 0.05;
  lvl.group.add(rulePlate);
  const plinthGlow = glowSprite(0x5ce6d6, 1.6, 0.0);
  plinthGlow.position.set(-2.6, 1.3, -1.15);
  lvl.group.add(plinthGlow);

  let solved = false, chosen = false, phase = 'idle';

  const armDoors = () => {
    doors.forEach((d, i) => {
      d.plate.userData.glow.material.opacity = 0.16;
      d.plate.scale.setScalar(1);
    });
  };
  armDoors();


  const ruleRef = interact(lvl, rulePlate, T('act_read'), () => {
    if (solved) return;
    solved = true;
    game.audio.chime();
    rulePlate.userData.glow.material.opacity = 0.5;
    plinthGlow.material.opacity = 0.55;
    // the doors arm in front of him, one plate at a time
    doors.forEach((d, i) => {
      setTimeout(() => {
        d.plate.userData.glow.material.opacity = 0.42;
        game.audio.click();
      }, 160 * i);
    });
  }, { id: 'rule' });

  doors.forEach((d, i) => {
    interact(lvl, d.door, T('act_door'), () => {
      if (chosen || !solved) {
        if (!solved) { game.flash('#ff5a3c', 150); game.audio.buzz(); }
        return;
      }
      if (d.kind === 'triangle') {
        chosen = true;
        game.audio.door();
        game.choose('l1', d.id, { label: d.kind });
        d.door.userData.open(1);
        setTimeout(() => game.goto('l2', { variant: 'mirror' }), 1200);
      } else {
        // no hazard on the first level: the room refuses
        game.flash('#ff5a3c', 170);
        game.audio.buzz();
        game.engine.shake(0.04, 0.25);
      }
    }, { id: d.kind });
  });

  lvl.debugState = () => ({ phase, solved, chosen });
  lvl.onEnter = () => {
    game.fadeFromBlack(1100);
    game.setLevelTitle('', 1);
    game.engine.eyeTarget = 0.9;
    setTimeout(() => { game.engine.eyeTarget = CONFIG.EYE_HEIGHT; }, 900);
  };
  lvl.update = (dt) => runTweens(lvl, dt);
  return lvl;
}

/* =========================================================
   LEVEL 2 — THE MIRROR THAT IS OUT OF DATE
   ========================================================= */
export function levelMirror(game) {
  const T = game.T;
  const W = 11, D = 12, H = 3.5;
  const lvl = { id: 'l2', tweens: [], interactables: [], colliders: [], group: new THREE.Group(), ambience: 'room' };
  const R = makeRoom({ w: W, d: D, h: H, wall: '#101a2a', floor: '#080d16', trim: 0x3a6ea8, floorRough: 0.42 });
  lvl.group.add(R.group);
  lvl.bounds = { x1: -W / 2, x2: W / 2, z1: -D / 2, z2: D / 2 };
  lvl.spawn = { x: 0, z: -3.6, yaw: 2.5, pitch: -0.02 };
  lvl.fog = { color: 0x05090f, density: 0.04 };

  keyLighting(lvl, { h: H, w: W, d: D, keyX: 2.4, keyZ: -3.0, keyInt: 12, keyDist: 16 });
  dressRoom(lvl, { w: W, d: D, h: H, z1: -D / 2, z2: D / 2, beams: 3, trenchX: -2.2 });

  // the real door is behind him, on the wall he spawns facing away from
  const realDoor = shapeDoor(lvl, 0, D / 2 - 0.06, Math.PI, 'circle');
  realDoor.door.userData.open(0);
  lvl.colliders.push({ x1: -W / 2, x2: W / 2, z1: D / 2 - 0.12, z2: D / 2 + 1 });

  // the mirror: a dark glass plane, and behind it a copy of the room as it was
  // the mirror is a box: glass in front, a copy of the room behind it
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6, 2.6),
    new THREE.MeshStandardMaterial({
      color: 0x070d16, roughness: 0.14, metalness: 0.9, envMapIntensity: 2.4,
      transparent: true, opacity: 0.4
    })
  );
  glass.position.set(-W / 2 + 0.34, 1.6, -1.2);
  glass.rotation.y = Math.PI / 2;
  lvl.group.add(glass);
  const sheen = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6, 2.6),
    new THREE.MeshBasicMaterial({ color: 0x9dc4ff, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  sheen.position.set(-W / 2 + 0.35, 1.6, -1.2);
  sheen.rotation.y = Math.PI / 2;
  lvl.group.add(sheen);
  const frameMat = M.metal(0xb0ccec, 0.28, 0.9, 1.35);
  const top = box(0.16, 0.14, 4.94, frameMat); top.position.set(-W / 2 + 0.34, 2.93, -1.2); lvl.group.add(top);
  const bot = box(0.16, 0.14, 4.94, frameMat); bot.position.set(-W / 2 + 0.34, 0.27, -1.2); lvl.group.add(bot);
  const lft = box(0.16, 2.8, 0.14, frameMat); lft.position.set(-W / 2 + 0.34, 1.6, -3.63); lvl.group.add(lft);
  const rgt = box(0.16, 2.8, 0.14, frameMat); rgt.position.set(-W / 2 + 0.34, 1.6, 1.23); lvl.group.add(rgt);
  // an inner lit rim, so the glass reads as a framed surface from across the room
  const rimMat = M.emissive(0x9fd8ff, 0.9);
  const rimT = box(0.05, 0.05, 4.6, rimMat); rimT.position.set(-W / 2 + 0.3, 2.86, -1.2); lvl.group.add(rimT);
  const rimB = box(0.05, 0.05, 4.6, rimMat); rimB.position.set(-W / 2 + 0.3, 0.34, -1.2); lvl.group.add(rimB);
  const rimL = box(0.05, 2.56, 0.05, rimMat); rimL.position.set(-W / 2 + 0.3, 1.6, -3.5); lvl.group.add(rimL);
  const rimR = box(0.05, 2.56, 0.05, rimMat); rimR.position.set(-W / 2 + 0.3, 1.6, 1.1); lvl.group.add(rimR);

  // what the mirror shows: a door in the side wall that does not exist, lit
  const ghost = shapeDoor(lvl, -W / 2 + 0.1, -1.2, Math.PI / 2, 'star');
  ghost.door.scale.setScalar(0.96);
  ghost.plate.userData.glow.material.opacity = 0.4;
  const ghostLight = glowSprite(0x8fd0ff, 2.4, 0.3);
  ghostLight.position.set(-W / 2 + 0.2, 1.5, -1.2);
  lvl.group.add(ghostLight);

  // the out-of-date cue: the mirror shows a crate in the middle of the room.
  // the crate is not there any more, and what it was covering is.
  const socket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.34, 0.34, 0.06, 20),
    M.metal(0x22304a, 0.6, 0.7, 0.6)
  );
  socket.position.set(-1.4, 0.03, 0.6);
  lvl.group.add(socket);
  const button = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.2, 0.1, 18),
    M.emissive(0x5ce6d6, 0.35)
  );
  button.position.set(-1.4, 0.08, 0.6);
  lvl.group.add(button);
  const ghostCrate = makeCrate(0.72);
  ghostCrate.position.set(-1.4, 0.36, 0.6);
  ghostCrate.material = M.metal(0x2a3a52, 0.6, 0.6, 0.5);
  ghostCrate.traverse(o => { if (o.isMesh) o.material = M.metal(0x2a3a52, 0.6, 0.6, 0.5); });
  ghostCrate.visible = true;
  ghostCrate.scale.setScalar(0.001);
  lvl.group.add(ghostCrate);

  // the moved crate, off to the side
  const crate3 = makeCrate(0.72); crate3.position.y = 0.36;
  modelProp(lvl.group, 'assets/models/wooden_crate_01/model.gltf', {
    x: 3.9, z: 1.4, ry: 0.9, w: 0.86, h: 0.82, d: 0.86, fallback: crate3
  });
  lvl.group.add(shadowDecal(1.3, 1.3, 0.6).translateX(3.9).translateZ(1.4));
  lvl.colliders.push({ x1: 3.45, x2: 4.35, z1: 0.95, z2: 1.85 });

  let opened = false, chosen = false;

  const doorRef = interact(lvl, realDoor.door, T('act_door'), () => {
    if (chosen) return;
    if (!opened) {
      game.flash('#ff5a3c', 150);
      game.audio.buzz();
      game.engine.shake(0.04, 0.22);
      return;
    }
    chosen = true;
    game.audio.door();
    game.choose('l2', 'mirror', { label: T('act_door') });
    realDoor.door.userData.open(1);
    setTimeout(() => game.goto('l3', { variant: 'dark' }), 1200);
  }, { id: 'realdoor' });

  const btnRef = interact(lvl, button, T('act_press'), () => {
    if (opened) return;
    opened = true;
    game.audio.chime();
    button.material = M.emissive(0x9dffd0, 1.6);
    realDoor.door.userData.open(0.35);
    game.engine.shake(0.03, 0.2);
  }, { id: 'floorbutton' });

  // the ghost door is a decoy: pressing it does nothing but refuse
  interact(lvl, ghost.door, T('act_door'), () => {
    game.flash('#ff5a3c', 150);
    game.audio.buzz();
    ghostLight.material.opacity = 0.5;
  }, { id: 'ghostdoor' });

  lvl.debugState = () => ({ opened, chosen });
  lvl.onEnter = () => {
    game.fadeFromBlack(1100);
    game.setLevelTitle('', 2);
    // the room re-arms in front of him: the mirror lights, the ghost arrives
    ghostCrate.scale.setScalar(0.001);
    tween(lvl, 0.9, k => {
      ghostLight.material.opacity = 0.06 + k * 0.26;
      ghost.plate.userData.glow.material.opacity = 0.08 + k * 0.32;
    });
  };
  lvl.update = (dt) => runTweens(lvl, dt);
  return lvl;
}

/* =========================================================
   LEVEL 3 — THE ROOM THAT IS ONLY LIT WHILE HE STANDS STILL
   ========================================================= */
export function levelDark(game) {
  const T = game.T;
  const W = 12, D = 13, H = 3.5;
  const lvl = { id: 'l3', tweens: [], interactables: [], colliders: [], group: new THREE.Group(), ambience: 'room' };
  const R = makeRoom({ w: W, d: D, h: H, wall: '#0b1524', floor: '#070b14', trim: 0x2a5580 });
  lvl.group.add(R.group);
  lvl.bounds = { x1: -W / 2, x2: W / 2, z1: -D / 2, z2: D / 2 };
  lvl.spawn = { x: 0, z: 5.2, yaw: 0, pitch: -0.03 };
  lvl.fog = { color: 0x03060c, density: 0.05 };

  const key = light(0, 0xa8c6ff, 30, 20, new THREE.Vector3(0, 3.1, 3.2));
  lvl.group.add(key);
  const rim = light(0, 0x35558a, 14, 18, new THREE.Vector3(0, 2.6, -5));
  lvl.group.add(rim);
  const amb = new THREE.AmbientLight(0x18283f, 2.2);
  lvl.group.add(amb);
  const panels = [
    ceilingPanel(0, 0.6, 1.8, 0.6, H - 0.06, 0xd8ecff, 1.0),
    ceilingPanel(0, -1.4, 1.8, 0.6, H - 0.06, 0xd8ecff, 0.7)
  ];
  lvl.group.add(panels[0], panels[1]);
  dressRoom(lvl, { w: W, d: D, h: H, z1: -D / 2, z2: D / 2, beams: 4, trenchX: 3.2 });

  const crate4 = makeCrate(0.8); crate4.position.y = 0.4;
  modelProp(lvl.group, 'assets/models/wooden_crate_01/model.gltf', {
    x: -4.2, z: 1.2, ry: 0.2, w: 0.95, h: 0.9, d: 0.95, fallback: crate4
  });
  lvl.group.add(shadowDecal(1.4, 1.4, 0.55).translateX(-4.2).translateZ(1.2));
  lvl.colliders.push({ x1: -4.7, x2: -3.7, z1: 0.7, z2: 1.7 });
  const crate5 = makeCrate(0.6); crate5.position.y = 0.3;
  modelProp(lvl.group, 'assets/models/wooden_crate_01/model.gltf', {
    x: 4.3, z: 2.4, ry: 2.2, w: 0.72, h: 0.68, d: 0.72, fallback: crate5
  });
  lvl.group.add(shadowDecal(1.1, 1.1, 0.5).translateX(4.3).translateZ(2.4));

  const defs = [
    { id: 'left', kind: 'square', x: -3.2 },
    { id: 'mid', kind: 'cross', x: 0 },
    { id: 'right', kind: 'circle', x: 3.2 }
  ];
  const doors = defs.map(d => shapeDoor(lvl, d.x, -D / 2 + 0.06, 0, d.kind));
  lvl.colliders.push({ x1: -W / 2, x2: W / 2, z1: -D / 2 - 1, z2: -D / 2 + 0.12 });

  // the tell: a lit notch above exactly one door, only visible while still
  const notch = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.05), M.emissive(0x9dffd0, 1.6));
  notch.position.set(0, 2.66, -D / 2 + 0.1);
  lvl.group.add(notch);
  const notchGlow = glowSprite(0x9dffd0, 1.8, 0.0);
  notchGlow.position.set(0, 2.66, -D / 2 + 0.16);
  lvl.group.add(notchGlow);

  let lit = true, chosen = false, moving = false;
  const setLit = (v) => {
    lit = v;
    key.intensity = v ? 30 : 1.1;
    panels[0].visible = v;
    panels[1].visible = v;
    notchGlow.material.opacity = v ? 0.55 : 0.0;
    notch.visible = v;
  };

  doors.forEach(d => {
    interact(lvl, d.door, T('act_door'), () => {
      if (chosen) return;
      if (d.kind === 'cross') {
        chosen = true;
        game.audio.door();
        game.choose('l3', d.kind, { label: d.kind });
        d.door.userData.open(1);
        setTimeout(() => game.goto('arena', { variant: 'dark' }), 1200);
      } else {
        wrongDoor(game, 'l3', new THREE.Vector3(d.door.position.x, 1.1, d.door.position.z + 0.4));
      }
    }, { id: d.kind });
  });

  lvl.debugState = () => ({ lit, moving, chosen });
  lvl.onEnter = () => {
    game.fadeFromBlack(1100);
    game.setLevelTitle('', 3);
    setLit(true);
  };
  lvl.update = (dt) => {
    runTweens(lvl, dt);
    const s = game.engine.stick;
    const anyMove = s.active && (Math.abs(s.x) > 0.12 || Math.abs(s.y) > 0.12);
    if (anyMove !== moving) {
      moving = anyMove;
      setLit(!anyMove);
      if (anyMove) game.audio.whoosh();
    }
  };
  return lvl;
}
