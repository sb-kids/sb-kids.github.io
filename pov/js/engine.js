import * as THREE from './vendor/three.module.js?v=20261224b';
import { RoomEnvironment } from './addons/RoomEnvironment.js?v=20261224b';
import { CONFIG } from './config.js?v=20261224b';
import { clamp, damp } from './util.js?v=20261224b';

const isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;

export class Engine {
  constructor(canvas) {
    this.canvas = canvas;
    this.mobile = isTouch && window.matchMedia('(pointer: coarse)').matches;
    this.renderer = new THREE.WebGLRenderer({
      canvas, antialias: !this.mobile, powerPreference: 'high-performance', stencil: false
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x03060e);
    this.camera = new THREE.PerspectiveCamera(this.mobile ? CONFIG.FOV_MOBILE : CONFIG.FOV_DESKTOP, 1, 0.06, 160);
    this.camera.rotation.order = 'YXZ';

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.06);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.55;
    pmrem.dispose();

    this.pos = new THREE.Vector3(0, CONFIG.EYE_HEIGHT, 0);
    this.yaw = 0; this.pitch = 0;
    this.eye = CONFIG.EYE_HEIGHT;
    this.eyeTarget = CONFIG.EYE_HEIGHT;
    this.vel = new THREE.Vector2(0, 0);
    this.bobPhase = 0; this.bobAmp = 0;
    this.roll = 0;

    this.keys = Object.create(null);
    this.stick = { x: 0, y: 0, active: false, ox: 0, oy: 0, knobX: 0, knobY: 0, id: null };
    this.lookTouch = { active: false, id: null, x: 0, y: 0 };
    this.lookDelta = { x: 0, y: 0 };
    this.pendingYaw = 0; this.pendingPitch = 0;

    this.colliders = [];
    this.bounds = { x1: -50, x2: 50, z1: -50, z2: 50 };
    this.interactables = [];
    this.focus = null;
    this.focusDist = 0;

    this.sens = CONFIG.SENS_DEFAULT;
    this.reducedMotion = false;
    this.inputEnabled = false;
    this.lookEnabled = true;
    this.paused = false;
    this.locked = false;
    this.onStep = null;
    this.onFocus = null;
    this.onPauseRequest = null;

    this.shakeAmp = 0; this.shakeT = 0;
    this._ray = new THREE.Raycaster();
    this._center = new THREE.Vector2(0, 0);

    this.quality = this.mobile ? 1 : 2;
    this.applyQuality();
    this.setupInput();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 120));
  }

  applyQuality() {
    const dpr = window.devicePixelRatio || 1;
    const cap = this.quality >= 2 ? 2 : this.quality === 1 ? 1.5 : 1;
    this.renderer.setPixelRatio(Math.min(dpr, cap));
    this.renderer.shadowMap.enabled = this.quality >= 2;
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    const base = (w > h) ? (this.mobile ? CONFIG.FOV_MOBILE : CONFIG.FOV_DESKTOP) : CONFIG.FOV_MOBILE + 4;
    // fov is vertical: on a tall viewport that squeezes the horizontal field down to a
    // slice of the room, so widen the vertical fov until the horizontal one is usable
    const MIN_H_FOV = 62 * Math.PI / 180;
    const hHalf = Math.atan(Math.tan(base * Math.PI / 360) * this.camera.aspect);
    const vFromH = 2 * Math.atan(Math.tan(MIN_H_FOV / 2) / this.camera.aspect) * 180 / Math.PI;
    this.camera.fov = (hHalf * 2 < MIN_H_FOV) ? Math.min(96, vFromH) : base;
    this.camera.updateProjectionMatrix();
  }

  setupInput() {
    const el = this.canvas;
    window.addEventListener('keydown', e => {
      const k = e.key.toLowerCase();
      this.keys[k] = true;
      if (k === 'escape') { if (this.onPauseRequest) this.onPauseRequest(); }
      if (k === 'e' || k === 'enter') { this.tryInteract(); }
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    });
    window.addEventListener('keyup', e => { this.keys[e.key.toLowerCase()] = false; });
    window.addEventListener('blur', () => { this.keys = Object.create(null); this.stick.active = false; this.stick.x = this.stick.y = 0; });

    el.addEventListener('mousedown', e => {
      if (!this.inputEnabled || this.paused) return;
      if (this.mobile) return;
      if (document.pointerLockElement !== el) {
        if (el.requestPointerLock) el.requestPointerLock();
        // if the browser refuses pointer lock (some in-app browsers do), the next
        // click still has to work, so fall through to interaction
        if (this._lockAsked) this.tryInteract();
        this._lockAsked = true;
        return;
      }
      this.tryInteract();
    });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === el;
    });
    document.addEventListener('mousemove', e => {
      if (!this.locked || !this.inputEnabled || this.paused) return;
      this.lookDelta.x += e.movementX;
      this.lookDelta.y += e.movementY;
    });

    const touchLook = e => {
      if (!this.inputEnabled || this.paused) return;
      const r = el.getBoundingClientRect();
      for (const t of e.changedTouches) {
        const x = t.clientX - r.left, y = t.clientY - r.top;
        if (e.type === 'touchstart') {
          const leftZone = x < r.width * 0.46;
          if (leftZone && !this.stick.active) {
            this.stick.active = true; this.stick.id = t.identifier;
            this.stick.ox = x; this.stick.oy = y;
            this.stick.x = 0; this.stick.y = 0; this.stick.knobX = 0; this.stick.knobY = 0;
          } else if (!leftZone && !this.lookTouch.active) {
            this.lookTouch.active = true; this.lookTouch.id = t.identifier;
            this.lookTouch.x = x; this.lookTouch.y = y;
          }
        } else if (e.type === 'touchmove') {
          if (this.stick.active && t.identifier === this.stick.id) {
            const dx = x - this.stick.ox, dy = y - this.stick.oy;
            const R = 62;
            const len = Math.hypot(dx, dy) || 1;
            const k = Math.min(1, len / R);
            this.stick.x = (dx / len) * k;
            this.stick.y = (dy / len) * k;
            this.stick.knobX = (dx / len) * Math.min(len, R);
            this.stick.knobY = (dy / len) * Math.min(len, R);
          } else if (this.lookTouch.active && t.identifier === this.lookTouch.id) {
            this.lookDelta.x += (x - this.lookTouch.x);
            this.lookDelta.y += (y - this.lookTouch.y);
            this.lookTouch.x = x; this.lookTouch.y = y;
          }
        } else if (e.type === 'touchend' || e.type === 'touchcancel') {
          if (t.identifier === this.stick.id) {
            this.stick.active = false; this.stick.x = 0; this.stick.y = 0;
            this.stick.knobX = 0; this.stick.knobY = 0; this.stick.id = null;
          }
          if (t.identifier === this.lookTouch.id) { this.lookTouch.active = false; this.lookTouch.id = null; }
        }
      }
    };
    ['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach(t =>
      el.addEventListener(t, touchLook, { passive: false })
    );
    el.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  }

  setInputEnabled(v) {
    this.inputEnabled = v;
    if (this.onInputEnabled) this.onInputEnabled(v);
    if (!v) { this.stick.x = 0; this.stick.y = 0; this.stick.active = false; this.keys = Object.create(null); }
  }

  lookAt(yaw, pitch) { this.yaw = yaw; this.pitch = pitch === undefined ? 0 : pitch; }

  shake(amp, dur) {
    if (this.reducedMotion) amp *= 0.25;
    this.shakeAmp = Math.max(this.shakeAmp, amp);
    this.shakeT = Math.max(this.shakeT, dur);
  }

  // inside a collider's expanded box?
  insideBox(c, x, z) {
    const r = CONFIG.PLAYER_RADIUS;
    return x > c.x1 - r && x < c.x2 + r && z > c.z1 - r && z < c.z2 + r;
  }

  blocked(x, z) {
    const r = CONFIG.PLAYER_RADIUS;
    if (x < this.bounds.x1 + r || x > this.bounds.x2 - r || z < this.bounds.z1 + r || z > this.bounds.z2 - r) return true;
    for (const c of this.colliders) {
      // a baked grid collider answers for itself: the maze has curved walls, and a
      // walkable mask dilated by the player radius is cheaper and truer than
      // hundreds of boxes
      if (c.grid) {
        if (c.grid.blocked(x, z) && !c.grid.blocked(this.pos.x, this.pos.z)) return true;
        continue;
      }
      if (!this.insideBox(c, x, z)) continue;
      // already inside this collider (spawned in it, or pushed in by a scripted
      // move): let the player out instead of pinning them against every direction
      if (this.insideBox(c, this.pos.x, this.pos.z)) continue;
      return true;
    }
    return false;
  }

  update(dt) {
    const sens = (this.mobile ? 0.0042 : 0.0023) * this.sens;
    if (this.lookEnabled && this.inputEnabled && !this.paused) {
      // deliver the pointer delta through a short first-order lag instead of
      // applying the whole frame's delta in one step, so turning is a curve and
      // not a staircase at whatever frame rate the phone happens to hold.
      this.pendingYaw += -this.lookDelta.x * sens;
      this.pendingPitch += -this.lookDelta.y * sens;
      const rel = 1 - Math.exp(-CONFIG.LOOK_K * dt);
      let dy = this.pendingYaw * rel;
      let dp = this.pendingPitch * rel;
      const cap = CONFIG.LOOK_STEP_CAP;
      if (dy > cap) dy = cap; else if (dy < -cap) dy = -cap;
      if (dp > cap) dp = cap; else if (dp < -cap) dp = -cap;
      this.pendingYaw -= dy; this.pendingPitch -= dp;
      this.yaw += dy;
      this.pitch = clamp(this.pitch + dp, -1.32, 1.32);
    } else {
      this.pendingYaw = 0; this.pendingPitch = 0;
    }
    this.lookDelta.x = 0; this.lookDelta.y = 0;

    let mx = 0, mz = 0;
    if (this.inputEnabled && !this.paused) {
      if (this.keys['w'] || this.keys['arrowup']) mz -= 1;
      if (this.keys['s'] || this.keys['arrowdown']) mz += 1;
      if (this.keys['a'] || this.keys['arrowleft']) mx -= 1;
      if (this.keys['d'] || this.keys['arrowright']) mx += 1;
      if (this.stick.active) { mx += this.stick.x; mz += this.stick.y; }
    }
    const len = Math.hypot(mx, mz);
    if (len > 1) { mx /= len; mz /= len; }
    const speed = CONFIG.SPEED * (this.keys['shift'] ? 1.5 : 1);
    // camera basis: forward is (-sin, -cos), right is (cos, -sin). the stick has
    // to move along those, or forward and strafe come out mirrored for any yaw
    // that is not 0 or 180 degrees.
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const wx = (mx * cos + mz * sin) * speed;
    const wz = (-mx * sin + mz * cos) * speed;
    const want = Math.hypot(wx, wz), have = Math.hypot(this.vel.x, this.vel.y);
    const k = want > have ? CONFIG.ACCEL_K : CONFIG.DECEL_K;
    this.vel.x = damp(this.vel.x, wx, k, dt);
    this.vel.y = damp(this.vel.y, wz, k, dt);

    const nx = this.pos.x + this.vel.x * dt;
    const nz = this.pos.z + this.vel.y * dt;
    // slide: drop the blocked component, keep the tangential one, so contact
    // with a wall or a door jamb does not jolt the walk to a stop
    if (!this.blocked(nx, this.pos.z)) this.pos.x = nx; else this.vel.x = 0;
    if (!this.blocked(this.pos.x, nz)) this.pos.z = nz; else this.vel.y = 0;

    const moving = Math.hypot(this.vel.x, this.vel.y);
    // law 2 of the build: the camera never bobs with the walk. the walk is the
    // motion; the head does not add its own.
    const bobTarget = 0;
    this.bobAmp = damp(this.bobAmp, bobTarget, 8, dt);
    const prev = this.bobPhase;
    this.bobPhase += dt * (6.2 + moving * 1.4) * (moving > 0.12 ? 1 : 0);
    if (moving > 0.35 && Math.floor(prev / Math.PI) !== Math.floor(this.bobPhase / Math.PI) && this.onStep) this.onStep();

    this.eye = damp(this.eye, this.eyeTarget, 6, dt);

    const bobY = Math.sin(this.bobPhase * 2) * 0.028 * this.bobAmp * (this.reducedMotion ? 0.3 : 1);
    const bobX = Math.cos(this.bobPhase) * 0.022 * this.bobAmp * (this.reducedMotion ? 0.3 : 1);
    this.roll = damp(this.roll, Math.cos(this.bobPhase) * 0.006 * this.bobAmp * (this.reducedMotion ? 0.2 : 1), 6, dt);

    let shakeX = 0, shakeY = 0;
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const a = this.shakeAmp * Math.min(1, this.shakeT * 3);
      shakeX = (Math.random() - 0.5) * a;
      shakeY = (Math.random() - 0.5) * a;
      if (this.shakeT <= 0) this.shakeAmp = 0;
    }

    this.camera.position.set(this.pos.x + bobX + shakeX, this.eye + bobY + shakeY, this.pos.z);
    this.camera.rotation.set(this.pitch, this.yaw, this.roll + shakeX * 0.4);

    this.updateFocus();
  }

  updateFocus() {
    if (!this.interactables.length) { if (this.focus) { this.focus = null; if (this.onFocus) this.onFocus(null); } return; }
    const objs = [];
    for (const it of this.interactables) {
      if (it.enabled === false) continue;
      if (it.object && it.object.visible) objs.push(it.object);
      if (it.hitbox && it.hitbox.visible) objs.push(it.hitbox);
    }
    // A pickup is chosen by distance, not by aim. A piece on the floor beside your
    // feet is what you mean even when a door is dead ahead and the reticle is up
    // at its window - the door wins every raycast and the piece never gets a
    // prompt, which reads as the room not listening.
    const pfx = -Math.sin(this.yaw), pfz = -Math.cos(this.yaw);
    let pick = null, pickD = CONFIG.PICKUP_DIST;
    for (const it of this.interactables) {
      if (!it.pickup || it.enabled === false) continue;
      const po = it.hitbox || it.object;
      if (!po) continue;
      po.updateWorldMatrix(true, false);
      const pw = this._pw || (this._pw = new THREE.Vector3());
      po.getWorldPosition(pw);
      const pdx = pw.x - this.pos.x, pdz = pw.z - this.pos.z;
      const pd = Math.hypot(pdx, pdz);
      if (pd > pickD || pd < 0.01) continue;
      if ((pdx * pfx + pdz * pfz) / pd < 0.2) continue;
      const pn = this._pndc || (this._pndc = new THREE.Vector3());
      pn.copy(pw).project(this.camera);
      if (pn.z > 1 || pn.z < -1 || Math.abs(pn.x) > 0.96 || Math.abs(pn.y) > 0.96) continue;
      pickD = pd; pick = it;
    }
    if (pick) {
      if (pick !== this.focus) {
        this.focus = pick; this.focusDist = pickD;
        if (this.onFocus) this.onFocus(pick);
      } else this.focusDist = pickD;
      return;
    }
    this._ray.far = CONFIG.INTERACT_DIST;
    const c = CONFIG.INTERACT_CONE;
    const offsets = [[0, 0], [c, 0], [-c, 0], [0, c], [0, -c], [c * 0.7, c * 0.7], [-c * 0.7, c * 0.7]];
    let found = null, dist = 0;
    for (const [ox, oy] of offsets) {
      this._ray.setFromCamera({ x: ox, y: oy }, this.camera);
      this._ray.far = CONFIG.INTERACT_DIST;
      const hits = this._ray.intersectObjects(objs, true);
      for (const h of hits) {
        let o = h.object;
        while (o && !o.userData.__interactRef) o = o.parent;
        if (o && o.userData.__interactRef.enabled !== false) { found = o.userData.__interactRef; dist = h.distance; break; }
      }
      if (found) break;
    }
    // nothing under the reticle: take the nearest thing close in front of the
    // player, so standing beside a door does not require pixel-perfect aiming
    if (!found) {
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
      let best = CONFIG.INTERACT_DIST;
      for (const it of this.interactables) {
        if (it.enabled === false) continue;
        const o = it.hitbox || it.object;
        if (!o) continue;
        // world position, not local: a hitbox parented to a level group carries a
        // local position of its own and read as metres away from where it stands
        o.updateWorldMatrix(true, false);
        const wp = this._wp || (this._wp = new THREE.Vector3());
        o.getWorldPosition(wp);
        const dx = wp.x - this.pos.x, dz = wp.z - this.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > best || d < 0.01) continue;
        if ((dx * fx + dz * fz) / d < 0.55) continue;
        // and it has to be on screen: a prompt that names something the player
        // cannot see, because it is behind him or off the side of the frame, is a
        // prompt with no object attached to it. project it and require it inside
        // the frame.
        const ndc = this._ndc || (this._ndc = new THREE.Vector3());
        ndc.copy(wp).project(this.camera);
        if (ndc.z > 1 || ndc.z < -1 || Math.abs(ndc.x) > 0.96 || Math.abs(ndc.y) > 0.96) continue;
        best = d; found = it; dist = d;
      }
    }
    if (found !== this.focus) {
      this.focus = found;
      this.focusDist = dist;
      if (this.onFocus) this.onFocus(found);
    } else this.focusDist = dist;
  }

  tryInteract() {
    if (this.paused || !this.inputEnabled) return false;
    if (this.focus && typeof this.focus.onInteract === 'function') {
      this.focus.onInteract(this.focus);
      return true;
    }
    return false;
  }

  render() { this.renderer.render(this.scene, this.camera); }
}
