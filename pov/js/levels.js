import * as THREE from './vendor/three.module.js?v=20261224g';
import {
  M, box, makeRoom, ceilingPanel, dustField, textPlane, makeDoor, makeVent,
  makeConsole, makeCrate, makePipe, makePedestal, blurCloud, makeGate, makeMonument
} from './kit.js?v=20261224g';
import { glowSprite, screenTexture, clamp, lerp, damp, mulberry32, lightPoolTexture } from './util.js?v=20261224g';
import { CONFIG } from './config.js?v=20261224g';

/* ---------- shared helpers ---------- */
function plane(w, h, mat, x, y, z, ry) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z);
  if (ry) m.rotation.y = ry;
  return m;
}
export function interact(level, object, label, onInteract, opts = {}) {
  const ref = { object, label, onInteract, enabled: opts.enabled !== false, id: opts.id || label, pickup: !!opts.pickup };
  object.userData.__interactRef = ref;
  // a generous invisible target so a small object is still easy to hit with a thumb
  if (opts.hit !== false) {
    // the parent chain has to be up to date before the box is measured: a sign or
    // a tree is positioned after its parts are built, so a world-space box taken
    // here landed at the maze origin and the invisible target sat 25 m from the
    // plank it was meant to cover
    object.updateWorldMatrix(true, true);
    const bb = new THREE.Box3().setFromObject(object);
    if (!bb.isEmpty()) {
      const size = new THREE.Vector3(), center = new THREE.Vector3();
      bb.getSize(size); bb.getCenter(center);
      // the 0.55 m floor is right for a door or a chip on the floor, and wrong for a
      // wall of small targets: at a 0.49 m pitch every box overlapped its neighbour and
      // a tap could take the wrong one. a room can pass a number as `hit` to say how
      // big its target really is, and no floor is applied to it.
      const fixed = typeof opts.hit === 'number' ? opts.hit : 0;
      const hx = fixed || Math.max(0.55, size.x * 1.08);
      const hy = fixed || Math.max(0.55, size.y * 1.08);
      const hz = fixed || Math.max(0.55, size.z * 1.08);
      const hit = new THREE.Mesh(
        new THREE.BoxGeometry(hx, hy, hz),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      hit.position.copy(center);
      hit.userData.__interactRef = ref;
      hit.userData.__hitbox = true;
      level.group.add(hit);
      ref.hitbox = hit;
    }
  }
  level.interactables.push(ref);
  return ref;
}
export function tween(level, dur, onUpdate, onDone) {
  const t = { t: 0, dur, onUpdate, onDone, dead: false };
  level.tweens.push(t);
  return t;
}
export function runTweens(level, dt) {
  for (const t of level.tweens) {
    if (t.dead) continue;
    t.t += dt;
    const k = clamp(t.t / t.dur, 0, 1);
    if (t.onUpdate) t.onUpdate(k);
    if (k >= 1) { t.dead = true; if (t.onDone) t.onDone(); }
  }
  if (level.tweens.length > 24) level.tweens = level.tweens.filter(t => !t.dead);
}
export function setScreen(mesh, text, o = {}) {
  const st = mesh.userData.screen;
  if (!st) return;
  st.redraw((x, w, h) => {
    x.fillStyle = o.bg || '#02060f'; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(120,180,230,0.06)'; x.lineWidth = 1;
    for (let i = 0; i < w; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); }
    for (let i = 0; i < h; i += 32) { x.beginPath(); x.moveTo(0, i); x.lineTo(w, i); x.stroke(); }
    x.fillStyle = o.color || '#bfe6ff';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.shadowColor = o.color || '#7fd0ff'; x.shadowBlur = 22;
    const lines = String(text).split('\n');
    const size = o.size || Math.min(64, (w * 0.9) / Math.max(6, Math.max(...lines.map(l => l.length)) * 0.55));
    x.font = (o.weight || '700') + ' ' + size + 'px Cairo, system-ui, sans-serif';
    lines.forEach((ln, i) => x.fillText(ln, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.35));
    x.shadowBlur = 0;
  });
}
export function light(x, color, intensity, dist, pos) {
  const l = new THREE.PointLight(color, intensity, dist, 1.8);
  l.position.copy(pos);
  return l;
}

/* =========================================================
   LEVEL 1 — AWAKENING
   ========================================================= */
export function level1(game) {
  const T = game.T;
  const lvl = { id: 'l1', tweens: [], interactables: [], colliders: [], group: new THREE.Group(), ambience: 'room' };
  const R = makeRoom({ w: 9, d: 11, h: 3.4, wall: '#122238', floor: '#0c1524', trim: 0x3f7ac0 });
  lvl.group.add(R.group);
  lvl.bounds = { x1: -4.5, x2: 4.5, z1: -5.5, z2: 5.5 };
  lvl.spawn = { x: 0.2, z: 3.4, yaw: 0.06, pitch: -0.05 };
  lvl.fog = { color: 0x05090f, density: 0.05 };

  // ---- ceiling light: one steady, one failing
  const c1 = ceilingPanel(0, -2.6, 1.6, 0.55, 3.36, 0xcfe4ff, 2.6);
  const c2 = ceilingPanel(0, 1.8, 1.6, 0.55, 3.36, 0xa8c6ff, 2.2);
  lvl.group.add(c1, c2);
  lvl.group.add(light(0.6, 0x9dc4ff, 16, 11, new THREE.Vector3(0, 2.9, -1.4)));
  lvl.group.add(light(-0.4, 0x6d90c8, 9, 9, new THREE.Vector3(0, 2.6, 3.2)));

  // ---- wall structure: vertical light ribs + conduit, so the room is not a black box
  const ribMat = M.emissive(0x2a5f96, 0.85);
  for (const z of [-3.6, -0.2, 3.2]) {
    const a = box(0.03, 2.9, 0.06, ribMat); a.position.set(-4.46, 1.55, z); lvl.group.add(a);
  }
  for (const z of [-3.9, 0.4]) {
    const a = box(0.03, 2.9, 0.06, ribMat); a.position.set(4.46, 1.55, z); lvl.group.add(a);
  }
  const conduit = makePipe(0.05, 8.6, 'x', 0x1c2a3f); conduit.position.set(0, 3.16, -4.2); lvl.group.add(conduit);
  const conduit2 = makePipe(0.035, 8.6, 'x', 0x1c2a3f); conduit2.position.set(0, 3.05, -4.3); lvl.group.add(conduit2);
  // wall wash sconces on the far wall
  [[-3.5, 2.55], [3.5, 2.55]].forEach(([x, y]) => {
    const b = box(0.5, 0.08, 0.1, M.emissive(0x8fc4ff, 1.8));
    b.position.set(x, y, -5.44); lvl.group.add(b);
    const gl = glowSprite(0x8fc4ff, 1.6, 0.22); gl.position.set(x, y, -5.2); lvl.group.add(gl);
  });

  // ---- wake-up pod behind the player
  const pod = new THREE.Group();
  const bed = box(1.15, 0.3, 2.35, M.metal(0x40567a, 0.45, 0.7, 1.1));
  bed.position.y = 0.5; pod.add(bed);
  const pad = box(1.0, 0.12, 2.05, M.metal(0x101a2a, 0.85, 0.3, 0.5));
  pad.position.y = 0.7; pod.add(pad);
  const railL = box(0.06, 0.5, 2.35, M.metal(0x2b3d58, 0.35, 0.95, 1.0));
  railL.position.set(-0.62, 0.72, 0); pod.add(railL);
  const railR = railL.clone(); railR.position.x = 0.62; pod.add(railR);
  const hood = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.055, 8, 24, Math.PI), M.metal(0x3a4f6e, 0.32, 0.95, 1.1));
  hood.rotation.y = Math.PI / 2; hood.position.set(0, 0.9, 1.0); pod.add(hood);
  const back = box(1.2, 1.5, 0.1, M.metal(0x1b2942, 0.45, 0.85, 0.9));
  back.position.set(0, 1.0, 1.22); pod.add(back);
  const podStrip = box(0.9, 0.03, 0.02, M.emissive(0x69c8ff, 1.7));
  podStrip.position.set(0, 1.55, 1.18); pod.add(podStrip);
  const podGlow = glowSprite(0x69c8ff, 2.8, 0.22); podGlow.position.set(0, 0.95, 0.7); pod.add(podGlow);
  pod.position.set(0.2, 0, 4.35);
  lvl.group.add(pod);
  lvl.colliders.push({ x1: -0.5, x2: 0.9, z1: 3.1, z2: 5.5 });

  // ---- wall monitor
  const monitorFrame = box(3.5, 1.62, 0.12, M.metal(0x1c2739, 0.55, 0.5, 0.55));
  monitorFrame.position.set(0, 2.12, -5.46);
  lvl.group.add(monitorFrame);
  const monitor = textPlane('', { w: 1024, h: 420, bg: '#01040a', color: '#cfeaff', size: 108, pw: 3.2, ph: 1.34 });
  monitor.position.set(0, 2.12, -5.36);
  monitor.visible = false;
  lvl.group.add(monitor);
  const monitorGlow = glowSprite(0x76c6ff, 4.4, 0.14);
  monitorGlow.position.set(0, 2.12, -5.2);
  monitorGlow.visible = false;
  lvl.group.add(monitorGlow);
  // small SB mark beside the screen
  const brand = textPlane('SB', { w: 256, h: 128, bg: 'rgba(0,0,0,0)', color: '#f0c67a', size: 78, pw: 0.6, ph: 0.3, grid: false, blur: 10 });
  brand.position.set(-3.35, 3.0, -5.4);
  lvl.group.add(brand);

  // ---- option 1: the locked metal door (left wall)
  const door = makeDoor({ w: 1.5, h: 2.45, glow: 0x5cc8ff, led: 0xff5a4a });
  door.position.set(-4.4, 0, -1.1);
  door.rotation.y = Math.PI / 2;
  lvl.group.add(door);
  lvl.group.add(light(-4.0, 0x5cc8ff, 9, 7, new THREE.Vector3(-4.0, 1.7, -1.1)));
  const doorSconce = box(0.06, 0.5, 0.9, M.emissive(0x8fc4ff, 1.5));
  doorSconce.position.set(-4.44, 2.75, -1.1); lvl.group.add(doorSconce);
  const doorPool = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.2),
    new THREE.MeshBasicMaterial({ map: lightPoolTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.22, toneMapped: false }));
  doorPool.rotation.x = -Math.PI / 2; doorPool.position.set(-3.5, 0.02, -1.1);
  lvl.group.add(doorPool);
  let doorTries = 0;
  let doorOpen = false;

  const openDoor = (clean) => {
    if (doorOpen) return;
    doorOpen = true;
    if (clean) game.audio.door(); else { game.audio.metal(); game.audio.sparks(); }
    tween(lvl, 1.15, k => door.userData.open(k));
  };

  // ---- option 2: the vent (back wall)
  const vent = makeVent(1.25, 0.95);
  vent.position.set(-2.1, 0.66, 5.4);
  vent.rotation.y = Math.PI;
  lvl.group.add(vent);
  const ventFrameGlow = box(1.45, 0.03, 0.02, M.emissive(0x5cc8ff, 1.3));
  ventFrameGlow.position.set(-2.1, 1.18, 5.32); lvl.group.add(ventFrameGlow);
  const ventHole = box(1.2, 0.9, 0.5, new THREE.MeshBasicMaterial({ color: 0x000205 }));
  ventHole.position.set(-2.1, 0.66, 5.2);
  ventHole.visible = false;
  lvl.group.add(ventHole);

  // ---- option 3: the search area (right wall)
  const desk = new THREE.Group();
  const top = box(2.3, 0.08, 0.8, M.metal(0x4d6389, 0.28, 0.8, 1.2)); top.position.y = 0.95; desk.add(top);
  const legL = box(0.09, 0.95, 0.62, M.metal(0x3a4d68, 0.45, 0.75, 1.0)); legL.position.set(-1.05, 0.47, 0); desk.add(legL);
  const legR = legL.clone(); legR.position.x = 1.05; desk.add(legR);
  const drawer = box(0.66, 0.24, 0.62, M.metal(0x445a7c, 0.4, 0.78, 1.05));
  drawer.position.set(0.55, 0.72, 0.02); desk.add(drawer);
  const handle = box(0.34, 0.035, 0.035, M.emissive(0xf0c67a, 1.6));
  handle.position.set(0.55, 0.72, 0.34); desk.add(handle);
  const drawerGlow = glowSprite(0xf0c67a, 0.7, 0.18);
  drawerGlow.position.set(0.55, 0.72, 0.4); desk.add(drawerGlow);
  // console standing on the desk, facing the room
  const deskConsole = makeConsole(0.95, 0.62, 0.42, 0x5ce6d6);
  deskConsole.position.set(-0.55, 1.0, -0.05);
  deskConsole.rotation.y = 0.18;
  desk.add(deskConsole);
  setScreen(deskConsole.userData.screen, T('desk_screen'), { size: 30, color: '#8fe8ff' });
  desk.position.set(3.85, 0, 0.4);
  desk.rotation.y = -Math.PI / 2;
  lvl.group.add(desk);
  lvl.colliders.push({ x1: 3.4, x2: 4.5, z1: -0.8, z2: 1.7 });
  // shelf above the desk with a couple of tools
  const shelf = box(2.2, 0.06, 0.4, M.metal(0x445a7c, 0.32, 0.8, 1.1));
  shelf.position.set(4.3, 1.95, 0.4); shelf.rotation.y = Math.PI / 2; lvl.group.add(shelf);
  const tool1 = box(0.06, 0.5, 0.06, M.metal(0x3a4f6e, 0.4, 0.9, 0.9));
  tool1.position.set(4.24, 2.2, 0.0); lvl.group.add(tool1);
  const tool2 = box(0.14, 0.2, 0.1, M.metal(0x2a3a54, 0.5, 0.8, 0.9));
  tool2.position.set(4.24, 2.05, 0.9); lvl.group.add(tool2);
  lvl.group.add(light(0, 0xffe2b0, 7, 5, new THREE.Vector3(3.9, 2.5, 0.4)));

  const card = box(0.26, 0.012, 0.17, M.emissive(0xf0c67a, 1.8));
  card.position.set(0.55, 0.85, 0.02);
  card.visible = false;
  desk.add(card);
  const cardGlow = glowSprite(0xf0c67a, 0.9, 0.0);
  cardGlow.position.copy(card.position);
  desk.add(cardGlow);

  const consoleUnit = makeConsole(1.15, 0.78, 0.55, 0x5ce6d6);
  consoleUnit.position.set(2.95, 0, 2.9);
  consoleUnit.rotation.y = -Math.PI / 2 - 0.35;
  lvl.group.add(consoleUnit);
  setScreen(consoleUnit.userData.screen, T('sys_activated'), { size: 30 });
  lvl.colliders.push({ x1: 2.45, x2: 3.45, z1: 2.4, z2: 3.4 });

  // ---- dressing
  const crate1 = makeCrate(0.7, 0x25334a); crate1.position.set(-3.6, 0, 4.2); lvl.group.add(crate1);
  lvl.colliders.push({ x1: -3.95, x2: -3.25, z1: 3.85, z2: 4.55 });
  const crate2 = makeCrate(0.5, 0x1f2b3f); crate2.position.set(-3.3, 0, 4.0); crate2.rotation.y = 0.4; lvl.group.add(crate2);
  const crate3 = makeCrate(0.55, 0x22304a); crate3.position.set(-4.0, 0, -3.6); lvl.group.add(crate3);
  lvl.colliders.push({ x1: -4.3, x2: -3.7, z1: -3.9, z2: -3.3 });
  // floor hatch
  const hatch = box(1.1, 0.02, 1.1, M.metal(0x2c3d58, 0.55, 0.6, 0.7));
  hatch.position.set(-1.9, 0.015, 1.2); lvl.group.add(hatch);
  const hatchEdge = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.008, 4, 4), M.emissive(0x2a5f96, 1.2));
  hatchEdge.rotation.x = Math.PI / 2; hatchEdge.rotation.z = Math.PI / 4;
  hatchEdge.position.set(-1.9, 0.03, 1.2); lvl.group.add(hatchEdge);
  lvl.group.add(dustField(150, 8.5, 3.2, 10.4));

  // ---- interaction wiring
  const doorRef = interact(lvl, door, T('act_door'), () => {
    if (doorOpen) { game.goto('l2', { variant: 'force' }); return; }
    if (game.state.flags.hasCard) {
      openDoor(true);
      game.choose('l1', 'card', { label: T('opt_card') });
      setTimeout(() => game.goto('l2', { variant: 'card' }), 1300);
      return;
    }
    doorTries++;
    if (doorTries === 1) {
      game.audio.buzz(); game.audio.metal();
      game.engine.shake(0.05, 0.3);
      game.flash('#ff5a3c', 170);
    } else {
      game.audio.sparks(); game.audio.impact();
      game.engine.shake(0.14, 0.6);
      game.audio.setAlarm(true);
      openDoor(false);
      game.choose('l1', 'door', { label: T('opt_door') });
      setTimeout(() => game.goto('l2', { variant: 'force' }), 2100);
    }
  });

  const ventRef = interact(lvl, vent, T('act_vent'), () => {
    game.audio.metal(); game.audio.whoosh();
    ventHole.visible = true;
    tween(lvl, 0.7, k => {
      vent.userData.grate.rotation.x = k * 1.2;
      vent.userData.grate.position.y = -k * 0.7;
      vent.userData.grate.position.z = -k * 0.2;
    });
    game.choose('l1', 'vent', { label: T('opt_vent') });
    game.engine.setInputEnabled(false);
    game.engine.eyeTarget = CONFIG.CRAWL_EYE;
    const from = game.engine.pos.clone();
    const to = new THREE.Vector3(-2.1, 0, 5.35);
    tween(lvl, 2.2, k => {
      game.engine.pos.x = lerp(from.x, to.x, k);
      game.engine.pos.z = lerp(from.z, to.z, k);
      game.engine.yaw = lerp(game.engine.yaw, Math.PI, Math.min(1, k * 2));
    }, () => setTimeout(() => game.goto('l2', { variant: 'vent' }), 350));
  });

  const searchRef = interact(lvl, desk, T('act_search'), () => {
    if (card.visible) return;
    game.audio.click(); game.audio.metal();
    tween(lvl, 0.5, k => { drawer.position.z = 0.02 + k * 0.44; });
    card.visible = true;
    cardGlow.material.opacity = 0.6;
    interact(lvl, card, T('act_card'), () => {
      card.visible = false; cardGlow.material.opacity = 0;
      game.state.flags.hasCard = true;
      game.audio.chime();
      searchRef.enabled = false;
      doorRef.label = T('card_use');
    }, { id: 'card' });
  });

  // ---- level script
  let t = 0, phase = 0;
  lvl.onEnter = () => {
    game.fadeFromBlack(1600);
    game.engine.eyeTarget = 0.85;
    game.setLevelTitle(T('lvl1'), 1);
  };
  lvl.update = (dt) => {
    t += dt; runTweens(lvl, dt);
    if (phase === 0 && t > 0.4) { phase = 1; game.audio.breath(); }
    if (phase === 1 && t > 1.6) {
      phase = 2;
      monitor.visible = true; monitorGlow.visible = true;
      game.audio.buzz();
      setScreen(monitor, T('sys_activated'), { color: '#cfeaff', size: 104 });
    }
    if (phase === 2 && t > 2.4) {
      phase = 3;
      game.engine.eyeTarget = CONFIG.EYE_HEIGHT;
    }
    if (phase === 3 && t > 4.2) {
      phase = 4;
      setScreen(monitor, T('sys_activated'), { color: '#cfeaff', size: 84 });
    }
    if (phase >= 2) {
      const f = 0.75 + 0.25 * Math.sin(t * 11) * Math.sin(t * 3.3);
      c2.visible = f > 0.35;
    }
  };
  return lvl;
}

/* =========================================================
   LEVEL 2 — THE CORRIDOR
   ========================================================= */
export function level2(game) {
  const T = game.T;
  const variant = game.state.variant || 'force';
  const alarm = (variant === 'force' || variant === 'system');
  const lvl = { id: 'l2', tweens: [], interactables: [], colliders: [], group: new THREE.Group(), ambience: alarm ? 'alarm' : 'corridor' };
  lvl.fog = { color: alarm ? 0x120509 : 0x04080f, density: 0.05 };
  lvl.bounds = { x1: -5, x2: 5, z1: -12, z2: 12 };
  lvl.spawn = { x: 0, z: 10.5, yaw: 0, pitch: -0.02 };
  lvl.colliders.push({ x1: -5.2, x2: -2, z1: -6, z2: 12.2 });
  lvl.colliders.push({ x1: 2, x2: 5.2, z1: -6, z2: 12.2 });

  const wallMat = M.panel(alarm ? '#140d16' : '#0a1424', 3, 2);
  const floorMat = M.floor(alarm ? '#120a10' : '#070c16', 3, 8);
  const trimColor = alarm ? 0xff4a3a : 0x3a7fd0;

  // corridor floor + ceiling
  const corridor = new THREE.Mesh(new THREE.PlaneGeometry(4, 18), floorMat);
  corridor.rotation.x = -Math.PI / 2; corridor.position.set(0, 0, 3);
  lvl.group.add(corridor);
  const chamber = new THREE.Mesh(new THREE.PlaneGeometry(10, 6), floorMat);
  chamber.rotation.x = -Math.PI / 2; chamber.position.set(0, 0, -9);
  lvl.group.add(chamber);
  const ceilA = new THREE.Mesh(new THREE.PlaneGeometry(4, 18), M.metal(0x0a1220, 0.7, 0.5, 0.5));
  ceilA.rotation.x = Math.PI / 2; ceilA.position.set(0, 3.5, 3); lvl.group.add(ceilA);
  const ceilB = new THREE.Mesh(new THREE.PlaneGeometry(10, 6), M.metal(0x0a1220, 0.7, 0.5, 0.5));
  ceilB.rotation.x = Math.PI / 2; ceilB.position.set(0, 3.5, -9); lvl.group.add(ceilB);

  // walls
  lvl.group.add(plane(18, 3.5, wallMat, -2, 1.75, 3, Math.PI / 2));
  lvl.group.add(plane(18, 3.5, wallMat, 2, 1.75, 3, -Math.PI / 2));
  lvl.group.add(plane(10, 3.5, wallMat, 0, 1.75, -12, 0));
  lvl.group.add(plane(10, 3.5, wallMat, 0, 1.75, 12, Math.PI));
  lvl.group.add(plane(3, 3.5, wallMat, -3.5, 1.75, -6, 0));
  lvl.group.add(plane(3, 3.5, wallMat, 3.5, 1.75, -6, 0));
  lvl.group.add(plane(6, 3.5, wallMat, -2, 1.75, -6, Math.PI / 2));
  lvl.group.add(plane(6, 3.5, wallMat, 2, 1.75, -6, -Math.PI / 2));

  // ribs down the corridor
  for (let z = -5.4; z < 11.5; z += 1.25) {
    const l = box(0.16, 3.5, 0.12, M.metal(alarm ? 0x2a1a20 : 0x1a2a40, 0.45, 0.85, 0.9));
    l.position.set(-1.94, 1.75, z); lvl.group.add(l);
    const r = l.clone(); r.position.x = 1.94; lvl.group.add(r);
  }
  // floor guide line
  const guide = box(0.1, 0.012, 18, M.emissive(trimColor, 1.9));
  guide.position.set(0, 0.012, 3); lvl.group.add(guide);
  // ceiling strips
  for (let z = -4.5; z < 11; z += 3.2) {
    const s = box(1.1, 0.03, 0.16, M.emissive(alarm ? 0xff5a4a : 0xbfe0ff, 2.4));
    s.position.set(0, 3.44, z); lvl.group.add(s);
    const gl = glowSprite(alarm ? 0xff5a4a : 0xbfe0ff, 2.6, 0.18);
    gl.position.set(0, 3.2, z); lvl.group.add(gl);
  }
  lvl.group.add(light(0, alarm ? 0xff6a55 : 0x9ec6ff, 16, 14, new THREE.Vector3(0, 3.0, 4)));
  lvl.group.add(light(0, alarm ? 0xff4a3a : 0x88b8ff, 10, 12, new THREE.Vector3(0, 3.0, -8)));
  lvl.group.add(dustField(160, 4, 3.2, 24, alarm ? 0xffb0a0 : 0x9fc4e8));

  // three doors at the end of the chamber
  const doorDefs = [
    { id: 'blue', x: -3.1, color: 0x4aa8ff, label: T('door_blue') },
    { id: 'red', x: 0, color: 0xff4a3a, label: T('door_red') },
    { id: 'white', x: 3.1, color: 0xf2f8fd, label: T('door_white') }
  ];
  const doors = [];
  doorDefs.forEach((d, i) => {
    const g = new THREE.Group();
    const dr = makeDoor({ w: 1.5, h: 2.5, glow: d.color, led: d.color, frame: 0x22303f });
    g.add(dr);
    const halo = glowSprite(d.color, 3.4, 0.30);
    halo.position.set(0, 1.3, 0.16);
    g.add(halo);
    const pl = light(0, d.color, 6, 6, new THREE.Vector3(0, 1.6, 0.6));
    g.add(pl);
    const lab = textPlane(d.label, { w: 384, h: 128, bg: 'rgba(2,6,14,0.0)', color: '#dff0ff', size: 40, pw: 1.3, ph: 0.42, grid: false, blur: 12 });
    lab.position.set(0, 2.85, 0.08);
    g.add(lab);
    g.position.set(d.x, 0, -11.9);
    lvl.group.add(g);
    doors.push({ def: d, group: g, door: dr, halo });
    interact(lvl, dr, d.label, () => {
      if (chosen) return;
      chosen = true;
      game.choose('l2', d.id, { label: d.label });
      game.audio.door(); game.audio.whoosh();
      tween(lvl, 0.9, k => dr.userData.open(k));
      game.engine.setInputEnabled(false);
      const from = game.engine.pos.clone();
      const to = new THREE.Vector3(d.x, 0, -11.4);
      tween(lvl, 1.4, k => {
        game.engine.pos.x = lerp(from.x, to.x, k);
        game.engine.pos.z = lerp(from.z, to.z, k);
        game.engine.yaw = lerp(game.engine.yaw, Math.atan2(-(d.x - from.x), -( -11.4 - from.z )), Math.min(1, k * 1.6));
      }, () => {
        game.fadeToBlack(500);
        setTimeout(() => {
          if (d.id === 'blue') game.goto('screens', { variant: 'blue' });
          else if (d.id === 'red') game.goto('alarm', { variant: 'red' });
          else game.goto('puzzle', { variant: 'white' });
        }, 520);
      });
    }, { id: d.id });
  });

  let chosen = false;
  lvl.onEnter = () => {
    game.fadeFromBlack(1200);
    if (alarm) game.audio.setAlarm(true);
    game.setLevelTitle(T('lvl2'), 2);

  };
  lvl.onExit = () => game.audio.setAlarm(false);
  lvl.update = (dt) => {
    runTweens(lvl, dt);
    // pulsing door halos so the three read as equal options
    const t = performance.now() * 0.001;
    doors.forEach((d, i) => {
      const p = 0.26 + 0.10 * Math.sin(t * 1.6 + i * 2.1);
      d.halo.material.opacity = p;
    });
  };
  return lvl;
}

/* =========================================================
   SIDE ROOM — SCREENS (blue door)
   ========================================================= */
export function roomScreens(game) {
  const T = game.T;
  const lvl = { id: 'screens', tweens: [], interactables: [], colliders: [], group: new THREE.Group(), ambience: 'corridor' };
  lvl.fog = { color: 0x050b18, density: 0.06 };
  const R = makeRoom({ w: 10, d: 10, h: 3.6, wall: '#08111f', floor: '#060b14', trim: 0x2f6ea8 });
  lvl.group.add(R.group);
  lvl.bounds = { x1: -5, x2: 5, z1: -5, z2: 5 };
  lvl.spawn = { x: 0, z: 4.2, yaw: 0, pitch: 0.02 };
  lvl.group.add(light(0, 0x7fb8ff, 10, 14, new THREE.Vector3(0, 3.0, 1)));

  const msgs = [
    'EXIT LEFT', 'EXIT RIGHT', 'TRUST NOTHING', '78%', '12%',
    'DO NOT TURN', 'SAFE', 'ERROR', 'FOLLOW THE LIGHT', 'GO BACK'
  ];
  const cols = ['#7fe0ff', '#ff9a86', '#bfe6ff', '#f0c67a', '#9affc8'];
  const rnd = mulberry32(5);
  let mi = 0;
  const walls = [
    { n: -5, ry: 0, y: 1.9, w: 9, h: 2.4 },
    { n: 5, ry: Math.PI, y: 1.9, w: 9, h: 2.4 },
    { n: -5, ry: Math.PI / 2, y: 1.9, w: 9, h: 2.4 },
    { n: 5, ry: -Math.PI / 2, y: 1.9, w: 9, h: 2.4 }
  ];
  // screens on the four walls
  for (let side = 0; side < 4; side++) {
    for (let i = 0; i < 3; i++) {
      const w = 1.5, h = 0.85;
      const off = (i - 1) * 2.6;
      const y = 1.2 + (i % 2) * 1.1;
      let x = 0, z = 0, ry = 0;
      if (side === 0) { x = off; z = -4.94; ry = 0; }
      if (side === 1) { x = off; z = 4.94; ry = Math.PI; }
      if (side === 2) { x = -4.94; z = off; ry = Math.PI / 2; }
      if (side === 3) { x = 4.94; z = off; ry = -Math.PI / 2; }
      const s = textPlane(msgs[mi % msgs.length], {
        w: 512, h: 288, bg: '#03080f', color: cols[mi % cols.length],
        size: 54, pw: w, ph: h, blur: 16
      });
      s.position.set(x, y, z); s.rotation.y = ry;
      lvl.group.add(s);
      const fr = box(w + 0.1, h + 0.1, 0.06, M.metal(0x121d2d, 0.5, 0.8, 0.7));
      fr.position.set(x, y, z); fr.rotation.y = ry;
      fr.translateZ(-0.04);
      lvl.group.add(fr);
      const gl = glowSprite(new THREE.Color(cols[mi % cols.length]).getHex(), 1.9, 0.16);
      gl.position.set(x, y, z); gl.translateZ(0.3);
      lvl.group.add(gl);
      mi++;
    }
  }

  const consoleUnit = makeConsole(1.5, 0.95, 0.7, 0x5ce6d6);
  consoleUnit.position.set(0, 0, 0.6);
  lvl.group.add(consoleUnit);
  lvl.colliders.push({ x1: -0.8, x2: 0.8, z1: 0.2, z2: 1.0 });
  setScreen(consoleUnit.userData.screen, T('scr_conflict'), { size: 30, color: '#8fe8ff' });

  const exit = makeDoor({ w: 1.5, h: 2.5, glow: 0x5ce6d6, led: 0x5ce6d6 });
  exit.position.set(0, 0, -4.9);
  lvl.group.add(exit);
  let solved = false;

  interact(lvl, consoleUnit, T('ui_press'), () => {
    game.audio.click();
    setScreen(consoleUnit.userData.screen, T('scr_conflict2'), { size: 26, color: '#f0c67a' });
    if (!solved) {
      solved = true;
      game.audio.door();
      tween(lvl, 1.0, k => exit.userData.open(k));
      setTimeout(() => game.goto('l3', { variant: 'screens' }), 1800);
    }
  });

  lvl.onEnter = () => {
    game.fadeFromBlack(900);
    game.setLevelTitle(T('lvl2'), 2);
  };
  lvl.update = (dt) => {
    runTweens(lvl, dt);
    const t = performance.now() * 0.001;
    consoleUnit.userData.screen.material.opacity = 0.85 + 0.15 * Math.sin(t * 9);
  };
  return lvl;
}

/* =========================================================
   SIDE ROOM — ALARM CORRIDOR (red door)
   ========================================================= */
export function roomAlarm(game) {
  const T = game.T;
  const lvl = { id: 'alarm', tweens: [], interactables: [], colliders: [], group: new THREE.Group(), ambience: 'alarm' };
  lvl.fog = { color: 0x160509, density: 0.075 };
  lvl.bounds = { x1: -1.8, x2: 1.8, z1: -9, z2: 9 };
  lvl.spawn = { x: 0, z: 8, yaw: 0, pitch: 0 };
  const wallMat = M.panel('#170b10', 3, 2);
  const floorMat = M.floor('#140a0f', 2, 8);
  const f = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 18), floorMat);
  f.rotation.x = -Math.PI / 2; lvl.group.add(f);
  const c = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 18), M.metal(0x120a10, 0.7, 0.5, 0.4));
  c.rotation.x = Math.PI / 2; c.position.y = 3.2; lvl.group.add(c);
  lvl.group.add(plane(18, 3.2, wallMat, -1.8, 1.6, 0, Math.PI / 2));
  lvl.group.add(plane(18, 3.2, wallMat, 1.8, 1.6, 0, -Math.PI / 2));
  lvl.group.add(plane(3.6, 3.2, wallMat, 0, 1.6, -9, 0));
  lvl.group.add(plane(3.6, 3.2, wallMat, 0, 1.6, 9, Math.PI));

  const strobes = [];
  for (let z = -8; z < 9; z += 2.6) {
    const l = light(0, 0xff3a2a, 8, 7, new THREE.Vector3((z % 2 ? 0.7 : -0.7), 2.9, z));
    lvl.group.add(l); strobes.push(l);
    const s = box(0.5, 0.06, 0.14, M.emissive(0xff4a3a, 2.6));
    s.position.set((z % 2 ? 0.7 : -0.7), 3.1, z); lvl.group.add(s);
  }
  // debris
  const rnd = mulberry32(3);
  for (let i = 0; i < 7; i++) {
    const cr = makeCrate(0.35 + rnd() * 0.4, 0x2a1a20);
    cr.position.set((rnd() - 0.5) * 2.8, 0, -6 + rnd() * 14);
    cr.rotation.y = rnd() * 3;
    lvl.group.add(cr);
    lvl.colliders.push({ x1: cr.position.x - 0.4, x2: cr.position.x + 0.4, z1: cr.position.z - 0.4, z2: cr.position.z + 0.4 });
  }
  lvl.group.add(dustField(140, 3.4, 3, 18, 0xffb0a0));

  const endDoor = makeDoor({ w: 1.5, h: 2.5, glow: 0xff6a55, led: 0x9affc8 });
  endDoor.position.set(0, 0, -8.9);
  lvl.group.add(endDoor);

  let done = false;
  lvl.onEnter = () => {
    game.fadeFromBlack(700);
    game.audio.setAlarm(true);
    game.setLevelTitle(T('lvl2'), 2);
  };
  lvl.onExit = () => game.audio.setAlarm(false);
  lvl.update = (dt) => {
    runTweens(lvl, dt);
    const t = performance.now() * 0.001;
    strobes.forEach((l, i) => { l.intensity = 5 + 6 * Math.max(0, Math.sin(t * 4 + i * 1.2)); });
    if (!done && game.engine.pos.z < -7.4) {
      done = true;
      game.state.flags.shortcut = true;
      game.audio.door();
      tween(lvl, 0.9, k => endDoor.userData.open(k));
      game.engine.setInputEnabled(false);
      setTimeout(() => game.goto('l3', { variant: 'alarm' }), 1000);
    }
  };
  return lvl;
}

/* =========================================================
   SIDE ROOM — QUIET PUZZLE (white door)
   ========================================================= */
export function roomPuzzle(game) {
  const T = game.T;
  const lvl = { id: 'puzzle', tweens: [], interactables: [], colliders: [], group: new THREE.Group(), ambience: 'room' };
  lvl.fog = { color: 0x0b1424, density: 0.045 };
  const R = makeRoom({ w: 7, d: 7, h: 3.4, wall: '#111c2e', floor: '#0b1220', trim: 0xd8e8ff, trimI: 0.9 });
  lvl.group.add(R.group);
  lvl.bounds = { x1: -3.5, x2: 3.5, z1: -3.5, z2: 3.5 };
  lvl.spawn = { x: 0, z: 2.8, yaw: 0, pitch: 0 };
  lvl.group.add(light(0, 0xdce9ff, 14, 12, new THREE.Vector3(0, 3.0, 0)));
  lvl.group.add(ceilingPanel(0, 0, 2.2, 2.2, 3.36, 0xf2f8ff, 2.6));

  // machine with three rings
  const machine = new THREE.Group();
  const body = box(2.2, 1.3, 0.5, M.metal(0x1a2740, 0.4, 0.9, 0.95));
  body.position.y = 1.1; machine.add(body);
  const panel = box(2.0, 1.1, 0.06, M.metal(0x0d1726, 0.6, 0.7, 0.7));
  panel.position.set(0, 1.1, 0.27); machine.add(panel);
  machine.position.set(0, 0, -3.2);
  lvl.group.add(machine);
  lvl.colliders.push({ x1: -1.2, x2: 1.2, z1: -3.5, z2: -2.9 });

  const rings = [];
  const offsets = [1, 2, 0];
  for (let i = 0; i < 3; i++) {
    const rg = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.035, 8, 28, Math.PI * 1.35), M.emissive(0x9fe0ff, 1.8));
    rg.add(ring);
    const notch = box(0.05, 0.1, 0.05, M.emissive(0xf0c67a, 2.0));
    notch.position.set(0, 0.26, 0);
    rg.add(notch);
    rg.position.set((i - 1) * 0.6, 1.1, 0.34);
    machine.add(rg);
    const st = { group: rg, state: offsets[i], target: 0, id: i };
    rings.push(st);
    interact(lvl, rg, T('puzzle_turn'), () => {
      if (solved) return;
      st.state = (st.state + 1) % 3;
      game.audio.click();
      rg.rotation.z = -st.state * (Math.PI * 2 / 3);
      check();
    }, { id: 'ring' + i });
  }
  const statusLight = new THREE.Mesh(new THREE.CircleGeometry(0.06, 12), M.emissive(0xff5a4a, 2.4));
  statusLight.position.set(0.85, 1.5, 0.31);
  machine.add(statusLight);

  let solved = false;
  function check() {
    const ok = rings.every(r => r.state === 0);
    statusLight.material.emissive.setHex(ok ? 0x9affc8 : 0xff5a4a);
    if (ok && !solved) {
      solved = true;
      game.audio.chime();
      game.state.flags.solvedPuzzle = true;

      game.audio.door();
      tween(lvl, 1.0, k => exitDoor.userData.open(k));
      setTimeout(() => game.goto('l3', { variant: 'solved' }), 1600);
    }
  }
  const exitDoor = makeDoor({ w: 1.4, h: 2.4, glow: 0xdce9ff, led: 0xff5a4a });
  exitDoor.position.set(2.6, 0, -3.4);
  lvl.group.add(exitDoor);
  exitDoor.userData.open(0);

  lvl.onEnter = () => {
    game.fadeFromBlack(800);
    game.setLevelTitle(T('lvl2'), 2);

  };
  lvl.update = (dt) => runTweens(lvl, dt);
  return lvl;
}

/* =========================================================
   LEVEL 3 — THE FIRST MANIPULATION
   ========================================================= */
export function level3(game) {
  const T = game.T;
  const lvl = { id: 'l3', tweens: [], interactables: [], colliders: [], group: new THREE.Group(), ambience: 'room' };
  lvl.fog = { color: 0x040810, density: 0.05 };
  const R = makeRoom({ w: 13, d: 11, h: 3.8, wall: '#0a1322', floor: '#070d18', trim: 0x2f5f9a });
  lvl.group.add(R.group);
  lvl.bounds = { x1: -6.5, x2: 6.5, z1: -5.5, z2: 5.5 };
  lvl.spawn = { x: 0, z: 4.6, yaw: 0, pitch: -0.04 };
  lvl.group.add(light(0, 0x9ec6ff, 12, 16, new THREE.Vector3(0, 3.2, 2)));
  lvl.group.add(ceilingPanel(-3.2, 2.4, 1.8, 0.5, 3.76, 0xcfe4ff, 1.3));
  lvl.group.add(ceilingPanel(3.2, 2.4, 1.8, 0.5, 3.76, 0xcfe4ff, 1.3));

  const dais = new THREE.Mesh(new THREE.CylinderGeometry(3.9, 4.05, 0.16, 40), M.metal(0x16233a, 0.4, 0.9, 0.9));
  dais.position.set(0, 0.08, -1.2);
  lvl.group.add(dais);
  const daisRing = new THREE.Mesh(new THREE.TorusGeometry(3.85, 0.02, 6, 60), M.emissive(0x3f79b8, 1.6));
  daisRing.rotation.x = Math.PI / 2; daisRing.position.set(0, 0.17, -1.2);
  lvl.group.add(daisRing);

  const scr1 = textPlane(T('scr_l3_a'), { w: 640, h: 300, bg: '#03080f', color: '#8fd4ff', size: 40, pw: 2.6, ph: 1.2 });
  scr1.position.set(-3.4, 2.6, -5.44);
  lvl.group.add(scr1);
  const scr2 = textPlane(T('scr_l3_b'), { w: 640, h: 300, bg: '#03080f', color: '#f0c67a', size: 36, pw: 2.6, ph: 1.2 });
  scr2.position.set(3.4, 2.6, -5.44);
  lvl.group.add(scr2);

  const defs = [
    { id: 'bright', x: -3.1, accent: 0xffffff, core: 0xfff2d0, capI: 3.2, coreI: 3.4, halo: 1.0, label: T('opt_bright') },
    { id: 'blurred', x: 0, accent: 0x7fb8ff, core: 0xbfe6ff, capI: 1.2, coreI: 1.2, halo: 0.35, label: T('opt_blurred'), blurred: true },
    { id: 'faded', x: 3.1, accent: 0x24405f, core: 0x4a6c92, capI: 0.45, coreI: 0.4, halo: 0.08, label: T('opt_faded') }
  ];
  const peds = [];
  defs.forEach(d => {
    const p = makePedestal({ accent: d.accent, core: d.core, capI: d.capI, coreI: d.coreI, size: 0.24 });
    p.position.set(d.x, 0.16, -1.2);
    lvl.group.add(p);
    lvl.colliders.push({ x1: d.x - 0.5, x2: d.x + 0.5, z1: -1.7, z2: -0.7 });
    p.userData.halo.material.opacity = d.halo;
    if (d.id === 'bright') {
      const gl2 = glowSprite(0xfff0d0, 3.4, 0.55);
      gl2.position.set(d.x, 1.55, -1.2);
      lvl.group.add(gl2);
    }
    if (d.halo > 0.6) {
      const pool = new THREE.Mesh(new THREE.CircleGeometry(1.9, 24),
        new THREE.MeshBasicMaterial({ color: 0xfff0d0, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      pool.rotation.x = -Math.PI / 2; pool.position.set(d.x, 0.18, -1.2);
      lvl.group.add(pool);
      lvl.group.add(light(0, 0xfff0d0, 22, 9, new THREE.Vector3(d.x, 3.2, -1.2)));
    }
    if (d.blurred) {
      const c1 = blurCloud(0x5c86b3, 1.6, 0.30);
      c1.position.set(d.x, 1.5, -0.9);
      lvl.group.add(c1);
      const c2 = blurCloud(0x7aa0c4, 1.1, 0.22);
      c2.position.set(d.x + 0.2, 1.35, -0.75);
      lvl.group.add(c2);
      d.clouds = [c1, c2];
    }
    peds.push({ def: d, obj: p });
  });

  if (game.state.flags.hasCard) {
    const panel = box(0.9, 0.6, 0.12, M.metal(0x1a2740, 0.4, 0.9, 0.9));
    panel.position.set(-6.4, 1.5, 2.2);
    panel.rotation.y = Math.PI / 2;
    lvl.group.add(panel);
    const pl = new THREE.Mesh(new THREE.CircleGeometry(0.04, 10), M.emissive(0xf0c67a, 2.2));
    pl.position.set(-6.32, 1.5, 2.2); pl.rotation.y = Math.PI / 2;
    lvl.group.add(pl);
    interact(lvl, panel, T('panel_use'), () => {
      game.audio.click();
      game.state.flags.readPanel = true;
      panel.visible = false;
    }, { id: 'panel' });
  }

  let chosen = false;
  const choosePed = (id) => {
    if (chosen) return;
    chosen = true;
    const d = defs.find(x => x.id === id);
    game.choose('l3', id, { label: d.label });
    game.engine.setInputEnabled(false);
    if (id === 'bright') {
      game.audio.chime();
      game.flash('#fff4d8', 420);
    } else if (id === 'blurred') {
      game.audio.sweepUp();
      game.flash('#9ec8ff', 380);
    } else {
      game.audio.buzz();
      game.flash('#000000', 700);
    }
    setTimeout(() => game.goto('l4', { variant: id }), 1700);
  };
  peds.forEach(p => interact(lvl, p.obj, p.def.label, () => choosePed(p.def.id), { id: p.def.id }));

  lvl.onEnter = () => {
    game.fadeFromBlack(900);
    game.setLevelTitle(T('lvl3'), 3);

  };
  lvl.update = (dt) => {
    runTweens(lvl, dt);
    const t = performance.now() * 0.001;
    peds.forEach((p, i) => {
      const o = p.obj.userData.float;
      o.position.y = p.obj.userData.height + 0.42 + Math.sin(t * 1.2 + i) * 0.03;
      o.rotation.y += dt * 0.35;
    });
    const blurred = peds.find(p => p.def.blurred);
    if (blurred && blurred.def.clouds) {
      const d = game.engine.pos.distanceTo(new THREE.Vector3(blurred.def.x, 1.4, -1.2));
      const k = clamp(1 - (d - 1.2) / 2.4, 0, 1);
      blurred.def.clouds.forEach((c, i) => { c.material.opacity = (0.30 - i * 0.07) * (1 - k); });
      blurred.obj.userData.core.material.emissiveIntensity = 1.2 + k * 1.6;
    }
  };
  return lvl;
}

/* =========================================================
   LEVEL 4 — DISAPPEARING OPTIONS
   ========================================================= */
export function level4(game) {
  const T = game.T;
  const lvl = { id: 'l4', tweens: [], interactables: [], colliders: [], group: new THREE.Group(), ambience: 'corridor' };
  lvl.fog = { color: 0x04080f, density: 0.052 };
  const R = makeRoom({ w: 14, d: 12, h: 4.0, wall: '#0a1322', floor: '#070c16', trim: 0x2f5f9a });
  lvl.group.add(R.group);
  lvl.bounds = { x1: -7, x2: 7, z1: -6, z2: 6 };
  lvl.spawn = { x: 0, z: 4.8, yaw: 0, pitch: -0.02 };
  lvl.group.add(light(0, 0x8fc0ff, 12, 18, new THREE.Vector3(0, 3.4, 2)));
  lvl.group.add(dustField(140, 13, 3.6, 11));

  const xs = [-4.6, -1.55, 1.55, 4.6];
  const gates = xs.map((x, i) => {
    const g = makeGate({ w: 1.5, h: 2.7, color: i === 3 ? 0x9fe0ff : 0x6fa8ff });
    g.position.set(x, 0, -4.4);
    lvl.group.add(g);
    const pl = light(0, 0x7fb8ff, 5, 6, new THREE.Vector3(x, 1.8, -3.6));
    lvl.group.add(pl);
    return { obj: g, x, live: true, ref: null, light: pl };
  });

  let chosen = false;
  const chooseGate = (i, timedOut) => {
    if (chosen || !gates[i].live) return;
    chosen = true;
    game.choose('l4', 'gate' + (i + 1), { label: T('gate_n') + ' ' + (i + 1), timedOut: !!timedOut });
    game.audio.door(); game.audio.whoosh();
    game.engine.setInputEnabled(false);
    tween(lvl, 1.1, k => { gates[i].obj.userData.fieldMat.opacity = 0.18 + k * 0.6; });
    const variants = ['void', 'echo', 'rush', 'plain'];
    setTimeout(() => game.goto('l5', { variant: variants[i] }), 1400);
  };
  gates.forEach((g, i) => {
    g.ref = interact(lvl, g.obj, T('gate_n') + ' ' + (i + 1), () => chooseGate(i), { id: 'gate' + i });
  });

  const drop = (i, how) => {
    const g = gates[i];
    if (!g.live) return;
    g.live = false;
    g.ref.enabled = false;
    if (how === 'slide') {
      tween(lvl, 1.6, k => {
        g.obj.position.x = g.x - k * 4.5;
        g.obj.userData.fieldMat.opacity = 0.18 * (1 - k);
        g.light.intensity = 5 * (1 - k);
      });
    } else if (how === 'fade') {
      tween(lvl, 1.4, k => {
        g.obj.traverse(o => {
          if (o.material && o.material !== g.obj.userData.fieldMat) {
            if (!o.material.transparent) { o.material = o.material.clone(); o.material.transparent = true; }
            o.material.opacity = 1 - k;
          }
        });
        g.obj.userData.fieldMat.opacity = 0.18 * (1 - k);
        g.light.intensity = 5 * (1 - k);
        if (k > 0.98) g.obj.visible = false;
      });
    } else {
      const barrier = box(1.7, 2.9, 0.06, new THREE.MeshBasicMaterial({
        color: 0xff6a55, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
      }));
      barrier.position.set(g.x, 1.45, -3.4);
      lvl.group.add(barrier);
      tween(lvl, 0.6, k => { barrier.material.opacity = k * 0.5; });
      game.audio.buzz();
      lvl.colliders.push({ x1: g.x - 0.95, x2: g.x + 0.95, z1: -3.7, z2: -3.2 });
    }
  };

  lvl.onEnter = () => {
    game.fadeFromBlack(900);
    game.setLevelTitle(T('lvl4'), 4);
    game.say(T('sys_time'));
    setTimeout(() => drop(0, 'slide'), 2300);
    setTimeout(() => drop(1, 'fade'), 4800);
    setTimeout(() => drop(2, 'seal'), 7200);
  };
  lvl.update = (dt) => {
    runTweens(lvl, dt);
    const t = performance.now() * 0.001;
    gates.forEach((g, i) => {
      if (!g.live) return;
      g.obj.userData.fieldMat.opacity = 0.26 + 0.12 * Math.sin(t * 2 + i);
      g.obj.userData.bars.position.y = Math.sin(t * 1.4 + i) * 0.05;
    });
  };
  return lvl;
}

/* =========================================================
   LEVEL 5 — PRESSURE
   ========================================================= */
export function level5(game) {
  const T = game.T;
  const lvl = { id: 'l5', tweens: [], interactables: [], colliders: [], group: new THREE.Group(), ambience: 'alarm' };
  lvl.fog = { color: 0x180508, density: 0.08 };
  const R = makeRoom({ w: 10, d: 9, h: 3.5, wall: '#150a10', floor: '#100810', trim: 0xff4a3a, trimI: 1.6 });
  lvl.group.add(R.group);
  lvl.bounds = { x1: -5, x2: 5, z1: -4.5, z2: 4.5 };
  lvl.spawn = { x: 0, z: 3.6, yaw: 0, pitch: 0 };
  const redA = light(0, 0xff3a2a, 10, 11, new THREE.Vector3(-2.6, 2.3, 0.6));
  const redB = light(0, 0xff3a2a, 10, 11, new THREE.Vector3(2.6, 2.3, 0.6));
  lvl.group.add(redA, redB);
  lvl.group.add(dustField(120, 9, 3.2, 8, 0xffb0a0));

  const bigG = new THREE.Group();
  const bigDoor = makeDoor({ w: 2.3, h: 2.9, glow: 0xfff0d0, led: 0x9affc8, frame: 0x3a2a2a });
  bigG.add(bigDoor);
  const bigHalo = glowSprite(0xffe6b0, 4.2, 0.28);
  bigHalo.position.set(0, 1.5, 0.2); bigG.add(bigHalo);
  bigG.add(light(0, 0xffdca8, 16, 9, new THREE.Vector3(0, 2.2, 1.2)));
  bigG.position.set(2.4, 0, -4.4);
  lvl.group.add(bigG);

  const smallG = new THREE.Group();
  const smallDoor = makeDoor({ w: 0.95, h: 2.0, glow: 0x5c7fa8, led: 0x5c7fa8, frame: 0x1a2028, slab: 0x101a26 });
  smallG.add(smallDoor);
  const smallHalo = glowSprite(0x5c7fa8, 1.6, 0.14);
  smallHalo.position.set(0, 1.1, 0.2); smallG.add(smallHalo);
  smallG.position.set(-3.4, 0, -4.4);
  lvl.group.add(smallG);

  let chosen = false;
  const pick = (id) => {
    if (chosen) return;
    chosen = true;
    game.choose('l5', id, { label: id === 'big' ? T('opt_big') : T('opt_small') });
    game.audio.door(); game.audio.impact();
    game.engine.setInputEnabled(false);
    game.flash(id === 'big' ? '#fff0d0' : '#4a6c92', 380);
    setTimeout(() => game.goto('l6', { variant: id }), 1500);
  };
  interact(lvl, bigDoor, T('opt_big'), () => pick('big'), { id: 'big' });
  interact(lvl, smallDoor, T('opt_small'), () => pick('small'), { id: 'small' });

  lvl.onEnter = () => {
    game.fadeFromBlack(700);
    game.audio.setAlarm(true);
    game.setLevelTitle(T('lvl5'), 5);
  };
  lvl.onExit = () => game.audio.setAlarm(false);
  lvl.update = (dt) => {
    runTweens(lvl, dt);
    const t = performance.now() * 0.001;
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.4);
    redA.intensity = 5 + 7 * pulse;
    redB.intensity = 5 + 7 * (1 - pulse);
    bigHalo.material.opacity = 0.3 + 0.18 * Math.sin(t * 2.2);
  };
  return lvl;
}

/* =========================================================
   LEVEL 6 — THE LAST DECISION
   ========================================================= */
export function level6(game) {
  const T = game.T;
  const lvl = { id: 'l6', tweens: [], interactables: [], colliders: [], group: new THREE.Group(), ambience: 'room' };
  lvl.fog = { color: 0x03060d, density: 0.045 };
  const R = makeRoom({ w: 13, d: 13, h: 4.2, wall: '#080f1c', floor: '#060b14', trim: 0x1f3f66, trimI: 0.8 });
  lvl.group.add(R.group);
  lvl.bounds = { x1: -6.5, x2: 6.5, z1: -6.5, z2: 6.5 };
  lvl.spawn = { x: 0, z: 5.4, yaw: 0, pitch: 0 };
  lvl.group.add(light(0, 0x6f9fd8, 8, 20, new THREE.Vector3(0, 3.6, 3)));

  const defs = [
    { id: 'left', x: -3.4, clear: false, label: T('opt_last_left') },
    { id: 'mid', x: 0, clear: true, label: T('opt_last_mid') },
    { id: 'right', x: 3.4, clear: false, label: T('opt_last_right') }
  ];
  const items = defs.map(d => {
    const g = new THREE.Group();
    const slab = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.4, 0.14), new THREE.MeshStandardMaterial({
      color: 0x101c2e, metalness: 0.9, roughness: 0.3, envMapIntensity: 1.2,
      emissive: d.clear ? 0x2b4f7a : 0x0a1524, emissiveIntensity: d.clear ? 0.9 : 0.25
    }));
    slab.position.y = 1.9; g.add(slab);
    const edge = box(1.5, 0.02, 0.02, M.emissive(d.clear ? 0xbfe6ff : 0x9ec8ff, d.clear ? 2.0 : 1.4));
    edge.position.set(0, 3.08, 0.08); g.add(edge);
    // a pool of light on the floor under every slab: the tap target is visible before
    // he is close enough for the prompt, which is what he asked for in the pressure room
    const pool = glowSprite(d.clear ? 0xbfe6ff : 0x6f9fd8, 1.7, d.clear ? 0.30 : 0.20);
    pool.position.set(d.x, 0.06, -3.35);
    lvl.group.add(pool);
    const glow = glowSprite(d.clear ? 0xbfe6ff : 0x3a5c80, d.clear ? 2.6 : 1.2, d.clear ? 0.35 : 0.10);
    glow.position.set(0, 1.9, 0.2); g.add(glow);
    g.position.set(d.x, 0, -3.6);
    lvl.group.add(g);
    let clouds = null;
    if (!d.clear) {
      clouds = [blurCloud(0x9ec8ff, 2.2, 0.9), blurCloud(0xbfe6ff, 1.5, 0.7)];
      clouds[0].position.set(d.x, 1.9, -3.4);
      clouds[1].position.set(d.x + 0.2, 1.6, -3.3);
      lvl.group.add(clouds[0], clouds[1]);
    }
    lvl.colliders.push({ x1: d.x - 0.85, x2: d.x + 0.85, z1: -3.8, z2: -3.4 });
    return { def: d, obj: g, glow, clouds, live: true, ref: null };
  });

  // the last door: the only way out of this room, and it opens onto the channel. shut
  // until he chooses, and the choice is what opens it. this is «الباب اللي بيفتح القناة»,
  // so it is a door he goes through, not a card that offers him a link.
  const exitDoor = makeDoor({ w: 1.7, h: 2.5, glow: 0xf0c67a, led: 0x9affc8 });
  exitDoor.position.set(0, 0, -6.34);
  exitDoor.userData.open(0);
  lvl.group.add(exitDoor);
  const exitGlow = glowSprite(0xf0c67a, 4.2, 0.08);
  exitGlow.position.set(0, 1.5, -6.12);
  lvl.group.add(exitGlow);
  let chosen = false, left = false;
  const exitRef = interact(lvl, exitDoor, T('l6_exit'), () => {
    if (!chosen || left) return;
    left = true;
    game.audio.door();
    game.engine.setInputEnabled(false);
    // the tab is opened here, inside his tap, because a browser only allows a new tab
    // from a real gesture. his page is not redirected, so he can come back and play.
    try { game.openChannel(); } catch (e) { }
    setTimeout(() => game.finalSequence(), 900);
  }, { id: 'exitdoor' });
  exitRef.enabled = false;

  const pick = (id) => {
    if (chosen) return;
    const item = items.find(i => i.def.id === id);
    // a slab that is already going is not a choice: it says so, costs him the seconds
    // he spent, and leaves him in the room with the decision still in front of him
    if (!item.live) {
      game.toast(T('l6_wrong'), 1300);
      game.audio.buzz();
      return;
    }
    chosen = true;
    game.choose('l6', id, { label: item.def.label });
    game.audio.whoosh();
    // the slab he chose answers him, and the door behind it opens: the choice is what
    // opens the way out, and the way out is the channel
    tween(lvl, 0.9, k => {
      item.obj.position.y = 0.10 * k;
      if (item.glow) item.glow.material.opacity = 0.32 + 0.5 * k;
    });
    tween(lvl, 1.5, k => {
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      exitDoor.userData.open(e);
      exitGlow.material.opacity = 0.08 + 0.5 * e;
    });
    setTimeout(() => { exitRef.enabled = true; game.say(T('l6_exit') + ' — ' + T('l6_exit_sub')); }, 1200);
  };
  items.forEach(it => { it.ref = interact(lvl, it.obj, it.def.label, () => pick(it.def.id), { id: it.def.id }); });

  const vanish = (i) => {
    const it = items[i];
    if (!it.live) return;
    it.live = false;
    game.audio.metal();
    tween(lvl, 1.15, k => {
      it.obj.position.y = -0.55 * k * k;
      it.obj.scale.setScalar(1 - 0.12 * k);
      it.obj.traverse(c => {
        if (c.material) {
          if (!c.material.transparent) { c.material = c.material.clone(); c.material.transparent = true; }
          c.material.opacity = 1 - k;
        }
      });
      if (it.clouds) it.clouds.forEach(c => { c.material.opacity = Math.max(0, 0.9 * (1 - k)); });
      if (k > 0.98) it.obj.visible = false;
    });
  };

  lvl.onEnter = () => {
    game.fadeFromBlack(900);
    game.setLevelTitle(T('lvl6'), 6);
    setTimeout(() => vanish(0), 2400);
    setTimeout(() => vanish(2), 4100);
  };
  lvl.update = (dt) => {
    runTweens(lvl, dt);
    const t = performance.now() * 0.001;
    items.forEach((it, i) => {
      if (!it.live) return;
      it.glow.material.opacity = (it.def.clear ? 0.32 : 0.1) + 0.06 * Math.sin(t * 1.7 + i);
    });
  };
  return lvl;
}

/* =========================================================
   FINAL ARENA — THE SB REVEAL
   ========================================================= */
export function arena(game) {
  const T = game.T;
  const lvl = { id: 'arena', tweens: [], interactables: [], colliders: [], group: new THREE.Group(), ambience: 'calm' };
  lvl.fog = { color: 0x03060e, density: 0.028 };
  const R = 13, H = 11;
  lvl.bounds = { x1: -R + 0.6, x2: R - 0.6, z1: -R + 0.6, z2: R - 0.6 };
  lvl.spawn = { x: 0, z: 10.5, yaw: 0, pitch: -0.03 };

  const floor = new THREE.Mesh(new THREE.CircleGeometry(R, 64), M.floor('#05080f', 8, 8, 0.75));
  floor.rotation.x = -Math.PI / 2;
  lvl.group.add(floor);

  const wallMat = M.panel('#070d1a', 10, 2);
  wallMat.side = THREE.BackSide;
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 64, 1, true), wallMat);
  wall.position.y = H / 2;
  lvl.group.add(wall);

  const ceil = new THREE.Mesh(new THREE.CircleGeometry(R, 48), M.metal(0x05080f, 0.8, 0.4, 0.3));
  ceil.rotation.x = Math.PI / 2; ceil.position.y = H;
  lvl.group.add(ceil);

  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const line = box(0.085, 0.01, R * 0.8, M.emissive(0x2a5588, 0.9));
    line.position.set(Math.sin(a) * R * 0.4, 0.012, Math.cos(a) * R * 0.4);
    line.rotation.y = a;
    lvl.group.add(line);
  }
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(6.4, 0.02, 6, 80), M.emissive(0x3f7ab8, 1.4));
  ring1.rotation.x = Math.PI / 2; ring1.position.y = 0.014; lvl.group.add(ring1);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.018, 6, 60), M.emissive(0xf0c67a, 0.9));
  ring2.rotation.x = Math.PI / 2; ring2.position.y = 0.014; lvl.group.add(ring2);

  lvl.group.add(light(0, 0x6f9fd8, 10, 30, new THREE.Vector3(0, 8, 0)));
  const spot = new THREE.PointLight(0xdfe9ff, 26, 22, 2);
  spot.position.set(0, 6.2, 0);
  lvl.group.add(spot);

  const mon = makeMonument({});
  mon.scale.setScalar(1.25);
  mon.position.set(0, 3.75, 0);
  lvl.group.add(mon);
  // the monument's own flat halo ring was built at plinth height, which in this room is
  // exactly the player's eye height: a flat ring seen edge-on reads as a bar across the
  // frame. Drop it onto the floor so it reads as a ring around the dais.
  {
    const ringLocalY = (0.03 - mon.position.y) / mon.scale.y;
    mon.userData.haloRing.position.y = ringLocalY;
    mon.userData.nodes.children.forEach(n => { n.position.y = ringLocalY; });
  }
  mon.userData.setBrightness(0.35);


  const N = 420;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 3);
  const spd = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a = Math.random() * Math.PI * 2, r = 2 + Math.random() * 10;
    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = Math.random() * H;
    pos[i * 3 + 2] = Math.sin(a) * r;
    spd[i] = 0.1 + Math.random() * 0.35;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const dot = document.createElement('canvas'); dot.width = dot.height = 64;
  const dctx = dot.getContext('2d');
  const dg = dctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  dg.addColorStop(0, 'rgba(255,255,255,1)'); dg.addColorStop(1, 'rgba(255,255,255,0)');
  dctx.fillStyle = dg; dctx.fillRect(0, 0, 64, 64);
  const dotTex = new THREE.CanvasTexture(dot);
  const pmat = new THREE.PointsMaterial({
    color: 0xa8d4ff, size: 0.11, transparent: true, opacity: 0.75, depthWrite: false,
    blending: THREE.AdditiveBlending, map: dotTex, toneMapped: false
  });
  lvl.group.add(new THREE.Points(geo, pmat));

  const doorFrame = makeDoor({ w: 2.4, h: 3.2, glow: 0xf0c67a, led: 0x9affc8 });
  doorFrame.position.set(0, 0, 12.4);
  doorFrame.rotation.y = Math.PI;
  doorFrame.userData.open(1);
  lvl.group.add(doorFrame);
  const doorGlow = glowSprite(0xf0c67a, 6, 0.22);
  doorGlow.position.set(0, 1.8, 11.9);
  lvl.group.add(doorGlow);

  let phase = 'dolly';
  let pulseT = 0;
  const pulseRings = [];

  const ref = interact(lvl, mon, T('ui_subscribe'), () => {
    if (phase !== 'explore') return;
    phase = 'pulse'; pulseT = 0;
    game.audio.pulse();
    game.prepareChannel();
    game.engine.setInputEnabled(false);
    game.flash('#ffffff', 260);
    for (let i = 0; i < 3; i++) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.05, 8, 80), new THREE.MeshBasicMaterial({
        color: 0xdff0ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
      }));
      r.position.copy(mon.position);
      r.rotation.x = Math.PI / 2;
      r.userData.delay = i * 0.18;
      lvl.group.add(r);
      pulseRings.push(r);
    }
  }, { id: 'monument' });
  ref.enabled = false;

  lvl.debugState = () => ({ phase, pulseT: +pulseT.toFixed(2) });
  lvl.onEnter = () => {
    game.fadeFromBlack(1400);
    game.setLevelTitle(T('final_name'), 0);
    game.engine.setInputEnabled(false);
    game.engine.eyeTarget = CONFIG.EYE_HEIGHT;
    game.engine.pos.set(0, CONFIG.EYE_HEIGHT, 10.5);
    game.engine.lookAt(0, -0.02);
    tween(lvl, 3.6, k => {
      const e = k * k * (3 - 2 * k);
      game.engine.pos.z = lerp(10.5, 7.2, e);
      game.engine.pitch = lerp(-0.02, 0.06, e);
    }, () => {
      phase = 'explore';
      game.engine.setInputEnabled(true);

    });
  };
  lvl.update = (dt) => {
    runTweens(lvl, dt);
    const t = performance.now() * 0.001;
    if (phase !== 'pulse') {
      mon.userData.spinner.rotation.y += dt * 0.075;
      mon.userData.haloRing.rotation.z += dt * 0.22;
      mon.userData.vertRing.rotation.z += dt * 0.1;
      mon.userData.nodes.rotation.y -= dt * 0.3;
    }
    const d = Math.hypot(game.engine.pos.x, game.engine.pos.z);
    const near = clamp(1 - (d - 3.4) / 5.2, 0, 1);
    if (phase === 'explore') {
      mon.userData.setBrightness(0.25 + near * 0.95);
      ref.enabled = d < 5.0;
      if (d < 5.0 && !game.state.flags.arenaPrompt) {
        game.state.flags.arenaPrompt = true;
        game.say(T('ui_subscribe') + ' — ' + T('ui_subscribe_sub'));
      }
    }
    const a = geo.attributes.position.array;
    for (let i = 0; i < N; i++) {
      a[i * 3 + 1] += spd[i] * dt * (phase === 'pulse' ? 3.5 : 1);
      if (a[i * 3 + 1] > H) a[i * 3 + 1] = 0;
    }
    geo.attributes.position.needsUpdate = true;

    if (phase === 'pulse') {
      pulseT += dt;
      const k = clamp(pulseT / 2.6, 0, 1);
      mon.userData.spinner.rotation.y += dt * 0.02;
      mon.userData.setBrightness(1.0 + k * 1.4);
      pulseRings.forEach(r => {
        const kk = clamp((pulseT - r.userData.delay) / 1.9, 0, 1);
        r.scale.setScalar(1 + kk * 9);
        r.material.opacity = 0.9 * (1 - kk);
      });
      game.engine.pos.x = lerp(game.engine.pos.x, 0, dt * 1.6);
      game.engine.pos.z = lerp(game.engine.pos.z, 2.6, dt * 1.6);
      game.engine.pitch = lerp(game.engine.pitch, 0.12, dt * 1.2);
      spot.intensity = 26 + 60 * k;
      if (pulseT > 2.4 && !game.state.flags.opened) {
        game.state.flags.opened = true;
        game.openChannel();
        setTimeout(() => game.finalSequence(), 700);
        phase = 'done';
      }
    }
  };
  return lvl;
}
