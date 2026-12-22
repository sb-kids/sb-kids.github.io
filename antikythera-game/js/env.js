// Underwater environment: seabed, rubble, rock walls, marine snow, light shafts, caustics
window.ENV = (function(){
  var N = window.NZ, TX = window.TX;

  // shared terrain height (JS side, used for placement too)
  function heightRaw(x,z){
    var h = 0;
    h += (N.fbm2(x*0.018+3.1, z*0.018-1.7, 4)-0.5)*5.2;
    h += (N.fbm2(x*0.075+8.3, z*0.075+2.2, 3)-0.5)*0.85;
    h += (N.fbm2(x*0.30, z*0.30, 2)-0.5)*0.16;
    // wreck depression
    h -= 1.5*Math.exp(-((x*x+(z+1.0)*(z+1.0))/95));
    // gentle rise toward the far ridge
    var r = Math.sqrt(x*x+z*z);
    h += Math.max(0,(r-38))*0.10;
    return h;
  }
  // normalise so the artifact site sits at y = 0
  var SITE = heightRaw(3.42, 6.0);
  function heightAt(x,z){ return heightRaw(x,z) - SITE; }

  function seabed(scene){
    var geo = new THREE.PlaneGeometry(280,280,240,240);
    geo.rotateX(-Math.PI/2);
    var pos = geo.attributes.position, col = [];
    var c = new THREE.Color();
    for(var i=0;i<pos.count;i++){
      var x=pos.getX(i), z=pos.getZ(i);
      var y = heightAt(x,z);
      // fine ripple detail
      y += Math.sin(x*3.1 + N.fbm2(x*0.3,z*0.3,2)*4)*0.018;
      pos.setY(i,y);
      var shade = 0.72 + N.fbm2(x*0.06+4,z*0.06,3)*0.5;
      var silt  = N.smoothstep(0.45,0.85,N.fbm2(x*0.12+9,z*0.12,3));
      c.setRGB(shade*(0.92+0.1*silt), shade*(0.90+0.06*silt), shade*(0.84+0.02*silt));
      col.push(c.r,c.g,c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col,3));
    geo.computeVertexNormals();
    var t = TX.sand();
    var mat = new THREE.MeshStandardMaterial({
      map:t.map, normalMap:t.normal, roughnessMap:t.rough,
      vertexColors:true, color:0x6f7a78, roughness:0.95, metalness:0.0,
      normalScale:new THREE.Vector2(0.85,0.85)
    });
    mat.onBeforeCompile = function(sh){
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>','#include <common>\nvarying vec3 vWP;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\nvWP=(modelMatrix*vec4(position,1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>','#include <common>\nvarying vec3 vWP;\nfloat hh(vec2 p){return fract(sin(dot(p,vec2(31.7,91.3)))*43758.5453);}\nfloat vn2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}')
        .replace('#include <color_fragment>',[
          '#include <color_fragment>',
          'float d1 = vn2(vWP.xz*38.0);',
          'float d2 = vn2(vWP.xz*11.0+7.0);',
          'float d3 = vn2(vWP.xz*150.0+3.0);',
          'diffuseColor.rgb *= (0.70 + d1*0.30 + d2*0.16 + d3*0.10);'
        ].join('\n'))
        .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (d2-0.5)*0.15, 0.5, 1.0);');
    };
    var m = new THREE.Mesh(geo, mat);
    m.receiveShadow = true;
    scene.add(m);
    return m;
  }

  function rockGeo(seed, detail){
    var g = new THREE.IcosahedronGeometry(1, detail||2);
    var p = g.attributes.position;
    var rnd = N.mulberry32(seed);
    for(var i=0;i<p.count;i++){
      var x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      var n = N.fbm3(x*1.7+seed*0.13, y*1.7, z*1.7, 4);
      var s = 0.62 + n*0.85;
      p.setXYZ(i, x*s*(0.8+rnd()*0.5), y*s*0.72, z*s*(0.8+rnd()*0.5));
    }
    g.computeVertexNormals();
    return g;
  }

  function rubble(scene){
    var t = TX.rock();
    var mat = new THREE.MeshStandardMaterial({map:t.map, normalMap:t.normal, roughness:0.92, metalness:0.02,
      normalScale:new THREE.Vector2(1.1,1.1), color:0x6d6a62});
    var rnd = N.mulberry32(4242);
    var group = new THREE.Group();
    var geos = [rockGeo(11,2), rockGeo(23,2), rockGeo(37,1)];
    for(var gi=0; gi<geos.length; gi++){
      var count = gi===0?120:(gi===1?90:110);
      var inst = new THREE.InstancedMesh(geos[gi], mat, count);
      inst.castShadow = true; inst.receiveShadow = true;
      var m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
      for(var i=0;i<count;i++){
        var ang = rnd()*Math.PI*2, rad = 2 + Math.pow(rnd(),0.55)*46;
        var x = Math.cos(ang)*rad, z = Math.sin(ang)*rad*0.9;
        var sc = 0.09 + Math.pow(rnd(),2.8)*0.95;
        p.set(x, heightAt(x,z)-sc*0.62, z);
        e.set(rnd()*0.6-0.3, rnd()*Math.PI*2, rnd()*0.6-0.3);
        q.setFromEuler(e); s.set(sc*(0.8+rnd()*0.6), sc*(0.6+rnd()*0.5), sc*(0.8+rnd()*0.6));
        m.compose(p,q,s); inst.setMatrixAt(i,m);
      }
      inst.instanceMatrix.needsUpdate = true;
      group.add(inst);
    }
    // ballast stones piled near the wreck
    var ballast = new THREE.InstancedMesh(rockGeo(77,1), mat, 90);
    ballast.castShadow=true; ballast.receiveShadow=true;
    var m2=new THREE.Matrix4(), q2=new THREE.Quaternion(), e2=new THREE.Euler(), s2=new THREE.Vector3(), p2=new THREE.Vector3();
    for(var k=0;k<90;k++){
      var a=rnd()*Math.PI*2, rr=Math.pow(rnd(),0.6)*5.0;
      var bx=-2.0+Math.cos(a)*rr, bz=-3.0+Math.sin(a)*rr*0.75;
      var ss=0.16+rnd()*0.30;
      p2.set(bx, heightAt(bx,bz)+ss*0.25, bz);
      e2.set(rnd()*3,rnd()*3,rnd()*3); q2.setFromEuler(e2);
      s2.set(ss,ss*0.8,ss);
      m2.compose(p2,q2,s2); ballast.setMatrixAt(k,m2);
    }
    ballast.instanceMatrix.needsUpdate=true;
    group.add(ballast);
    scene.add(group);
    return group;
  }

  // dark rock walls far out, framing the horizon like a submerged cliff
  function walls(scene){
    var t = TX.rock();
    var mat = new THREE.MeshStandardMaterial({map:t.map, normalMap:t.normal, color:0x0d1620, roughness:1.0, metalness:0.0});
    var rnd = N.mulberry32(909);
    var g = new THREE.Group();
    // a continuous drowned ridge along the horizon, sunk into the seabed so no
    // rock reads as a plate hanging in open water
    for(var i=0;i<38;i++){
      var ang = i/38*Math.PI*2 + (rnd()-0.5)*0.14;
      var rad = 54 + rnd()*26;
      var x=Math.cos(ang)*rad, z=Math.sin(ang)*rad;
      var geo = rockGeo(300+i, 3);
      var mesh = new THREE.Mesh(geo, mat);
      var sc = 6 + rnd()*8;
      mesh.scale.set(sc*1.8, sc*(0.65+rnd()*0.55), sc*1.6);
      mesh.position.set(x, heightAt(x,z)-sc*0.34, z);
      mesh.rotation.y = rnd()*Math.PI*2;
      g.add(mesh);
    }
    scene.add(g);
    return g;
  }

  // caustic light net projected on the sand
  function caustics(scene){
    var tex = TX.caustics();
    var mat = new THREE.ShaderMaterial({
      uniforms:{ uTex:{value:tex}, uTime:{value:0}, uColor:{value:new THREE.Color(0x9fd8ff)}, uInt:{value:0.55} },
      vertexShader:[
        'varying vec2 vUv; varying vec3 vW;',
        'void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }'
      ].join('\n'),
      fragmentShader:[
        'uniform sampler2D uTex; uniform float uTime; uniform vec3 uColor; uniform float uInt;',
        'varying vec2 vUv; varying vec3 vW;',
        'void main(){',
        '  vec2 a = vUv*3.0 + vec2(uTime*0.006, uTime*0.004);',
        '  vec2 b = vUv*4.7 - vec2(uTime*0.004, uTime*0.007);',
        '  float c1 = texture2D(uTex, a).r;',
        '  float c2 = texture2D(uTex, b).r;',
        '  float c = pow(c1*c2*2.4, 1.15);',
        '  float d = length(vW.xz - vec2(0.0,-1.0));',
        '  float fade = smoothstep(46.0, 6.0, d);',
        '  gl_FragColor = vec4(uColor*c*uInt*fade, 1.0);',
        '}'
      ].join('\n'),
      transparent:true, blending:THREE.AdditiveBlending, depthWrite:false, side:THREE.DoubleSide
    });
    var geo = new THREE.PlaneGeometry(150,150,1,1);
    geo.rotateX(-Math.PI/2);
    var m = new THREE.Mesh(geo, mat);
    m.position.y = 0.55;
    m.renderOrder = 3;
    scene.add(m);
    return m;
  }

  // volumetric light shafts from the surface
  function shafts(scene){
    var grp = new THREE.Group();
    var mat = new THREE.ShaderMaterial({
      uniforms:{ uTime:{value:0}, uColor:{value:new THREE.Color(0x8fd4ff)}, uInt:{value:0.24}, uSeed:{value:0} },
      vertexShader:[
        'varying vec2 vUv; varying vec3 vW; varying vec3 vN;',
        'void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal);',
        ' gl_Position=projectionMatrix*viewMatrix*w; }'
      ].join('\n'),
      fragmentShader:[
        'uniform float uTime; uniform vec3 uColor; uniform float uInt; uniform float uSeed;',
        'varying vec2 vUv; varying vec3 vW; varying vec3 vN;',
        'float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }',
        'float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);',
        '  return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }',
        'void main(){',
        '  float edge = smoothstep(0.0,0.42,vUv.x)*smoothstep(1.0,0.58,vUv.x);',
        '  float top = smoothstep(0.0,0.28,vUv.y);',
        '  float bot = smoothstep(1.0,0.25,vUv.y);',
        '  float flick = 0.55+0.45*n2(vec2(vUv.x*7.0+uSeed, vUv.y*3.0-uTime*0.06));',
        '  float fine = 0.6+0.4*n2(vec2(vUv.x*23.0+uSeed*2.0, vUv.y*9.0-uTime*0.11));',
        '  float dist = length(vW - cameraPosition);',
        '  float att = smoothstep(5.0, 24.0, dist);',
        '  float a = edge*top*bot*flick*fine*att;',
        '  gl_FragColor = vec4(uColor*a*uInt, 1.0);',
        '}'
      ].join('\n'),
      transparent:true, blending:THREE.AdditiveBlending, depthWrite:false, side:THREE.DoubleSide
    });
    var rnd = N.mulberry32(3131);
    for(var i=0;i<14;i++){
      var w = 2.5 + rnd()*7.0, hgt = 34;
      var geo = new THREE.PlaneGeometry(w, hgt, 1, 1);
      var m = new THREE.Mesh(geo, mat.clone());
      m.material.uniforms.uSeed.value = rnd()*10;
      m.material.uniforms.uInt.value = 0.30 + rnd()*0.45;
      var ang = rnd()*Math.PI*2, rad = rnd()*26;
      m.position.set(Math.cos(ang)*rad, hgt*0.42, Math.sin(ang)*rad - 2);
      m.rotation.y = ang + Math.PI/2;
      m.rotation.z = (rnd()-0.5)*0.16;
      m.renderOrder = 4;
      grp.add(m);
    }
    scene.add(grp);
    return grp;
  }

  // marine snow + floating particulates
  function snow(scene, count){
    count = count || 9000;
    var box = 46;
    var geo = new THREE.BufferGeometry();
    var pos = new Float32Array(count*3), seed = new Float32Array(count), sz = new Float32Array(count);
    var rnd = N.mulberry32(555);
    for(var i=0;i<count;i++){
      pos[i*3]=(rnd()-0.5)*box; pos[i*3+1]=(rnd()-0.5)*box*0.7; pos[i*3+2]=(rnd()-0.5)*box;
      seed[i]=rnd(); sz[i]= 0.35 + Math.pow(rnd(),3.2)*2.4;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos,3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed,1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sz,1));
    var mat = new THREE.ShaderMaterial({
      uniforms:{ uTime:{value:0}, uBox:{value:box}, uCam:{value:new THREE.Vector3()}, uPR:{value:1.0}, uFocus:{value:6.0} },
      vertexShader:[
        'attribute float aSeed; attribute float aSize;',
        'uniform float uTime; uniform float uBox; uniform vec3 uCam; uniform float uPR; uniform float uFocus;',
        'varying float vA;',
        'void main(){',
        '  vec3 p = position;',
        '  float t = uTime;',
        '  p.y -= mod(t*(0.10+aSeed*0.16) + aSeed*40.0, uBox*0.7);',
        '  p.x += sin(t*0.25+aSeed*31.0)*0.55 + sin(t*0.07+aSeed*7.0)*1.2;',
        '  p.z += cos(t*0.21+aSeed*17.0)*0.55 + cos(t*0.05+aSeed*3.0)*1.2;',
        '  p.x = mod(p.x - uCam.x + uBox*0.5, uBox) - uBox*0.5 + uCam.x;',
        '  p.z = mod(p.z - uCam.z + uBox*0.5, uBox) - uBox*0.5 + uCam.z;',
        '  p.y = mod(p.y - uCam.y + uBox*0.35, uBox*0.7) - uBox*0.35 + uCam.y;',
        '  vec4 mv = viewMatrix*vec4(p,1.0);',
        '  float d = -mv.z;',
        '  gl_Position = projectionMatrix*mv;',
        '  gl_PointSize = max(1.0, aSize*uPR*8.0/max(d,0.4));',
        '  float near = smoothstep(0.25, 1.2, d);',
        '  float far  = 1.0 - smoothstep(14.0, 30.0, d);',
        '  float coc  = clamp(abs(d-uFocus)/max(uFocus,1.0), 0.0, 1.0);',
        '  vA = near*far*(0.35+0.65*aSeed)*(0.55+0.45*(1.0-coc));',
        '}'
      ].join('\n'),
      fragmentShader:[
        'varying float vA;',
        'void main(){',
        '  vec2 q = gl_PointCoord-0.5; float r=length(q);',
        '  float a = smoothstep(0.5,0.06,r);',
        '  gl_FragColor = vec4(vec3(0.52,0.64,0.76)*a*vA, a*vA);',
        '}'
      ].join('\n'),
      transparent:true, depthWrite:false, blending:THREE.NormalBlending
    });
    var pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.renderOrder = 5;
    scene.add(pts);
    return pts;
  }

  return {heightAt:heightAt, seabed:seabed, rubble:rubble, walls:walls, caustics:caustics, shafts:shafts, snow:snow, rockGeo:rockGeo};
})();
