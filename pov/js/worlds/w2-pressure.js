import * as THREE from '../vendor/three.module.js?v=20261224d';
import { loadWhiteDoor, whiteDoor, swingLeaf, darkRecess } from './white-door.js?v=20261224d';
import { M, box, textPlane } from '../kit.js?v=20261224d';
import { glowSprite, clamp, lerp } from '../util.js?v=20261224d';
import { interact, tween, runTweens, light } from '../levels.js?v=20261224d';

/* =========================================================
   WORLD 2 — الحيطة اللي بتقرب  (the wall that comes close)
   a 4 x 4 room of honey wood that closes in at one centimetre a second, a five
   minute clock, and a 24 piece jigsaw whose finished picture is the room seen
   from above with one wall missing. that missing wall is the door. the pressure
   and the answer are the same thing: the room takes the space you need to work.

   palette: honey, cream, burnt brown, gold. no red, no bloom, no shake.
   ========================================================= */

// grazing surfaces need anisotropic filtering: a floor seen at a low angle through a
// texture whose thin grain lines have no anisotropy crawls and sparkles, which is the
// grain he sees. the room's own textures were built without it, the maze's are not.
let ANISO = 4;

function plankTexture(tone, line, light) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const x = c.getContext('2d');
  // four boards across the tile, each its own tone: one flat orange is what made
  // the room read as a blockout
  const tones = ['#b98a4e', '#a97c42', '#c2904f', '#a3743c'];
  const seam = '#6b451f';
  const bw = 128;
  for (let i = 0; i < 4; i++) {
    const t = tones[i % tones.length];
    x.fillStyle = t;
    x.fillRect(i * bw, 0, bw, 512);
    // grain: long curves that run the length of the board
    for (let g = 0; g < 26; g++) {
      x.strokeStyle = 'rgba(92,58,24,' + (0.05 + Math.random() * 0.10).toFixed(3) + ')';
      x.lineWidth = 1 + Math.random() * 1.6;
      const gx = i * bw + 6 + Math.random() * (bw - 12);
      x.beginPath();
      x.moveTo(gx, 0);
      for (let y = 0; y <= 512; y += 64) x.lineTo(gx + Math.sin((y + g * 40) / 90) * 3, y);
      x.stroke();
    }
    // a knot or two, so no two boards are the same
    if (i % 2 === 0) {
      const kx = i * bw + 30 + Math.random() * 60, ky = 80 + Math.random() * 340;
      for (let r = 3; r < 16; r += 3) {
        x.strokeStyle = 'rgba(84,52,20,0.16)';
        x.lineWidth = 1.4;
        x.beginPath(); x.ellipse(kx, ky, r, r * 0.6, 0.4, 0, Math.PI * 2); x.stroke();
      }
    }
    // the seam between boards: dark, thin, and straight
    x.fillStyle = seam;
    x.fillRect(i * bw - 1, 0, 3, 512);
    // the end joint across each board, staggered board to board
    const jy = (i * 137 + 40) % 512;
    x.fillStyle = 'rgba(80,50,20,0.55)';
    x.fillRect(i * bw + 2, jy, bw - 4, 3);
    // a lit edge along the top of each board, so the wall has relief
    x.fillStyle = 'rgba(255,236,200,0.10)';
    x.fillRect(i * bw + 3, 0, 4, 512);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = ANISO;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function parquetTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#7a5330'; x.fillRect(0, 0, 512, 512);
  const w = 96, h = 48;
  const shades = ['#9a6a38', '#8a5c2e', '#a8773f', '#7f5228'];
  for (let row = 0; row < 512 / h; row++) {
    for (let col = -1; col < 512 / w + 1; col++) {
      const px = col * w + (row % 2 ? w / 2 : 0);
      const py = row * h;
      const vertical = (row + col) % 2 === 0;
      x.fillStyle = shades[(row * 3 + col + 9) % shades.length];
      x.fillRect(px, py, w - 3, h - 3);
      // grain runs along the length of each block, alternating direction, which
      // is what makes it read as parquet instead of a brick wall
      for (let g = 0; g < 7; g++) {
        x.strokeStyle = 'rgba(70,42,16,' + (0.06 + Math.random() * 0.08).toFixed(3) + ')';
        x.lineWidth = 1;
        if (vertical) {
          const gy = py + 4 + Math.random() * (h - 8);
          x.beginPath(); x.moveTo(px + 2, gy); x.lineTo(px + w - 5, gy + Math.random() * 2); x.stroke();
        } else {
          const gx = px + 4 + Math.random() * (w - 8);
          x.beginPath(); x.moveTo(gx, py + 2); x.lineTo(gx + Math.random() * 2, py + h - 5); x.stroke();
        }
      }
      x.strokeStyle = 'rgba(48,28,10,0.55)'; x.lineWidth = 2;
      x.strokeRect(px + 1, py + 1, w - 3, h - 3);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = ANISO;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 2);
  return t;
}

// unbleached linen for the covered panel: a weave you can see, warm rather than
// white, so it does not become the brightest thing in a warm room
function linenTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#d9c9a8'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i += 3) {
    x.fillStyle = 'rgba(255,246,226,0.30)'; x.fillRect(i, 0, 1, 256);
    x.fillStyle = 'rgba(150,124,86,0.22)'; x.fillRect(0, i, 256, 1);
  }
  for (let k = 0; k < 900; k++) {
    x.fillStyle = 'rgba(120,96,62,' + (Math.random() * 0.10).toFixed(3) + ')';
    x.fillRect(Math.random() * 256, Math.random() * 256, 1.5, 1.5);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = ANISO;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 2);
  return t;
}

// the picture: the room from above, one wall missing, the skylight off centre.
// the wall that is missing in the picture is the wall with the door in the room.
const LOGO = new Image();
let LOGO_READY = false;
LOGO.onload = () => { LOGO_READY = true; };
LOGO.src = 'assets/textures/sb-logo.jpg';

function pictureTexture(answerSide, cellW, cellH, cols, rows, revealed) {
  const W = 768, Hh = 512;
  const c = document.createElement('canvas');
  c.width = W; c.height = Hh;
  const x = c.getContext('2d');
  // the margin is the paper the picture is printed on
  x.fillStyle = '#e6d4ae'; x.fillRect(0, 0, W, Hh);

  // the picture is his channel logo: the emblem he sent, not a redrawn mark
  if (LOGO_READY) {
    const pad = 26;
    const sc = Math.min((W - pad * 2) / LOGO.width, (Hh - pad * 2) / LOGO.height);
    const dw = LOGO.width * sc, dh = LOGO.height * sc;
    x.drawImage(LOGO, (W - dw) / 2, (Hh - dh) / 2, dw, dh);
  } else {
    x.fillStyle = '#0b1424'; x.fillRect(26, 26, W - 52, Hh - 52);
    x.fillStyle = '#d8b25a'; x.font = 'bold 120px sans-serif'; x.textAlign = 'center';
    x.fillText('SB', W / 2, Hh / 2 + 40);
  }

  // pieces not yet placed: a cream cell with a stitched edge, so the picture
  // visibly fills in rather than appearing all at once
  const cw = W / cols, ch = Hh / rows;
  for (let i = 0; i < cols * rows; i++) {
    if (i < revealed) continue;
    const cx = (i % cols) * cw, cy = Math.floor(i / cols) * ch;
    x.fillStyle = '#c9ac7d';
    x.fillRect(cx + 1, cy + 1, cw - 2, ch - 2);
    x.strokeStyle = 'rgba(122,86,44,0.55)'; x.lineWidth = 2;
    x.strokeRect(cx + 2, cy + 2, cw - 4, ch - 4);
    x.strokeStyle = 'rgba(122,86,44,0.18)'; x.lineWidth = 1;
    x.beginPath(); x.moveTo(cx + 6, cy + 6); x.lineTo(cx + cw - 6, cy + ch - 6); x.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { tex, canvas: c };
}

function clockFace(secondsLeft, total) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  x.clearRect(0, 0, 256, 256);
  x.strokeStyle = 'rgba(90,62,30,0.55)'; x.lineWidth = 14;
  x.beginPath(); x.arc(128, 128, 100, 0, Math.PI * 2); x.stroke();
  x.strokeStyle = '#c9a15c'; x.lineWidth = 14; x.lineCap = 'round';
  const frac = clamp(secondsLeft / total, 0, 1);
  x.beginPath(); x.arc(128, 128, 100, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac); x.stroke();
  // western numerals, never a red counter: Basel ruled that the arabic-indic
  // zero reads as a dot at phone size, and this clock counts down to zero
  const s = Math.max(0, Math.ceil(secondsLeft));
  const label = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  x.fillStyle = '#4a2f16';
  x.font = '700 58px Cairo, system-ui, sans-serif';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(label, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = ANISO;
  return t;
}

export function worldPressure(game) {
  const T = game.T;
  // how much anisotropic filtering this device can do: the room's floor and wall
  // textures use all of it, because a thin grain line at a low angle is what crawls
  let dust = null, dustPos = null, dustV = null;
  ANISO = Math.min(8, (game.engine && game.engine.renderer && game.engine.renderer.capabilities.getMaxAnisotropy()) || 4);
  const lvl = { id: 'w2p', tweens: [], interactables: [], colliders: [], group: new THREE.Group(), ambience: 'calm' };
  const g = lvl.group;

  const R = 2.5;             // half the room: 5 x 5 metres at spawn
  const H = 3.25;
  const MIN = 0.55;          // half the room at the end: 1.1 m across, a squeeze
  const TOTAL = 300;         // five minutes, as the document has it
  // the room has to take his space, not tick at him: the first minute barely
  // moves so he can work, and the last one closes fast enough to feel. t is the
  // fraction of the clock spent, and the curve is slow-then-steep.
  // a first push he cannot miss: 8% of the travel in the first four seconds, so the
  // room has visibly taken a step before he has picked up a piece, then a steady
  // advance. 12 cm by 4 s, 30 cm by 60 s, 1.2 m by the end of the clock.
  const travelCurve = (t) => 0.06 * Math.min(1, t / 0.012) + 0.94 * (0.55 * t + 0.45 * t * t);
  const TRAVEL = R - MIN;    // 1.2 m of half-width over the five minutes
  // the advance is a ladder, not a creep. four millimetres a second on a dark plane at
  // arm's length is invisible; a step the width of a floorboard, with dust off the top
  // edge and a knock under it, is not. the ladder carries the same total travel, so the
  // room still ends where it ended before.
  const STEP = 0.06;
  const COLS = 6, ROWS = 4, PIECES = COLS * ROWS;

  // the engine needs a spawn and a hard outer bound: without them blocked()
  // reads bounds.x1 off nothing and the room throws on its first frame
  lvl.bounds = { x1: -R - 0.6, x2: R + 0.6, z1: -R - 0.6, z2: R + 0.6 };
  // he spawns facing the doors, turned a little toward the board: the picture he
  // fills is the only warm thing in the room and it should not be clipped by the edge
  lvl.spawn = { x: 0, z: R - 0.8, yaw: 0.42, pitch: 0 };

  const sides = ['n', 'e', 'w'];
  // three doors, so the draw is over three: rolling 0-3 could hand back undefined,
  // and a room whose answer side is undefined has no right door at all
  const answerSide = sides[Math.floor(Math.random() * sides.length)];

  // ---- palette
  // the room wears the channel's palette, not a wood cabin: near-black navy walls, a
  // dark floor, one cold blue light, and gold on the two things that must be read -
  // the board and the clock. the orange panelling, the brick and the warm daylight are
  // gone: side by side with the arena they read as a different product.
  const wallTex = plankTexture('#101828', 'rgba(2,6,14,0.55)', '#18233a');
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.88, metalness: 0.06, color: 0x54689a });
  // the answer wall used to be a shade lighter than the others, which is a tell: the
  // wall that hides the right door must look exactly like the walls that do not
  const answerMat = new THREE.MeshStandardMaterial({ map: wallTex.clone(), roughness: 0.88, metalness: 0.06, color: 0x54689a });
  answerMat.map.needsUpdate = true;
  const floorMat = new THREE.MeshStandardMaterial({ map: parquetTexture(), roughness: 0.9, metalness: 0.04, color: 0x40506f });
  const trimMat = M.metal(0xc9a15a, 0.45, 0.7, 0.9);
  const woodDark = new THREE.MeshStandardMaterial({ color: 0x241d18, roughness: 0.82, metalness: 0.04 });
  const clothTex = linenTexture();
  const clothMat = new THREE.MeshStandardMaterial({ map: clothTex, bumpMap: clothTex, bumpScale: 0.02, color: 0xe4d4b0, roughness: 0.96, metalness: 0.0 });

  // ---- floor and ceiling
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(R * 2, R * 2), floorMat);
  floor.rotation.x = -Math.PI / 2;
  g.add(floor);
  // ceiling in four strips around a skylight hole, so daylight comes from one
  // small opening the way the document describes it
  const holeX = answerSide === 'w' ? 0.55 : answerSide === 'e' ? -0.55 : 0;
  const holeZ = answerSide === 'n' ? 0.55 : answerSide === 's' ? -0.55 : 0;
  const hs = 0.5;
  for (const [w, d, px, pz] of [
    [R * 2, R - hs + holeZ + R, 0, -(R + (holeZ + R)) / 2 + 0.0],
  ]) { /* placeholder, replaced below */ }
  const ceilMat = new THREE.MeshStandardMaterial({ color: 0x24304a, roughness: 0.94 });
  const addCeil = (w, d, x, z) => {
    const m = box(w, 0.08, d, ceilMat);
    m.position.set(x, H, z);
    g.add(m);
  };
  addCeil(R * 2, R + holeZ - hs, 0, -(R - (R + holeZ - hs) / 2) - (R - (holeZ + hs)) / 2 - (holeZ + hs) / 2 + (R + holeZ - hs) / 2);
  // the strips are easier to place from the hole outwards
  g.remove(g.children[g.children.length - 1]);
  addCeil(R * 2, R - (holeZ + hs), 0, -(R - (R - (holeZ + hs)) / 2));
  addCeil(R * 2, R + (holeZ - hs), 0, (R - (R + (holeZ - hs)) / 2));
  addCeil(R - (holeX + hs), R * 2, -(R - (R - (holeX + hs)) / 2), 0);
  addCeil(R + (holeX - hs), R * 2, (R - (R + (holeX - hs)) / 2), 0);
  const sky = new THREE.Mesh(new THREE.PlaneGeometry((holeX + hs) * 2, (holeZ + hs) * 2), M.emissive(0x8fb6ff, 0.85));
  sky.rotation.x = Math.PI / 2;
  sky.position.set(holeX, H + 0.06, holeZ);
  g.add(sky);

  // ---- walls: four, each with a door in it, each sliding inwards
  const walls = [];
  const doorMeshes = [];
  const doorAt = (side) => {
    const grp = new THREE.Group();
    const leaf = box(1.0, 2.15, 0.09, woodDark);
    leaf.position.set(0, 1.07, 0.07);
    grp.add(leaf);
    const frame = box(1.22, 2.32, 0.06, trimMat);
    frame.position.set(0, 1.16, 0.02);
    grp.add(frame);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.22, 10), trimMat);
    handle.rotation.z = Math.PI / 2;
    handle.position.set(0.34, 1.06, 0.09);
    grp.add(handle);
    // on the face, not on the floor
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.045), M.emissive(0xffdfa8, 2.4));
    strip.position.set(0, 0.08, 0.115);
    strip.visible = false;
    grp.add(strip);
    // the white wood door stands in this room too. the built leaf and frame are only
    // the doorway until the file lands; the built leaf stays as the thing the thumb
    // aims at, because its hit target was measured when the room was built
    // the doorway reads as darkness when the leaf swings, not as the wall behind it
    const recess = darkRecess(1.30, 2.26, 1.5);
    recess.position.set(0, 1.13, 0.10 - 0.75);
    grp.add(recess);
    // the white weathered door was the old skin: four identical dark wood leaves with
    // brass furniture, built here, nothing swapped in after the fact
    return { grp, leaf, strip, white: null };
  };

  sides.forEach((side, i) => {
    const isAnswer = side === answerSide;
    const mat = isAnswer ? answerMat : wallMat;
    const m = mat.clone();
    m.map = wallTex.clone();
    m.map.repeat.set(1.6, 1.2);
    m.map.needsUpdate = true;
    const wall = box(side === 'n' || side === 's' ? R * 2 : 0.12, H, side === 'n' || side === 's' ? 0.12 : R * 2, m);
    if (side === 'n') wall.position.set(0, H / 2, -R);
    if (side === 's') wall.position.set(0, H / 2, R);
    if (side === 'e') wall.position.set(R, H / 2, 0);
    if (side === 'w') wall.position.set(-R, H / 2, 0);
    g.add(wall);

    const d = doorAt(side);
    // the door sits off centre on every wall, so the wall facing the player has
    // room for the panel in the middle of it
    // all three doors on the front wall, and that wall never moves
    const doorX = [-1.62, 0, 1.62];
    d.grp.position.set(doorX[i], 0, -R + 0.02);
    g.add(d.grp);
    doorMeshes.push({ side, isAnswer, ...d });

    // a thin gold line along the top of every wall: in a near-black room the walls have
    // to be readable as they come in, and the line does it without a bright face
    const edge = box(side === 'n' || side === 's' ? R * 2 : 0.12, 0.045, side === 'n' || side === 's' ? 0.12 : R * 2, M.emissive(0xf0c67a, 1.5));
    edge.position.set(0, H / 2 - 0.03, 0);
    wall.add(edge);

    // only the front wall is fixed; the two side walls slide in with the back one
    walls.push({ side, mesh: wall, door: d, isAnswer, fixed: side === 'n' });
  });

  // the wall behind him, which did not exist before and is the one that closes
  {
    const mb = wallMat.clone();
    // this wall gets its own, more visible plank lines: it is the one that closes on
    // him, and a smooth field tells him nothing about it moving until it touches him
    mb.map = plankTexture('#101828', 'rgba(130,170,235,0.30)', '#22314f');
    mb.map.repeat.set(3.2, 2.4);
    mb.map.needsUpdate = true;
    const back = box(R * 2, H, 0.12, mb);
    back.position.set(0, H / 2, R);
    // the same gold line as the other three: this is the wall that closes on him, and
    // in a dark room an unlit wall coming at his back is invisible until it touches him
    const backEdge = box(R * 2, 0.045, 0.12, M.emissive(0xf0c67a, 1.5));
    backEdge.position.set(0, H / 2 - 0.03, 0);
    back.add(backEdge);
    // edges he can actually see move: the junction with the floor, the two corners, and
    // a mid-height seam. a lit wall with no edges is a blue field - it tells him nothing
    // about the room taking his space until it is touching him
    const edgeMat = M.emissive(0xf0c67a, 0.9);
    const baseLine = box(R * 2, 0.035, 0.03, edgeMat);
    baseLine.position.set(0, 0.018 - H / 2, -0.062);
    back.add(baseLine);
    for (const sx of [-1, 1]) {
      const corner = box(0.035, H, 0.03, edgeMat);
      corner.position.set(sx * (R - 0.02), 0, -0.062);
      back.add(corner);
    }
    const seam = box(R * 2, 0.02, 0.03, M.emissive(0xf0c67a, 0.45));
    seam.position.set(0, 1.02 - H / 2, -0.062);
    back.add(seam);
    // its own faint light, a child of the wall so it travels with it: the surface coming
    // at his back is lit because it is moving, not because the room is bright
    const backLamp = new THREE.PointLight(0x7fa6ff, 2.2, 3.4, 1.8);
    backLamp.position.set(0, 0.3, -0.5);
    back.add(backLamp);
    // and a floor of its own light, so it never reads as a black frame even before the
    // lamp reaches it: a surface that is faintly lit reads as moving when it moves
    mb.emissive = new THREE.Color(0x0b1428);
    mb.emissiveIntensity = 0.9;
    // dust off the wall's top edge: the one thing in this room that is always moving,
    // so even between the steps the wall is not a still picture. it is a child of the
    // wall, so it comes at him with the wall.
    {
      const N = 84;
      const dg = new THREE.BufferGeometry();
      dustPos = new Float32Array(N * 3);
      dustV = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        dustPos[i * 3] = (Math.random() * 2 - 1) * (R - 0.12);
        dustPos[i * 3 + 1] = (Math.random() * 2 - 1) * (H / 2);
        dustPos[i * 3 + 2] = 0;
        dustV[i] = 0.10 + Math.random() * 0.16;
      }
      dg.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
      dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0xe6d6b4, size: 0.024, transparent: true, opacity: 0.55, depthWrite: false, sizeAttenuation: true }));
      dust.position.set(0, 0, -0.09);
      back.add(dust);
    }
    g.add(back);
    walls.push({ side: 's', mesh: back, door: null, isAnswer: false, fixed: false });
  }


  // no table: the pieces are scattered on the floor, as he asked
  // the four wall colliders are made once and moved, never replaced: the engine
  // holds the level's own array by reference, so swapping the array leaves it
  // reading the old one
  const wallCols = [
    { x1: 0, x2: 0, z1: 0, z2: 0 }, { x1: 0, x2: 0, z1: 0, z2: 0 },
    { x1: 0, x2: 0, z1: 0, z2: 0 }, { x1: 0, x2: 0, z1: 0, z2: 0 }
  ];
  wallCols.forEach(c => lvl.colliders.push(c));

  // each piece carries its own crop of the logo, cut from one big copy of it, so
  // the piece in his hand can be matched to the slot it belongs in
  let LOGO_BIG = null;
  const tileCache = [];
  const logoTile = (i) => {
    if (tileCache[i]) return tileCache[i];
    if (!LOGO_BIG) {
      LOGO_BIG = document.createElement('canvas');
      LOGO_BIG.width = 768; LOGO_BIG.height = 512;
      const lx = LOGO_BIG.getContext('2d');
      lx.fillStyle = '#0b1424'; lx.fillRect(0, 0, 768, 512);
      if (LOGO_READY) {
        const sc = Math.min((768 - 16) / LOGO.width, (512 - 16) / LOGO.height);
        lx.drawImage(LOGO, (768 - LOGO.width * sc) / 2, (512 - LOGO.height * sc) / 2, LOGO.width * sc, LOGO.height * sc);
      }
    }
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const g2 = c.getContext('2d');
    const col = i % COLS, row = Math.floor(i / COLS);
    g2.drawImage(LOGO_BIG, col * 128, row * 128, 128, 128, 0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = ANISO;
    return (tileCache[i] = t);
  };

  // 24 pieces scattered across the floor, re-scattered every run, each carrying its
  // own crop of the logo so he can see which slot it belongs in
  const pieceGeo = new THREE.BoxGeometry(0.19, 0.014, 0.19);
  // on a near-black floor a dull chip disappears: the pieces carry their own faint gold
  // edge and a lit face, so they are findable at a glance in a room that is closing in
  const pieceSide = new THREE.MeshStandardMaterial({ color: 0xd8c49a, roughness: 0.55, metalness: 0.25, emissive: 0x6b4f22, emissiveIntensity: 0.55 });
  const pieces = [];
  {
    const scatter = [];
    let guard = 0;
    while (scatter.length < PIECES && guard++ < 6000) {
      // kept clear of the walls the room closes with: a piece left behind a moving
      // wall is a piece he can never reach, and the room has to stay solvable
      const x = (Math.random() * 2 - 1) * (R - 1.15);
      const z = (Math.random() * 2 - 1) * (R - 1.15);
      if (Math.hypot(x - lvl.spawn.x, z - lvl.spawn.z) < 0.7) continue;
      if (x < -R + 0.9) continue;
      if (scatter.some(q => Math.hypot(q[0] - x, q[1] - z) < 0.30)) continue;
      scatter.push([x, z]);
    }
    while (scatter.length < PIECES) scatter.push([(Math.random() * 2 - 1) * (R - 0.6), (Math.random() * 2 - 1) * (R - 0.6)]);
    for (let i = 0; i < PIECES; i++) {
      const p = new THREE.Mesh(pieceGeo, pieceSide);
      const [px, pz] = scatter[i];
      p.position.set(px, 0.008 + i * 0.0006, pz);
      p.rotation.y = Math.random() * Math.PI * 2;
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.175, 0.175),
        new THREE.MeshStandardMaterial({ map: logoTile(i), roughness: 0.7, emissive: 0xffffff, emissiveMap: logoTile(i), emissiveIntensity: 0.35 }));
      face.rotation.x = -Math.PI / 2;
      face.position.y = 0.0085;
      p.add(face);
      p.userData.index = i;
      g.add(p);
      pieces.push(p);
    }
  }

  // ---- one picture in the room, on the west wall, which he spawns turned toward
  // (there used to be a second, cloth-covered copy on the east wall: two pictures to
  // fill is one too many, and a blank gold rectangle beside the real board reads as a
  // placeholder)
  const pic = pictureTexture(answerSide, 1, 1, COLS, ROWS, 0);
  const boardMat = new THREE.MeshStandardMaterial({ map: pic.tex, roughness: 0.72, metalness: 0.04 });
  const board = new THREE.Mesh(new THREE.PlaneGeometry(1.50, 0.86), boardMat);
  board.position.set(-R + 0.09, 1.52, -0.25);
  board.rotation.y = Math.PI / 2;
  g.add(board);
  const boardFrame = box(0.05, 0.98, 1.62, trimMat);
  boardFrame.position.set(-R + 0.06, 1.52, -0.25);
  g.add(boardFrame);

  // ---- the clock: a thin ring on the east wall, not in his face
  const clockMat = new THREE.MeshBasicMaterial({ map: clockFace(TOTAL, TOTAL), transparent: true, toneMapped: false });
  const clock = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), clockMat);
  clock.position.set(R - 0.10, 2.46, 0.35);
  clock.rotation.y = -Math.PI / 2;
  g.add(clock);
  let clockT = 0;

  // ---- light: wide and warm, no hard shadow
  g.add(new THREE.HemisphereLight(0xc9dcff, 0x1b2436, 2.15));
  // the skylight is the only daylight in the room, so it is the only real source:
  // a warm cone down through the opening, and a pool on the floor under it
  const spot = new THREE.SpotLight(0xcfe0ff, 34, 10, 0.66, 0.6, 1.2);
  spot.position.set(holeX, H + 0.4, holeZ);
  spot.target.position.set(holeX * 0.6, 0, holeZ * 0.6);
  g.add(spot); g.add(spot.target);
  const poolC = document.createElement('canvas');
  poolC.width = poolC.height = 256;
  const pc = poolC.getContext('2d');
  const pg = pc.createRadialGradient(128, 128, 8, 128, 128, 126);
  pg.addColorStop(0, 'rgba(255,236,196,0.55)');
  pg.addColorStop(0.55, 'rgba(255,228,178,0.20)');
  pg.addColorStop(1, 'rgba(255,228,178,0)');
  pc.fillStyle = pg; pc.fillRect(0, 0, 256, 256);
  const poolTex = new THREE.CanvasTexture(poolC);
  poolTex.colorSpace = THREE.SRGBColorSpace;
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6),
    new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, toneMapped: false }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(holeX * 0.7, 0.015, holeZ * 0.7);
  g.add(pool);
  // one low fill light, warm and weak, so the far corners fall away instead of
  // sitting at the same brightness as everything else
  // one cold blue wash from the skylight and the board's own gold: the room is dark,
  // and the only warm thing in it is the thing he has to read
  g.add(light(0, 0x8fb2ff, 7.5, 14, new THREE.Vector3(0, 2.9, 0.2)));
  // a warm lamp in the middle of the room: not enough to break the palette, enough that
  // it is a room he wants to stand in rather than a cold box
  g.add(light(3, 0xffdcb8, 3.2, 9, new THREE.Vector3(0.4, 1.9, 0.4)));
  // a second cold light low and behind, so the wall coming at his back is readable
  // before it is close enough to touch
  g.add(light(1, 0x5d86d8, 1.5, 7, new THREE.Vector3(0, 1.2, R - 0.6)));
  g.add(light(2, 0xffc978, 1.7, 3.6, new THREE.Vector3(-R + 0.9, 1.9, 0)));

  // ---- state
  // null, not false: the pickup guard and the slot both test against null, so a
  // false initial value read as 'already holding' and no piece could ever be taken
  let held = null;
  let placed = 0;
  let timeLeft = TOTAL;
  // what the clock shows: the time until the walls reach him where he stands,
  // from the gap and the rate they are closing. the lose still fires on the
  // fixed timer, so this is a readout and never a second trigger.
  let shownLeft = TOTAL;
  let prevShrink = 0;
  let shrink = 0;
  let stepFrom = 0, stepTo = 0, stepT = 1;   // stepT 1 = sitting still
  let breathing = 0;      // after zero: the room backs off before the clock runs again
  let done = false;
  let takenPieces = 0;
  lvl._exiting = false;   // the answer door has been opened: not the same state as a finished picture

  const hand = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.014, 0.19), pieceSide);
  hand.visible = false;
  g.add(hand);

  const redrawPicture = () => {
    const p2 = pictureTexture(answerSide, 1, 1, COLS, ROWS, placed);
    boardMat.map.dispose();
    boardMat.map = p2.tex;
    boardMat.needsUpdate = true;
  };

  const refreshClock = () => {
    clockMat.map.dispose();
    clockMat.map = clockFace(shownLeft, TOTAL);
    clockMat.needsUpdate = true;
  };

  // every piece is its own target on the floor, and every slot on the board is its
  // own target: no single "place" button that finds the piece a home
  const ghostMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
  pieces.forEach((p, i) => {
    interact(lvl, p, T('w2p_take'), () => {
      if (done || lvl._lost) return;
      if (held !== null) { game.toast(T('w2p_holding'), 1100); return; }
      held = i;
      p.visible = false;
      hand.visible = true;
      if (hand.material) {
        if (hand.material.map) hand.material.map.dispose();
        hand.material.map = logoTile(i);
        hand.material.needsUpdate = true;
      }
      game.audio.click();
      game.toast(T('w2p_held'), 1100);
    }, { id: 'p' + i, hit: false, pickup: true });
  });

  const slotW = 1.50 / COLS, slotH = 0.86 / ROWS;
  for (let i = 0; i < PIECES; i++) {
    const col = i % COLS, row = Math.floor(i / COLS);
    const hit = box(0.20, 0.19, 0.20, ghostMat);
    // the picture is on a plane turned +90 about Y, so its texture runs from the +z end
    // of the board to the -z end: column 0 of the picture is at +z. the slots counted
    // columns from -z, so every slot sat under the mirrored cell - a player who put a
    // piece exactly where its fragment shows on the picture was placing it in the wrong
    // slot, and a wrong slot is a lost room. that is the "every placement sends me back"
    // report: the placement was right and the scoring was mirrored.
    hit.position.set(-R + 0.16, 1.52 + (0.43 - (row + 0.5) * slotH), -0.25 - ((col + 0.5) * slotW - 0.75));
    g.add(hit);
    interact(lvl, hit, T('w2p_place'), () => {
      if (done || lvl._lost) return;
      if (held === null) { game.toast(T('w2p_empty'), 1100); return; }
      if (held === i) {
        placed++;
        held = null;
        hand.visible = false;
        redrawPicture();
        game.audio.click();
        if (placed >= PIECES) {
          done = true;
          lvl._done = true;
          game.audio.chime();
          game.toast(T('w2p_done'), 1600);
        }
      } else {
        // a wrong cell is not a lost run: it costs him the seconds he spent, not the
        // whole attempt. he keeps the piece and tries again, and the clock keeps running.
        // only the clock ends this room.
        game.toast(T('w2p_wrong'), 1400);
        game.audio.buzz();
      }
    }, { id: 's' + i, hit: false });
  }

  // the target: while he carries a piece and stands within reach of the board, the cell
  // that piece belongs in lights up with its own fragment. he asked for a clear target:
  // the room should show him where the piece goes instead of making him guess. it is
  // there only in reach of the board and never with empty hands, so it is a target and
  // not a join-the-dots key.
  const focusRing = glowSprite(0xffd98a, 0.55, 0.0);
  focusRing.visible = false;
  g.add(focusRing);
  const _fpos = new THREE.Vector3();

  const hint = new THREE.Group();
  hint.visible = false;
  g.add(hint);
  // a dark backing first: the board is cream, and a lit fragment added on top of cream
  // washes out to a white square. the tile reads because the fragment sits in a dark cell.
  const hintBack = new THREE.Mesh(new THREE.PlaneGeometry(slotW - 0.010, slotH - 0.010),
    new THREE.MeshBasicMaterial({ color: 0x0a1220, transparent: true, opacity: 0.82, depthWrite: false, toneMapped: false }));
  hintBack.rotation.y = Math.PI / 2;
  hintBack.position.x = -0.004;
  hint.add(hintBack);
  const hintFace = new THREE.Mesh(new THREE.PlaneGeometry(slotW - 0.014, slotH - 0.014),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false }));
  hintFace.rotation.y = Math.PI / 2;
  hint.add(hintFace);
  const hintLineMat = M.emissive(0xffd98a, 2.0);
  for (const [w, h, dy, dz] of [[slotW + 0.02, 0.012, slotH / 2, 0], [slotW + 0.02, 0.012, -slotH / 2, 0], [0.012, slotH + 0.02, 0, slotW / 2], [0.012, slotH + 0.02, 0, -slotW / 2]]) {
    const ln = box(0.012, h, w, hintLineMat);
    ln.position.set(0, dy, dz);
    hint.add(ln);
  }

  // ---- four doors, identical, one per wall. the picture says which
  doorMeshes.forEach((d, i) => {
    interact(lvl, d.leaf, T('act_door'), () => {
      // _exiting, not _done: the 24th placement sets _done, and a door that refuses
      // on _done means the moment the picture is finished every door in the room is
      // dead - he cannot leave, cannot lose and cannot reset. the guard is here so the
      // exit cannot fire twice, which is what it should always have been.
      if (lvl._exiting) return;
      if (placed < PIECES) { game.toast(T('w2p_shut'), 1300); game.audio.buzz(); return; }
      if (d.isAnswer) {
        lvl._exiting = true;
        game.audio.door();
        d.strip.material.emissiveIntensity = 2.2;
        tween(lvl, 1.5, k => {
          if (d.white && d.white.leaf) swingLeaf(d.white.leaf, -1.15 * k);
          else d.leaf.position.z = 0.02 - k * 1.2;
        });
        game.choose('w2p', 'wall', { label: T('w2p_name') });
        setTimeout(() => game.goto(game.nextId('w2p'), { variant: 'pressure' }), 1700);
      } else {
        // the wrong door is shut, and says so once. it costs time, never the run
        game.audio.buzz();
        game.toast(T('w2p_shut'), 1300);
        timeLeft = Math.max(20, timeLeft - 20);
        refreshClock();
      }
    }, { id: 'd' + i });
  });

  // a test hook, not a game feature: the harness has to be able to put the clock
  // near zero without standing in the room for five minutes
  lvl.debugSet = (o = {}) => {
    if (o.timeLeft !== undefined) { timeLeft = o.timeLeft; refreshClock(); }
    if (o.shrink !== undefined) shrink = o.shrink;
    return lvl.debugState();
  };
  lvl.debugState = () => ({
    answer: answerSide, placed, held, hint: !!hint.visible, exiting: !!lvl._exiting, timeLeft: +timeLeft.toFixed(1), shown: +shownLeft.toFixed(1),
    across: +((R - shrink) * 2).toFixed(2), shrinkRaw: +shrink.toFixed(3), total: TOTAL,
    wallDist: walls.reduce((o, w) => {
      const v = (w.side === 'n' || w.side === 's') ? w.mesh.position.z : w.mesh.position.x;
      o[w.side] = +Math.abs(v).toFixed(2); return o;
    }, {}),
    shrink: +shrink.toFixed(2), done, doors: doorMeshes.map(d => d.side)
  });

  lvl.onEnter = () => {
    game.fadeFromBlack(1400);
    game.setLevelTitle(T('w2p_name'), 2);
  };

  // losing is one event with two triggers, as he put it: the walls reach him, or
  // the clock reaches zero and the walls are there anyway. both go back to the
  // very start of the game
  const lose = () => {
    if (lvl._lost || lvl._done) return;
    lvl._lost = true;
    game.audio.buzz();
    game.toast(T('w2p_lost'), 1600);
    // the room deals again; it does not send him back to the maze. a player who has
    // already cleared the maze should never be made to clear it again just to see what
    // is behind the door he opened. a lost room restarts that room, the same way a wrong
    // door re-deals the hedge maze.
    setTimeout(() => { try { game.goto('w2p', { variant: 'pressure' }); } catch (e) { } }, 1000);
  };

  // one step of the wall: a low knock under it, and dust off the top edge. the sound is
  // the cue that carries when the wall is behind him and the frame cannot show it.
  const wallStep = () => {
    try {
      game.audio.tone({ freq: 54, dur: 0.6, gain: 0.11, type: 'sine', attack: 0.02 });
      game.audio.noise({ freq: 190, dur: 0.5, gain: 0.06, filter: 'lowpass', q: 0.7 });
    } catch (e) { }
    if (dustPos) {
      const n = dustPos.length / 3;
      for (let i = 0; i < n; i += 2) {
        dustPos[i * 3 + 1] = H / 2 - Math.random() * 0.45;
        dustPos[i * 3] = (Math.random() * 2 - 1) * (R - 0.12);
        dustV[i] = 0.34 + Math.random() * 0.38;
      }
    }
  };

  lvl.update = (dt) => {
    runTweens(lvl, dt);
    // the logo decodes after the level is built: repaint once it is ready
    if (LOGO_READY && !lvl._logoDrawn) { lvl._logoDrawn = true; try { redrawPicture(); } catch (e) { } }

    // the room closes in while the clock runs, and stops at the floor it leaves
    if (!lvl._done) {
      if (breathing > 0) {
        breathing -= dt;
        if (breathing <= 0) { timeLeft = TOTAL; refreshClock(); }
      } else if (timeLeft > 0) {
        timeLeft -= dt;
        const spent = Math.min(1, Math.max(0, (TOTAL - timeLeft) / TOTAL));
        // where the wall should be, and the last rung of the ladder it has passed
        const raw = TRAVEL * travelCurve(spent);
        const rung = Math.floor(raw / STEP + 1e-6) * STEP;
        if (stepT >= 1 && rung > shrink + 1e-4) {
          stepFrom = shrink;
          stepTo = Math.min(rung, shrink + STEP);
          stepT = 0;
          wallStep();
        }
        if (stepT < 1) {
          stepT = Math.min(1, stepT + dt / 0.55);
          const k = stepT < 0.5 ? 2 * stepT * stepT : 1 - Math.pow(-2 * stepT + 2, 2) / 2;
          shrink = stepFrom + (stepTo - stepFrom) * k;
        }
        // the readout is the time until the walls reach him where he stands: walk
        // the same closing curve forward until it covers the gap he has left. the
        // rate is not constant, so an instantaneous rate would flatter him badly
        // near the end, which is exactly when he is reading it.
        const pp = game.engine ? game.engine.pos : null;
        const half = R - shrink;
        const gap = pp ? Math.max(0, Math.min(half - Math.abs(pp.x), half - Math.abs(pp.z))) : half;
        // the shrink at which a wall plane would pass him where he stands
        const need = pp ? R - Math.max(Math.abs(pp.x), Math.abs(pp.z)) : R;
        if (need > TRAVEL * travelCurve(1)) {
          // the room stops before it reaches him: the clock is the only thing that
          // ends this run, so the readout is the clock
          shownLeft = timeLeft;
        } else {
          let lo = spent, hi = 1;
          for (let i = 0; i < 26; i++) {
            const mid = (lo + hi) / 2;
            if (TRAVEL * travelCurve(mid) < need) lo = mid; else hi = mid;
          }
          shownLeft = Math.max(0, Math.min(timeLeft, (hi - spent) * TOTAL));
        }
        clockT += dt;
        if (clockT > 0.25) { clockT = 0; refreshClock(); }
        if (timeLeft <= 0) { timeLeft = 0; refreshClock(); lose(); }
      }
    }

    // move the four walls, their doors, the panel and the clock with them
    const off = shrink;
    for (const w of walls) {
      if (w.fixed) continue;                    // the front wall with the three doors
      if (w.side === 's') w.mesh.position.z = R - off;
      if (w.side === 'e') w.mesh.position.x = R - off;
      if (w.side === 'w') w.mesh.position.x = -R + off;
    }
    // the clock rides the east wall; the board rides the west one. one picture in the
    // room, on the wall he spawns turned toward
    clock.position.x = R - off - 0.09;
    board.position.x = -R + off + 0.09; boardFrame.position.x = -R + off + 0.06;

    // the dust keeps falling, so the wall is never a still picture
    if (dustPos) {
      const n = dustPos.length / 3;
      for (let i = 0; i < n; i++) {
        dustPos[i * 3 + 1] -= dustV[i] * dt;
        if (dustPos[i * 3 + 1] < -H / 2) {
          dustPos[i * 3 + 1] = H / 2;
          dustPos[i * 3] = (Math.random() * 2 - 1) * (R - 0.12);
          dustV[i] = 0.10 + Math.random() * 0.16;
        }
      }
      if (dust.geometry.attributes.position) dust.geometry.attributes.position.needsUpdate = true;
    }

    // the piece the engine would hand him if he pressed: lit on the floor, so he can
    // see which one the button means before he presses it
    const fo = game.engine ? game.engine.focus : null;
    if (fo && fo.pickup && fo.enabled !== false && held === null && !done && !lvl._lost) {
      const fo2 = fo.hitbox || fo.object;
      if (fo2) {
        fo2.updateWorldMatrix(true, false);
        fo2.getWorldPosition(_fpos);
        focusRing.position.set(_fpos.x, 0.045, _fpos.z);
        focusRing.material.opacity = 0.55 + 0.15 * Math.sin(clockT * 6);
        focusRing.visible = true;
      }
    } else focusRing.visible = false;

    // the target cell: with a piece in hand, and only within reach of the board
    let showHint = false;
    if (held !== null && !done && !lvl._lost) {
      const hp = game.engine ? game.engine.pos : null;
      if (hp && Math.hypot(hp.x - board.position.x, hp.z - board.position.z) < 3.2) showHint = true;
    }
    if (showHint) {
      const hcol = held % COLS, hrow = Math.floor(held / COLS);
      hint.position.set(board.position.x + 0.018, 1.52 + (0.43 - (hrow + 0.5) * slotH), -0.25 - ((hcol + 0.5) * slotW - 0.75));
      const htex = logoTile(held);
      if (hintFace.material.map !== htex) { hintFace.material.map = htex; hintFace.material.needsUpdate = true; }
      hintBack.material.opacity = 0.70 + 0.22 * (0.5 + 0.5 * Math.sin(clockT * 5.0));
    }
    hint.visible = showHint;

    // the pieces lie on the floor and stay where they fell
    // the walls are what the player collides with, and they move with the room
    const lo = -R + off, hi = R - off;
    // contact: the room has taken the space he was standing in
    if (!lvl._lost && !lvl._done) {
      const p = game.engine.pos;
      if (p.x < lo + 0.16 || p.x > hi - 0.16 || p.z < lo + 0.16 || p.z > hi - 0.16) lose();
    }
    wallCols[0].x1 = lo - 0.4; wallCols[0].x2 = lo; wallCols[0].z1 = lo - 0.4; wallCols[0].z2 = hi + 0.4;
    wallCols[1].x1 = hi; wallCols[1].x2 = hi + 0.4; wallCols[1].z1 = lo - 0.4; wallCols[1].z2 = hi + 0.4;
    wallCols[2].x1 = lo - 0.4; wallCols[2].x2 = hi + 0.4; wallCols[2].z1 = lo - 0.4; wallCols[2].z2 = lo;
    wallCols[3].x1 = lo - 0.4; wallCols[3].x2 = hi + 0.4; wallCols[3].z1 = hi; wallCols[3].z2 = hi + 0.4;

    // the piece in his hand sits low in the frame, so it reads as carried
    // (tested against null: piece 0 is a real piece and 0 is falsy)
    if (held !== null) {
      const cam = game.engine.camera;
      const v = new THREE.Vector3(0.16, -0.17, -0.42).applyMatrix4(cam.matrixWorld);
      hand.position.copy(v);
      hand.quaternion.copy(cam.quaternion);
    }
  };

  return lvl;
}
