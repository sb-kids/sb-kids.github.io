// Licensed dressing for the wreck site: the cargo the Antikythera wreck actually
// carried (amphorae, bronze, marble) plus seabed life, all from the CC0 set
// recorded in assets/models/_licences.json.
import * as THREE from 'three';
import { loadSet, instance } from './assets.js';

const CARGO = [
  'standing-amphora','lying-amphora','broken-amphora',
  'bronze-corinthian-helmet','bronze-leaf-blade-sword',
  'marble-torso-sculpture','fallen-marble-head','standing-bronze-figure','ancient-coin-tray'
];
const SEABED = [
  'reef-rocks','table-coral','brain-coral','purple-sea-fan',
  'kelp-stalk','seagrass-patch','orange-starfish','yellow-vase-sponge','seabed-scatter'
];

function rng(seed){
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Drop a model so its own bounding box sits on the sand at (x,z).
function placeOnSeabed(obj, x, z, heightAt, sink, yaw, scale){
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  const c = new THREE.Vector3(); box.getCenter(c);
  obj.position.set(-c.x, -box.min.y, -c.z);
  const holder = new THREE.Group();
  holder.add(obj);
  holder.scale.setScalar(scale || 1);
  holder.rotation.y = yaw || 0;
  holder.position.set(x, heightAt(x, z) - (sink || 0), z);
  return holder;
}

export async function dressSite(scene, opts){
  const { heightAt, mechPos, wreckBox, onProgress } = opts;
  const set = await loadSet(CARGO.concat(SEABED), onProgress);
  const out = { cargo: [], seabed: [] };
  const r = rng(7717);

  // ---- amphora field spilling out of the hold along the wreck's seaward side ----
  const amph = ['standing-amphora','lying-amphora','broken-amphora'];
  // the hull is a wide box, so the spill sits just beyond its seaward side
  const sideX = (wreckBox ? wreckBox.min.x : -12) - 0.9;
  const zMid = wreckBox ? (wreckBox.min.z + wreckBox.max.z) / 2 : 0;
  for (let i = 0; i < 16; i++){
    const name = amph[i % 3 === 2 && r() < 0.5 ? 2 : (r() < 0.5 ? 0 : 1)];
    const o = instance(set[name]);
    const x = sideX - r() * 4.2 - (r() < 0.25 ? 2.0 : 0);
    const z = zMid - 8 + r() * 16;
    const lying = name === 'lying-amphora';
    // sunk a little deeper than the model's own base: the sand mesh interpolates
    // between vertices, so the analytic height can sit a few centimetres above it
    const holder = placeOnSeabed(o, x, z, heightAt, lying ? 0.17 : 0.24, r() * Math.PI * 2, 0.92 + r() * 0.2);
    if (!lying && r() < 0.35) holder.rotation.z = (r() - 0.5) * 0.5;   // some tipped over
    scene.add(holder); out.cargo.push(holder);
  }

  // ---- the bronze and marble cargo, clustered where the artifact lies ----
  // sink is how deep the piece sits, in metres. The bronze figure and the marble
  // torso are museum models with a plinth baked into the mesh, so they are sunk by
  // the plinth height: the plinth goes under the sand and the sculpture sits on it.
  const picks = [
    ['bronze-corinthian-helmet', 1.9, 2.4, 0.55, 0.10],
    ['bronze-leaf-blade-sword',  -1.6, 1.3, 0.85, 0.02],
    ['marble-torso-sculpture',   -2.2, -1.8, 0.6, 0.95],
    ['fallen-marble-head',        2.3, -2.2, 0.5, 0.05],
    ['standing-bronze-figure',   -0.4, -3.1, 0.9, 0.60],
    ['ancient-coin-tray',         1.1, -0.4, 0.35, 0.02]
  ];
  for (const [name, dx, dz, yaw, sink] of picks){
    const o = instance(set[name]);
    const x = mechPos.x + dx, z = mechPos.z + dz;
    const holder = placeOnSeabed(o, x, z, heightAt, sink, yaw, 1);
    scene.add(holder); out.cargo.push(holder);
  }

  // ---- seabed life, kept clear of the hull and of the artifact ----
  const scatter = ['reef-rocks','table-coral','brain-coral','purple-sea-fan','kelp-stalk',
                   'seagrass-patch','orange-starfish','yellow-vase-sponge','seabed-scatter'];
  const inHull = (x, z) => !!wreckBox && x > wreckBox.min.x - 1.5 && x < wreckBox.max.x + 1.5
    && z > wreckBox.min.z - 1.5 && z < wreckBox.max.z + 1.5;
  for (let i = 0; i < 60; i++){
    const name = scatter[Math.floor(r() * scatter.length)];
    const a = r() * Math.PI * 2;
    const rad = 6 + r() * 20;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad * 0.9 - 1;
    if (inHull(x, z)) continue;                                        // not inside the hull
    if (Math.hypot(x - mechPos.x, z - mechPos.z) < 2.6) continue;      // not on the artifact
    const o = instance(set[name]);
    // the weed and coral read as bright saturated green against the blue scene;
    // pull their base colour down so they sit in the water instead of on top of it
    if (name === 'kelp-stalk' || name === 'seagrass-patch' || name === 'table-coral' || name === 'purple-sea-fan'){
      o.traverse((m) => {
        if (m.isMesh && m.material){
          m.material = m.material.clone();
          if (m.material.color) m.material.color.multiplyScalar(0.45);
        }
      });
    }
    const s = name === 'kelp-stalk' ? 0.7 + r() * 0.5 : 0.8 + r() * 0.6;
    const holder = placeOnSeabed(o, x, z, heightAt, 0.05, r() * Math.PI * 2, s);
    scene.add(holder); out.seabed.push(holder);
  }

  return out;
}
