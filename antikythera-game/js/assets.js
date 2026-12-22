// Licensed model loading: glTF with meshopt compression and KTX2 textures.
// Every model in assets/models is recorded with its licence in assets/models/_licences.json
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

let loader = null;
const cache = new Map();

export function initAssets(renderer){
  if (loader) return loader;
  const ktx2 = new KTX2Loader()
    .setTranscoderPath('./vendor/three/addons/libs/basis/')
    .detectSupport(renderer);
  loader = new GLTFLoader().setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
  return loader;
}

export const BASE = './assets/models/';

export function loadModel(name){
  if (cache.has(name)) return cache.get(name);
  const p = new Promise((res, rej) => {
    loader.load(BASE + name + '.glb', (gltf) => {
      const root = gltf.scene;
      root.traverse((o) => {
        if (o.isMesh || o.isSkinnedMesh){
          o.castShadow = true; o.receiveShadow = true;
          o.frustumCulled = false;
        }
      });
      res({ scene: root, animations: gltf.animations || [] });
    }, undefined, (e) => rej(new Error('load failed: ' + name)));
  });
  cache.set(name, p);
  return p;
}

// An independent instance (safe for skinned meshes, which cannot be shared).
export function instance(gltf){
  const root = cloneSkinned(gltf.scene);
  root.traverse((o) => { if (o.isMesh || o.isSkinnedMesh){ o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
  return root;
}

// Load a set of models, reporting progress 0..1.
export async function loadSet(names, onProgress){
  let done = 0;
  const out = {};
  await Promise.all(names.map(async (n) => {
    out[n] = await loadModel(n);
    done++; if (onProgress) onProgress(done / names.length);
  }));
  return out;
}
