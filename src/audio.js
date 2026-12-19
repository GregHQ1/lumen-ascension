// Audio : trois bus (musique, effets, voix), sons CC0 + synthèse, vent, musique générative, voix de synthèse.
import { sounds } from './assets.js';
import { clamp } from './data.js';

const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31];
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

export class AudioSys {
  constructor() {
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC();
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = 1.45;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3.5; comp.attack.value = 0.004; comp.release.value = 0.2;
    this.master.connect(comp); comp.connect(c.destination);
    this.bus = { music: c.createGain(), sfx: c.createGain(), voice: c.createGain() };
    // Filtre de menu : la musique passe « derrière une vitre » pendant la pause.
    this.musicLP = c.createBiquadFilter(); this.musicLP.type = 'lowpass'; this.musicLP.frequency.value = 18000;
    this.bus.music.connect(this.musicLP); this.musicLP.connect(this.master);
    this.bus.sfx.connect(this.master); this.bus.voice.connect(this.master);
    // Réverbération : réponse impulsionnelle générée (bruit décroissant filtré).
    this.reverb = c.createConvolver(); this.reverb.buffer = this._impulse(2.6);
    this.revMusic = c.createGain(); this.revMusic.gain.value = 0.55; this.reverb.connect(this.revMusic); this.revMusic.connect(this.bus.music);
    this.reverbSfx = c.createConvolver(); this.reverbSfx.buffer = this._impulse(1.4);
    const rs = c.createGain(); rs.gain.value = 0.35; this.reverbSfx.connect(rs); rs.connect(this.bus.sfx);
    // Écho de la mélodie.
    this.delay = c.createDelay(2); this.delay.delayTime.value = 0.75;
    const fb = c.createGain(); fb.gain.value = 0.34; const dlp = c.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 2400;
    this.delay.connect(dlp); dlp.connect(fb); fb.connect(this.delay); dlp.connect(this.bus.music); dlp.connect(this.reverb);
    this.vol = { music: 0.6, sfx: 0.8, voice: 0.9 };
    this.noise = this._noise(6);
    this.music = { on: false, next: 0, bar: 0, mood: 0, intensity: 0, timer: null };
    this.windGain = null; this.beam = null; this.lastPlay = {};
    this.setVolumes(this.vol);
  }

  _impulse(sec) {
    const c = this.ctx, n = Math.floor(c.sampleRate * sec), b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let lp = 0; for (let i = 0; i < n; i++) { const t = i / n; lp += ((Math.random() * 2 - 1) - lp) * 0.35; d[i] = lp * Math.pow(1 - t, 2.6) * (i < 400 ? i / 400 : 1); } }
    return b;
  }
  _noise(sec) { // bruit rose, boucle longue sans période audible
    const c = this.ctx, n = Math.floor(c.sampleRate * sec), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; b0 = 0.99765 * b0 + w * 0.0990460; b1 = 0.96300 * b1 + w * 0.2965164; b2 = 0.57000 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.16; }
    const f = Math.floor(c.sampleRate * 0.25); for (let i = 0; i < f; i++) { const t = i / f; d[i] = d[i] * t + d[n - f + i] * (1 - t); }
    return b;
  }

  setVolumes(v) {
    Object.assign(this.vol, v); const t = this.ctx.currentTime;
    this.bus.music.gain.setTargetAtTime(this.vol.music * 0.9, t, 0.05);
    this.bus.sfx.gain.setTargetAtTime(this.vol.sfx, t, 0.05);
    this.bus.voice.gain.setTargetAtTime(this.vol.voice, t, 0.05);
  }
  resume() { if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); }
  setMenu(on) { this.musicLP.frequency.setTargetAtTime(on ? 700 : 18000, this.ctx.currentTime, 0.25); if (this.windGain) this.windGain.gain.setTargetAtTime(on ? 0.0 : 0.03, this.ctx.currentTime, 0.2); }

  // Échantillon CC0 avec variation de hauteur. `gap` évite les rafales du même son.
  play(name, { vol = 1, rate = 1, jitter = 0.06, pan = 0, delay = 0, bus = 'sfx', gap = 0.02, rev = 0 } = {}) {
    const buf = sounds[name]; if (!buf) return;
    const c = this.ctx, t = c.currentTime + delay;
    if (this.lastPlay[name] && t - this.lastPlay[name] < gap) return; this.lastPlay[name] = t;
    const s = c.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * jitter);
    const g = c.createGain(); g.gain.value = vol; s.connect(g);
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); g.connect(p); p.connect(this.bus[bus]); if (rev) { const r = c.createGain(); r.gain.value = rev; p.connect(r); r.connect(this.reverbSfx); } }
    else { g.connect(this.bus[bus]); if (rev) { const r = c.createGain(); r.gain.value = rev; g.connect(r); r.connect(this.reverbSfx); } }
    s.start(t);
  }

  // Cloche cristalline : deux partiels inharmoniques, attaque nette, extinction longue.
  bell(freq, { vol = 0.2, dur = 0.9, bus = 'sfx', delay = 0, bright = 1 } = {}) {
    const c = this.ctx, t = c.currentTime + delay, out = c.createGain();
    out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(vol, t + 0.004); out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    [[1, 1], [2.76, 0.35 * bright], [5.4, 0.12 * bright]].forEach(([m, a]) => { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = freq * m; const g = c.createGain(); g.gain.value = a; o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05); });
    out.connect(this.bus[bus]); const r = c.createGain(); r.gain.value = 0.5; out.connect(r); r.connect(this.reverbSfx);
  }
  // Degré pentatonique -> fréquence : sert aux enchaînements (coups, ramassages, vente).
  note(step, base = 62) { return mtof(base + PENTA[clamp(step, 0, PENTA.length - 1)]); }

  // Souffle filtré : coup d'outil, ruée, lancement.
  whoosh({ dur = 0.22, f0 = 600, f1 = 2400, vol = 0.25, q = 1.2, delay = 0 } = {}) {
    const c = this.ctx, t = c.currentTime + delay, s = c.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * 4, t + dur * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.bus.sfx); s.start(t, Math.random() * 4); s.stop(t + dur + 0.05);
  }
  thump(vol = 0.4, f = 90, dur = 0.22) { // impact grave : atterrissage, palier
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = 'sine';
    o.frequency.setValueAtTime(f * 1.8, t); o.frequency.exponentialRampToValueAtTime(f * 0.5, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(this.bus.sfx); o.start(t); o.stop(t + dur + 0.02);
  }
  chord(steps, { vol = 0.12, dur = 1.6, stagger = 0.06, base = 62 } = {}) { steps.forEach((s, i) => this.bell(this.note(s, base), { vol, dur, delay: i * stagger })); }
  blip() { // signal radio avant une réplique (bus voix)
    const c = this.ctx, t = c.currentTime; [880, 1320].forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(); o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t + i * 0.07); g.gain.exponentialRampToValueAtTime(0.05, t + i * 0.07 + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.07 + 0.06); o.connect(g); g.connect(this.bus.voice); o.start(t + i * 0.07); o.stop(t + i * 0.07 + 0.08); });
  }

  // Vent : bruit rose passe-bande, niveau lié à l'altitude et à la vitesse (chute = souffle fort).
  startWind() {
    if (this.windGain) return; const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 220;
    this.windBP = c.createBiquadFilter(); this.windBP.type = 'bandpass'; this.windBP.Q.value = 0.6; this.windBP.frequency.value = 600;
    this.windGain = c.createGain(); this.windGain.gain.value = 0.0;
    s.connect(hp); hp.connect(this.windBP); this.windBP.connect(this.windGain); this.windGain.connect(this.bus.sfx); s.start();
  }
  setWind(level, pitch) { if (!this.windGain) return; const t = this.ctx.currentTime; this.windGain.gain.setTargetAtTime(clamp(level, 0, 1) * 0.9, t, 0.25); this.windBP.frequency.setTargetAtTime(400 + pitch * 1600, t, 0.3); }

  // Rayon de la foreuse : créé au tir, détruit à l'arrêt (aucune boucle résiduelle).
  startBeam() {
    if (this.beam) return; const c = this.ctx, t = c.currentTime, g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.11, t + 0.08);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800; lp.Q.value = 4;
    const o1 = c.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 220; const o2 = c.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = 331;
    const lfo = c.createOscillator(); lfo.frequency.value = 17; const lg = c.createGain(); lg.gain.value = 500; lfo.connect(lg); lg.connect(lp.frequency);
    o1.connect(lp); o2.connect(lp); lp.connect(g); g.connect(this.bus.sfx); o1.start(); o2.start(); lfo.start(); this.beam = { g, o: [o1, o2, lfo] };
  }
  stopBeam() { if (!this.beam) return; const c = this.ctx, t = c.currentTime, b = this.beam; this.beam = null; b.g.gain.cancelScheduledValues(t); b.g.gain.setTargetAtTime(0.0001, t, 0.03); b.o.forEach(o => o.stop(t + 0.2)); }

  chirp() { // oiseau lointain
    const c = this.ctx, t = c.currentTime, n = 2 + Math.floor(Math.random() * 3), f = 2200 + Math.random() * 1800, pan = Math.random() * 2 - 1;
    for (let i = 0; i < n; i++) { const o = c.createOscillator(), g = c.createGain(), s = t + i * 0.13; o.type = 'sine'; o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(f * (1.15 + Math.random() * 0.4), s + 0.07); g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.02, s + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.1); o.connect(g); if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(this.reverbSfx); p.connect(this.bus.sfx); } else g.connect(this.bus.sfx); o.start(s); o.stop(s + 0.12); }
  }

  // ---- Musique générative : nappe qui respire, basse ponctuelle, mélodie pentatonique rare ----
  startMusic() {
    const m = this.music; if (m.on) return; m.on = true; m.next = this.ctx.currentTime + 0.3;
    m.timer = setInterval(() => this._schedule(), 180);
  }
  stopMusic() { const m = this.music; m.on = false; clearInterval(m.timer); }
  setMood(mood, intensity) { this.music.mood = mood; this.music.intensity = clamp(intensity, 0, 1); }
  _schedule() {
    const m = this.music, c = this.ctx; if (!m.on || c.state !== 'running') return;
    if (m.next < c.currentTime - 0.05) m.next = c.currentTime + 0.1; // jamais de rattrapage en rafale
    while (m.next < c.currentTime + 0.7) { this._bar(m.next, m.bar++); m.next += 4.8; }
  }
  _bar(t, bar) {
    const m = this.music, c = this.ctx, BAR = 4.8;
    // Ré majeur. Une grille par ambiance, fondamentales et accords en demi-tons depuis ré.
    const PROG = [
      [[0, [0, 4, 7, 14]], [9, [0, 3, 7, 10]], [5, [0, 4, 7, 11]], [7, [0, 4, 7, 9]]],
      [[0, [0, 4, 7, 11]], [5, [0, 4, 7, 14]], [9, [0, 3, 7, 10]], [7, [0, 5, 7, 12]]],
      [[9, [0, 3, 7, 14]], [5, [0, 4, 7, 11]], [2, [0, 3, 7, 10]], [7, [0, 4, 7, 14]]],
      [[5, [0, 4, 7, 14]], [0, [0, 4, 7, 11]], [2, [0, 3, 7, 10]], [7, [0, 5, 7, 14]]],
    ];
    const [root, ch] = PROG[m.mood % 4][bar % 4];
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500 + m.intensity * 1400;
    const pad = c.createGain(); pad.gain.setValueAtTime(0.0001, t); pad.gain.linearRampToValueAtTime(0.05, t + 1.4); pad.gain.setValueAtTime(0.05, t + BAR - 0.8); pad.gain.linearRampToValueAtTime(0.0001, t + BAR + 1.6);
    lp.connect(pad); pad.connect(this.bus.music); pad.connect(this.reverb);
    ch.forEach((iv, i) => { const o = c.createOscillator(); o.type = i % 2 ? 'sine' : 'triangle'; o.frequency.value = mtof(62 + root - (root > 6 ? 12 : 0) + iv); o.detune.value = (i - 1.5) * 2.5; const g = c.createGain(); g.gain.value = 0.55; o.connect(g); g.connect(lp); o.start(t); o.stop(t + BAR + 1.7); });
    // Basse : une note par mesure, qui s'éteint avant la suivante.
    const bo = c.createOscillator(), bg = c.createGain(); bo.type = 'sine'; bo.frequency.value = mtof(38 + root + (root < 4 ? 12 : 0));
    bg.gain.setValueAtTime(0.0001, t); bg.gain.linearRampToValueAtTime(0.16, t + 0.25); bg.gain.exponentialRampToValueAtTime(0.0001, t + 3.6); bo.connect(bg); bg.connect(this.bus.music); bo.start(t); bo.stop(t + 3.7);
    // Mélodie : peu de notes, tirées de l'accord et de la gamme pentatonique.
    const slots = 8, prob = 0.16 + m.intensity * 0.3 + (bar % 4 === 3 ? 0.12 : 0);
    const pool = [0, 2, 4, 7, 9, 12, 14, 16];
    for (let s = 0; s < slots; s++) {
      if (Math.random() > prob) continue;
      const st = t + s * (BAR / slots) + (Math.random() * 0.02), f = mtof(74 + pool[Math.floor(Math.random() * pool.length)]);
      const o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o2.type = 'triangle'; o.frequency.value = f; o2.frequency.value = f * 2;
      const g2 = c.createGain(); g2.gain.value = 0.18; o2.connect(g2); g2.connect(g); o.connect(g);
      g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(0.07, st + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, st + 1.6);
      g.connect(this.bus.music); g.connect(this.delay); o.start(st); o2.start(st); o.stop(st + 1.7); o2.stop(st + 1.7);
    }
    // Pulsation douce quand le joueur enchaîne (intensité haute).
    if (m.intensity > 0.45) for (let s = 0; s < 16; s++) {
      const st = t + s * (BAR / 16), f = mtof(62 + root - (root > 6 ? 12 : 0) + ch[s % ch.length] + (s % 8 > 3 ? 12 : 0));
      const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(0.028 * m.intensity, st + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, st + 0.26); o.connect(g); g.connect(this.bus.music); g.connect(this.delay); o.start(st); o.stop(st + 0.3);
    }
  }

  // Voix : synthèse vocale du navigateur (volume « voix »), sinon sous-titres seuls.
  speak(text, who) {
    this.blip();
    if (!('speechSynthesis' in window) || this.vol.voice <= 0.01) return;
    try {
      const sy = window.speechSynthesis; sy.cancel();
      const u = new SpeechSynthesisUtterance(text); u.lang = 'fr-FR'; u.volume = clamp(this.vol.voice, 0, 1);
      u.rate = who === 'LUMEN' ? 1.02 : 0.9; u.pitch = who === 'LUMEN' ? 1.2 : 0.55;
      const v = sy.getVoices().find(v => /^fr/i.test(v.lang)); if (v) u.voice = v;
      sy.speak(u);
    } catch (e) { /* sous-titres seuls */ }
  }
  hush() { try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) { } }
}
