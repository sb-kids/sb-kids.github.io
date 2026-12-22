// Post: HDR scene -> bloom -> depth of field -> water fog -> cinematic grade
window.POST = (function(){
  function POST(renderer){
    this.renderer = renderer;
    this.w = 2; this.h = 2;
    this.sceneRT = new THREE.WebGLRenderTarget(2,2,{
      type: THREE.HalfFloatType, format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      depthBuffer: true, stencilBuffer: false
    });
    this.sceneRT.depthTexture = new THREE.DepthTexture(2,2, THREE.UnsignedIntType);
    this.sceneRT.depthTexture.format = THREE.DepthFormat;
    var mk = function(){ return new THREE.WebGLRenderTarget(2,2,{
      type: THREE.HalfFloatType, format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer:false, stencilBuffer:false }); };
    this.rtBright = mk(); this.rtBlurA = mk(); this.rtBlurB = mk();
    this.rtQuarter = mk(); this.rtBlurC = mk(); this.rtBlurD = mk();

    this.cam = new THREE.OrthographicCamera(-1,1,1,-1,0,1);
    this.quadGeo = new THREE.PlaneGeometry(2,2);
    this.quad = new THREE.Mesh(this.quadGeo, null);
    this.quad.frustumCulled = false;
    this.qscene = new THREE.Scene(); this.qscene.add(this.quad);

    var vs = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }';

    this.brightMat = new THREE.ShaderMaterial({
      uniforms:{ tDiffuse:{value:null}, uThreshold:{value:0.85}, uKnee:{value:0.4} },
      vertexShader: vs,
      fragmentShader:[
        'uniform sampler2D tDiffuse; uniform float uThreshold; uniform float uKnee; varying vec2 vUv;',
        'void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb;',
        '  float l = max(c.r, max(c.g, c.b));',
        '  float soft = clamp(l - uThreshold + uKnee, 0.0, 2.0*uKnee);',
        '  soft = soft*soft/(4.0*uKnee+1e-4);',
        '  float w = max(soft, l-uThreshold)/max(l,1e-4);',
        '  gl_FragColor = vec4(c*w, 1.0); }'
      ].join('\n'), depthTest:false, depthWrite:false
    });

    this.blurMat = new THREE.ShaderMaterial({
      uniforms:{ tDiffuse:{value:null}, uDir:{value:new THREE.Vector2(1,0)}, uRes:{value:new THREE.Vector2(1,1)} },
      vertexShader: vs,
      fragmentShader:[
        'uniform sampler2D tDiffuse; uniform vec2 uDir; uniform vec2 uRes; varying vec2 vUv;',
        'void main(){ vec2 px = uDir/uRes; vec3 s = texture2D(tDiffuse, vUv).rgb*0.227027;',
        '  s += texture2D(tDiffuse, vUv+px*1.3846).rgb*0.3162162;',
        '  s += texture2D(tDiffuse, vUv-px*1.3846).rgb*0.3162162;',
        '  s += texture2D(tDiffuse, vUv+px*3.2307).rgb*0.0702702;',
        '  s += texture2D(tDiffuse, vUv-px*3.2307).rgb*0.0702702;',
        '  gl_FragColor = vec4(s,1.0); }'
      ].join('\n'), depthTest:false, depthWrite:false
    });

    this.compMat = new THREE.ShaderMaterial({
      uniforms:{
        tScene:{value:null}, tDepth:{value:null}, tBloom:{value:null}, tBloom2:{value:null},
        uNear:{value:0.05}, uFar:{value:400}, uFocus:{value:5.0}, uAperture:{value:0.3},
        uExposure:{value:1.0}, uTime:{value:0.0}, uFade:{value:1.0},
        uFogColor:{value:new THREE.Color(0x04141f)}, uFogDensity:{value:0.030},
        uBloomInt:{value:1.0}, uRes:{value:new THREE.Vector2(1,1)}, uAspect:{value:1.777}
      },
      vertexShader: vs,
      fragmentShader:[
        'uniform sampler2D tScene, tDepth, tBloom, tBloom2;',
        'uniform float uNear,uFar,uFocus,uAperture,uExposure,uTime,uFade,uBloomInt,uAspect;',
        'uniform vec3 uFogColor; uniform float uFogDensity; uniform vec2 uRes;',
        'varying vec2 vUv;',
        'float h21(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453); }',
        'float linearDepth(vec2 uv){ float d = texture2D(tDepth, uv).x;',
        '  float z = (uNear*uFar)/((uFar-uNear)*d - uFar); return -z; }',
        'vec3 aces(vec3 x){ float a=2.51,b=0.03,c=2.43,d=0.59,e=0.14; return clamp((x*(a*x+b))/(x*(c*x+d)+e),0.0,1.0); }',
        'vec3 dof(vec2 uv, float coc){',
        '  vec3 acc = texture2D(tScene, uv).rgb; float wsum = 1.0;',
        '  float radius = coc*0.030;',
        '  for(int i=0;i<12;i++){',
        '    float fi = float(i);',
        '    float a = fi*2.3999632;',
        '    float r = sqrt((fi+0.5)/12.0);',
        '    vec2 off = vec2(cos(a),sin(a))*r*radius*vec2(1.0, 1.0);',
        '    vec3 s = texture2D(tScene, uv+off).rgb;',
        '    float sd = linearDepth(uv+off);',
        '    float scoc = clamp(abs(sd-uFocus)/max(uFocus,0.05)*uAperture, 0.0, 1.0);',
        '    float w = 1.0/(1.0+abs(sd-uFocus)*2.0);',
        '    acc += mix(acc/max(wsum,1.0), s, 0.9)*w; wsum += w;',
        '  }',
        '  return acc/max(wsum,1.0);',
        '}',
        'void main(){',
        '  float dist = linearDepth(vUv);',
        '  float coc = clamp(abs(dist-uFocus)/max(uFocus,0.05)*uAperture, 0.0, 1.0);',
        '  vec2 ca = (vUv-0.5)*0.0022*dot(vUv-0.5,vUv-0.5)*4.0;',
        '  vec3 col;',
        '  if(coc > 0.045){',
        '    col.r = dof(vUv+ca, coc).r; col.g = dof(vUv, coc).g; col.b = dof(vUv-ca, coc).b;',
        '  } else {',
        '    col.r = texture2D(tScene, vUv+ca).r; col.g = texture2D(tScene, vUv).g; col.b = texture2D(tScene, vUv-ca).b;',
        '  }',
        '  vec3 bloom = texture2D(tBloom, vUv).rgb + texture2D(tBloom2, vUv).rgb*0.75;',
        '  col += bloom*uBloomInt;',
        '  // water absorption toward the deep blue',
        '  float f = 1.0 - exp(-dist*uFogDensity);',
        '  col = mix(col, uFogColor*(0.6+0.4*f), clamp(f,0.0,1.0));',
        '  col *= uExposure;',
        '  col = aces(col);',
        '  // grade: cool shadows, warm highlights, gentle contrast',
        '  float lum = dot(col, vec3(0.2126,0.7152,0.0722));',
        '  vec3 tint = mix(vec3(0.86,0.97,1.10), vec3(1.05,1.01,0.95), smoothstep(0.04,0.55,lum));',
        '  col *= tint;',
        '  col = mix(vec3(lum), col, 1.08);',
        '  col = mix(col, col*col*(3.0-2.0*col), 0.28);',
        '  // vignette',
        '  vec2 q = (vUv-0.5)*vec2(uAspect,1.0);',
        '  float vig = 1.0 - 0.62*pow(clamp(length(q)*1.22,0.0,1.0), 2.1);',
        '  col *= vig;',
        '  // grain',
        '  float g = h21(vUv*uRes + fract(uTime)*137.0);',
        '  col += (g-0.5)*0.008;',
        '  // linear -> sRGB',
        '  col = max(col, vec3(0.0));',
        '  col = mix(col*12.92, 1.055*pow(col, vec3(1.0/2.4))-0.055, step(0.0031308, col));',
        '  col *= uFade;',
        '  gl_FragColor = vec4(col, 1.0);',
        '}'
      ].join('\n'), depthTest:false, depthWrite:false
    });
  }

  POST.prototype.setSize = function(w,h){
    this.w = Math.max(2, Math.floor(w)); this.h = Math.max(2, Math.floor(h));
    this.sceneRT.setSize(this.w, this.h);
    if(this.sceneRT.depthTexture) { this.sceneRT.depthTexture.image.width = this.w; this.sceneRT.depthTexture.image.height = this.h; this.sceneRT.depthTexture.needsUpdate = true; }
    var hw = Math.max(2, Math.floor(this.w/2)), hh = Math.max(2, Math.floor(this.h/2));
    this.rtBright.setSize(hw,hh); this.rtBlurA.setSize(hw,hh); this.rtBlurB.setSize(hw,hh);
    var qw = Math.max(2, Math.floor(this.w/4)), qh = Math.max(2, Math.floor(this.h/4));
    this.rtQuarter.setSize(qw,qh); this.rtBlurC.setSize(qw,qh); this.rtBlurD.setSize(qw,qh);
    this.compMat.uniforms.uRes.value.set(this.w, this.h);
    this.compMat.uniforms.uAspect.value = this.w/this.h;
  };

  POST.prototype.pass = function(mat, target){
    this.quad.material = mat;
    this.renderer.setRenderTarget(target||null);
    this.renderer.render(this.qscene, this.cam);
  };

  POST.prototype.render = function(scene, camera, params){
    var r = this.renderer;
    r.setRenderTarget(this.sceneRT);
    r.clear();
    r.render(scene, camera);

    // bloom chain
    this.brightMat.uniforms.tDiffuse.value = this.sceneRT.texture;
    this.brightMat.uniforms.uThreshold.value = params.threshold!==undefined?params.threshold:0.9;
    this.pass(this.brightMat, this.rtBright);
    this.blurMat.uniforms.tDiffuse.value = this.rtBright.texture;
    this.blurMat.uniforms.uDir.value.set(1,0); this.blurMat.uniforms.uRes.value.set(this.w/2,this.h/2);
    this.pass(this.blurMat, this.rtBlurA);
    this.blurMat.uniforms.tDiffuse.value = this.rtBlurA.texture;
    this.blurMat.uniforms.uDir.value.set(0,1);
    this.pass(this.blurMat, this.rtBlurB);

    this.blurMat.uniforms.tDiffuse.value = this.rtBlurB.texture;
    this.blurMat.uniforms.uDir.value.set(1,0); this.blurMat.uniforms.uRes.value.set(this.w/4,this.h/4);
    this.pass(this.blurMat, this.rtQuarter);
    this.blurMat.uniforms.tDiffuse.value = this.rtQuarter.texture;
    this.blurMat.uniforms.uDir.value.set(0,1);
    this.pass(this.blurMat, this.rtBlurC);

    var u = this.compMat.uniforms;
    u.tScene.value = this.sceneRT.texture;
    u.tDepth.value = this.sceneRT.depthTexture;
    u.tBloom.value = this.rtBlurB.texture;
    u.tBloom2.value = this.rtBlurC.texture;
    u.uNear.value = camera.near; u.uFar.value = camera.far;
    u.uFocus.value = params.focus; u.uAperture.value = params.aperture;
    u.uExposure.value = params.exposure!==undefined?params.exposure:1.0;
    u.uTime.value = params.time; u.uFade.value = params.fade!==undefined?params.fade:1.0;
    u.uFogDensity.value = params.fogDensity!==undefined?params.fogDensity:0.030;
    if(params.fogColor) u.uFogColor.value.copy(params.fogColor);
    u.uBloomInt.value = params.bloom!==undefined?params.bloom:1.0;
    this.pass(this.compMat, null);
  };

  return POST;
})();
