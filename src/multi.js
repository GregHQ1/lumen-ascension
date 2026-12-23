// Multijoueur : un salon par code, trois façons de jouer, les autres joueurs visibles en avatar.
//
// Course : jusqu'au Phare d'un archipel tiré au hasard. Pas d'hôte : chaque navigateur annonce son état (pseudo, points, position,
// temps d'arrivée) aux autres. Le temps est mesuré chez chacun entre son départ et son arrivée, donc le classement ne dépend pas du
// délai du réseau. La partie solo est mise de côté pendant la manche et retrouvée telle quelle ensuite.
//
// Duel : même archipel pour tous, un temps imparti. Chacun a des points de vie : un coup reçu en retire, une énigme résolue en rend.
// Celui qui frappe l'annonce à celui qu'il vise, qui tient sa propre vie, vérifie la distance et la cadence, et l'annonce à tous.
// Au terme du temps, le plus de points de vie l'emporte.
//
// Histoire à plusieurs (coopération) : celui qui la lance est l'hôte, sa partie devient celle du groupe. Flux, outils, améliorations,
// gadgets, paliers, Gardiens vaincus, Phare et archipel sont communs et tenus par l'hôte, qui les annonce chaque seconde et à chaque
// changement. Un invité demande (vente, achat, Phare, Passage) et l'hôte décide. Sentinelles et Gardiens sont les mêmes pour tous :
// l'hôte les anime et annonce leur état plusieurs fois par seconde, les invités les montrent et lui annoncent leurs coups. Sac,
// bouclier, boosts et cristaux restent à chacun. La partie solo d'un invité est mise de côté et retrouvée telle quelle.
//
// Mouvements : chacun envoie sa position quinze fois par seconde sur un canal sans attente (un paquet perdu n'est pas renvoyé, le
// suivant le remplace), avec l'heure de l'envoi et son dernier geste. Les avatars sont montrés un dixième de seconde en arrière, entre
// deux positions reçues : le mouvement reste continu même quand les paquets arrivent par à-coups. Tout ce qui vient du réseau est borné.
import * as THREE from 'three';
import { models, spawn, spawnAnimated } from './assets.js';
import { Mesh, LocalMesh, netSupport, selfTest } from './net.js';
import { clamp, damp, fmt, FLUX, TOOLS, UPGRADES, GADGETS, PERKS, DEFIS, BEACON, DUEL } from './data.js';
import { enigme } from './enigmes.js';
import { lightColumn } from './fx.js';
import { dclone } from './detail.js';

// Avatar des autres joueurs : il garde les couleurs du modèle (peau, cuir, métal). Seuls sa capuche et ses vêtements prennent la couleur du joueur.
const CLOTH = /Brown|White/, GLOW = 0.07;

const $ = id => document.getElementById(id);
const PKEY = 'lumen-ascension.multi.v1', POINTS = [10, 6, 4, 3, 2, 1], LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ', TINTS = [0x7fe9ff, 0xffc266, 0xff9ab8, 0x8dffc4, 0xc19bff, 0xffffff, 0xff8f7a, 0xd8ff7a];
const RATE = 1 / 15, LAG = 120; // envoi des positions (s) ; retard d'affichage des avatars (ms)
// Gestes montrés sur les avatars : clip et durée. 1 coup d'outil, 2 ruée, 3 onde de choc, 5 coup reçu, 6 coup paré, 7 hors jeu, 8 énigme résolue (4, le grappin, n'a pas de clip).
const GEST = { 1: ['Sword_Slash', 0.42], 2: ['Roll', 0.5], 3: ['Punch_Right', 0.5], 5: ['HitRecieve', 0.45], 6: ['HitRecieve_2', 0.4], 7: ['Death', 0.9], 8: ['Wave', 1.1] };
const clock = ms => { const s = Math.floor(ms / 1000); return Math.floor(s / 60) + ' min ' + String(s % 60).padStart(2, '0') + ',' + Math.floor(ms % 1000 / 100); };
const mmss = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const cleanName = n => String(n == null ? '' : n).replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 12);
const cleanCode = c => String(c || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
const num = (v, d = 0) => (typeof v === 'number' && isFinite(v) ? v : d);
const int = (v, lo, hi) => clamp(Math.floor(num(v, lo)), lo, hi);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const UPS = ['sac', 'aimant', 'bottes', 'dash', 'forge'], GADS = ['drone', 'onde', 'grappin', 'relais'], BOSS_IDS = ['C', 'F', 'I', 'S'], PERK_IDS = Object.keys(PERKS);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export function setupMulti(c) {
  const { game, world, save, ui, player, audio, scene, camera } = c;
  const params = new URLSearchParams(location.search), local = params.has('local'), relays = params.get('relais');
  const me = { name: '', pts: 0 }; try { const o = JSON.parse(save.get(PKEY) || '{}'); me.name = cleanName(o.name); me.pts = Math.max(0, Math.floor(num(o.pts))); } catch (e) { }
  const persist = () => save.set(PKEY, JSON.stringify(me));
  // seen : la plus haute manche annoncée par les autres. Elle sert à numéroter la suivante, sans toucher à la manche en cours ici.
  const M = { mode: 'off', kind: 'race', code: '', mesh: null, players: new Map(), round: 0, seen: 0, seed: 0, t0: 0, dur: 0, countAt: 0, shown: -1, endAt: 0, resAt: 0, fin: null, frozen: false, sendT: 0, seq: 0, hudT: 0, solo: null, status: null, delay: 5000, last: null, roster: new Map(), coop: null, duel: null, want: '' };
  const racingNow = () => M.mode === 'count' || M.mode === 'race' || M.mode === 'done';
  const coopNow = () => M.mode === 'coop';
  const duelNow = () => racingNow() && M.kind === 'duel';
  const tmp = new THREE.Vector3();

  // ---------- Joueurs distants ----------
  // buf : dernières positions reçues, datées à notre horloge. x, y, z, yaw : position montrée. fl : 1 en l'air, 2 en état d'être visé,
  // 4 en pause, 8 protégé (énigme, retour en jeu), 16 hors jeu. gN : dernier geste vu. life : points de vie annoncés (duel).
  function addPlayer(id) { let p = M.players.get(id); if (!p) { p = { id, name: 'Joueur', pts: 0, st: 'lobby', ch: '', r: 0, fin: null, has: false, buf: [], q: 0, off: 0, at: 0, x: 0, y: 0, z: 0, yaw: 0, sp: 0, fl: 0, gN: -1, life: DUEL.life, av: null, label: null, ent: null, tg: null, note: '' }; M.players.set(id, p); } return p; }
  function removePlayer(id) { const p = M.players.get(id); if (!p) return; dropAvatar(p); M.players.delete(id); if (racingNow() || coopNow() || M.mode === 'results') ui.toast(p.name + ' a quitté le salon', 'warn'); }
  const inRace = st => st === 'count' || st === 'race' || st === 'done';
  // En course en ce moment (on attend leur arrivée) ; le classement, lui, garde tous ceux qui ont pris le départ de la manche.
  const racers = () => Array.from(M.players.values()).filter(p => p.r === M.round && inRace(p.st));
  // Compagnons : les joueurs de la même histoire commune.
  const mates = () => M.coop ? Array.from(M.players.values()).filter(p => p.st === 'coop' && p.ch === M.coop.host) : [];
  const shown = p => coopNow() ? p.st === 'coop' && p.ch === M.coop.host : racingNow() && inRace(p.st) && p.r === M.round;
  // Chez l'hôte d'une histoire : où sont les compagnons, pour les sentinelles et les Gardiens (voir Game.party).
  const tg = [];
  function others() { tg.length = 0; const now = performance.now(); for (const p of M.players.values()) { if (!p.has || !shown(p)) continue; const o = p.tg || (p.tg = { id: p.id }); o.x = p.x; o.y = p.y; o.z = p.z; o.ok = !!(p.fl & 2) && now - p.at < 3000; tg.push(o); } return tg; }
  function avatar(p) {
    if (p.av) return p.av; const f = spawnAnimated('hooded_adventurer', 1.85, 'Idle'), ids = Array.from(M.players.keys()).sort(), tint = new THREE.Color(TINTS[ids.indexOf(p.id) % TINTS.length]);
    f.mats = []; f.group.traverse(o => { if (o.isMesh) { o.material = dclone(o.material); const mt = o.material; if (CLOTH.test(mt.name)) mt.color.lerp(tint, 0.62); mt.emissive = tint; mt.emissiveIntensity = GLOW; o.castShadow = true; f.mats.push(mt); } });
    const A = models.hooded_adventurer.animations; f.clip = n => A.find(a => a.name.endsWith('|' + n));
    f.idle = f.mixer.clipAction(f.clip('Idle') || A[0]); f.run = f.mixer.clipAction(f.clip('Run') || A[0]); f.run.play(); f.run.setEffectiveWeight(0); f.w = 0; f.acts = {}; f.one = null; f.oneT = 0; f.g = 0; f.hold = false; f.tint = tint; f.flash = 0; scene.add(f.group);
    p.label = ui.makeLabel(); p.note = ''; ui.setLabel(p.label, { name: p.name, desc: '', owned: true, plain: true }, 0); p.av = f;
    // Duel : l'avatar se vise et se frappe comme un cristal. Sa vie est tenue chez son joueur.
    if (duelNow()) { p.ent = { pvp: p.id, type: 'pvp', def: { name: p.name, hp: DUEL.life, shards: 0, tier: 1, color: tint.getHex(), respawn: 1e9 }, g: f.group, mat: f.mats[0], h: 1.85, hp: DUEL.life, alive: false, respawn: 0, shake: 0, flash: 0, grow: 1, given: 0, hits: 0, cyl: { off: true }, center: new THREE.Vector3(), rad: 0.85 }; game.crystals.push(p.ent); }
    return f;
  }
  function dropAvatar(p) {
    if (p.ent) { const i = game.crystals.indexOf(p.ent); if (i >= 0) game.crystals.splice(i, 1); if (game.target === p.ent) game.target = null; p.ent = null; }
    if (p.av) { scene.remove(p.av.group); p.av.group.traverse(o => { if (o.isMesh) o.material.dispose(); if (o.isSkinnedMesh && o.skeleton) o.skeleton.dispose(); }); p.av = null; } if (p.label) { p.label.remove(); p.label = null; } p.has = false; p.buf.length = 0; p.gN = -1;
  }
  const dropAvatars = () => { for (const p of M.players.values()) dropAvatar(p); };
  // Un geste d'un autre joueur : son avatar le joue, avec un éclat ou un anneau là où il se tient.
  function gesture(p, k) {
    const f = p.av; if (!f || !f.group.visible) return; const G = GEST[k], d = Math.hypot(p.x - player.pos.x, p.y - player.pos.y, p.z - player.pos.z); if (d > 90) return;
    if (G) {
      let a = f.acts[G[0]]; if (!a) { const cl = f.clip(G[0]); if (cl) { a = f.acts[G[0]] = f.mixer.clipAction(cl); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } }
      if (a) { if (f.one && f.one !== a) f.one.stop(); a.reset(); a.timeScale = a.getClip().duration / G[1]; a.setEffectiveWeight(f.one === a ? f.g : 0); a.play(); f.one = a; f.oneT = G[1]; f.hold = k === 7; }
    }
    const P = game.particles, col = f.tint.getHex(), fx = p.x - Math.sin(p.yaw) * 1.1, fz = p.z - Math.cos(p.yaw) * 1.1, near = d < 28;
    if (k === 1) { P.emit(tmp.set(fx, p.y + 1.15, fz), { n: 5, color: col, speed: 3, life: 0.28, size: 0.13, gravity: 4 }); if (near) audio.whoosh({ dur: 0.18, f0: 500, f1: 2200, vol: 0.05 }); }
    else if (k === 2) P.emit(tmp.set(p.x, p.y + 0.3, p.z), { n: 14, color: 0xffffff, speed: 3, life: 0.4, size: 0.15, gravity: 1 });
    else if (k === 3) { game.rings.spawn(tmp.set(p.x, p.y + 0.15, p.z), { color: 0xc19bff, r1: 9, dur: 0.55 }); if (near) audio.thump(0.3, 70, 0.3); }
    else if (k === 4) P.emit(tmp.set(p.x, p.y + 1.2, p.z), { n: 16, color: 0xffd98a, speed: 4, life: 0.5, size: 0.18, gravity: 0 });
    else if (k === 5) { P.emit(tmp.set(p.x, p.y + 1.2, p.z), { n: 22, color: 0xff7aa8, speed: 5, life: 0.5, size: 0.19, gravity: 6 }); f.flash = 1; if (near) audio.play('impact', { vol: 0.3, rate: 0.9 }); }
    else if (k === 6) game.rings.spawn(tmp.set(p.x, p.y + 0.15, p.z), { color: 0x7fe9ff, r1: 3.2, dur: 0.4 });
    else if (k === 7) { P.emit(tmp.set(p.x, p.y + 1, p.z), { n: 60, color: col, speed: 8, up: 4, life: 0.9, size: 0.24, gravity: 10 }); if (near) audio.play('downed', { vol: 0.4 }); }
    else if (k === 8) P.emit(tmp.set(p.x, p.y + 1.6, p.z), { n: 24, color: 0xffe9a8, speed: 2, up: 4, life: 0.9, size: 0.18, gravity: 2 });
  }
  // Position montrée : celle d'il y a LAG millisecondes, entre les deux positions reçues qui l'encadrent. Sans nouvelle, on prolonge
  // un quart de seconde à la dernière vitesse connue, puis l'avatar attend.
  function place(p, now, dt) {
    const b = p.buf, rt = now - LAG; let i = b.length - 1; while (i > 0 && b[i].t > rt) i--;
    const a = b[i], n = b[i + 1]; let x, y, z, w, v = 0;
    if (n) { const span = Math.max(1, n.t - a.t), u = clamp((rt - a.t) / span, 0, 1); x = a.x + (n.x - a.x) * u; y = a.y + (n.y - a.y) * u; z = a.z + (n.z - a.z) * u; w = a.w + wrap(n.w - a.w) * u; v = Math.hypot(n.x - a.x, n.z - a.z) / span * 1000; }
    else { const o = b[i - 1], e = clamp((rt - a.t) / 1000, 0, 0.25), k = o && rt - a.t < 400 ? e / Math.max(0.02, (a.t - o.t) / 1000) : 0; x = a.x + (o ? (a.x - o.x) * k : 0); y = a.y + (o ? (a.y - o.y) * k : 0); z = a.z + (o ? (a.z - o.z) * k : 0); w = a.w; v = o && rt - a.t < 400 ? Math.hypot(a.x - o.x, a.z - o.z) / Math.max(0.02, (a.t - o.t) / 1000) : 0; }
    if (i > 2) b.splice(0, i - 2);
    if (p.fresh || Math.hypot(x - p.x, y - p.y, z - p.z) > 25) { p.x = x; p.y = y; p.z = z; p.yaw = w; p.fresh = false; }
    else { p.x = damp(p.x, x, 28, dt); p.y = damp(p.y, y, 28, dt); p.z = damp(p.z, z, 28, dt); p.yaw += wrap(w - p.yaw) * Math.min(1, dt * 18); }
    p.sp = damp(p.sp, v, 10, dt);
  }

  // ---------- Messages ----------
  const hello = to => { if (M.mesh) M.mesh.send({ t: 'hi', n: me.name, pts: me.pts, st: M.mode, ch: M.coop ? M.coop.host : '', r: M.round, fin: M.fin }, to); };
  function recv(id, m) {
    if (!m || typeof m !== 'object') return; const p = addPlayer(id);
    if (m.t === 'p') { onPos(p, m); return; }
    if (m.t === 'hi') {
      p.name = cleanName(m.n) || 'Joueur'; p.pts = Math.max(0, Math.floor(num(m.pts))); p.st = String(m.st || 'lobby').slice(0, 8); p.ch = String(m.ch || '').slice(0, 80); p.r = num(m.r) | 0;
      if (p.r > M.seen && p.r < 1e6) M.seen = p.r; // un nouveau venu apprend le numéro de la manche en cours, pour numéroter la suivante
      if (p.r === M.round && inRace(p.st)) M.roster.set(id, p);
      if (!shown(p)) { p.has = false; p.buf.length = 0; }
      if (typeof m.fin === 'number' && p.r === M.round && p.fin === null) { if (M.kind === 'duel') { if (p.st === 'done' || p.st === 'results') p.fin = int(m.fin, 0, DUEL.max); } else noteFin(p, m.fin); }
      if (p.ent) p.ent.def.name = p.name; if (p.label) { p.note = ''; ui.setLabel(p.label, { name: p.name, desc: '', owned: true, plain: true }, 0); } renderRoom();
    } else if (m.t === 'go') onGo(m);
    else if (m.t === 'fin') { if ((num(m.r) | 0) === M.round && p.fin === null && M.kind === 'race') noteFin(p, m.ms); }
    else if (m.t === 'dh') duelHit(p);
    else if (m.t === 'dk') { if (duelNow() && M.mode === 'race' && M.duel && M.duel.out <= 0) { const now = performance.now(), D = M.duel; if (now - (D.koAt.get(id) || 0) > 3000) { D.koAt.set(id, now); addLife(DUEL.ko); ui.toast(`${p.name} est hors jeu : +${DUEL.ko} points de vie`, 'gold'); audio.chord([0, 7, 12], { vol: 0.1, base: 62 }); } } }
    else if (m.t === 'dfin') { if ((num(m.r) | 0) === M.round && M.kind === 'duel' && p.fin === null) p.fin = int(m.v, 0, DUEL.max); }
    else coopMsg(id, p, m);
  }
  // Position d'un autre joueur. q : numéro d'envoi, un paquet arrivé après un plus récent est ignoré. c : heure d'envoi à son horloge ;
  // le plus petit écart vu avec la nôtre sert de référence, si bien qu'un paquet retardé est daté de son envoi, pas de son arrivée.
  function onPos(p, m) {
    if (!shown(p)) return; const now = performance.now(), q = num(m.q) | 0, ct = num(m.c, now);
    if (p.has && q <= p.q && p.q - q < 2000) return; p.q = q; p.at = now;
    const off = now - ct; if (!p.has || off < p.off || off - p.off > 4000) p.off = off; else p.off += 0.4; // la référence remonte lentement : les horloges dérivent
    const t = Math.min(now, ct + p.off), last = p.buf[p.buf.length - 1], s = { t, x: clamp(num(m.x), -2000, 2000), y: clamp(num(m.y), -200, 2000), z: clamp(num(m.z), -2000, 2000), w: num(m.w) };
    if (last && s.t <= last.t) s.t = last.t + 1; p.buf.push(s); if (p.buf.length > 24) p.buf.shift();
    p.fl = num(m.f) | 0; if (M.kind === 'duel') p.life = int(m.l, 0, DUEL.max);
    const g = Array.isArray(m.g) ? m.g : null, gn = g ? num(g[1]) | 0 : -1;
    if (!p.has) { p.has = true; p.fresh = true; p.gN = gn; } else if (g && gn !== p.gN) { p.gN = gn; gesture(p, num(g[0]) | 0); }
  }
  function sendPos() {
    const p = player.pos, D = M.duel, on = c.state() === 'play';
    const f = (player.grounded ? 0 : 1) | (on && game.rescue <= 0 ? 2 : 0) | (on ? 0 : 4) | (D && (D.safeT > 0 || shielded()) ? 8 : 0) | (D && D.out > 0 ? 16 : 0);
    const m = { t: 'p', q: M.seq = (M.seq + 1) % 1e9, c: Math.round(performance.now()), x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), w: +player.yaw.toFixed(2), f, g: [game.actK, game.actN] };
    if (D) m.l = Math.round(D.life); M.mesh.send(m, undefined, true);
  }
  function noteFin(p, ms) { ms = num(ms, -1); if (ms < 1000 || !racingNow() || M.kind !== 'race') return; p.fin = Math.round(ms); p.r = M.round; ui.toast(p.name + ' est au Phare : ' + clock(p.fin), 'gold'); audio.chord([0, 7], { vol: 0.08, base: 67 }); firstFin(); }
  function firstFin() { if (M.endAt || M.kind !== 'race') return; M.endAt = performance.now() + 45000; if (M.fin === null) ui.toast('Fin de la course dans 45 secondes', 'warn'); }

  // ---------- Salon ----------
  function open(code) {
    $('lb-name').value = me.name; if (code) $('lb-code').value = cleanCode(code); $('lb-err').textContent = local ? '' : netSupport();
    $('lb-join').classList.toggle('hidden', M.mode !== 'off'); $('lb-room').classList.toggle('hidden', M.mode === 'off'); ui.screen('lobby'); if (M.mode !== 'off') renderRoom();
  }
  async function join(code) {
    code = cleanCode(code); const err = local ? '' : netSupport(); if (M.mode !== 'off' || M.joining) return;
    if (code.length !== 4) { $('lb-err').textContent = 'Le code d\u2019un salon fait quatre lettres.'; return; } if (err) { $('lb-err').textContent = err; return; }
    me.name = cleanName($('lb-name').value) || 'Lumen ' + (10 + Math.floor(Math.random() * 90)); $('lb-name').value = me.name; persist(); $('lb-err').textContent = 'Ouverture du salon…'; M.joining = true;
    const cb = { onPeer: id => { addPlayer(id); hello(id); renderRoom(); if (M.mode === 'lobby') audio.chord([0, 4], { vol: 0.08, base: 67 }); }, onLeave: id => { const gone = coopNow() && !M.coop.isHost && id === M.coop.host; removePlayer(id); if (gone) hostGone('L\u2019hôte a quitté le salon : l\u2019histoire commune s\u2019arrête.'); renderRoom(); }, onMsg: recv, onStatus: s => { M.status = s; renderStatus(); } };
    const mesh = local ? new LocalMesh(code, cb) : new Mesh(code, cb, relays ? { relays: relays.split(',') } : {});
    try { await mesh.start(); } catch (e) { M.joining = false; $('lb-err').textContent = 'Le salon n\u2019a pas pu s\u2019ouvrir : ' + (e && e.message ? e.message : e); try { mesh.stop(); } catch (x) { } return; }
    M.joining = false; M.mesh = mesh; M.code = code; M.mode = 'lobby'; M.round = 0; M.seen = 0; M.fin = null; M.players.clear(); $('lb-err').textContent = ''; open();
  }
  function leave() { if (coopNow()) exitCoop(); if (racingNow() || M.mode === 'results') exitRace(); if (M.mesh) M.mesh.stop(); M.mesh = null; dropAvatars(); M.players.clear(); M.mode = 'off'; M.status = null; open(); }
  // Hors d'une adresse web (fichier ouvert depuis le disque), un lien ne servirait qu'à cette machine : on ne donne que le code.
  const web = /^https?:$/.test(location.protocol), link = () => web ? location.origin + location.pathname + '?salon=' + M.code : M.code;
  function renderRoom() {
    if (M.mode === 'off') return; $('lb-shown').textContent = M.code; $('lb-link').textContent = web ? link() : ''; $('lb-copy').textContent = web ? 'Copier le lien' : 'Copier le code';
    const list = $('lb-list'); list.textContent = ''; const row = (name, pts, st, mine) => { const r = el('div', 'prow' + (mine ? ' me' : '')); r.appendChild(el('b', '', name + (mine ? ' (vous)' : ''))); r.appendChild(el('span', '', st)); r.appendChild(el('i', '', pts + ' pt' + (pts > 1 ? 's' : ''))); list.appendChild(r); };
    const stTxt = st => st === 'race' || st === 'count' ? 'en manche' : st === 'done' ? 'manche finie' : st === 'results' ? 'classement' : st === 'coop' ? 'dans l\u2019histoire' : 'au salon';
    row(me.name, me.pts, stTxt(M.mode), true); for (const p of M.players.values()) row(p.name, p.pts, stTxt(p.st), false);
    const host = Array.from(M.players.values()).find(p => p.st === 'coop' && p.ch === p.id), cb = $('lb-coop'); cb.dataset.host = host ? host.id : '';
    cb.firstChild.textContent = host ? 'Rejoindre l\u2019histoire de ' + host.name : 'Jouer l\u2019histoire ensemble'; cb.lastChild.textContent = host ? 'sa partie est celle du groupe, la vôtre vous attend' : 'votre partie devient celle du groupe';
    const busy = Array.from(M.players.values()).some(p => inRace(p.st)), b = $('lb-start'), d = $('lb-duel'), alone = !M.players.size;
    b.disabled = busy; b.firstChild.textContent = busy ? 'Manche en cours : vous partirez à la suivante' : alone ? 'Lancer la course (seul, sans points)' : 'Lancer la course';
    d.disabled = busy; d.firstChild.textContent = alone ? 'Lancer un duel (seul, pour essayer)' : 'Lancer un duel'; renderStatus();
  }
  function renderStatus() {
    const s = M.status, o = $('lb-status'); if (!s || M.mode === 'off') { o.textContent = ''; return; }
    let t = local ? s.note : s.relays ? `Relais joints : ${s.relays} sur ${s.total}.` : s.dead >= s.total ? 'Aucun relais n\u2019accepte la connexion.' : 'Connexion aux relais…';
    if (!local) { t += s.peers ? ` ${s.peers} joueur${s.peers > 1 ? 's' : ''} relié${s.peers > 1 ? 's' : ''}.` : s.relays ? ' En attente d\u2019autres joueurs : donnez-leur le code ou le lien.' : ''; if (s.pending) t += ' Liaison en cours…'; if (s.note) t += ' ' + s.note; }
    o.textContent = t;
  }

  // ---------- Course et duel ----------
  function launch(kind) {
    if (M.mode !== 'lobby' && M.mode !== 'results') return; if (Array.from(M.players.values()).some(p => inRace(p.st))) return;
    const m = { t: 'go', r: Math.max(M.round, M.seen) + 1, seed: 1 + Math.floor(Math.random() * 0x7ffffffe), in: M.delay }; if (kind === 'duel') { m.k = 'duel'; m.dur = M.duelDur || DUEL.dur; } M.mesh.send(m); onGo(m);
  }
  function onGo(m) {
    const r = num(m.r) | 0, seed = num(m.seed) >>> 0; if (r < 1 || !seed || M.mode === 'off' || coopNow()) return; // une histoire commune en cours n'est pas interrompue par une manche
    if (r === M.round && M.mode === 'count') { if (seed >= M.seed) return; } // deux départs lancés en même temps : la plus petite graine l'emporte partout
    else if (r <= M.round) return;
    const duel = m.k === 'duel'; dropAvatars(); game.clearSpots('duel');
    M.round = r; M.seen = Math.max(M.seen, r); M.seed = seed; M.kind = duel ? 'duel' : 'race'; M.dur = clamp(num(m.dur, DUEL.dur), 20, 900) * 1000; M.fin = null; M.endAt = 0; M.resAt = 0; M.shown = -1; M.duel = null; game.life = null; M.roster.clear(); for (const p of M.players.values()) { p.fin = null; p.has = false; p.buf.length = 0; p.life = DUEL.life; }
    if (!M.solo) { game.flushSale(); M.solo = save.data; save.locked = true; }
    const S = save.fresh(); S.tool = 2; S.phare = true; S.up.bottes = 1; S.up.dash = 1; S.perk.rappel = 1; save.data = S;
    if (ui.modal) ui.closeModal(); c.enter(c.worldSpec(2, seed, true));
    toStart(duel ? 5.5 : 1.7); if (duel) startDuel();
    document.body.classList.add('racing'); document.body.classList.toggle('duel', duel); M.mode = 'count'; M.frozen = true; M.countAt = performance.now() + clamp(num(m.in, 5000), 300, 10000); game.raceTxt = 'Départ imminent'; game.syncHud(); hello(); renderHud();
    ui.chapter('', (duel ? 'DUEL — MANCHE ' : 'MANCHE ') + r, duel ? `${Math.round(M.dur / 1000)} secondes : gardez le plus de points de vie, les stèles en rendent` : world.spec.name + ' — le premier au Phare l\u2019emporte');
  }
  // Chacun à sa place sur un cercle autour du point de départ, selon son rang dans le salon.
  function toStart(k) {
    const ids = [M.mesh.id].concat(Array.from(M.players.keys())).sort(), n = ids.length, a = ids.indexOf(M.mesh.id) / n * 6.283, sp = world.anchors.spawn, r = n > 1 ? k : 0;
    player.teleport(tmp.set(sp.x + Math.cos(a) * r, 0.05, sp.z + Math.sin(a) * r), 0); player.pitch = 0.12;
  }
  function finish() {
    if (M.mode !== 'race' || M.kind !== 'race') return; M.fin = Math.round(performance.now() - M.t0); M.mode = 'done'; M.mesh.send({ t: 'fin', r: M.round, ms: M.fin }); hello(); firstFin();
    const place = 1 + racers().filter(p => p.fin !== null && p.fin < M.fin).length; ui.chapter('✦', 'ARRIVÉE', (place === 1 ? 'Premier au Phare' : place + 'e au Phare') + ' — ' + clock(M.fin));
    audio.play('level_up', { vol: 0.7 }); audio.chord([0, 4, 7, 12, 16], { vol: 0.16, dur: 3, stagger: 0.1, base: 55 }); game.trauma = 0.6; ui.flash('#fff6dd', 0.5); game.raceTxt = 'Arrivé en ' + clock(M.fin); game.syncHud();
  }
  function results() {
    const duel = M.kind === 'duel', rows = [{ id: M.mesh.id, name: me.name, fin: M.fin, me: true }].concat(Array.from(M.roster.values()).map(p => ({ id: p.id, name: p.name, fin: p.fin !== null ? p.fin : duel ? Math.round(p.life) : null })));
    // Course : le temps le plus court. Duel : le plus de points de vie (pour qui n'a pas annoncé son total, le dernier connu).
    if (duel) rows.sort((a, b) => b.fin - a.fin || (a.id < b.id ? -1 : 1));
    else rows.sort((a, b) => (a.fin === null) - (b.fin === null) || (a.fin === null ? 0 : a.fin - b.fin) || (a.id < b.id ? -1 : 1));
    const scored = rows.length > 1; rows.forEach((r, i) => { r.gain = scored && r.fin !== null ? (POINTS[i] || 1) : 0; });
    const mine = rows.find(r => r.me); me.pts += mine.gain; persist(); M.last = rows; M.mode = 'results'; M.frozen = false; hello();
    const list = $('rs-list'); list.textContent = ''; $('rs-title').textContent = duel ? 'Fin du duel' : 'Classement de la manche';
    rows.forEach((r, i) => { const d = el('div', 'prow' + (r.me ? ' me' : '')); d.appendChild(el('em', '', r.fin === null ? '—' : String(i + 1))); d.appendChild(el('b', '', r.name + (r.me ? ' (vous)' : ''))); d.appendChild(el('span', '', duel ? r.fin + ' points de vie' : r.fin === null ? 'pas arrivé' : clock(r.fin))); d.appendChild(el('i', '', r.gain ? '+' + r.gain + ' pts' : '0 pt')); list.appendChild(d); });
    $('rs-note').textContent = scored ? `Vous avez ${me.pts} point${me.pts > 1 ? 's' : ''}. Ils sont gardés pour la manche suivante.` : (duel ? 'Duel en solitaire' : 'Course en solitaire') + ' : pas de points. Invitez un autre joueur avec le code ' + M.code + '.';
    audio.chord([0, 5, 9, 12], { vol: 0.12, dur: 2 }); ui.openModal('results');
  }
  // Retour au salon : la partie solo reprend sa place, telle qu'elle était.
  function exitRace() {
    document.body.classList.remove('racing', 'duel'); $('count').classList.remove('on'); dropAvatars(); game.clearSpots('duel'); M.frozen = false; M.duel = null; game.life = null; game.raceTxt = '';
    if (M.solo) { save.data = M.solo; M.solo = null; save.locked = false; }
    c.toTitle(); if (ui.modal) ui.closeModal(); c.ensureWorld(c.specOf(save.data)); game.resync(); M.mode = M.mesh ? 'lobby' : 'off'; M.fin = null; hello();
  }
  function back() { if (M.mode === 'off') return; exitRace(); open(); }
  game.onIsland = isl => { if (isl.id === 'S') finish(); };

  // ---------- Duel ----------
  // Protégé : pendant une énigme (quinze secondes au plus), et quelques secondes au retour en jeu.
  const shielded = () => { const D = M.duel; return !!D && D.riddleT > 0 && ui.modal === 'stele'; };
  function startDuel() {
    M.duel = { life: DUEL.life, solved: 0, safeT: 0, out: 0, by: '', byT: 0, last: new Map(), koAt: new Map(), riddleT: 0 }; game.life = { v: DUEL.life, max: DUEL.life };
    // Stèles à énigme : trois sur l'île de départ, une sur chacune des premières îles.
    const pts = []; for (const id of ['H', 'A', 'C', 'B', 'D', 'E']) for (const v of (world.sites && world.sites[id]) || []) pts.push(v);
    pts.slice(0, 8).forEach((v, i) => {
      const g = new THREE.Group(), ob = spawn('obelisk', 3.1), halo = lightColumn(0.85, 10, 0x8dffc4, 0.55); halo.traverse(o => { o.userData.own = true; }); halo.position.y = 0.2; g.add(ob, halo); g.position.copy(v); scene.add(g);
      const cyl = { x: v.x, z: v.z, r: 0.75, y0: v.y, y1: v.y + 3 }; world.cyls.push(cyl);
      game.addSpot({ kind: 'duel', cyl, id: i, pos: v.clone(), range: 3.8, name: 'Stèle', label: 'Répondre à la stèle : des points de vie à gagner', g, halo, open: duelRiddle });
    });
  }
  function duelRiddle(sp) {
    const D = M.duel; if (!D || M.mode !== 'race' || D.out > 0) return; const lv = clamp(1 + Math.floor(D.solved / 2), 1, 3), gain = DUEL.heal[lv - 1]; D.riddleT = 15;
    game.openRiddle({ title: 'Stèle de duel', once: true, hint: `Juste : +${gain} points de vie. Faux : −${DUEL.miss}. Personne ne peut vous frapper pendant 15 secondes.`, make: () => enigme(lv),
      win: () => { D.solved++; D.riddleT = 0; addLife(gain); sp.lock = DUEL.steleCd; return `Juste : +${gain} points de vie.`; }, lose: () => { D.riddleT = 0; addLife(-DUEL.miss); sp.lock = DUEL.steleMiss; } });
  }
  function addLife(d) {
    const D = M.duel; if (!D) return; D.life = clamp(D.life + d, 0, DUEL.max); game.life.v = D.life; game.life.max = Math.max(DUEL.life, D.life); game.syncHud(); ui.bump('life'); M.hudT = 0;
    if (D.life <= 0 && D.out <= 0 && M.mode === 'race') { // hors jeu : quelques secondes d'attente, puis retour au départ avec une petite réserve
      D.out = DUEL.out; M.frozen = true; game.act(7); if (ui.modal) ui.closeModal(); ui.flash('#ff5a7a', 0.6); audio.play('downed', { vol: 0.7 }); ui.chapter('', 'HORS JEU', `Retour dans ${DUEL.out} secondes avec ${DUEL.back} points de vie`);
      if (D.by && performance.now() - D.byT < 6000 && M.players.has(D.by)) M.mesh.send({ t: 'dk' }, D.by); D.by = '';
    }
  }
  // Un autre joueur annonce qu'il m'a frappé. Je tiens ma vie : le coup compte s'il est près de moi, pas plus de quatre fois par
  // seconde, et hors des moments où je suis protégé.
  function duelHit(p) {
    const D = M.duel, now = performance.now(); if (!D || !duelNow() || M.mode !== 'race' || D.out > 0 || D.safeT > 0 || shielded() || !p.has || !shown(p)) return;
    if (now - (D.last.get(p.id) || 0) < 250) return; D.last.set(p.id, now);
    const dx = player.pos.x - p.x, dz = player.pos.z - p.z; if (Math.hypot(dx, dz) > 9 || Math.abs(player.pos.y - p.y) > 5) return;
    if (!game.hurt(dx, dz, 1, true)) return; D.by = p.id; D.byT = now; addLife(-DUEL.hit);
  }
  function finishDuel() {
    const D = M.duel; if (M.mode !== 'race' || !D) return; M.fin = Math.round(D.life); M.mode = 'done'; M.frozen = true; M.mesh.send({ t: 'dfin', r: M.round, v: M.fin }); hello(); if (ui.modal) ui.closeModal();
    ui.chapter('✦', 'TEMPS ÉCOULÉ', M.fin + ' points de vie'); audio.play('level_up', { vol: 0.6 }); game.raceTxt = 'Terminé'; game.syncHud(); M.resAt = performance.now() + 2600;
  }
  game.onPvp = id => { if (duelNow() && M.mode === 'race' && M.duel.out <= 0 && M.players.has(id)) M.mesh.send({ t: 'dh' }, id); };
  game.onDrop = () => { const D = M.duel; if (D && duelNow() && M.mode === 'race' && D.out <= 0) { ui.toast(`Chute : −${DUEL.fall} points de vie`, 'warn', 'chute'); addLife(-DUEL.fall); } };
  game.onCrystal = () => { if (M.duel && duelNow() && M.mode === 'race') addLife(DUEL.crystal); };

  // ---------- Histoire à plusieurs ----------
  const pedOf = (k, id) => game.pedestals.find(q => q.kind === k && q.id === id);
  const sendCoop = m => { if (!M.mesh || !M.coop) return; if (m.t === 'buy') M.coop.asked = { k: m.k, id: m.id }; if (m.t === 'phare') M.coop.askedPhare = true; M.mesh.send(m, M.coop.host); };
  // État commun, annoncé par l'hôte. a : dernière vente prise en compte pour chaque invité. d : mission de l'archipel (nature, compte, réussie, lieux déjà faits).
  function snap() {
    const S = save.data, d = game.defiState();
    return { t: 'st', f: S.flux, s: S.sold, l: S.level | 0, tl: S.tool | 0, up: UPS.map(k => S.up[k] | 0), gd: GADS.map(k => S.gad[k] | 0), ph: S.phare ? 1 : 0, b: BOSS_IDS.filter(k => S.boss[k]).join(''), pk: PERK_IDS.filter(k => S.perk[k]).join(','), w: S.world || 1, sd: S.seed >>> 0, d: d ? [d.k, d.n | 0, d.done ? 1 : 0, d.ids ? Object.keys(d.ids).join('') : ''] : 0, a: M.coop.acks };
  }
  function sync(to) { if (coopNow() && M.coop.isHost && M.mesh) { M.coop.syncT = 1; M.mesh.send(snap(), to); } }
  // Lancer : ma partie devient celle du groupe. Rejoindre : on demande l'état à l'hôte, l'entrée se fait à sa réponse.
  function startCoop() {
    if (M.mode !== 'lobby' && M.mode !== 'results') return; if (M.mode === 'results') exitRace();
    if (!save.load()) save.reset(); save.locked = false;
    M.coop = { host: M.mesh.id, isHost: true, acks: {}, sold: new Map(), syncT: 0, hudT: 0, fsT: 0, bsN: 0 }; M.mode = 'coop'; M.want = ''; game.coop = { guest: false, send() { }, count: () => 1 + mates().length, others };
    document.body.classList.add('coop'); c.enter(c.specOf(save.data)); M.mesh.send({ t: 'co' }); hello(); sync(); renderHud();
    ui.chapter('', 'HISTOIRE COMMUNE', 'Votre partie est celle du groupe — code du salon : ' + M.code);
  }
  function askJoin(hostId) { if (M.mode !== 'lobby' && M.mode !== 'results') return; M.want = hostId; M.mesh.send({ t: 'cj' }, hostId); }
  function enterCoop(hostId, m) {
    if (M.mode === 'results') exitRace(); if (M.mode !== 'lobby') return;
    game.flushSale(); M.solo = save.data; save.locked = true; save.data = save.fresh(); M.want = '';
    M.coop = { host: hostId, isHost: false, asked: null, askedPhare: false, going: '', hudT: 0, hitT: 0 }; M.mode = 'coop'; game.coop = { guest: true, send: sendCoop, count: () => 1 + mates().length };
    applySnap(m, true); if (ui.modal) ui.closeModal(); document.body.classList.add('coop'); c.enter(c.specOf(save.data));
    toStart(1.7); applySnap(m, false); hello(); renderHud(); const h = M.players.get(hostId);
    ui.chapter('', 'HISTOIRE COMMUNE', 'Partie de ' + (h ? h.name : 'l\u2019hôte') + ' — Flux, outils et progression en commun');
  }
  // Chez l'invité : l'état de l'hôte fait foi. first : à l'entrée, sans effets.
  function applySnap(m, first) {
    const S = save.data, C = M.coop, w = int(m.w, 1, 99999), sd = num(m.sd) >>> 0;
    if (first) { S.world = w; S.seed = sd; }
    else if (w !== (S.world || 1) || sd !== (S.seed >>> 0)) { const key = w + ':' + sd; if (C.going !== key && c.follow(w, sd)) C.going = key; return; } // l'archipel a changé : on suit, le reste s'applique à l'arrivée
    game.snap.f = Math.max(0, num(m.f)); game.snap.s = Math.max(0, num(m.s));
    const ack = int(m.a && typeof m.a === 'object' ? m.a[M.mesh.id] : 0, 0, 1e9), sl = game.selling;
    for (const e of game.pend) if (e.q <= ack) e.acked = true; game.pend = game.pend.filter(e => !e.acked || (sl && sl.q === e.q)); game.coopFlux();
    const got = (k, id, name) => { const p = pedOf(k, id), a = C.asked; if (a && a.k === k && a.id === id) { C.asked = null; if (p) game.buyFx(p); } ui.toast(name + ' : acquis pour le groupe', 'gold'); };
    const tl = int(m.tl, 1, 4); if (tl !== S.tool) { const more = tl > S.tool; S.tool = tl; if (!first) { game.setTool(tl); if (more) got('tool', tl, TOOLS[tl].name); } }
    let ch = false;
    UPS.forEach((k, i) => { const v = int(Array.isArray(m.up) ? m.up[i] : 0, 0, k === 'forge' ? 99 : UPGRADES[k].levels.length - 1), o = S.up[k] | 0; if (v === o) return; S.up[k] = v; ch = true; if (!first && v > o) got('up', k, k === 'forge' ? 'Surcharge ' + v : UPGRADES[k].name + (UPGRADES[k].levels.length > 2 ? ' ' + (v + 1) : '')); });
    GADS.forEach((k, i) => { const v = int(Array.isArray(m.gd) ? m.gd[i] : 0, 0, GADGETS[k].cost.length), o = S.gad[k] | 0; if (v === o) return; S.gad[k] = v; ch = true; if (!first && v > o) got('gad', k, GADGETS[k].name + (GADGETS[k].cost.length > 1 ? ' ' + v : '')); });
    const lv = int(m.l, 0, BEACON.length - 1); if (lv !== S.level) { const up = lv > S.level; S.level = lv; if (!first && up) game.levelUp(lv, true); }
    const ph = !!m.ph; if (ph !== !!S.phare) { S.phare = ph; if (!first && ph) { game.relightFx(!C.askedPhare); C.askedPhare = false; } }
    const bs = String(m.b || ''); for (const id of BOSS_IDS) if (bs.indexOf(id) >= 0 && !S.boss[id]) { const b = first ? null : game.bosses.list.find(x => x.id === id && x.state !== 'dead'); if (b) game.bosses.die(b, true); else S.boss[id] = 1; }
    const pk = String(m.pk || '').split(','); for (const k of PERK_IDS) if (pk.indexOf(k) >= 0 && !S.perk[k]) { S.perk[k] = 1; ch = true; if (!first) ui.toast('Don du Gardien : ' + PERKS[k].name, 'gold'); }
    if (Array.isArray(m.d) && DEFIS[m.d[0]] && (first || m.d[0] === world.spec.defi)) {
      const k = String(m.d[0]), n = int(m.d[1], 0, DEFIS[k].n), done = !!m.d[2], o = S.defi, ids = {}; for (const s of String(m.d[3] || '').slice(0, 16)) if (s >= 'A' && s <= 'Z') ids[s] = 1;
      if (!first && o && o.k === k && (n > o.n || (done && !o.done))) ui.toast(done ? 'Mission réussie par le groupe' : `Mission : ${n} sur ${DEFIS[k].n}`, done ? 'gold' : 'cyan');
      S.defi = { w: S.world || 1, k, n, done, ids }; if (!first) game.missionSync();
    }
    if (first) return; if (ch) game.applyUpgrades(); game.refreshShop(); game.syncHud();
  }
  // Chez l'hôte : demandes des invités. Chaque demande passe les mêmes contrôles que pour l'hôte lui-même.
  function hostMsg(id, p, m) {
    const S = save.data, C = M.coop, now = performance.now();
    // Coups d'un invité sur une sentinelle ou un Gardien : l'hôte tient leur vie.
    if (m.t === 'fh') { game.sentinels.remoteHit(int(m.i, 0, 99), clamp(num(m.d), 0, 1e15), id); return; }
    if (m.t === 'bh') { game.bosses.remoteHit(String(m.id).slice(0, 2), int(m.n, -1, 30), clamp(num(m.d), 0, 1e15)); return; }
    if (m.t === 'cj') { sync(id); return; }
    if (m.t === 'sell') { // vente d'un invité : montant fini, plausible pour un sac plein, pas plus d'une vente par seconde
      const v = num(m.v), q = int(m.q, 0, 1e9), last = C.sold.get(id) || 0; if (q <= (C.acks[id] | 0)) return; C.acks[id] = q;
      if (v > 0 && v <= 250 * 400 * 2 * game.gain() * 1.01 && now - last > 1000) { C.sold.set(id, now); S.flux += v; S.sold += v; ui.toast(`${p.name} vend : +${fmt(v)} ${FLUX}`, 'gold', 'vente' + id); ui.bump("flux"); game.checkLevel(true); game.refreshShop(); game.syncHud(); save.write(); }
    } else if (m.t === 'buy') {
      const k = String(m.k), bid = k === 'tool' ? int(m.id, 2, 4) : String(m.id).slice(0, 12), r = ['tool', 'up', 'gad', 'boost'].indexOf(k) >= 0 ? game.buyFor(k, bid) : null;
      if (!r) { M.mesh.send({ t: 'no' }, id); return; } if (r.boost) M.mesh.send({ t: 'boost', id: r.boost }, id); ui.toast(`${p.name} achète ${r.name}`, 'gold');
    } else if (m.t === 'phare') game.relight(true);
    else if (m.t === 'gate') { if (S.phare) game.onGate(); }
    // Mission : ce qu'un invité accomplit chez lui (cristaux, sceaux, bornes, épreuve). Sentinelles et Gardiens sont comptés ici.
    else if (m.t === 'defi') { const k = String(m.k), ok = k === 'coeurs' || k === 'sceaux' || k === 'bornes' || k === 'eclair'; if (ok) { const t0 = C.sold.get('d' + id) || 0; if (now - t0 > 400) { C.sold.set('d' + id, now); game.defi(k, String(m.id || '').slice(0, 1)); } } }
    else return;
    sync();
  }
  function coopMsg(id, p, m) {
    if (m.t === 'co') { if (M.mode === 'lobby' || M.mode === 'results') { M.want = id; M.mesh.send({ t: 'cj' }, id); } p.st = 'coop'; p.ch = id; renderRoom(); return; }
    if (coopNow() && M.coop.isHost) { hostMsg(id, p, m); return; }
    if (m.t === 'st') { if (coopNow() && id === M.coop.host) applySnap(m, false); else if (M.want === id && (M.mode === 'lobby' || M.mode === 'results')) enterCoop(id, m); return; }
    if (!coopNow() || id !== M.coop.host) return;
    if (m.t === 'fs') { if (m.k === world.spec.key) game.sentinels.applyNet(m.s); }
    else if (m.t === 'bs') { if (m.k === world.spec.key) game.bosses.applyNet(m.s); }
    else if (m.t === 'boost') { const bid = String(m.id); if (bid === 'afflux' || bid === 'ardeur') { game.boost(bid); const pd = pedOf('boost', bid); if (pd) game.buyFx(pd); M.coop.asked = null; game.refreshShop(); game.syncHud(); } }
    else if (m.t === 'no') { M.coop.asked = null; M.coop.askedPhare = false; ui.toast('Achat refusé : le Flux commun ne suffit plus', 'warn'); }
    else if (m.t === 'cend') hostGone('L\u2019hôte a mis fin à l\u2019histoire commune.');
  }
  // Retour au salon. L'invité retrouve sa partie solo ; l'hôte garde la sienne, avec ce que le groupe y a gagné.
  function exitCoop() {
    if (!coopNow()) return; const host = M.coop.isHost; game.flushSale(); if (host) { c.writeSave(); if (M.mesh) M.mesh.send({ t: 'cend' }); }
    game.coop = null; M.coop = null; M.want = ''; game.pend.length = 0; game.netQ.clear(); dropAvatars(); document.body.classList.remove('coop'); $('race').textContent = '';
    if (M.solo) { save.data = M.solo; M.solo = null; save.locked = false; }
    c.toTitle(); if (ui.modal) ui.closeModal(); c.ensureWorld(c.specOf(save.data)); game.resync(); M.mode = M.mesh ? 'lobby' : 'off'; hello();
  }
  function hostGone(text) { if (!coopNow() || M.coop.isHost) return; exitCoop(); open(); $('lb-err').textContent = ''; $('lb-status').textContent = text; }
  function leaveCoop() { if (!coopNow()) return; exitCoop(); open(); }

  // ---------- Chaque image ----------
  function renderHud() {
    const box = $('race');
    if (coopNow()) { // l'équipe et la hauteur de chacun
      const h = M.coop.isHost ? me : M.players.get(M.coop.host); box.textContent = ''; box.appendChild(el('small', '', 'Histoire — partie de ' + (h ? h.name : 'l\u2019hôte')));
      const line = (name, y, mine) => { const d = el('div', 'prow' + (mine ? ' me' : '')); d.appendChild(el('b', '', name)); d.appendChild(el('span', '', Math.max(0, Math.round(y)) + ' m')); box.appendChild(d); };
      line(me.name, player.pos.y, true); for (const p of mates()) line(p.name, p.has ? p.y : 0, false); return;
    }
    if (M.kind === 'duel') { // les points de vie de chacun, du plus haut au plus bas
      const rows = [{ name: me.name, v: M.duel ? M.duel.life : 0, me: true }].concat(racers().map(p => ({ name: p.name, v: p.fin !== null ? p.fin : p.life }))); rows.sort((a, b) => b.v - a.v);
      box.textContent = ''; box.appendChild(el('small', '', 'Duel — manche ' + M.round));
      rows.forEach((r, i) => { const d = el('div', 'prow' + (r.me ? ' me' : '')); d.appendChild(el('em', '', String(i + 1))); d.appendChild(el('b', '', r.name)); d.appendChild(el('span', '', Math.round(r.v) + ' PV')); box.appendChild(d); }); return;
    }
    const rows = [{ name: me.name, fin: M.fin, y: player.pos.y, me: true }].concat(racers().map(p => ({ name: p.name, fin: p.fin, y: p.has ? p.y : 0 })));
    rows.sort((a, b) => (a.fin === null) - (b.fin === null) || (a.fin === null ? b.y - a.y : a.fin - b.fin));
    box.textContent = ''; box.appendChild(el('small', '', 'Course — manche ' + M.round));
    rows.forEach((r, i) => { const d = el('div', 'prow' + (r.me ? ' me' : '')); d.appendChild(el('em', '', String(i + 1))); d.appendChild(el('b', '', r.name)); d.appendChild(el('span', '', r.fin !== null ? clock(r.fin) : Math.max(0, Math.round(r.y)) + ' m')); box.appendChild(d); });
  }
  function update(dt) {
    if (M.mode === 'off' || !M.mesh) return; const now = performance.now();
    if (!racingNow() && !coopNow()) return;
    if (coopNow()) {
      const C = M.coop;
      if (C.isHost) {
        C.syncT -= dt; if (C.syncT <= 0) sync();
        // Sentinelles huit fois par seconde, Gardiens quatre fois : leur état du moment, sans attente. Un envoi perdu est remplacé par le suivant.
        C.fsT -= dt; if (C.fsT <= 0) { C.fsT = 0.125; if (mates().length) { const k = world.spec.key; if (game.sentinels.list.length) M.mesh.send({ t: 'fs', k, s: game.sentinels.snapshot() }, undefined, true); if (++C.bsN % 2 === 0 && game.bosses.list.length) M.mesh.send({ t: 'bs', k, s: game.bosses.snapshot() }, undefined, true); } }
      } else { // mes coups sur les adversaires communs, groupés dix fois par seconde
        C.hitT -= dt; if (C.hitT <= 0 && game.netQ.size) { C.hitT = 0.1; for (const [e, d] of game.netQ) M.mesh.send(e.foe ? { t: 'fh', i: e.idx, d: +d.toPrecision(6) } : { t: 'bh', id: e.boss.id, n: e === e.boss.coreE ? -1 : e.i, d: +d.toPrecision(6) }, C.host); game.netQ.clear(); }
      }
    }
    if (M.mode === 'count') {
      const left = M.countAt - now, n = Math.ceil(left / 1000);
      if (n !== M.shown) { M.shown = n; const o = $('count'); if (n > 0 && n <= 3) { o.textContent = String(n); o.classList.add('on'); audio.bell(audio.note(0, 62), { vol: 0.16, dur: 0.3 }); } else if (n > 3) { o.textContent = 'Prêt'; o.classList.add('on'); } }
      if (left <= 0) { M.mode = 'race'; M.frozen = false; M.t0 = now; const o = $('count'); o.textContent = 'Partez'; o.classList.add('on'); setTimeout(() => o.classList.remove('on'), 900); audio.bell(audio.note(7, 62), { vol: 0.2, dur: 0.8 }); audio.whoosh({ dur: 0.5, f0: 300, f1: 3000, vol: 0.2 }); hello(); }
    }
    const D = M.duel;
    if (D && M.mode === 'race') {
      D.safeT -= dt; D.riddleT -= dt;
      if (D.out > 0) { D.out -= dt; if (D.out <= 0) { D.out = 0; D.life = 0; addLife(DUEL.back); toStart(5.5); D.safeT = 3; M.frozen = false; ui.toast('De retour : trois secondes à l\u2019abri', 'cyan'); } }
      if (now - M.t0 >= M.dur) finishDuel();
    }
    M.sendT -= dt; if (M.sendT <= 0) { M.sendT = Math.max(0, M.sendT + RATE); sendPos(); }
    M.hudT -= dt; if (M.hudT <= 0) { M.hudT = coopNow() ? 1 : 0.25; renderHud(); if (M.mode === 'race') { game.raceTxt = M.kind === 'duel' ? 'Reste ' + mmss(M.dur - (now - M.t0)) : clock(now - M.t0); game.syncHud(); } else if (coopNow()) game.syncHud(); }
    // Avatars : position d'il y a un instant, entre deux reçues ; course au sol, pose tenue en l'air ; gestes par-dessus.
    for (const p of M.players.values()) {
      if (!p.has || !shown(p) || !p.buf.length) { if (p.av) p.av.group.visible = false; if (p.ent) p.ent.alive = false; continue; }
      const f = avatar(p), air = !!(p.fl & 1); place(p, now, dt);
      f.group.visible = true; f.group.position.set(p.x, p.y, p.z); f.group.rotation.y = p.yaw + Math.PI;
      f.w = damp(f.w, air ? 0.85 : clamp(p.sp / 5, 0, 1), 10, dt); f.run.timeScale = air ? 0.35 : clamp(p.sp / 7, 0.5, 1.5);
      if (f.one) { f.oneT -= dt; if (f.hold && !(p.fl & 16) && f.oneT < 0) f.hold = false; const on = f.hold || f.oneT > 0.1; f.g = damp(f.g, on ? 1 : 0, on ? 24 : 12, dt); f.one.setEffectiveWeight(f.g); if (!on && f.g < 0.02) { f.one.stop(); f.one = null; f.g = 0; } }
      const base = 1 - f.g * 0.97; f.idle.setEffectiveWeight(base * (1 - f.w)); f.run.setEffectiveWeight(base * f.w); f.mixer.update(dt);
      const e = p.ent; if (e) { e.alive = M.mode === 'race' && !(p.fl & 16); e.center.set(p.x, p.y + 1.0, p.z); e.hp = p.life; e.def.hp = Math.max(DUEL.life, p.life); if (e.flash > 0.5) f.flash = 1; e.flash = 0; }
      if (f.flash > 0.01 || f.lit) { f.flash = damp(f.flash, 0, 7, dt); f.lit = f.flash > 0.01; const k = GLOW + f.flash * 1.6 + (p.fl & 8 ? 0.5 : 0); for (const mt of f.mats) mt.emissiveIntensity = k; }
      // Sous le nom : en pause, absent (plus de nouvelles), à l'abri.
      const note = now - p.at > 3000 ? 'absent' : p.fl & 4 ? 'en pause' : p.fl & 16 ? 'hors jeu' : e ? Math.round(p.life) + ' PV' : ''; if (note !== p.note && p.label) { p.note = note; ui.setLabel(p.label, { name: p.name, desc: note, owned: true, plain: true }, 0); }
    }
    // Fin de manche. Course : tout le monde est arrivé, ou 45 secondes après le premier. Duel : au terme du temps.
    if (racingNow() && M.mode !== 'count') {
      if (M.kind === 'race') { const all = M.fin !== null && racers().every(p => p.fin !== null); if ((all || (M.endAt && now >= M.endAt)) && !M.resAt) M.resAt = now + (all ? 2600 : 0); }
      if (M.resAt && now >= M.resAt) results();
    }
  }
  // Noms au-dessus des avatars, projetés à l'écran.
  function labels(w, h) {
    if (!racingNow() && !coopNow() && M.mode !== 'results') return;
    for (const p of M.players.values()) { if (!p.label) continue; const show = !!(p.av && p.av.group.visible), d = Math.hypot(p.x - player.pos.x, p.y - player.pos.y, p.z - player.pos.z); tmp.set(p.x, p.y + 2.25, p.z).project(camera); ui.placeLabel(p.label, (tmp.x * 0.5 + 0.5) * w, (-tmp.y * 0.5 + 0.5) * h, clamp(9 / Math.max(d, 1), 0.5, 1), show && d < 140 && tmp.z < 1 && Math.abs(tmp.x) < 1.1 && Math.abs(tmp.y) < 1.1, false); }
  }

  // ---------- Boutons ----------
  $('b-multi').addEventListener('click', () => { c.startAudio(); open(); });
  $('lb-create').addEventListener('click', () => { let s = ''; const r = crypto.getRandomValues(new Uint8Array(4)); for (let i = 0; i < 4; i++) s += LETTERS[r[i] % LETTERS.length]; join(s); });
  $('lb-go').addEventListener('click', () => join($('lb-code').value));
  $('lb-code').addEventListener('input', e => { const v = cleanCode(e.target.value); if (v !== e.target.value) e.target.value = v; });
  $('lb-code').addEventListener('keydown', e => { if (e.key === 'Enter') join($('lb-code').value); });
  $('lb-back').addEventListener('click', () => c.toTitle());
  $('lb-leave').addEventListener('click', leave);
  $('lb-start').addEventListener('click', () => launch('race'));
  $('lb-duel').addEventListener('click', () => launch('duel'));
  $('lb-coop').addEventListener('click', e => { const h = e.currentTarget.dataset.host; if (h) { askJoin(h); $('lb-status').textContent = 'Demande envoyée à l\u2019hôte…'; } else startCoop(); });
  $('lb-copy').addEventListener('click', () => { const t = link(), ok = () => { $('lb-copy').textContent = web ? 'Lien copié' : 'Code copié'; setTimeout(() => { $('lb-copy').textContent = web ? 'Copier le lien' : 'Copier le code'; }, 1600); }; const old = () => { const i = el('textarea'); i.value = t; document.body.appendChild(i); i.select(); try { if (document.execCommand('copy')) ok(); } catch (e) { } i.remove(); }; if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok).catch(old); else old(); });
  $('rs-back').addEventListener('click', back);
  addEventListener('pagehide', () => { if (M.mesh) M.mesh.stop(); });

  return {
    M, me, update, labels, open, join, leave, launch, back, selfTest, startCoop, askJoin, sync, coop: coopNow,
    frozen: () => M.frozen, racing: racingNow, active: () => M.mode !== 'off',
    // Une manche ou une histoire commune est en cours : le monde continue de tourner derrière le menu Pause, puisque les autres jouent.
    live: () => (racingNow() && M.mode !== 'done') || coopNow(),
    // Pause puis « Retour au titre » pendant une manche : on revient au salon, la manche continue pour les autres.
    abandon: () => { if (coopNow()) leaveCoop(); else back(); },
    boot() { const code = cleanCode(params.get('salon')); if (code.length === 4) open(code); },
  };
}
