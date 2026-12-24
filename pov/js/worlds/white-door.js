// The white wood door Basel uploaded (blackrray / freepoly.org, CC-BY-4.0).
// Loaded once and cloned per doorway. The split file carries two nodes:
// DoorCasing (static) and DoorLeaf (pivot on the hinge axis, threshold sunk so the
// leaf meets the floor), so a door that opens only needs DoorLeaf.rotation.y.
import * as THREE from '../vendor/three.module.js?v=20261224b';
import { loadModel } from '../models.js?v=20261224b';

export const WHITE_DOOR_SRC = 'assets/models/doors/door-split.glb';
export const WHITE_DOOR_WIDTH = 1.206;   // metres at scale 1
export const WHITE_DOOR_HEIGHT = 2.123;  // metres at scale 1, threshold already sunk

export function loadWhiteDoor() {
  return loadModel(WHITE_DOOR_SRC);
}

// width is the opening the door has to fill; the model keeps its proportions.
// pass height instead when the opening's height is the thing to match, which is
// how every stage that is not the hedge takes it
export function whiteDoor(root, { width = 1.471, height = 0, hingeLeft = true } = {}) {
  const group = new THREE.Group();
  if (!root) return { group, leaf: null, scale: 1 };
  const scale = height ? height / WHITE_DOOR_HEIGHT : width / WHITE_DOOR_WIDTH;
  const inst = root.clone(true);
  inst.scale.setScalar(scale);
  // the hinge lives on the left edge of the model: a right-hand door is the whole
  // door turned round, never mirrored, or the winding flips and it renders inside out
  if (!hingeLeft) inst.rotation.y = Math.PI;
  group.add(inst);
  const leaf = inst.getObjectByName('DoorLeaf') || null;
  if (leaf) { const pane = windowPane(leaf, hingeLeft); if (pane) leaf.add(pane); }
  return { group, leaf, scale };
}

// swing: positive toward the viewer, negative away from him, per the file's note
// The window is painted into the door's texture, so in a warm bright room the panes
// light up and the door looks like it has a fire behind it. This lays an unlit pane
// over the window: it takes no light from any room, so the window reads the same
// everywhere. The rectangle is taken off the leaf's WORLD box and converted into the
// leaf's own space, the same way the hedge chamber's door marks are placed - a leaf
// hangs off a hinge pivot, so its local box is not the door's face.
// The window is not derived from the leaf's box or its hinge. The leaf carries the
// painted lattice as its own flat face quads - one backing quad and seven bars, each
// four vertices - so their union IS the window rectangle, in the leaf's own space.
// Reading it there makes the placement identical on every leaf whatever side it
// hangs from, because no world box and no hinge maths is involved.
function windowRect(leaf) {
  leaf.updateWorldMatrix(true, true);
  const inv = leaf.matrixWorld.clone().invert();
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, fz = -Infinity;
  leaf.traverse(o => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
    const pos = o.geometry.attributes.position;
    if (pos.count !== 4) return;
    const vs = [];
    for (let i = 0; i < 4; i++) vs.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).applyMatrix4(inv));
    if (Math.min(...vs.map(v => v.z)) < 0.05) return; // front face only
    vs.forEach(v => {
      if (v.x < x0) x0 = v.x; if (v.x > x1) x1 = v.x;
      if (v.y < y0) y0 = v.y; if (v.y > y1) y1 = v.y;
      if (v.z > fz) fz = v.z;
    });
  });
  if (!(x1 > x0) || !(y1 > y0)) return null;
  return { w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, z: fz };
}

function windowPane(leaf, hingeLeft) {
  if (!leaf) return null;
  // The opening, not the bars. The leaf's own geometry puts the reveal walls at
  // local x -0.84 and -0.19 (fifty-odd vertices each) and the head and sill at
  // y 1.94 and 1.26, with the front face at z 0.10 - measured off the leaf in its
  // own space (test/leafkids.mjs), so no hinge side enters the calculation.
  // The dark quads inside it, which an earlier pass mistook for the window, are
  // only the painted glass and bars and are smaller than the opening.
  const rect = { w: 0.70, h: 0.71, cx: -0.515, cy: 1.60, z: 0.105 };
  const w = rect.w, h = rect.h;
  const local = new THREE.Vector3(rect.cx, rect.cy, rect.z + 0.004);
  const c = document.createElement('canvas');
  c.width = 8; c.height = 64;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, '#3a4a63');
  g.addColorStop(0.45, '#1e2a3c');
  g.addColorStop(1, '#0a0f16');
  x.fillStyle = g; x.fillRect(0, 0, 8, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const pane = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, depthWrite: true })
  );
  pane.position.copy(local);
  pane.renderOrder = 2;
  // the lattice is painted on the leaf, so a pane in front of it hides it. the bars
  // are built as geometry over the pane: thin, at the painted spacing, unlit like the
  // pane so no room's light changes them. the window then reads as bars over a dark
  // room instead of a flat navy panel.
  const barMat = new THREE.MeshBasicMaterial({ color: 0xb9ac93, side: THREE.DoubleSide });
  const pw = w, ph = h;
  const barW = pw * 0.045;
  for (let i = 1; i <= 4; i++) {
    const bx = -pw / 2 + (pw * i) / 5;
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(barW, ph), barMat);
    bar.position.set(bx, 0, 0.002);
    pane.add(bar);
  }
  for (let j = 1; j <= 3; j++) {
    const by = -ph / 2 + (ph * j) / 4;
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(pw, barW), barMat);
    bar.position.set(0, by, 0.002);
    pane.add(bar);
  }
  return pane;
}

export function swingLeaf(leaf, radians) {
  if (leaf) leaf.rotation.y = radians;
}

// What is behind a door has to read as darkness: a closed box, seen from inside,
// deep enough that a leaf swung either way is still inside it and nothing of the
// world beyond shows through the opening.
// the box behind a door: flat black read as a hole punched in the world when it
// showed through the barred window, so the inside carries a faint falloff - dark
// navy near the head, nearly black at the floor - and the window reads as a dim
// room behind bars instead of a void.
let _recessMat = null;
function recessMaterial() {
  if (_recessMat) return _recessMat;
  const c = document.createElement('canvas');
  c.width = 8; c.height = 64;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, '#3a4a63');
  g.addColorStop(0.45, '#1e2a3c');
  g.addColorStop(1, '#0a0f16');
  x.fillStyle = g; x.fillRect(0, 0, 8, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  _recessMat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, depthWrite: true });
  return _recessMat;
}

export function darkRecess(width, height, depth = 1.5) {
  return new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), recessMaterial());
}
