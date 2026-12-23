/* All sound is synthesised in the browser: no downloaded audio, no licence questions,
   and nothing to load on a phone before the first frame. */
export class GameAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.ambNodes = [];
    this.ambProfile = 'none';
    this.alarmOn = false;
    this.alarmT = 0;
    this.started = false;
  }

  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.9;
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 4;
    this.master.connect(comp).connect(this.ctx.destination);
    this.started = true;
    this.noiseBuf = this._noiseBuffer(2.0);
  }

  _noiseBuffer(sec) {
    const n = Math.floor(this.ctx.sampleRate * sec);
    const b = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.2;
    }
    return b;
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.08);
  }

  _now() { return this.ctx ? this.ctx.currentTime : 0; }

  tone(o = {}) {
    if (!this.ctx || this.muted) return;
    const t = this._now() + (o.at || 0);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.freq || 220, t);
    if (o.sweepTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.sweepTo), t + (o.dur || 0.4));
    const peak = (o.gain === undefined ? 0.2 : o.gain);
    const atk = o.attack === undefined ? 0.008 : o.attack;
    const dur = o.dur || 0.4;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = osc;
    if (o.filter) {
      const f = this.ctx.createBiquadFilter();
      f.type = o.filter; f.frequency.value = o.filterFreq || 900; f.Q.value = o.q || 1;
      node.connect(f); node = f;
    }
    node.connect(g).connect(this.master);
    osc.start(t); osc.stop(t + dur + 0.05);
  }

  noise(o = {}) {
    if (!this.ctx || this.muted || !this.noiseBuf) return;
    const t = this._now() + (o.at || 0);
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = o.filter || 'bandpass';
    f.frequency.setValueAtTime(o.freq || 800, t);
    if (o.sweepTo) f.frequency.exponentialRampToValueAtTime(Math.max(40, o.sweepTo), t + (o.dur || 0.3));
    f.Q.value = o.q || 1.2;
    const g = this.ctx.createGain();
    const peak = o.gain === undefined ? 0.18 : o.gain;
    const dur = o.dur || 0.3;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + (o.attack || 0.01));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t); src.stop(t + dur + 0.05);
  }

  step() {
    this.noise({ freq: 260 + Math.random() * 120, dur: 0.16, gain: 0.10, filter: 'lowpass', attack: 0.004, q: 0.7 });
    this.noise({ freq: 1700, dur: 0.06, gain: 0.028, filter: 'bandpass', q: 2.2 });
  }
  breath() {
    this.noise({ freq: 520, sweepTo: 300, dur: 0.85, gain: 0.07, filter: 'bandpass', q: 1.6, attack: 0.25 });
    this.noise({ freq: 380, sweepTo: 240, dur: 0.9, gain: 0.05, filter: 'bandpass', q: 1.4, attack: 0.3, at: 1.1 });
  }
  click() { this.tone({ freq: 1180, dur: 0.07, gain: 0.10, type: 'square' }); this.noise({ freq: 3000, dur: 0.04, gain: 0.05 }); }
  uiTick() { this.tone({ freq: 880, dur: 0.05, gain: 0.05, type: 'triangle' }); }
  buzz() {
    this.tone({ freq: 118, dur: 0.5, gain: 0.12, type: 'sawtooth', filter: 'lowpass', filterFreq: 700 });
    this.noise({ freq: 220, dur: 0.4, gain: 0.08, filter: 'lowpass' });
  }
  door() {
    this.noise({ freq: 340, sweepTo: 90, dur: 1.5, gain: 0.16, filter: 'lowpass', q: 1.1, attack: 0.05 });
    this.tone({ freq: 74, sweepTo: 42, dur: 1.6, gain: 0.13, type: 'sawtooth', filter: 'lowpass', filterFreq: 320, attack: 0.05 });
    this.noise({ freq: 2600, sweepTo: 1400, dur: 0.35, gain: 0.05, filter: 'bandpass', q: 3, at: 1.25 });
  }
  metal() {
    this.noise({ freq: 1800, sweepTo: 400, dur: 0.5, gain: 0.12, filter: 'bandpass', q: 6 });
    this.tone({ freq: 420, sweepTo: 180, dur: 0.5, gain: 0.07, type: 'square', filter: 'lowpass', filterFreq: 1200 });
  }
  sparks() {
    for (let i = 0; i < 7; i++) this.noise({ freq: 2200 + Math.random() * 3000, dur: 0.06, gain: 0.06, filter: 'bandpass', q: 8, at: i * 0.055 + Math.random() * 0.03 });
    this.noise({ freq: 900, dur: 0.6, gain: 0.07, filter: 'highpass' });
  }
  whoosh() { this.noise({ freq: 240, sweepTo: 1400, dur: 0.75, gain: 0.12, filter: 'bandpass', q: 0.9, attack: 0.12 }); }
  impact() {
    this.tone({ freq: 90, sweepTo: 38, dur: 0.7, gain: 0.22, type: 'sine' });
    this.noise({ freq: 400, dur: 0.4, gain: 0.14, filter: 'lowpass' });
  }
  pulse() {
    this.tone({ freq: 160, sweepTo: 720, dur: 1.4, gain: 0.16, type: 'sine', attack: 0.05 });
    this.tone({ freq: 240, sweepTo: 1080, dur: 1.6, gain: 0.09, type: 'triangle', attack: 0.08 });
    this.noise({ freq: 600, sweepTo: 4200, dur: 1.5, gain: 0.09, filter: 'bandpass', q: 0.8, attack: 0.2 });
  }
  chime() {
    [880, 1174, 1568].forEach((f, i) => this.tone({ freq: f, dur: 1.1, gain: 0.09, type: 'sine', at: i * 0.11, attack: 0.02 }));
  }
  sweepUp() { this.tone({ freq: 120, sweepTo: 900, dur: 1.1, gain: 0.10, type: 'triangle', attack: 0.1 }); }

  ambience(profile) {
    if (!this.ctx || this.ambProfile === profile) return;
    this.ambProfile = profile;
    this.ambNodes.forEach(n => { try { n.stop ? n.stop() : n.disconnect(); } catch (e) { } });
    this.ambNodes = [];
    if (profile === 'none') return;
    const t = this._now();
    const g = this.ctx.createGain();
    g.gain.value = 0.0001;
    g.connect(this.master);
    const target = profile === 'calm' ? 0.09 : profile === 'alarm' ? 0.13 : 0.11;
    g.gain.setTargetAtTime(target, t, 1.2);

    // world 1's own layer: wind through hedges, and a low flute under it.
    // kept quiet on purpose: it is a place, not a soundtrack.
    if (profile === 'dawn') {
      const wind = this.ctx.createBufferSource();
      wind.buffer = this.noiseBuf; wind.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.7;
      const wg = this.ctx.createGain();
      wg.gain.value = 0.055;
      // the wind breathes: a slow swell on the gain, not a loop you can hear
      const lfo = this.ctx.createOscillator();
      lfo.type = 'sine'; lfo.frequency.value = 0.06;
      const lfoG = this.ctx.createGain();
      lfoG.gain.value = 0.028;
      lfo.connect(lfoG).connect(wg.gain);
      wind.connect(bp).connect(wg).connect(g);
      wind.start(); lfo.start();
      this.ambNodes.push(wind, lfo);

      // two soft tones a fifth apart, drifting: the flute under the wind
      [196.0, 293.66].forEach((f, i) => {
        const o = this.ctx.createOscillator();
        o.type = 'sine'; o.frequency.value = f;
        const og = this.ctx.createGain();
        og.gain.value = 0.0001;
        og.gain.setTargetAtTime(0.026 - i * 0.008, this._now() + i * 1.4, 3.2);
        const drift = this.ctx.createOscillator();
        drift.type = 'sine'; drift.frequency.value = 0.03 + i * 0.017;
        const dg = this.ctx.createGain();
        dg.gain.value = 0.008;
        drift.connect(dg).connect(og.gain);
        o.connect(og).connect(g);
        o.start(); drift.start();
        this.ambNodes.push(o, drift);
      });
      this.ambGain = g;
      return;
    }

    // low room tone
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf; src.loop = true;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = profile === 'calm' ? 420 : 260; lp.Q.value = 0.8;
    src.connect(lp).connect(g);
    src.start();
    this.ambNodes.push(src);

    // drone
    const base = profile === 'calm' ? 55 : profile === 'alarm' ? 68 : 46;
    [1, 1.005, 2].forEach((mul, i) => {
      const o = this.ctx.createOscillator();
      o.type = i === 2 ? 'triangle' : 'sine';
      o.frequency.value = base * mul;
      const og = this.ctx.createGain();
      og.gain.value = i === 2 ? 0.05 : 0.16;
      o.connect(og).connect(g);
      o.start();
      this.ambNodes.push(o);
    });
    if (profile === 'calm') {
      // slow shimmering pad
      [220, 277.18, 329.63].forEach((f, i) => {
        const o = this.ctx.createOscillator();
        o.type = 'sine'; o.frequency.value = f;
        const og = this.ctx.createGain();
        og.gain.value = 0.0001;
        og.gain.setTargetAtTime(0.035, this._now() + i * 0.6, 2.5);
        o.connect(og).connect(g);
        o.start();
        this.ambNodes.push(o);
      });
    }
    this.ambGain = g;
  }

  setAlarm(on) {
    this.alarmOn = on;
    if (on) this.alarmT = 0;
  }

  update(dt) {
    if (!this.ctx || this.muted) return;
    if (this.alarmOn) {
      this.alarmT -= dt;
      if (this.alarmT <= 0) {
        this.alarmT = 0.72;
        this.tone({ freq: 740, dur: 0.20, gain: 0.10, type: 'square', filter: 'lowpass', filterFreq: 2200 });
        this.tone({ freq: 560, dur: 0.22, gain: 0.09, type: 'square', filter: 'lowpass', filterFreq: 1800, at: 0.24 });
      }
    }
  }
}
