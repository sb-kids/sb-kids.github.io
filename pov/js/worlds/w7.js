import * as THREE from '../vendor/three.module.js?v=679ad102';
import { loadModel, fitInto } from '../models.js?v=679ad102';
import { M, box, textPlane } from '../kit.js?v=679ad102';
import { glowSprite, clamp, lerp } from '../util.js?v=679ad102';
import { interact, tween, runTweens, light } from '../levels.js?v=679ad102';

/* =========================================================
   WORLD 7 — الظل  (the shadow)
   a stone courtyard at night. something walks ahead of him and goes through
   one door. on the wall beside another door the same figure is painted flat,
   and it never moves. three doors, one answer, dealt fresh every entry.
   ========================================================= */

function stoneTexture(base, spec, size = 128, rep = 6) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d');
  x.fillStyle = base;
  x.fillRect(0, 0, size, size);
  for (let i = 0; i < 220; i++) {
    x.fillStyle = spec[i % spec.length];
    const w = 14 + Math.random() * 40, h = 10 + Math.random() * 26;
    x.fillRect(Math.random() * size, Math.random() * size, w, h);
  }
  // block joints: horizontal courses with staggered verticals, kept faint so the
  // wall reads as stone without turning into stripes
  x.strokeStyle = 'rgba(0,0,0,0.13)';
  x.lineWidth = 1;
  for (let row = 0; row < size; row += 42) {
    x.beginPath(); x.moveTo(0, row); x.lineTo(size, row); x.stroke();
    const off = (row / 42) % 2 ? 34 : 0;
    for (let col = off; col < size; col += 68) {
      x.beginPath(); x.moveTo(col, row); x.lineTo(col, row + 42); x.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rep, rep);
  return t;
}

function nightSky() {
  const c = document.createElement('canvas');
  c.width = 8; c.height = 256;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#1a2140');
  g.addColorStop(0.45, '#232b4c');
  g.addColorStop(0.8, '#2f3550');
  g.addColorStop(1, '#1b1f33');
  x.fillStyle = g; x.fillRect(0, 0, 8, 256);
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
}

// a standing figure, cut out of the texture so it reads as a person at a glance
function figureTexture(tone, alpha) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const x = c.getContext('2d');
  x.clearRect(0, 0, 128, 256);
  x.fillStyle = tone;
  x.globalAlpha = alpha;
  x.strokeStyle = 'rgba(190,206,255,0.5)';
  x.lineWidth = 3;
  // head
  x.beginPath(); x.arc(64, 34, 17, 0, Math.PI * 2); x.fill(); x.stroke();
  // neck and shoulders
  x.beginPath();
  x.moveTo(52, 52); x.lineTo(76, 52); x.lineTo(92, 78); x.lineTo(88, 96);
  x.lineTo(40, 96); x.lineTo(36, 78); x.closePath(); x.fill();
  // body
  x.beginPath();
  x.moveTo(42, 92); x.lineTo(86, 92); x.lineTo(80, 168); x.lineTo(48, 168); x.closePath(); x.fill();
  // legs, one ahead of the other so it reads as walking
  x.beginPath();
  x.moveTo(48, 164); x.lineTo(62, 164); x.lineTo(58, 246); x.lineTo(42, 246); x.closePath(); x.fill();
  x.beginPath();
  x.moveTo(66, 164); x.lineTo(80, 164); x.lineTo(90, 244); x.lineTo(74, 244); x.closePath(); x.fill();
  // arms
  x.beginPath();
  x.moveTo(42, 96); x.lineTo(34, 150); x.lineTo(44, 154); x.lineTo(52, 104); x.closePath(); x.fill();
  x.beginPath();
  x.moveTo(86, 96); x.lineTo(96, 148); x.lineTo(86, 152); x.lineTo(76, 104); x.closePath(); x.fill();
  x.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  return t;
}

export function worldShadow(game) {
  const T = game.T;
  const lvl = { id: 'l7', tweens: [], interactables: [], colliders: [], group: new THREE.Group(), ambience: 'calm' };
  const g = lvl.group;

  // ---- palette: cold indigo stone, pale moon, no warm light anywhere
  const wallTex = stoneTexture('#2a3048', ['#242a40', '#313852', '#1e2438', '#363d58'], 128, 1);
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex.clone(), roughness: 0.95, metalness: 0.0, color: 0x9aa6c4
  });
  wallMat.map.repeat.set(10, 1.8); wallMat.map.needsUpdate = true;
  // the side walls are the same stone at the same scale, so nothing stretches
  const sideMat = wallMat.clone();
  sideMat.map = wallTex.clone();
  sideMat.map.repeat.set(10, 1.8); sideMat.map.needsUpdate = true;
  const floorMat = new THREE.MeshStandardMaterial({
    map: stoneTexture('#1d2233', ['#191e2c', '#232a3c', '#141824'], 128, 10),
    roughness: 0.9, metalness: 0.0, color: 0xa8b4d2
  });
  const doorWood = new THREE.MeshStandardMaterial({ color: 0x2c2a38, roughness: 0.85, metalness: 0.0 });
  const doorFrameMat = M.metal(0x4a5470, 0.6, 0.5, 0.6);
  const brassMat = M.metal(0x9a8656, 0.4, 0.85, 0.9);
  const carvedMat = new THREE.MeshStandardMaterial({ color: 0x3a4158, roughness: 0.9, metalness: 0.0 });

  // ---- sky, moon, ground
  const sky = new THREE.Mesh(new THREE.SphereGeometry(90, 24, 16), new THREE.MeshBasicMaterial({ map: nightSky(), side: THREE.BackSide }));
  g.add(sky);
  // the moon as one soft disc: a hard circle plus a sprite halo read as a cut-out
  const moonC = document.createElement('canvas');
  moonC.width = moonC.height = 256;
  const mc = moonC.getContext('2d');
  const mg = mc.createRadialGradient(128, 128, 52, 128, 128, 128);
  mg.addColorStop(0, 'rgba(240,244,255,1)');
  mg.addColorStop(0.62, 'rgba(226,234,255,0.92)');
  mg.addColorStop(0.78, 'rgba(198,212,255,0.35)');
  mg.addColorStop(1, 'rgba(198,212,255,0)');
  mc.fillStyle = mg; mc.fillRect(0, 0, 256, 256);
  const moonDisc = new THREE.Mesh(new THREE.PlaneGeometry(15, 15),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(moonC), transparent: true, opacity: 0.95, fog: false, depthWrite: false }));
  moonDisc.position.set(-13, 17, -50);
  moonDisc.lookAt(0, 1.6, 6);
  g.add(moonDisc);
  // its pool on the courtyard floor, so the ground is not one flat value
  const poolC = document.createElement('canvas');
  poolC.width = poolC.height = 128;
  const pc = poolC.getContext('2d');
  const pg = pc.createRadialGradient(64, 64, 0, 64, 64, 64);
  pg.addColorStop(0, 'rgba(190,210,255,0.55)');
  pg.addColorStop(1, 'rgba(190,210,255,0)');
  pc.fillStyle = pg; pc.fillRect(0, 0, 128, 128);
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(22, 22),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(poolC), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(-4.5, 0.015, -3);
  g.add(pool);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), floorMat);
  ground.rotation.x = -Math.PI / 2;
  g.add(ground);

  // ---- light: moon from the back left, thin blue fill, nothing warm
  g.add(new THREE.HemisphereLight(0x5566a0, 0x0a0d18, 0.55));
  g.add(light(0, 0xc8d6ff, 9, 46, new THREE.Vector3(-18, 16, -14)));
  g.add(light(0, 0x6f86c8, 6, 30, new THREE.Vector3(12, 8, 10)));

  lvl.bounds = { x1: -15, x2: 15, z1: -17, z2: 14 };
  lvl.fog = { color: 0x1b2136, density: 0.028 };
  lvl.spawn = { x: 0, z: 12, yaw: 0, pitch: -0.02 };

  // ---- the courtyard: two side walls, a back wall the doors stand in
  const wallH = 4.4;
  const backWall = box(30, wallH, 0.7, wallMat);
  backWall.position.set(0, wallH / 2, -15.2);
  g.add(backWall);
  for (const sx of [-1, 1]) {
    const side = box(0.7, wallH, 30, sideMat);
    side.position.set(sx * 15, wallH / 2, -0.5);
    g.add(side);
    lvl.colliders.push({ x1: sx * 15 - 0.5, x2: sx * 15 + 0.5, z1: -16, z2: 14 });
  }
  lvl.colliders.push({ x1: -16, x2: 16, z1: -15.6, z2: -14.9 });

  // a low plinth wall down each side, so the space reads as a courtyard and
  // not as a corridor with two doors in it
  for (const sx of [-1, 1]) {
    const plinth = box(0.5, 0.52, 26, sideMat);
    plinth.position.set(sx * 9.4, 0.26, -0.5);
    const plinthCap = box(0.66, 0.1, 26, carvedMat);
    plinthCap.position.set(sx * 9.4, 0.57, -0.5);
    g.add(plinthCap);
    g.add(plinth);
    lvl.colliders.push({ x1: sx * 9.4 - 0.34, x2: sx * 9.4 + 0.34, z1: -13.5, z2: 12.5 });
  }

  // four stone pillars, unlit accent, just weight in the room
  for (const [px, pz] of [[-8.0, 7.6], [8.0, 7.6], [-8.0, -8.0], [8.0, -8.0]]) {
    const col = box(0.9, wallH, 0.9, wallMat);
    col.position.set(px, wallH / 2, pz);
    g.add(col);
    const cap = box(1.1, 0.24, 1.1, carvedMat);
    cap.position.set(px, wallH + 0.1, pz);
    g.add(cap);
    const lamp = box(0.34, 0.42, 0.34, M.emissive(0xbcd0ff, 1.5));
    lamp.position.set(px, wallH - 0.5, pz);
    g.add(lamp);
    const halo = glowSprite(0xbcd0ff, 2.6, 0.22);
    halo.position.set(px, wallH - 0.5, pz);
    g.add(halo);
    g.add(light(0, 0xa8c0ff, 5, 12, new THREE.Vector3(px, wallH - 0.5, pz)));
  }

  // ---- the inscription: the one line the room says out loud
  const board = textPlane(T('w7_line'), { w: 768, h: 256, bg: '#2b3348', color: '#d6def5', size: 44, pw: 2.6, ph: 0.86 });
  board.position.set(0, 2.1, -14.75);
  board.rotation.y = 0;
  g.add(board);

  // ---- three doors, identical in build, no mark, no difference but consequence
  const doorX = [-5.2, 0, 5.2];
  const answerIndex = Math.floor(Math.random() * 3);
  const decoyIndex = (answerIndex + 1 + Math.floor(Math.random() * 2)) % 3;
  const doors = [];

  doorX.forEach((x, i) => {
    const frame = box(2.0, 3.0, 0.34, doorFrameMat);
    frame.position.set(x, 1.5, -14.85);
    g.add(frame);
    const leaf = box(1.62, 2.72, 0.14, doorWood);
    leaf.position.set(x, 1.36, -14.68);
    g.add(leaf);
    // recessed panels: two shallow boxes proud of the leaf, so it is a door
    for (const [py, ph] of [[0.72, 0.9], [1.86, 1.0]]) {
      const pnl = box(1.16, ph, 0.04, doorWood);
      pnl.position.set(x, py, -14.6);
      g.add(pnl);
    }
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 10), brassMat);
    handle.rotation.z = Math.PI / 2;
    handle.position.set(x + 0.58, 1.2, -14.58);
    g.add(handle);
    // a cold slot over the frame: identical over all three, so the doorways read
    // at a glance in a dark room without pointing at any one of them
    const slot = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.07), M.emissive(0x9fb8ff, 0.55));
    slot.position.set(x, 3.06, -14.79);
    g.add(slot);
    // threshold strip, dark until the choice is made
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.05), M.emissive(0xbcd0ff, 0.0));
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(x, 0.02, -14.3);
    g.add(strip);

    doors.push({ x, leaf, strip, i });
    interact(lvl, leaf, T('act_door'), () => {
      if (lvl._done) return;
      if (i === answerIndex) {
        lvl._done = true;
        game.audio.door();
        strip.material.emissiveIntensity = 2.4;
        tween(lvl, 1.5, k => { leaf.position.z = -14.68 - k * 1.5; });
        game.choose('l7', 'shadow', { label: T('w7_pick') });
        setTimeout(() => game.goto(game.nextId('l7'), { variant: 'shadow' }), 1700);
      } else {
        game.audio.buzz();
        game.flash('#8ea4d8', 130);
        game.engine.shake(0.05, 0.3);
        tween(lvl, 0.5, k => { leaf.position.z = -14.68 - Math.sin(k * Math.PI) * 0.3; });
        setTimeout(() => {
          game.engine.pos.set(0, game.engine.pos.y, 12);
          game.engine.vel.set(0, 0);
          game.engine.yaw = 0;
        }, 620);
      }
    }, { id: 'd' + i });
  });

  // ---- the painted figure: the same shape, flat on the wall, and it never moves
  const decoyTex = figureTexture('#1b2233', 0.8);
  const decoy = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.2), new THREE.MeshBasicMaterial({ map: decoyTex, transparent: true }));
  decoy.position.set(doorX[decoyIndex] + 1.7, 1.55, -14.78);
  g.add(decoy);

  // ---- the living shadow
  const shadowTex = figureTexture('#05070d', 0.92);
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.92, depthWrite: false });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 2.3), shadowMat);
  shadow.position.set(0, 1.15, 6);
  g.add(shadow);
  // its patch on the ground, so it is attached to the floor and not floating
  const patchMat = new THREE.MeshBasicMaterial({ color: 0x05070d, transparent: true, opacity: 0.3, depthWrite: false });
  const patch = new THREE.Mesh(new THREE.CircleGeometry(0.62, 20), patchMat);
  patch.rotation.x = -Math.PI / 2;
  patch.position.set(0, 0.03, 6);
  g.add(patch);

  const path = [
    new THREE.Vector3(0, 0, 7),
    new THREE.Vector3(-1.6, 0, 2.4),
    new THREE.Vector3(1.2, 0, -2.6),
    new THREE.Vector3(-0.8, 0, -7.4),
    new THREE.Vector3(doorX[answerIndex], 0, -12.6)
  ];
  let t = 0, arrived = false, replayIn = 0, fade = 1;

  const placeShadow = () => {
    const segs = path.length - 1;
    const u = clamp(t, 0, 0.9999) * segs;
    const i = Math.floor(u), f = u - i;
    const a = path[i], b = path[Math.min(i + 1, segs)];
    const x = lerp(a.x, b.x, f), z = lerp(a.z, b.z, f);
    shadow.position.set(x, 1.15, z);
    patch.position.set(x, 0.03, z);
    // face the player, so it reads as a person and not as a card
    const p = game.engine.pos;
    shadow.rotation.y = Math.atan2(p.x - x, p.z - z);
  };
  placeShadow();

  let lastPos = new THREE.Vector2(game.engine.pos.x, game.engine.pos.z);

  // ---- Basel's keypad door, on all three doorways: the same door in each, the
  // same code panel, so the room's rule still holds - nothing but the choice
  // tells them apart. The primitive leaf stays as the touch target, tucked inside
  // the model.
  loadModel('assets/models/doors/keypad-door.glb').then((root) => {
    if (!root) return;
    // clone before fitting: a clone taken after the first door has been scaled
    // and centred inherits that transform and is then fitted again on top of it
    const models = doorX.map((_, i) => (i === 0 ? root : root.clone(true)));
    models.forEach((m, i) => {
      const x = doorX[i];
      fitInto(m, 1.72, 2.78, 0.36);
      m.position.x += x;
      m.position.y += 0.02;
      m.position.z = -14.66;
      g.add(m);
      const d = doors[i];
      if (d && d.leaf) d.leaf.scale.set(0.86, 0.96, 0.25);
    });
  });

  lvl.debugState = () => ({ answer: 'd' + answerIndex, shadowT: +t.toFixed(2), arrived, done: !!lvl._done });

  lvl.onEnter = () => {
    game.fadeFromBlack(1500);
    game.setLevelTitle(T('w7_name'), 7);
    game.say(T('w7_enter'), 3400);
  };

  lvl.update = (dt) => {
    runTweens(lvl, dt);
    const p = game.engine.pos;
    const moved = Math.hypot(p.x - lastPos.x, p.z - lastPos.y);
    lastPos.set(p.x, p.z);

    if (!arrived) {
      // it only walks while he walks, and it stays ahead of him
      if (moved > 0.002) t = Math.min(1, t + moved / 22);
      placeShadow();
      if (t >= 1) {
        arrived = true;
        replayIn = 9;
        game.audio.chime();
      }
      const bob = Math.sin(performance.now() * 0.0035) * 0.03;
      shadow.position.y = 1.15 + bob;
      shadowMat.opacity = 0.92 * fade;
      patchMat.opacity = 0.3 * fade;
    } else {
      // it reached the door and went through it
      fade = Math.max(0, fade - dt * 1.4);
      shadowMat.opacity = 0.92 * fade;
      patchMat.opacity = 0.3 * fade;
      if (!lvl._done) {
        replayIn -= dt;
        if (replayIn <= 0) { t = 0; fade = 1; arrived = false; placeShadow(); }
      }
    }
  };

  return lvl;
}
