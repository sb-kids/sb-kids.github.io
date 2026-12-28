import { T, LANG, CONFIG } from './config.js?v=20261224g';

const $ = id => document.getElementById(id);

export class UI {
  constructor() {
    this.el = {
      hud: $('hud'), levelNum: $('hud-level-num'), levelName: $('hud-level-name'),
      reticle: $('reticle'), prompt: $('prompt'), promptLabel: $('prompt-label'),
      stick: $('stick'), knob: $('stick-knob'),
      interact: $('btn-interact'), interactLabel: $('btn-interact-label'),
      sysmsg: $('sysmsg'), toast: $('toast'),
      flash: $('pov-flash'), fade: $('pov-fade'),
      start: $('start'), loading: $('loading'), pause: $('pause'), final: $('final'),
      loadFill: $('load-fill'), loadText: $('load-text'),
      finalLines: $('final-lines'), finalRecap: $('final-recap'), finalEnd: $('final-end'),
      rotate: $('rotate')
    };
    this.sayTimer = null; this.toastTimer = null;
    this.initCover();
  }

  boot() {
    $('btn-start').textContent = T('ui_enter');
    $('btn-continue').textContent = T('ui_continue');
    $('btn-resume').textContent = T('ui_resume');
    $('btn-restart').textContent = T('ui_restart');
    $('btn-again').textContent = T('ui_again');
    $('btn-skip').textContent = T('ui_skip');
    $('start-hint').textContent = T('ui_start_hint');
    this.el.loadText.textContent = T('ui_loading');
    this.el.interactLabel.textContent = T('ui_interact');
    const lead = $('start-lead');
    if (lead) lead.textContent = T('start_lead');
    const h1 = document.querySelector('.start-inner h1');
    if (h1) h1.textContent = T('start_title');
    const sub = document.querySelector('.start-sub');
    if (sub) sub.textContent = T('ui_start_sub');
    document.documentElement.lang = LANG.current;
    document.documentElement.dir = LANG.current === 'ar' ? 'rtl' : 'ltr';
    const langBtn = $('btn-lang');
    if (langBtn) langBtn.textContent = LANG.current === 'ar' ? 'English' : 'العربية';
  }

  showLoading(v, pct) {
    this.el.loading.classList.toggle('hidden', !v);
    if (pct !== undefined) this.el.loadFill.style.width = Math.round(pct * 100) + '%';
  }

  showStart(v) { this.el.start.classList.toggle('hidden', !v); }
  showHud(v) { this.el.hud.classList.toggle('hidden', !v); }

  setRedoEnabled(v) { this.el.hud.classList.toggle('dim-btns', !v); }

  setLevel(n, name) {
    // no number: the chain shuffles and grows, so a room's position is not a fact about
    // the room, and the moment a world lands the number is wrong. the name says where
    // he is; nothing counts the rooms at him.
    this.el.levelNum.textContent = '';
    this.el.levelName.textContent = name || '';
  }

  // the cover is decorative: it never blocks the card, and a missing file just
  // leaves the plain card in place
  initCover() {
    const img = $('cover'), start = this.el.start;
    if (!img || !start || !CONFIG.COVER_SRC) return;
    img.addEventListener('load', () => {
      if (!img.naturalWidth || !img.naturalHeight) return;
      const wide = img.naturalWidth / img.naturalHeight >= 1.35;
      start.classList.add('has-cover');
      start.classList.toggle('wide', wide);
      start.classList.toggle('tall', !wide);
    });
    img.addEventListener('error', () => start.classList.remove('has-cover', 'wide', 'tall'));
    img.src = CONFIG.COVER_SRC;
  }

  setPrompt(label) {
    if (!label) {
      this._promptLabel = null; clearTimeout(this._promptTimer); this._promptTimer = null;
      this.el.prompt.classList.add('hidden'); this.el.reticle.classList.remove('hot', 'fade'); this.el.interact.classList.add('hidden'); return;
    }
    // nothing floats over the room the instant he spawns: a prompt has to be the
    // same label for a moment before it shows. the focus hook only fires when the
    // focused object changes, so the wake-up for the rest of the wait is scheduled
    // here - nothing else would call this again while he keeps looking
    if (this._promptLabel !== label) {
      this._promptLabel = label;
      clearTimeout(this._promptTimer);
      this._promptTimer = setTimeout(() => {
        this._promptTimer = null;
        if (this._promptLabel === label) this.showPrompt(label);
      }, 260);
      this.el.prompt.classList.add('hidden');
      this.el.reticle.classList.remove('hot', 'fade');
      this.el.interact.classList.add('hidden');
      return;
    }
    if (this._promptTimer) return;
    this.showPrompt(label);
  }

  showPrompt(label) {
    this.el.promptLabel.textContent = label;
    this.el.prompt.classList.remove('hidden');
    this.el.reticle.classList.add('hot');
    this.el.interactLabel.textContent = label;
    this.el.interact.setAttribute('aria-label', label);
    this.el.interact.setAttribute('title', label);
    this.el.interact.classList.remove('hidden');
    this.el.reticle.classList.add('fade');
  }

  setStick(active, x, y, ox, oy) {
    if (!active) { this.el.stick.classList.add('hidden'); return; }
    this.el.stick.classList.remove('hidden');
    this.el.stick.style.left = ox + 'px';
    this.el.stick.style.top = oy + 'px';
    this.el.knob.style.transform = 'translate(' + (x || 0) + 'px,' + (y || 0) + 'px)';
  }

  say(text, ms) {
    if (!text) return;
    const el = this.el.sysmsg;
    el.textContent = text;
    el.classList.remove('hidden');
    el.style.opacity = '1';
    clearTimeout(this.sayTimer);
    this.sayTimer = setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.classList.add('hidden'), 420); }, ms || 3200);
  }

  toast(text, ms) {
    if (!text) return;
    const el = this.el.toast;
    el.textContent = text;
    el.classList.remove('hidden');
    el.style.opacity = '1';
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.classList.add('hidden'), 350); }, ms || 2400);
  }

  flash(color, ms) {
    const el = this.el.flash;
    el.style.background = color || '#fff';
    el.style.transition = 'opacity .08s ease';
    el.style.opacity = '0.95';
    setTimeout(() => { el.style.transition = 'opacity ' + ((ms || 400) / 1000) + 's ease'; el.style.opacity = '0'; }, 60);
  }

  fadeTo(ms) {
    const el = this.el.fade;
    el.style.transition = 'opacity ' + ((ms || 500) / 1000) + 's ease';
    el.style.opacity = '1';
  }
  fadeFrom(ms) {
    const el = this.el.fade;
    el.style.transition = 'opacity ' + ((ms || 900) / 1000) + 's ease';
    el.style.opacity = '0';
  }

  showPause(v) { this.el.pause.classList.toggle('hidden', !v); }
  showRotate(v) {
    // the card states the requirement, in his language, rather than describing the game:
    // a player holding the phone upright has to know it is the phone and not the game
    const b = this.el.rotate.querySelector('b'), sp = this.el.rotate.querySelector('span');
    if (b) b.textContent = T('ui_rotate');
    if (sp) sp.textContent = T('ui_rotate_note');
    this.el.rotate.classList.toggle('hidden', !v);
  }
  showRotateSkip(v) {
    const b = document.getElementById('btn-orient-skip');
    if (b) b.classList.toggle('hidden', !v);
  }

  setAudio(muted) { const b = $('btn-audio'); if (b) b.textContent = muted ? 'مكتوم' : 'صوت'; }

  finalSequence(state) {
    const el = this.el;
    el.final.classList.remove('hidden');
    el.finalLines.innerHTML = '';
    el.finalEnd.classList.add('hidden');

    // his own decisions, then the question. no recap narration, no explaining
    const lines = [
      { recap: true }
    ];
    const nodes = lines.map(l => {
      if (l.recap) {
        const wrap = document.createElement('div');
        wrap.id = 'recap-wrap';
        el.finalLines.appendChild(wrap);
        return { node: wrap, recap: true };
      }
      const p = document.createElement('p');
      p.textContent = l.t;
      if (l.cls) p.className = l.cls;
      el.finalLines.appendChild(p);
      return { node: p };
    });

    const recap = () => {
      const wrap = document.getElementById('recap-wrap');
      if (!wrap || wrap.dataset.done) return;
      wrap.dataset.done = '1';
      wrap.style.display = 'flex';
      wrap.style.flexWrap = 'wrap';
      wrap.style.gap = '8px';
      wrap.style.justifyContent = 'center';
      wrap.style.margin = '10px 0 22px';
      state.decisions.forEach(d => {
        const chip = document.createElement('div');
        chip.className = 'recap-chip';
        const names = { w1: T('w1_name'), w2p: T('w2p_name'), w4: T('w4_name'), w5: T('w5_name'), w6: T('w6_name'), w7: T('w7k_name'), l6: T('lvl6'), l1: T('lvl1'), l2: T('lvl2'), screens: T('lvl2'), alarm: T('lvl2'), puzzle: T('lvl2'), l3: T('lvl3'), l4: T('lvl4'), l5: T('lvl5'), l7: T('w7_name') };
        const lvlName = names[d.level] || d.level;
        const b = document.createElement('b'); b.textContent = lvlName;
        const s1 = document.createElement('span'); s1.textContent = d.label || d.choice;
        const s2 = document.createElement('span'); s2.textContent = (d.ms / 1000).toFixed(1) + 's';
        chip.appendChild(b); chip.appendChild(s1); chip.appendChild(s2);
        wrap.appendChild(chip);
      });
    };

    let i = 0;
    const finish = () => {
      nodes.forEach(n => { if (n.recap) recap(); else n.node.classList.add('on'); });
      el.finalEnd.classList.remove('hidden');
      // the closing text is taller than a landscape phone, so bring the ending into view
      setTimeout(() => {
        const box = document.getElementById('final');
        if (box) box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' });
      }, 420);
    };
    const step = () => {
      if (i >= nodes.length) { finish(); return; }
      const n = nodes[i++];
      if (n.recap) { recap(); setTimeout(step, 700); return; }
      n.node.classList.add('on');
      setTimeout(step, 1250);
    };
    setTimeout(step, 400);
    $('btn-skip').onclick = () => { i = nodes.length; finish(); };
  }
}
