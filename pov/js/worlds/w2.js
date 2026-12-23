import * as THREE from '../vendor/three.module.js?v=679ad102';
import { M, box, textPlane } from '../kit.js?v=679ad102';
import { glowSprite, clamp, lerp } from '../util.js?v=679ad102';
import { interact, tween, runTweens, light } from '../levels.js?v=679ad102';
import { Mirror } from '../reflector.js?v=679ad102';

/* =========================================================
   WORLD 2 — عالم المرايا  (the room of mirrors)
   Four doors on the far wall, three real mirrors around the hall, and a
   reflection that is half a second behind him and walks its own way.
   The right door is the one the reflection stops in front of. The door that
   looks shiniest in the glass is never the right one. Every wrong door breaks
   a mirror, and with fewer mirrors the reflection leads more plainly.
   ========================================================= */

function hallTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#0b1220';
  x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    x.fillStyle = ['#0e1726', '#111c2e', '#0a1018'][i % 3];
    x.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  // a cold seam every half metre, so the floor reads as slabs under the light
  x.strokeStyle = 'rgba(70,110,160,0.18)';
  x.lineWidth = 2;
  for (let k = 0; k <= 256; k += 64) {
    x.beginPath(); x.moveTo(k, 0); x.lineTo(k, 256); x.stroke();
    x.beginPath(); x.moveTo(0, k); x.lineTo(256, k); x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(6, 10);
  return t;
}

// the reflection itself: a figure with no face, dark enough to read as his own
// shadow and bright enough at the edges to be seen in a dim mirror
function reflectionFigure() {
  const g = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color: 0x0a1018, roughness: 0.9, metalness: 0.0 });
  const rim = new THREE.MeshBasicMaterial({ color: 0x8fb6e0, transparent: true, opacity: 0.35 });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.62, 4, 10), body);
  torso.position.y = 1.02;
  g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), body);
  head.position.y = 1.58;
  g.add(head);
  const legs = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.5, 4, 8), body);
  legs.position.y = 0.42;
  g.add(legs);
  // a thin edge light so the figure is not a hole in the frame
  const edge = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), rim);
  edge.position.y = 1.58;
  edge.scale.set(1.02, 1.02, 1.02);
  g.add(edge);
  g.visible = false;
  return g;
}

export function worldMirrors(game) {
  const T = game.T;
  const lvl = { id: 'w2', tweens: [], interactables: [], colliders: [], group: new THREE.Group(), ambience: 'mirror' };
  const g = lvl.group;

  const wallMat = new THREE.MeshStandardMaterial({ color: 0x1a2333, roughness: 0.92, metalness: 0.02 });
  const floorMat = new THREE.MeshStandardMaterial({ map: hallTexture(), color: 0x6f7f96, roughness: 0.55, metalness: 0.08 });
  const frameMat = M.metal(0x3c4a5e, 0.5, 0.6, 0.8);
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x1d2534, roughness: 0.8, metalness: 0.0 });
  const brassMat = M.metal(0xb08a4a, 0.35, 0.9, 1.0);

  lvl.fog = { color: 0x060a12, density: 0.035 };
  lvl.bounds = { x1: -6.2, x2: 6.2, z1: -10.2, z2: 10.2 };
  lvl.spawn = { x: 0, z: 8.4, yaw: 0, pitch: -0.02 };

  g.add(new THREE.HemisphereLight(0x9fc0e8, 0x0a0f18, 0.35));
  g.add(light(0, 0x8fb6e0, 10, 26, new THREE.Vector3(0, 6.2, 4)));
  g.add(light(0, 0x3f5f8f, 6, 20, new THREE.Vector3(-3, 4.2, -6)));
  g.add(light(0, 0xffd9a0, 4, 14, new THREE.Vector3(3.4, 3.2, -7.4)));

  // ---- the hall
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(12.4, 20.4), floorMat);
  floor.rotation.x = -Math.PI / 2;
  g.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(12.4, 20.4), wallMat);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = 5.2;
  g.add(ceil);
  const wall = (w, h, x, y, z, ry) => {
    const m = box(w, h, 0.3, wallMat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    g.add(m);
    return m;
  };
  wall(12.4, 5.2, 0, 2.6, -10.1, 0);          // far wall, the doors stand in it
  wall(0.3, 5.2, -6.1, 2.6, 0, Math.PI / 2);  // left
  wall(0.3, 5.2, 6.1, 2.6, 0, Math.PI / 2);   // right
  lvl.colliders.push({ x1: -6.4, x2: 6.4, z1: -10.3, z2: -9.9 });
  lvl.colliders.push({ x1: -6.4, x2: -5.9, z1: -10.3, z2: 10.3 });
  lvl.colliders.push({ x1: 5.9, x2: 6.4, z1: -10.3, z2: 10.3 });
  lvl.colliders.push({ x1: -6.4, x2: 6.4, z1: 9.9, z2: 10.3 });

  // ---- three mirrors, each a real reflector in a frame
  const mirrors = [];
  const addMirror = (x, z, ry, w = 2.6, h = 3.2) => {
    const grp = new THREE.Group();
    const frame = box(w + 0.24, h + 0.24, 0.12, frameMat);
    grp.add(frame);
    const glass = new Mirror(w, h, { textureSize: 512 });
    // the reflection only exists in the glass: the figure sits on its own layer,
    // which the mirror's camera sees and the player's camera does not
    glass.camera.layers.enable(2);
    glass.mesh.position.z = 0.08;
    grp.add(glass.mesh);
    grp.position.set(x, h / 2 + 0.15, z);
    grp.rotation.y = ry;
    g.add(grp);
    mirrors.push({ grp, glass, broken: false });
    return grp;
  };
  addMirror(-5.86, 2.2, Math.PI / 2);          // left wall
  addMirror(5.86, 2.2, -Math.PI / 2);          // right wall
  addMirror(0, 9.86, Math.PI);                 // behind him, so the start shows one

  // ---- four doors, identical in build; only what the reflection does tells them apart
  const doorX = [-4.2, -1.4, 1.4, 4.2];
  const answerIndex = Math.floor(Math.random() * 4);
  // the shiniest door in the glass is always wrong, so it is never the answer
  let shinyIndex = Math.floor(Math.random() * 4);
  if (shinyIndex === answerIndex) shinyIndex = (answerIndex + 1) % 4;
  const doors = [];
  doorX.forEach((x, i) => {
    const frame = box(1.9, 3.1, 0.34, frameMat);
    frame.position.set(x, 1.55, -9.78);
    g.add(frame);
    const leafMat = i === shinyIndex
      ? new THREE.MeshStandardMaterial({ color: 0x9fb6cc, roughness: 0.08, metalness: 0.95 })
      : woodMat;
    const leaf = box(1.5, 2.8, 0.12, leafMat);
    leaf.position.set(x, 1.4, -9.6);
    g.add(leaf);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.26, 10), brassMat);
    handle.rotation.z = Math.PI / 2;
    handle.position.set(x + 0.55, 1.2, -9.5);
    g.add(handle);
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.05), M.emissive(0xbcd0ff, 0.0));
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(x, 0.02, -9.2);
    g.add(strip);
    doors.push({ x, leaf, strip, i });
    interact(lvl, leaf, T('act_door'), () => {
      if (lvl._done) return;
      if (i === answerIndex) {
        lvl._done = true;
        game.audio.door();
        strip.material.emissiveIntensity = 2.4;
        tween(lvl, 1.4, k => { leaf.position.z = -9.6 - k * 1.4; });
        game.choose('w2', 'reflection', { label: T('w2_pick') });
        setTimeout(() => game.goto('l1', { variant: 'mirror' }), 1700);
      } else {
        game.audio.buzz();
        game.flash('#6f8fb6', 120);
        breakMirror();
        setTimeout(() => {
          game.engine.pos.set(lvl._start[0], game.engine.pos.y, lvl._start[1]);
          game.engine.vel.set(0, 0);
        }, 600);
      }
    }, { id: 'm' + i });
  });
  lvl._start = [lvl.spawn.x, lvl.spawn.z];

  // a wrong door costs a mirror: the room takes away the thing he is reading it by
  function breakMirror() {
    const next = mirrors.find(m => !m.broken);
    if (!next) return;
    next.broken = true;
    next.glass.mesh.material = new THREE.MeshStandardMaterial({ color: 0x0a0f16, roughness: 0.3, metalness: 0.4 });
    next.grp.children[0].material = new THREE.MeshStandardMaterial({ color: 0x2a3340, roughness: 0.9 });
    // shards: the glass falls out of its frame
    for (let i = 0; i < 9; i++) {
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(0.18 + Math.random() * 0.2, 0.18 + Math.random() * 0.2),
        new THREE.MeshStandardMaterial({ color: 0x9fb6cc, roughness: 0.2, metalness: 0.7, side: THREE.DoubleSide }));
      sh.position.copy(next.grp.position);
      sh.position.y = 0.06 + Math.random() * 0.4;
      sh.rotation.set(-Math.PI / 2 + Math.random(), Math.random() * 3, Math.random());
      sh.position.x += (Math.random() - 0.5) * 1.6;
      sh.position.z += (Math.random() - 0.5) * 0.6;
      g.add(sh);
    }
  }

  // ---- the reflection: half a second behind him, and it walks its own way
  const ghost = reflectionFigure();
  ghost.traverse(o => o.layers.set(2));
  g.add(ghost);
  const trail = [];
  let stillFor = 0;
  let lead = 0;

  lvl.update = (dt) => {
    runTweens(lvl, dt);
    const p = game.engine.pos;
    trail.push({ x: p.x, z: p.z, t: performance.now() });
    while (trail.length > 90) trail.shift();
    const moved = trail.length > 2
      ? Math.hypot(trail[trail.length - 1].x - trail[trail.length - 2].x, trail[trail.length - 1].z - trail[trail.length - 2].z)
      : 0;
    stillFor = moved < 0.004 ? stillFor + dt : 0;

    const lagIndex = Math.max(0, trail.length - 31);   // half a second at 60 Hz
    const lagged = trail[lagIndex] || { x: p.x, z: p.z };

    // stand still and it stops following him and goes to a door instead: that is
    // the whole read of the room, and it only happens in the glass
    const door = doors[answerIndex];
    const target = stillFor > 0.9
      ? { x: door.x, z: -8.2 }
      : { x: lagged.x, z: lagged.z };
    const k = stillFor > 0.9 ? 1.6 : 9;
    ghost.position.x = lerp(ghost.position.x, target.x, clamp(dt * k, 0, 1));
    ghost.position.z = lerp(ghost.position.z, target.z, clamp(dt * k, 0, 1));
    const dx = target.x - ghost.position.x, dz = target.z - ghost.position.z;
    if (Math.hypot(dx, dz) > 0.05) ghost.rotation.y = Math.atan2(dx, dz) + Math.PI;
    ghost.visible = trail.length > 8;
  };

  lvl.debugState = () => ({
    answer: 'm' + answerIndex,
    shiny: 'm' + shinyIndex,
    doors: doors.map(d => d.i),
    mirrors: mirrors.map(m => (m.broken ? 'broken' : 'whole')),
    done: !!lvl._done
  });
  lvl.onEnter = () => {
    game.fadeFromBlack(1400);
    game.setLevelTitle(T('w2_name'), 1);
  };
  return lvl;
}
