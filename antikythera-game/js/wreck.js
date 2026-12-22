// Ancient Greek shipwreck + cargo
window.UTIL = (function(){
  function merge(geos){
    var pos=[], nrm=[], uv=[];
    for(var i=0;i<geos.length;i++){
      var g = geos[i]; if(g.index) g = g.toNonIndexed();
      var p=g.attributes.position, n=g.attributes.normal, u=g.attributes.uv;
      for(var k=0;k<p.count;k++){
        pos.push(p.getX(k),p.getY(k),p.getZ(k));
        nrm.push(n?n.getX(k):0, n?n.getY(k):1, n?n.getZ(k):0);
        uv.push(u?u.getX(k):0, u?u.getY(k):0);
      }
    }
    var out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos,3));
    out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm,3));
    out.setAttribute('uv', new THREE.Float32BufferAttribute(uv,2));
    return out;
  }
  return {merge:merge};
})();

window.WRECK = (function(){
  var N = window.NZ, TX = window.TX, E = window.ENV;

  function woodMat(){
    var t = TX.wood();
    return new THREE.MeshStandardMaterial({map:t.map, normalMap:t.normal, color:0xb0a191,
      roughness:0.96, metalness:0.0, normalScale:new THREE.Vector2(1.1,1.1), side:THREE.DoubleSide});
  }

  function amphoraGeo(){
    var prof = [[0.012,-0.50],[0.045,-0.455],[0.082,-0.39],[0.125,-0.31],[0.158,-0.21],
      [0.168,-0.10],[0.162,0.02],[0.146,0.12],[0.115,0.20],[0.082,0.26],[0.068,0.33],
      [0.066,0.40],[0.078,0.44],[0.092,0.462],[0.086,0.474]];
    var body = new THREE.LatheGeometry(prof.map(function(p){return new THREE.Vector2(p[0],p[1]);}), 24);
    var parts=[body];
    for(var s=-1;s<=1;s+=2){
      var curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s*0.088, 0.215, 0),
        new THREE.Vector3(s*0.150, 0.285, 0),
        new THREE.Vector3(s*0.142, 0.375, 0),
        new THREE.Vector3(s*0.080, 0.425, 0)
      ]);
      parts.push(new THREE.TubeGeometry(curve, 9, 0.019, 6, false));
    }
    return window.UTIL.merge(parts);
  }

  function terracottaMat(){
    var alb = TX.dataTex(512, function(u,v){
      var n = N.fbm2(u*6.2,v*6.2,4), m=N.fbm2(u*28,v*28,3);
      var base = 58 + n*34 + m*18;                        // fired clay
      var enc = N.smoothstep(0.48,0.82,N.fbm2(u*3.6+3,v*3.6,3)); // marine encrustation
      var enc2 = N.smoothstep(0.62,0.95,N.fbm2(u*11,v*11,3));
      var r = base*1.30*(1-enc*0.28) + enc*(58+enc2*44);
      var g = base*0.98*(1-enc*0.26) + enc*(58+enc2*42);
      var b = base*0.66*(1-enc*0.22) + enc*(46+enc2*34);
      return [r*0.66, g*0.64, b*0.60, 255];
    }, true);
    var nrm = TX.normalTex(512, function(u,v){
      return N.fbm2(u*9,v*9,4)*0.5+N.ridged2(u*26,v*26,3)*0.5;
    }, 3.0);
    return new THREE.MeshStandardMaterial({map:alb, normalMap:nrm, roughness:0.93, metalness:0.02,
      normalScale:new THREE.Vector2(1.3,1.3)});
  }

  function hullShell(){
    var L=19.5, B=2.55, D=2.35, NT=84, NA=13, strakes=12;
    var pos=[], uv=[], idx=[];
    function hw(t){ return B*Math.pow(Math.sin(Math.PI*N.clamp(t,0.001,0.999)),0.58); }
    function dp(t){ return D*(0.40+0.60*Math.pow(Math.sin(Math.PI*N.clamp(t,0.001,0.999)),0.72)); }
    // how far up the hull arc the planking survives at station t. It used to
    // average 0.7 of the arc, which buried most of the shell below the sand and
    // left the ribs standing alone like fence posts. Keep it near the gunwale
    // except where the ship is actually broken open.
    function topA(t){
      var rag = 0.72 + 0.27*N.fbm2(t*5.2+2.3, 7.1, 4);
      if(t>0.32 && t<0.60) rag *= 0.80;
      if(t>0.86) rag *= 0.86;
      return N.clamp(rag, 0.52, 0.99);
    }
    function hole(t,a){
      var m1 = (t>0.34 && t<0.54 && a>0.40);
      var m2 = (t>0.67 && t<0.73 && a<0.32);
      var m3 = (t>0.11 && t<0.17 && a>0.62);
      return m1||m2||m3;
    }
    function surf(t,a,inset){
      var w=hw(t)*(1-inset), d=dp(t)*(1-inset), ang=a*Math.PI*0.5;
      return [Math.sin(ang)*w, -Math.cos(ang)*d, (t-0.5)*L];
    }
    // outer skin and inner skin, joined at the ragged top edge
    var skins = [{inset:0.0, flip:false}, {inset:0.055, flip:true}];
    for(var sk=0; sk<skins.length; sk++){
      var inset = skins[sk].inset, base = pos.length/3;
      for(var i=0;i<=NT;i++){
        var t=i/NT, ta=topA(t);
        for(var j=0;j<=strakes;j++){
          var a=(j/strakes)*ta;
          var p = surf(t,a,inset);
          pos.push(p[0],p[1],p[2]); uv.push(a*6.0, t*7.0);
        }
      }
      for(var i2=0;i2<NT;i2++){
        for(var j2=0;j2<strakes;j2++){
          var t0=i2/NT, a0=(j2/strakes)*topA(t0);
          if(hole(t0+0.5/NT, a0+0.5/strakes)) continue;
          var A=base+i2*(strakes+1)+j2, Bq=base+(i2+1)*(strakes+1)+j2, C=Bq+1, Dq=A+1;
          if(skins[sk].flip){ idx.push(A,Bq,C, A,C,Dq); } else { idx.push(A,C,Bq, A,Dq,C); }
        }
      }
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv,2));
    g.setIndex(idx);
    g.computeVertexNormals();
    // mirrored side
    var mp = pos.slice();
    for(var q=0;q<mp.length;q+=3){ mp[q] = -mp[q]; }
    var gm = new THREE.BufferGeometry();
    gm.setAttribute('position', new THREE.Float32BufferAttribute(mp,3));
    gm.setAttribute('uv', new THREE.Float32BufferAttribute(uv.slice(),2));
    var mi = idx.slice();
    for(var k2=0;k2<mi.length;k2+=3){ var tp=mi[k2+1]; mi[k2+1]=mi[k2+2]; mi[k2+2]=tp; }
    gm.setIndex(mi); gm.computeVertexNormals();
    return window.UTIL.merge([g,gm]);
  }

  function ribs(){
    var L=19.5, B=2.55, D=2.35, geos=[];
    var rndR = N.mulberry32(4451);
    for(var i=1;i<16;i++){
      var t=i/16;
      var w = B*Math.pow(Math.sin(Math.PI*t),0.58);
      var d = D*(0.40+0.60*Math.pow(Math.sin(Math.PI*t),0.72));
      // each surviving frame broke at its own height, and the broken ones lean
      var reach = 0.55 + rndR()*0.42;
      if(t>0.36 && t<0.58) reach *= 0.78;
      var lean = (rndR()-0.5)*0.16;
      var pts=[];
      for(var s=0;s<=12;s++){
        var a=(s/12)*reach, ang=a*Math.PI*0.5;
        var yy = -Math.cos(ang)*d*0.965;
        pts.push(new THREE.Vector3(Math.sin(ang)*w*0.965 + lean*(yy/d)*w*0.5, yy, (t-0.5)*L));
      }
      for(var m=-1;m<=1;m+=2){
        var p2 = pts.map(function(p){ return new THREE.Vector3(p.x*m, p.y, p.z); });
        geos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p2), 18, 0.055, 5, false));
      }
      var ft = new THREE.BoxGeometry(w*1.6, 0.14, 0.17);
      ft.translate(0, -d*0.965, (t-0.5)*L);
      geos.push(ft);
    }
    return window.UTIL.merge(geos);
  }

  function keel(){
    var L=19.5, B=2.55, D=2.35, pts=[];
    for(var i=0;i<=24;i++){
      var t=i/24;
      var d = D*(0.40+0.60*Math.pow(Math.sin(Math.PI*t),0.72));
      pts.push(new THREE.Vector3(0, -d*0.985, (t-0.5)*L));
    }
    var g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.115, 6, false);
    var sc = new THREE.BoxGeometry(0.26, 0.30, 1.0);
    return window.UTIL.merge([g]);
  }

  // a stem that rises clear of the broken deck line, so the silhouette has a direction
  function stem(){
    var geos=[];
    var bow=[
      new THREE.Vector3(0,-2.26,9.55),
      new THREE.Vector3(0,-1.75,9.85),
      new THREE.Vector3(0,-0.95,10.10),
      new THREE.Vector3(0,-0.10,10.22),
      new THREE.Vector3(0, 0.78,10.14)
    ];
    geos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bow), 26, 0.145, 6, false));
    var stern=[
      new THREE.Vector3(0,-2.26,-9.55),
      new THREE.Vector3(0,-1.55,-9.80),
      new THREE.Vector3(0,-0.65,-9.92),
      new THREE.Vector3(0, 0.34,-9.96)
    ];
    geos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(stern), 22, 0.125, 6, false));
    return window.UTIL.merge(geos);
  }

  function looseTimbers(){
    var rnd = N.mulberry32(1717), geos=[];
    for(var i=0;i<22;i++){
      var len = 0.7+Math.pow(rnd(),2)*2.8;
      var w = 0.09+rnd()*0.14, th = 0.03+rnd()*0.05;
      var g = new THREE.BoxGeometry(w, th, len);
      var q = new THREE.Quaternion().setFromEuler(new THREE.Euler((rnd()-0.5)*1.1, rnd()*Math.PI*2, (rnd()-0.5)*1.1));
      var ang = Math.PI + (rnd()-0.5)*2.0, rad = 1.2+Math.pow(rnd(),0.7)*8.5;
      var x = Math.cos(ang)*rad, z = -1.5+Math.sin(ang)*rad*0.8;
      var p = new THREE.Vector3(x, E.heightAt(x,z)+0.03+rnd()*0.12, z);
      g.applyMatrix4(new THREE.Matrix4().compose(p,q,new THREE.Vector3(1,1,1)));
      geos.push(g);
    }
    return window.UTIL.merge(geos);
  }

  function build(scene){
    var grp = new THREE.Group();
    var mat = woodMat();
    var hull = new THREE.Mesh(hullShell(), mat);
    hull.castShadow = true; hull.receiveShadow = true;
    grp.add(hull);
    var rb = new THREE.Mesh(ribs(), mat); rb.castShadow=true; rb.receiveShadow=true; grp.add(rb);
    var kl = new THREE.Mesh(keel(), mat); kl.castShadow=true; kl.receiveShadow=true; grp.add(kl);
    var st = new THREE.Mesh(stem(), mat); st.castShadow=true; st.receiveShadow=true; grp.add(st);
    var lt = new THREE.Mesh(looseTimbers(), mat); lt.castShadow=true; lt.receiveShadow=true; grp.add(lt);

    // the fallen spar lies across the wreck's own end, clear of the artifact site
    var mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12,0.18,6.5,10), mat);
    mast.position.set(1.4, -0.9, 2.2); mast.rotation.set(Math.PI*0.5-0.12, 1.90, 0.09);
    mast.castShadow = true; grp.add(mast);
    var stump = new THREE.Mesh(new THREE.CylinderGeometry(0.14,0.19,1.6,10), mat);
    stump.position.set(0.1, -1.05, -0.4); stump.rotation.z=0.10; stump.castShadow=true; grp.add(stump);

    // ---- cargo inside the hold (local space) ----
    var aGeo = amphoraGeo(), aMat = terracottaMat();
    var rnd = N.mulberry32(2929);
    var holdN = 46;
    var hold = new THREE.InstancedMesh(aGeo, aMat, holdN);
    hold.castShadow=true; hold.receiveShadow=true;
    var M=new THREE.Matrix4(), Q=new THREE.Quaternion(), S=new THREE.Vector3(), P=new THREE.Vector3(), EU=new THREE.Euler();
    for(var i=0;i<holdN;i++){
      var t = 0.12 + rnd()*0.72;
      var w = 2.55*Math.pow(Math.sin(Math.PI*t),0.58)*0.62;
      var d = 2.35*(0.40+0.60*Math.pow(Math.sin(Math.PI*t),0.72));
      var x = (rnd()-0.5)*w*1.7;
      var z = (t-0.5)*19.5;
      var layer = rnd();
      var lying = rnd()<0.62;
      var sc = 0.85+rnd()*0.25;
      var y = -d*0.92 + (lying? 0.17*sc : 0.42*sc) + layer*0.42;
      P.set(x,y,z);
      if(lying) EU.set(Math.PI*0.5+(rnd()-0.5)*0.45, rnd()*Math.PI*2, (rnd()-0.5)*0.45);
      else EU.set((rnd()-0.5)*0.26, rnd()*Math.PI*2, (rnd()-0.5)*0.26);
      Q.setFromEuler(EU); S.set(sc,sc,sc); M.compose(P,Q,S); hold.setMatrixAt(i,M);
    }
    hold.instanceMatrix.needsUpdate=true;
    var ccol = new THREE.Color();
    for(var hc=0;hc<holdN;hc++){ var f=0.78+rnd()*0.46; ccol.setRGB(f*(0.96+rnd()*0.14), f*(0.86+rnd()*0.16), f*(0.80+rnd()*0.14)); hold.setColorAt(hc, ccol); }
    if(hold.instanceColor) hold.instanceColor.needsUpdate = true;
    grp.add(hold);

    // ---- spill on the open seabed (world space) ----
    var spillN = 40;
    var spill = new THREE.InstancedMesh(aGeo, aMat, spillN);
    spill.castShadow=true; spill.receiveShadow=true;
    for(var k=0;k<spillN;k++){
      var ang = Math.PI + (rnd()-0.5)*2.1, rad = 3.0+Math.pow(rnd(),0.8)*7.5;
      var x2 = 1.2+Math.cos(ang)*rad, z2 = -1.5+Math.sin(ang)*rad*0.85;
      for(var guard=0; guard<6; guard++){
        var dxg = x2-3.42, dzg = z2-6.0;
        if(dxg*dxg+dzg*dzg > 2.9) break;
        ang = Math.PI + (rnd()-0.5)*2.1; rad = 3.0+Math.pow(rnd(),0.8)*7.5;
        x2 = 1.2+Math.cos(ang)*rad; z2 = -1.5+Math.sin(ang)*rad*0.85;
      }
      var sc2 = 0.85+rnd()*0.25, lying2 = rnd()<0.7;
      P.set(x2, E.heightAt(x2,z2)+(lying2?0.16*sc2:0.40*sc2), z2);
      if(lying2) EU.set(Math.PI*0.5+(rnd()-0.5)*0.5, rnd()*Math.PI*2, (rnd()-0.5)*0.5);
      else EU.set((rnd()-0.5)*0.3, rnd()*Math.PI*2, (rnd()-0.5)*0.3);
      Q.setFromEuler(EU); S.set(sc2,sc2,sc2); M.compose(P,Q,S); spill.setMatrixAt(k,M);
    }
    spill.instanceMatrix.needsUpdate=true;
    for(var sc3=0;sc3<spillN;sc3++){ var f2=0.80+rnd()*0.42; ccol.setRGB(f2*(0.96+rnd()*0.14), f2*(0.86+rnd()*0.16), f2*(0.80+rnd()*0.14)); spill.setColorAt(sc3, ccol); }
    if(spill.instanceColor) spill.instanceColor.needsUpdate = true;
    scene.add(spill);

    // broken rims
    var rimGeo = new THREE.TorusGeometry(0.088,0.026,6,14);
    var rims = new THREE.InstancedMesh(rimGeo, aMat, 40);
    for(var r=0;r<40;r++){
      var ang3=Math.PI+(rnd()-0.5)*2.1, rad3=1.4+Math.pow(rnd(),0.7)*8.5;
      var rx=1.0+Math.cos(ang3)*rad3, rz=-1.2+Math.sin(ang3)*rad3*0.9;
      for(var gd=0; gd<8; gd++){
        var dxr=rx-3.42, dzr=rz-6.0;
        if(dxr*dxr+dzr*dzr > 10.5) break;          // keep broken rims out of the hero shots
        ang3=Math.PI+(rnd()-0.5)*2.1; rad3=1.4+Math.pow(rnd(),0.7)*8.5;
        rx=1.0+Math.cos(ang3)*rad3; rz=-1.2+Math.sin(ang3)*rad3*0.9;
      }
      P.set(rx, E.heightAt(rx,rz)+0.04, rz);
      EU.set(Math.PI*0.5+(rnd()-0.5)*0.8, rnd()*Math.PI*2, (rnd()-0.5)*0.8);
      Q.setFromEuler(EU); var s2=0.7+rnd()*0.6; S.set(s2,s2,s2);
      M.compose(P,Q,S); rims.setMatrixAt(r,M);
    }
    rims.instanceMatrix.needsUpdate=true; rims.castShadow=true; scene.add(rims);

    var gy = E.heightAt(0,-1.5);
    grp.position.set(-1.2, gy+2.24, -1.5);
    grp.rotation.set(0.05, 0.28, 0.12);
    scene.add(grp);
    return grp;
  }

  return {build:build, amphoraGeo:amphoraGeo, terracottaMat:terracottaMat, woodMat:woodMat};
})();
