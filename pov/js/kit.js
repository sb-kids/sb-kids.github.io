/* Shared construction kit: every room in the game is built from these pieces. */
import * as THREE from './vendor/three.module.js?v=20261224b';
import { loadWhiteDoor, whiteDoor, swingLeaf, darkRecess } from './worlds/white-door.js?v=20261224b';
import { panelTexture, floorTexture, glowSprite, lightPoolTexture, screenTexture, roundedSlab, canvas, fitText, mulberry32, clamp } from './util.js?v=20261224b';
import { LANG } from './config.js?v=20261224b';

const geoCache = new Map();
export function boxGeo(w, h, d) {
  const k = w.toFixed(2) + 'x' + h.toFixed(2) + 'x' + d.toFixed(2);
  let g = geoCache.get(k);
  if (!g) { g = new THREE.BoxGeometry(w, h, d); geoCache.set(k, g); }
  return g;
}
export function box(w, h, d, mat) {
  const m = new THREE.Mesh(boxGeo(w, h, d), mat);
  m.castShadow = false; m.receiveShadow = false;
  return m;
}

const matCache = new Map();
function cached(key, make) {
  if (!matCache.has(key)) matCache.set(key, make());
  return matCache.get(key);
}

export const M = {
  metal(color = 0x223047, rough = 0.42, metal = 0.9, env = 0.9) {
    return cached('met' + color + rough + metal, () => new THREE.MeshStandardMaterial({
      color, roughness: rough, metalness: metal, envMapIntensity: env
    }));
  },
  panel(base = '#0b1526', repX = 2, repY = 2, rough = 0.55, metal = 0.72, seed = 7) {
    return cached('pan' + base + repX + repY + seed, () => {
      const map = panelTexture({ base, repeatX: repX, repeatY: repY, seed });
      return new THREE.MeshStandardMaterial({ map, color: 0xffffff, roughness: rough, metalness: metal, envMapIntensity: 0.75 });
    });
  },
  floor(base = '#0b1424', repX = 4, repY = 4, metal = 0.6) {
    return cached('flr' + base + repX + repY, () => {
      const map = floorTexture({ base, repeatX: repX, repeatY: repY });
      return new THREE.MeshStandardMaterial({ map, color: 0xffffff, roughness: 0.26, metalness: metal, envMapIntensity: 1.3 });
    });
  },
  emissive(color = 0x8fd4ff, intensity = 2.2) {
    return cached('emi' + color + intensity, () => new THREE.MeshStandardMaterial({
      color: 0x05070c, emissive: color, emissiveIntensity: intensity, roughness: 0.4, metalness: 0.2
    }));
  },
  basic(color = 0xffffff, opacity = 1) {
    return cached('bas' + color + opacity, () => new THREE.MeshBasicMaterial({
      color, transparent: opacity < 1, opacity, toneMapped: false
    }));
  },
  glass(tint = 0x9fd8ff, opacity = 0.16) {
    return cached('gls' + tint + opacity, () => new THREE.MeshPhysicalMaterial({
      color: tint, transparent: true, opacity, roughness: 0.08, metalness: 0,
      transmission: 0.6, thickness: 0.4, envMapIntensity: 1.4, side: THREE.DoubleSide
    }));
  }
};

export function makeRoom(o) {
  const g = new THREE.Group();
  const w = o.w, d = o.d, h = o.h;
  const wallMat = o.wallMat || M.panel(o.wall || '#0a1424', Math.max(2, Math.round(w / 2.2)), Math.max(2, Math.round(h / 1.6)));
  const floorMat = o.floorMat || M.floor(o.floor || '#070c16', Math.max(2, Math.round(w / 2)), Math.max(2, Math.round(d / 2)));

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  g.add(floor);

  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(w, d), o.ceilMat || M.metal(0x16223a, 0.62, 0.55, 0.8));
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = h;
  g.add(ceil);

  const mkWall = (ww, x, z, ry) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(ww, h), wallMat);
    m.position.set(x, h / 2, z);
    m.rotation.y = ry;
    g.add(m);
    return m;
  };
  mkWall(w, 0, -d / 2, 0);
  mkWall(w, 0, d / 2, Math.PI);
  mkWall(d, -w / 2, 0, Math.PI / 2);
  mkWall(d, w / 2, 0, -Math.PI / 2);

  // baseboard + ceiling trim, the detail that stops a box reading as a box
  const trimColor = o.trim === undefined ? 0x2a4a78 : o.trim;
  if (trimColor !== null) {
    const tm = M.emissive(trimColor, o.trimI || 1.1);
    const t1 = box(w - 0.06, 0.045, 0.05, tm); t1.position.set(0, 0.06, -d / 2 + 0.03); g.add(t1);
    const t2 = box(w - 0.06, 0.045, 0.05, tm); t2.position.set(0, 0.06, d / 2 - 0.03); g.add(t2);
    const t3 = box(0.05, 0.045, d - 0.06, tm); t3.position.set(-w / 2 + 0.03, 0.06, 0); g.add(t3);
    const t4 = box(0.05, 0.045, d - 0.06, tm); t4.position.set(w / 2 - 0.03, 0.06, 0); g.add(t4);
    const c1 = box(w - 0.06, 0.03, 0.04, M.emissive(trimColor, 0.7)); c1.position.set(0, h - 0.05, -d / 2 + 0.03); g.add(c1);
    const c2 = box(w - 0.06, 0.03, 0.04, M.emissive(trimColor, 0.7)); c2.position.set(0, h - 0.05, d / 2 - 0.03); g.add(c2);
  }
  return { group: g, w, d, h };
}

export function ceilingPanel(x, z, w, d, y, color = 0xd8ecff, intensity = 2.6) {
  const g = new THREE.Group();
  const housing = box(w + 0.12, 0.1, d + 0.12, M.metal(0x141e2e, 0.6, 0.7, 0.6));
  housing.position.set(0, 0.02, 0);
  g.add(housing);
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), M.emissive(color, intensity));
  p.rotation.x = Math.PI / 2;
  p.position.y = -0.04;
  g.add(p);
  const gl = glowSprite(color, Math.max(w, d) * 1.1, 0.14);
  gl.position.set(0, -0.22, 0);
  g.add(gl);
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(w * 3.0, d * 4.0),
    new THREE.MeshBasicMaterial({ map: lightPoolTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.52, toneMapped: false }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, -(y || 3) + 0.02, 0);
  g.add(pool);
  g.position.set(x, y, z);
  return g;
}

export function dustField(count, w, h, d, color = 0x9fc4e8, size = 0.035) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const spd = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * w;
    pos[i * 3 + 1] = Math.random() * h;
    pos[i * 3 + 2] = (Math.random() - 0.5) * d;
    spd[i] = 0.02 + Math.random() * 0.06;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    color, size, transparent: true, opacity: 0.55, depthWrite: false,
    blending: THREE.AdditiveBlending, map: lightPoolTexture(), toneMapped: false
  });
  const pts = new THREE.Points(geo, mat);
  pts.userData.spd = spd;
  pts.userData.update = (dt) => {
    const a = geo.attributes.position.array;
    for (let i = 0; i < count; i++) {
      a[i * 3 + 1] += spd[i] * dt;
      if (a[i * 3 + 1] > h) a[i * 3 + 1] = 0;
    }
    geo.attributes.position.needsUpdate = true;
  };
  return pts;
}

/* ---- text / screens ---- */
export function textPlane(text, o = {}) {
  const pw = o.pw || 1.6, ph = o.ph || 0.8;
  const w = o.w || 512;
  // the canvas takes the plane's aspect, so a glyph can never be stretched by the
  // mapping, whatever a caller passes for w
  const h = o.h || Math.round(w * ph / pw);
  const st = screenTexture(w, h, (x) => {
    x.fillStyle = o.bg || '#020610';
    x.fillRect(0, 0, w, h);
    if (o.grid !== false) {
      x.strokeStyle = 'rgba(120,180,230,0.07)'; x.lineWidth = 1;
      for (let i = 0; i < w; i += 24) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); }
      for (let i = 0; i < h; i += 24) { x.beginPath(); x.moveTo(0, i); x.lineTo(w, i); x.stroke(); }
    }
    x.fillStyle = o.color || '#bfe6ff';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.direction = LANG.current === 'ar' ? 'rtl' : 'ltr';
    // wrap instead of shrinking: a single long line squeezed into a fixed box is
    // what made Arabic read as a smear. The size only drops when the wrapped block
    // still does not fit, and never below a readable floor.
    const maxW = w * 0.88, maxH = h * 0.8;
    let px = o.size || 64;
    let lines = [];
    const wrap = (size) => {
      x.font = (o.weight || '700') + ' ' + size + 'px ' + (o.font || "'Cairo',system-ui,sans-serif");
      const out = [];
      for (const para of String(text).split('\n')) {
        const words = para.split(' ');
        let cur = '';
        for (const word of words) {
          const t = cur ? cur + ' ' + word : word;
          if (x.measureText(t).width > maxW && cur) { out.push(cur); cur = word; }
          else cur = t;
        }
        out.push(cur);
      }
      return out;
    };
    for (; px >= 14; px -= 2) {
      lines = wrap(px);
      if (lines.length * px * 1.28 <= maxH) break;
    }
    const size = Math.max(px, 14);
    lines = wrap(size);
    const blur = o.blur === undefined ? Math.max(2, size * 0.22) : o.blur;
    lines.forEach((ln, i) => {
      x.fillStyle = o.color || '#bfe6ff';
      x.shadowColor = o.glow || 'rgba(120,200,255,0.75)';
      x.shadowBlur = blur;
      x.fillText(ln, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.28);
    });
    x.shadowBlur = 0;
  });
  const mat = new THREE.MeshBasicMaterial({ map: st.texture, transparent: true, toneMapped: false, opacity: o.opacity === undefined ? 1 : o.opacity });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), mat);
  mesh.userData.screen = st;
  return mesh;
}

export function makeDoor(o = {}) {
  const g = new THREE.Group();
  const w = o.w || 1.5, h = o.h || 2.5;
  const glow = o.glow || 0x63c8ff;
  const frameMat = M.metal(o.frame || 0x93aac9, 0.30, 0.85, 1.3);
  const revealMat = M.metal(0x121c2c, 0.62, 0.7, 0.55);
  const jamb = 0.16, jd = 0.44;

  // jambs stand proud of the wall so the doorway has thickness
  const top = box(w + jamb * 2, jamb, jd, frameMat); top.position.set(0, h + jamb / 2, jd / 2 - 0.12); g.add(top);
  const l = box(jamb, h, jd, frameMat); l.position.set(-w / 2 - jamb / 2, h / 2, jd / 2 - 0.12); g.add(l);
  const r = box(jamb, h, jd, frameMat); r.position.set(w / 2 + jamb / 2, h / 2, jd / 2 - 0.12); g.add(r);
  // the reveal: a dark inner frame recessed behind the jambs
  const revTop = box(w + 0.02, 0.1, 0.3, revealMat); revTop.position.set(0, h + 0.05, -0.1); g.add(revTop);
  const revL = box(0.1, h + 0.02, 0.3, revealMat); revL.position.set(-w / 2 - 0.05, h / 2, -0.1); g.add(revL);
  const revR = box(0.1, h + 0.02, 0.3, revealMat); revR.position.set(w / 2 + 0.05, h / 2, -0.1); g.add(revR);
  // sill / threshold plate
  const sill = box(w + jamb * 2, 0.012, jd, M.metal(0x2c3d55, 0.4, 0.9, 1.1));
  sill.position.set(0, 0.005, jd / 2 - 0.12); g.add(sill);

  const slab = new THREE.Group();
  const sd = 0.19;
  const face = 0.02;                 // the leaf's front face: the shape plate sits on this
  const woodMat = M.metal(o.slab || 0x6b4a2e, 0.62, 0.16, 0.5);
  const woodDark = M.metal(0x3f2a19, 0.72, 0.12, 0.4);
  const brass = M.metal(0xc7a063, 0.30, 0.95, 1.25);

  // the leaf, set back so the stiles and rails stand proud of the panels
  const leaf = box(w, h, sd - 0.05, woodDark);
  leaf.position.z = (face - 0.03) - (sd - 0.05) / 2;
  slab.add(leaf);

  const st = 0.135;                  // stile width
  const railTop = 0.17, railBot = 0.25, railMid = 0.13;
  const part = (pw, ph, px, py) => {
    const p = box(pw, ph, sd, woodMat);
    p.position.set(px, py, face - sd / 2);
    slab.add(p);
  };
  part(st, h, -w / 2 + st / 2, 0);                       // left stile
  part(st, h, w / 2 - st / 2, 0);                        // right stile
  part(w - st * 2, railTop, 0, h / 2 - railTop / 2);     // top rail
  part(w - st * 2, railBot, 0, -h / 2 + railBot / 2);    // bottom rail
  part(w - st * 2, railMid, 0, 0.06);                    // lock rail

  // three hinges on the left edge, brass, proud of the stile
  for (const hy of [-h * 0.34, 0, h * 0.34]) {
    const hg = box(0.055, 0.15, 0.03, brass);
    hg.position.set(-w / 2 + 0.02, hy, face - 0.005);
    slab.add(hg);
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.19, 8), brass);
    pin.position.set(-w / 2 + 0.012, hy, face + 0.012);
    slab.add(pin);
  }

  // lever handle on the right stile, at the height a hand expects it
  const backplate = box(0.075, 0.24, 0.02, brass);
  backplate.position.set(w / 2 - st * 0.62, -0.16, face + 0.012);
  slab.add(backplate);
  const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 14), brass);
  rose.rotation.x = Math.PI / 2;
  rose.position.set(w / 2 - st * 0.62, -0.16, face + 0.03);
  slab.add(rose);
  const lever = box(0.15, 0.032, 0.032, brass);
  lever.position.set(w / 2 - st * 0.62 - 0.07, -0.16, face + 0.055);
  slab.add(lever);
  const leverTip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.036, 10), brass);
  leverTip.position.set(w / 2 - st * 0.62 - 0.145, -0.16, face + 0.055);
  slab.add(leverTip);
  // keyhole under the lever
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.022, 12), M.metal(0x0a0f18, 0.8, 0.3, 0.3));
  hole.position.set(w / 2 - st * 0.62, -0.30, face + 0.005);
  slab.add(hole);

  slab.position.set(0, h / 2, 0);
  g.add(slab);

  // frame edge light: a thin glow line inside the reveal, not across the face
  const edgeMat = M.emissive(glow, 1.3);
  const e1 = box(0.018, h * 0.96, 0.018, edgeMat); e1.position.set(-w / 2 - 0.012, h / 2, jd / 2 - 0.06); g.add(e1);
  const e2 = box(0.018, h * 0.96, 0.018, edgeMat); e2.position.set(w / 2 + 0.012, h / 2, jd / 2 - 0.06); g.add(e2);
  const e3 = box(w + 0.04, 0.018, 0.018, edgeMat); e3.position.set(0, h + 0.012, jd / 2 - 0.06); g.add(e3);
  const wash = glowSprite(glow, Math.max(w, h) * 1.05, 0.07);
  wash.position.set(0, h * 0.3, jd / 2 + 0.06);
  g.add(wash);

  // keypad on the jamb, with the lock LED
  const pad = box(0.1, 0.16, 0.03, M.metal(0x1b2739, 0.5, 0.7, 0.8));
  pad.position.set(w / 2 + jamb * 0.5, 1.32, jd / 2 + 0.01);
  g.add(pad);
  const led = new THREE.Mesh(new THREE.CircleGeometry(0.032, 12), M.emissive(o.led || 0xff5a4a, 2.6));
  led.position.set(w / 2 + jamb * 0.5, 1.32, jd / 2 + 0.03);
  g.add(led);
  const ledGlow = glowSprite(o.led || 0xff5a4a, 0.34, 0.7);
  ledGlow.position.copy(led.position);
  ledGlow.position.z += 0.01;
  g.add(ledGlow);

  g.userData.slab = slab;
  g.userData.led = led;

  // Basel's call: the white wood door stands in every stage. the built door above
  // stays in place until the file decodes, so a doorway is never empty, then the
  // white door takes the opening scaled to its height with the casing's own
  // proportions kept. the dark reveal and the sill stay, so the gap between a
  // casing and a rough opening reads as shadow rather than a hole in the wall.
  // the opening reads as darkness, never as the far side of the room or the sky
  const recess = darkRecess(w + 0.12, h + 0.06, 1.6);
  recess.position.set(0, (h + 0.06) / 2, 0.02 - 0.8);
  g.add(recess);
  const white = { leaf: null, group: null, amount: 0 };
  const keep = new Set([revTop, revL, revR, sill, recess]);
  loadWhiteDoor().then(root => {
    if (!root) return;
    const d = whiteDoor(root, { height: h });
    d.group.position.set(0, 0, 0.02);
    g.add(d.group);
    for (const c of g.children) if (c !== d.group && !keep.has(c)) c.visible = false;
    white.leaf = d.leaf; white.group = d.group;
    // a door already open when the file lands has to land open, not shut: the last
    // door is swung at build and the leaf arrives afterwards
    if (white.amount) swingLeaf(white.leaf, -1.15 * white.amount);
  });

  g.userData.open = (amount) => {
    white.amount = amount;
    if (white.leaf) { swingLeaf(white.leaf, -1.15 * amount); return; }
    slab.position.z = -amount * (h * 0.98);
    slab.position.y = h / 2 + amount * h * 0.02;
  };
  return g;
}

export function makeVent(w = 1.2, h = 0.95) {
  const g = new THREE.Group();
  const frame = box(w + 0.14, h + 0.14, 0.14, M.metal(0x46597a, 0.4, 0.8, 1.05));
  g.add(frame);
  const recess = box(w * 0.94, h * 0.94, 0.02, new THREE.MeshBasicMaterial({ color: 0x01020a }));
  recess.position.z = 0.06; g.add(recess);
  const grate = new THREE.Group();
  const n = 6;
  for (let i = 0; i < n; i++) {
    const b = box(w * 0.9, h / n * 0.42, 0.05, M.metal(0x8fa6c4, 0.35, 0.8, 1.1));
    b.position.set(0, -h / 2 + h * (i + 0.6) / (n + 0.2), 0.09);
    grate.add(b);
  }
  g.add(grate);
  const lip = box(w + 0.16, 0.02, 0.02, M.emissive(0x5cc8ff, 1.1));
  lip.position.set(0, h / 2 + 0.08, 0.1);
  g.add(lip);
  g.userData.grate = grate;
  return g;
}

export function makeConsole(w = 1.6, h = 1.0, d = 0.7, accent = 0x5ce6d6) {
  const g = new THREE.Group();
  const body = box(w, h, d, M.metal(0x35496a, 0.4, 0.75, 1.05));
  body.position.y = h / 2; g.add(body);
  const top = box(w * 0.98, 0.06, d * 0.98, M.metal(0x465c80, 0.28, 0.85, 1.15));
  top.position.y = h + 0.02; g.add(top);
  const screen = textPlane('', { w: 512, h: 256, bg: '#04121c', color: '#8fe8ff', size: 46, pw: w * 0.8, ph: w * 0.4 });
  screen.position.set(0, h * 0.62, d / 2 + 0.015);
  g.add(screen);
  const glow = glowSprite(accent, 1.5, 0.3);
  glow.position.set(0, h * 0.7, d / 2 + 0.1);
  g.add(glow);
  g.userData.screen = screen;
  return g;
}

export function makeCrate(s = 0.8, color = 0x3a4d68) {
  const g = new THREE.Group();
  const b = box(s, s, s, M.metal(color, 0.6, 0.7, 0.7));
  b.position.y = s / 2; g.add(b);
  const edge = box(s * 1.02, 0.03, s * 1.02, M.metal(0x5a7095, 0.35, 0.8, 1.1));
  edge.position.y = s; g.add(edge);
  return g;
}

export function makePipe(r = 0.09, len = 3, axis = 'y', color = 0x44597c) {
  const geo = new THREE.CylinderGeometry(r, r, len, 8);
  const m = new THREE.Mesh(geo, M.metal(color, 0.5, 0.85, 0.9));
  if (axis === 'x') m.rotation.z = Math.PI / 2;
  if (axis === 'z') m.rotation.x = Math.PI / 2;
  return m;
}

export function makePedestal(o = {}) {
  const g = new THREE.Group();
  const h = o.h || 1.05;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, h, 20), M.metal(o.baseColor || 0x3c5070, 0.32, 0.85, 1.15));
  base.position.y = h / 2; g.add(base);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.06, 20), M.emissive(o.accent || 0x9fe0ff, o.capI || 1.6));
  cap.position.y = h + 0.02; g.add(cap);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.012, 6, 40), M.emissive(o.accent || 0x9fe0ff, 2.4));
  ring.rotation.x = Math.PI / 2; ring.position.y = h + 0.09; g.add(ring);
  const obj = new THREE.Group();
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(o.size || 0.22, 0), M.emissive(o.core || o.accent || 0xbfeaff, o.coreI || 2.2));
  obj.add(core);
  const halo = glowSprite(o.accent || 0x9fe0ff, (o.size || 0.22) * 6, 0.55);
  obj.add(halo);
  obj.position.y = h + 0.42;
  g.add(obj);
  g.userData.float = obj;
  g.userData.core = core;
  g.userData.halo = halo;
  g.userData.height = h;
  return g;
}

export function blurCloud(color = 0x9ec8ff, size = 1.5, opacity = 0.85) {
  const c = canvas(128, 128), x = c.getContext('2d');
  const rnd = mulberry32(99);
  for (let i = 0; i < 90; i++) {
    const px = 64 + (rnd() - 0.5) * 96, py = 64 + (rnd() - 0.5) * 96;
    const r = 8 + rnd() * 26;
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, 'rgba(190,220,255,' + (0.05 + rnd() * 0.10) + ')');
    g.addColorStop(1, 'rgba(120,170,230,0)');
    x.fillStyle = g; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.SpriteMaterial({ map: t, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
  const s = new THREE.Sprite(m);
  s.scale.set(size, size, 1);
  return s;
}

export function makeMonument(o = {}) {
  const g = new THREE.Group();
  const W = o.w || 3.9, H = o.h || 2.5, D = o.d || 0.62;

  // ---- the mass: a real chamfered slab, thick enough to read from the side
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0x2e4160, metalness: 0.92, roughness: 0.22, envMapIntensity: 1.7,
    clearcoat: 0.7, clearcoatRoughness: 0.22
  });
  const body = new THREE.Mesh(roundedSlab(W, H, D, 0.2, 0.1), bodyMat);
  g.add(body);

  // ---- face: drawn with a raking light baked in, so the form turns
  const faceTex = screenTexture(1024, 660, (x, w, h) => {
    x.fillStyle = '#04080f'; x.fillRect(0, 0, w, h);
    // raking key light from the upper left
    const lg = x.createLinearGradient(0, 0, w, h * 0.9);
    lg.addColorStop(0, 'rgba(140,205,255,0.34)');
    lg.addColorStop(0.42, 'rgba(40,90,150,0.14)');
    lg.addColorStop(1, 'rgba(2,5,12,0)');
    x.fillStyle = lg; x.fillRect(0, 0, w, h);
    // machined inner border
    x.strokeStyle = 'rgba(120,170,220,0.22)'; x.lineWidth = 6;
    x.strokeRect(26, 26, w - 52, h - 52);
    x.strokeStyle = 'rgba(240,198,122,0.30)'; x.lineWidth = 2;
    x.strokeRect(40, 40, w - 80, h - 80);
    // SB monogram
    x.save();
    x.translate(w / 2, h * 0.33);
    x.fillStyle = '#eef8ff';
    x.shadowColor = 'rgba(130,205,255,0.95)'; x.shadowBlur = 46;
    x.font = '800 195px Grotesk, system-ui, sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.letterSpacing = '22px';
    x.fillText('SB', 11, 0);
    x.letterSpacing = '0px';
    x.restore();
    // divider
    x.strokeStyle = 'rgba(240,198,122,0.6)'; x.lineWidth = 3;
    x.beginPath(); x.moveTo(w * 0.28, h * 0.545); x.lineTo(w * 0.72, h * 0.545); x.stroke();
    // subscribe word
    x.save();
    x.fillStyle = '#f0c67a';
    x.shadowColor = 'rgba(240,198,122,0.9)'; x.shadowBlur = 36;
    const size = fitText(x, 'SUBSCRIBE', w * 0.76, 96, 'Grotesk, system-ui, sans-serif', '700');
    x.font = '700 ' + size + 'px Grotesk, system-ui, sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('SUBSCRIBE', w / 2, h * 0.715);
    x.restore();
  });
  const faceMat = new THREE.MeshBasicMaterial({ map: faceTex.texture, toneMapped: false });
  const halfD = D / 2 + 0.1; // bevel adds thickness on both sides of the extrude
  const face = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.9, H * 0.9), faceMat);
  face.position.z = halfD + 0.06;
  g.add(face);
  const face2 = face.clone();
  face2.position.z = -halfD - 0.06;
  face2.rotation.y = Math.PI;
  g.add(face2);

  // ---- machined bezel around each face: four bars, chamfered by a second inset
  const bezMat = new THREE.MeshStandardMaterial({ color: 0x1d2c44, metalness: 0.95, roughness: 0.3, envMapIntensity: 1.3 });
  const bez = 0.075;
  [[0, H / 2 - 0.01, W, bez], [0, -H / 2 + 0.01, W, bez],
   [-W / 2 + 0.01, 0, bez, H - bez * 2], [W / 2 - 0.01, 0, bez, H - bez * 2]].forEach(([bx, by, bw, bh], i) => {
    [1, -1].forEach(side => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.06), bezMat);
      b.position.set(bx, by, side * (halfD + 0.012));
      g.add(b);
    });
  });

  // ---- gold rim around the slab edge, sitting on the chamfer
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xf0c67a, metalness: 1, roughness: 0.26, emissive: 0x6b4a17, emissiveIntensity: 0.7, envMapIntensity: 1.6 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(W * 0.5 + 0.015, 0.045, 10, 72), rimMat);
  rim.scale.y = H / W;
  g.add(rim);

  // ---- structure: struts on the sides, a light spine in the reveal
  const strutMat = new THREE.MeshStandardMaterial({ color: 0x53678a, metalness: 0.95, roughness: 0.28, envMapIntensity: 1.4 });
  [-1, 1].forEach(side => {
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.09, H * 0.9, D * 1.06), strutMat);
    st.position.set(side * (W / 2 - 0.03), 0, 0);
    g.add(st);
    const li = new THREE.Mesh(new THREE.BoxGeometry(0.022, H * 0.82, 0.022), M.emissive(0x9fd8ff, 1.7));
    li.position.set(side * (W / 2 + 0.03), 0, halfD + 0.03);
    g.add(li);
  });

  // ---- the plinth: stepped base reaching the floor, so the monument stands
  const plinthMat = new THREE.MeshStandardMaterial({ color: 0x38495f, metalness: 0.9, roughness: 0.34, envMapIntensity: 1.25 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1a2434, metalness: 0.85, roughness: 0.5, envMapIntensity: 1.0 });
  const slabBottom = -H / 2;
  const steps = [
    { w: W * 1.55, h: 0.26, d: D * 5.6, y: -H / 2 - 1.62 },
    { w: W * 1.28, h: 0.34, d: D * 4.6, y: -H / 2 - 1.32 },
    { w: W * 1.05, h: 0.28, d: D * 3.9, y: -H / 2 - 1.0 }
  ];
  steps.forEach((st, i) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(st.w, st.h, st.d), i === 0 ? darkMat : plinthMat);
    b.position.y = st.y;
    g.add(b);
  });
  const col = new THREE.Mesh(new THREE.CylinderGeometry(W * 0.30, W * 0.40, 0.9, 10), plinthMat);
  col.position.y = -H / 2 - 0.5;
  g.add(col);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(W * 0.34, W * 0.34, 0.07, 10),
    new THREE.MeshStandardMaterial({ color: 0xf0c67a, metalness: 1, roughness: 0.3, emissive: 0x5a3d10, emissiveIntensity: 0.6, envMapIntensity: 1.5 }));
  collar.position.y = -H / 2 - 0.06;
  g.add(collar);
  // light washing up out of the collar onto the slab underside
  const under = new THREE.PointLight(0x9fd8ff, 9, 7, 2);
  under.position.set(0, -H / 2 - 0.18, 0);
  g.add(under);

  // ---- side lights that rake the form so the face turns away from the camera
  const keyLight = new THREE.PointLight(0xffd9a0, 20, 16, 2);
  keyLight.position.set(-W * 0.95, H * 0.55, 3.2);
  g.add(keyLight);
  const fillLight = new THREE.PointLight(0x63b8ff, 8, 14, 2);
  fillLight.position.set(W * 1.0, -H * 0.35, 2.4);
  g.add(fillLight);

  // ---- rings in depth: one horizontal halo, one vertical ring, both with tube
  const ringMat = new THREE.MeshStandardMaterial({ color: 0x0a1524, emissive: 0x3f8ac6, emissiveIntensity: 0.42, metalness: 0.4, roughness: 0.4 });
  const ringMat2 = new THREE.MeshStandardMaterial({ color: 0x0a1524, emissive: 0xf0c67a, emissiveIntensity: 1.2, metalness: 0.4, roughness: 0.4 });
  const haloRing = new THREE.Mesh(new THREE.TorusGeometry(W * 0.95, 0.03, 10, 96), ringMat);
  haloRing.rotation.x = Math.PI / 2;
  haloRing.rotation.z = 0.06;
  haloRing.position.y = -H / 2 - 0.42;
  g.add(haloRing);
  const vertRing = new THREE.Mesh(new THREE.TorusGeometry(W * 0.86, 0.035, 10, 96), ringMat2);
  vertRing.rotation.x = 0.42;
  vertRing.rotation.z = 0.12;
  vertRing.position.y = -H / 2 - 0.42;
  g.add(vertRing);
  const nodes = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const n = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), M.emissive(0xbfe6ff, 2.6));
    n.position.set(Math.cos(a) * W * 0.95, -H / 2 - 0.42, Math.sin(a) * W * 0.95);
    nodes.add(n);
  }
  g.add(nodes);

  // no additive sprite on the monument: a camera-facing sprite quad cut a straight
  // edged lighter wedge across the face. The glow is emissive geometry instead.
  const halo = new THREE.Mesh(new THREE.TorusGeometry(W * 0.72, 0.09, 8, 64),
    new THREE.MeshBasicMaterial({ color: 0x2b6ea8, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  halo.position.z = -halfD - 0.35;
  g.add(halo);

  // the slab itself turns; the plinth does not
  const spinner = new THREE.Group();
  [body, face, face2, rim].forEach(m => { g.remove(m); spinner.add(m); });
  g.add(spinner);

  g.userData = {
    body, face, faceTex, halo, rim, spinner, haloRing, vertRing, nodes, under, keyLight, fillLight,
    setBrightness(k) {
      bodyMat.emissive = new THREE.Color(0x1b3a63);
      bodyMat.emissiveIntensity = 0.3 * k;
      rimMat.emissiveIntensity = 0.55 + 1.7 * k;
      ringMat.emissiveIntensity = 0.3 + 0.5 * k;
      ringMat2.emissiveIntensity = 0.7 + 1.3 * k;
      halo.material.opacity = 0.16 + 0.5 * k;
      halo.scale.setScalar(1 + 0.22 * k);
      under.intensity = 6 + 8 * k;
      keyLight.intensity = 13 + 12 * k;
    }
  };
  return g;
}

export function makeGate(o = {}) {
  const g = new THREE.Group();
  const w = o.w || 1.6, h = o.h || 2.6;
  const frameMat = M.metal(0x4a5f82, 0.32, 0.8, 1.15);
  const t = box(w + 0.16, 0.12, 0.34, frameMat); t.position.y = h; g.add(t);
  const b = box(w + 0.16, 0.12, 0.34, frameMat); b.position.y = 0.06; g.add(b);
  const l = box(0.12, h, 0.34, frameMat); l.position.set(-w / 2, h / 2, 0); g.add(l);
  const r = box(0.12, h, 0.34, frameMat); r.position.set(w / 2, h / 2, 0); g.add(r);

  const fieldMat = new THREE.MeshBasicMaterial({
    color: o.color || 0x7fd4ff, transparent: true, opacity: 0.18, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
  });
  const field = new THREE.Mesh(new THREE.PlaneGeometry(w, h), fieldMat);
  field.position.y = h / 2;
  g.add(field);

  const bars = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const bar = box(w, 0.012, 0.02, M.emissive(o.color || 0x7fd4ff, 1.6));
    bar.position.set(0, h * (i + 1) / 6, 0.02);
    bars.add(bar);
  }
  g.add(bars);
  const gl = glowSprite(o.color || 0x7fd4ff, w * 2.4, 0.28);
  gl.position.y = h / 2;
  g.add(gl);
  g.userData = { field, fieldMat, bars, glow: gl, w, h };
  return g;
}
