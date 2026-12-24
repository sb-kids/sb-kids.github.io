import * as THREE from 'three';
import { Engine } from './engine.js?v=20261224e';
import { GameAudio } from './audio.js?v=20261224e';
import { UI } from './ui.js?v=20261224e';
import { CONFIG, T, LANG, setLang } from './config.js?v=20261224e';
import { disposeTree } from './util.js?v=20261224e';
import * as LV from './levels.js?v=20261224e';
import { worldHedge } from './worlds/w1.js?v=20261224e';
import { worldPressure } from './worlds/w2-pressure.js?v=20261224e';
import { worldFloor } from './worlds/w4-floor.js?v=20261224e';
import { worldGravity } from './worlds/w5-gravity.js?v=20261224e';
import { worldBall } from './worlds/w6-ball.js?v=20261224e';
import { worldKeys } from './worlds/w7-keys.js?v=20261224e';

const LEVELS = {
  w1: worldHedge,
  w2p: worldPressure,
  w4: worldFloor,
  w5: worldGravity,
  w6: worldBall,
  w7: worldKeys,
  l6: LV.level6
  // arena (the subscribe reveal) is out of the game by Basel's call on 24 Dec: the
  // game ends on the last decision. The file stays in levels.js, unreachable, one
  // line from returning.
  // The old ladder rooms (l1-l5), the mirrors world (w2) and the shadow world (l7)
  // are out of the game by Basel's call on 23 Dec. They are also out of the table
  // and out of the bundle: a room that no run can reach does not ship, because a
  // door in it had no successor and nextId would have dropped the player straight
  // at the ending. The files stay in the repo, one import and one line each from
  // returning when he asks for them.
};

// the running order: the levels between the hedge and the last door are
// shuffled on every fresh entry, so the game is a different shape each time.
// the last level is pinned, never shuffled into the middle. the mirrors level is
// deliberately absent: it is Basel's own, kept dormant until he asks for it.
// Basel's call on 23 Dec: the old rooms are out of the game, not out of the
// build. His hedge maze is pinned first, his ten worlds will shuffle in the
// middle as each one lands, and the last door is pinned last. The six old rooms
// stay in the level table and on disk, unreachable, one line from returning.
// Basel's correction, same day: nothing is pinned at the front. Every world he
// wrote shuffles on a fresh entry, the hedge maze included, and the only fixed
// entry in the whole chain is the ending.
const CHAIN = ['w1', 'w2p', 'w4', 'w5', 'w6', 'w7'];
// the last decision is the ending and is never shuffled: the game has to end in the
// same place every run. no TAIL any more, because nothing follows it.
const TAIL = [];
const FINAL = 'l6';

class Game {
  constructor() {
    this.T = T;
    this.engine = new Engine(document.getElementById('pov-canvas'));
    this.audio = new GameAudio();
    this.ui = new UI();
    this.state = this.load();
    this.current = null;
    this.levelEnteredAt = Date.now();
    this.running = false;
    this.pendingWindow = null;

    const hemi = new THREE.HemisphereLight(0x445f8d, 0x070b14, 1.2);
    this.engine.scene.add(hemi);
    const dir = new THREE.DirectionalLight(0xbcd6ff, 0.8);
    dir.position.set(4, 9, 5);
    this.engine.scene.add(dir);

    this.engine.onStep = () => this.audio.step();
    this.engine.onFocus = (f) => this.ui.setPrompt(f ? f.label : null);
    this.engine.onPauseRequest = () => this.togglePause();
    this.orientDismissed = false;

    this.bindUI();
    this.ui.boot();
    this.ui.showStart(true);
    this.ui.showHud(false);
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
    window.SB_POV = {
      game: this,
      state: this.state,
      goto: (id, o) => this.goto(id, o),
      choose: (a, b, c) => this.choose(a, b, c),
      engine: this.engine,
      ui: this.ui,
      debug: {
        teleport: (x, z, yaw, pitch) => { this.engine.pos.x = x; this.engine.pos.z = z; if (yaw !== undefined) this.engine.lookAt(yaw, pitch || 0); },
        interact: () => this.engine.tryInteract(),
        focus: () => this.engine.focus && this.engine.focus.label,
        level: () => this.current && this.current.id,
        advance: (sec) => {
          let t = 0;
          while (t < sec) {
            this.engine.update(0.033);
            if (this.current && this.current.update) this.current.update(0.033);
            t += 0.033;
          }
          return t;
        }
      }
    };
  }

  load() {
    try {
      const raw = localStorage.getItem(CONFIG.STORAGE_KEY);
      if (raw) {
        const s = JSON.parse(raw);
        if (s && s.version === 1) return s;
      }
    } catch (e) { }
    return { version: 1, decisions: [], flags: {}, stage: null, variant: null, startedAt: null, finishedAt: null };
  }
  // one shuffle per entry, held in the save so the order cannot change under him
  // while he is inside a level
  buildOrder() {
    const a = CHAIN.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    // two pins, at the end: the last decision and then the reveal. the shuffle only
    // ever touches the rooms in front of them, so the game always ends the same way.
    return a.concat(TAIL, [FINAL]);
  }
  order() {
    if (!this.state.order || !this.state.order.length) {
      this.state.order = this.buildOrder();
      this.save();
    }
    return this.state.order;
  }
  nextId(id) {
    const o = this.order();
    const i = o.indexOf(id);
    // a level outside the running order never advances. It used to fall through to
    // the ending, so any room that became reachable by accident would have opened
    // its door onto the reveal. Staying put re-deals the room, which is the same
    // thing a wrong door does.
    if (i < 0) return id;
    return i + 1 < o.length ? o[i + 1] : FINAL;
  }
  save() {
    try { localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(this.state)); } catch (e) { }
  }
  reset() {
    this.state = { version: 1, decisions: [], flags: {}, stage: null, variant: null, startedAt: null, finishedAt: null };
    this.save();
    if (window.SB_POV) window.SB_POV.state = this.state;
  }

  bindUI() {
    const $ = id => document.getElementById(id);
    $('btn-start').addEventListener('click', () => this.start(false));
    const orientSkip = $('btn-orient-skip');
    if (orientSkip) orientSkip.addEventListener('click', () => { this.orientDismissed = true; this.checkOrient(); });
    $('btn-continue').addEventListener('click', () => this.start(true));
    $('btn-resume').addEventListener('click', () => this.togglePause(false));
    $('btn-restart').addEventListener('click', () => { this.reset(); this.togglePause(false); this.start(false); });
    $('btn-again').addEventListener('click', () => {
      document.getElementById('final').classList.add('hidden');
      this.reset(); this.start(false);
    });
    $('btn-pause').addEventListener('click', () => this.togglePause());
    $('btn-redo-level').addEventListener('click', () => this.redoLevel());
    const rg = $('btn-redo-game');
    let holdT = null;
    const startHold = (e) => {
      if (e && e.cancelable) e.preventDefault();
      if (this.engine.paused || !this.running) return;
      rg.classList.add('holding');
      clearTimeout(holdT);
      holdT = setTimeout(() => { rg.classList.remove('holding'); this.restartGame(); }, 700);
    };
    const cancelHold = () => { rg.classList.remove('holding'); clearTimeout(holdT); };
    if (rg) {
      rg.addEventListener('pointerdown', startHold);
      rg.addEventListener('touchstart', startHold, { passive: false });
      ['pointerup', 'pointercancel', 'pointerleave', 'touchend', 'touchcancel'].forEach(ev =>
        rg.addEventListener(ev, cancelHold));
    }
    this.engine.onInputEnabled = v => this.ui.setRedoEnabled(v);
    $('btn-audio').addEventListener('click', () => this.toggleAudio());
    const exitBtn = $('btn-exit');
    if (exitBtn) exitBtn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); this.leaveExperience(); });
    // the phone's back button must never leave a dead screen
    window.addEventListener('popstate', () => {
      const pause = document.getElementById('pause');
      if (pause && !pause.classList.contains('hidden')) {
        const r = document.getElementById('btn-resume');
        if (r) r.click();
        return;
      }
      if (this.running) { this.save(); location.replace('./'); }
    });
    // one tap, one interaction. this button used to listen for touchstart AND click, and
    // a phone fires both for a single tap, so every room's handler ran twice about 300 ms
    // apart: a key that turns, a pad that arms or a door that swings could be undone by
    // the second call. pointerdown covers touch, pen and mouse in one event, and nothing
    // listens for the synthesised click any more.
    const ib = $('btn-interact');
    ib.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      this.engine.tryInteract();
    });
    $('btn-start-settings').addEventListener('click', () => {
      document.getElementById('pause').classList.remove('hidden');
    });
    $('btn-lang').addEventListener('click', () => {
      const next = LANG.current === 'ar' ? 'en' : 'ar';
      try { localStorage.setItem('sb.pov.lang', next); } catch (e) { }
      location.reload();
    });
    const sens = $('set-sens');
    sens.addEventListener('input', () => { this.engine.sens = parseFloat(sens.value) || 1; this.saveSettings(); });
    const mot = $('set-motion');
    mot.addEventListener('change', () => { this.engine.reducedMotion = mot.checked; this.saveSettings(); });
    const aud = $('set-audio');
    aud.addEventListener('change', () => { this.audio.setMuted(!aud.checked); this.ui.setAudio(!aud.checked); });

    const savedSens = parseFloat(localStorage.getItem('sb.pov.sens') || '1');
    const savedMotion = localStorage.getItem('sb.pov.motion') === '1';
    sens.value = String(savedSens); this.engine.sens = savedSens;
    mot.checked = savedMotion; this.engine.reducedMotion = savedMotion;

    if (this.state.decisions.length) document.getElementById('btn-continue').classList.remove('hidden');
    // dev mode: the link he already uses, or five taps on the SB mark. it lives in the
    // URL and in this session only - never in localStorage, so a player cannot walk into
    // it on a later visit, and the picker is not in the DOM at all unless it is on
    this.devMode = /(^|[?&])dev=1/.test(location.search) || sessionStorage.getItem('sb.pov.dev') === '1';
    if (this.devMode) { try { sessionStorage.setItem('sb.pov.dev', '1'); } catch (e) { } }
    if (this.devMode) this.buildDevPicker();
    this.bindDevGesture();
    document.addEventListener('visibilitychange', () => {
      if (this.devMode) return;
      if (document.hidden && this.running && !this.engine.paused) this.togglePause(true);
    });
    window.addEventListener('resize', () => this.checkOrient());
    this.checkOrient();
  }

  // the rooms by number, built from the order the game actually deals so it cannot drift
  // from the chain. created only in dev mode: a hidden div is the first thing a curious
  // player finds
  buildDevPicker() {
    const start = document.getElementById('start');
    if (!start || document.getElementById('level-pick')) return;
    const order = this.order();
    const names = { w1: T('w1_name'), w2p: T('w2p_name'), arena: T('final_name') };
    const wrap = document.createElement('div');
    wrap.id = 'level-pick';
    wrap.className = 'level-pick';
    const label = document.createElement('span');
    label.className = 'level-pick-label';
    label.textContent = 'روح على غرفة';
    const row = document.createElement('div');
    row.className = 'level-pick-row';
    order.forEach((id, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = String(i + 1);
      b.title = names[id] || id;
      b.setAttribute('aria-label', (i + 1) + ' ' + (names[id] || id));
      b.addEventListener('click', () => this.start(false, id));
      row.appendChild(b);
    });
    wrap.appendChild(label);
    wrap.appendChild(row);
    const anchor = document.getElementById('btn-continue');
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(wrap, anchor.nextSibling);
    else start.appendChild(wrap);
  }

  bindDevGesture() {
    const mark = document.querySelector('.sb-mark');
    if (!mark || mark.dataset.devBound) return;
    mark.dataset.devBound = '1';
    let taps = 0, last = 0;
    mark.addEventListener('pointerdown', () => {
      const now = Date.now();
      taps = now - last < 900 ? taps + 1 : 1;
      last = now;
      if (taps >= 5) {
        taps = 0;
        try { sessionStorage.setItem('sb.pov.dev', '1'); } catch (e) { }
        this.devMode = true;
        this.buildDevPicker();
      }
    });
  }

  saveSettings() {
    try {
      localStorage.setItem('sb.pov.sens', String(this.engine.sens));
      localStorage.setItem('sb.pov.motion', this.engine.reducedMotion ? '1' : '0');
    } catch (e) { }
  }

  checkOrient() {
    // the game is landscape: every layout, the stick, the HUD and every frame in this
    // build were built and checked at 844x390, and there is no portrait layout to fall
    // back to. So the card is not advice, it is the only way to play - which means it
    // holds the controls while it is up instead of letting him play a layout nobody
    // designed.
    const portrait = window.innerHeight > window.innerWidth;
    const touch = matchMedia('(pointer: coarse)').matches;
    // an escape appears after a few seconds: if the phone cannot be turned, or the
    // coarse-pointer detection is wrong for his device, a gate with no way out is a
    // lockout - he would be staring at a card telling him to do something he has
    // already done, with the controls dead
    const blocked = portrait && touch && this.running && !this.orientDismissed;
    if (!portrait) this.orientDismissed = false;
    this.ui.showRotate(blocked);
    if (blocked) {
      clearTimeout(this._orientTimer);
      this._orientTimer = setTimeout(() => this.ui.showRotateSkip(true), 4000);
    } else {
      clearTimeout(this._orientTimer);
      this.ui.showRotateSkip(false);
    }
    if (this.running && !this.engine.paused) this.engine.setInputEnabled(!blocked);
  }

  start(resume, at) {
    this.audio.start();
    this.ui.showStart(false);
    this.ui.showLoading(true, 0.15);
    setTimeout(() => this.ui.showLoading(true, 0.55), 180);
    setTimeout(() => { this.ui.showLoading(true, 0.9); }, 420);
    setTimeout(() => this.ui.showLoading(false), 900);
    document.getElementById('pause').classList.add('hidden');
    this.ui.showHud(true);
    this.running = true;
    this.checkOrient();
    if (!document.fullscreenElement && document.documentElement.requestFullscreen && matchMedia('(pointer: coarse)').matches) {
      document.documentElement.requestFullscreen().catch(() => { });
    }
    if (!this.state.startedAt) { this.state.startedAt = Date.now(); this.save(); }
    if (at) this.goto(at, { variant: 'pick' });
    else if (resume && this.state.stage) this.goto(this.state.stage, { variant: this.state.variant });
    // open on the first room of the order that was dealt, not on a hard-coded
    // world: the chip number comes from that order, so opening on w1 while the
    // shuffle put w2p first showed him chip 2 and skipped a room entirely
    else this.goto(this.order()[0], {});
  }

  redoLevel() {
    if (!this.running || this.engine.paused || !this.current) return;
    // 300ms of grace: a tap meant for the enter button cannot wipe the room
    if (Date.now() - this.levelEnteredAt < 300) return;
    const id = this.current.id;
    const variant = this.state.variant;
    if (this._levelSnapshot) this.state = JSON.parse(JSON.stringify(this._levelSnapshot));
    this.goto(id, { variant });
  }

  restartGame() {
    this.reset();
    this.togglePause(false);
    this.start(false);
  }

  togglePause(force) {
    if (!this.running) return;
    const next = force === undefined ? !this.engine.paused : force;
    this.engine.paused = next;
    this.ui.showPause(next);
    if (next) { this.engine.setInputEnabled(false); if (document.exitPointerLock) document.exitPointerLock(); }
    else this.engine.setInputEnabled(true);
  }

  toggleAudio() {
    this.audio.setMuted(!this.audio.muted);
    this.ui.setAudio(this.audio.muted);
    const aud = document.getElementById('set-audio');
    if (aud) aud.checked = !this.audio.muted;
  }

  goto(id, opts = {}) {
    const build = LEVELS[id];
    if (!build) return;
    this.ui.fadeTo(430);
    setTimeout(() => {
      if (this.current) {
        if (this.current.onExit) this.current.onExit();
        this.engine.scene.remove(this.current.group);
        disposeTree(this.current.group);
      }
      this.engine.interactables = [];
      this.engine.colliders = [];
      this.engine.focus = null;
      this.ui.setPrompt(null);

      const lvl = build(this);
      this.current = lvl;
      this.state.stage = id;
      this.state.variant = opts.variant || null;
      this.save();

      this.engine.scene.add(lvl.group);
      this.engine.scene.fog = lvl.fog ? new THREE.FogExp2(lvl.fog.color, lvl.fog.density) : null;
      this.engine.bounds = lvl.bounds;
      this.engine.colliders = lvl.colliders;
      this.engine.interactables = lvl.interactables;
      this.engine.pos.set(lvl.spawn.x, 0, lvl.spawn.z);
      this.engine.eye = CONFIG.EYE_HEIGHT;
      this.engine.eyeTarget = CONFIG.EYE_HEIGHT;
      this.engine.lookAt(lvl.spawn.yaw, lvl.spawn.pitch || 0);
      this.engine.vel.set(0, 0);
      this.engine.setInputEnabled(true);
      // the rotate gate has to survive the level entry, which turns input back on
      this.checkOrient();
      this.audio.ambience(lvl.ambience || 'room');
      this.levelEnteredAt = Date.now();
      this.engine.resize();
      // snapshot the state as this level starts, so a redo restores the level
      // rather than rewinding a single decision
      this._levelSnapshot = JSON.parse(JSON.stringify(this.state));
      // compile every new material while the screen is still black, so the first
      // frame of the level does not stall exactly as control returns
      try { this.engine.renderer.compile(this.engine.scene, this.engine.camera); } catch (e) { }
      if (lvl.onEnter) lvl.onEnter();
      this.ui.fadeFrom(750);
    }, 460);
  }

  // the number is the room's place in this run, not a number written into the room:
  // the chain shuffles and grows, so a hard-coded number is wrong the moment a world
  // lands or the order changes
  setLevelTitle(name, n) {
    const id = this.current && this.current.id;
    const o = this.order();
    const i = id ? o.indexOf(id) : -1;
    this.ui.setLevel(i >= 0 ? i + 1 : n, name || '');
  }

  choose(levelId, choiceId, meta = {}) {
    const ms = Date.now() - this.levelEnteredAt;
    this.state.decisions.push({
      level: levelId,
      choice: choiceId,
      label: meta.label || choiceId,
      ms,
      variant: this.state.variant,
      at: new Date().toISOString()
    });
    this.save();
    this.audio.uiTick();
  }

  leaveExperience() {
    // out of the experience and back to the library he came from
    try { this.save(); } catch (e) { }
    // if the site ever opens the game inside a frame, the frame is not the
    // thing to navigate: send the page that holds it back instead
    if (window.self !== window.top) {
      try { window.top.history.back(); return; } catch (e) { }
      try { window.top.location.href = './'; return; } catch (e) { }
    }
    if (history.length > 1) { history.back(); return; }
    location.href = './';
  }

  systemChose() {
    this.ui.say(T('ui_system') + ': ' + T('ui_system_chose'), 2600);
    this.audio.buzz();
    this.ui.flash('#ff4a3a', 300);
    this.engine.shake(0.08, 0.4);
  }

  say(text, ms) { this.ui.say(text, ms); }
  toast(text, ms) { this.ui.toast(text, ms); }
  flash(color, ms) { this.ui.flash(color, ms); }
  fadeFromBlack(ms) { this.ui.fadeFrom(ms); }
  fadeToBlack(ms) { this.ui.fadeTo(ms); }

  prepareChannel() {
    if (this.pendingWindow && !this.pendingWindow.closed) return;
    try {
      this.pendingWindow = window.open('about:blank', '_blank');
      if (this.pendingWindow) {
        this.pendingWindow.document.write('<!doctype html><title>SB</title><body style="margin:0;background:#02030a;color:#f0c67a;font:600 16px system-ui;display:grid;place-items:center;height:100vh">SB</body>');
      }
    } catch (e) { this.pendingWindow = null; }
  }

  openChannel() {
    const url = CONFIG.CHANNEL_URL;
    if (this.pendingWindow && !this.pendingWindow.closed) {
      try { this.pendingWindow.location.replace(url); return; } catch (e) { }
    }
    try { window.open(url, '_blank', 'noopener'); } catch (e) { }
    this.state.flags.channelBlocked = true;
  }

  finalSequence() {
    this.state.finishedAt = Date.now();
    this.save();
    this.ui.showHud(false);
    this.ui.finalSequence(this.state);
    this.audio.ambience('calm');
  }

  loop() {
    requestAnimationFrame(this.loop);
    const now = performance.now();
    // the frame's own time, kept for the fps adapter; the simulation no longer
    // uses it directly
    const dt = Math.min(0.5, (now - (this.last || now)) / 1000);
    this.last = now;
    if (!this.running) return;

    if (!this.engine.paused) {
      // fixed 120 Hz steps drawn from an accumulator. The old loop clamped dt at
      // 100 ms and ran two substeps, so any frame slower than that threw away real
      // time: on a busy phone the walk visibly lost ground, which is the catch
      // Basel felt mid-corridor. Now simulated time follows the wall clock up to
      // half a second per frame, so a slow frame costs frames, not metres.
      this.acc = Math.min(0.5, (this.acc || 0) + dt);
      const FIXED = 1 / 120;
      let n = 0;
      while (this.acc >= FIXED && n < 60) {
        this.engine.update(FIXED);
        if (this.current && this.current.update) this.current.update(FIXED);
        this.audio.update(FIXED);
        this.acc -= FIXED; n++;
      }
    }
    const s = this.engine.stick;
    this.ui.setStick(s.active, s.knobX, s.knobY, s.ox, s.oy);
    this.engine.render();
    this.adapt(dt);
  }

  adapt(dt) {
    this._acc = (this._acc || 0) + dt;
    this._frames = (this._frames || 0) + 1;
    if (this._acc > 2.5) {
      const fps = this._frames / this._acc;
      if (fps < 42 && this.engine.quality > 0) { this.engine.quality--; this.engine.applyQuality(); }
      else if (fps > 58 && this.engine.quality < 2 && !this.engine.mobile) { this.engine.quality++; this.engine.applyQuality(); }
      this._acc = 0; this._frames = 0;
      this.fps = fps;
    }
  }
}

try {
  const savedLang = localStorage.getItem('sb.pov.lang');
  if (savedLang) setLang(savedLang);
} catch (e) { }
new Game();
