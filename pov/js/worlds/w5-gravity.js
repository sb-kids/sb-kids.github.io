import * as THREE from '../vendor/three.module.js?v=20261224g';
import { M, box, makeDoor } from '../kit.js?v=20261224g';
import { glowSprite, clamp, lerp } from '../util.js?v=20261224g';
import { interact, tween, runTweens, light } from '../levels.js?v=20261224g';

/* =========================================================
   WORLD 5 — بدون جاذبية  (no gravity)
   Basel's design, 22 Dec 23:08: «و الغرفه اللي بعديها بدون جازبيه بطير انت و
   البيبان و لازم تختار الباب عن طريق انك تمشي ورا سلك اخره زرار لازم تدوس عليه
   عشان باب من التلاته ينور».

   So: a void with no floor and no gravity, three doors floating in it, and one
   cable that runs out of the dark to a button at its far end. Press the button
   and one door lights. Fly to the lit door, because the other two are just doors.

   The engine walks. This room flies: it keeps its own velocity in three axes and
   writes the position and the camera height itself, so nothing in engine.js has to
   change for the room to work. Thrust follows the look, which is the one control a
   player already has in his hands.

   palette: the same navy and near-black, cold blue on the void, gold on the cable
   and the button, and one colour per door.
   ========================================================= */

const DOOR_COLORS = [
  { key: 'blue', hex: 0x2f7fff },
  { key: 'gold', hex: 0xf0c67a },
  { key: 'white', hex: 0xf2f5fb }
];

const THRUST = 6.2;        // m/s^2 while the stick is pushed
const DRAG = 0.55;         // 1/s: almost nothing, this is space
const VMAX = 4.4;          // m/s
const LIT_TIME = 22;       // seconds the chosen door stays lit

export function worldGravity(game) {
  const T = game.T;
  const lvl = { id: 'w5', tweens: [], interactables: [], colliders: [], group: new THREE.Group(), ambience: 'calm' };
  lvl.fog = { color: 0x02040a, density: 0.020 };
  const g = lvl.group;

  // the frame is only a leash: the flight writes the position, so the walls are
  // where the void stops being worth drawing, not where he bumps into anything
  lvl.bounds = { x1: -30, x2: 30, z1: -30, z2: 30 };
  lvl.spawn = { x: 0, z: 9, yaw: 0, pitch: -0.05 };

  // ---- the void
  const shell = new THREE.Mesh(new THREE.SphereGeometry(46, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0x03060e, side: THREE.BackSide }));
  g.add(shell);

  // stars, far enough out that drifting across the room visibly moves them
  {
    const N = 900;
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const a = Math.random() * Math.PI * 2;
      const y = (Math.random() * 2 - 1) * 0.9;
      const r = 26 + Math.random() * 16;
      const s = Math.sqrt(1 - y * y);
      pos[i * 3] = Math.cos(a) * s * r;
      pos[i * 3 + 1] = y * r;
      pos[i * 3 + 2] = Math.sin(a) * s * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d');
    const rg = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = rg; x.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    g.add(new THREE.Points(geo, new THREE.PointsMaterial({
      color: 0xa8d4ff, size: 0.30, map: tex, transparent: true, opacity: 0.85,
      depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, sizeAttenuation: true
    })));
  }
  // a breath of blue in the middle distance, so the void has a middle
  const haze = glowSprite(0x2b4d8a, 46, 0.14);
  haze.position.set(0, 3, -8);
  g.add(haze);

  g.add(new THREE.HemisphereLight(0x9cc4ff, 0x0b1424, 1.85));
  // the void stays dark: what gets light is the things he has to read, so a room of
  // empty space is a dark room with bright objects rather than a black screen
  const doorLamp = (x, y, z) => { const l = light(0, 0xcfe0ff, 6.5, 7.5, new THREE.Vector3(x, y, z)); g.add(l); return l; };
  g.add(light(0, 0xcfe0ff, 9.0, 30, new THREE.Vector3(0, 6, 4)));
  g.add(light(1, 0x5d86d8, 5.0, 26, new THREE.Vector3(-4, 2, -10)));
  g.add(light(2, 0xffc978, 3.0, 14, new THREE.Vector3(0, 3, -20)));

  // ---- three doors, each standing in its own slab of wall, all of them floating
  // and all of them turning slowly: with no gravity, nothing here holds still.
  const doors = [];
  const doorAt = [
    { x: -6.4, y: 3.0, z: -4.5, ry: 0.46 },
    { x: 0.0, y: 4.2, z: -8.0, ry: 0.0 },
    { x: 6.4, y: 3.0, z: -4.5, ry: -0.46 }
  ];
  for (let k = 0; k < 3; k++) {
    const col = DOOR_COLORS[k];
    const anchor = new THREE.Group();
    anchor.position.set(doorAt[k].x, doorAt[k].y, doorAt[k].z);
    anchor.rotation.y = doorAt[k].ry;
    g.add(anchor);

    const chunk = box(2.10, 2.95, 0.42, M.metal(0x121a2b, 0.62, 0.5, 0.7));
    chunk.position.set(0, 1.05, -0.26);
    anchor.add(chunk);
    const rim = box(2.16, 0.06, 0.46, M.emissive(0xc9a15a, 0.9));
    rim.position.set(0, 2.53, -0.26);
    anchor.add(rim);
    const rim2 = box(2.16, 0.04, 0.46, M.emissive(0x2a5588, 0.9));
    rim2.position.set(0, -0.42, -0.26);
    anchor.add(rim2);

    const d = makeDoor({ w: 1.30, h: 2.30, glow: col.hex, led: col.hex });
    d.position.set(0, 0, 0);
    anchor.add(d);

    // the door's colour: a bar over the casing, and the lamp that will come up when
    // the button picks this one
    const bar = box(1.26, 0.40, 0.06, M.emissive(col.hex, 0.75));
    bar.position.set(0, 2.55, 0.05);
    anchor.add(bar);
    const lamp = glowSprite(col.hex, 3.4, 0.0);
    lamp.position.set(0, 1.6, 0.35);
    anchor.add(lamp);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.5, 5.0, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: col.hex, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    beam.position.set(0, 1.2, 0.9);
    beam.rotation.x = Math.PI / 2;
    anchor.add(beam);

    const beyond = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.2),
      new THREE.MeshBasicMaterial({ color: 0xffe2ae, toneMapped: false, transparent: true, opacity: 0 }));
    beyond.position.set(0, 1.15, -0.5);
    anchor.add(beyond);

    doors.push({ k, anchor, door: d, lamp, bar, beam, beyond, home: doorAt[k], lit: 0, spin: 0.12 + k * 0.03, phase: k * 2.1 });
  }

  // ---- the cable. it starts in the dark beside him and runs the long way round to
  // a button at its far end, and it is the only line in the room: with nothing to
  // stand on, the cable is the path.
  const WIRE_PTS = [
    new THREE.Vector3(0.0, 2.0, 8.0),
    new THREE.Vector3(2.2, 1.2, 5.4),
    new THREE.Vector3(4.8, 1.8, 1.4),
    new THREE.Vector3(5.4, 4.0, -2.6),
    new THREE.Vector3(2.4, 5.8, -5.6),
    new THREE.Vector3(-2.2, 6.2, -8.2),
    new THREE.Vector3(-6.0, 4.4, -11.0),
    new THREE.Vector3(-7.0, 2.2, -14.5),
    new THREE.Vector3(-3.6, 1.2, -17.5),
    new THREE.Vector3(0.4, 2.6, -20.0)
  ];
  const curve = new THREE.CatmullRomCurve3(WIRE_PTS, false, 'catmullrom', 0.5);
  {
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 260, 0.035, 6, false), M.emissive(0xf0c67a, 1.7));
    g.add(tube);
    const halo = new THREE.Mesh(new THREE.TubeGeometry(curve, 130, 0.13, 6, false),
      new THREE.MeshBasicMaterial({ color: 0xf0c67a, transparent: true, opacity: 0.10, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    g.add(halo);
    // a ring every few metres, so the cable reads as a cable and not as a painted line
    for (let i = 0; i < 14; i++) {
      const u = (i + 0.5) / 14;
      const p = curve.getPointAt(u);
      const tan = curve.getTangentAt(u);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.018, 5, 14), M.emissive(0xc9a15a, 1.3));
      ring.position.copy(p);
      ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan.clone().normalize());
      g.add(ring);
    }
  }

  // ---- the button at the end of it
  const END = curve.getPointAt(1);
  const END_TAN = curve.getTangentAt(1);
  const buttonGrp = new THREE.Group();
  buttonGrp.position.copy(END);
  // it faces back down the cable, so the button is the thing he sees as he arrives
  buttonGrp.rotation.y = Math.atan2(END_TAN.x, END_TAN.z) + Math.PI;
  g.add(buttonGrp);
  {
    const plate = box(1.05, 1.05, 0.16, M.metal(0x141d2e, 0.5, 0.7, 0.9));
    buttonGrp.add(plate);
    const rim = box(1.12, 1.12, 0.05, M.emissive(0xc9a15a, 1.1));
    rim.position.z = -0.09;
    buttonGrp.add(rim);
    const face = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.10, 24),
      new THREE.MeshStandardMaterial({ color: 0x2a1d0c, emissive: 0xf0c67a, emissiveIntensity: 0.55, roughness: 0.35, metalness: 0.8 }));
    face.rotation.x = Math.PI / 2;
    face.position.z = 0.12;
    buttonGrp.add(face);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.022, 6, 32), M.emissive(0xffe2ae, 2.2));
    ring.position.z = 0.12;
    buttonGrp.add(ring);
    const gl = glowSprite(0xf0c67a, 1.7, 0.30);
    gl.position.z = 0.22;
    buttonGrp.add(gl);
    buttonGrp.userData.face = face;
    buttonGrp.userData.glow = gl;
  }

  // ---- state
  let litDoor = null;
  let litT = 0;
  let pressed = 0;
  let clock = 0;
  let px = lvl.spawn.x, py = 2.0, pz = lvl.spawn.z;
  let vx = 0, vy = 0, vz = 0;
  lvl._exiting = false;

  const lightUp = (k) => {
    litDoor = k;
    litT = LIT_TIME;
    pressed++;
    game.audio.pulse();
    game.toast(T('w5_lit'), 2000);
    buttonGrp.userData.face.material.emissiveIntensity = 2.4;
  };

  const pressButton = () => {
    if (lvl._exiting) return;
    // a new pick every press, never the same door twice running
    let k = Math.floor(Math.random() * 3);
    if (k === litDoor) k = (k + 1 + Math.floor(Math.random() * 2)) % 3;
    lightUp(k);
  };

  const onDoor = (k) => {
    if (lvl._exiting) return;
    if (litDoor !== k) {
      // the wrong door costs seconds, not the attempt: the light he has already
      // spent the flight on goes dimmer, and he has to get back to the button
      game.audio.buzz();
      game.toast(T('w5_wrong'), 1600);
      if (litDoor !== null) litT = Math.max(0.6, litT - 7);
      return;
    }
    lvl._exiting = true;
    game.engine.setInputEnabled(false);
    game.audio.door();
    const d = doors[k];
    tween(lvl, 1.5, (kk) => {
      if (d.door.userData && d.door.userData.open) d.door.userData.open(kk);
      d.beyond.material.opacity = 0.95 * kk;
      d.beam.material.opacity = 0.10 + 0.35 * kk;
    });
    game.flash('#f0c67a', 260);
    game.choose('w5', 'gravity', { label: T('w5_name') });
    setTimeout(() => { try { game.goto(game.nextId('w5'), {}); } catch (e) { } }, 1700);
  };

  interact(lvl, buttonGrp, T('w5_press'), pressButton, { id: 'btn' });
  doorLamp(0, 4.9, -8.4);
  doorLamp(-6.6, 3.7, -4.9);
  doorLamp(6.6, 3.4, -4.9);
  doorLamp(END.x, END.y + 0.8, END.z);
  doors.forEach((d) => interact(lvl, d.door, T('act_door'), () => onDoor(d.k), { id: 'door' + d.k, hit: false }));

  lvl.onEnter = () => {
    game.fadeFromBlack(1200);
    game.setLevelTitle(T('w5_name'), 5);
    setTimeout(() => { try { game.say(T('w5_intro'), 4600); } catch (e) { } }, 700);
  };

  lvl.update = (dt) => {
    runTweens(lvl, dt);
    clock += dt;
    const e = game.engine;

    // ---- flight. the engine walks; this room keeps its own three-axis velocity and
    // writes the position and the camera height after the engine has had its turn,
    // so no shared file has to learn about gravity being off.
    let f = 0, s = 0;
    if (e.inputEnabled && !e.paused && !lvl._exiting) {
      f = -e.stick.y + (e.keys['w'] ? 1 : 0) - (e.keys['s'] ? 1 : 0);
      s = e.stick.x + (e.keys['d'] ? 1 : 0) - (e.keys['a'] ? 1 : 0);
    }
    const yaw = e.yaw, pitch = e.pitch;
    const cfx = -Math.sin(yaw) * Math.cos(pitch), cfy = Math.sin(pitch), cfz = -Math.cos(yaw) * Math.cos(pitch);
    const crx = Math.cos(yaw), crz = -Math.sin(yaw);
    let ax = cfx * f + crx * s, ay = cfy * f, az = cfz * f + crz * s;
    const al = Math.hypot(ax, ay, az);
    if (al > 1) { ax /= al; ay /= al; az /= al; }
    vx += ax * THRUST * dt; vy += ay * THRUST * dt; vz += az * THRUST * dt;
    const dmp = Math.exp(-DRAG * dt);
    vx *= dmp; vy *= dmp; vz *= dmp;
    const sp = Math.hypot(vx, vy, vz);
    if (sp > VMAX) { const k = VMAX / sp; vx *= k; vy *= k; vz *= k; }
    px += vx * dt; py += vy * dt; pz += vz * dt;

    // nothing to stand on, so nothing to bump into except the three doors
    for (const d of doors) {
      const ax2 = d.anchor.position.x, ay2 = d.anchor.position.y + 1.1, az2 = d.anchor.position.z;
      const dx = px - ax2, dy = py - ay2, dz = pz - az2;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 1.5 && dist > 0.001) {
        const push = (1.5 - dist);
        px += (dx / dist) * push; py += (dy / dist) * push * 0.5; pz += (dz / dist) * push;
        vx *= 0.55; vy *= 0.55; vz *= 0.55;
      }
    }
    // the void has a floor and a ceiling he cannot see, so he cannot drift out of the room
    if (py < 0.9) { py = 0.9; vy = Math.abs(vy) * 0.2; }
    if (py > 11.0) { py = 11.0; vy = -Math.abs(vy) * 0.2; }
    if (px < -19) { px = -19; vx = Math.abs(vx) * 0.2; }
    if (px > 19) { px = 19; vx = -Math.abs(vx) * 0.2; }
    if (pz < -25) { pz = -25; vz = Math.abs(vz) * 0.2; }
    if (pz > 17) { pz = 17; vz = -Math.abs(vz) * 0.2; }

    e.pos.x = px; e.pos.z = pz; e.pos.y = 0;
    e.vel.set(0, 0);
    // the engine aims its focus ray from its own eye height, so the eye has to be
    // where the player actually is: a ray cast from 1.65 m while he floats at 4 m
    // picks the wrong thing, or nothing
    e.eye = py; e.eyeTarget = py;
    e.camera.position.set(px, py, pz);
    // no gravity, so the head has no up either: the horizon rolls a little as he drifts
    e.camera.rotation.z += Math.sin(clock * 0.42) * 0.022;

    // ---- the doors drift and turn, because nothing here is held down
    for (const d of doors) {
      d.anchor.position.y = d.home.y + Math.sin(clock * 0.5 + d.phase) * 0.18;
      d.anchor.rotation.y = d.home.ry + Math.sin(clock * 0.22 + d.phase) * 0.10;
      const lit = (litDoor === d.k) ? clamp(litT / 1.2, 0, 1) : 0;
      d.lamp.material.opacity = 0.05 + 0.72 * lit * (0.86 + 0.14 * Math.sin(clock * 5.5));
      d.bar.material.emissiveIntensity = 0.75 + 2.4 * lit;
      d.beam.material.opacity = 0.09 * lit + (d.k === litDoor ? 0.02 : 0);
      if (d.lit !== lit) d.lit = lit;
    }

    // ---- the light is on a clock: reach the door it picked or go back to the button
    if (litDoor !== null && !lvl._exiting) {
      litT -= dt;
      if (litT <= 0) {
        litDoor = null;
        game.audio.buzz();
        game.toast(T('w5_dark'), 2000);
      }
    }
    if (buttonGrp.userData.face.material.emissiveIntensity > 0.55) {
      buttonGrp.userData.face.material.emissiveIntensity = Math.max(0.55, buttonGrp.userData.face.material.emissiveIntensity - dt * 1.6);
    }
    buttonGrp.userData.glow.material.opacity = 0.24 + 0.10 * Math.sin(clock * 3.1);
  };

  lvl.debugState = () => {
    let best = 1e9;
    for (let i = 0; i <= 40; i++) {
      const p = curve.getPointAt(i / 40);
      const dd = Math.hypot(p.x - px, p.y - py, p.z - pz);
      if (dd < best) best = dd;
    }
    return {
      pos: [+px.toFixed(2), +py.toFixed(2), +pz.toFixed(2)],
      vel: [+vx.toFixed(2), +vy.toFixed(2), +vz.toFixed(2)],
      litDoor, litT: +litT.toFixed(1), pressed,
      toButton: +Math.hypot(END.x - px, END.y - py, END.z - pz).toFixed(2),
      toWire: +best.toFixed(2),
      doors: doors.map(d => [+d.anchor.position.x.toFixed(1), +d.anchor.position.y.toFixed(1), +d.anchor.position.z.toFixed(1)]),
      exiting: !!lvl._exiting
    };
  };
  lvl.debugSet = (o = {}) => {
    if (o.at) { px = o.at[0]; py = o.at[1]; pz = o.at[2]; vx = vy = vz = 0; }
    if (o.press) pressButton();
    if (o.door !== undefined) onDoor(o.door);
    if (o.lit !== undefined) lightUp(o.lit);
    if (o.litT !== undefined) litT = o.litT;
    if (o.vel) { vx = o.vel[0]; vy = o.vel[1]; vz = o.vel[2]; }
    return lvl.debugState();
  };

  return lvl;
}
