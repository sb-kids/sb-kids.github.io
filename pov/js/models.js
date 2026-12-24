import * as THREE from './vendor/three.module.js?v=20261224d';
import { GLTFLoader } from './addons/GLTFLoader.js?v=20261224d';

const loader = new GLTFLoader();
const cache = new Map();

// lazy: nothing here touches the network until a room asks for a model, and the
// room is already built and walkable when the answer comes back
export function loadModel(path) {
  if (cache.has(path)) return cache.get(path);
  const p = new Promise(resolve => {
    loader.load(path, g => {
      const root = g.scene;
      root.traverse(o => {
        if (o.isMesh) {
          o.frustumCulled = true;
          const m = o.material;
          if (m) {
            m.envMapIntensity = 0.8;
            if (m.map) m.map.anisotropy = 1;
            if (m.normalMap) m.normalMap.anisotropy = 1;
          }
        }
      });
      resolve(root);
    }, undefined, () => resolve(null));
  });
  cache.set(path, p);
  return p;
}

// scale a model into a box, centre it on x/z and stand it on y = 0
export function fitInto(root, w, h, d) {
  const b = new THREE.Box3().setFromObject(root);
  const s = new THREE.Vector3();
  b.getSize(s);
  const k = Math.min(w / Math.max(s.x, 1e-4), h / Math.max(s.y, 1e-4), d / Math.max(s.z, 1e-4));
  root.scale.setScalar(k);
  const b2 = new THREE.Box3().setFromObject(root);
  const c = new THREE.Vector3();
  b2.getCenter(c);
  root.position.x -= c.x;
  root.position.z -= c.z;
  root.position.y -= b2.min.y;
  return root;
}

// a prop that shows a placeholder immediately and swaps to the model when it
// lands. if the file never arrives the placeholder stays and the room is still
// a room, which is the whole point of doing it this way.
export function modelProp(parent, path, o) {
  const holder = new THREE.Group();
  holder.position.set(o.x, 0, o.z);
  holder.rotation.y = o.ry || 0;
  parent.add(holder);
  const fb = o.fallback || null;
  if (fb) holder.add(fb);
  loadModel(path).then(root => {
    if (!root) return;
    if (fb) fb.visible = false;
    fitInto(root, o.w, o.h, o.d);
    holder.add(root);
    if (o.onReady) o.onReady(root);
  });
  return holder;
}
