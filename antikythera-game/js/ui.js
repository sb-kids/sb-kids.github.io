/* HUD, touch input, screens, exit control. */
export class UI{
  constructor(){
    const $ = (id)=>document.getElementById(id);
    this.el = {
      hud:$('hud'), oxy:$('oxyN'), hp:$('hpN'), oxyBar:$('oxyBar').firstElementChild,
      hpBar:$('hpBar').firstElementChild, depth:$('depthN'), mission:$('mission'),
      prompt:$('prompt'), alert:$('alert'), lowoxy:$('lowoxy'), flash:$('flash'),
      touch:$('touch'), stick:$('stick'), nub:$('stickNub'), btns:$('btns'),
      start:$('startScreen'), pause:$('pauseScreen'), fail:$('failScreen'),
      failTitle:$('failTitle'), failBody:$('failBody'), boot:$('boot'),
      qBtn:$('qBtn'), exit:$('exitBtn')
    };
    this.input = {mx:0,my:0, up:0, down:0, boost:0, act:false, look:{x:0,y:0}};
    this._actPressed=false;
    this._wireTouch();
    this._wireButtons();
  }
  _wireButtons(){
    const $=(id)=>document.getElementById(id);
    $('startBtn').onclick=()=>this.onStart&&this.onStart();
    $('resumeBtn').onclick=()=>this.onResume&&this.onResume();
    $('restartBtn').onclick=()=>this.onRestart&&this.onRestart();
    $('retryBtn').onclick=()=>this.onRestart&&this.onRestart();
    document.querySelectorAll('#qualRow button, #qualRow2 button').forEach(b=>{
      b.onclick=()=>{
        document.querySelectorAll('#qualRow button, #qualRow2 button').forEach(x=>x.classList.remove('sel'));
        document.querySelectorAll(`#qualRow button[data-q="${b.dataset.q}"], #qualRow2 button[data-q="${b.dataset.q}"]`).forEach(x=>x.classList.add('sel'));
        this.onQuality&&this.onQuality(b.dataset.q);
      };
    });
    // exit: never trap the player. Back to the library if there is history.
    const leave=()=>{
      if(window.parent!==window){ try{ window.parent.postMessage({type:'sb-exit'},'*'); }catch(e){} }
      if(history.length>1) history.back();
      else location.href='/episodes.html';
    };
    this.el.exit.addEventListener('click',(e)=>{ e.preventDefault(); leave(); });
    this._leave=leave;
  }
  _wireTouch(){
    const st=this.el.stick, nub=this.el.nub;
    let sid=null, cx=0, cy=0;
    const R=44;
    const setNub=(dx,dy)=>{
      const d=Math.min(1,Math.hypot(dx,dy)/R), a=Math.atan2(dy,dx);
      nub.style.transform=`translate(${Math.cos(a)*d*R}px,${Math.sin(a)*d*R}px)`;
      this.input.mx=Math.cos(a)*d; this.input.my=Math.sin(a)*d;
    };
    st.addEventListener('pointerdown',e=>{
      sid=e.pointerId; const r=st.getBoundingClientRect();
      cx=r.left+r.width/2; cy=r.top+r.height/2;
      st.setPointerCapture(sid); setNub(e.clientX-cx,e.clientY-cy); e.preventDefault();
    });
    st.addEventListener('pointermove',e=>{ if(e.pointerId!==sid) return; setNub(e.clientX-cx,e.clientY-cy); e.preventDefault(); });
    const end=(e)=>{ if(e.pointerId!==sid) return; sid=null; nub.style.transform=''; this.input.mx=0; this.input.my=0; };
    st.addEventListener('pointerup',end); st.addEventListener('pointercancel',end);

    // right-side drag looks
    let lid=null,lx=0,ly=0;
    const lookZone=document.getElementById('c');
    lookZone.addEventListener('pointerdown',e=>{
      if(e.target.closest('#btns')||e.target.closest('#stick')||e.target.closest('#chrome')) return;
      lid=e.pointerId; lx=e.clientX; ly=e.clientY;
    });
    lookZone.addEventListener('pointermove',e=>{
      if(e.pointerId!==lid) return;
      this.input.look.x += (e.clientX-lx)*0.0038;
      this.input.look.y += (e.clientY-ly)*0.0038;
      lx=e.clientX; ly=e.clientY;
    });
    const lend=(e)=>{ if(e.pointerId===lid) lid=null; };
    lookZone.addEventListener('pointerup',lend); lookZone.addEventListener('pointercancel',lend);

    const hold=(id,key)=>{
      const el=document.getElementById(id);
      const on=(e)=>{ e.preventDefault(); this.input[key]=1; };
      const off=(e)=>{ e.preventDefault(); this.input[key]=0; };
      el.addEventListener('pointerdown',on); el.addEventListener('pointerup',off);
      el.addEventListener('pointercancel',off); el.addEventListener('pointerleave',off);
    };
    hold('bUp','up'); hold('bDown','down'); hold('bBoost','boost');
    const act=document.getElementById('bAct');
    act.addEventListener('pointerdown',e=>{ e.preventDefault(); this.input.act=true; this._actPressed=true; });
    document.getElementById('bPause').addEventListener('pointerdown',e=>{ e.preventDefault(); this.onPause&&this.onPause(); });
  }
  consumeAct(){ const v=this._actPressed; this._actPressed=false; return v; }
  showTouch(on){ this.el.touch.classList.toggle('on',on); }
  hud(on){ this.el.hud.classList.toggle('on',on); }
  bootOff(){ this.el.boot.style.opacity='0'; setTimeout(()=>this.el.boot.style.display='none',650); }
  setOxy(v){ this.el.oxy.textContent=Math.round(v); this.el.oxyBar.style.width=Math.max(0,Math.min(100,v))+'%';
    this.el.oxyBar.style.background = v<22 ? 'linear-gradient(90deg,#ff5b4a,#ffb26b)' : 'linear-gradient(90deg,#3fd0e8,#7af0d6)'; }
  setHp(v){ this.el.hp.textContent=Math.round(v); this.el.hpBar.style.width=Math.max(0,Math.min(100,v))+'%'; }
  setDepth(m){ this.el.depth.textContent=Math.max(0,Math.round(m)); }
  mission(t){ this.el.mission.textContent=t||''; this.el.mission.classList.toggle('on',!!t); }
  prompt(t){ this.el.prompt.textContent=t||''; this.el.prompt.classList.toggle('on',!!t); }
  alert(t,ms){ this.el.alert.textContent=t||''; this.el.alert.classList.add('on');
    clearTimeout(this._al); this._al=setTimeout(()=>this.el.alert.classList.remove('on'),ms||2200); }
  lowOxy(on){ this.el.lowoxy.classList.toggle('on',on); }
  flash(on){ this.el.flash.classList.toggle('on',on); }
  screen(name){
    ['start','pause','fail'].forEach(k=>this.el[k].classList.toggle('on',k===name));
    if(name) this.hud(false); else this.hud(true);
  }
  qualityLabel(t){ this.el.qBtn.textContent='جودة: '+t; }
}
