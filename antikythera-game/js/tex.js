// Procedural texture library (no external image files)
window.TX = (function(){
  var N = window.NZ;

  function dataTex(size, fn, srgb){
    var d = new Uint8Array(size*size*4), i=0;
    for(var y=0;y<size;y++)for(var x=0;x<size;x++){
      var c = fn(x/size, y/size, x, y);
      d[i++]=c[0]; d[i++]=c[1]; d[i++]=c[2]; d[i++]= (c[3]===undefined?255:c[3]);
    }
    var t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    if(srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }

  // height field -> tangent-space normal map
  function normalTex(size, hfn, strength){
    var d = new Uint8Array(size*size*4), i=0, e = 1/size;
    for(var y=0;y<size;y++)for(var x=0;x<size;x++){
      var u=x/size, v=y/size;
      var hL=hfn(u-e,v), hR=hfn(u+e,v), hD=hfn(u,v-e), hU=hfn(u,v+e);
      var nx=(hL-hR)*strength, ny=(hD-hU)*strength, nz=1;
      var l=Math.sqrt(nx*nx+ny*ny+nz*nz);
      d[i++]=Math.round((nx/l*0.5+0.5)*255);
      d[i++]=Math.round((ny/l*0.5+0.5)*255);
      d[i++]=Math.round((nz/l*0.5+0.5)*255);
      d[i++]=255;
    }
    var t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat);
    t.wrapS=t.wrapT=THREE.RepeatWrapping; t.minFilter=THREE.LinearMipmapLinearFilter;
    t.magFilter=THREE.LinearFilter; t.generateMipmaps=true; t.anisotropy=8; t.needsUpdate=true;
    return t;
  }

  function grey(fn, size, lo, hi){
    size=size||256; lo=lo||0; hi=hi||255;
    return dataTex(size, function(u,v){
      var g = N.clamp(fn(u,v),0,1);
      var q = Math.round(lo+(hi-lo)*g);
      return [q,q,q,255];
    }, false);
  }

  /* ---------------- sand ---------------- */
  var sandCache=null;
  function sand(){
    if(sandCache) return sandCache;
    var h = function(u,v){
      var dune = N.fbm2(u*3.1, v*3.1, 4);
      var rip  = Math.sin(u*70 + N.fbm2(u*7,v*7,3)*7.0)*0.5+0.5;
      var grain= N.noise3(u*260, v*260, 3.7);
      return dune*0.55 + rip*0.22 + grain*0.23;
    };
    var alb = dataTex(512, function(u,v){
      var n = N.fbm2(u*4.3,v*4.3,5);
      var m = N.fbm2(u*19,v*19,4);
      var g = N.noise3(u*300,v*300,9.1);
      var base = 84 + n*34 + m*16;
      var r = base*1.03, gg = base*0.98, b = base*0.86;
      if(g>0.86){ r*=0.72; gg*=0.72; b*=0.70; }           // dark mineral grains
      if(g<0.06){ r*=1.16; gg*=1.14; b*=1.06; }           // shell flecks
      var patch = N.smoothstep(0.52,0.78,N.fbm2(u*2.2+5,v*2.2,3));
      r*=1-0.08*patch; gg*=1-0.06*patch; b*=1-0.03*patch;  // silt patches
      return [r,gg,b,255];
    }, true);
    alb.repeat.set(58,58);
    var nrm = normalTex(512, h, 2.2); nrm.repeat.set(58,58);
    var rgh = grey(function(u,v){ return 0.72+0.2*N.fbm2(u*6,v*6,3); }, 256, 150, 240); rgh.repeat.set(58,58);
    sandCache = {map:alb, normal:nrm, rough:rgh};
    return sandCache;
  }

  /* ---------------- rock / stone ---------------- */
  var rockCache=null;
  function rock(){
    if(rockCache) return rockCache;
    var alb = dataTex(256, function(u,v){
      var n = N.fbm2(u*5.1,v*5.1,5), m=N.fbm2(u*23,v*23,4);
      var base = 74 + n*44 + m*22;
      var moss = N.smoothstep(0.55,0.8,N.fbm2(u*3.3+11,v*3.3,3));
      return [base*(1-0.1*moss), base*(0.97+0.06*moss), base*(0.9+0.02*moss), 255];
    }, true);
    var nrm = normalTex(256, function(u,v){ return N.fbm2(u*6,v*6,5)*0.6 + N.ridged2(u*14,v*14,3)*0.4; }, 3.0);
    rockCache = {map:alb, normal:nrm};
    return rockCache;
  }

  /* ---------------- waterlogged wood ---------------- */
  var woodCache=null;
  function wood(){
    if(woodCache) return woodCache;
    var grain = function(u,v){
      var warp = N.fbm2(u*2.4, v*2.4, 3)*3.2;
      var g = Math.sin(v*26 + warp*2.2);
      return 0.5+0.5*g;
    };
    var alb = dataTex(512, function(u,v){
      var g = grain(u,v);
      var ero = N.smoothstep(0.55,0.9,N.fbm2(u*3.4+7, v*3.4, 4));
      var base = 76 + g*42;
      var r = base*1.02 + ero*54;
      var gg = base*0.80 + ero*48;
      var b = base*0.60 + ero*36;
      var dk = N.fbm2(u*40, v*40, 3);
      r*=0.85+dk*0.3; gg*=0.85+dk*0.3; b*=0.85+dk*0.3;
      return [r,gg,b,255];
    }, true);
    alb.repeat.set(1,1);
    var nrm = normalTex(512, function(u,v){ return grain(u,v)*0.7 + N.fbm2(u*70,v*70,3)*0.3; }, 2.0);
    woodCache = {map:alb, normal:nrm};
    return woodCache;
  }

  /* ---------------- caustics ---------------- */
  var causticCache=null;
  function caustics(){
    if(causticCache) return causticCache;
    var t = dataTex(512, function(u,v){
      var a = Math.pow(N.ridged2(u*7, v*7, 4), 5.0);
      var b = Math.pow(N.ridged2(u*13+3.7, v*13+1.3, 4), 7.0);
      var c = N.clamp(a*1.15 + b*0.85, 0, 1);
      c = Math.pow(c, 1.35);
      return [c*255, c*255, c*255, 255];
    }, false);
    causticCache = t;
    return t;
  }

  /* ---------------- engraved bronze plate face ---------------- */
  function engraving(opts){
    opts = opts||{};
    var size = 1024;
    var cv = document.createElement('canvas'); cv.width=cv.height=size;
    var g = cv.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0,0,size,size);
    var cx=size*0.5, cy=size*0.5;
    // concentric engraved rings with tick marks
    function ring(r, ticks, len, w, alpha){
      g.save(); g.strokeStyle='rgba(255,255,255,'+alpha+')'; g.lineWidth=w;
      g.beginPath(); g.arc(cx,cy,r,0,Math.PI*2); g.stroke();
      g.lineWidth=Math.max(1,w*0.75);
      for(var i=0;i<ticks;i++){
        var a=i/ticks*Math.PI*2;
        var l = (i%5===0)? len*1.9 : len;
        g.beginPath();
        g.moveTo(cx+Math.cos(a)*r, cy+Math.sin(a)*r);
        g.lineTo(cx+Math.cos(a)*(r+l), cy+Math.sin(a)*(r+l));
        g.stroke();
      }
      g.restore();
    }
    ring(size*0.455, 180, 13, 3.6, 0.98);
    ring(size*0.405, 180, 9, 3.0, 0.90);
    ring(size*0.30, 120, 7, 2.4, 0.78);
    ring(size*0.185, 72, 6, 2.0, 0.66);
    // zodiac names in Greek around the outer band
    var names = ['ΚΡΙΟΣ','ΤΑΥΡΟΣ','ΔΙΔΥΜΟΙ','ΚΑΡΚΙΝΟΣ','ΛΕΩΝ','ΠΑΡΘΕΝΟΣ','ΧΗΛΑΙ','ΣΚΟΡΠΙΟΣ','ΤΟΞΟΤΗΣ','ΑΙΓΟΚΕΡΩΣ','ΥΔΡΟΧΟΟΣ','ΙΧΘΥΕΣ'];
    g.textAlign='center'; g.textBaseline='middle';
    var fs = size*0.026;
    g.font = '600 '+fs+'px "DejaVu Sans", "Noto Sans", Arial, sans-serif';
    g.fillStyle='rgba(255,255,255,0.88)';
    for(var k=0;k<names.length;k++){
      var a0 = k/names.length*Math.PI*2 + Math.PI*2/24;
      g.save(); g.translate(cx,cy); g.rotate(a0+Math.PI/2);
      g.fillText(names[k], 0, -size*0.428);
      g.restore();
    }
    // inner spiral inscription-like rows
    g.strokeStyle='rgba(255,255,255,0.55)'; g.lineWidth=2.2;
    for(var row=0;row<4;row++){
      var rr = size*0.115 + row*size*0.016;
      g.beginPath();
      for(var s=0;s<160;s++){
        var aa = s/160*Math.PI*2;
        var jitter = (Math.sin(s*2.7+row)*0.5+0.5)*0.004;
        var px=cx+Math.cos(aa)*(rr+jitter*size), py=cy+Math.sin(aa)*(rr+jitter*size);
        if(s===0) g.moveTo(px,py); else g.lineTo(px,py);
      }
      g.stroke();
    }
    var tex = new THREE.CanvasTexture(cv);
    tex.wrapS=tex.wrapT=THREE.ClampToEdgeWrapping;
    tex.anisotropy=8;
    tex.colorSpace = THREE.NoColorSpace;
    return tex;
  }

  return {dataTex:dataTex, normalTex:normalTex, grey:grey, sand:sand, rock:rock, wood:wood,
          caustics:caustics, engraving:engraving};
})();
