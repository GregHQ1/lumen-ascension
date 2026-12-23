// Interface : HUD, étiquettes des étals, menus, options, sauvegarde. Tout le texte est en français.
import { fmt, FLUX, clamp } from './data.js';
import { roman } from './world.js';

const $ = id => document.getElementById(id);

// Sauvegarde locale en JSON (localStorage, avec repli en mémoire si le navigateur le refuse).
const KEY = 'lumen-ascension.sauvegarde.v1', OKEY = 'lumen-ascension.options.v1';
export const DEFAULT_OPTS = { music: 0.6, sfx: 0.8, voice: 0.9, res: 1, quality: 'high', sens: 1, fov: 82, shake: 1, bob: 1, invertY: false };
export class Save {
  // Premier lancement sur un appareil tactile : qualité moyenne, ou basse d'emblée s'il a 2 Go de mémoire ou moins ; le jeu ajuste ensuite seul (auto).
  constructor() { this.mem = {}; this.data = this.fresh(); this.opts = { ...DEFAULT_OPTS }; try { const o = this.get(OKEY); if (o) Object.assign(this.opts, JSON.parse(o)); else if (typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches) { this.opts.quality = navigator.deviceMemory && navigator.deviceMemory <= 2 ? 'low' : 'medium'; this.opts.auto = true; } } catch (e) { } }
  fresh() { return { v: 1, flux: 0, sold: 0, bag: [0, 0, 0, 0, 0], tool: 1, up: { sac: 0, aimant: 0, bottes: 0, dash: 0, forge: 0 }, gad: { drone: 0, onde: 0, grappin: 0, relais: 0 }, boost: { afflux: 0, ardeur: 0 }, bonus: 0, shield: null, defi: null, gen: 2, level: 0, phare: false, world: 1, seed: 0, boss: {}, perk: {}, best: 0, seen: {}, pos: null, yaw: 0, play: 0, stats: { crystals: 0, falls: 0, foes: 0 }, date: null }; }
  get(k) { try { const v = localStorage.getItem(k); if (v !== null) return v; } catch (e) { } return this.mem[k] || null; }
  set(k, v) { this.mem[k] = v; try { localStorage.setItem(k, v); } catch (e) { } }
  has() { return !!this.get(KEY); }
  // gen : génération des archipels tirés au sort. Une partie d'avant la génération 2 garde tout, sauf sa position sur un archipel
  // tiré au sort, dont les îles ont changé de place.
  merge(d) { const f = this.fresh(); Object.assign(f, d); f.up = Object.assign(this.fresh().up, d.up || {}); f.gad = Object.assign(this.fresh().gad, d.gad || {}); f.boost = Object.assign(this.fresh().boost, d.boost || {}); f.bonus = +d.bonus || 0; if (!(d.gen >= 2)) { f.gen = 2; if (d.world > 1) f.pos = null; } f.stats = Object.assign(this.fresh().stats, d.stats || {}); f.seen = d.seen || {}; f.boss = Object.assign({}, d.boss); f.perk = Object.assign({}, d.perk); if (!(f.world >= 1)) f.world = 1; if (!Array.isArray(f.bag) || f.bag.length !== 5) f.bag = [0, 0, 0, 0, 0]; return f; }
  load() { try { const raw = this.get(KEY); if (!raw) return false; this.data = this.merge(JSON.parse(raw)); return true; } catch (e) { return false; } }
  peek() { try { return JSON.parse(this.get(KEY)); } catch (e) { return null; } }
  // locked : pendant une course en ligne, la partie en cours est mise de côté et rien ne s'écrit.
  write() { if (this.locked) return; this.data.date = new Date().toISOString(); this.set(KEY, JSON.stringify(this.data)); this.onWrite && this.onWrite(); }
  writeOpts() { this.set(OKEY, JSON.stringify(this.opts)); }
  reset() { this.data = this.fresh(); }
  exportText() { return JSON.stringify({ jeu: 'LUMEN — Ascension', sauvegarde: this.data, options: this.opts }, null, 2); }
  importText(t) { const o = JSON.parse(t); const d = o.sauvegarde || o; if (typeof d.flux !== 'number' || !d.up) throw new Error('format'); this.data = this.merge(d); if (o.options) Object.assign(this.opts, o.options); this.write(); this.writeOpts(); }
}

export class UI {
  constructor(save, audio) {
    this.save = save; this.audio = audio; this.modal = null; this.toastKeys = {}; this.cb = {};
    this.el = { hud: $('hud'), flux: $('fluxn'), fluxBox: $('flux'), bagn: $('bagn'), bagbar: $('bagbar').firstElementChild, tl: $('tl'), alt: $('alt'), best: $('best'), obj: $('objective'), cross: $('cross'), fg: document.querySelector('#cross .fg'), mark: document.querySelector('#cross .mark'), tname: $('tname'), prompt: $('prompt'), sub: $('sub'), toasts: $('toasts'), chapter: $('chapter'), hint: $('hint'), savemark: $('savemark'), labels: $('labels'), flash: $('flash'), fade: $('fade'), lvlname: $('lvlname'), lvlbar: $('lvlbar').firstElementChild, lvltxt: $('lvltxt'), boss: $('boss'), bossn: $('bossn'), bossbar: $('bossbar').firstElementChild, bosst: $('bosst'), wtag: $('wtag'), wlaw: $('wlaw'), shrow: $('shrow'), sh: $('shield'), fx: $('fx') };
    this.fluxShown = 0; this.fluxTarget = 0; this.promptHtml = null;
    document.querySelectorAll('.btn,.tog').forEach(b => { b.addEventListener('mouseenter', () => audio.play('ui', { vol: 0.25, rate: 1.4, jitter: 0.02 })); b.addEventListener('click', () => audio.play('confirm', { vol: 0.4, rate: 1.1 })); });
    this.bindOptions(); this.bindSave();
    $('b-tclose').addEventListener('click', () => this.closeModal());
    // Stèle : quatre réponses, au clic, au doigt ou aux touches 1 à 4.
    this.stBtns = Array.from(document.querySelectorAll('#st-choices .btn')); this.stBtns.forEach((b, i) => b.addEventListener('click', () => this.cb.answer && this.cb.answer(i)));
    $('st-next').addEventListener('click', () => this.cb.steleNext && this.cb.steleNext()); $('st-close').addEventListener('click', () => this.closeModal());
  }
  on(name, fn) { this.cb[name] = fn; }
  bootProgress(p) { $('bootbar').firstElementChild.style.width = Math.round(p * 100) + '%'; }
  bootDone() { const b = $('boot'); b.style.opacity = 0; setTimeout(() => b.classList.add('hidden'), 650); }
  bootError(msg) { $('booterr').textContent = msg; }

  screen(id) { for (const s of document.querySelectorAll('.screen')) s.classList.toggle('on', s.id === id); this.current = id; }
  showHud(on) { this.el.hud.classList.toggle('hidden', !on); this.el.labels.classList.toggle('hidden', !on); }
  setHint(keys) { this.el.hint.innerHTML = `<kbd>${keys}</kbd> se déplacer &nbsp; <kbd>Espace</kbd> sauter &nbsp; <kbd>Maj</kbd> courir<br><kbd>Clic</kbd> récolter et frapper (maintenir) &nbsp; <kbd>E</kbd> interagir &nbsp; <kbd>Échap</kbd> pause`; this.el.hint.style.opacity = 1; clearTimeout(this.hintT); this.hintT = setTimeout(() => { this.el.hint.style.opacity = 0.0; }, 26000); }

  hud(h) {
    const tag = h.race ? 'Course' : h.coop ? 'Histoire à ' + h.coop : h.world > 1 ? 'Archipel ' + roman(h.world) : ''; if (tag !== this.tagShown) { this.tagShown = tag; this.el.wtag.textContent = tag; }
    const law = h.race ? '' : h.law || ''; if (law !== this.lawShown) { this.lawShown = law; this.el.wlaw.textContent = law; }
    // Bouclier : une pastille par charge. Boosts : nom et temps restant.
    const sh = h.shield, sk = sh ? sh.n + '/' + sh.max : ''; if (sk !== this.shKey) { this.shKey = sk; this.el.shrow.classList.toggle('hidden', !sh); if (sh) { const box = this.el.sh; box.textContent = ''; for (let i = 0; i < sh.max; i++) { const p = document.createElement('i'); if (i < sh.n) p.className = 'on'; box.appendChild(p); } } }
    const fx = h.fx || ''; if (fx !== this.fxShown) { this.fxShown = fx; this.el.fx.textContent = fx; }
    this.fluxTarget = h.flux; const full = h.bag >= h.cap; this.el.bagn.textContent = `${h.bag} / ${h.cap}`; this.el.bagbar.style.width = clamp(h.bag / h.cap * 100, 0, 100) + '%'; this.el.tl.classList.toggle('full', full);
    if (h.life) { const v = Math.round(h.life.v); this.el.lvlname.textContent = 'Duel — points de vie'; this.el.lvlbar.style.width = clamp(h.life.v / Math.max(h.life.max, 1) * 100, 0, 100) + '%'; this.el.lvltxt.textContent = v + ' PV' + (h.raceTxt ? ' · ' + h.raceTxt : ''); }
    else if (h.race) { this.el.lvlname.textContent = 'Course'; this.el.lvlbar.style.width = clamp(h.alt / (h.goal || 90) * 100, 0, 100) + '%'; this.el.lvltxt.textContent = h.raceTxt || 'Le premier au Phare l\u2019emporte'; }
    else if (h.phare) { this.el.lvlname.textContent = 'Phare rallumé'; this.el.lvlbar.style.width = '100%'; this.el.lvltxt.textContent = `${fmt(h.sold)} ${FLUX} rendus au ciel`; }
    else if (h.next === null) { this.el.lvlname.textContent = `Balise — palier ${h.level}`; this.el.lvlbar.style.width = '100%'; this.el.lvltxt.textContent = 'Dernier palier atteint : montez au Phare'; }
    else { this.el.lvlname.textContent = h.level ? `Balise — palier ${h.level}` : (h.sold ? 'Balise réveillée' : 'Balise éteinte'); this.el.lvlbar.style.width = clamp((h.sold - h.prev) / (h.next - h.prev) * 100, 0, 100) + '%'; this.el.lvltxt.textContent = `${fmt(h.sold)} / ${fmt(h.next)} ${FLUX} vendus`; }
  }
  frame(dt, alt, best) {
    if (this.fluxShown !== this.fluxTarget) { const d = this.fluxTarget - this.fluxShown; this.fluxShown = Math.abs(d) < 1 ? this.fluxTarget : this.fluxShown + d * Math.min(1, dt * 12); this.el.flux.textContent = fmt(Math.round(this.fluxShown)); }
    const a = Math.round(alt); if (a !== this.altShown) { this.altShown = a; this.el.alt.firstChild.textContent = a; } const b = Math.round(best); if (b !== this.bestShown) { this.bestShown = b; this.el.best.textContent = `Record ${b} m`; }
    if (this.subT > 0) { this.subT -= dt; if (this.subT <= 0) this.el.sub.classList.remove('on'); }
    if (this.chapT > 0) { this.chapT -= dt; if (this.chapT <= 0) this.el.chapter.classList.remove('on'); }
  }
  // Barre du Gardien en cours de combat.
  boss(b) { const k = b ? b.name + '|' + Math.round(b.frac * 200) + '|' + b.note : ''; if (k === this.bossKey) return; this.bossKey = k; this.el.boss.classList.toggle('on', !!b); if (!b) return; this.el.bossn.textContent = b.name; this.el.bossbar.style.width = clamp(b.frac * 100, 0, 100) + '%'; this.el.bosst.textContent = b.note; }
  bump(what) { const e = what === 'bag' ? this.el.bagn : what === 'life' ? this.el.lvltxt : this.el.fluxBox; e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); }
  objective(t) { if (this.el.obj.textContent !== t) this.el.obj.textContent = t; }
  target(t) {
    const c = this.el.cross, n = this.el.tname; if (!t) { c.classList.remove('on', 'locked'); n.classList.remove('on'); return; }
    c.classList.add('on'); c.classList.toggle('locked', !!t.locked); this.el.fg.style.strokeDashoffset = (138.2 * (1 - clamp(t.hp, 0, 1))).toFixed(1);
    n.innerHTML = t.locked ? `${t.name} <em>— il faut ${t.need}</em>` : t.name; n.classList.add('on');
  }
  hitmarker(kind) { const m = this.el.mark; m.className = 'mark'; void m.offsetWidth; m.className = 'mark ' + kind; }
  prompt(html) { if (html === this.promptHtml) return; this.promptHtml = html; const p = this.el.prompt; if (!html) p.classList.remove('on'); else { p.innerHTML = html; p.classList.add('on'); } }
  toast(text, kind = 'cyan', key) {
    const now = performance.now(); if (key) { if (this.toastKeys[key] && now - this.toastKeys[key] < 6000) return; this.toastKeys[key] = now; }
    const d = document.createElement('div'); d.className = 'toast card ' + kind; d.textContent = text; this.el.toasts.appendChild(d); while (this.el.toasts.children.length > 4) this.el.toasts.firstChild.remove(); setTimeout(() => d.remove(), 3100);
  }
  subtitle(who, text, dur) { const s = this.el.sub; s.innerHTML = `<small>${who}</small>${text}`; s.classList.toggle('lumen', who === 'LUMEN'); s.classList.add('on'); this.subT = dur; }
  chapter(num, title, sub) { const c = this.el.chapter; c.children[0].textContent = num === '✦' ? '✦' : (num ? 'CHAPITRE ' + num : ''); c.children[1].textContent = title; c.children[2].textContent = sub || ''; c.classList.add('on'); this.chapT = 4.6; }
  letterbox(on) { document.body.classList.toggle('cine', on); }
  flash(color, strength) { const f = this.el.flash; f.style.transition = 'none'; f.style.background = color; f.style.opacity = strength; void f.offsetWidth; f.style.transition = 'opacity .6s ease-out'; f.style.opacity = 0; }
  fade(on) { this.el.fade.style.opacity = on ? 1 : 0; }
  saveBlink() { const s = this.el.savemark; s.classList.add('on'); clearTimeout(this.saveT); this.saveT = setTimeout(() => s.classList.remove('on'), 1300); }

  // Étiquettes projetées au-dessus des socles.
  makeLabel() { const d = document.createElement('div'); d.className = 'plabel card off'; d._v = false; d.innerHTML = '<b></b><span class="d"></span><span class="p"></span>'; this.el.labels.appendChild(d); return d; }
  setLabel(el, st, flux) { el.children[0].textContent = st.name; el.children[1].textContent = st.desc || ''; el.children[2].textContent = st.plain ? '' : st.owned ? 'ACQUIS' : `${fmt(st.cost)} ${FLUX}`; el.classList.toggle('own', !!st.owned); el.classList.toggle('lock', !!st.locked); el.classList.toggle('no', !st.owned && flux < st.cost); }
  denyLabel(el) { el.classList.remove('deny'); void el.offsetWidth; el.classList.add('deny'); }
  placeLabel(el, x, y, scale, visible, near) { if (!visible) { if (el._v !== false) { el._v = false; el.classList.add('off'); } return; } if (el._v !== true) { el._v = true; el.classList.remove('off'); } if (el._n !== near) { el._n = near; el.classList.toggle('near', near); } el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%) scale(${scale.toFixed(3)})`; }

  // Stèle des Veilleurs : la question, quatre réponses. Après une réponse : la bonne en vert, l'erreur en rouge, l'explication.
  // Fenêtre d'énigme : la Stèle, la tente (cls 'tente' : intérieur de la tente en fond), une borne, une stèle de duel.
  stele(r, cx) { $('st-title').textContent = cx.title; $('stele').classList.toggle('tente', cx.cls === 'tente'); $('st-q').textContent = r.q; this.stBtns.forEach((b, i) => { b.lastElementChild.textContent = r.choices[i]; b.classList.remove('good', 'bad'); b.disabled = false; }); $('st-msg').textContent = cx.hint; $('st-msg').className = 'msg'; $('st-next').classList.add('hidden'); if (this.modal !== 'stele') this.openModal('stele'); }
  // once : une seule tentative, pas d'autre énigme à proposer.
  steleResult(i, ok, text, won, once) { this.stBtns.forEach((b, k) => { b.disabled = true; b.classList.toggle('good', k === ok); b.classList.toggle('bad', k === i && i !== ok); }); const m = $('st-msg'); m.textContent = text; m.className = 'msg ' + (won ? 'good' : 'bad'); $('st-next').classList.toggle('hidden', !!won || !!once); }
  // Touches des gadgets. key : un caractère par gadget (onde, grappin) : - absent, r prêt, c en recharge.
  // key : onde, grappin, drone, puis le nom de l'île que le grappin atteindrait. - absent, r prêt, c en recharge, n sans ancre à portée, o coupé.
  gadgets(key) {
    const set = (id, tid, c, cls) => { $(id).classList.toggle('hidden', c === '-'); $(id).classList.toggle('cd', c === 'c' || c === 'n' || c === 'o'); $(tid).classList.toggle('cd', c === 'c' || c === 'n' || c === 'o'); document.body.classList.toggle(cls, c !== '-'); };
    set('g-onde', 't-onde', key[0], 'can-onde'); set('g-grap', 't-grap', key[1], 'can-grap'); set('g-drone', 't-drone', key[2], 'can-drone');
    const to = key.slice(3); $('g-grap-to').textContent = key[1] === 'r' && to ? ' → ' + to : ''; $('t-grap').classList.toggle('ready', key[1] === 'r'); $('g-drone-st').textContent = key[2] === 'o' ? ' coupé' : ''; $('t-drone').lastChild.textContent = key[2] === 'o' ? 'Drone coupé' : 'Drone';
  }
  terminal(title, text) { $('term').querySelector('h2').textContent = title; $('term').querySelector('p').textContent = text; this.openModal('term'); }
  ending(s) { const m = Math.floor(s.time / 60), sec = Math.floor(s.time % 60); $('e-time').textContent = `${m} min ${String(sec).padStart(2, '0')}`; $('e-cry').textContent = fmt(s.crystals); $('e-best').textContent = Math.round(s.best) + ' m'; $('e-falls').textContent = s.falls; $('e-title').textContent = s.world > 1 ? 'Phare rallumé — archipel ' + roman(s.world) : 'Le Phare est rallumé'; this.openModal('ending'); }
  openModal(id) { this.modal = id; this.screen(id); this.cb.modal && this.cb.modal(true); }
  closeModal() { if (!this.modal) return; this.modal = null; this.screen(null); this.cb.modal && this.cb.modal(false); }

  // ---------- Options ----------
  bindOptions() {
    const o = this.save.opts, ch = () => { this.save.writeOpts(); this.cb.options && this.cb.options(); };
    const range = (id, key, toUi, fromUi, label) => { const el = $(id), out = el.parentElement.querySelector('output'); const sync = () => { el.value = toUi(o[key]); out.textContent = label(o[key]); }; el.addEventListener('input', () => { o[key] = fromUi(+el.value); out.textContent = label(o[key]); ch(); }); el.addEventListener('change', () => { if (key === 'sfx') this.audio.play('gem', { vol: 0.7 }); if (key === 'voice') this.audio.speak('Volume de la voix.', 'INTENDANT VEHL'); if (key === 'music') this.audio.bell(587, { vol: 0.2, bus: 'music' }); }); return sync; };
    const pct = v => Math.round(v * 100) + ' %';
    this.optSync = [range('o-music', 'music', v => v * 100, v => v / 100, pct), range('o-sfx', 'sfx', v => v * 100, v => v / 100, pct), range('o-voice', 'voice', v => v * 100, v => v / 100, pct), range('o-sens', 'sens', v => v * 100, v => v / 100, v => v.toFixed(2).replace('.', ',')), range('o-fov', 'fov', v => v, v => v, v => v + '°'), range('o-shake', 'shake', v => v * 100, v => v / 100, pct), range('o-bob', 'bob', v => v * 100, v => v / 100, pct)];
    const res = $('o-res'), q = $('o-quality'), fs = $('o-fs'), inv = $('o-inv');
    res.addEventListener('change', () => { o.res = +res.value; ch(); }); q.addEventListener('change', () => { o.quality = q.value; delete o.auto; ch(); this.cb.quality && this.cb.quality(); });
    inv.addEventListener('click', () => { o.invertY = !o.invertY; this.syncOptions(); ch(); });
    fs.addEventListener('click', () => { try { if (document.fullscreenElement) document.exitFullscreen(); else { const p = document.documentElement.requestFullscreen(); if (p && p.then) p.then(() => { try { const l = screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape'); if (l && l.catch) l.catch(() => { }); } catch (e) { } }).catch(() => this.toastFs()); } } catch (e) { this.toastFs(); } });
    document.addEventListener('fullscreenchange', () => this.syncOptions());
    $('b-oreset').addEventListener('click', () => { Object.assign(o, DEFAULT_OPTS); delete o.auto; this.syncOptions(); ch(); this.cb.quality && this.cb.quality(); });
    this.syncOptions();
  }
  toastFs() { const ios = /iPhone|iPod/.test(navigator.userAgent || ''); $('o-qnote').textContent = ios ? 'Sur iPhone, Safari n\u2019offre pas le plein écran aux pages web. Ouvrez le menu Partager, puis « Sur l\u2019écran d\u2019accueil » : le jeu se lancera alors sans les barres du navigateur.' : 'Le plein écran est refusé par ce navigateur ou par la page qui héberge le jeu.'; }
  syncOptions() { const o = this.save.opts; this.optSync.forEach(f => f()); $('o-res').value = String(o.res); $('o-quality').value = o.quality; const fs = !!document.fullscreenElement; $('o-fs').textContent = fs ? 'Activé' : 'Désactivé'; $('o-fs').classList.toggle('on', fs); $('o-inv').textContent = o.invertY ? 'Inversé' : 'Normal'; $('o-inv').classList.toggle('on', o.invertY); }
  qualityNote(t) { $('o-qnote').innerHTML = t; }
  resNote(w, h) { const el = $('o-res'); for (const op of el.options) { const f = +op.value; op.textContent = `${Math.round(f * 100)} %${f === 1 ? ' (native)' : ''} — ${Math.round(w * f)} × ${Math.round(h * f)}`; } }

  // ---------- Sauvegarde (JSON) ----------
  bindSave() {
    const box = $('savebox'), msg = $('savemsg');
    $('b-copy').addEventListener('click', () => { box.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { } if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(box.value).then(() => { msg.textContent = 'JSON copié.'; }).catch(() => { msg.textContent = ok ? 'JSON copié.' : 'Copie refusée : sélectionnez le texte et copiez-le à la main.'; }); else msg.textContent = ok ? 'JSON copié.' : 'Sélectionnez le texte et copiez-le à la main.'; });
    $('b-dl').addEventListener('click', () => { try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([box.value], { type: 'application/json' })); a.download = 'lumen-ascension-sauvegarde.json'; a.click(); msg.textContent = 'Téléchargement demandé. S\u2019il ne démarre pas, utilisez Copier.'; } catch (e) { msg.textContent = 'Téléchargement refusé ici : utilisez Copier.'; } });
    $('b-import').addEventListener('click', () => { try { this.save.importText(box.value); msg.textContent = 'Sauvegarde chargée.'; this.cb.imported && this.cb.imported(); } catch (e) { msg.textContent = 'Ce JSON n\u2019est pas une sauvegarde de LUMEN.'; } });
  }
  openSave() { $('savebox').value = this.save.exportText(); $('savemsg').textContent = ''; this.screen('savepanel'); }
}
