// The Antikythera Mechanism: corroded bronze plates, exposed gearing, engraved dials
window.MECH = (function(){
  var N = window.NZ, TX = window.TX, E = window.ENV;

  /* ---------- materials ---------- */
  var bronzeCache = null;
  function bronzeTex(){
    /* detail softened for macro */
    if(bronzeCache) return bronzeCache;
    // albedo: dark corroded bronze, pale green/cream crust in the hollows
    var alb = TX.dataTex(1024, function(u,v){
      var crust = N.fbm2(u*5.2, v*5.2, 5);
      var fine  = N.fbm2(u*13, v*13, 4);
      var patch = N.fbm2(u*2.1+4.1, v*2.1, 3);
      // base metal: warm bronze, darkened by two thousand years of burial
      var r = 62 + fine*30, g = 45 + fine*22, b = 26 + fine*14;
      // worn high points: brighter metal showing through
      var wear = N.smoothstep(0.60,0.92, N.fbm2(u*7.7+11, v*7.7, 4));
      r += wear*32; g += wear*25; b += wear*12;
      // green corrosion in patches; closer to the bronze in value than before
      var cor = N.smoothstep(0.48,0.76, crust*0.62 + patch*0.48);
      var cr2 = 33 + fine*11, cg2 = 47 + fine*12, cb2 = 34 + fine*9;
      r = r*(1-cor) + cr2*cor; g = g*(1-cor) + cg2*cor; b = b*(1-cor) + cb2*cor;
      // pale cream crust: only the strongest spots
      var pale = N.smoothstep(0.85,0.97, crust*0.55 + fine*0.55);
      r += pale*56; g += pale*62; b += pale*40;
      return [r, g, b, 255];
    }, true);
    var nrm = TX.normalTex(1024, function(u,v){
      return N.fbm2(u*6,v*6,5)*0.40 + N.fbm2(u*17,v*17,4)*0.34 + N.fbm2(u*38,v*38,3)*0.26;
    }, 4.0);
    var rgh = TX.grey(function(u,v){
      var crust = N.fbm2(u*7.3,v*7.3,4);
      return 0.55 + crust*0.42;
    }, 512, 130, 250);
    bronzeCache = {map:alb, normal:nrm, rough:rgh};
    return bronzeCache;
  }

  function bronzeMat(opts){
    opts = opts||{};
    var t = bronzeTex();
    var m = new THREE.MeshStandardMaterial({
      map: t.map, normalMap: t.normal, roughnessMap: t.rough,
      color: opts.color||0xffffff,
      roughness: opts.roughness!==undefined?opts.roughness:0.93,
      metalness: opts.metalness!==undefined?opts.metalness:0.30,
      normalScale: new THREE.Vector2(opts.normalScale||2.2,opts.normalScale||2.2)
    });
    m.onBeforeCompile = function(sh){
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vObjPos;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjPos = position;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vObjPos;\nfloat h21(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}\nfloat vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}')
        .replace('#include <color_fragment>', [
          '#include <color_fragment>',
          'float c1 = vn(vObjPos.xy*24.0);',
          'float c2 = vn(vObjPos.xz*15.0+vObjPos.y*19.0);',
          'float crust = smoothstep(0.26,0.88,c1*0.55+c2*0.55);',
          'float grain = vn(vObjPos.xy*760.0);',
          'diffuseColor.rgb *= (0.92 + grain*0.12);',
          'diffuseColor.rgb *= (0.90 + crust*0.20);',
          'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.22,0.27,0.22), crust*0.18);'
        ].join('\n'))
        .replace('#include <roughnessmap_fragment>', [
          '#include <roughnessmap_fragment>',
          'roughnessFactor = clamp(roughnessFactor + (crust-0.5)*0.12, 0.35, 1.0);'
        ].join('\n'));
    };
    return m;
  }

  /* ---------- encrustation: a crust, not pebbles ---------- */
  var crustCache = null;
  function crustTex(){
    if(crustCache) return crustCache;
    var alb = TX.dataTex(512, function(u,v){
      var n = N.fbm2(u*7.5,v*7.5,5), m = N.fbm2(u*27,v*27,3);
      var base = 64 + n*24 + m*12;
      var pale = N.smoothstep(0.52,0.94,N.fbm2(u*4.2+2.7,v*4.2,3));
      var r = base*(0.96+pale*0.26), g = base*(1.00+pale*0.24), b = base*(0.86+pale*0.18);
      return [r,g,b,255];
    }, true);
    var nrm = TX.normalTex(512, function(u,v){
      return N.fbm2(u*13,v*13,5)*0.55 + N.ridged2(u*34,v*34,4)*0.45;
    }, 4.4);
    crustCache = {map:alb, normal:nrm};
    return crustCache;
  }
  function crustMat(){
    var t = crustTex();
    return new THREE.MeshStandardMaterial({map:t.map, normalMap:t.normal, color:0x818778,
      roughness:1.0, metalness:0.02, normalScale:new THREE.Vector2(2.4,2.4)});
  }
  /* irregular lump: displacement is a pure function of position, so shared
     vertices stay welded and the surface has no cracks */
  function crustGeo(seed, r, flat){
    var g = new THREE.IcosahedronGeometry(r, 2);
    var p = g.attributes.position;
    for(var i=0;i<p.count;i++){
      var x=p.getX(i), y=p.getY(i), z=p.getZ(i);
      var a = N.fbm3(x/r*2.4+seed*0.31, y/r*2.4+seed*0.13, z/r*2.4, 4);
      var b = N.fbm3(x/r*8.5+seed*0.71, y/r*8.5+seed*0.2, z/r*8.5, 3);
      var k = 0.50 + a*1.00 + (b-0.5)*0.62;
      p.setXYZ(i, x*k, y*k*(flat||0.5), z*k);
    }
    g.computeVertexNormals();
    return g;
  }

  /* ---------- geometry helpers ---------- */
  function gearShape(rOut, rRoot, teeth, holeR, dmg){
    var s = new THREE.Shape(), step = Math.PI*2/teeth;
    var rnd = N.mulberry32(dmg?dmg.seed:7);
    var first = true;
    for(var i=0;i<teeth;i++){
      var a = i*step;
      var pts;
      var gone = dmg && rnd() < dmg.skip;
      if(gone){
        pts = [[a, rRoot*(1+(rnd()-0.5)*0.10)], [a+step, rRoot*(1+(rnd()-0.5)*0.10)]];
      } else {
        var ro = rOut*(1 - (dmg? dmg.tip*Math.pow(rnd(),2.0)*0.85 : 0));
        var rr = rRoot*(1 + (dmg? (rnd()-0.5)*0.09 : 0));
        var w0 = 0.14 + (dmg? (rnd()-0.5)*0.05 : 0);
        var w1 = 0.72 + (dmg? (rnd()-0.5)*0.06 : 0);
        pts = [[a, rr],[a+w0*step, rr],[a+(w0+0.14)*step, ro],[a+w1*step, ro],[a+w1*step+0.14*step, rr]];
      }
      for(var k=0;k<pts.length;k++){
        var ang = pts[k][0], r = pts[k][1];
        var x = Math.cos(ang)*r, y = Math.sin(ang)*r;
        if(first){ s.moveTo(x,y); first=false; } else s.lineTo(x,y);
      }
    }
    s.closePath();
    if(holeR){
      var h = new THREE.Path();
      h.absarc(0,0,holeR,0,Math.PI*2,true);
      s.holes.push(h);
    }
    return s;
  }

  function gearMesh(rOut, rRoot, teeth, holeR, depth, dmg){
    var g = new THREE.ExtrudeGeometry(gearShape(rOut, rRoot, teeth, holeR, dmg), {
      depth: depth||0.0035, bevelEnabled:true, bevelSize:0.0006, bevelThickness:0.0006, bevelSegments:1, curveSegments:3
    });
    g.center();
    // sample the bronze across the whole gear instead of one bright sliver of it
    g.computeBoundingBox();
    var bb = g.boundingBox, p = g.attributes.position;
    var uv = new Float32Array(p.count*2), tile = 1/0.145;
    var os = dmg?dmg.seed:3;
    for(var i=0;i<p.count;i++){
      uv[i*2]   = (p.getX(i)-bb.min.x)*tile + os*0.37;
      uv[i*2+1] = (p.getY(i)-bb.min.y)*tile + os*0.19;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv,2));
    return g;
  }

  function brokenPlateShape(w, h, seed, jag){
    var rnd = N.mulberry32(seed);
    var s = new THREE.Shape();
    var pts = [];
    var stepLen = 0.018;
    // walk the rectangle perimeter with jagged offsets
    function edge(x0,y0,x1,y1){
      var dx=x1-x0, dy=y1-y0, len=Math.sqrt(dx*dx+dy*dy);
      var n = Math.max(3, Math.round(len/stepLen));
      for(var i=0;i<n;i++){
        var t=i/n;
        var nx=-dy/len, ny=dx/len;
        var off = (rnd()-0.5)*jag + (N.noise3(t*7+seed, seed*0.7, 3.3)-0.5)*jag*2.0;
        pts.push([x0+dx*t+nx*off, y0+dy*t+ny*off]);
      }
    }
    edge(-w/2,-h/2, w/2,-h/2);
    edge(w/2,-h/2, w/2,h/2);
    edge(w/2,h/2, -w/2,h/2);
    edge(-w/2,h/2, -w/2,-h/2);
    s.moveTo(pts[0][0], pts[0][1]);
    for(var i=1;i<pts.length;i++) s.lineTo(pts[i][0], pts[i][1]);
    s.closePath();
    return s;
  }

  function remapUV(geo){
    geo.computeBoundingBox();
    var bb = geo.boundingBox, p = geo.attributes.position;
    var uv = new Float32Array(p.count*2);
    var sx = 1/Math.max(0.0001, bb.max.x-bb.min.x), sy = 1/Math.max(0.0001, bb.max.y-bb.min.y);
    for(var i=0;i<p.count;i++){
      uv[i*2]   = (p.getX(i)-bb.min.x)*sx;
      uv[i*2+1] = (p.getY(i)-bb.min.y)*sy;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv,2));
    return geo;
  }

  /* ---------- the artifact ---------- */
  function build(scene, pos){
    var grp = new THREE.Group();
    var matA = bronzeMat();
    var matB = bronzeMat({color:0x8b9182});
    // gear metal: duller and darker than the plate, so the train reads as buried bronze
    var matG = bronzeMat({color:0x9a9781, metalness:0.26, roughness:0.93, normalScale:2.8});
    var crustM = crustMat();
    var CG = [crustGeo(1,0.009,0.44), crustGeo(2,0.009,0.52), crustGeo(3,0.009,0.40), crustGeo(4,0.009,0.58)];
    var rndC = N.mulberry32(8123);
    function crustLump(x,y,z,r,sy,sz){
      var m = new THREE.Mesh(CG[Math.floor(rndC()*4)%4], crustM);
      m.position.set(x,y,z);
      m.scale.set(r*(0.85+rndC()*0.5), r*(sy||1), r*(sz||1));
      m.rotation.set(rndC()*3.14, rndC()*3.14, rndC()*3.14);
      m.castShadow = true; m.receiveShadow = true;
      grp.add(m);
      return m;
    }

    // engraving map for the dial face
    var engrave = TX.engraving();
    var matFace = bronzeMat({color:0x9d9d8c, normalScale:2.8});
    matFace.map = bronzeTex().map.clone();
    matFace.map.needsUpdate = true;
    matFace.bumpMap = engrave;
    matFace.bumpScale = 0.0040;
    matFace.emissiveMap = null;
    matFace.onBeforeCompile = (function(base){
      return function(sh){
        base.call(this, sh);
        sh.uniforms.engTex = { value: engrave };
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform sampler2D engTex;')
          .replace('#include <color_fragment>', [
            '#include <color_fragment>',
            'vec2 euv = vObjPos.xy*vec2(3.35,5.10)+0.5;',
            'float eng = texture2D(engTex, euv).r;',
            'diffuseColor.rgb *= (1.0 - eng*0.78);',
            'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.22,0.24,0.18), eng*0.45);'
          ].join('\n'));
      };
    })(matFace.onBeforeCompile);

    // ---- main plate (with dial hole) ----
    var plateShape = brokenPlateShape(0.300, 0.196, 5, 0.010);
    var dialHole = new THREE.Path();
    dialHole.absarc(0.0, 0.004, 0.078, 0, Math.PI*2, true);
    plateShape.holes.push(dialHole);
    var plateGeo = new THREE.ExtrudeGeometry(plateShape, {
      depth: 0.021, bevelEnabled:true, bevelSize:0.0032, bevelThickness:0.0032, bevelSegments:2, curveSegments:24
    });
    remapUV(plateGeo);
    var plate = new THREE.Mesh(plateGeo, matFace);
    plate.castShadow = true; plate.receiveShadow = true;
    plate.position.set(0,0,0);
    grp.add(plate);

    // ---- big X-spoke wheel inside the dial ----
    var wheel = new THREE.Group();
    var rim = new THREE.Mesh(gearMesh(0.0745, 0.0645, 46, 0.052, 0.0045, {seed:71,skip:0.10,tip:0.35}), matG);
    wheel.add(rim);
    for(var i=0;i<4;i++){
      var spoke = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.012, 0.0055), matG);
      spoke.position.set(0,0,0);
      spoke.rotation.z = i*Math.PI/2 + Math.PI/4;
      spoke.translateX(0.030);
      wheel.add(spoke);
    }
    var hub = new THREE.Mesh(new THREE.CylinderGeometry(0.013,0.013,0.010,18), matG);
    hub.rotation.x = Math.PI/2;
    wheel.add(hub);
    var hubGear = new THREE.Mesh(gearMesh(0.0125,0.0098,14,0.0032,0.0035, {seed:9,skip:0.12,tip:0.3}), matG);
    wheel.add(hubGear);
    wheel.position.set(0.0, 0.004, 0.0055);
    wheel.traverse(function(o){ if(o.isMesh){o.castShadow=true;o.receiveShadow=true;} });
    grp.add(wheel);

    // crust built up along the broken edge, following the plate rather than sitting on it
    var rndR = N.mulberry32(4242);
    var HW = 0.150, HH = 0.098;
    for(var ri=0;ri<22;ri++){
      var pt = ri/22;                        // walk the plate perimeter
      var seg = pt*4, u = seg%1, ox, oy;
      if(seg<1){ ox = -HW + 2*HW*u; oy =  HH; }
      else if(seg<2){ ox =  HW; oy =  HH - 2*HH*u; }
      else if(seg<3){ ox =  HW - 2*HW*u; oy = -HH; }
      else { ox = -HW; oy = -HH + 2*HH*u; }
      crustLump(ox+(rndR()-0.5)*0.008, oy+(rndR()-0.5)*0.008, 0.009+rndR()*0.006,
                0.50+rndR()*0.55, 0.55+rndR()*0.4, 0.60+rndR()*0.4);
    }
    var bezel = new THREE.Mesh(new THREE.TorusGeometry(0.0815, 0.0062, 8, 44), matG);
    bezel.position.set(0.0, 0.004, 0.019);
    bezel.castShadow = true; grp.add(bezel);

    // thick encrusted lump fused to one corner of the plate
    var lumpGeo = new THREE.IcosahedronGeometry(0.048, 3);
    var lp = lumpGeo.attributes.position;
    for(var li=0;li<lp.count;li++){
      var lx=lp.getX(li), ly2=lp.getY(li), lz=lp.getZ(li);
      var nn = N.fbm3(lx*7, ly2*7, lz*7, 4);
      var kk = 0.62+nn*0.85;
      lp.setXYZ(li, lx*kk, ly2*kk*0.55, lz*kk*0.72);
    }
    lumpGeo.computeVertexNormals();
    var lump = new THREE.Mesh(lumpGeo, matB);
    lump.position.set(-0.108, 0.044, 0.004);
    lump.castShadow = true; lump.receiveShadow = true;
    grp.add(lump);

    // ---- back plate, offset, with its own gearing ----
    var backShape = brokenPlateShape(0.276, 0.172, 17, 0.014);
    var backHole = new THREE.Path(); backHole.absarc(0.02,-0.006,0.055,0,Math.PI*2,true);
    backShape.holes.push(backHole);
    var backGeo = new THREE.ExtrudeGeometry(backShape, {
      depth: 0.016, bevelEnabled:true, bevelSize:0.0026, bevelThickness:0.0026, bevelSegments:2, curveSegments:20
    });
    remapUV(backGeo);
    var back = new THREE.Mesh(backGeo, matA);
    back.position.set(0.012, -0.004, -0.036);
    back.rotation.z = 0.035;
    back.castShadow = true; back.receiveShadow = true;
    grp.add(back);

    var bigGear = new THREE.Mesh(gearMesh(0.062, 0.053, 38, 0.042, 0.004, {seed:12,skip:0.16,tip:0.40}), matG);
    bigGear.position.set(0.020, -0.006, -0.019);
    bigGear.castShadow = true; grp.add(bigGear);
    var midGear = new THREE.Mesh(gearMesh(0.034, 0.028, 26, 0.021, 0.0035, {seed:23,skip:0.18,tip:0.45}), matG);
    midGear.position.set(0.075, 0.028, 0.016);
    midGear.castShadow = true; grp.add(midGear);
    var smallGear = new THREE.Mesh(gearMesh(0.019, 0.015, 18, 0.009, 0.003, {seed:34,skip:0.20,tip:0.50}), matG);
    smallGear.position.set(0.040, 0.052, 0.018);
    smallGear.castShadow = true; grp.add(smallGear);
    var axle = new THREE.Mesh(new THREE.CylinderGeometry(0.0035,0.0035,0.048,10), matG);
    axle.rotation.x = Math.PI/2; axle.position.set(0.020,-0.006,-0.012); grp.add(axle);

    // ---- exposed gear train on the face of the plate ----
    var g1 = new THREE.Mesh(gearMesh(0.040,0.032,26,0.010,0.005, {seed:45,skip:0.18,tip:0.45}), matG);
    g1.position.set(0.100, -0.034, 0.027); grp.add(g1);
    var g2 = new THREE.Mesh(gearMesh(0.027,0.021,20,0.007,0.0045, {seed:56,skip:0.16,tip:0.40}), matG);
    g2.position.set(0.126, 0.022, 0.026); grp.add(g2);
    var g3 = new THREE.Mesh(gearMesh(0.019,0.014,16,0.005,0.004, {seed:67,skip:0.22,tip:0.50}), matG);
    g3.position.set(0.072, 0.048, 0.025); grp.add(g3);
    var sh1 = new THREE.Mesh(new THREE.CylinderGeometry(0.0035,0.0035,0.030,10), matG);
    sh1.rotation.x = Math.PI/2; sh1.position.set(0.098,-0.030,0.012); grp.add(sh1);
    [g1,g2,g3].forEach(function(o){ o.castShadow = true; o.receiveShadow = true; });

    // ---- separate fragment (the hooked piece at the left of the photograph) ----
    var fragShape = brokenPlateShape(0.098, 0.076, 91, 0.009);
    var fragGeo = new THREE.ExtrudeGeometry(fragShape, {
      depth: 0.011, bevelEnabled:true, bevelSize:0.0012, bevelThickness:0.0012, bevelSegments:1, curveSegments:18
    });
    remapUV(fragGeo);
    var frag = new THREE.Mesh(fragGeo, matA);
    frag.position.set(-0.185, -0.030, 0.010);
    frag.rotation.set(0.1, -0.5, 0.22);
    frag.castShadow = true; frag.receiveShadow = true;
    grp.add(frag);

    var frag2Shape = brokenPlateShape(0.072, 0.090, 133, 0.010);
    var frag2Geo = new THREE.ExtrudeGeometry(frag2Shape, {
      depth: 0.010, bevelEnabled:true, bevelSize:0.001, bevelThickness:0.001, bevelSegments:1, curveSegments:16
    });
    remapUV(frag2Geo);
    var frag2 = new THREE.Mesh(frag2Geo, matB);
    frag2.position.set(0.150, -0.020, 0.030);
    frag2.rotation.set(-0.2, 0.4, -0.3);
    frag2.castShadow = true; grp.add(frag2);

    // detached gear ring lying in the sand
    var lostGear = new THREE.Mesh(gearMesh(0.028,0.023,22,0.016,0.003, {seed:78,skip:0.24,tip:0.50}), matG);
    lostGear.position.set(-0.168, -0.086, -0.030);
    lostGear.rotation.set(Math.PI*0.5-0.06, 0.9, 0.14);
    lostGear.castShadow = true; grp.add(lostGear);

    // crust in the seams between plates and around the dial bezel, not scattered on the open face
    var rnd = N.mulberry32(606);
    var seamPts = [
      [-0.088, 0.062, 0.020], [ 0.020, 0.086, 0.018], [ 0.112, 0.062, 0.022],
      [ 0.148,-0.048, 0.024], [-0.070,-0.078, 0.018], [ 0.062,-0.082, 0.020],
      [-0.040, 0.026, 0.024]
    ];
    for(var e=0;e<seamPts.length;e++){
      var sp = seamPts[e];
      crustLump(sp[0]+(rnd()-0.5)*0.012, sp[1]+(rnd()-0.5)*0.012, sp[2], 0.6+rnd()*0.5, 0.55, 0.6);
    }
    // where two gears overlapped, corrosion has fused them together
    var fuse = [
      [0.111,-0.004, 0.026, 1.15],
      [0.100, 0.036, 0.026, 0.95],
      [0.040, 0.001, 0.021, 1.00],
      [0.062, 0.045, 0.022, 0.85]
    ];
    for(var f=0;f<fuse.length;f++){
      var fu = fuse[f];
      crustLump(fu[0], fu[1], fu[2], fu[3], 0.75, 0.75);
    }
    // a little crust clinging to the gear faces themselves
    crustLump(0.092,-0.020, 0.030, 0.55, 0.5, 0.6);
    crustLump(0.136, 0.030, 0.029, 0.45, 0.5, 0.55);
    crustLump(-0.020, 0.010, 0.012, 0.50, 0.5, 0.55);

    // two small stones half-buried beside the plate
    var rt2 = TX.rock();
    var stoneMat = new THREE.MeshStandardMaterial({map:rt2.map, normalMap:rt2.normal, color:0x9c968a, roughness:0.95, metalness:0.0});
    for(var sN=0;sN<3;sN++){
      var sg = new THREE.IcosahedronGeometry(0.035+0.02*Math.sin(sN*3.1), 2);
      var sp = sg.attributes.position;
      for(var si=0;si<sp.count;si++){
        var vx=sp.getX(si), vy=sp.getY(si), vz=sp.getZ(si);
        var nz = N.fbm3(vx*9+sN, vy*9, vz*9, 3);
        sp.setXYZ(si, vx*(0.7+nz*0.7), vy*(0.45+nz*0.3), vz*(0.7+nz*0.7));
      }
      sg.computeVertexNormals();
      var st = new THREE.Mesh(sg, stoneMat);
      st.position.set(-0.34+sN*0.34, -0.135, 0.20+sN*0.12);
      st.rotation.set(sN*0.7, sN*1.9, sN*0.4);
      st.castShadow = true; st.receiveShadow = true;
      grp.add(st);
    }

    // sediment drift over the lower edge of the plate
    var driftGeo = new THREE.PlaneGeometry(0.66, 0.56, 48, 48);
    driftGeo.rotateX(-Math.PI/2);
    var dp = driftGeo.attributes.position;
    for(var di=0;di<dp.count;di++){
      var x=dp.getX(di), z=dp.getZ(di);
      var hgt = N.fbm2(x*9+3, z*9, 4)*0.028;
      var mound = Math.exp(-((x*x)/(0.055)+(z*z)/(0.085)))*0.085;
      dp.setY(di, hgt+mound-0.012);
    }
    driftGeo.computeVertexNormals();
    var sand = TX.sand();
    var driftMat = new THREE.MeshStandardMaterial({map:sand.map, normalMap:sand.normal, color:0xa8a291, roughness:0.97, metalness:0});
    var drift = new THREE.Mesh(driftGeo, driftMat);
    drift.position.set(0, -0.030, 0.02);
    drift.receiveShadow = true;
    drift.visible = false; grp.add(drift);

    // tilt and place
    grp.rotation.set(-0.55, 0.30, 0.12);
    grp.position.copy(pos || new THREE.Vector3(0,0,0));
    grp.scale.setScalar(1.22);
    scene.add(grp);
    return grp;
  }

  return {build:build, bronzeMat:bronzeMat, gearMesh:gearMesh, bronzeTex:bronzeTex};
})();
