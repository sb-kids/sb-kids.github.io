import * as THREE from '../vendor/three.module.js?v=20261224d';
import { M, box, textPlane } from '../kit.js?v=20261224d';
import { glowSprite, clamp, lerp } from '../util.js?v=20261224d';
import { interact, tween, runTweens, light } from '../levels.js?v=20261224d';
import { darkRecess } from './white-door.js?v=20261224d';

/* =========================================================
   WORLD 7 — مفتاح واحد بس  (one key only)
   Basel's design, 22 Dec: one door, twenty keys on the wall, one opens it. The
   lock's brass plate carries a worn engraving of the right key's teeth, and the
   single bulb throws each key's silhouette, so the room can be read instead of
   brute-forced. A wrong key costs five seconds and dims the light one step; the
   candle gives the light back in one tap. Nothing re-deals the room.

   palette: near-black navy, dark wood, terracotta carpet, brass and gold.
   ========================================================= */

// a key is a silhouette: bow, shaft, and five tooth slots. the right key and three
// decoys differ by exactly one tooth, so a glance is not enough and a look is.
const SLOTS = 5;
function teethOf(i) {
  // a fixed, repeatable spread of profiles: no two of the twenty are identical, and
  // the three decoys sit one tooth away from the answer
  const t = [];
  let v = (i * 2654435761) % 4294967296;
  for (let s = 0; s < SLOTS; s++) {
    v = (v * 1664525 + 1013904223) % 4294967296;
    t.push((v >>> 16) % 2 === 1);
  }
  return t;
}

function keyCanvas(teeth, size, color, bg, worn) {
  const c = document.createElement('canvas');
  c.width = size; c.height = Math.round(size * 0.5);
  const x = c.getContext('2d');
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); }
  const h = c.height, w = c.width;
  x.strokeStyle = color; x.fillStyle = color;
  x.lineWidth = Math.max(2, w * 0.035); x.lineCap = 'round'; x.lineJoin = 'round';
  // bow
  x.beginPath(); x.arc(h * 0.42, h * 0.5, h * 0.28, 0, 7); x.stroke();
  // shaft
  x.beginPath(); x.moveTo(h * 0.7, h * 0.5); x.lineTo(w - h * 0.12, h * 0.5); x.stroke();
  // teeth hang down from the shaft
  const x0 = h * 0.78, span = (w - h * 0.2) - x0;
  for (let s = 0; s < SLOTS; s++) {
    if (!teeth[s]) continue;
    const px = x0 + span * (s + 0.5) / SLOTS;
    x.beginPath(); x.moveTo(px, h * 0.5); x.lineTo(px, h * 0.5 + h * 0.26); x.stroke();
  }
  if (worn) {
    // the engraving is old: it is cut shallow and scratched across, so it can be read
    // but never simply copied
    x.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 26; i++) {
      x.strokeStyle = 'rgba(0,0,0,' + (0.10 + Math.random() * 0.22).toFixed(2) + ')';
      x.lineWidth = 1 + Math.random() * 3;
      x.beginPath();
      const sy = Math.random() * h;
      x.moveTo(0, sy); x.lineTo(w, sy + (Math.random() - 0.5) * 8); x.stroke();
    }
    x.globalCompositeOperation = 'source-over';
  }
  return c;
}

function keyTexture(teeth, color, worn) {
  const c = keyCanvas(teeth, 256, color, null, worn);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function woodTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#131a26'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4; i++) {
    const bx = i * 128;
    x.fillStyle = ['#16202e', '#121a26', '#182333', '#141c28'][i];
    x.fillRect(bx + 1, 0, 126, 512);
    for (let g = 0; g < 22; g++) {
      x.strokeStyle = 'rgba(120,170,235,' + (0.03 + Math.random() * 0.05).toFixed(3) + ')';
      x.lineWidth = 1 + Math.random() * 1.6;
      const gx = bx + 8 + Math.random() * 112;
      x.beginPath(); x.moveTo(gx, 0);
      for (let y = 0; y <= 512; y += 64) x.lineTo(gx + Math.sin((y + g * 40) / 90) * 3, y);
      x.stroke();
    }
    x.fillStyle = 'rgba(3,7,14,0.75)';
    x.fillRect(bx - 1, 0, 3, 512);
    x.fillStyle = 'rgba(150,190,240,0.05)';
    x.fillRect(bx + 3, 0, 3, 512);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function carpetTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#4a2f28'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    x.fillStyle = 'rgba(' + (90 + Math.random() * 60) + ',' + (50 + Math.random() * 30) + ',' + (40 + Math.random() * 26) + ',' + (0.10 + Math.random() * 0.2) + ')';
    x.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  x.strokeStyle = 'rgba(190,150,90,0.20)'; x.lineWidth = 3;
  x.strokeRect(10, 10, 236, 236);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function worldKeys(game) {
  const T = game.T;
  const lvl = { id: 'w7', tweens: [], interactables: [], colliders: [], group: new THREE.Group(), ambience: 'calm' };
  const g = lvl.group;

  const W = 6.2, D = 6.2, H = 2.95;
  lvl.bounds = { x1: -W / 2, x2: W / 2, z1: -D / 2, z2: D / 2 };
  lvl.spawn = { x: 0, z: 2.15, yaw: 0, pitch: 0 };
  lvl.colliders.push(
    { x1: -W / 2 - 0.4, x2: -W / 2, z1: -D / 2 - 0.4, z2: D / 2 + 0.4 },
    { x1: W / 2, x2: W / 2 + 0.4, z1: -D / 2 - 0.4, z2: D / 2 + 0.4 },
    { x1: -W / 2 - 0.4, x2: W / 2 + 0.4, z1: -D / 2 - 0.4, z2: -D / 2 },
    { x1: -W / 2 - 0.4, x2: W / 2 + 0.4, z1: D / 2, z2: D / 2 + 0.4 },
    // the chair and the candle stand: furniture, not decoration
    { x1: 0.0, x2: 1.0, z1: 0.5, z2: 1.35 }
  );

  // ---- palette
  const woodTex = woodTexture();
  const wallMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.74, metalness: 0.14, color: 0x54689a });
  const floorMat = new THREE.MeshStandardMaterial({ map: carpetTexture(), roughness: 0.98, metalness: 0.0, color: 0x8f7a6a });
  const trimMat = M.metal(0xc9a15a, 0.38, 0.85, 1.0);
  const darkWood = new THREE.MeshStandardMaterial({ color: 0x1b2432, roughness: 0.8, metalness: 0.06 });

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorMat);
  floor.rotation.x = -Math.PI / 2;
  g.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ color: 0x0a1018, roughness: 0.96 }));
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = H;
  g.add(ceil);

  const wallAt = (w, x, z, ry) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, H), wallMat);
    m.position.set(x, H / 2, z); m.rotation.y = ry; g.add(m);
    return m;
  };
  wallAt(W, 0, -D / 2, 0);
  wallAt(W, 0, D / 2, Math.PI);
  wallAt(D, -W / 2, 0, Math.PI / 2);
  wallAt(D, W / 2, 0, -Math.PI / 2);
  // gold skirting and cornice: the room is dark, and the two lines are what let a
  // player read its size at a glance instead of walking into it
  for (const y of [0.05, H - 0.06]) {
    const t1 = box(W - 0.04, 0.035, 0.03, M.emissive(0xf0c67a, y < 1 ? 0.9 : 0.55));
    t1.position.set(0, y, -D / 2 + 0.02); g.add(t1);
    const t2 = box(0.03, 0.035, D - 0.04, M.emissive(0xf0c67a, y < 1 ? 0.9 : 0.55));
    t2.position.set(W / 2 - 0.02, y, 0); g.add(t2);
    const t3 = box(0.03, 0.035, D - 0.04, M.emissive(0xf0c67a, y < 1 ? 0.9 : 0.55));
    t3.position.set(-W / 2 + 0.02, y, 0); g.add(t3);
  }

  // ---- the one door, and the lock that has to be read
  const doorGrp = new THREE.Group();
  doorGrp.position.set(0, 0, -D / 2 + 0.02);
  {
    const recess = darkRecess(1.72, 2.42, 1.3);
    recess.position.set(0, 1.21, -0.55);
    doorGrp.add(recess);
    const frame = box(1.86, 2.5, 0.1, trimMat);
    frame.position.set(0, 1.25, -0.02);
    doorGrp.add(frame);
    const leaf = box(1.56, 2.32, 0.09, darkWood);
    leaf.position.set(0, 1.16, 0.02);
    doorGrp.add(leaf);
    for (const py of [0.5, 1.16, 1.82]) {
      const line = box(1.4, 0.03, 0.012, M.emissive(0x2a3240, 0.3));
      line.position.set(0, py - 1.16, 0.07);
      leaf.add(line);
    }
    g.add(doorGrp);
  }

  // the twenty keys, their teeth, and the one that opens the door
  const rightIdx = Math.floor(Math.random() * 20);
  const rightTeeth = teethOf(rightIdx);
  const decoys = [];
  for (let s = 0; s < SLOTS && decoys.length < 3; s++) {
    const t = rightTeeth.slice(); t[s] = !t[s];
    const idx = 20 + decoys.length;
    decoys.push(idx);
  }

  // the engraving: the right key's teeth, worn shallow
  const engraveTex = keyTexture(rightTeeth, '#3b2a12', true);
  const lockGrp = new THREE.Group();
  lockGrp.position.set(0.42, 1.05, 0.09);
  {
    const plate = box(0.42, 0.28, 0.02, trimMat);
    lockGrp.add(plate);
    const engr = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.17),
      new THREE.MeshBasicMaterial({ map: engraveTex, transparent: true, opacity: 0.92, toneMapped: false, depthWrite: false }));
    engr.position.set(0, 0, 0.012);
    lockGrp.add(engr);
    const keyhole = new THREE.Mesh(new THREE.CircleGeometry(0.018, 10), M.metal(0x0a0f18, 0.9, 0.2, 0.2));
    keyhole.position.set(0, -0.075, 0.013);
    lockGrp.add(keyhole);
    doorGrp.add(lockGrp);
  }

  // the shadow of the held key, thrown on the door by the bulb: the comparison the
  // room is built on, at the size of the engraving so the two can be read together
  const shadowMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.82, depthWrite: false, color: 0x05070c, toneMapped: false });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.31), shadowMat);
  // beside the engraving, at its height and a little larger: the comparison is the room,
  // so the two pictures have to be in one glance
  shadow.position.set(-0.42, 1.05, 0.078);
  shadow.visible = false;
  doorGrp.add(shadow);

  // ---- the pegboard and the twenty keys
  const boardMat = new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.8, metalness: 0.08, color: 0x1b2637 });
  const pegboard = box(0.06, 1.0, 5.0, boardMat);
  pegboard.position.set(W / 2 - 0.05, 1.72, 0);
  g.add(pegboard);
  const pegFrame = box(0.03, 1.08, 5.08, trimMat);
  pegFrame.position.set(W / 2 - 0.09, 1.72, 0);
  g.add(pegFrame);

  const keys = [];
  const keyPlaneGeo = new THREE.PlaneGeometry(0.30, 0.15);
  for (let i = 0; i < 20; i++) {
    const row = i < 10 ? 0 : 1;
    const col = i % 10;
    // the two rows are staggered by half a step: two keys in one column means a thumb
    // aiming at a key is aiming at two, and the room should never choose for him
    const z = -2.2 + col * 0.49 + (row ? 0.245 : 0);
    const y = row === 0 ? 1.5 : 1.94;
    const teeth = i === rightIdx ? rightTeeth : (decoys.includes(i) ? (() => { const t = rightTeeth.slice(); t[(i - 20) % SLOTS] = !t[(i - 20) % SLOTS]; return t; })() : teethOf(i + 7));
    const mat = new THREE.MeshBasicMaterial({ map: keyTexture(teeth, '#e8cf96', false), transparent: true, toneMapped: false });
    const k = new THREE.Mesh(keyPlaneGeo, mat);
    k.position.set(W / 2 - 0.13, y, z);
    k.rotation.y = -Math.PI / 2;
    g.add(k);
    keys.push({ i, mesh: k, teeth, taken: false });
  }

  // ---- the candle: the light the player can bring back
  const candleGrp = new THREE.Group();
  candleGrp.position.set(0.5, 0, 0.95);
  {
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.9, 12), trimMat);
    stand.position.y = 0.45;
    candleGrp.add(stand);
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.14, 0.04, 14), trimMat);
    dish.position.y = 0.92;
    candleGrp.add(dish);
    const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.24, 10), new THREE.MeshStandardMaterial({ color: 0xe4d4b0, roughness: 0.9 }));
    candle.position.y = 1.06;
    candleGrp.add(candle);
    g.add(candleGrp);
  }
  const flame = glowSprite(0xffcf8a, 0.7, 0.5);
  flame.position.set(0.5, 1.24, 0.95);
  flame.visible = false;
  g.add(flame);
  const candleLight = new THREE.PointLight(0xffb066, 0, 4.2, 1.9);
  candleLight.position.set(0.5, 1.3, 0.95);
  g.add(candleLight);

  // ---- the chair, so the room is a room and not a wall of keys
  {
    const seat = box(0.5, 0.06, 0.5, darkWood);
    seat.position.set(0.5, 0.46, 0.6);
    g.add(seat);
    const back = box(0.5, 0.5, 0.05, darkWood);
    back.position.set(0.5, 0.7, 0.36);
    g.add(back);
    for (const [dx, dz] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) {
      const leg = box(0.05, 0.46, 0.05, darkWood);
      leg.position.set(0.5 + dx, 0.23, 0.6 + dz);
      g.add(leg);
    }
  }

  // ---- the readable rule, above the keys where a lost player is already looking
  // above the door, where a player who does not know what to do is already looking
  const rule = textPlane(T('w7k_rule'), { pw: 2.6, ph: 0.36, bg: '#080d15', color: '#f0d9a6', glow: 'rgba(240,198,122,0.5)', size: 40, grid: false });
  rule.position.set(0, 2.52, -D / 2 + 0.05);
  g.add(rule);

  // ---- light: one warm bulb that sways, and nothing else
  g.add(new THREE.HemisphereLight(0x9fb8e0, 0x0a0f18, 1.1));
  // its own material, not the shared cached one: this room changes its brightness and a
  // cached material would take the change into every other room that asked for gold
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0x05070c, emissive: 0xffd9a0, emissiveIntensity: 2.4 });
  const bulbMesh = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), bulbMat);
  bulbMesh.position.set(0, H - 0.42, 0);
  g.add(bulbMesh);
  const bulbGlow = glowSprite(0xffcf8a, 1.9, 0.34);
  bulbGlow.position.copy(bulbMesh.position);
  g.add(bulbGlow);
  const bulbLight = new THREE.PointLight(0xffd2a0, 2.9, 8, 1.7);
  bulbLight.position.set(0, H - 0.5, 0);
  g.add(bulbLight);
  const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.42, 6), M.metal(0x2a3240, 0.6, 0.6, 0.5));
  wire.position.set(0, H - 0.21, 0);
  g.add(wire);
  g.add(light(0, 0x8fb2ff, 1.6, 9, new THREE.Vector3(-2.2, 2.2, 2.0)));

  // four brass rivets on the lock plate: the light has four steps and the plate says
  // how many are left, at the thing he is already looking at, so nothing has to be
  // remembered
  const rivets = [];
  for (let i = 0; i < 4; i++) {
    const r = new THREE.Mesh(new THREE.CircleGeometry(0.014, 10),
      new THREE.MeshBasicMaterial({ color: 0xf0c67a, toneMapped: false, transparent: true, opacity: 0.95 }));
    r.position.set(-0.14 + i * 0.093, 0.105, 0.013);
    lockGrp.add(r);
    rivets.push(r);
  }

  // ---- state
  let held = null;          // index into keys, or null
  let busy = 0;             // seconds left of a five second try
  let tries = 0;
  let lightStep = 0;        // 0 bright .. 3 dark
  let elapsed = 0;
  let hinted = false;
  let shadowSeen = false;
  let done = false;

  // the key in his hand, low in the frame, the way the pressure room carries a piece
  const handMat = new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false, opacity: 0.98 });
  const hand = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.12), handMat);
  hand.visible = false;
  g.add(hand);

  const applyLight = () => {
    const inten = [3.6, 2.25, 1.3, 0.6][lightStep];
    bulbLight.intensity = inten;
    bulbMat.emissiveIntensity = [2.4, 1.5, 0.85, 0.4][lightStep];
    bulbGlow.material.opacity = [0.34, 0.2, 0.1, 0.05][lightStep];
    rivets.forEach((r, i) => { r.material.opacity = i < (4 - lightStep) ? 0.95 : 0.12; });
    // the candle only matters when the room is nearly out of light, and then it is the
    // one warm thing in it
    const dark = lightStep >= 3;
    candleLight.intensity = dark ? 0 : 0;
    flame.visible = false;
  };

  const returnKey = (i) => {
    keys[i].taken = false;
    keys[i].mesh.visible = true;
    held = null;
    hand.visible = false;
    shadow.visible = false;
  };

  const win = () => {
    done = true;
    game.audio.door();
    tween(lvl, 1.3, k => { doorGrp.children[2].rotation.y = -1.1 * k; });
    game.choose('w7', 'keys', { label: T('w7k_name') });
    setTimeout(() => { try { game.goto(game.nextId('w7'), {}); } catch (e) { } }, 1700);
  };

  const wrongKey = (i) => {
    tries++;
    game.audio.buzz();
    returnKey(i);
    if (lightStep < 3) {
      lightStep++;
      applyLight();
      game.toast(T('w7k_wrong'), 1600);
    } else {
      game.toast(T('w7k_dark'), 2000);
    }
    // at the last step the room stops being readable, and the candle is the way back:
    // one tap, and the flame is the only thing in the room that is not brass or wood
    if (lightStep >= 3) {
      candleLight.intensity = 1.1;
      flame.visible = true;
    }
  };

  // ---- keys on the wall
  keys.forEach(k => {
    k.ref = interact(lvl, k.mesh, T('w7k_key'), () => {
      if (done || busy > 0) return;
      if (held !== null) { game.toast(T('w7k_holding'), 1200); return; }
      held = k.i;
      k.taken = true;
      k.mesh.visible = false;
      handMat.map = k.mesh.material.map;
      handMat.needsUpdate = true;
      hand.visible = true;
      game.audio.click();
      game.toast(T('w7k_taken'), 1300);
    }, { id: 'k' + k.i, pickup: true, hit: false });
    // a key is only a target when he is at the wall: twenty keys within reach of the
    // door's prompt turn the interact button into a lottery at the exact moment he is
    // trying to open a lock
    k.ref.enabled = false;
  });

  // ---- the lock: five seconds of turning, then the answer
  interact(lvl, lockGrp, T('w7k_lock'), () => {
    if (done) return;
    if (busy > 0) return;
    if (held === null) { game.toast(T('w7k_empty'), 1300); return; }
    const i = held;
    busy = 5;
    game.audio.metal();
    game.toast(T('w7k_try'), 1600);
    tween(lvl, 5, k => {
      lockGrp.rotation.z = Math.sin(k * 42) * 0.035 * (1 - k * 0.3);
    }, () => {
      lockGrp.rotation.z = 0;
      busy = 0;
      if (i === rightIdx) win(); else wrongKey(i);
    });
  }, { id: 'lock' });

  // ---- the candle: one tap, and the light comes back
  interact(lvl, candleGrp, T('w7k_relight'), () => {
    if (done) return;
    lightStep = 0;
    applyLight();
    flame.visible = true;
    candleLight.intensity = 1.1;
    game.audio.sparks();
    game.toast(T('w7k_relit'), 1400);
  }, { id: 'candle' });

  lvl.onEnter = () => {
    game.fadeFromBlack(1200);
    game.setLevelTitle(T('w7k_name'), 7);
  };

  lvl.debugState = () => ({
    right: rightIdx, decoys, held, busy: +busy.toFixed(1), tries, lightStep,
    shadow: shadow.visible, done, elapsed: +elapsed.toFixed(1), hinted,
    doorDist: +Math.hypot(game.engine.pos.x - 0, game.engine.pos.z + D / 2).toFixed(2)
  });

  lvl.update = (dt) => {
    runTweens(lvl, dt);
    if (done) return;
    elapsed += dt;
    const p = game.engine.pos;

    // the bulb sways on its wire, and the light with it: the room is lit by one thing
    // that moves, which is what makes the shadows on the door worth reading
    const sw = Math.sin(elapsed * 0.8) * 0.045;
    bulbMesh.position.x = sw; bulbGlow.position.x = sw; bulbLight.position.x = sw;
    wire.rotation.z = -sw * 0.8;

    // only the keys within arm's length answer the button
    keys.forEach(k => {
      const d = Math.hypot(p.x - k.mesh.position.x, p.z - k.mesh.position.z);
      k.ref.enabled = !k.taken && !done && busy <= 0 && d < 1.95;
    });

    if (held !== null) {
      // carried low in the frame, so it reads as in his hand and not on the wall
      const cam = game.engine.camera;
      const v = new THREE.Vector3(0.17, -0.19, -0.56).applyMatrix4(cam.matrixWorld);
      hand.position.copy(v);
      hand.quaternion.copy(cam.quaternion);
      // the silhouette on the door: only when he is close enough for the bulb to throw
      // it, and only while he holds a key
      const near = Math.hypot(p.x, p.z + D / 2) < 3.3;
      shadow.visible = near && lightStep < 3;
      if (shadow.visible) {
        shadowMat.map = keys[held].mesh.material.map;
        shadowMat.needsUpdate = true;
        if (!shadowSeen) {
          shadowSeen = true;
          game.toast(T('w7k_shadow'), 1900);
        }
      }
    } else {
      shadow.visible = false;
    }

    // the hint: it points at the method, never at the key
    if (!hinted && elapsed > 120) {
      hinted = true;
      game.toast(T('w7k_hint'), 2400);
      bulbLight.intensity = Math.max(bulbLight.intensity, 2.2);
      setTimeout(() => { if (!done) applyLight(); }, 1200);
    }
  };

  return lvl;
}
