import * as THREE from '../vendor/three.module.js?v=f6be6881';
import { M, box, textPlane } from '../kit.js?v=f6be6881';
import { glowSprite, clamp, lerp } from '../util.js?v=f6be6881';
import { interact, tween, runTweens, light } from '../levels.js?v=f6be6881';
import { loadModel } from '../models.js?v=f6be6881';
import { MAZE } from './w1-maze-data.js?v=f6be6881';

/* =========================================================
   WORLD 1 — سور الشجر  (the hedge maze)
   Basel's own hand-drawn maze, loaded as a model, collided through a baked
   walkable mask. Dawn sky with cloud, a gravel floor, four trees carrying
   numbers, a wooden sign, a stone screen and three doors in the chamber at the
   far end. The mask, the spawn and the route come from test/bake-from-render.py.
   ========================================================= */

// A seamless noise field. Every blob is drawn again on the opposite edges, so
// the texture tiles without a join; single blobs left a visible grid of seams
// once the hedge walls were metres across, which is half of what Basel saw as
// "repeated and stretched".
function noiseTexture(base, spec, size = 256, rep = 6, blobs = 2600, rMin = 0.8, rMax = 2.6) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d');
  x.fillStyle = base;
  x.fillRect(0, 0, size, size);
  for (let i = 0; i < blobs; i++) {
    const px = Math.random() * size;
    const py = Math.random() * size;
    const r = rMin + Math.random() * (rMax - rMin);
    x.fillStyle = spec[i % spec.length];
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        if (px + dx < -r || px + dx > size + r || py + dy < -r || py + dy > size + r) continue;
        x.beginPath();
        x.arc(px + dx, py + dy, r, 0, Math.PI * 2);
        x.fill();
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rep, rep);
  return t;
}

// the hedge itself: coarse foliage clumps over a fine grain, both seamless
function hedgeTexture() {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d');
  x.fillStyle = '#3f4d2a';
  x.fillRect(0, 0, size, size);
  const blob = (n, cols, rMin, rMax, alpha) => {
    for (let i = 0; i < n; i++) {
      const px = Math.random() * size, py = Math.random() * size;
      const r = rMin + Math.random() * (rMax - rMin);
      x.fillStyle = cols[i % cols.length];
      x.globalAlpha = alpha;
      for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
        if (px + dx < -r || px + dx > size + r || py + dy < -r || py + dy > size + r) continue;
        x.beginPath(); x.arc(px + dx, py + dy, r, 0, Math.PI * 2); x.fill();
      }
    }
    x.globalAlpha = 1;
  };
  // soft, overlapping layers instead of hard dots: the first pass read as
  // polka dots on a hedge, which is the other half of "the tiling shows"
  blob(70, ['#384524', '#4e5c33'], 46, 96, 0.32);      // whole bushes
  blob(260, ['#33401f', '#516034'], 16, 40, 0.34);     // leaf masses
  blob(700, ['#5a6b3c', '#2c3819'], 5, 14, 0.3);       // leaf clusters
  blob(1500, ['#63763f', '#3a4824'], 1.2, 3.2, 0.22);  // grit
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, 1);
  t.anisotropy = 4;
  return t;
}

// a dawn sky with cloud, painted once into an equirect canvas: the gradient runs
// past the horizon instead of stopping at a line, and the cloud sits in bands so
// the top of the frame is never a flat wash
function skyTexture() {
  const W = 1024, H = 512;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0.00, '#7d9ec4');
  g.addColorStop(0.28, '#a8bcd2');
  g.addColorStop(0.48, '#dcc9ad');
  g.addColorStop(0.56, '#f0d3ab');
  g.addColorStop(0.62, '#e8c9a4');
  g.addColorStop(0.75, '#c9a887');
  g.addColorStop(1.00, '#8f7f6e');
  x.fillStyle = g; x.fillRect(0, 0, W, H);

  // cloud: soft overlapping blobs, denser overhead, thinning toward the horizon
  for (let i = 0; i < 190; i++) {
    const cy = Math.pow(Math.random(), 1.5) * H * 0.52;
    const cx = Math.random() * W;
    const r = 26 + Math.random() * 90;
    const a = 0.05 + Math.random() * 0.13 * (1 - cy / (H * 0.55));
    const rg = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    rg.addColorStop(0, 'rgba(255,247,235,' + a.toFixed(3) + ')');
    rg.addColorStop(1, 'rgba(255,247,235,0)');
    x.fillStyle = rg;
    x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill();
  }
  // a warm band low down, where the sun is coming up
  const warm = x.createRadialGradient(W * 0.62, H * 0.60, 0, W * 0.62, H * 0.60, W * 0.42);
  warm.addColorStop(0, 'rgba(255,226,180,0.5)');
  warm.addColorStop(1, 'rgba(255,226,180,0)');
  x.fillStyle = warm; x.fillRect(0, 0, W, H);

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
  return new THREE.CanvasTexture(c);
}

export function worldHedge(game) {
  const T = game.T;
  const lvl = { id: 'w1', tweens: [], interactables: [], colliders: [], group: new THREE.Group(), ambience: 'dawn' };
  const g = lvl.group;

  // ---- palette: olive hedge, warm sand, pale gold, stone grey
  const hedgeMat = new THREE.MeshStandardMaterial({
    map: hedgeTexture(),
    roughness: 0.98, metalness: 0.0, color: 0x93a074
  });
  // dirt, not grass: clods and grit, warm and matte
  const dirtTex = noiseTexture('#6a5540', ['#5b4834', '#7b644a', '#4c3c2c', '#84705a'], 256, 70, 3200, 1.2, 4.5);
  const gravelMat = new THREE.MeshStandardMaterial({
    map: dirtTex, color: 0x8b7660, roughness: 1.0, metalness: 0.0
  });
  const mazeFloorMat = new THREE.MeshStandardMaterial({
    map: noiseTexture('#6a5540', ['#5b4834', '#7b644a', '#4c3c2c', '#84705a'], 256, 18, 2600, 0.8, 3.0),
    color: 0x8d7862, roughness: 1.0, metalness: 0.0
  });
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0x3f5230, roughness: 0.96, metalness: 0.0, flatShading: true });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xa89c8a, roughness: 0.85, metalness: 0.0 });
  const polishedMat = new THREE.MeshStandardMaterial({ color: 0x8d8478, roughness: 0.22, metalness: 0.05 });
  const brassMat = M.metal(0xb08a4a, 0.35, 0.9, 1.0);
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6d543a, roughness: 0.8, metalness: 0.0 });

  // ---- sky, light
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, depthWrite: false, fog: false });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 48, 28), skyMat);
  sky.frustumCulled = false;
  g.add(sky);
  // Basel's autumn sky replaces the painted gradient when it loads: a photographed
  // forest has trunks at several distances, so the treeline has depth instead of
  // being one flat band
  new THREE.TextureLoader().load('assets/textures/sky-nebula-2k.jpg', (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    skyMat.map = tex;
    skyMat.needsUpdate = true;
  });
  g.add(new THREE.HemisphereLight(0xf2d9b8, 0x4a4436, 0.8));
  g.add(light(0, 0xffd9a8, 12, 70, new THREE.Vector3(-26, 18, 30)));
  g.add(light(0, 0x9fb0c8, 8, 50, new THREE.Vector3(24, 12, -20)));

  const halfW = MAZE.foot[0] / 2, halfD = MAZE.foot[1] / 2;
  lvl.bounds = { x1: -halfW - 2, x2: halfW + 2, z1: -halfD - 2, z2: halfD + 2 };
  // fog pulled to the sky's own horizon band: the old pale grey haze turned the
  // far treeline grey, which is the shard colour Basel saw
  lvl.fog = { color: 0x5aa2ba, density: 0.004 };

  // ---- ground, and a far treeline so the sand never runs to the edge of the world
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), gravelMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  g.add(ground);

  // the corridor floor of his model is the slab's own top face, so it comes out
  // hedge-green: a dirt plane just above it puts dirt under his feet without
  // touching the mesh
  const mazeFloor = new THREE.Mesh(new THREE.PlaneGeometry(MAZE.foot[0] + 0.8, MAZE.foot[1] + 0.8), mazeFloorMat);
  mazeFloor.rotation.x = -Math.PI / 2;
  mazeFloor.position.set(MAZE.x0 + MAZE.foot[0] / 2, 0.012, MAZE.z0 + MAZE.foot[1] / 2);
  g.add(mazeFloor);
  // ---- treeline
  // Three bands, each one merged into a single mesh: as separate crowns the far
  // band was 56 islands 13 m apart, and against a blue sky every lit facet
  // turned the pale grey of the fog, so the horizon read as broken shards
  // instead of a wood. Crowns are now packed until neighbours touch, cooled
  // toward the sky's own blue, and only yawed: a flattened clump rolled on all
  // three axes is a flat plate, and a flat plate on the skyline is a shard.
  const mergeParts = (parts) => {
    const pos = [], nor = [], col = [];
    const v = new THREE.Vector3(), nm = new THREE.Matrix3(), c = new THREE.Color();
    for (const part of parts) {
      const src = part.geo.index ? part.geo.toNonIndexed() : part.geo;
      const p = src.attributes.position, n = src.attributes.normal;
      nm.getNormalMatrix(part.mat);
      c.setHex(part.color);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(part.mat); pos.push(v.x, v.y, v.z);
        v.fromBufferAttribute(n, i).applyNormalMatrix(nm).normalize(); nor.push(v.x, v.y, v.z);
        col.push(c.r, c.g, c.b);
      }
      if (src !== part.geo) src.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeBoundingSphere();
    return geo;
  };
  // unlit on purpose: with the level's warm key light on it, every facet of the
  // far band blew out to a pale facet, and a pale facet on the skyline is a
  // shard. The shade is baked into the vertex colours instead, so the wood keeps
  // one calm tone and the fog alone lifts it toward the sky.
  const treeMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true });
  const lumpGeo = new THREE.IcosahedronGeometry(1, 0);
  const lumpVariants = [];
  for (let vi = 0; vi < 6; vi++) {
    const gv = lumpGeo.clone();
    const vp = gv.attributes.position;
    for (let i = 0; i < vp.count; i++) {
      vp.setXYZ(i, vp.getX(i) * (1 + (Math.random() - 0.5) * 0.3),
        vp.getY(i) * (1 + (Math.random() - 0.5) * 0.3),
        vp.getZ(i) * (1 + (Math.random() - 0.5) * 0.3));
    }
    gv.computeVertexNormals();
    lumpVariants.push(gv);
  }
  const trunkGeo = new THREE.CylinderGeometry(0.3, 0.55, 1, 5);
  const band = (count, r0, r1, h0, h1, base) => {
    const parts = [];
    const baseCol = new THREE.Color(base);
    for (let i = 0; i < count; i++) {
      // even spacing with a small yaw jitter, so the ring closes instead of
      // leaving gaps of bare sky between trees
      const a = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * (Math.PI * 2 / count) * 0.7;
      const r = r0 + Math.random() * (r1 - r0);
      const h = h0 + Math.random() * (h1 - h0);
      const px = Math.cos(a) * r, pz = Math.sin(a) * r;
      parts.push({
        geo: trunkGeo, color: 0x2b2a24,
        mat: new THREE.Matrix4().compose(new THREE.Vector3(px, h * 0.3, pz), new THREE.Quaternion(),
          new THREE.Vector3(1 + h * 0.02, h * 0.62, 1 + h * 0.02))
      });
      const lumps = 4 + (i % 3);
      for (let k = 0; k < lumps; k++) {
        const cr = h * (0.24 + Math.random() * 0.09);
        const ang = (k / lumps) * Math.PI * 2 + Math.random();
        const rr = h * (0.1 + Math.random() * 0.18);
        const hy = h * (0.52 + Math.random() * 0.2);
        parts.push({
          geo: lumpVariants[k % lumpVariants.length],
          color: baseCol.clone().multiplyScalar(0.84 + (hy / h) * 0.3 + (Math.random() - 0.5) * 0.14).getHex(),
          mat: new THREE.Matrix4().compose(
            new THREE.Vector3(px + Math.cos(ang) * rr, hy, pz + Math.sin(ang) * rr),
            new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6.283),
            new THREE.Vector3(cr, cr * (0.82 + Math.random() * 0.22), cr))
        });
      }
    }
    const mesh = new THREE.Mesh(mergeParts(parts), treeMat);
    mesh.frustumCulled = false;
    g.add(mesh);
  };
  // the near band stays low so its crowns sit at the hedge line rather than
  // alone against the sky; height grows with distance and the fog does the haze
  band(96, 42, 58, 4.5, 7.5, 0x2e3d36);
  band(120, 62, 90, 7, 11, 0x384b42);
  band(200, 94, 134, 7, 10, 0x425750);
  // a smooth ridge behind the trees. On its own the far band was a sawtooth of
  // single facets on the skyline, which is what reads as broken geometry; with a
  // soft hillside behind it the same crowns become texture instead of shards.
  {
    const R = 138, segs = 240, rows = 5;
    const cBot = new THREE.Color(0x28373b), cTop = new THREE.Color(0x35484d);
    const hAt = (a) => 10 + 4 * Math.sin(3 * a + 0.7) + 2.5 * Math.sin(7 * a + 2.1) + 1.5 * Math.sin(13 * a + 4.2);
    const pt = (i, j) => {
      const a = (i / segs) * Math.PI * 2, top = hAt(a);
      return [Math.cos(a) * R, -1 + (top + 1) * (j / rows), Math.sin(a) * R, j / rows];
    };
    const pos = [], col = [], c = new THREE.Color();
    const tri = (A, B, C) => {
      for (const v of [A, B, C]) {
        pos.push(v[0], v[1], v[2]);
        c.copy(cBot).lerp(cTop, v[3]);
        col.push(c.r, c.g, c.b);
      }
    };
    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < rows; j++) {
        tri(pt(i, j), pt(i + 1, j), pt(i, j + 1));
        tri(pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1));
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeBoundingSphere();
    const ridge = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: true, side: THREE.DoubleSide }));
    ridge.frustumCulled = false;
    g.add(ridge);
  }
  {
    const scrub = [];                            // low scrub between the trunks
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 46 + Math.random() * 34;
      const s = 0.9 + Math.random() * 1.5;
      scrub.push({
        geo: lumpVariants[i % lumpVariants.length], color: 0x2b3a33,
        mat: new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * r, 0.5 + Math.random() * 0.4, Math.sin(a) * r),
          new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6.283),
          new THREE.Vector3(s * 1.4, s * 0.7, s * 1.4))
      });
    }
    const mesh = new THREE.Mesh(mergeParts(scrub), treeMat);
    mesh.frustumCulled = false;
    g.add(mesh);
  }

  // ---- the walkable mask, baked from his top-down plan
  const rows = MAZE.rows;
  const grid = {
    w: MAZE.w, h: MAZE.h, cell: MAZE.cell,
    x0: MAZE.x0, z0: MAZE.z0,
    blocked(x, z) {
      const i = Math.floor((x - this.x0) / this.cell);
      const j = Math.floor((z - this.z0) / this.cell);
      if (i < 0 || j < 0 || i >= this.w || j >= this.h) return true;
      return rows[j].charAt(i) !== '1';
    }
  };
  lvl.colliders.push({ grid });

  // ---- his maze, as the model he sent
  loadModel('assets/models/maze-basel/maze.glb').then((root) => {
    if (!root) return;                 // loadModel resolves null when the file fails
    // the hedges stand 1.81 m above the floor at the footprint's own scale, and
    // the player's eye is 1.6 m: he would look straight over the maze. Stretch
    // the model upward only, so the hedges are 3 m and the footprint stays 58 m.
    const s = 3.0 / 123.825;
    const sy = 3.0 / 74.61;
    root.scale.set(s, sy, s);
    // his model is a slab with the hedges standing on it: the corridor floor is
    // 1.19 m up from the bottom of the mesh. Dropped onto the game's ground
    // without this lift the camera stands inside the slab, which is exactly the
    // wall of green every spawn frame has been showing.
    root.position.set(0, -(MAZE.floor / s) * sy, 0);
    const TILE = 2.1;    // metres of wall per hedge-texture tile
    root.traverse((o) => {
      if (o.isMesh) {
        const geo = o.geometry;
        const pos = geo.attributes.position, nor = geo.attributes.normal;
        const uv = new Float32Array(pos.count * 2);
        const col = new Float32Array(pos.count * 3);
        for (let i = 0; i < pos.count; i++) {
          const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
          const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i)), nz = Math.abs(nor.getZ(i));
          // project each vertex on its face's dominant axis, in metres: the
          // model's own UVs are per-face, which stretched the grain across every
          // wall no matter what repeat was set
          let u, v;
          if (ny >= nx && ny >= nz) { u = px; v = pz; }
          else if (nx >= nz) { u = pz; v = py; }
          else { u = px; v = py; }
          uv[i * 2] = (u * s) / TILE;
          uv[i * 2 + 1] = (v * s) / TILE;
          // a slow drift of shade over the wall, so the same patch of texture
          // never comes round twice at the same tone
          // wavelength of a metre or two, so the drift varies inside a wall face
          // instead of tinting a whole fifteen-metre wall one flat tone
          const h = Math.sin(px * 0.021 + pz * 0.017) * Math.cos(py * 0.024 + px * 0.013);
          const k = 0.8 + 0.2 * (h * 0.5 + 0.5) + (Math.random() - 0.5) * 0.07;
          col[i * 3] = k; col[i * 3 + 1] = k; col[i * 3 + 2] = k;
        }
        geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
        // Basel re-exported the mesh with the winding corrected (the Y-up change
        // has determinant +1, so the converter had no business flipping it), so
        // the faces light from the right side and no double-sided papering is
        // needed - that workaround was hiding inverted normals, not fixing them
        const m = hedgeMat.clone();
        m.vertexColors = true;
        m.color = new THREE.Color(0x9aa878);
        m.map = hedgeMat.map.clone();
        m.map.wrapS = m.map.wrapT = THREE.RepeatWrapping;
        m.map.repeat.set(1, 1);
        m.map.needsUpdate = true;
        o.material = m;
        o.castShadow = false;
        o.receiveShadow = false;
      }
    });
    g.add(root);
    const bb = new THREE.Box3().setFromObject(root);
    lvl._box = [bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z].map(v => +v.toFixed(1));
    lvl._meshes = [];
    root.traverse(o => { if (o.isMesh) lvl._meshes.push({ n: o.name, v: o.geometry.attributes.position.count }); });
  }).catch(() => {
    // the mask is the room's truth: if the model never arrives he still walks a maze
  });

  // ---- spawn on the baked cell, facing along the route from there. No override:
  // the bake knows which cell is inside the corridors, this file does not.
  let ri = 0;
  let bestD = Infinity;
  for (let i = 0; i < MAZE.path.length; i++) {
    const d = Math.hypot(MAZE.path[i][0] - MAZE.spawn[0], MAZE.path[i][1] - MAZE.spawn[1]);
    if (d < bestD) { bestD = d; ri = i; }
  }
  const s0 = MAZE.spawn;
  const ahead = MAZE.path[Math.min(ri + 8, MAZE.path.length - 1)];
  const yaw0 = Math.atan2(-(ahead[0] - s0[0]), -(ahead[1] - s0[1]));
  lvl.spawn = { x: s0[0], z: s0[1], yaw: yaw0, pitch: -0.02 };
  lvl._start = [s0[0], s0[1]];

  // ---- four trees with numbers, placed along his own route
  const path = MAZE.path;
  const at = (f) => path[Math.min(path.length - 1, Math.max(0, Math.round((path.length - 1) * f)))];
  const digits = ['3', '8', '4', '9'];
  const collected = new Set();
  const plate = (text, w = 0.46, h = 0.3) => {
    const p = new THREE.Group();
    const back = box(w + 0.08, h + 0.08, 0.04, brassMat);
    p.add(back);
    const face = textPlane(text, { w: 256, h: 168, bg: '#b08a4a', color: '#1d1508', size: 96, pw: w, ph: h });
    face.position.z = 0.03;
    p.add(face);
    return p;
  };
  [[0.16, 'front'], [0.38, 'back'], [0.58, 'high'], [0.80, 'ground']].forEach(([f, mode], i) => {
    // beside the corridor, not in it: a tree standing on the route point closed
    // the passage and stopped the walk dead at 66 m
    const pi0 = Math.round((path.length - 1) * f);
    const [rx, rz] = path[pi0];
    const [fx, fz] = path[Math.min(path.length - 1, pi0 + 4)];
    let tdx = fx - rx, tdz = fz - rz;
    const tdl = Math.hypot(tdx, tdz) || 1;
    tdx /= tdl; tdz /= tdl;
    let tpx = -tdz, tpz = tdx;
    if (!grid.blocked(rx + tpx * 1.5, rz + tpz * 1.5) && grid.blocked(rx - tpx * 1.5, rz - tpz * 1.5)) { tpx = -tpx; tpz = -tpz; }
    const x = rx + tpx * 1.0, z = rz + tpz * 1.0;
    const grp = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.46, 4.2, 10), woodMat);
    trunk.position.y = 2.1;
    grp.add(trunk);
    for (let k = 0; k < 6; k++) {
      const cm = canopyMat.clone();
      cm.color.offsetHSL((Math.random() - 0.5) * 0.02, 0, (Math.random() - 0.5) * 0.09);
      const r = 1.15 - k * 0.09;
      const canopy = new THREE.Mesh(new THREE.SphereGeometry(r, 7, 5), cm);
      const a = (k / 6) * Math.PI * 2 + Math.random();
      canopy.position.set(Math.cos(a) * 0.55, 3.5 + (k % 3) * 0.55, Math.sin(a) * 0.55);
      canopy.scale.set(1 + Math.random() * 0.35, 0.62 + Math.random() * 0.18, 1 + Math.random() * 0.35);
      canopy.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      grp.add(canopy);
    }
    const pl = plate(digits[i]);
    if (mode === 'front') { pl.position.set(0, 1.5, 0.5); }
    else if (mode === 'back') { pl.position.set(0, 1.5, -0.5); pl.rotation.y = Math.PI; }
    else if (mode === 'high') { pl.position.set(0.1, 3.4, 0.42); pl.rotation.x = -0.5; }
    else { pl.position.set(0.5, 0.06, 0.35); pl.rotation.x = -Math.PI / 2; }
    grp.add(pl);
    grp.position.set(x, 0, z);
    g.add(grp);
    // the trunk is 0.34 m at the base: a 1.1 m box around it closed the corridor
    // the route runs down, so the walker could not get past the first tree
    // no collider on the trees: they stand beside the corridor and their boxes
    // kept closing it, and a trunk at arm's length is not what stops a walk in a
    // maze - the hedges are
    interact(lvl, pl, T('w1_read'), () => {
      collected.add(digits[i]);
      game.audio.click();
    }, { id: 'n' + digits[i] });
  });

  // ---- the wooden sign: one post, a sawn plank, two bolts, the words on the face.
  // It stands beside the corridor, not on the walking line: he reads it on the way
  // up to it instead of walking into a plank that already tells him the answer.
  {
    const fi = Math.round((path.length - 1) * 0.06);
    const [cx0, cz0] = path[fi];
    const [ax, az] = path[Math.min(path.length - 1, fi + 4)];
    let dx = ax - cx0, dz = az - cz0;
    const dl = Math.hypot(dx, dz) || 1;
    dx /= dl; dz /= dl;
    let px = -dz, pz = dx;                        // across the walking line
    // the hedge side is the side whose cell a step and a half out is wall
    if (!grid.blocked(cx0 + px * 1.5, cz0 + pz * 1.5) && grid.blocked(cx0 - px * 1.5, cz0 - pz * 1.5)) {
      px = -px; pz = -pz;
    }
    const off = 1.05;
    const sx = cx0 + px * off, sz = cz0 + pz * off;
    const sign = new THREE.Group();
    sign.position.set(sx, 0, sz);
    // the plank faces back down the corridor, turned a little toward the walker
    // hung flat against the hedge, facing across the corridor: a plank standing
    // at an angle to the hedge runs its ends into the foliage, which is what he
    // saw clipping through the leaves
    sign.rotation.y = Math.atan2(-px, -pz);
    const post = box(0.14, 2.1, 0.14, woodMat);
    post.position.set(0, 1.05, 0);
    sign.add(post);
    const plank = box(1.3, 0.62, 0.09, woodMat);
    plank.position.set(0, 1.62, 0.03);
    sign.add(plank);
    const face = textPlane(T('w1_board'), { w: 768, h: 342, bg: '#c9a878', color: '#33240f', size: 74, pw: 1.26, ph: 0.58, grid: false });
    face.position.set(0, 1.62, 0.085);
    sign.add(face);
    for (const dy of [-0.17, 0.17]) {
      const bolt = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), brassMat);
      bolt.position.set(0, 1.62 + dy, 0.095);
      sign.add(bolt);
    }
    g.add(sign);
    lvl.colliders.push({ x1: sx - 0.14, x2: sx + 0.14, z1: sz - 0.14, z2: sz + 0.14 });
  }

  // ---- the chamber at the end: the screen, then three doors
  const [cx, cz] = MAZE.target;
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(9, 6), polishedMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(cx, 0.02, cz);
  g.add(apron);

  // the screen stands beside the approach, not across it: it was in the line
  // between the corridor and the three doors, and a player walking up would meet
  // a stone wall before he met the choice
  const scrX = cx + 3.6;
  const screenBody = box(2.0, 1.2, 0.18, stoneMat);
  screenBody.position.set(scrX, 1.1, cz + 1.6);
  g.add(screenBody);
  const screenFace = textPlane(T('w1_screen0'), { w: 768, h: 432, bg: '#3a3630', color: '#f0e6d2', size: 46, pw: 1.84, ph: 1.04 });
  screenFace.position.set(scrX, 1.12, cz + 1.7);
  g.add(screenFace);
  const screenLeg = box(0.5, 0.5, 0.5, stoneMat);
  screenLeg.position.set(scrX, 0.25, cz + 1.6);
  g.add(screenLeg);
  lvl.colliders.push({ x1: scrX - 1.0, x2: scrX + 1.0, z1: cz + 1.5, z2: cz + 1.7 });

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

  // the three doors, in three mediums so the mark is a choice and not a copy
  const variants = ['painted', 'open', 'true'];
  const shuffled = variants.slice().sort(() => Math.random() - 0.5);
  const doorX = [cx - 1.9, cx, cx + 1.9];
  const doors = [];
  doorX.forEach((x, i) => {
    const z = cz - 1.4;
    const frame = box(1.66, 2.72, 0.3, M.metal(0x8f8776, 0.7, 0.35, 0.5));
    frame.position.set(x, 1.36, z - 0.1);
    g.add(frame);
    const leaf = box(1.36, 2.44, 0.12, woodMat);
    leaf.position.set(x, 1.22, z);
    g.add(leaf);
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.05), M.emissive(0xffd9a0, 0.0));
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(x, 0.015, z + 0.25);
    g.add(strip);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.24, 10), brassMat);
    handle.rotation.z = Math.PI / 2;
    handle.position.set(x + 0.48, 1.05, z + 0.1);
    g.add(handle);

    const variant = shuffled[i];
    // three mediums: painted flat, carved into the leaf, cast in metal and proud
    let mark;
    if (variant === 'painted') {
      const m = new THREE.MeshBasicMaterial({ map: eyeTexture('painted'), transparent: true });
      mark = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.17), m);
      mark.position.set(x, 1.62, z + 0.062);
    } else if (variant === 'open') {
      const m = new THREE.MeshStandardMaterial({ map: eyeTexture('open'), transparent: true, color: 0x6a5a42, roughness: 1.0 });
      mark = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.16), m);
      mark.position.set(x, 1.62, z + 0.045);
    } else {
      const m = M.metal(0xd8c08a, 0.3, 0.9, 1.2);
      mark = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.15), m);
      mark.position.set(x, 1.62, z + 0.09);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.012, 6, 18), brassMat);
      ring.position.set(x, 1.62, z + 0.09);
      g.add(ring);
    }
    g.add(mark);
    doors.push({ x, variant, leaf, strip });
    interact(lvl, leaf, T('w1_open'), () => {
      if (lvl._done) return;
      if (variant === 'true') {
        lvl._done = true;
        game.audio.door();
        strip.material.emissiveIntensity = 2.2;
        tween(lvl, 1.4, k => { leaf.position.z = z - k * 1.4; });
        game.choose('w1', 'eye', { label: T('w1_eye') });
        setTimeout(() => game.goto('l1', { variant: 'hedge' }), 1600);
      } else {
        game.audio.buzz();
        game.flash('#c9a887', 120);
        tween(lvl, 0.6, k => { leaf.position.z = z - Math.sin(k * Math.PI) * 0.35; });
        setTimeout(() => {
          game.engine.pos.set(lvl._start[0], game.engine.pos.y, lvl._start[1]);
          game.engine.vel.set(0, 0);
        }, 700);
      }
    }, { id: 'd' + i });
  });

  lvl.debugState = () => ({
    answer: 'd' + doors.findIndex(d => d.variant === 'true'),
    collected: Array.from(collected),
    box: lvl._box, meshes: lvl._meshes,
    screenStage,
    done: !!lvl._done
  });
  lvl.onEnter = () => {
    game.fadeFromBlack(1400);
    game.setLevelTitle(T('w1_name'), 1);
    setScreen(T('w1_screen0'));
  };
  lvl.update = (dt) => {
    runTweens(lvl, dt);
    // the sky follows the camera. Fixed at the origin, the far side of the
    // sphere sat 150 m out plus however far the player had walked, past the
    // camera's 160 m far plane, and the clipped gap showed the clear colour as a
    // black shape hanging in the sky. That shape is the mark Basel kept seeing.
    sky.position.copy(game.engine.camera.position);
  };
  return lvl;
}
