import * as THREE from './vendor/three.module.js?v=20261224b';

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, l, dt) => lerp(a, b, 1 - Math.exp(-l * dt));
export const easeInOut = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function tex(c, repeatX = 1, repeatY = 1) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 4;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* Dark brushed-metal panel sheet, tileable. */
export function panelTexture(o = {}) {
  const size = o.size || 512;
  const base = o.base || '#0b1526';
  const seam = o.seam || 'rgba(140,190,235,0.16)';
  const cells = o.cells || 4;
  const c = canvas(size, size), x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, size, size);
  const rnd = mulberry32(o.seed || 7);
  // brushed streaks
  for (let i = 0; i < 1400; i++) {
    const px = rnd() * size, py = rnd() * size, len = 6 + rnd() * 40;
    x.strokeStyle = 'rgba(' + (rnd() > .5 ? '150,190,230' : '0,0,0') + ',' + (0.02 + rnd() * 0.05) + ')';
    x.lineWidth = 1;
    x.beginPath(); x.moveTo(px, py); x.lineTo(px, py + len); x.stroke();
  }
  // panel seams
  const step = size / cells;
  x.strokeStyle = seam; x.lineWidth = 2;
  for (let i = 0; i <= cells; i++) {
    x.beginPath(); x.moveTo(i * step, 0); x.lineTo(i * step, size); x.stroke();
    x.beginPath(); x.moveTo(0, i * step); x.lineTo(size, i * step); x.stroke();
  }
  // inner shading per cell
  for (let ix = 0; ix < cells; ix++) for (let iy = 0; iy < cells; iy++) {
    const g = x.createLinearGradient(ix * step, iy * step, ix * step + step, iy * step + step);
    g.addColorStop(0, 'rgba(255,255,255,0.045)');
    g.addColorStop(0.5, 'rgba(0,0,0,0.10)');
    g.addColorStop(1, 'rgba(0,0,0,0.18)');
    x.fillStyle = g;
    x.fillRect(ix * step + 2, iy * step + 2, step - 4, step - 4);
  }
  // rivets
  if (o.rivets !== false) {
    x.fillStyle = 'rgba(190,220,245,0.10)';
    for (let i = 0; i <= cells; i++) for (let j = 0; j <= cells; j++) {
      x.beginPath(); x.arc(i * step, j * step, 3, 0, 7); x.fill();
    }
  }
  return tex(c, o.repeatX || 1, o.repeatY || 1);
}

export function floorTexture(o = {}) {
  const size = o.size || 512;
  const c = canvas(size, size), x = c.getContext('2d');
  x.fillStyle = o.base || '#080d18'; x.fillRect(0, 0, size, size);
  const rnd = mulberry32(o.seed || 11);
  const n = o.cells || 2, step = size / n;
  for (let ix = 0; ix < n; ix++) for (let iy = 0; iy < n; iy++) {
    const g = x.createLinearGradient(ix * step, iy * step, ix * step + step, iy * step + step);
    g.addColorStop(0, 'rgba(40,70,110,0.20)');
    g.addColorStop(1, 'rgba(2,4,10,0.55)');
    x.fillStyle = g; x.fillRect(ix * step + 1, iy * step + 1, step - 2, step - 2);
  }
  for (let i = 0; i < 2600; i++) {
    x.fillStyle = 'rgba(' + (rnd() > .5 ? '120,170,220' : '0,0,0') + ',' + (rnd() * 0.05) + ')';
    x.fillRect(rnd() * size, rnd() * size, 1 + rnd() * 3, 1);
  }
  x.strokeStyle = 'rgba(150,200,240,0.13)'; x.lineWidth = 3;
  for (let i = 0; i <= n; i++) {
    x.beginPath(); x.moveTo(i * step, 0); x.lineTo(i * step, size); x.stroke();
    x.beginPath(); x.moveTo(0, i * step); x.lineTo(size, i * step); x.stroke();
  }
  return tex(c, o.repeatX || 1, o.repeatY || 1);
}

export function glowTexture() {
  const size = 128, c = canvas(size, size), x = c.getContext('2d');
  const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.14)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let _glowTex = null;
export function glowSprite(color, size = 1, opacity = 0.9) {
  if (!_glowTex) _glowTex = glowTexture();
  const m = new THREE.SpriteMaterial({
    map: _glowTex, color, transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false
  });
  const s = new THREE.Sprite(m);
  s.scale.set(size, size, 1);
  return s;
}

export function lightPoolTexture() {
  const s = 256, c = canvas(s, s), x = c.getContext('2d');
  const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(190,225,255,0.55)');
  g.addColorStop(0.5, 'rgba(120,175,255,0.16)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, s, s);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function screenTexture(w, h, draw) {
  const c = canvas(w, h), x = c.getContext('2d');
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const api = {
    texture: t, canvas: c, ctx: x,
    redraw(fn) { (fn || draw)(x, w, h); t.needsUpdate = true; }
  };
  if (draw) draw(x, w, h);
  t.needsUpdate = true;
  return api;
}

export function fitText(x, text, maxW, basePx, font, weight) {
  let px = basePx;
  do {
    x.font = (weight || '700') + ' ' + px + 'px ' + (font || "'Cairo',system-ui,sans-serif");
    if (x.measureText(text).width <= maxW) break;
    px -= 2;
  } while (px > 8);
  return px;
}

/* Rounded slab with a small bevel — used for the monument and pedestals. */
export function roundedSlab(w, h, d, r = 0.12, bevel = 0.03) {
  const shape = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  shape.moveTo(x + r, y);
  shape.lineTo(x + w - r, y);
  shape.quadraticCurveTo(x + w, y, x + w, y + r);
  shape.lineTo(x + w, y + h - r);
  shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  shape.lineTo(x + r, y + h);
  shape.quadraticCurveTo(x, y + h, x, y + h - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: d, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 6
  });
  g.center();
  return g;
}

export function disposeTree(obj) {
  obj.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      ms.forEach(m => {
        for (const k in m) { const v = m[k]; if (v && v.isTexture) v.dispose(); }
        m.dispose();
      });
    }
  });
}
