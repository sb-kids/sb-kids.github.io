/* Reef shark: licensed CC0 model (tevy.dev/models/reef-shark) driven by a seven-state
   behaviour machine. The procedural body below is kept only as a fallback if the
   model fails to load. */
import { instance } from './assets.js';
export class Shark{
  constructor(scene, opts){
    this.group = new THREE.Group();
    this.matBody = new THREE.MeshStandardMaterial({color:0x2b343a, roughness:0.78, metalness:0.04,
      vertexColors:true, normalScale:new THREE.Vector2(1,1)});
    this.matDark = new THREE.MeshStandardMaterial({color:0x1b2429, roughness:0.8, metalness:0.0});
    this.matFin = new THREE.MeshStandardMaterial({color:0x2a343a, roughness:0.8, metalness:0.03});
    this.matMouth = new THREE.MeshStandardMaterial({color:0x2a1b1c, roughness:0.9, metalness:0.0});
    this.matTeeth = new THREE.MeshStandardMaterial({color:0xe8e4d8, roughness:0.5, metalness:0.0});
    this._build(opts.scale||1);
    this.group.position.copy(opts.pos||new THREE.Vector3(0,6,0));
    scene.add(this.group);

    this.state='patrol';
    this.stateT=0;
    this.hp=3;
    this.vel=new THREE.Vector3();
    this.speed=3.2;
    this.dir=new THREE.Vector3(0,0,1);
    this.waypoints=opts.waypoints||[];
    this.wp=0;
    this.attackCooldown=0;
    this.lastSeen=new THREE.Vector3();
    this.tailPhase=0;
    this.mouth=0;
    this.onBite=null;
    this.home=this.group.position.clone();
    this.radius=1.9*(opts.scale||1);
    this.aggro=0;
  }

  _build(s){
    const body=(()=>{
      const prof=[[0.02,1.00],[0.10,0.92],[0.20,0.80],[0.31,0.62],[0.40,0.42],[0.45,0.20],
        [0.44,-0.02],[0.38,-0.22],[0.30,-0.42],[0.21,-0.62],[0.13,-0.80],[0.07,-0.94],[0.02,-1.0]];
      const pts=prof.map(p=>new THREE.Vector2(p[0],p[1]));
      const g=new THREE.LatheGeometry(pts, 20);
      g.rotateX(-Math.PI/2);
      g.scale(0.86,0.62,1);
      return g;
    })();
    // darker on the back, pale on the belly
    const pos=body.attributes.position, col=[];
    const top=new THREE.Color(0x232c31), bot=new THREE.Color(0x76858a);
    for(let i=0;i<pos.count;i++){
      const y=pos.getY(i);
      const t=THREE.MathUtils.clamp((y+0.30)/0.55,0,1);
      const c=bot.clone().lerp(top,t);
      col.push(c.r,c.g,c.b);
    }
    body.setAttribute('color', new THREE.Float32BufferAttribute(col,3));
    body.computeVertexNormals();
    const bodyMesh=new THREE.Mesh(body,this.matBody);
    bodyMesh.scale.setScalar(2.3*s);
    bodyMesh.castShadow=true;
    this.group.add(bodyMesh);

    // dorsal fin
    const finShape=new THREE.Shape();
    finShape.moveTo(-0.62,0);          // trailing base
    finShape.lineTo(0.34,0);           // leading base
    finShape.quadraticCurveTo(0.10,0.62,-0.16,1.02);   // leading edge up to the tip
    finShape.quadraticCurveTo(-0.30,0.52,-0.62,0);     // concave trailing edge
    finShape.closePath();
    const finGeo=new THREE.ExtrudeGeometry(finShape,{depth:0.09,bevelEnabled:false});
    const dorsal=new THREE.Mesh(finGeo,this.matFin);
    dorsal.rotation.y=Math.PI/2; dorsal.position.set(0,0.62,0.15);
    dorsal.scale.setScalar(1.25*s); dorsal.castShadow=true;
    this.group.add(dorsal);

    // pectoral fins
    this.fins=[];
    for(let i=-1;i<=1;i+=2){
      const f=new THREE.Mesh(finGeo,this.matFin);
      f.rotation.set(0.15, Math.PI/2+i*0.75, i*0.35);
      f.position.set(i*0.55,0.02,0.62);
      f.scale.setScalar(0.85*s); f.castShadow=true;
      this.group.add(f); this.fins.push(f);
    }

    // tail: two lobes on a pivot so it can beat
    this.tail=new THREE.Group();
    this.tail.position.set(0,0,-1.95*s);
    const lobeShape=new THREE.Shape();
    lobeShape.moveTo(0,0); lobeShape.lineTo(0.18,1.15); lobeShape.lineTo(-0.10,1.30);
    lobeShape.lineTo(-0.30,0.55); lobeShape.lineTo(-0.18,0); lobeShape.closePath();
    const upper=new THREE.Mesh(new THREE.ExtrudeGeometry(lobeShape,{depth:0.07,bevelEnabled:false}),this.matFin);
    upper.rotation.y=Math.PI/2; upper.position.set(0,-0.1,0); upper.scale.setScalar(0.95*s);
    const lower=upper.clone(); lower.rotation.z=Math.PI*1.02; lower.scale.setScalar(0.62*s);
    this.tail.add(upper); this.tail.add(lower);
    this.group.add(this.tail);

    // mouth: dark cavity + a jaw that opens
    const mouth=new THREE.Mesh(new THREE.SphereGeometry(0.42,14,10,0,Math.PI*2,0,Math.PI*0.6),this.matMouth);
    mouth.scale.set(0.86,0.30,1.05); mouth.position.set(0,-0.30,1.72*s);
    mouth.rotation.x=Math.PI;
    this.group.add(mouth);
    this.jaw=new THREE.Group();
    this.jaw.position.set(0,-0.34,1.55*s);
    const jawMesh=new THREE.Mesh(new THREE.BoxGeometry(0.62,0.10,0.95),this.matMouth);
    jawMesh.position.set(0,-0.04,0.42);
    this.jaw.add(jawMesh);
    for(let i=-3;i<=3;i++){
      const t=new THREE.Mesh(new THREE.ConeGeometry(0.045,0.16,4),this.matTeeth);
      t.position.set(i*0.085,-0.01,0.80); t.rotation.x=Math.PI;
      this.jaw.add(t);
    }
    this.group.add(this.jaw);

    // gill slits
    for(let i=0;i<3;i++)for(let s2=-1;s2<=1;s2+=2){
      const g=new THREE.Mesh(new THREE.BoxGeometry(0.03,0.22,0.05),this.matDark);
      g.position.set(s2*0.42,0.05,0.55-i*0.17);
      g.rotation.z=s2*0.25;
      this.group.add(g);
    }
    // eye
    for(let s3=-1;s3<=1;s3+=2){
      const e=new THREE.Mesh(new THREE.SphereGeometry(0.055,8,8),this.matDark);
      e.position.set(s3*0.34,0.10,1.28*s);
      this.group.add(e);
    }
  }

  setState(s){
    if(this.state===s) return;
    this.state=s; this.stateT=0;
    if(s==='detect') this.onDetect&&this.onDetect();
    if(s==='attack') this.onAttackCue&&this.onAttackCue();
  }

  // Swap the procedural stand-in for the licensed model.
  useModel(gltf){
    const root = instance(gltf);
    root.scale.setScalar(2.55);          // 1.8 m model -> about 4.6 m shark
    this.group.add(root);
    this.modelRoot = root;
    this.procedural = this.group.children.filter(o => o !== root);
    this.procedural.forEach(o => { o.visible = false; });
    this.mixer = new THREE.AnimationMixer(root);
    const clips = gltf.animations || [];
    const pick = (n) => clips.find(c => c.name === n);
    this.clipSwim = pick('swim') || clips[0];
    this.clipFast = pick('swim_fast') || this.clipSwim;
    this.actSwim = this.mixer.clipAction(this.clipSwim);
    this.actFast = this.clipFast && this.clipFast !== this.clipSwim ? this.mixer.clipAction(this.clipFast) : null;
    this.actSwim.play();
    if (this.actFast) { this.actFast.play(); this.actFast.setEffectiveWeight(0); }
    this.jaw = { rotation:{ x:0 } };     // kept so tooling that pokes the old jaw still works
    this.usingModel = true;
  }

  _setClipSpeed(v){
    if (!this.mixer) return;
    const t = THREE.MathUtils.clamp(v / 2.6, 0.55, 2.2);
    if (this.actSwim) this.actSwim.setEffectiveTimeScale(t);
    if (this.actFast) this.actFast.setEffectiveTimeScale(t * 0.85);
  }

  update(dt, ctx){
    // ctx: {playerPos, playerSpeed, playerHidden, heightAt}
    this.stateT+=dt;
    this.attackCooldown=Math.max(0,this.attackCooldown-dt);
    const toPlayer=ctx.playerPos.clone().sub(this.group.position);
    const dist=toPlayer.length();

    switch(this.state){
      case 'patrol':{
        const wp=this.waypoints[this.wp%this.waypoints.length];
        if(!wp){ this._steerTo(this.home, dt, 2.6); break; }
        if(this.group.position.distanceTo(wp)<3.5){ this.wp++; }
        this._steerTo(wp, dt, 2.8);
        if(dist<24 && !ctx.playerHidden){ this.setState('detect'); }
        break;
      }
      case 'detect':{
        this._steerTo(this.group.position.clone().addScaledVector(this.dir,-0.4), dt, 1.2);
        this.lastSeen.copy(ctx.playerPos);
        if(this.stateT>1.0){ this.setState(dist<13?'chase':'approach'); }
        break;
      }
      case 'approach':{
        this._steerTo(ctx.playerPos, dt, 4.2);
        this.lastSeen.copy(ctx.playerPos);
        if(dist<10) this.setState('chase');
        if(ctx.playerHidden && this.stateT>3.5) this.setState('search');
        break;
      }
      case 'chase':{
        this._steerTo(ctx.playerPos, dt, 7.4);
        this.lastSeen.copy(ctx.playerPos);
        if(dist<2.6+this.radius*0.35 && this.attackCooldown<=0) this.setState('attack');
        if(ctx.playerHidden && this.stateT>2.6) this.setState('search');
        if(dist>30) this.setState('patrol');
        break;
      }
      case 'attack':{
        // lunge straight through the player, then break off
        const lunge=this.lastSeen.clone().sub(this.group.position).normalize();
        this.vel.lerp(lunge.multiplyScalar(13), 1-Math.pow(0.001,dt));
        if(this.stateT<0.28){ this.mouth=Math.min(1,this.mouth+dt*7); }
        if(this.stateT>0.18 && !this._bit){
          this._bit=true;
          if(this.group.position.distanceTo(ctx.playerPos)<3.4) this.onBite&&this.onBite();
        }
        if(this.stateT>0.85){ this._bit=false; this.attackCooldown=3.2; this.setState('retreat'); }
        break;
      }
      case 'retreat':{
        const away=this.group.position.clone().sub(ctx.playerPos).normalize();
        this._steerTo(this.group.position.clone().addScaledVector(away,14), dt, 8.0);
        if(this.stateT>3.0) this.setState('search');
        break;
      }
      case 'search':{
        this._steerTo(this.lastSeen, dt, 3.4);
        if(this.stateT>6.0) this.setState('patrol');
        if(dist<9 && !ctx.playerHidden) this.setState('chase');
        break;
      }
    }

    if(this.state!=='attack'){
      this.mouth=Math.max(0,this.mouth-dt*3);
      this.group.position.addScaledVector(this.vel, dt);
    } else {
      this.group.position.addScaledVector(this.vel, dt);
    }

    // keep it in the water column and above the sand
    const floor=ctx.heightAt(this.group.position.x,this.group.position.z)+1.6;
    if(this.group.position.y<floor) this.group.position.y=floor;
    if(this.group.position.y>26) this.group.position.y=26;
    const r=Math.hypot(this.group.position.x,this.group.position.z);
    if(r>46){ this.group.position.x*=0.985; this.group.position.z*=0.985; }

    // face the direction of travel
    if(this.vel.lengthSq()>0.02){
      const look=this.group.position.clone().add(this.vel);
      const m=new THREE.Matrix4().lookAt(this.group.position,look,new THREE.Vector3(0,1,0));
      const q=new THREE.Quaternion().setFromRotationMatrix(m);
      this.group.quaternion.slerp(q, 1-Math.pow(0.002,dt));
    }

    if (!this.usingModel){
      // tail beat + body roll + jaw (procedural stand-in only)
      const beat = this.state==='chase'||this.state==='attack' ? 9.5 : 4.2;
      this.tailPhase += dt*beat;
      const amp = this.state==='attack'?0.55:(this.state==='chase'?0.42:0.26);
      this.tail.rotation.y = Math.sin(this.tailPhase)*amp;
      this.group.rotation.z += Math.sin(this.tailPhase*0.5)*0.0025;
      if(this.fins) this.fins.forEach((f,i)=>{ f.rotation.z += Math.sin(this.tailPhase*0.7+i)*0.0025; });
      this.jaw.rotation.x = -this.mouth*0.55;
    }
    this._animate(dt);
  }

  _animate(dt){
    if (this.mixer){
      this._setClipSpeed(this.vel.length());
      this.mixer.update(dt);
    }
  }

  _steerTo(target, dt, speed){
    const dir=target.clone().sub(this.group.position);
    const d=dir.length();
    if(d<0.001) return;
    dir.normalize();
    // keep some vertical separation so it does not plough the sand
    this.vel.lerp(dir.multiplyScalar(speed), 1-Math.pow(0.06,dt));
  }
}
