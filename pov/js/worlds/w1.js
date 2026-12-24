import * as THREE from '../vendor/three.module.js?v=20261224d';
import { M, box, textPlane } from '../kit.js?v=20261224d';
import { glowSprite, clamp, lerp } from '../util.js?v=20261224d';
import { interact, tween, runTweens, light } from '../levels.js?v=20261224d';
import { loadModel, fitInto } from '../models.js?v=20261224d';
import { MAZE } from './w1-maze-data.js?v=20261224d';
import { loadWhiteDoor, whiteDoor, swingLeaf, darkRecess } from './white-door.js?v=20261224d';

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
  blob(70, ['#384524', '#4e5c33'], 30, 64, 0.2);       // whole bushes
  blob(260, ['#33401f', '#516034'], 12, 30, 0.26);     // leaf masses
  blob(700, ['#5a6b3c', '#2c3819'], 5, 14, 0.3);       // leaf clusters
  blob(1500, ['#63763f', '#3a4824'], 1.2, 3.2, 0.22);  // grit
  // a hard-edged leaf pass on top: the blob layers alone are soft at every scale,
  // which is what he read as a flat blurry wall. Small sharp leaves give the eye
  // something at texel scale, and the bump map below gives it something at light
  // angle, so the hedge stops being a printed colour.
  x.globalAlpha = 1;
  for (let i = 0; i < 5200; i++) {
    const px = Math.random() * size, py = Math.random() * size;
    const r = 1.6 + Math.random() * 3.4;
    const a = Math.random() * Math.PI;
    x.fillStyle = ['#6d8046', '#54663a', '#2a3518', '#7d9150', '#3d4c26'][i % 5];
    x.globalAlpha = 0.5 + Math.random() * 0.4;
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
      if (px + dx < -6 || px + dx > size + 6 || py + dy < -6 || py + dy > size + 6) continue;
      x.save();
      x.translate(px + dx, py + dy);
      x.rotate(a);
      x.beginPath();
      x.ellipse(0, 0, r, r * 0.42, 0, 0, Math.PI * 2);
      x.fill();
      x.restore();
    }
  }
  x.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, 1);
  t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// a grey copy of a colour canvas, used as a bump map so the surface catches the
// key light instead of reading as a flat print
function bumpFrom(canvas) {
  const b = document.createElement('canvas');
  b.width = canvas.width; b.height = canvas.height;
  const bx = b.getContext('2d');
  bx.drawImage(canvas, 0, 0);
  const img = bx.getImageData(0, 0, b.width, b.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = (d[i] * 0.3 + d[i + 1] * 0.6 + d[i + 2] * 0.1);
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  bx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(b);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// the sky, painted once into an equirect canvas: deep navy at the zenith down to
// a warm horizon, with soft low-contrast cloud that never forms a hard edge
function skyTexture() {
  const W = 1024, H = 512;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, H);
  // zenith is the channel's own navy, then a single warm run down to the
  // horizon. a photograph on a 150 m sphere always threw its dark region across
  // the play view, and blurring it only made the seam a soft seam
  // ACES lifts and desaturates, so the canvas values sit deeper than the screen
  // values: this reads as navy overhead and a warm sand horizon once rendered
  // the corridor only ever sees the band just above the horizon, so the navy has
  // to reach down to 0.35 or the whole sky reads as one grey wash
  g.addColorStop(0.00, '#0a1226');
  g.addColorStop(0.22, '#101d3a');
  g.addColorStop(0.35, '#1e2c4c');
  g.addColorStop(0.42, '#4a4136');
  g.addColorStop(0.47, '#8a6438');
  g.addColorStop(0.50, '#b8843f');
  g.addColorStop(0.58, '#a87a3c');
  g.addColorStop(0.72, '#7d5c36');
  g.addColorStop(1.00, '#4a3a28');
  x.fillStyle = g; x.fillRect(0, 0, W, H);

  // cloud: soft overlapping blobs, denser overhead, thinning toward the horizon
  for (let i = 0; i < 190; i++) {
    const cy = Math.pow(Math.random(), 1.5) * H * 0.52;
    const cx = Math.random() * W;
    const r = 26 + Math.random() * 90;
    const a = 0.03 + Math.random() * 0.08 * (1 - cy / (H * 0.55));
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
  // without this the canvas values are read as linear and the whole sky renders
  // a washed pale grey, which is what the gradient looked like before
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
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
  const hedgeMap = hedgeTexture();
  const hedgeMat = new THREE.MeshStandardMaterial({
    map: hedgeMap,
    bumpMap: bumpFrom(hedgeMap.image),
    bumpScale: 1.35,
    roughness: 0.94, metalness: 0.0, color: 0xd2dfa4,
    // the shadow side of a hedge was going to void on his phone: a little of the
    // hedge's own green is emitted so no face can fall to black, whatever the rig
    emissive: 0x22301a, emissiveIntensity: 1.0
  });
  // dirt, not grass: clods and grit, warm and matte
  // dirt: clods, grit and pebbles at 512, with a bump map, so the floor is not a
  // brown smear under his feet
  const dirtTex = noiseTexture('#6a5540', ['#5b4834', '#7b644a', '#4c3c2c', '#84705a', '#8e7a5e'], 512, 90, 9000, 1.0, 5.0);
  {
    // the dirt alone reads as one brown tone at distance: pebbles with a dark
    // underside and a lit top give it structure the eye can hold, and a few long
    // ruts break up the middle distance
    const dc = dirtTex.image.getContext('2d');
    for (let i = 0; i < 520; i++) {
      const px = Math.random() * 512, py = Math.random() * 512;
      const r = 1.6 + Math.random() * 3.4;
      dc.fillStyle = 'rgba(40,28,16,0.35)';
      dc.beginPath(); dc.ellipse(px, py + r * 0.5, r, r * 0.55, 0, 0, Math.PI * 2); dc.fill();
      dc.fillStyle = ['#a89273', '#8f7a5c', '#b6a184', '#6f5c45'][i % 4];
      dc.beginPath(); dc.ellipse(px, py, r, r * 0.7, Math.random(), 0, Math.PI * 2); dc.fill();
      dc.fillStyle = 'rgba(255,244,222,0.35)';
      dc.beginPath(); dc.ellipse(px - r * 0.25, py - r * 0.3, r * 0.45, r * 0.28, 0, 0, Math.PI * 2); dc.fill();
    }
    for (let i = 0; i < 7; i++) {
      dc.strokeStyle = 'rgba(52,38,22,0.22)';
      dc.lineWidth = 3 + Math.random() * 5;
      const y0 = Math.random() * 512;
      dc.beginPath();
      dc.moveTo(0, y0);
      dc.bezierCurveTo(170, y0 + (Math.random() - 0.5) * 90, 340, y0 + (Math.random() - 0.5) * 90, 512, y0 + (Math.random() - 0.5) * 60);
      dc.stroke();
    }
    dirtTex.needsUpdate = true;
  }
  const gravelMat = new THREE.MeshStandardMaterial({
    map: dirtTex, bumpMap: bumpFrom(dirtTex.image), bumpScale: 0.85, color: 0x9a8468, roughness: 1.0, metalness: 0.0
  });
  const floorTex = noiseTexture('#6a5540', ['#5b4834', '#7b644a', '#4c3c2c', '#84705a', '#8e7a5e'], 512, 26, 8000, 0.7, 3.4);
  const mazeFloorMat = new THREE.MeshStandardMaterial({
    map: floorTex, bumpMap: bumpFrom(floorTex.image), bumpScale: 0.45, color: 0x9c876d, roughness: 1.0, metalness: 0.0
  });
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0x3f5230, roughness: 0.96, metalness: 0.0, flatShading: true });
  // the chamber wall was a flat colour with no map at all, which read as a bare
  // untextured slab from three metres away. it carries a fine stone grain now, the
  // same noise the paving uses, with a little relief.
  const stoneTex = noiseTexture('#a89c8a', ['#9b9080', '#b3a795', '#8f8677', '#bdb2a0'], 512, 40, 8000, 0.9, 3.4);
  stoneTex.wrapS = stoneTex.wrapT = THREE.RepeatWrapping;
  stoneTex.repeat.set(2, 3);
  const stoneMat = new THREE.MeshStandardMaterial({
    map: stoneTex, bumpMap: bumpFrom(stoneTex.image), bumpScale: 0.35,
    color: 0xb2a795, roughness: 0.85, metalness: 0.0
  });
  const polishedMat = new THREE.MeshStandardMaterial({ color: 0x8d8478, roughness: 0.22, metalness: 0.05 });
  const brassMat = M.metal(0xb08a4a, 0.35, 0.9, 1.0);
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6d543a, roughness: 0.8, metalness: 0.0 });

  // ---- sky, light
  // toneMapped off: ACES lifts and desaturates a painted gradient until it is a
  // pale wash, which is exactly how the sky read before
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 48, 28), skyMat);
  sky.frustumCulled = false;
  g.add(sky);
  // the sky is painted, not photographed: a gradient cannot seam, cannot repeat
  // and does not carry a dark band into another level's view
  g.add(new THREE.HemisphereLight(0xf2d9b8, 0x4a4436, 0.8));
  // a raised ambient floor: the shadow side of a hedge is still green, not black,
  // and on a phone in daylight a black wall is all he sees
  g.add(new THREE.HemisphereLight(0xdfe8c4, 0x6b6047, 1.15));
  g.add(new THREE.AmbientLight(0xcfd8b8, 0.34));
  g.add(light(0, 0xffd9a8, 12, 70, new THREE.Vector3(-26, 18, 30)));
  g.add(light(0, 0x9fb0c8, 8, 50, new THREE.Vector3(24, 12, -20)));
  // the sun itself, with a direction rather than a glow: hedge faces turned to it
  // pick up warm light, the ones turned away fall into shade, and the maze stops
  // reading as one flat green wall
  const sun = new THREE.DirectionalLight(0xffe3b4, 0.85);
  sun.position.set(-34, 26, 22);
  sun.target.position.set(0, 0, 0);
  g.add(sun); g.add(sun.target);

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
      // a point test, deliberately. Dilating the mask by a shoulder's width closed
      // the corridor at 367 route cells even at a tenth of a metre, because his
      // route hugs the hedge in places. Holding the camera off the leaves is the
      // camera's job, not the mask's.
      const i = Math.floor((x - this.x0) / this.cell);
      const j = Math.floor((z - this.z0) / this.cell);
      if (i < 0 || j < 0 || i >= this.w || j >= this.h) return true;
      return rows[j].charAt(i) !== '1';
    }
  };
  lvl.colliders.push({ grid });
  // the raw mask, no shoulder width: line of sight uses this, because a door sits
  // in a wall and the dilated test would call every doorway solid
  const solid = (x, z) => {
    const i = Math.floor((x - MAZE.x0) / MAZE.cell);
    const j = Math.floor((z - MAZE.z0) / MAZE.cell);
    if (i < 0 || j < 0 || i >= MAZE.w || j >= MAZE.h) return true;
    return rows[j].charAt(i) !== '1';
  };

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
    const TILE = 1.35;   // metres of wall per hedge-texture tile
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
  // the board, in full screen: the plank is a prop, the puzzle is this. Big text,
  // high contrast, tap anywhere to close
  function showBoard() {
    if (document.getElementById('w1-board')) return;
    const el = document.createElement('div');
    el.id = 'w1-board';
    el.style.cssText = 'position:fixed;inset:0;z-index:30;display:flex;flex-direction:column;' +
      'align-items:center;justify-content:center;gap:20px;padding:26px;text-align:center;' +
      'background:rgba(4,8,16,.94);font-family:Cairo,system-ui,sans-serif;color:#f8efdc;' +
      'touch-action:none;cursor:pointer';
    const title = document.createElement('div');
    title.style.cssText = 'font-size:clamp(26px,7vw,40px);font-weight:800;line-height:1.45;white-space:pre-line';
    title.textContent = T('w1_board');
    const hint = document.createElement('div');
    hint.style.cssText = 'font-size:clamp(15px,4vw,21px);font-weight:600;line-height:1.7;' +
      'white-space:pre-line;color:#e2d2b4;max-width:22em';
    hint.textContent = T('w1_board_hint');
    const close = document.createElement('div');
    close.style.cssText = 'font-size:13px;color:#93a6bf;margin-top:6px';
    close.textContent = T('w1_board_close');
    el.append(title, hint, close);
    const shut = (ev) => { if (ev) ev.stopPropagation(); el.remove(); };
    el.addEventListener('pointerdown', shut, { passive: true });
    el.addEventListener('click', shut);
    document.body.appendChild(el);
    game.audio.chime();
  }
  // the three column symbols, drawn once each: a dot, an eye, a line. they are
  // the language of the plates in the episode, and the sum picks one of them
  const symbolCanvas = (kind) => {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 168;
    const x = c.getContext('2d');
    x.clearRect(0, 0, 256, 168);
    x.lineCap = 'round';
    // a carved mark is a cut with a lip: draw the whole symbol first as a light
    // lip lifted a couple of pixels, then the dark cut on top of it
    const drawSym = () => {
    if (kind === 'leaf' || kind === 'dot') {
      // a leaf on its stem with a midrib, the same cut as the eye and the line
      x.beginPath();
      x.moveTo(70, 110);
      x.quadraticCurveTo(96, 26, 176, 40);
      x.quadraticCurveTo(196, 96, 132, 118);
      x.quadraticCurveTo(96, 126, 70, 110);
      x.stroke();
      x.beginPath(); x.moveTo(78, 108); x.quadraticCurveTo(126, 84, 172, 46); x.stroke();
      x.beginPath(); x.moveTo(78, 108); x.lineTo(58, 132); x.stroke();
    } else if (kind === 'eye') {
      x.beginPath(); x.moveTo(42, 84); x.quadraticCurveTo(128, 18, 214, 84);
      x.quadraticCurveTo(128, 150, 42, 84); x.stroke();
      x.beginPath(); x.arc(128, 84, 30, 0, Math.PI * 2); x.stroke();
      x.beginPath(); x.arc(128, 84, 13, 0, Math.PI * 2); x.fill();
    } else {
      // a line, stood on end: a horizontal stroke at door height reads as a grab
      // bar, which is the one thing a carved mark must not look like
      x.beginPath(); x.moveTo(128, 10); x.lineTo(128, 158); x.stroke();
      x.beginPath(); x.moveTo(106, 10); x.lineTo(150, 10); x.stroke();
      x.beginPath(); x.moveTo(106, 158); x.lineTo(150, 158); x.stroke();
    }
    };
    x.save(); x.translate(-3, -3);
    x.strokeStyle = 'rgba(248,224,178,0.85)'; x.fillStyle = 'rgba(248,224,178,0.85)'; x.lineWidth = 7;
    drawSym();
    x.restore();
    x.strokeStyle = '#2a1c0a'; x.fillStyle = '#2a1c0a'; x.lineWidth = 7;
    drawSym();
    // the shadow inside the cut, so the mark sits below the face
    x.save(); x.globalAlpha = 0.30; x.translate(2, 2);
    x.strokeStyle = '#000'; x.fillStyle = '#000'; x.lineWidth = 5;
    drawSym();
    x.restore();
    return c;
  };
  const symbolPlate = (kind) => {
    const t = new THREE.CanvasTexture(symbolCanvas(kind));
    t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.44),
      new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.82, metalness: 0.04, depthWrite: false, side: THREE.DoubleSide }));
    return m;
  };

  // the three doors all carry an eye, as the spec has it, and they differ the way
  // the spec says they differ: one carved with the pupil wide open and no
  // reflection in the polished floor; one carved with its pupil whole, whose
  // reflection in the floor looks at the door itself; one painted in a hurry, and
  // reflected. the rule on the first stone tablet is that a thing made by its own
  // owner's hand keeps looking at itself, so the middle door is the one.
  // the door leaves: honey wood with grain running down it, a shade apart per
  // leaf, so the three read as one joinery family and not one flat colour
  const leafTexture = (shift) => {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 384;
    const x = c.getContext('2d');
    const base = ['#a9712f', '#b87b36', '#9c6729'][shift % 3];
    x.fillStyle = base; x.fillRect(0, 0, 256, 384);
    for (let i = 0; i < 190; i++) {
      const y = Math.random() * 384;
      const w = 0.6 + Math.random() * 2.2;
      x.strokeStyle = Math.random() < 0.5 ? 'rgba(70,40,14,0.16)' : 'rgba(226,186,124,0.13)';
      x.lineWidth = w;
      x.beginPath(); x.moveTo(0, y);
      x.bezierCurveTo(70, y + (Math.random() - 0.5) * 9, 170, y + (Math.random() - 0.5) * 9, 256, y + (Math.random() - 0.5) * 6);
      x.stroke();
    }
    // a few knots
    for (let i = 0; i < 3; i++) {
      const kx = 40 + Math.random() * 176, ky = 40 + Math.random() * 300;
      const rg = x.createRadialGradient(kx, ky, 1, kx, ky, 16);
      rg.addColorStop(0, 'rgba(58,32,10,0.5)'); rg.addColorStop(1, 'rgba(58,32,10,0)');
      x.fillStyle = rg; x.beginPath(); x.arc(kx, ky, 16, 0, Math.PI * 2); x.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };

  const eyeCanvas = (kind, look) => {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 168;
    const x = c.getContext('2d');
    // all three faces are carved and near-identical on purpose: the difference is
    // not announced on the door, it is in the reflection
    const carve = true;
    // transparent: the eye is cut into the door leaf, so the wood and its grain
    // show through instead of a white card pasted on the face
    x.clearRect(0, 0, 256, 168);
    const ink = carve ? '#2a1c0a' : '#3a2a14';
    const almond = () => {
      x.beginPath(); x.moveTo(40, 84); x.quadraticCurveTo(128, 20, 216, 84);
      x.quadraticCurveTo(128, 148, 40, 84);
    };
    if (carve) {
      // chiselled: a dark cut with a light lip on the top edge
      x.lineWidth = 11; x.strokeStyle = ink; x.lineCap = 'round'; almond(); x.stroke();
      x.lineWidth = 3; x.strokeStyle = '#efe6d2';
      x.beginPath(); x.moveTo(56, 78); x.quadraticCurveTo(128, 34, 200, 78); x.stroke();
    } else {
      // painted fast: uneven pressure, two passes, a drip under the outer corner
      x.strokeStyle = ink; x.lineCap = 'round';
      x.lineWidth = 8; x.globalAlpha = 0.9; almond(); x.stroke();
      x.lineWidth = 5; x.globalAlpha = 0.55;
      x.beginPath(); x.moveTo(44, 88); x.quadraticCurveTo(128, 26, 212, 88); x.stroke();
      x.globalAlpha = 0.75; x.lineWidth = 4;
      x.beginPath(); x.moveTo(206, 92); x.lineTo(210, 128); x.stroke();
      x.globalAlpha = 1;
    }
    // iris
    x.lineWidth = 7; x.strokeStyle = ink;
    x.beginPath(); x.arc(128, 84, 33, 0, Math.PI * 2); x.stroke();
    // pupil: wide open on the first door, whole and turned aside on the second,
    // small and off-centre on the painted one
    // the pupil is the tell, and only in the reflection: the right door's mirror
    // looks back at the door, the other two look back at the player
    const pupil = { r: 16, dx: 0, dy: look === 'door' ? -14 : look === 'player' ? 14 : 0 };
    x.beginPath(); x.arc(128 + pupil.dx, 84 + pupil.dy, pupil.r, 0, Math.PI * 2); x.fill();
    return c;
  };
  // the floor under each door mirrors that door's own symbol, drawn from the same
  // canvas as the plate: nothing is shared between the three
  const symbolReflection = (kind) => {
    const t = new THREE.CanvasTexture(symbolCanvas(kind));
    t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.98),
      new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.8, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = Math.PI;
    return m;
  };

  const eyePlate = (kind) => {
    const t = new THREE.CanvasTexture(eyeCanvas(kind));
    t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.59),
      new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.86, metalness: 0.03, depthWrite: false }));
    return m;
  };
  // the reflection on the polished floor: the same eye, faded, with its pupil
  // pointing where the spec says. 'none' means that door does not reflect at all
  const eyeReflection = (kind) => {
    const t = new THREE.CanvasTexture(eyeCanvas('self', kind === 'self' ? 'door' : 'player'));
    t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.98),
      new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.34, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = Math.PI;   // mirrored, as a reflection is
    return m;
  };

  // the numbers have to be readable from the corridor on a phone, so the plate is
  // twice the size it was and the digit is near-black on brass
  // a leaf stamp, drawn once, for the three plates that carry one in the corner
  const leafStamp = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d');
    x.clearRect(0, 0, 64, 64);
    x.fillStyle = '#1d3a18';
    x.beginPath();
    x.moveTo(32, 6); x.quadraticCurveTo(56, 26, 32, 58); x.quadraticCurveTo(8, 26, 32, 6);
    x.fill();
    x.strokeStyle = '#c9a15c'; x.lineWidth = 3;
    x.beginPath(); x.moveTo(32, 12); x.lineTo(32, 52); x.stroke();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  // stamped: brass, a leaf in the corner, letters square to the plate.
  // carved: darker, no leaf, letters cut by a nail and sitting crooked. that is
  // the one he is meant to leave, and the difference has to be visible from the
  // corridor, not read off a caption.
  const plate = (text, w = 0.78, h = 0.5, carved = false) => {
    const p = new THREE.Group();
    const back = box(w + 0.1, h + 0.1, 0.05, carved ? woodMat : brassMat);
    p.add(back);
    const face = textPlane(text, {
      w: 256, h: 168, bg: carved ? '#6d5636' : '#c9a15c', color: carved ? '#efe3c8' : '#140e04',
      size: 128, pw: w, ph: h, grid: false
    });
    face.position.z = 0.035;
    p.add(face);
    if (carved) {
      p.rotation.z = 0.07;          // the whole plate hangs crooked
    } else {
      const stamp = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.11),
        new THREE.MeshBasicMaterial({ map: leafStamp, transparent: true, toneMapped: false }));
      stamp.position.set(w * 0.36, h * 0.3, 0.042);
      p.add(stamp);
    }
    return p;
  };
  // the big trees stand in open ground, each with a walkable ring around the
  // trunk. A plate on the back of a tree is only a puzzle if he can walk round
  // the back, and a trunk inside a hedge cell cannot be walked round at all -
  // which is exactly what he said when he saw it.
  const clearings = [];
  for (let x = MAZE.x0 + 1.2; x < MAZE.x0 + MAZE.foot[0] - 1.2; x += 0.5) {
    for (let z = MAZE.z0 + 1.2; z < MAZE.z0 + MAZE.foot[1] - 1.2; z += 0.5) {
      let ok = true;
      for (let dx = -1.3; dx <= 1.31 && ok; dx += 0.65) {
        for (let dz = -1.3; dz <= 1.31 && ok; dz += 0.65) if (grid.blocked(x + dx, z + dz)) ok = false;
      }
      // keep them out of the chamber: a tree in front of the three doors hid the
      // choice he came all this way to make
      if (ok && Math.hypot(x - MAZE.target[0], z - MAZE.target[1]) > 7) clearings.push([x, z]);
    }
  }
  const nearestClearing = (px, pz, minR) => {
    let best = null, bestD = 1e9;
    for (const c of clearings) {
      const d = Math.hypot(c[0] - px, c[1] - pz);
      if (d < bestD) { bestD = d; best = c; }
    }
    return best || [px, pz];
  };

  // one tree per quarter of the maze: he had all four standing together in one
  // corner of it, which is not a search. each quarter keeps the clearing that is
  // farthest from the trees already chosen and closest to that quarter's middle
  const qx = MAZE.x0 + MAZE.foot[0] / 2, qz = MAZE.z0 + MAZE.foot[1] / 2;
  const chosen = [];
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const cx = qx + sx * MAZE.foot[0] / 4, cz = qz + sz * MAZE.foot[1] / 4;
    let best = null, bestScore = -1e9;
    for (const c of clearings) {
      if ((c[0] - qx) * sx < 0 || (c[1] - qz) * sz < 0) continue;    // wrong quarter
      const inQ = Math.hypot(c[0] - cx, c[1] - cz);
      const sep = chosen.length ? Math.min(...chosen.map(q => Math.hypot(c[0] - q[0], c[1] - q[1]))) : 14;
      const score = sep - inQ * 0.35;
      if (score > bestScore) { bestScore = score; best = c; }
    }
    if (best) chosen.push(best);
  }
  lvl.treeSpots = chosen;

  [[0.16, 'front'], [0.38, 'back'], [0.58, 'high'], [0.80, 'ground']].forEach(([f, mode], i) => {
    const pi0 = Math.round((path.length - 1) * f);
    const [rx, rz] = path[pi0];
    const [fx, fz] = path[Math.min(path.length - 1, pi0 + 4)];
    let tdx = fx - rx, tdz = fz - rz;
    const tdl = Math.hypot(tdx, tdz) || 1;
    tdx /= tdl; tdz /= tdl;
    // the clearing nearest this stretch of his route, so reaching the back of
    // the trunk is a real detour and not a step
    const [x, z] = chosen[i] || nearestClearing(rx, rz);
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
    const pl = plate(digits[i], 0.78, 0.5, i === 1);   // the 8 is the carved one
    // one plate per tree, each in its own hiding place, and each one collectible
    // on its own: the front face reads from the corridor, the back one needs a
    // walk round the trunk, the third is up a branch, the fourth is on the ground
    if (mode === 'front') {
      pl.position.set(0, 1.55, 0.52);
    } else if (mode === 'back') {
      pl.position.set(0, 1.55, -0.52); pl.rotation.y = Math.PI;
    } else if (mode === 'high') {
      // a branch out of the trunk, the plate on it at 3.5 m with clear sky above
      const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 1.1, 7), woodMat);
      branch.rotation.z = Math.PI / 2 - 0.25;
      branch.position.set(0.55, 3.35, 0.1);
      grp.add(branch);
      pl.position.set(0.95, 3.5, 0.1);
      pl.rotation.x = -0.75;
    } else {
      // on the ground beside the trunk, under wet leaves
      pl.position.set(0.62, 0.07, 0.34);
      pl.rotation.x = -Math.PI / 2;
      for (let k = 0; k < 26; k++) {
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.16 + Math.random() * 0.1, 6, 4),
          new THREE.MeshStandardMaterial({ color: [0x5b4a2a, 0x6d5a30, 0x4a3d22][k % 3], roughness: 0.95 }));
        leaf.position.set(0.62 + (Math.random() - 0.5) * 0.9, 0.05 + Math.random() * 0.06, 0.34 + (Math.random() - 0.5) * 0.9);
        leaf.scale.set(1, 0.28, 0.8);
        leaf.rotation.y = Math.random() * 3;
        grp.add(leaf);
      }
    }
    grp.add(pl);
    grp.position.set(x, 0, z);
    g.add(grp);
    // the trunk is 0.34 m at the base: a 1.1 m box around it closed the corridor
    // the route runs down, so the walker could not get past the first tree
    // no collider on the trees: they stand beside the corridor and their boxes
    // kept closing it, and a trunk at arm's length is not what stops a walk in a
    // maze - the hedges are
    interact(lvl, pl, T('w1_read'), () => {
      if (collected.has(digits[i])) { game.toast(T('w1_read_again'), 1200); return; }
      collected.add(digits[i]);
      game.audio.click();
      // the tap did register before this, but nothing on screen changed, so it read
      // as dead: the number is named back with the count, and the plate darkens.
      // the plate is a group, not a mesh - cloning .material on it threw, and that
      // exception was what swallowed the feedback entirely
      game.toast(T('w1_read_ok') + ' ' + digits[i] + '   (' + collected.size + '/' + digits.length + ')', 1800);
      try {
        pl.traverse(o => {
          if (!o.material) return;
          o.material = o.material.clone();
          if (o.material.color) o.material.color.multiplyScalar(0.6);
          o.material.map = null;
        });
      } catch (e) { /* the count already moved; the dim is only the visual echo */ }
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
    const plank = box(1.72, 0.86, 0.1, woodMat);
    plank.position.set(0, 1.66, 0.03);
    sign.add(plank);
    const face = textPlane(T('w1_board'), { w: 768, h: 384, bg: '#d9b487', color: '#1d1204', size: 104, pw: 1.66, ph: 0.82, grid: false });
    face.position.set(0, 1.66, 0.09);
    sign.add(face);
    for (const dy of [-0.17, 0.17]) {
      const bolt = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), brassMat);
      bolt.position.set(0, 1.62 + dy, 0.095);
      sign.add(bolt);
    }
    g.add(sign);
    // no collider on the post: it stands 1 m off the walking line and a post that
    // size catching a shoulder is what he felt as being held up in the corridor
    // the board opens the puzzle in full screen: on the plank itself the words are
    // too small to read on a phone, which is why tapping it did nothing for him
    interact(lvl, face, T('w1_read'), () => {
      showBoard();
    }, { id: 'board' });
  }

  // ---- the chamber at the end: the screen, then three doors
  const [cx, cz] = MAZE.target;
  // paving, not a bare slab: the chamber floor was a flat grey plane brighter
  // than everything around it, with no texture and no contact, and it is the
  // first surface he sees when the corridor opens out
  const paveTex = noiseTexture('#6b665e', ['#5c5750', '#7a746a', '#514c45', '#847d72'], 512, 34, 7000, 0.8, 4.2);
  const paveMat = new THREE.MeshStandardMaterial({
    map: paveTex, bumpMap: bumpFrom(paveTex.image), bumpScale: 0.6,
    color: 0x7c766c, roughness: 0.82, metalness: 0.02
  });
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(9, 6), paveMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(cx, 0.02, cz);
  g.add(apron);

  // the screen stands beside the approach, not across it: it was in the line
  // between the corridor and the three doors, and a player walking up would meet
  // a stone wall before he met the choice
  const scrX = cx + 6.6;
  // it faces the walking line, not the hedge: the board stands 6.6 m to the side of
  // the corridor, so a board facing across the sand is met edge-on by the player both
  // coming down the corridor and standing in the chamber. turned to face him, the
  // clue is square-on from the approach and from the room he chooses a door in.
  const screenBody = box(2.0, 1.15, 0.18, stoneMat);
  screenBody.position.set(scrX, 1.30, cz + 3.4);
  screenBody.rotation.y = Math.PI / 2;
  g.add(screenBody);
  // the screen reads from both sides: it stands off the walking line, so the player
  // meets it face-on coming down the corridor and back-on once he is in the chamber
  // choosing a door. with a panel on one side only, the side he ends up looking at is
  // a bare stone slab in the first room - the clue is there and he cannot see it.
  // the board is sized to be read from the chamber, not from touching distance: at
  // 1.34 m the clue was 8 cm glyphs, about five pixels tall from where he chooses a
  // door, which is the same as no clue at all
  const scrOpts = { w: 1024, h: 576, bg: '#33302a', color: '#fdf6e8', size: 76, pw: 1.88, ph: 1.03 };
  const screenFace = textPlane(T('w1_screen0'), scrOpts);
  screenFace.position.set(scrX - 0.10, 1.30, cz + 3.4);
  screenFace.rotation.y = -Math.PI / 2;
  g.add(screenFace);
  const screenFaceBack = textPlane(T('w1_screen0'), scrOpts);
  screenFaceBack.position.set(scrX + 0.10, 1.30, cz + 3.4);
  screenFaceBack.rotation.y = Math.PI / 2;
  g.add(screenFaceBack);
  const screenPanels = [screenFace, screenFaceBack];
  const screenLeg = box(0.52, 0.73, 0.52, stoneMat);
  screenLeg.position.set(scrX, 0.365, cz + 3.4);
  g.add(screenLeg);
  lvl.colliders.push({ x1: scrX - 0.30, x2: scrX + 0.30, z1: cz + 3.4 - 1.05, z2: cz + 3.4 + 1.05 });

  let screenStage = 0;
  const setScreen = (text) => {
    screenPanels.forEach((panel) => {
    const st = panel.userData.screen;
    if (st) st.redraw((x, w, h) => {
      x.fillStyle = '#33302a'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#fdf6e8';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      const lines = String(text).split('\n');
      const size = lines.length > 2 ? 62 : 76;
      x.font = '600 ' + size + 'px Cairo, system-ui, sans-serif';
      const lh = size * 1.5;
      lines.forEach((ln, i) => x.fillText(ln, w / 2, h / 2 + (i - (lines.length - 1) / 2) * lh));
    });
    });
  };
  interact(lvl, screenBody, T('w1_screen'), () => {
    if (screenStage === 0) { screenStage = 1; setScreen(T('w1_screen1')); game.audio.chime(); }
    else if (screenStage === 1) { screenStage = 2; setScreen(T('w1_screen2')); game.audio.chime(); }
  }, { id: 'screen' });

  // ---- the three doors
  // Numbers, not marks: the board tells him to add up what is on the trees, so the
  // door that carries the total is his. The other two carry near misses. Each
  // door is set in a real casing that stands proud of the hedge with the leaf
  // inside it, because sunk flush into the green they read as holes.
  // Three of the four plates are stamped with a leaf; the fourth is carved and
  // crooked, and that is the one he is meant to leave. The three stamped ones
  // (3, 4, 9) add to 16, and 16 falls in the second column, 11-18, whose symbol
  // is the eye. So the sum is a route to a symbol, not a number to match on a
  // door: the door carrying the eye is the one that opens.
  // what he picked up, minus the carved one he was meant to leave: the hint he
  // ends up with is the sum of his own reading, not a fixed number
  const collectedSum = () => Array.from(collected)
    .filter(d => d !== '8').reduce((a, b) => a + Number(b), 0);
  const sum = 16;   // 3 + 4 + 9, the true answer the doors are built on
  const column = sum <= 10 ? 0 : sum <= 18 ? 1 : 2;
  const symbols = ['leaf', 'eye', 'line'];
  const answerSymbol = symbols[column];
  const order = symbols.slice().sort(() => Math.random() - 0.5);
  // the chamber's far side is open in the middle, so doors placed at a fixed z
  // were hanging in the opening on two bays and buried in the hedge on the third.
  // They get a wall to live in, and the wall closes the corridor past it.
  // where the chamber actually ends, read off the baked mask: the wall face is at
  // cz - 1.25 for the middle three bays, and the hedge closes in on the left, so
  // the doors sit inside the open span and the wall panel fills the bays
  const wallProbe = (x) => { let z = cz; while (z > cz - 8 && !grid.blocked(x, z)) z -= 0.05; return z; };
  const wallZ = Math.max(wallProbe(cx - 1.6), wallProbe(cx), wallProbe(cx + 1.6));
  // the wall is built as pieces AROUND the three openings rather than one slab
  // with the doors dropped in front of it: the leaves then sit in real openings
  // in a real wall, and the wall runs on past the outer doors so no casing can
  // touch its end. its ends are behind the hedge.
  const wallFace = wallZ + 0.02, wallDepth = 0.10, wallTop = 2.52;
  lvl.colliders.push({ x1: cx - 2.6, x2: cx + 2.6, z1: wallZ - 0.5, z2: wallZ + 0.18 });
  // nothing rises above the hedge: the wall is only as tall as the doors and their
  // architrave. a taller panel read as a building standing behind the chamber.
  // a timber head rail right over the leaves: the dark band between the door tops
  // and the stone read as a hole in the building
  // honey wood, not dark timber: a dark rail over the leaves reads as the same
  // black void it was meant to close
  // a flush stone threshold in front of the doors: the floor in the shadow between
  // the leaf and the wall read as a dark line under a raised door
  const threshold = box(4.72, 0.012, 0.55, new THREE.MeshStandardMaterial({ color: 0xa89c8a, roughness: 0.8 }));
  threshold.position.set(cx, 0.006, wallZ + 0.30);
  g.add(threshold);

  // the three doors are fitted to the opening the hedge actually leaves, not to a
  // fixed spacing: at a fixed 1.32 the leftmost door sat behind the hedge and its
  // symbol was invisible, which breaks the puzzle as surely as a missing door
  let spanL = cx, spanR = cx;
  while (spanL > cx - 3.2 && !grid.blocked(spanL - 0.1, wallZ + 0.7)) spanL -= 0.1;
  while (spanR < cx + 3.2 && !grid.blocked(spanR + 0.1, wallZ + 0.7)) spanR += 0.1;
  const spanMid = (spanL + spanR) / 2;
  const spanHalf = Math.max(0.95, Math.min(1.78, (spanR - spanL) / 2 - 0.66));
  const doorX = [spanMid - spanHalf, spanMid, spanMid + spanHalf];
  // a very thin wall carrying three framed doors: each opening gets its own
  // architrave - two jambs and a head, a normal joinery width, proud of the face by
  // a few centimetres - so a door reads as a framed door in a thin wall rather than
  // a leaf sunk in a mass. the wall stops at the outer architraves, inside the hedge.
  const openHalf = 0.68, trim = 0.09, trimDepth = 0.16, wallHalf = spanHalf + openHalf + trim;
  {
    const edges = [cx - wallHalf, doorX[0] - openHalf, doorX[0] + openHalf, doorX[1] - openHalf,
      doorX[1] + openHalf, doorX[2] - openHalf, doorX[2] + openHalf, cx + wallHalf];
    for (let i = 0; i < edges.length; i += 2) {
      const w = edges[i + 1] - edges[i];
      if (w <= 0.001) continue;
      const seg = box(w, wallTop, wallDepth, stoneMat);
      seg.position.set((edges[i] + edges[i + 1]) / 2, wallTop / 2, wallFace - wallDepth / 2);
      g.add(seg);
    }
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xc3b8a4, roughness: 0.78 });
    doorX.forEach((x) => {
      const jambL = box(trim, 2.49, trimDepth, trimMat);
      jambL.position.set(x - openHalf - trim / 2, 1.245, wallFace - wallDepth / 2);
      const jambR = box(trim, 2.49, trimDepth, trimMat);
      jambR.position.set(x + openHalf + trim / 2, 1.245, wallFace - wallDepth / 2);
      const headTrim = box(openHalf * 2 + trim * 2, trim, trimDepth, trimMat);
      headTrim.position.set(x, 2.445, wallFace - wallDepth / 2);
      g.add(jambL); g.add(jambR); g.add(headTrim);
    });
  }
  const doors = [];
  const doorHolders = [];
  const doorRefs = [];
  doorX.forEach((x, i) => {
    const z = wallZ + 0.10;
    const mark = order[i];
    const eyeKind = ['open', 'self', 'painted'][i];
    // the middle door is the one the spec answers: carved, pupil whole, its
    // reflection looking at the door itself
    const right = mark === answerSymbol;
    const casing = M.metal(0x8f8776, 0.7, 0.35, 0.5);
    // no jambs and no lintel in front of the leaves: the wall face meets the door's
    // own casing, so a door sits in the wall instead of in a recessed bay with a
    // pier beside it. the casing that is left is the door's own, joinery scale.
    // no sill and no plinth: the doors stand on the same ground as everything else
    // his own door on a holder, so it can swing back when it is the right one.
    // the primitive leaf stays as the touch target, hidden inside the model.
    const holder = new THREE.Group();
    holder.position.set(x, 0, z);
    g.add(holder);
    // the leaf itself, built: stiles and rails around two sunken panels, a brass
    // lever, and a thin line of light under it that only lights on the right door
    const leafMat = new THREE.MeshStandardMaterial({ map: leafTexture(i), color: 0xffffff, roughness: 0.7, metalness: 0.02 });
    const leafDark = new THREE.MeshStandardMaterial({ color: 0x8a6435, roughness: 0.8, metalness: 0.02 });
    // the leaf runs up to the lintel: a leaf that stopped short left a shadowed
    // recess over the door that read as a black band
    // the leaf runs a few centimetres below the floor line, so no gap and no shadow
    // line can show under it however the floor is built
    const leafBody = box(1.36, 2.40, 0.09, leafMat);
    leafBody.position.set(0, 1.14, 0);
    holder.add(leafBody);
    for (const [py, ph] of [[0.72, 0.86], [1.86, 0.92]]) {
      const panel = box(1.24, ph, 0.03, leafDark);
      panel.position.set(0, py, 0.055);
      holder.add(panel);
      const inner = box(1.14, ph - 0.1, 0.02, leafMat);
      inner.position.set(0, py, 0.072);
      holder.add(inner);
    }
    const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.26, 10), brassMat);
    lever.rotation.z = Math.PI / 2;
    lever.position.set(0.56, 1.08, 0.12);
    holder.add(lever);
    const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 12), brassMat);
    rose.rotation.x = Math.PI / 2;
    rose.position.set(0.56, 1.08, 0.08);
    holder.add(rose);
    doorHolders.push({ holder, x, z });
    // the touch target is a hidden box in the level's own space, not inside the
    // holder: a hitbox measured off a child before the holder's transform was
    // applied landed metres away from the door
    const leaf = box(1.7, 2.76, 0.42, woodMat);
    leaf.position.set(x, 1.38, z);
    leaf.visible = false;
    g.add(leaf);
    // the signal line lives on the door face, tight above the bottom rail: flat on
    // the floor it read as a shadow gap under a raised door
    // an emissive plane at zero intensity renders black, which is what drew the dark
    // band across the foot of every door: it is hidden until the door opens
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.05), M.emissive(0xffd9a0, 2.4));
    strip.position.set(x, 0.09, z + 0.052);
    strip.visible = false;
    g.add(strip);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 10), brassMat);
    handle.rotation.z = Math.PI / 2;
    handle.position.set(x + 0.6, 1.16, z - 0.05);
    g.add(handle);
    // one mark per door, in one medium, the same build on all three: the only
    // thing that separates them is which symbol they carry
    // on the door's lower panel, in front of the model's own face, so it survives
    // the built leaf being hidden when the white wood door loads
    // nothing of the world beyond shows through an opening: a dark box behind the
    // door, deep enough for a leaf swung either way
    const recess = darkRecess(1.30, 2.40, 0.24);
    recess.position.set(x, 1.20, wallFace - 0.13);
    g.add(recess);
    const plateMesh = symbolPlate(mark);
    plateMesh.position.set(x, 1.36, z + 0.13);
    g.add(plateMesh);
    // the polished floor in front of each door carries that door's own mark, lying
    // flat on the ground - his call, it stays
    const refl = symbolReflection(mark);
    refl.position.set(x, 0.022, z + 1.15);
    g.add(refl);
    const reflPatch = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.5), polishedMat);
    reflPatch.rotation.x = -Math.PI / 2;
    reflPatch.position.set(x, 0.018, z + 1.15);
    g.add(reflPatch);
    doors.push({ x, z, mark, eyeKind, right, leaf, strip });

    const facing = () => {
      const p = game.engine.pos;
      const dx = x - p.x, dz = z - p.z;
      const d = Math.hypot(dx, dz) || 1;
      if (d > 2.9) return false;
      const fx = -Math.sin(game.engine.yaw), fz = -Math.cos(game.engine.yaw);
      return (dx * fx + dz * fz) / d > 0.55;
    };
    // the white wood door fills the casing as soon as it loads; the built leaf
    // stays underneath it so the doorway is never empty while the file decodes
    const doorInst = { leaf: null };
    loadWhiteDoor().then(root => {
      if (!root) return;
      const d = whiteDoor(root, { width: 1.36 });
      d.group.position.set(x, 0, z - 0.02);
      g.add(d.group);
      holder.children.forEach(c => { if (c !== strip) c.visible = false; });
      doorInst.leaf = d.leaf;
      // the mark is cut into the leaf, not hung in the air: it rides the leaf, so a
      // door that swings takes its own symbol with it instead of leaving it floating
      // in an open doorway
      if (d.leaf) {
        // the leaf hangs off a hinge pivot on the casing edge, so its centre is not
        // the casing's centre: the mark goes on the middle of the leaf, measured off
        // the leaf itself rather than assumed
        d.leaf.updateWorldMatrix(true, true);
        const bb = new THREE.Box3().setFromObject(d.leaf);
        const mid = new THREE.Vector3();
        bb.getCenter(mid);
        // the mark sits in the solid panel under the barred window, not across its
        // bottom rail: measured down from the leaf's own window sill (1.30) so there
        // is clear leaf above and below every mark
        const w = new THREE.Vector3(mid.x, 1.02, bb.max.z + 0.02);
        d.leaf.worldToLocal(w);
        plateMesh.position.copy(w);
        plateMesh.scale.setScalar(1 / d.scale);
        d.leaf.add(plateMesh);
      }
    });
    const doorRef = interact(lvl, leaf, T('w1_open'), () => {
      if (lvl._done) return;
      // no opening from behind or through the hedge: he has to be standing in
      // front of this door and looking at it
      if (!facing()) { game.toast(T('w1_face'), 1400); return; }
      if (right) {
        lvl._done = true;
        game.audio.door();
        strip.visible = true;
        if (doorInst.leaf) {
          tween(lvl, 1.4, k => { swingLeaf(doorInst.leaf, 1.15 * k); });
        } else {
          tween(lvl, 1.4, k => { holder.position.z = z - k * 1.5; });
        }
        game.choose('w1', 'eye', { label: T('w1_eye') });
        setTimeout(() => game.goto(game.nextId('w1'), { variant: 'hedge' }), 1600);
      } else {
        // wrong: it says so and it stays shut. no teleport, so he can try again
        game.audio.buzz();
        game.flash('#c2402a', 260);
        game.toast(T('w1_wrong'), 1600);
        tween(lvl, 0.5, k => { holder.position.x = x + Math.sin(k * Math.PI * 6) * 0.035; }, () => { holder.position.x = x; });
      }
    }, { id: 'd' + i });
    doorRefs.push({ ref: doorRef, x, z });
  });

  // the prompt only exists when there is a door in front of him and nothing
  // solid in between: he was getting "افتح الباب" while facing a hedge
  const gate = (ref, x, z) => {
    const p = game.engine.pos;
    const dx = x - p.x, dz = z - p.z;
    const dist = Math.hypot(dx, dz) || 1;
    if (dist > 2.9) { ref.enabled = false; return; }
    const fx = -Math.sin(game.engine.yaw), fz = -Math.cos(game.engine.yaw);
    if ((dx * fx + dz * fz) / dist < 0.55) { ref.enabled = false; return; }
    for (let k = 1; k <= 6; k++) {
      const u = k / 8;
      if (solid(p.x + dx * u, p.z + dz * u)) { ref.enabled = false; return; }
    }
    ref.enabled = true;
  };

  // the leaf is built above; no imported door is used until a clean export lands

  lvl.debugState = () => ({
    answer: 'd' + doors.findIndex(d => d.right),
    sum,
    answerSymbol,
    doorMarks: doors.map(d => d.mark),
    eyes: doors.map(d => d.eyeKind),
    trees: lvl.treeSpots || [],
    stamped: digits.filter((d, i) => i !== 1),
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
    for (const d of doorRefs) gate(d.ref, d.x, d.z);
    // the sky follows the camera. Fixed at the origin, the far side of the
    // sphere sat 150 m out plus however far the player had walked, past the
    // camera's 160 m far plane, and the clipped gap showed the clear colour as a
    // black shape hanging in the sky. That shape is the mark Basel kept seeing.
    sky.position.copy(game.engine.camera.position);
  };
  return lvl;
}
