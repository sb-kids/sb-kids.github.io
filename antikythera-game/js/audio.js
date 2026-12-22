/* Procedural underwater audio.
   No audio files ship with this build: every sound here is synthesised with the
   Web Audio API, so there is no third-party audio licence to honour and nothing
   to download. Howler is loaded but unused for now; it needs files. */
export class AudioManager{
  constructor(){
    this.ctx=null; this.ready=false; this.muted=false;
    this.master=1; this.music=0.7; this.sfx=0.9;
    this._hb=0; this._alarm=0; this._bub=0;
  }
  init(){
    if(this.ctx) return;
    const AC = window.AudioContext||window.webkitAudioContext;
    if(!AC) return;
    this.ctx = new AC();
    const c=this.ctx;
    this.out = c.createGain(); this.out.gain.value=this.master; this.out.connect(c.destination);
    this.musBus = c.createGain(); this.musBus.gain.value=this.music*0.35; this.musBus.connect(this.out);
    this.sfxBus = c.createGain(); this.sfxBus.gain.value=this.sfx; this.sfxBus.connect(this.out);

    // deep ocean bed: filtered noise
    const len = c.sampleRate*3;
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    let last=0;
    for(let i=0;i<len;i++){ const w=Math.random()*2-1; last=(last+0.02*w)/1.02; d[i]=last*3.2; }
    const src = c.createBufferSource(); src.buffer=buf; src.loop=true;
    const lp = c.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=320; lp.Q.value=0.6;
    const g = c.createGain(); g.gain.value=0.22;
    src.connect(lp).connect(g).connect(this.musBus); src.start();
    this.bedGain=g;

    // slow swell on the bed
    const lfo = c.createOscillator(); lfo.frequency.value=0.055;
    const lg = c.createGain(); lg.gain.value=0.08;
    lfo.connect(lg).connect(g.gain); lfo.start();

    // a drone two octaves down for the "deep" feeling
    const o1=c.createOscillator(); o1.type='sine'; o1.frequency.value=48;
    const o2=c.createOscillator(); o2.type='sine'; o2.frequency.value=72.5;
    const dg=c.createGain(); dg.gain.value=0.05;
    o1.connect(dg); o2.connect(dg); dg.connect(this.musBus); o1.start(); o2.start();
    this.drone=dg;

    this.ready=true;
    this._schedule();
  }
  resume(){ if(this.ctx && this.ctx.state==='suspended') this.ctx.resume(); }
  setMaster(v){ this.master=v; if(this.out) this.out.gain.value=v; }
  setMusic(v){ this.music=v; if(this.musBus) this.musBus.gain.value=v*0.35; }
  setSfx(v){ this.sfx=v; if(this.sfxBus) this.sfxBus.gain.value=v; }

  _noise(dur){
    const c=this.ctx, n=Math.floor(c.sampleRate*dur);
    const b=c.createBuffer(1,n,c.sampleRate), d=b.getChannelData(0);
    for(let i=0;i<n;i++) d[i]=(Math.random()*2-1)*(1-i/n);
    const s=c.createBufferSource(); s.buffer=b; return s;
  }
  _schedule(){ this._t=setInterval(()=>this._tick(), 250); }
  _tick(){
    if(!this.ready||this.muted) return;
    const now=performance.now();
    if(now-this._bub> 900+Math.random()*1600){ this._bub=now; this.bubble(0.25+Math.random()*0.5); }
  }
  bubble(vol=0.4){
    if(!this.ready) return;
    const c=this.ctx, t=c.currentTime;
    const s=this._noise(0.16);
    const bp=c.createBiquadFilter(); bp.type='bandpass'; bp.Q.value=9;
    bp.frequency.setValueAtTime(420+Math.random()*500,t);
    bp.frequency.exponentialRampToValueAtTime(1100+Math.random()*900,t+0.14);
    const g=c.createGain(); g.gain.setValueAtTime(0.0001,t);
    g.gain.exponentialRampToValueAtTime(vol*0.5,t+0.02);
    g.gain.exponentialRampToValueAtTime(0.0001,t+0.16);
    s.connect(bp).connect(g).connect(this.sfxBus); s.start(t); s.stop(t+0.18);
  }
  heartbeat(strength=1){
    if(!this.ready) return;
    const c=this.ctx,t=c.currentTime;
    const thump=(off)=>{
      const o=c.createOscillator(); o.type='sine';
      o.frequency.setValueAtTime(62,t+off);
      o.frequency.exponentialRampToValueAtTime(38,t+off+0.16);
      const g=c.createGain();
      g.gain.setValueAtTime(0.0001,t+off);
      g.gain.exponentialRampToValueAtTime(0.5*strength,t+off+0.015);
      g.gain.exponentialRampToValueAtTime(0.0001,t+off+0.22);
      o.connect(g).connect(this.sfxBus); o.start(t+off); o.stop(t+off+0.24);
    };
    thump(0); thump(0.24);
  }
  alarm(){
    if(!this.ready) return;
    const c=this.ctx,t=c.currentTime;
    for(let i=0;i<2;i++){
      const o=c.createOscillator(); o.type='square'; o.frequency.value= i? 660:880;
      const g=c.createGain();
      g.gain.setValueAtTime(0.0001,t+i*0.13);
      g.gain.exponentialRampToValueAtTime(0.12,t+i*0.13+0.01);
      g.gain.exponentialRampToValueAtTime(0.0001,t+i*0.13+0.1);
      o.connect(g).connect(this.sfxBus); o.start(t+i*0.13); o.stop(t+i*0.13+0.11);
    }
  }
  bite(){
    if(!this.ready) return;
    const c=this.ctx,t=c.currentTime;
    const s=this._noise(0.35);
    const lp=c.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=380;
    const g=c.createGain();
    g.gain.setValueAtTime(0.9,t); g.gain.exponentialRampToValueAtTime(0.001,t+0.34);
    s.connect(lp).connect(g).connect(this.sfxBus); s.start(t);
    const o=c.createOscillator(); o.type='triangle';
    o.frequency.setValueAtTime(120,t); o.frequency.exponentialRampToValueAtTime(44,t+0.3);
    const og=c.createGain(); og.gain.setValueAtTime(0.5,t); og.gain.exponentialRampToValueAtTime(0.001,t+0.32);
    o.connect(og).connect(this.sfxBus); o.start(t); o.stop(t+0.34);
  }
  click(){ this.blip(1180,0.05,0.10); }
  blip(freq,dur,vol){
    if(!this.ready) return;
    const c=this.ctx,t=c.currentTime;
    const o=c.createOscillator(); o.type='sine'; o.frequency.value=freq;
    const g=c.createGain(); g.gain.setValueAtTime(vol,t);
    g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
    o.connect(g).connect(this.sfxBus); o.start(t); o.stop(t+dur+0.01);
  }
  airRefill(){
    if(!this.ready) return;
    const c=this.ctx,t=c.currentTime;
    const s=this._noise(0.7);
    const bp=c.createBiquadFilter(); bp.type='bandpass'; bp.Q.value=2.2;
    bp.frequency.setValueAtTime(300,t); bp.frequency.linearRampToValueAtTime(900,t+0.6);
    const g=c.createGain(); g.gain.setValueAtTime(0.0001,t);
    g.gain.linearRampToValueAtTime(0.35,t+0.1); g.gain.linearRampToValueAtTime(0.0001,t+0.7);
    s.connect(bp).connect(g).connect(this.sfxBus); s.start(t);
  }
  reveal(){
    if(!this.ready) return;
    const c=this.ctx,t=c.currentTime;
    [392,523.25,659.25,784].forEach((f,i)=>{
      const o=c.createOscillator(); o.type='sine'; o.frequency.value=f;
      const g=c.createGain();
      g.gain.setValueAtTime(0.0001,t+i*0.16);
      g.gain.exponentialRampToValueAtTime(0.16,t+i*0.16+0.05);
      g.gain.exponentialRampToValueAtTime(0.0001,t+i*0.16+1.1);
      o.connect(g).connect(this.musBus); o.start(t+i*0.16); o.stop(t+i*0.16+1.2);
    });
  }
}
