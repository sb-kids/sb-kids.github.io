import * as THREE from '../vendor/three.module.js?v=20261224e';
import { M, box, makeDoor } from '../kit.js?v=20261224e';
import { glowSprite, clamp, lerp, screenTexture } from '../util.js?v=20261224e';
import { interact, tween, runTweens, light } from '../levels.js?v=20261224e';
import { mergeGeometries } from '../addons/BufferGeometryUtils.js?v=20261224e';

/* =========================================================
   WORLD 4 — الأرض اللي بتقع  (the floor that gives way)
   Basel's design, 22 Dec 23:08: «الاوضه اللي بعديها الارض بتقع و ليك اماكن معينه
   تقف فيها ولازم تلحق قبل ما الارض تقع ويكون اللغز مثلا عباره عن انوار علي
   الشاشه بنمت معين لازم تحفظه و تضيفه و يطلعلك لون الباب المطلوب».

   So: a floor of stone tiles that gives way under him, a handful of stones that
   never fall and that he has to reach in time, and a pattern of lights on a
   screen he has to watch and repeat, which tells him the colour of the door.
   Three doors, one colour, and the floor is the clock.

   The room is read from the middle: the console stands on the one island at the
   centre, the three doors are on the far wall, and the player spawns on the
   south island. Both crossings are over floor that is going away.

   palette: navy and near-black stone, cold blue light, gold only on the things
   he must read — the console's pads, the safe stones' rims, the door lights.
   ========================================================= */

const COLS = 8, ROWS = 8;
const PITCH = 1.76;          // centre-to-centre
const TILE = 1.70;           // the stone itself, so a seam shows between tiles
const THICK = 0.16;
const HX = 7.45;             // half width of the room
const HZ = 7.75;             // half length
const H = 6.2;               // ceiling
const X0 = (i) => (i - (COLS - 1) / 2) * PITCH;
const Z0 = (j) => (j - (ROWS - 1) / 2) * PITCH;

// stones that never fall: the island he spawns on, the island the console stands
// on, and the threshold in front of the three doors. Everything else gives way.
const SAFE = new Set([
  '3,7', '4,7', '3,6', '4,6',      // spawn island
  '3,3', '4,3', '3,4', '4,4',      // the console island
  '2,0', '3,0', '4,0', '5,0'       // the doors' threshold
]);

const DOOR_COLORS = [
  { key: 'blue', hex: 0x2f7fff, word: 'أزرق', en: 'blue' },
  { key: 'gold', hex: 0xf0c67a, word: 'دهبي', en: 'gold' },
  { key: 'white', hex: 0xf2f5fb, word: 'أبيض', en: 'white' }
];

export function worldFloor(game) {
  const T = game.T;
  const lvl = { id: 'w4', tweens: [], interactables: [], colliders: [], group: new THREE.Group(), ambience: 'alarm' };
  lvl.fog = { color: 0x03060e, density: 0.030 };
  const g = lvl.group;

  // the walkable frame: the outer walls, not the tiles. a tile that has gone is a
  // hole he falls through, which is the room's own test, not the engine's.
  lvl.bounds = { x1: -6.95, x2: 6.95, z1: -6.95, z2: 6.95 };
  lvl.spawn = { x: 0, z: 5.3, yaw: 0, pitch: -0.06 };

  // ---- shell: four walls and a ceiling, and under the floor, nothing
  const wallMat = M.panel('#2f4a6b', 5, 2);
  const mkWall = (w, x, z, ry) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, H), wallMat);
    m.position.set(x, H / 2, z); m.rotation.y = ry; g.add(m);
    return m;
  };
  mkWall(HX * 2, 0, -HZ, 0);
  mkWall(HX * 2, 0, HZ, Math.PI);
  mkWall(HZ * 2, -HX, 0, Math.PI / 2);
  mkWall(HZ * 2, HX, 0, -Math.PI / 2);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(HX * 2, HZ * 2), M.metal(0x16203a, 0.75, 0.4, 0.5));
  ceil.rotation.x = Math.PI / 2; ceil.position.y = H; g.add(ceil);

  // a gold line at the head of every wall and one at the floor line: in a dark room
  // the walls have to be legible, and they are what tells him where the edge is
  const trim = M.emissive(0xc9a15a, 1.0);
  const trimDim = M.emissive(0x2a5588, 0.9);
  for (const [w, x, z, ry] of [[HX * 2, 0, -HZ + 0.02, 0], [HX * 2, 0, HZ - 0.02, 0], [HZ * 2, -HX + 0.02, 0, Math.PI / 2], [HZ * 2, HX - 0.02, 0, -Math.PI / 2]]) {
    const a = box(w, 0.05, 0.05, trim); a.position.set(x, H - 0.12, z); a.rotation.y = ry; g.add(a);
    const b = box(w, 0.03, 0.04, trimDim); b.position.set(x, 0.35, z); b.rotation.y = ry; g.add(b);
  }

  // ---- the void under the floor: something has to be under a hole, or the hole
  // reads as a texture that did not load
  const voidMat = new THREE.MeshBasicMaterial({ color: 0x02040a });
  const pit = new THREE.Mesh(new THREE.PlaneGeometry(HX * 2 + 6, HZ * 2 + 6), voidMat);
  pit.rotation.x = -Math.PI / 2; pit.position.y = -9; g.add(pit);
  {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d');
    const rg = x.createRadialGradient(128, 128, 4, 128, 128, 126);
    rg.addColorStop(0, 'rgba(70,120,200,0.30)');
    rg.addColorStop(0.5, 'rgba(30,60,120,0.10)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = rg; x.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(20, 20),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
    halo.rotation.x = -Math.PI / 2; halo.position.y = -8.9; g.add(halo);
  }

  // ---- light: one cold source over the island, one over the doors, gold on the
  // console. four point lights, no shadows, no bloom.
  g.add(new THREE.HemisphereLight(0xb4d0ff, 0x22304c, 4.90));
  g.add(light(0, 0xcfe0ff, 34.0, 22, new THREE.Vector3(0, 4.6, 0.4)));
  g.add(light(1, 0x6f97e0, 16.0, 17, new THREE.Vector3(0, 3.6, -6.4)));
  g.add(light(2, 0xffd199, 9.0, 9.0, new THREE.Vector3(0, 1.9, 0.9)));
  g.add(light(3, 0xcfe0ff, 26.0, 20, new THREE.Vector3(0, 4.4, -6.0)));

  // ---- the floor: eight by eight stones, on a grid he can read, each one able to
  // go. the safe stones carry a gold rim and sit a centimetre proud, so "here is
  // somewhere you can stand" is a thing he sees rather than a thing he is told.
  const tileMat = M.floor('#2b4166', 2, 2, 0.5);
  const safeMat = M.floor('#22344f', 2, 2, 0.55);
  const rimMat = M.emissive(0xf0c67a, 1.6);
  const warnMat = new THREE.MeshBasicMaterial({ color: 0xffb066, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const tiles = [];
  const byKey = new Map();
  const rimGeos = [];
  for (let j = 0; j < ROWS; j++) {
    for (let i = 0; i < COLS; i++) {
      const safe = SAFE.has(i + ',' + j);
      const m = new THREE.Mesh(new THREE.BoxGeometry(TILE, THICK, TILE), safe ? safeMat : tileMat);
      m.position.set(X0(i), safe ? 0.01 : 0, Z0(j));
      g.add(m);
      // the warning: a warm sheet on the stone's face, off until the stone starts
      // to give. one shared material, so every stone that is going pulses together
      const warn = new THREE.Mesh(new THREE.PlaneGeometry(TILE * 0.96, TILE * 0.96), warnMat);
      warn.rotation.x = -Math.PI / 2; warn.position.y = THICK / 2 + 0.006; warn.visible = false;
      m.add(warn);
      const t = { i, j, mesh: m, warn, safe, gone: false, warnAt: -1, fallAt: Infinity, falling: 0, shake: 0 };
      tiles.push(t); byKey.set(i + ',' + j, t);
      if (safe) {
        // the rim: four thin gold bars round the stone, and a low glow so it reads from
        // across a dark room. the bars of every safe stone are merged into one mesh at
        // the end of the loop: twelve stones times four bars is forty-eight draw calls
        // for a marking, and the safe stones never move, so nothing needs them separate
        for (const [w, d, dx, dz] of [[TILE, 0.05, 0, -TILE / 2 + 0.03], [TILE, 0.05, 0, TILE / 2 - 0.03], [0.05, TILE, -TILE / 2 + 0.03, 0], [0.05, TILE, TILE / 2 - 0.03, 0]]) {
          const rg = new THREE.BoxGeometry(w, 0.012, d);
          rg.translate(X0(i) + dx, 0.01 + THICK / 2 + 0.008, Z0(j) + dz);
          rimGeos.push(rg);
        }
        const gl = glowSprite(0xf0c67a, 1.5, 0.10);
        gl.position.set(0, THICK / 2 + 0.05, 0);
        m.add(gl);
      }
    }
  }

  if (rimGeos.length) {
    const merged = mergeGeometries(rimGeos, false);
    rimGeos.forEach(gg => gg.dispose());
    if (merged) g.add(new THREE.Mesh(merged, rimMat));
  }

  // ---- the console: a lectern on the island at the centre of the room. a screen
  // that shows the pattern, and nine pads under it that he presses the pattern back
  // into. it is the only warm thing in the room, because it is the only thing he has
  // to read.
  const consoleGrp = new THREE.Group();
  consoleGrp.position.set(0, 0, 0.15);
  g.add(consoleGrp);
  {
    const body = box(1.30, 0.66, 0.52, M.metal(0x1b2740, 0.55, 0.6, 0.8));
    body.position.set(0, 0.33, 0); consoleGrp.add(body);
    const foot = box(1.44, 0.05, 0.62, M.metal(0x2c3d55, 0.4, 0.9, 1.0));
    foot.position.set(0, 0.025, 0); consoleGrp.add(foot);
    const lip = box(1.30, 0.03, 0.03, M.emissive(0xc9a15a, 1.2));
    lip.position.set(0, 0.66, 0.26); consoleGrp.add(lip);
  }
  const deck = new THREE.Group();
  deck.position.set(0, 0.86, 0.10);
  deck.rotation.x = -0.42;
  consoleGrp.add(deck);
  {
    const slab = box(1.36, 0.88, 0.09, M.metal(0x111a2b, 0.5, 0.7, 0.9));
    deck.add(slab);
    const edge = box(1.40, 0.03, 0.11, M.emissive(0xc9a15a, 1.1));
    edge.position.set(0, 0.44, 0); deck.add(edge);
  }

  // the screen: one canvas, redrawn as the puzzle moves. the pattern is a 3 x 3
  // grid of cells, the same grid as the pads, so what he sees and what he presses
  // are the same shape.
  const SW = 512, SH = 190;
  const screenState = { cells: -1, lit: -1, input: [], caption: '', sub: '', tint: '#bfe6ff' };
  const scr = screenTexture(SW, SH, () => { });
  const drawScreen = () => {
    scr.redraw((x, w, h) => {
      x.fillStyle = '#04070f'; x.fillRect(0, 0, w, h);
      // the nine cells, as a read-out of the same grid he presses
      const gx = 16, gy = 10, cw = 96, ch = 46, gap = 6;
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          const idx = r * 3 + c;
          const px = gx + c * (cw + gap), py = gy + r * (ch + gap);
          const lit = screenState.lit === idx;
          const done = screenState.input.indexOf(idx) > -1;
          x.fillStyle = lit ? screenState.tint : (done ? 'rgba(240,198,122,0.30)' : 'rgba(120,170,235,0.09)');
          x.fillRect(px, py, cw, ch);
          x.strokeStyle = lit ? '#ffffff' : 'rgba(140,190,240,0.35)';
          x.lineWidth = lit ? 3 : 1.5;
          x.strokeRect(px + 1, py + 1, cw - 2, ch - 2);
        }
      }
      // the caption sits under the grid, in the panel's own frame
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.direction = 'rtl';
      x.fillStyle = '#e8f2ff';
      x.font = "700 30px Cairo, system-ui, sans-serif";
      x.shadowColor = 'rgba(120,200,255,0.65)'; x.shadowBlur = 12;
      x.fillText(screenState.caption || 'بص على النور، ورجّعه', w / 2, 168);
      x.shadowBlur = 0;
      x.fillStyle = '#f0c67a';
      x.font = "700 26px Cairo, system-ui, sans-serif";
      x.fillText(screenState.sub || '', w / 2, 30);
    });
  };
  drawScreen();
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.00, 0.37),
    new THREE.MeshBasicMaterial({ map: scr.texture, toneMapped: false }));
  screenMesh.position.set(0, 0.20, 0.055);
  deck.add(screenMesh);
  const screenGlow = glowSprite(0x8fd4ff, 1.5, 0.10);
  screenGlow.position.set(0, 0.20, 0.10);
  deck.add(screenGlow);

  // ---- nine pads. each carries its own material so it can light on its own, and
  // each is a real target: pressing the pattern back is nine presses, not one.
  const pads = [];
  const padGeo = new THREE.BoxGeometry(0.235, 0.235, 0.03);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const idx = r * 3 + c;
      const mat = new THREE.MeshStandardMaterial({
        color: 0x141d2e, emissive: 0xf0c67a, emissiveIntensity: 0.06, roughness: 0.5, metalness: 0.5
      });
      const p = new THREE.Mesh(padGeo, mat);
      p.position.set((c - 1) * 0.345, -0.09 - r * 0.145, 0.055);
      deck.add(p);
      const ring = box(0.255, 0.255, 0.008, M.emissive(0xc9a15a, 0.7));
      ring.position.copy(p.position); ring.position.z = 0.045;
      deck.add(ring);
      pads.push({ mesh: p, mat, idx });
    }
  }
  const setPadLit = (idx, amount) => {
    const p = pads[idx];
    if (!p) return;
    p.mat.emissiveIntensity = 0.06 + 1.9 * clamp(amount, 0, 1);
  };

  // ---- the puzzle state
  const STEP_LIT = 0.52, STEP_GAP = 0.26;
  let phase = 'idle';           // idle | playing | input | solved
  let seq = [];
  let input = [];
  let playT = 0, playIdx = 0, playCell = -1;
  let answer = Math.floor(Math.random() * DOOR_COLORS.length);
  let wrongT = 0;

  const newSequence = () => {
    const out = [];
    while (out.length < 4) {
      const c = Math.floor(Math.random() * 9);
      if (out.length && out[out.length - 1] === c) continue;
      out.push(c);
    }
    return out;
  };

  const startPlayback = (keep) => {
    if (phase === 'solved') return;
    // a wrong press replays the pattern he was given, it does not deal him a new one:
    // the test is his memory, not his luck
    if (!keep) seq = newSequence();
    input = [];
    phase = 'playing';
    playT = 0; playIdx = 0; playCell = -1;
    screenState.caption = 'بص…';
    screenState.sub = '';
    screenState.input = [];
    screenState.lit = -1;
    drawScreen();
    game.audio.uiTick();
  };

  const wrong = (why) => {
    game.audio.buzz();
    game.toast(why || T('w4_wrong'), 1400);
    input = [];
    screenState.input = [];
    screenState.caption = 'غلط. بص تاني.';
    screenState.tint = '#ffb066';
    drawScreen();
    wrongT = 0.9;
    // a wrong press costs time, never the attempt: the pattern replays and he goes
    // again, while the floor keeps going away under him
    phase = 'idle';
  };

  const solved = () => {
    phase = 'solved';
    const col = DOOR_COLORS[answer];
    game.audio.chime();
    screenState.caption = T('w4_colour') + ': ' + col.word;
    screenState.sub = '';
    screenState.tint = '#f0c67a';
    screenState.lit = -1;
    drawScreen();
    game.toast(T('w4_colour') + ': ' + col.word, 2200);
    // the right door's light comes up to full, so the colour he was given is a thing
    // he can see across the room and not only a word he has to hold in his head
    doorLights[answer].glow.material.opacity = 0.75;
    doorLights[answer].bar.material = M.emissive(DOOR_COLORS[answer].hex, 3.0);
    for (const p of pads) setPadLit(p.idx, 0.35);
  };

  // ---- the screen and the nine pads are the puzzle. a pad press is one press:
  // the pattern goes back in cell by cell, and a wrong cell is not the end of the
  // attempt, it is the pattern again and more floor gone.
  interact(lvl, screenMesh, T('w4_watch'), () => {
    if (phase === 'playing') { game.toast(T('w4_wait'), 900); return; }
    if (phase === 'solved') { game.toast(T('w4_colour') + ': ' + DOOR_COLORS[answer].word, 1200); return; }
    startPlayback(false);
  }, { id: 'scr', hit: false });

  const pressPad = (idx) => {
    if (lvl._lost || lvl._exiting) return;
    const p = pads[idx];
    if (!p) return;
    if (phase === 'playing') { game.toast(T('w4_wait'), 900); return; }
    if (phase === 'solved') { game.toast(T('w4_colour') + ': ' + DOOR_COLORS[answer].word, 1200); return; }
    if (phase === 'idle') { startPlayback(false); return; }
    const want = seq[input.length];
    p.flash = 1;
    game.audio.click();
    input.push(idx);
    screenState.input = input.slice();
    if (idx !== want) { wrong(); return; }
    if (input.length >= seq.length) { solved(); return; }
    drawScreen();
  };
  pads.forEach((p) => {
    interact(lvl, p.mesh, T('w4_press'), () => pressPad(p.idx), { id: 'pad' + p.idx, hit: false });
  });

  // ---- the three doors, on the far wall, one colour each. the puzzle names a
  // colour; the doors are the only place that colour means anything.
  const doorLights = [];
  const doors = [];
  for (let k = 0; k < 3; k++) {
    const col = DOOR_COLORS[k];
    const x = (k - 1) * 3.15;
    const d = makeDoor({ w: 1.28, h: 2.28, glow: col.hex, led: col.hex });
    d.position.set(x, 0, -HZ + 0.08);
    g.add(d);
    const bar = box(1.28, 0.42, 0.07, M.emissive(col.hex, 0.8));
    bar.position.set(x, 2.55, -HZ + 0.14);
    g.add(bar);
    const gl = glowSprite(col.hex, 3.8, 0.34);
    gl.position.set(x, 2.18, -HZ + 0.34);
    g.add(gl);
    // a coloured wash on the floor at the door's foot: the colour has to be legible
    // from the middle of the room on a phone, not only up close
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const cx = c.getContext('2d');
    const rg = cx.createRadialGradient(64, 64, 2, 64, 64, 62);
    rg.addColorStop(0, 'rgba(255,255,255,0.55)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    cx.fillStyle = rg; cx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.5),
      new THREE.MeshBasicMaterial({ map: tex, color: col.hex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.45, toneMapped: false }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(x, 0.02, -HZ + 1.0);
    g.add(pool);
    doorLights.push({ bar, glow: gl, pool });
    interact(lvl, d, T('act_door'), () => onDoor(k), { id: 'door' + k });
    doors.push(d);
  }
  // the light behind the right door: gold, and only there. a door that opens onto
  // nothing is the same as a wall with a handle.
  const beyond = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.4),
    new THREE.MeshBasicMaterial({ color: 0xffe2ae, toneMapped: false, transparent: true, opacity: 0 }));
  beyond.position.set(0, 1.2, -HZ - 0.55);
  g.add(beyond);

  const onDoor = (k) => {
    if (lvl._exiting || lvl._lost) return;
    if (phase !== 'solved') {
      game.audio.buzz();
      game.toast(T('w4_need_colour'), 1500);
      return;
    }
    if (k !== answer) {
      // the wrong colour: seconds, not the attempt. four more stones start to give
      // where he can see them, and the pattern stands
      game.audio.buzz();
      game.toast(T('w4_wrong_door'), 1500);
      penalty(4);
      return;
    }
    lvl._exiting = true;
    game.audio.door();
    const d = doors[k];
    tween(lvl, 1.5, (kk) => {
      if (d.userData && d.userData.open) d.userData.open(kk);
      beyond.material.opacity = 0.92 * kk;
      beyond.position.z = -HZ - 0.55 + kk * 0.1;
      doorLights[k].glow.material.opacity = 0.20 + 0.6 * kk;
    });
    game.flash('#f0c67a', 240);
    game.choose('w4', 'floor', { label: T('w4_name') });
    setTimeout(() => { try { game.goto(game.nextId('w4'), {}); } catch (e) { } }, 1650);
  };

  // ---- the floor. every stone except the islands is on a schedule, and a stone he
  // stands on joins the front of it: the floor falls under him, which is what the
  // design asks for. the schedule is only ever moved earlier, never cancelled, and
  // no stone is allowed to go if it would cut him off from the console or the doors.
  const WARN = 1.35;         // how long a stone shakes before it goes
  const STEP_CRUMBLE = 1.7;  // the fuse a stone gets the moment he stands on it
  let clock = 0;
  let fallDrop = 0;
  {
    const loose = tiles.filter(t => !t.safe);
    for (let i = loose.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [loose[i], loose[j]] = [loose[j], loose[i]];
    }
    loose.forEach((t, n) => { t.fallAt = 12 + n * 1.35; });
  }

  const walkable = (i, j) => {
    if (i < 0 || j < 0 || i >= COLS || j >= ROWS) return false;
    const t = byKey.get(i + ',' + j);
    return !!t && !t.gone;
  };
  const reachFrom = (si, sj, targets) => {
    if (!walkable(si, sj)) return false;
    const seen = new Set([si + ',' + sj]);
    const q = [[si, sj]];
    let left = targets.length;
    const want = new Set(targets);
    while (q.length) {
      const [i, j] = q.shift();
      const k = i + ',' + j;
      if (want.has(k)) { if (--left <= 0) return true; }
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ni = i + di, nj = j + dj, nk = ni + ',' + nj;
        if (seen.has(nk) || !walkable(ni, nj)) continue;
        seen.add(nk); q.push([ni, nj]);
      }
    }
    return left <= 0;
  };
  const ISLAND = ['3,3', '4,3', '3,4', '4,4'];
  const THRESHOLD = ['2,0', '3,0', '4,0', '5,0'];

  const tileAt = (x, z) => {
    const i = clamp(Math.round(x / PITCH + (COLS - 1) / 2), 0, COLS - 1);
    const j = clamp(Math.round(z / PITCH + (ROWS - 1) / 2), 0, ROWS - 1);
    return byKey.get(i + ',' + j) || null;
  };

  // a stone that would cut him off does not go yet: the floor closes in, it does not
  // lock him out of the room he has to finish
  const canGo = (t) => {
    const p = game.engine.pos;
    const pi = Math.round(p.x / PITCH + (COLS - 1) / 2);
    const pj = Math.round(p.z / PITCH + (ROWS - 1) / 2);
    const was = t.gone;
    t.gone = true;
    const ok = reachFrom(pi, pj, ISLAND) && reachFrom(pi, pj, THRESHOLD);
    t.gone = was;
    return ok;
  };

  const dropTile = (t) => {
    if (t.gone || t.falling) return;
    const p = game.engine.pos;
    const on = tileAt(p.x, p.z) === t;
    // a stone that would cut him off from the console or from the doors waits. the
    // room takes the floor away; it does not take the room away from him.
    if (!on && !canGo(t)) {
      t.warnAt = -1; t.warn.visible = false;
      t.fallAt = clock + 4.5;
      t.mesh.position.set(X0(t.i), t.mesh.position.y, Z0(t.j));
      return;
    }
    t.gone = true;
    t.falling = 0.0001;
    game.audio.metal();
    if (on) fall();
  };

  const penalty = (n) => {
    const p = game.engine.pos;
    const cur = tileAt(p.x, p.z);
    const near = tiles
      .filter(t => !t.safe && !t.gone && t.warnAt < 0 && t !== cur)
      .sort((a, b) => Math.hypot(a.mesh.position.x - p.x, a.mesh.position.z - p.z) - Math.hypot(b.mesh.position.x - p.x, b.mesh.position.z - p.z));
    for (let i = 0; i < Math.min(n, near.length); i++) near[i].fallAt = Math.min(near[i].fallAt, clock + 0.1);
  };

  const fall = () => {
    if (lvl._lost || lvl._exiting) return;
    lvl._lost = true;
    game.audio.impact();
    game.flash('#02040a', 420);
    game.toast(T('w4_fell'), 1700);
    game.engine.setInputEnabled(false);
    fallDrop = 0;
    // the room deals again; it does not send him back to the maze
    setTimeout(() => { try { game.goto('w4', { variant: 'floor' }); } catch (e) { } }, 1350);
  };

  lvl.onEnter = () => {
    game.fadeFromBlack(1200);
    game.setLevelTitle(T('w4_name'), 4);
    setTimeout(() => { try { game.say(T('w4_intro'), 4200); } catch (e) { } }, 700);
  };

  lvl.update = (dt) => {
    runTweens(lvl, dt);

    if (lvl._lost) {
      // the drop is the whole message: the camera goes down through the hole he made
      fallDrop += dt * 7.2;
      const cam = game.engine.camera;
      cam.position.y = game.engine.eye - fallDrop;
      cam.rotation.z += dt * 0.5;
      return;
    }
    if (lvl._exiting) return;

    clock += dt;

    // ---- the pattern, played back one cell at a time
    if (phase === 'playing') {
      playT += dt;
      const span = STEP_LIT + STEP_GAP;
      const step = Math.floor(playT / span);
      if (step >= seq.length) {
        phase = 'input';
        playCell = -1;
        screenState.lit = -1;
        screenState.caption = 'دوس زيّ ما شفت';
        screenState.tint = '#bfe6ff';
        drawScreen();
      } else {
        const within = playT - step * span;
        const cell = within < STEP_LIT ? seq[step] : -1;
        if (cell !== playCell) {
          playCell = cell;
          screenState.lit = cell;
          if (cell >= 0) game.audio.tone({ freq: 520 + cell * 40, dur: 0.16, gain: 0.06, type: 'sine' });
          drawScreen();
        }
      }
    }
    if (wrongT > 0) {
      wrongT -= dt;
      if (wrongT <= 0) startPlayback(true);
    }

    // ---- pads: the flash of a press, and the cell that is lit in the playback
    for (const p of pads) {
      let v = p.flash || 0;
      if (phase === 'playing' && playCell === p.idx) v = 1;
      if (phase === 'solved') v = Math.max(v, 0.30);
      setPadLit(p.idx, v);
      p.flash = Math.max(0, (p.flash || 0) - dt * 3.2);
    }

    // the console explains itself: walk up to it and the pattern starts
    if (phase === 'idle' && !seq.length && !wrongT) {
      const c = game.engine.pos;
      if (Math.hypot(c.x, c.z - 0.15) < 3.0) startPlayback(false);
    }

    // ---- the floor: the stone he is standing on joins the front of the schedule
    const pos = game.engine.pos;
    const cur = tileAt(pos.x, pos.z);
    if (!cur || cur.gone) { fall(); return; }
    if (!cur.safe && !cur.falling && cur.warnAt < 0) {
      cur.fallAt = Math.min(cur.fallAt, clock + STEP_CRUMBLE);
    }

    let warnCount = 0;
    for (const t of tiles) {
      if (t.safe || t.gone) continue;
      if (t.falling > 0) {
        t.falling += dt / 0.85;
        const k = t.falling;
        t.mesh.position.y = -Math.pow(k, 2) * 7.5;
        t.mesh.rotation.x = k * 0.55;
        t.mesh.rotation.z = k * 0.35;
        if (k >= 1) { t.mesh.visible = false; t.falling = 0; }
        continue;
      }
      if (t.warnAt < 0 && clock >= t.fallAt) {
        t.warnAt = clock;
        t.warn.visible = true;
        game.audio.click();
      }
      if (t.warnAt >= 0) {
        warnCount++;
        const k = clamp((clock - t.warnAt) / WARN, 0, 1);
        t.mesh.position.x = X0(t.i) + (Math.random() - 0.5) * 0.03 * k;
        t.mesh.position.z = Z0(t.j) + (Math.random() - 0.5) * 0.03 * k;
        if (k >= 1) dropTile(t);
      }
    }
    // one shared warning sheet, so every stone that is going reads as going
    warnMat.opacity = 0.26 + 0.30 * (0.5 + 0.5 * Math.sin(clock * 14));

    // the door lights idle at a low breathe until the colour is named
    if (phase !== 'solved') {
      const b = 0.16 + 0.06 * Math.sin(clock * 2.2);
      for (const dl of doorLights) dl.glow.material.opacity = b;
    }
  };

  lvl.debugState = () => {
    const pos = game.engine.pos;
    const cur = tileAt(pos.x, pos.z);
    return {
      clock: +clock.toFixed(2), phase, seq: seq.join(''), input: input.join(''),
      answer, colour: DOOR_COLORS[answer].key,
      standing: cur ? cur.i + ',' + cur.j : null,
      standingSafe: !!(cur && cur.safe), standingGone: !!(cur && cur.gone),
      gone: tiles.filter(t => t.gone).length, warn: tiles.filter(t => t.warnAt >= 0 && !t.gone).length,
      lost: !!lvl._lost, exiting: !!lvl._exiting
    };
  };
  lvl.debugSet = (o = {}) => {
    if (o.fallAll) { for (const t of tiles) if (!t.safe) t.fallAt = 0; }
    if (o.press !== undefined) pressPad(o.press);
    if (o.door !== undefined) onDoor(o.door);
    if (o.start) startPlayback(false);
    return lvl.debugState();
  };

  return lvl;
}
