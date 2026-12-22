// Seeded noise toolkit
window.NZ = (function(){
  function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;var t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
  function hash3(i,j,k){
    var n=i*374761393+j*668265263+k*2147483647;
    n=(n^(n>>>13))*1274126177;
    return ((n^(n>>>16))>>>0)/4294967296;
  }
  function sm(t){return t*t*(3-2*t);}
  function noise3(x,y,z){
    var i=Math.floor(x),j=Math.floor(y),k=Math.floor(z);
    var fx=sm(x-i),fy=sm(y-j),fz=sm(z-k);
    var c000=hash3(i,j,k),c100=hash3(i+1,j,k),c010=hash3(i,j+1,k),c110=hash3(i+1,j+1,k);
    var c001=hash3(i,j,k+1),c101=hash3(i+1,j,k+1),c011=hash3(i,j+1,k+1),c111=hash3(i+1,j+1,k+1);
    var x00=c000+(c100-c000)*fx, x10=c010+(c110-c010)*fx;
    var x01=c001+(c101-c001)*fx, x11=c011+(c111-c011)*fx;
    var y0=x00+(x10-x00)*fy, y1=x01+(x11-x01)*fy;
    return y0+(y1-y0)*fz;
  }
  function fbm3(x,y,z,oct,lac,gain){
    oct=oct||4;lac=lac||2.0;gain=gain||0.5;
    var a=0.5,f=1,s=0,n=0;
    for(var o=0;o<oct;o++){s+=a*noise3(x*f,y*f,z*f);n+=a;a*=gain;f*=lac;}
    return s/n;
  }
  function fbm2(x,y,oct){
    return fbm3(x,y,0.37,oct||4,2.0,0.5);
  }
  function ridged2(x,y,oct){
    oct=oct||4;var a=0.5,f=1,s=0,n=0;
    for(var o=0;o<oct;o++){var v=1-Math.abs(noise3(x*f,y*f,11.3)*2-1);s+=a*v*v;n+=a;a*=0.5;f*=2.03;}
    return s/n;
  }
  function worley2(x,y){
    var i=Math.floor(x),j=Math.floor(y),md=9;
    for(var dj=-1;dj<=1;dj++)for(var di=-1;di<=1;di++){
      var h=hash3(i+di,j+dj,77);var h2=hash3(i+di,j+dj,131);
      var dx=i+di+h-x, dy=j+dj+h2-y; var d=dx*dx+dy*dy; if(d<md)md=d;
    }
    return Math.sqrt(md);
  }
  function clamp(v,a,b){return v<a?a:v>b?b:v;}
  function mix(a,b,t){return a+(b-a)*t;}
  function smoothstep(e0,e1,x){var t=clamp((x-e0)/(e1-e0),0,1);return t*t*(3-2*t);}
  return {mulberry32:mulberry32,hash3:hash3,noise3:noise3,fbm3:fbm3,fbm2:fbm2,ridged2:ridged2,worley2:worley2,clamp:clamp,mix:mix,smoothstep:smoothstep};
})();
