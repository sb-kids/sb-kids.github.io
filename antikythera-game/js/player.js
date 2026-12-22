/* First-person diver: swimming physics through a Rapier character controller,
   oxygen and health. */
export class Player{
  constructor(THREE, RAPIER, world, camera, start){
    this.THREE=THREE; this.world=world; this.cam=camera;
    this.yaw=0; this.pitch=-0.12;
    this.pos=new THREE.Vector3().copy(start);
    this.vel=new THREE.Vector3();
    this.oxy=100; this.hp=100;
    this.radius=0.42; this.halfHeight=0.62;   // capsule: total height ~2.08 m
    this.eye=0.30;
    this.depth=0;
    this.bob=0; this.bobT=0;
    this.invuln=0;
    this.boosting=false;
    this.speedNow=0;
    this.alive=true;

    // --- physics body ---
    const rbDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(start.x, start.y, start.z);
    this.body = world.createRigidBody(rbDesc);
    const colDesc = RAPIER.ColliderDesc.capsule(this.halfHeight, this.radius);
    this.collider = world.createCollider(colDesc, this.body);
    this.cc = world.createCharacterController(0.04);
    this.cc.setUp({x:0,y:1,z:0});
    this.cc.enableAutostep(0.5, 0.25, true);
    this.cc.enableSnapToGround(0.3);
    this.cc.setMaxSlopeClimbAngle(50*Math.PI/180);
    this.cc.setApplyImpulsesToDynamicBodies(false);

    this.cam.rotation.order='YXZ';
  }

  look(dx,dy){
    this.yaw -= dx; this.pitch -= dy;
    const lim=Math.PI/2-0.06;
    this.pitch=Math.max(-lim,Math.min(lim,this.pitch));
  }

  damage(n){
    if(this.invuln>0||!this.alive) return false;
    this.hp=Math.max(0,this.hp-n);
    this.invuln=1.6;
    if(this.hp<=0) this.alive=false;
    return true;
  }

  /* input: {fwd, strafe, up, boost, dt} */
  update(dt, input, ctx){
    const T=this.THREE;
    const fwd=new T.Vector3(0,0,-1).applyAxisAngle(new T.Vector3(0,1,0), this.yaw);
    const right=new T.Vector3(1,0,0).applyAxisAngle(new T.Vector3(0,1,0), this.yaw);

    const boost = input.boost?1:0;
    this.boosting = !!boost && input.fwd!==0;
    const maxSpeed = boost? 6.4 : 2.9;
    const accel = boost? 9.0 : 5.0;

    const wish=new T.Vector3()
      .addScaledVector(fwd, input.fwd)
      .addScaledVector(right, input.strafe);
    if(wish.lengthSq()>1) wish.normalize();
    wish.y += input.up;
    if(wish.lengthSq()>1) wish.normalize();

    const target=wish.multiplyScalar(maxSpeed);
    // water drag: accelerate toward the wish velocity, drift when released
    const k=1-Math.pow(0.0009, dt);
    this.vel.x += (target.x-this.vel.x)*Math.min(1, k*accel*0.12);
    this.vel.y += (target.y-this.vel.y)*Math.min(1, k*accel*0.12);
    this.vel.z += (target.z-this.vel.z)*Math.min(1, k*accel*0.12);
    // gentle buoyancy so the diver hangs in the water
    this.vel.y += 0.12*dt;

    const desired={x:this.vel.x*dt, y:this.vel.y*dt, z:this.vel.z*dt};
    this.cc.computeColliderMovement(this.collider, desired);
    const mv=this.cc.computedMovement();
    const t=this.body.translation();
    let nx=t.x+mv.x, ny=t.y+mv.y, nz=t.z+mv.z;
    // never leave the seabed
    const floor=ctx.heightAt(nx,nz)+this.halfHeight+this.radius+0.05;
    if(ny<floor){ ny=floor; if(this.vel.y<0) this.vel.y*=0.2; }
    if(ny>34){ ny=34; }
    this.body.setNextKinematicTranslation({x:nx,y:ny,z:nz});
    this.pos.set(nx,ny,nz);

    this.speedNow=Math.hypot(this.vel.x,this.vel.y,this.vel.z);

    // camera: eye inside the capsule, smoothed, with a light head bob
    this.bobT += dt*(this.boosting?2.4:1.35)*(0.4+this.speedNow*0.35);
    const bobAmt=Math.min(1,this.speedNow/3)*0.035;
    this.bob = Math.sin(this.bobT*2)*bobAmt;
    const sway = Math.cos(this.bobT)*bobAmt*0.6;
    const eyeY = ny + this.eye;
    this.cam.position.set(nx+sway*0.35, eyeY+this.bob, nz);
    this.cam.rotation.set(this.pitch, this.yaw, Math.sin(this.bobT*0.5)*0.006);

    // oxygen + health
    if(this.alive){
      const drain = (this.boosting?1.55:0.72) + Math.max(0,(this.depth-8))*0.012;
      this.oxy=Math.max(0,this.oxy - drain*dt*(ctx.oxyRate||1));
      if(this.oxy<=0){
        this.hp=Math.max(0,this.hp-18*dt);
        if(this.hp<=0) this.alive=false;
      }
      if(this.invuln>0) this.invuln-=dt;
      if(this.oxy>25 && this.hp>0 && this.hp<100) this.hp=Math.min(100,this.hp+0.6*dt);
    }
    this.depth=Math.max(0, -ny + 4.0);   // the surface is ~4 m above the site datum
  }

  refill(dt, rate){ this.oxy=Math.min(100, this.oxy + rate*dt); }

  teleport(v){
    this.body.setTranslation({x:v.x,y:v.y,z:v.z}, true);
    this.pos.copy(v); this.vel.set(0,0,0);
  }
}
