import * as THREE from '../vendor/three.module.js?v=20261224d';
import { M, box, textPlane } from '../kit.js?v=20261224d';
import { glowSprite, clamp, lerp } from '../util.js?v=20261224d';
import { interact, tween, runTweens, light } from '../levels.js?v=20261224d';
import { darkRecess } from './white-door.js?v=20261224d';

/* =========================================================
   WORLD 6 — اللي جاي وراك  (the thing that comes behind you)
   Basel's design, 22 Dec: a huge ball runs behind you, nine doors stand around
   the hall and one opens, and the choice is the shape that was on the door you
   came in through. A stone board gives the rule, not the shape.

   palette: sand, warm brown, grey-green, gold. one ceiling opening, soft shadow,
   no red, no shake, no violence: the ball stops you, it never kills you.
   ========================================================= */

const SHAPES = ['eye', 'eye_bare', 'knot', 'knot_double', 'spiral', 'crescent', 'triangle', 'key', 'star'];

// every shape drawn once, as a silhouette: the plate on a door and the plate on
// the corner stand are the same drawing at the same size, so a player compares
// two pictures rather than two descriptions
function shapeCanvas(kind, size, color, bg) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d');
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, size, size); }
  x.strokeStyle = color; x.fillStyle = color;
  x.lineWidth = size * 0.055; x.lineCap = 'round'; x.lineJoin = 'round';
  const s = size, m = s / 2;
  const k = s / 256;
  const path = () => { x.beginPath(); };
  if (kind === 'eye' || kind === 'eye_bare') {
    path();
    x.moveTo(34 * k, m); x.quadraticCurveTo(m, 60 * k, 222 * k, m);
    x.quadraticCurveTo(m, 196 * k, 34 * k, m); x.closePath(); x.stroke();
    if (kind === 'eye') { path(); x.arc(m, m, 26 * k, 0, 7); x.fill(); }
  } else if (kind === 'knot' || kind === 'knot_double') {
    path(); x.arc(m - 26 * k, m, 52 * k, 0, 7); x.stroke();
    path(); x.arc(m + 26 * k, m, 52 * k, 0, 7); x.stroke();
    if (kind === 'knot_double') { path(); x.arc(m, m + 34 * k, 30 * k, 0, 7); x.stroke(); }
  } else if (kind === 'spiral') {
    path();
    for (let i = 0; i < 220; i++) {
      const a = i * 0.09, r = 6 * k + i * 0.42 * k;
      const px = m + Math.cos(a) * r, py = m + Math.sin(a) * r;
      if (i === 0) x.moveTo(px, py); else x.lineTo(px, py);
    }
    x.stroke();
  } else if (kind === 'crescent') {
    path(); x.arc(m, m, 82 * k, 0.5, 5.8); x.stroke();
    path(); x.arc(m + 20 * k, m, 60 * k, 0.6, 5.7); x.stroke();
  } else if (kind === 'triangle') {
    path(); x.moveTo(m, 44 * k); x.lineTo(210 * k, 196 * k); x.lineTo(46 * k, 196 * k); x.closePath(); x.stroke();
    path(); x.arc(m, 150 * k, 16 * k, 0, 7); x.fill();
  } else if (kind === 'key') {
    path(); x.arc(84 * k, 96 * k, 34 * k, 0, 7); x.stroke();
    path(); x.moveTo(84 * k, 130 * k); x.lineTo(84 * k, 196 * k); x.stroke();
    path(); x.moveTo(84 * k, 176 * k); x.lineTo(132 * k, 176 * k); x.stroke();
    path(); x.moveTo(84 * k, 196 * k); x.lineTo(124 * k, 196 * k); x.stroke();
  } else if (kind === 'star') {
    path();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, r = (i % 2 ? 44 : 96) * k;
      const px = m + Math.cos(a) * r, py = m + Math.sin(a) * r;
      if (i === 0) x.moveTo(px, py); else x.lineTo(px, py);
    }
    x.closePath(); x.stroke();
  }
  return c;
}

function plateMesh(kind, size, color) {
  const tex = new THREE.CanvasTexture(shapeCanvas(kind, 256, color || '#f0c67a'));
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, opacity: 0.96 });
  return new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
}

// sand: warm, fine, no pattern that repeats at a metre
function sandTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#141b28'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    const v = 26 + Math.random() * 34;
    x.fillStyle = 'rgba(' + v + ',' + (v - 22) + ',' + (v - 58) + ',' + (0.05 + Math.random() * 0.12) + ')';
    x.fillRect(Math.random() * 512, Math.random() * 512, 1.6, 1.6);
  }
  for (let i = 0; i < 40; i++) {
    x.strokeStyle = 'rgba(120,160,220,0.06)'; x.lineWidth = 1 + Math.random() * 3;
    x.beginPath();
    const y0 = Math.random() * 512;
    x.moveTo(0, y0);
    x.bezierCurveTo(170, y0 + (Math.random() - 0.5) * 40, 340, y0 + (Math.random() - 0.5) * 40, 512, y0 + (Math.random() - 0.5) * 20);
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(6, 6);
  return t;
}

function stoneTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#101828'; x.fillRect(0, 0, 512, 512);
  const rows = 8, h = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * 60;
    for (let i = -1; i < 5; i++) {
      const bw = 128, bx = i * bw + off, by = r * h;
      const v = 20 + Math.random() * 26;
      x.fillStyle = 'rgb(' + Math.round(v) + ',' + Math.round(v + 8) + ',' + Math.round(v + 26) + ')';
      x.fillRect(bx + 2, by + 2, bw - 4, h - 4);
      x.strokeStyle = 'rgba(120,170,235,0.22)'; x.lineWidth = 2;
      x.strokeRect(bx + 2, by + 2, bw - 4, h - 4);
    }
  }
  for (let i = 0; i < 2600; i++) {
    x.fillStyle = 'rgba(120,170,235,' + (Math.random() * 0.07).toFixed(3) + ')';
    x.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(8, 2);
  return t;
}

export function worldBall(game) {
  const T = game.T;
  const lvl = { id: 'w6', tweens: [], interactables: [], colliders: [], group: new THREE.Group(), ambience: 'calm' };
  const g = lvl.group;

  const R = 8.4;              // hall radius: 16.8 m across, a walk, not a stadium
  const H = 4.6;
  const DOOR_W = 1.34, DOOR_H = 2.36;

  lvl.bounds = { x1: -R - 1.2, x2: R + 1.2, z1: -R - 1.2, z2: R + 1.2 };
  // the hall is round: an axis-aligned box cannot say that, so the wall answers for
  // itself through a grid collider, the same contract the hedge maze uses
  lvl.colliders.push({ grid: { blocked: (x, z) => Math.hypot(x, z) > R - 0.42 } });
  // the board and the corner stand are furniture: a player who walks through them
  // reads the room as a picture, not a place
  lvl.colliders.push({ x1: -2.62, x2: -1.78, z1: 1.72, z2: 2.28 });
  lvl.colliders.push({ x1: 2.26, x2: 2.54, z1: 1.26, z2: 1.54 });
  lvl.spawn = { x: 0, z: 3.4, yaw: 0, pitch: 0 };

  // ---- palette
  const sandMat = new THREE.MeshStandardMaterial({ map: sandTexture(), roughness: 0.96, metalness: 0.02, color: 0x33405c });
  const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTexture(), roughness: 0.92, metalness: 0.04, color: 0x54689a, side: THREE.BackSide });
  const trimMat = M.metal(0xc9a15a, 0.42, 0.8, 0.9);
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 0.8, metalness: 0.05 });
  const woodLit = new THREE.MeshStandardMaterial({ color: 0x5c432c, roughness: 0.74, metalness: 0.06 });

  // ---- floor and wall
  const floor = new THREE.Mesh(new THREE.CircleGeometry(R + 0.4, 56), sandMat);
  floor.rotation.x = -Math.PI / 2;
  g.add(floor);
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 56, 1, true), stoneMat);
  wall.position.y = H / 2;
  g.add(wall);
  // the ceiling is dark stone with one opening: the room is lit from above, so the
  // ball's shadow is what tells the player where it is
  const ceil = new THREE.Mesh(new THREE.CircleGeometry(R + 0.4, 48), new THREE.MeshStandardMaterial({ color: 0x0a1018, roughness: 0.98 }));
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = H;
  g.add(ceil);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(1.5, 32), M.emissive(0x9fc0ff, 0.95));
  hole.rotation.x = Math.PI / 2;
  hole.position.y = H - 0.02;
  g.add(hole);

  // a gold line at eye height all the way round: in a sand room with a soft wall,
  // the ring is what makes the wall read as a wall and the doors read as doors
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.02, R - 0.02, 0.035, 56, 1, true), M.emissive(0xf0c67a, 1.25));
  ring.position.y = 2.1;
  ring.material.side = THREE.BackSide;
  g.add(ring);

  // ---- the shape that decides it
  const entryShape = SHAPES[Math.floor(Math.random() * SHAPES.length)];
  const doorShapes = SHAPES.slice();
  const answerIdx = Math.floor(Math.random() * 9);
  // the right shape sits on exactly one door; the other eight are the rest of the
  // vocabulary, so a player who reads the reference has one door and no ambiguity
  doorShapes.splice(answerIdx, 1, entryShape);

  // ---- nine doors round the hall, the entry behind the player
  const doors = [];
  const doorLeafMat = new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 0.78, metalness: 0.06 });
  for (let i = 0; i < 9; i++) {
    const th = (20 + i * 36) * Math.PI / 180;
    const px = Math.sin(th) * (R - 0.12), pz = Math.cos(th) * (R - 0.12);
    const grp = new THREE.Group();
    grp.position.set(px, 0, pz);
    grp.rotation.y = th + Math.PI;

    const recess = darkRecess(DOOR_W + 0.16, DOOR_H + 0.1, 1.2);
    recess.position.set(0, (DOOR_H + 0.1) / 2, -0.5);
    grp.add(recess);

    const frame = box(DOOR_W + 0.26, DOOR_H + 0.16, 0.10, trimMat);
    frame.position.set(0, (DOOR_H + 0.16) / 2, -0.02);
    grp.add(frame);

    const leaf = box(DOOR_W, DOOR_H, 0.09, doorLeafMat.clone());
    leaf.position.set(0, DOOR_H / 2, 0.02);
    grp.add(leaf);
    // a door is a door even when it is shut: the panel lines stop it reading as a
    // flat slab of wood at arm's length
    for (const py of [0.55, 1.18, 1.85]) {
      const line = box(DOOR_W - 0.16, 0.03, 0.012, M.emissive(0x2a1c10, 0.25));
      line.position.set(0, py - DOOR_H / 2, 0.07);
      leaf.add(line);
    }
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.2, 8), trimMat);
    handle.rotation.z = Math.PI / 2;
    handle.position.set(DOOR_W / 2 - 0.16, 1.02, 0.08);
    grp.add(handle);

    // the shape plate: gold on dark stone, lit, at the height the eye lands
    const plateBg = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.86), M.basic(0x141a16, 1));
    plateBg.position.set(0, 1.62, 0.075);
    grp.add(plateBg);
    const plate = plateMesh(doorShapes[i], 0.78, '#f0c67a');
    plate.position.set(0, 1.62, 0.082);
    grp.add(plate);
    const plateGlow = glowSprite(0xf0c67a, 1.5, 0.10);
    plateGlow.position.set(0, 1.62, 0.14);
    grp.add(plateGlow);

    g.add(grp);
    doors.push({ i, th, grp, leaf, plate, plateGlow, shape: doorShapes[i], isAnswer: i === answerIdx, open: false });
  }

  // ---- the door he came in through, behind him, sealed: it carries the shape the
  // choice is based on. rooms shuffle, so the previous room's door cannot be relied
  // on to exist; the doorway he just walked out of is the one door that always does
  const entryGrp = new THREE.Group();
  entryGrp.position.set(0, 0, R - 0.12);
  entryGrp.rotation.y = Math.PI;
  {
    const frame = box(DOOR_W + 0.3, DOOR_H + 0.2, 0.12, trimMat);
    frame.position.set(0, (DOOR_H + 0.2) / 2, 0);
    entryGrp.add(frame);
    const leaf = box(DOOR_W, DOOR_H, 0.10, woodMat);
    leaf.position.set(0, DOOR_H / 2, 0.03);
    entryGrp.add(leaf);
    const plateBg = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.96), M.basic(0x141a16, 1));
    plateBg.position.set(0, 1.66, 0.09);
    entryGrp.add(plateBg);
    const plate = plateMesh(entryShape, 0.88, '#f6dca4');
    plate.position.set(0, 1.66, 0.096);
    entryGrp.add(plate);
    const glow = glowSprite(0xf6dca4, 1.9, 0.16);
    glow.position.set(0, 1.66, 0.16);
    entryGrp.add(glow);
    g.add(entryGrp);
  }

  // ---- the stone board: the rule, not the shape
  // the board stands off the centre and off the line between the spawn and the far
  // doors: in a chase room the player has to hold the doors and the ball in one look,
  // and a lectern in the middle of the hall costs him exactly that. it is also a
  // lectern at waist height, not a plate at door height, so it can never be read as a
  // tenth door in a room whose whole puzzle is telling nine doors apart
  const boardGrp = new THREE.Group();
  // in frame from the spawn: at -2.35 it sat outside the phone's horizontal field and
  // the clue was cut in half, which is scenery rather than a clue. this is inside the
  // frame at 844x390 with the whole line readable, and still off the door line.
  boardGrp.position.set(-0.78, 0, 1.12);
  boardGrp.rotation.y = 0.30;
  {
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.38, 0.62, 14), M.metal(0x6b6a56, 0.7, 0.25, 0.5));
    plinth.position.y = 0.31;
    boardGrp.add(plinth);
    const slab = box(1.10, 0.74, 0.09, M.metal(0x7a7860, 0.72, 0.2, 0.45));
    slab.position.set(0, 0.98, 0.03);
    slab.rotation.x = -0.34;
    boardGrp.add(slab);
    const txt = textPlane(T('w6_board'), { pw: 1.02, ph: 0.66, bg: '#0d1210', color: '#f0d9a6', glow: 'rgba(240,198,122,0.55)', size: 46, grid: false });
    txt.position.set(0, 0.99, 0.115);
    txt.rotation.x = -0.34;
    boardGrp.add(txt);
    g.add(boardGrp);
  }

  // ---- the corner plate: the same shape as the entry, on a stand beside the board,
  // so the reference can be read from the middle of the hall instead of by turning
  // his back on the ball
  const standGrp = new THREE.Group();
  standGrp.position.set(2.4, 0, 1.4);
  standGrp.rotation.y = 0.5;
  {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 1.12, 10), trimMat);
    post.position.y = 0.56;
    standGrp.add(post);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.05, 14), trimMat);
    foot.position.y = 0.03;
    standGrp.add(foot);
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.72), M.basic(0x141a16, 1));
    bg.position.set(0, 1.34, 0);
    standGrp.add(bg);
    const pl = plateMesh(entryShape, 0.66, '#f6dca4');
    pl.position.set(0, 1.34, 0.006);
    standGrp.add(pl);
    g.add(standGrp);
  }
  lvl._stand = standGrp;

  // ---- the ball
  const BALL_R = 1.0;
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(BALL_R, 32, 24),
    new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.86, metalness: 0.14, emissive: 0x121a28, emissiveIntensity: 0.85 })
  );
  ball.position.set(0, BALL_R, -6.4);
  g.add(ball);
  // a seam round the ball, so its roll is readable at a glance: a smooth dark sphere
  // on sand looks like a stone sitting still until it is on top of you
  const seam = new THREE.Mesh(new THREE.TorusGeometry(BALL_R * 0.995, 0.028, 8, 48), M.metal(0x6d6a5e, 0.6, 0.5, 0.6));
  seam.rotation.x = Math.PI / 2;
  ball.add(seam);
  // a brass band: on a dark floor a dark ball is a stone until it moves, and the band
  // is what makes it read as a rolling thing at a glance on a phone
  const band = new THREE.Mesh(new THREE.TorusGeometry(BALL_R * 0.99, 0.045, 10, 56), M.metal(0xc9a15a, 0.35, 0.9, 1.1));
  ball.add(band);
  const ballGlow = glowSprite(0x8fb2ff, 4.0, 0.10);
  ballGlow.position.y = 0.1;
  ball.add(ballGlow);

  // its shadow: a soft dark disc that stays on the floor, which is the only cue a
  // player looking at the doors gets about where it is
  const shC = document.createElement('canvas');
  shC.width = shC.height = 128;
  const shX = shC.getContext('2d');
  const shG = shX.createRadialGradient(64, 64, 6, 64, 64, 62);
  shG.addColorStop(0, 'rgba(20,16,10,0.62)');
  shG.addColorStop(0.6, 'rgba(20,16,10,0.26)');
  shG.addColorStop(1, 'rgba(20,16,10,0)');
  shX.fillStyle = shG; shX.fillRect(0, 0, 128, 128);
  const shadowTex = new THREE.CanvasTexture(shC);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(BALL_R * 3.4, BALL_R * 3.4),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.9 }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  g.add(shadow);

  // ---- light: one opening overhead, warm and wide, and a cool fill so the wall
  // never goes flat
  g.add(new THREE.HemisphereLight(0xc9dcff, 0x0b1020, 2.0));
  const sun = new THREE.SpotLight(0xcfe0ff, 30, 16, 0.9, 0.7, 1.3);
  sun.position.set(0, H - 0.2, 0);
  sun.target.position.set(0, 0, 0);
  g.add(sun); g.add(sun.target);
  g.add(light(0, 0x8fb2ff, 5.0, 20, new THREE.Vector3(0, 3.4, 4.5)));
  g.add(light(1, 0xffc978, 2.2, 6.0, new THREE.Vector3(-1.2, 1.9, 0.2)));
  g.add(light(2, 0x8fb2ff, 2.4, 14, new THREE.Vector3(4.2, 2.0, -3.0)));

  // ---- state
  let pinned = 0;          // seconds left of being stopped by the ball
  let pinX = 0, pinZ = 0;
  let wrongs = 0;
  let hinted = false;
  let elapsed = 0;
  let pulseT = 0;
  let done = false;
  let caught = 0;

  const pin = () => {
    if (pinned > 0 || done) return;
    pinned = 5.0;
    caught++;
    const p = game.engine.pos;
    pinX = p.x; pinZ = p.z;
    game.audio.impact();
    game.toast(T('w6_caught'), 1700);
    // it backs off after it has stopped you: the room costs seconds, never the run
    const dx = ball.position.x - p.x, dz = ball.position.z - p.z;
    const d = Math.hypot(dx, dz) || 1;
    ball.position.x = p.x + dx / d * 5.4;
    ball.position.z = p.z + dz / d * 5.4;
  };

  const wrong = (d) => {
    if (done) return;
    wrongs++;
    game.audio.buzz();
    game.toast(T('w6_wrong'), 1400);
    // the wrong door costs ground, not the attempt: the ball closes the gap the
    // player spent walking to a door that was never going to open
    const p = game.engine.pos;
    const dx = p.x - ball.position.x, dz = p.z - ball.position.z;
    const dd = Math.hypot(dx, dz) || 1;
    ball.position.x = p.x - dx / dd * 4.4;
    ball.position.z = p.z - dz / dd * 4.4;
  };

  doors.forEach(d => {
    interact(lvl, d.leaf, T('w6_door'), () => {
      if (done) return;
      if (!d.isAnswer) { wrong(d); return; }
      done = true;
      game.audio.door();
      d.plateGlow.material.opacity = 0.5;
      tween(lvl, 1.4, k => {
        d.leaf.rotation.y = -1.15 * k;
        d.leaf.position.x = -DOOR_W * 0.42 * k;
      });
      game.choose('w6', 'ball', { label: T('w6_name') });
      setTimeout(() => { try { game.goto(game.nextId('w6'), {}); } catch (e) { } }, 1700);
    }, { id: 'door' + d.i });
  });

  interact(lvl, entryGrp, T('w6_entry'), () => {
    game.audio.click();
    game.toast(T('w6_entry_said'), 1900);
  }, { id: 'entry' });

  lvl.onEnter = () => {
    game.fadeFromBlack(1200);
    game.setLevelTitle(T('w6_name'), 6);
  };

  lvl.debugState = () => ({
    entry: entryShape, answer: answerIdx, answerShape: entryShape,
    doors: doors.map(d => d.shape), wrongs, caught, pinned: +pinned.toFixed(1),
    ballDist: +Math.hypot(ball.position.x - game.engine.pos.x, ball.position.z - game.engine.pos.z).toFixed(2),
    elapsed: +elapsed.toFixed(1), hinted, done
  });

  lvl.update = (dt) => {
    runTweens(lvl, dt);
    if (done) return;
    elapsed += dt;
    const p = game.engine.pos;

    // the ball
    const dx = p.x - ball.position.x, dz = p.z - ball.position.z;
    const dist = Math.hypot(dx, dz) || 1e-3;
    if (pinned <= 0) {
      // it circles the hall and closes, the way the document has it: it comes round
      // to his side and then takes ground radially. a ball that beelines at the player
      // makes a room he cannot work in; one that orbits gives him a rhythm he can
      // read and a gap he can use, which is what makes the shape comparison possible
      const prevX = ball.position.x, prevZ = ball.position.z;
      let br = Math.hypot(prevX, prevZ) || 6;
      let bth = Math.atan2(prevX, prevZ);
      const pr = Math.hypot(p.x, p.z);
      const pth = Math.atan2(p.x, p.z);
      let dth = pth - bth;
      while (dth > Math.PI) dth -= Math.PI * 2;
      while (dth < -Math.PI) dth += Math.PI * 2;
      const thSpeed = 0.30;
      const rSpeed = dist < 3.2 ? 1.05 : dist > 8 ? 0.95 : 0.62;
      bth += clamp(dth, -thSpeed * dt, thSpeed * dt);
      br += clamp(pr - br, -rSpeed * dt, rSpeed * dt);
      br = Math.max(0.9, Math.min(R - 1.2, br));
      ball.position.x = Math.sin(bth) * br;
      ball.position.z = Math.cos(bth) * br;
      // roll about the axis across its direction of travel
      const mx = ball.position.x - prevX, mz = ball.position.z - prevZ;
      const ml = Math.hypot(mx, mz) || 1e-6;
      const ax = new THREE.Vector3(mz / ml, 0, -mx / ml);
      ball.rotateOnWorldAxis(ax, ml / BALL_R);
      if (dist < 1.42) pin();
    } else {
      pinned -= dt;
      // held where it caught him: a room that lets you walk out of the pin is a
      // room that never cost anything
      p.x = pinX; p.z = pinZ;
      if (game.engine.vel) game.engine.vel.set(0, 0);
      if (pinned <= 0) { game.toast(T('w6_freed'), 1200); game.audio.uiTick(); }
    }
    shadow.position.x = ball.position.x;
    shadow.position.z = ball.position.z;
    const k = clamp(1 - (dist - 1) / 9, 0.18, 1);
    shadow.material.opacity = 0.35 + 0.55 * k;
    shadow.scale.setScalar(0.9 + 0.2 * k);

    // it is heard before it is seen: a low beat while it is close, never a jump scare
    pulseT -= dt;
    if (pulseT <= 0 && dist < 5.5 && pinned <= 0) {
      pulseT = 1.15;
      game.audio.tone({ freq: 92, dur: 0.28, gain: 0.05 + 0.06 * k, type: 'sine', attack: 0.04 });
    }

    // the corner plate breathes a little so the reference is found before the rule is
    lvl._stand.rotation.y = 0.5 + Math.sin(elapsed * 0.5) * 0.02;

    // the hint the document asks for: after a minute and a half the right door's
    // plate pulses once, and only when he is near it, so the room narrows the search
    // without ever naming the answer
    if (!hinted && elapsed > 90) {
      hinted = true;
      const d = doors[answerIdx];
      const near = Math.hypot(p.x - d.grp.position.x, p.z - d.grp.position.z) < 4.2;
      if (near) {
        d.plateGlow.material.opacity = 0.45;
        setTimeout(() => { if (!done) d.plateGlow.material.opacity = 0.10; }, 700);
      }
    }
    if (hinted) {
      const d = doors[answerIdx];
      const near = Math.hypot(p.x - d.grp.position.x, p.z - d.grp.position.z) < 4.2;
      d.plateGlow.material.opacity = near ? 0.16 + 0.1 * Math.sin(elapsed * 3) : 0.10;
    }
  };

  return lvl;
}
