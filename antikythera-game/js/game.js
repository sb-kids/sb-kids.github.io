let RAPIER=null;   // loaded on demand in initPhysics(), so it never blocks the start card
import { AudioManager } from './audio.js';
import { UI } from './ui.js';
import { Player } from './player.js';
import { Shark } from './shark.js';
import { initAssets, loadModel } from './assets.js';
import { dressSite } from './site.js';

const N = window.NZ, E = window.ENV;

const QUALITY = {
  high:{pr:1.7, shadow:2048, snow:9000, shafts:14, bloom:0.8, dof:true,  label:'عالية'},
  med: {pr:1.25,shadow:1024, snow:5200, shafts:10, bloom:0.6, dof:true,  label:'متوسطة'},
  low: {pr:0.85,shadow:512,  snow:2200, shafts:6,  bloom:0.35,dof:false, label:'منخفضة'}
};

class Game{
  constructor(){
    this.ui=new UI();
    this.audio=new AudioManager();
    this.qualityName='auto';
    this.q=null;
    this.paused=true;
    this.running=false;
    this.time=0;
    this.found=false;
    this.damageFlashT=0;
    this.heartT=0; this.alarmT=0;
  }

  async boot(){
    const canvas=document.getElementById('c');
    this.renderer=new THREE.WebGLRenderer({canvas, antialias:false, alpha:false,
      powerPreference:'high-performance', preserveDrawingBuffer:true});
    this.renderer.outputColorSpace=THREE.LinearSRGBColorSpace;
    this.renderer.toneMapping=THREE.NoToneMapping;
    this.renderer.shadowMap.enabled=true;
    this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    initAssets(this.renderer);

    this.scene=new THREE.Scene();
    this.scene.background=new THREE.Color(0x020a12);
    this.camera=new THREE.PerspectiveCamera(64, 16/9, 0.06, 320);

    this.applyQuality(this.pickQuality());

    // ---------- lights ----------
    this.sun=new THREE.DirectionalLight(0xc6e8ff, 3.2);
    this.sun.position.set(9,30,12);
    this.sun.target.position.set(0,0,3);
    this.sun.castShadow=true;
    // the default shadow camera only covers 10 m around its target, which left the
    // whole wreck site unshadowed and made everything look pasted onto the sand
    this.sun.shadow.camera.left=-34; this.sun.shadow.camera.right=34;
    this.sun.shadow.camera.top=34; this.sun.shadow.camera.bottom=-34;
    this.sun.shadow.camera.near=1; this.sun.shadow.camera.far=95;
    this.sun.shadow.bias=-0.0009;
    this.sun.shadow.normalBias=0.04;
    this.scene.add(this.sun); this.scene.add(this.sun.target);

    this.hemi=new THREE.HemisphereLight(0x2a6484, 0x05121a, 1.05); this.scene.add(this.hemi);
    this.amb=new THREE.AmbientLight(0x0e3044, 0.8); this.scene.add(this.amb);

    // diver lamp: follows the camera, lights what you look at
    this.lamp=new THREE.SpotLight(0xdff0ff, 58.0, 46.0, 0.60, 0.62, 0.95);
    this.lamp.position.set(0,0,0);
    this.lamp.target.position.set(0,0,-1);
    this.camera.add(this.lamp); this.camera.add(this.lamp.target);
    this.scene.add(this.camera);

    // ---------- world ----------
    this.seabed=E.seabed(this.scene);
    E.walls(this.scene);
    E.rubble(this.scene);
    this.wreck=window.WRECK.build(this.scene);
    // spawn framed on the wreck: the first frame has to read as a ship, not an empty slope
    this.wreckBox=new THREE.Box3().setFromObject(this.wreck);
    // the box is not stable across builds (instanced cargo has no bounds until its
    // first render), so the spawn uses the hull's own known centre, not the box centre
    const ws=this.wreckBox.getSize(new THREE.Vector3());
    const wc=new THREE.Vector3(-1.2, E.heightAt(-1.2,-1.5)+1.1, -1.5);
    // three-quarter on the hull rather than down its length: the broadside angle is
    // what makes it read as a ship, so the spawn sits off the bow-quarter, close in
    const ax=Math.sin(0.28), az=Math.cos(0.28);      // hull long axis, from grp rotation
    const bx=az, bz=-ax;                              // broadside
    const dx=0.75*bx+0.55*ax, dz=0.75*bz+0.55*az;
    const dl=Math.hypot(dx,dz)||1;
    const dist=19.0;
    const sx=wc.x+dx/dl*dist, sz=wc.z+dz/dl*dist;
    this.spawnXZ=[sx,sz];
    this.spawnH=6.5;
    this.spawnYaw=Math.atan2(-(wc.x-sx), -(wc.z-sz))+0.17;
    this.spawnPitch=-0.30;
    this.wreckCenter=wc;
    this.mechPos=new THREE.Vector3(3.42, E.heightAt(3.42,6.0)+0.105, 6.0);
    this.mech=window.MECH.build(this.scene, this.mechPos);

    this.hero=new THREE.SpotLight(0xe6f1f6, 8.5, 8.5, 0.62, 0.55, 1.6);
    this.hero.position.set(this.mechPos.x-1.1, this.mechPos.y+4.4, this.mechPos.z+0.9);
    this.hero.target.position.copy(this.mechPos);
    this.scene.add(this.hero); this.scene.add(this.hero.target);
    this.heroKey=new THREE.PointLight(0xcfe2ea, 1.9, 1.9, 2.0);
    this.heroKey.position.set(this.mechPos.x+0.25, this.mechPos.y+0.95, this.mechPos.z+0.55);
    this.scene.add(this.heroKey);

    this.caustics=E.caustics(this.scene);
    this.shafts=E.shafts(this.scene);
    this.snow=E.snow(this.scene, this.q.snow);

    this.post=new window.POST(this.renderer);
    this.post.setSize(window.innerWidth, window.innerHeight);
    this.applyQuality(this.pickQuality());

    // ---------- air pockets ----------
    this.pockets=[
      {pos:new THREE.Vector3(-1.0, E.heightAt(-1.0,-5.6)+1.15, -5.6), r:2.6, name:'جيب هوا عند مقدمة السفينة'},
      {pos:new THREE.Vector3(7.4, E.heightAt(7.4,2.2)+1.05, 2.2), r:2.2, name:'جيب هوا عند الصخور'}
    ];
    this.pocketFx=this.pockets.map(p=>this.makeBubbleColumn(p.pos));

    // ---------- shark ----------
    const wp=[];
    for(let i=0;i<6;i++){
      const a=i/6*Math.PI*2;
      const x=Math.cos(a)*15, z=-2+Math.sin(a)*13;
      wp.push(new THREE.Vector3(x, E.heightAt(x,z)+6.5, z));
    }
    this.shark=new Shark(this.scene,{pos:new THREE.Vector3(-12,E.heightAt(-12,-4)+7,-4), waypoints:wp, scale:1.15});
    this.shark.onBite=()=>{
      if(this.player.damage(26)){
        this.audio.bite();
        this.ui.alert('القرش عضّك! ابعد عنه', 2000);
        this.ui.flash(true); this.damageFlashT=0.18;
        if(!this.player.alive) this.fail('خلصت صحتك');
      }
    };
    this.shark.onDetect=()=>{ this.audio.blip(220,0.25,0.14); this.ui.alert('في حاجة بتلف حواليك', 1800); };
    this.shark.onAttackCue=()=>{ this.audio.blip(140,0.35,0.2); };

    // ---------- input ----------
    this.keys={};
    this.bindInput();
    this.ui.onStart=()=>this.start();
    this.ui.onResume=()=>this.resume();
    this.ui.onRestart=()=>this.restart();
    this.ui.onPause=()=>this.pause();
    this.ui.onQuality=(q)=>{ this.qualityName=q; this.applyQuality(this.pickQuality());
      this.ui.qualityLabel(QUALITY[this.activeQ].label); };

    window.addEventListener('resize',()=>this.resize());
    this.resize();

    // licensed model for the shark; the procedural body stays as the fallback
    try{
      const g = await loadModel('reef-shark');
      this.shark.useModel(g);
    }catch(e){ console.warn('shark model failed, using procedural stand-in', e); }

    this.ui.bootOff();
    this.ui.screen('start');

    this.clock=new THREE.Clock();
    this.loop=this.loop.bind(this);
    requestAnimationFrame(this.loop);

    window.__game=this;
    this.ready=true;
    this._t0=performance.now();
    this.initPhysics().catch((e)=>console.warn('physics init failed', e));
  }

  // physics and the diver body come up after the start card is already on screen
  async initPhysics(){
    if(this.player) return;
    if(!RAPIER){
      const mod=await import('../vendor/rapier.es.js');
      RAPIER=mod.default||mod;
      await RAPIER.init();
      this.RAPIER=RAPIER;
    }
    this.world=new RAPIER.World({x:0,y:0,z:0});
    this.buildColliders();
    const [sx,sz]=this.spawnXZ;
    this.startPos=new THREE.Vector3(sx, E.heightAt(sx,sz)+this.spawnH, sz);
    this.player=new Player(THREE, RAPIER, this.world, this.camera, this.startPos);
    this.player.yaw=this.spawnYaw;
    this.player.pitch=this.spawnPitch;
    this.camera.position.copy(this.startPos);
    this.camera.rotation.set(this.spawnPitch, this.spawnYaw, 0);
    this._physicsMs=Math.round(performance.now()-this._t0);
    console.log('physics ready in '+this._physicsMs+' ms');
  }

  // cargo and seabed dressing stream in after the diver is already swimming,
  // so the cold load only has to carry the wreck and the shark
  dressLater(){
    if(this._dressing || this.site) return;
    this._dressing=true;
    const t0=performance.now();
    const run=()=>{
      const before=new Set(this.scene.children);
      dressSite(this.scene, {
        heightAt: (x, z) => E.heightAt(x, z),
        mechPos: this.mechPos,
        wreckBox: this.wreckBox
      }).then((site)=>{
        this.site=site;
        // fade the props in over 0.6 s instead of popping them in one frame
        const mats=[];
        for(const obj of this.scene.children){
          if(before.has(obj)) continue;
          obj.traverse((m)=>{ if(m.isMesh && m.material){
            const list=Array.isArray(m.material)?m.material:[m.material];
            for(const mat of list){ if(mats.indexOf(mat)<0){ mats.push(mat); mat.transparent=true; mat.opacity=0; } }
          }});
        }
        this._fade={mats, t:0};
        this._dressMs=Math.round(performance.now()-t0);
        console.log('site dressing ready in '+this._dressMs+' ms');
      }).catch((e)=>{ console.warn('site dressing failed', e); });
    };
    // give the first frames of the dive a clear run at it
    setTimeout(run, 900);
  }

  pickQuality(){
    if(this.qualityName!=='auto') return this.qualityName;
    const mob=/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
    const cores=navigator.hardwareConcurrency||4;
    const mem=navigator.deviceMemory||4;
    if(mob) return (cores>=6 && mem>=4)?'med':'low';
    return cores>=8?'high':(cores>=4?'med':'low');
  }

  applyQuality(name){
    this.activeQ=name;
    const q=QUALITY[name];
    this.q=q;
    const pr=Math.min(window.devicePixelRatio||1, q.pr);
    this.renderer.setPixelRatio(pr);
    if(this.sun){
      this.sun.shadow.mapSize.set(q.shadow,q.shadow);
      if(this.sun.shadow.map){ this.sun.shadow.map.dispose(); this.sun.shadow.map=null; }
    }
    if(this.snow){ this.snow.material.uniforms.uPR.value=pr; }
    if(this.post) this.post.setSize(window.innerWidth*pr, window.innerHeight*pr);
    if(this.ui) this.ui.qualityLabel(q.label);
  }

  buildColliders(){
    const R=this.RAPIER, w=this.world;
    // seabed as a trimesh straight from the same height function the mesh uses
    const N2=72, S=170, step=S/N2;
    const verts=new Float32Array((N2+1)*(N2+1)*3);
    const idx=new Uint32Array(N2*N2*6);
    let vi=0;
    for(let j=0;j<=N2;j++)for(let i=0;i<=N2;i++){
      const x=-S/2+i*step, z=-S/2+j*step;
      verts[vi++]=x; verts[vi++]=E.heightAt(x,z); verts[vi++]=z;
    }
    let ii=0;
    for(let j=0;j<N2;j++)for(let i=0;i<N2;i++){
      const a=j*(N2+1)+i, b=a+1, c=a+(N2+1), d=c+1;
      idx[ii++]=a; idx[ii++]=c; idx[ii++]=b;
      idx[ii++]=b; idx[ii++]=c; idx[ii++]=d;
    }
    const ground=w.createRigidBody(R.RigidBodyDesc.fixed());
    w.createCollider(R.ColliderDesc.trimesh(verts, idx), ground);

    // wreck hull: boxes along both sides, so you cannot swim through the planking
    const g=this.wreck;
    g.updateMatrixWorld(true);
    const m=new THREE.Matrix4(), q=new THREE.Quaternion(), p=new THREE.Vector3(), sc=new THREE.Vector3();
    g.matrixWorld.decompose(p,q,sc);
    const L=19.5, B=2.55, D=2.35, SEG=14;
    for(let i=0;i<SEG;i++){
      const t=(i+0.5)/SEG;
      const wdt=B*Math.pow(Math.sin(Math.PI*t),0.58);
      const dep=D*(0.40+0.60*Math.pow(Math.sin(Math.PI*t),0.72));
      for(let s=-1;s<=1;s+=2){
        const local=new THREE.Vector3(s*wdt*0.93, -dep*0.5, (t-0.5)*L).applyMatrix4(g.matrixWorld);
        const body=w.createRigidBody(R.RigidBodyDesc.fixed()
          .setTranslation(local.x,local.y,local.z)
          .setRotation({x:q.x,y:q.y,z:q.z,w:q.w}));
        w.createCollider(R.ColliderDesc.cuboid(0.22, dep*0.55, L/SEG*0.55), body);
      }
    }
    // the artifact itself is solid
    const mb=w.createRigidBody(R.RigidBodyDesc.fixed()
      .setTranslation(this.mechPos.x, this.mechPos.y, this.mechPos.z));
    w.createCollider(R.ColliderDesc.cuboid(0.24, 0.16, 0.20), mb);
  }

  makeBubbleColumn(pos){
    const count=90;
    const geo=new THREE.BufferGeometry();
    const p=new Float32Array(count*3), sd=new Float32Array(count);
    for(let i=0;i<count;i++){
      p[i*3]=(Math.random()-0.5)*1.1; p[i*3+1]=Math.random()*7; p[i*3+2]=(Math.random()-0.5)*1.1;
      sd[i]=Math.random();
    }
    geo.setAttribute('position',new THREE.BufferAttribute(p,3));
    geo.setAttribute('aSeed',new THREE.BufferAttribute(sd,1));
    const mat=new THREE.ShaderMaterial({
      uniforms:{uTime:{value:0}, uPR:{value:1}},
      vertexShader:`attribute float aSeed; uniform float uTime; uniform float uPR; varying float vA;
        void main(){ vec3 q=position; float t=uTime*(0.5+aSeed*0.8);
          q.y=mod(q.y+t*1.6, 7.0);
          q.x+=sin(t*1.7+aSeed*20.0)*0.18; q.z+=cos(t*1.4+aSeed*13.0)*0.18;
          vec4 mv=modelViewMatrix*vec4(q,1.0);
          gl_Position=projectionMatrix*mv;
          gl_PointSize=max(1.0,(2.0+aSeed*3.0)*uPR*9.0/max(-mv.z,0.4));
          vA=(1.0-q.y/7.0)*0.85; }`,
      fragmentShader:`varying float vA; void main(){ vec2 d=gl_PointCoord-0.5; float r=length(d);
        float a=smoothstep(0.5,0.28,r)*vA;
        gl_FragColor=vec4(vec3(0.72,0.88,0.95)*a, a); }`,
      transparent:true, depthWrite:false, blending:THREE.AdditiveBlending
    });
    const pts=new THREE.Points(geo,mat);
    pts.position.copy(pos);
    pts.renderOrder=6;
    this.scene.add(pts);
    return pts;
  }

  bindInput(){
    const k=this.keys;
    addEventListener('keydown',e=>{
      k[e.code]=true;
      if(e.code==='Escape'){ this.paused?this.resume():this.pause(); }
      if(e.code==='KeyE') this.interact(true);
    });
    addEventListener('keyup',e=>{ k[e.code]=false; });

    const canvas=document.getElementById('c');
    canvas.addEventListener('click',()=>{
      if(!this.running) return;
      if(document.pointerLockElement!==canvas && !this.isTouch) canvas.requestPointerLock();
    });
    document.addEventListener('mousemove',e=>{
      if(document.pointerLockElement===canvas && this.running && !this.paused){
        this.player.look(e.movementX*0.0022, e.movementY*0.0022);
      }
    });
    document.addEventListener('pointerlockchange',()=>{
      if(this.running && !this.paused && document.pointerLockElement!==canvas && !this.isTouch) this.pause();
    });
    // hardware back = pause, never a dead screen
    history.pushState({game:1},'');
    addEventListener('popstate',()=>{
      if(this.running && !this.paused){ this.pause(); history.pushState({game:1},''); }
    });
  }

  resize(){
    const W=innerWidth, H=innerHeight;
    this.renderer.setSize(W,H,false);
    this.camera.aspect=W/H;
    this.camera.updateProjectionMatrix();
    const pr=this.renderer.getPixelRatio();
    this.post.setSize(W*pr,H*pr);
  }

  start(){
    this.audio.init(); this.audio.resume();
    this.isTouch = matchMedia('(pointer:coarse)').matches;
    this.ui.showTouch(this.isTouch);
    this.ui.screen(null);
    this.running=true; this.paused=false;
    this.clock.getDelta();
    this.dressLater();
    this.ui.mission('انزل ناحية الحطام — خلي عينك على الأكسجين');
    // first touch anywhere also goes fullscreen, like the rest of the site
    if(!this._fsHooked){
      this._fsHooked=true;
      const fs=()=>{ const el=document.documentElement;
        if(!document.fullscreenElement && el.requestFullscreen){ el.requestFullscreen().catch(()=>{}); }
        if(screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(()=>{});
        removeEventListener('pointerdown',fs);
      };
      addEventListener('pointerdown',fs);
    }
  }
  pause(){
    if(!this.running) return;
    this.paused=true;
    this.ui.screen('pause');
    if(document.pointerLockElement) document.exitPointerLock();
  }
  resume(){
    this.audio.resume();
    this.paused=false;
    this.ui.screen(null);
    this.clock.getDelta();
  }
  restart(){
    this.player.teleport(this.startPos);
    this.player.oxy=100; this.player.hp=100; this.player.alive=true;
    this.player.yaw=this.spawnYaw; this.player.pitch=this.spawnPitch;
    this.found=false;
    this.shark.setState('patrol');
    this.shark.group.position.set(-12, E.heightAt(-12,-4)+7, -4);
    this.resume();
    this.ui.mission('انزل ناحية الحطام — خلي عينك على الأكسجين');
  }
  fail(reason){
    this.running=false; this.paused=true;
    document.getElementById('failTitle').textContent = reason;
    document.getElementById('failBody').textContent =
      reason==='خلص الأكسجين' ? 'الأكسجين خلص. ارجع لجيب الهوا بدري في المرة الجاية.' :
      'القرش كسب. استخدم الحطام والزوايا الضيقة عشان تتخفى.';
    this.ui.screen('fail');
    if(document.pointerLockElement) document.exitPointerLock();
  }

  interact(force){
    const d=this.camera.position.distanceTo(this.mechPos);
    if(d<3.4 && !this.found){
      this.found=true;
      this.audio.reveal();
      this.ui.alert('لقيت جهاز أنتيكيثيرا', 3200);
      this.ui.mission('الجهاز في إيدك — كمّل الاستكشاف');
      this.mech.traverse(o=>{ if(o.isMesh && o.material && o.material.emissive) o.material.emissive.setHex(0x0a1410); });
    }
  }

  loop(){
    requestAnimationFrame(this.loop);
    const dt=Math.min(this.clock.getDelta(),0.05);
    const t=performance.now()*0.001;
    if(this.running && !this.paused && this.player){
      this.time+=dt;
      const k=this.keys, inp=this.ui.input;
      const fwd = (k.KeyW||k.ArrowUp?1:0) - (k.KeyS||k.ArrowDown?1:0) + (-inp.my);
      const strafe = (k.KeyD||k.ArrowRight?1:0) - (k.KeyA||k.ArrowLeft?1:0) + (inp.mx);
      const up = (k.Space?1:0) - (k.ControlLeft||k.ControlRight||k.KeyC?1:0) + (inp.up?1:0) - (inp.down?1:0);
      const boost = (k.ShiftLeft||k.ShiftRight||inp.boost)?1:0;

      // touch look
      if(inp.look.x||inp.look.y){ this.player.look(inp.look.x, inp.look.y); inp.look.x=0; inp.look.y=0; }
      if(this.ui.consumeAct()) this.interact();

      this.player.update(dt,{fwd:Math.max(-1,Math.min(1,fwd)), strafe:Math.max(-1,Math.min(1,strafe)),
        up:Math.max(-1,Math.min(1,up)), boost}, {heightAt:E.heightAt});

      this.world.step();

      // air pockets
      let inAir=null;
      for(const p of this.pockets){
        if(this.camera.position.distanceTo(p.pos)<p.r){ inAir=p; break; }
      }
      if(inAir){
        this.player.refill(dt, 26);
        if(!this._wasAir){ this._wasAir=true; this.audio.airRefill(); this.ui.alert('بتاخد هوا', 1500); }
      } else this._wasAir=false;

      // interaction prompt
      const dm=this.camera.position.distanceTo(this.mechPos);
      if(dm<3.4 && !this.found) this.ui.prompt(this.isTouch?'اضغط ✦ تفحص الجهاز':'E — افحص الجهاز');
      else if(dm<6 && this.found) this.ui.prompt('الجهاز ملك أنتيكيثيرا');
      else this.ui.prompt('');

      // shark
      const hidden = this.player.speedNow<1.2 && this.camera.position.distanceTo(this.wreck.position)<16;
      this.shark.update(dt,{playerPos:this.camera.position, playerSpeed:this.player.speedNow,
        playerHidden:hidden, heightAt:E.heightAt});

      // vitals + warnings
      this.ui.setOxy(this.player.oxy); this.ui.setHp(this.player.hp);
      this.ui.setDepth(this.player.depth);
      const low=this.player.oxy<25;
      this.ui.lowOxy(low);
      if(low){
        this.heartT+=dt;
        if(this.heartT>1.15){ this.heartT=0; this.audio.heartbeat(1); }
        this.alarmT+=dt;
        if(this.alarmT>2.6){ this.alarmT=0; this.audio.alarm(); }
      }
      if(this.damageFlashT>0){ this.damageFlashT-=dt; if(this.damageFlashT<=0) this.ui.flash(false); }
      if(this.player.oxy<=0 && this.player.hp<=0) this.fail('خلص الأكسجين');
      else if(!this.player.alive) this.fail('خلصت صحتك');

      if(!this.found && this.camera.position.distanceTo(this.mechPos)<9)
        this.ui.mission('في حاجة معدنية على الرمل — افحصها');
    }

    // visuals
    this.caustics.material.uniforms.uTime.value=t;
    this.shafts.children.forEach(s=>{ s.material.uniforms.uTime.value=t; });
    this.snow.material.uniforms.uTime.value=t;
    this.snow.material.uniforms.uCam.value.copy(this.camera.position);
    this.snow.material.uniforms.uFocus.value=6.0;
    if(this._fade){
      this._fade.t+=dt;
      const a=Math.min(1, this._fade.t/0.6);
      for(const m of this._fade.mats) m.opacity=a;
      if(a>=1) this._fade=null;
    }
    this.pocketFx.forEach(p=>{ p.material.uniforms.uTime.value=t;
      p.material.uniforms.uPR.value=this.renderer.getPixelRatio(); });

    // lamp points where the diver looks
    this.lamp.target.position.set(0,0,-1);

    this.post.render(this.scene, this.camera, {
      focus: 6.0, aperture: this.q.dof?0.30:0.0,
      exposure: 1.62, time: t, fade: 1.0,
      fogDensity: 0.030, fogColor: new THREE.Color(0x03101a),
      threshold: 0.80, bloom: this.q.bloom
    });
  }
}

const g=new Game();
window.__gameReady=false;
g.boot().then(()=>{ window.__gameReady=true; }).catch(e=>{
  console.error(e);
  const b=document.getElementById('boot');
  if(b) b.innerHTML='<div class="b">العالم مفتحش: '+String(e&&e.message||e).slice(0,160)+'</div>';
});
