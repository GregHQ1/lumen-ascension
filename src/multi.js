// Multijoueur : un salon par code, une course jusqu'au Phare sur un archipel tiré au hasard, les autres joueurs visibles en avatar.
// Pas d'hôte : chaque navigateur annonce son état (pseudo, points, position, temps d'arrivée) aux autres. Le temps de course est
// mesuré chez chacun entre son départ et son arrivée, donc le classement ne dépend pas du délai du réseau.
// La partie solo est mise de côté pendant la course et retrouvée telle quelle ensuite.
import * as THREE from 'three';
import { models, spawnAnimated } from './assets.js';
import { Mesh, LocalMesh, netSupport, selfTest } from './net.js';
import { clamp, damp } from './data.js';

const $ = id => document.getElementById(id);
const PKEY = 'lumen-ascension.multi.v1', POINTS = [10, 6, 4, 3, 2, 1], LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ', TINTS = [0x7fe9ff, 0xffc266, 0xff9ab8, 0x8dffc4, 0xc19bff, 0xffffff, 0xff8f7a, 0xd8ff7a];
const clock = ms => { const s = Math.floor(ms / 1000); return Math.floor(s / 60) + ' min ' + String(s % 60).padStart(2, '0') + ',' + Math.floor(ms % 1000 / 100); };
const cleanName = n => String(n == null ? '' : n).replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 12);
const cleanCode = c => String(c || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
const num = (v, d = 0) => (typeof v === 'number' && isFinite(v) ? v : d);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export function setupMulti(c) {
  const { game, world, save, ui, player, audio, scene, camera } = c;
  const params = new URLSearchParams(location.search), local = params.has('local'), relays = params.get('relais');
  const me = { name: '', pts: 0 }; try { const o = JSON.parse(save.get(PKEY) || '{}'); me.name = cleanName(o.name); me.pts = Math.max(0, Math.floor(num(o.pts))); } catch (e) { }
  const persist = () => save.set(PKEY, JSON.stringify(me));
  const M = { mode: 'off', code: '', mesh: null, players: new Map(), round: 0, seed: 0, t0: 0, countAt: 0, shown: -1, endAt: 0, resAt: 0, fin: null, frozen: false, sendT: 0, hudT: 0, solo: null, status: null, delay: 5000, last: null, roster: new Map() };
  const racingNow = () => M.mode === 'count' || M.mode === 'race' || M.mode === 'done';
  const tmp = new THREE.Vector3();

  // ---------- Joueurs distants ----------
  function addPlayer(id) { let p = M.players.get(id); if (!p) { p = { id, name: 'Joueur', pts: 0, st: 'lobby', r: 0, fin: null, has: false, x: 0, y: 0, z: 0, yaw: 0, tx: 0, ty: 0, tz: 0, tyaw: 0, air: false, sp: 0, av: null, label: null }; M.players.set(id, p); } return p; }
  function removePlayer(id) { const p = M.players.get(id); if (!p) return; dropAvatar(p); M.players.delete(id); if (racingNow() || M.mode === 'results') ui.toast(p.name + ' a quitté le salon', 'warn'); }
  const inRace = st => st === 'count' || st === 'race' || st === 'done';
  // En course en ce moment (on attend leur arrivée) ; le classement, lui, garde tous ceux qui ont pris le départ de la manche.
  const racers = () => Array.from(M.players.values()).filter(p => p.r === M.round && inRace(p.st));
  function avatar(p) {
    if (p.av) return p.av; const f = spawnAnimated('hooded_adventurer', 1.85, 'Idle'), ids = Array.from(M.players.keys()).sort(), tint = new THREE.Color(TINTS[ids.indexOf(p.id) % TINTS.length]);
    f.group.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.emissive = tint; o.material.emissiveIntensity = 0.22; o.castShadow = true; } });
    const run = models.hooded_adventurer.animations.find(a => /\|Run$/.test(a.name)) || models.hooded_adventurer.animations[0];
    f.run = f.mixer.clipAction(run); f.run.play(); f.run.setEffectiveWeight(0); f.w = 0; scene.add(f.group);
    p.label = ui.makeLabel(); ui.setLabel(p.label, { name: p.name, desc: '', owned: true, plain: true }, 0); p.av = f; return f;
  }
  function dropAvatar(p) { if (p.av) { scene.remove(p.av.group); p.av.group.traverse(o => { if (o.isMesh) o.material.dispose(); if (o.isSkinnedMesh && o.skeleton) o.skeleton.dispose(); }); p.av = null; } if (p.label) { p.label.remove(); p.label = null; } p.has = false; }
  const dropAvatars = () => { for (const p of M.players.values()) dropAvatar(p); };

  // ---------- Messages ----------
  const hello = to => { if (M.mesh) M.mesh.send({ t: 'hi', n: me.name, pts: me.pts, st: M.mode, r: M.round, fin: M.fin }, to); };
  function recv(id, m) {
    if (!m || typeof m !== 'object') return; const p = addPlayer(id);
    if (m.t === 'hi') {
      p.name = cleanName(m.n) || 'Joueur'; p.pts = Math.max(0, Math.floor(num(m.pts))); p.st = String(m.st || 'lobby').slice(0, 8); p.r = num(m.r) | 0;
      if (!racingNow() && M.mode !== 'results' && p.r > M.round) M.round = p.r; // un nouveau venu apprend le numéro de la manche en cours
      if (p.r === M.round && inRace(p.st)) M.roster.set(id, p); else p.has = false;
      if (typeof m.fin === 'number' && p.r === M.round && p.fin === null) noteFin(p, m.fin); if (p.label) ui.setLabel(p.label, { name: p.name, desc: '', owned: true, plain: true }, 0); renderRoom();
    } else if (m.t === 'go') onGo(m);
    else if (m.t === 'p') { p.tx = clamp(num(m.x), -2000, 2000); p.ty = clamp(num(m.y), -200, 2000); p.tz = clamp(num(m.z), -2000, 2000); p.tyaw = num(m.w); p.air = !!m.a; if (!p.has) { p.has = true; p.x = p.tx; p.y = p.ty; p.z = p.tz; p.yaw = p.tyaw; } }
    else if (m.t === 'fin') { if ((num(m.r) | 0) === M.round && p.fin === null) noteFin(p, m.ms); }
  }
  function noteFin(p, ms) { ms = num(ms, -1); if (ms < 1000 || !racingNow()) return; p.fin = Math.round(ms); p.r = M.round; ui.toast(p.name + ' est au Phare : ' + clock(p.fin), 'gold'); audio.chord([0, 7], { vol: 0.08, base: 67 }); firstFin(); }
  function firstFin() { if (M.endAt) return; M.endAt = performance.now() + 45000; if (M.fin === null) ui.toast('Fin de la course dans 45 secondes', 'warn'); }

  // ---------- Salon ----------
  function open(code) {
    $('lb-name').value = me.name; if (code) $('lb-code').value = cleanCode(code); $('lb-err').textContent = local ? '' : netSupport();
    $('lb-join').classList.toggle('hidden', M.mode !== 'off'); $('lb-room').classList.toggle('hidden', M.mode === 'off'); ui.screen('lobby'); if (M.mode !== 'off') renderRoom();
  }
  async function join(code) {
    code = cleanCode(code); const err = local ? '' : netSupport(); if (M.mode !== 'off' || M.joining) return;
    if (code.length !== 4) { $('lb-err').textContent = 'Le code d\u2019un salon fait quatre lettres.'; return; } if (err) { $('lb-err').textContent = err; return; }
    me.name = cleanName($('lb-name').value) || 'Lumen ' + (10 + Math.floor(Math.random() * 90)); $('lb-name').value = me.name; persist(); $('lb-err').textContent = 'Ouverture du salon…'; M.joining = true;
    const cb = { onPeer: id => { addPlayer(id); hello(id); renderRoom(); if (M.mode === 'lobby') audio.chord([0, 4], { vol: 0.08, base: 67 }); }, onLeave: id => { removePlayer(id); renderRoom(); }, onMsg: recv, onStatus: s => { M.status = s; renderStatus(); } };
    const mesh = local ? new LocalMesh(code, cb) : new Mesh(code, cb, relays ? { relays: relays.split(',') } : {});
    try { await mesh.start(); } catch (e) { M.joining = false; $('lb-err').textContent = 'Le salon n\u2019a pas pu s\u2019ouvrir : ' + (e && e.message ? e.message : e); try { mesh.stop(); } catch (x) { } return; }
    M.joining = false; M.mesh = mesh; M.code = code; M.mode = 'lobby'; M.round = 0; M.fin = null; M.players.clear(); $('lb-err').textContent = ''; open();
  }
  function leave() { if (racingNow() || M.mode === 'results') exitRace(); if (M.mesh) M.mesh.stop(); M.mesh = null; dropAvatars(); M.players.clear(); M.mode = 'off'; M.status = null; open(); }
  // Hors d'une adresse web (fichier ouvert depuis le disque), un lien ne servirait qu'à cette machine : on ne donne que le code.
  const web = /^https?:$/.test(location.protocol), link = () => web ? location.origin + location.pathname + '?salon=' + M.code : M.code;
  function renderRoom() {
    if (M.mode === 'off') return; $('lb-shown').textContent = M.code; $('lb-link').textContent = web ? link() : ''; $('lb-copy').textContent = web ? 'Copier le lien' : 'Copier le code';
    const list = $('lb-list'); list.textContent = ''; const row = (name, pts, st, mine) => { const r = el('div', 'prow' + (mine ? ' me' : '')); r.appendChild(el('b', '', name + (mine ? ' (vous)' : ''))); r.appendChild(el('span', '', st)); r.appendChild(el('i', '', pts + ' pt' + (pts > 1 ? 's' : ''))); list.appendChild(r); };
    const stTxt = st => st === 'race' || st === 'count' ? 'en course' : st === 'done' ? 'arrivé' : st === 'results' ? 'classement' : 'au salon';
    row(me.name, me.pts, stTxt(M.mode), true); for (const p of M.players.values()) row(p.name, p.pts, stTxt(p.st), false);
    const busy = Array.from(M.players.values()).some(p => inRace(p.st)), b = $('lb-start');
    b.disabled = busy; b.firstChild.textContent = busy ? 'Course en cours : vous partirez à la suivante' : M.players.size ? 'Lancer la course' : 'Lancer la course (seul, sans points)'; renderStatus();
  }
  function renderStatus() {
    const s = M.status, o = $('lb-status'); if (!s || M.mode === 'off') { o.textContent = ''; return; }
    let t = local ? s.note : s.relays ? `Relais joints : ${s.relays} sur ${s.total}.` : s.dead >= s.total ? 'Aucun relais n\u2019accepte la connexion.' : 'Connexion aux relais…';
    if (!local) { t += s.peers ? ` ${s.peers} joueur${s.peers > 1 ? 's' : ''} relié${s.peers > 1 ? 's' : ''}.` : s.relays ? ' En attente d\u2019autres joueurs : donnez-leur le code ou le lien.' : ''; if (s.pending) t += ' Liaison en cours…'; if (s.note) t += ' ' + s.note; }
    o.textContent = t;
  }

  // ---------- Course ----------
  function launch() { if (M.mode !== 'lobby' && M.mode !== 'results') return; if (Array.from(M.players.values()).some(p => inRace(p.st))) return; const m = { t: 'go', r: M.round + 1, seed: 1 + Math.floor(Math.random() * 0x7ffffffe), in: M.delay }; M.mesh.send(m); onGo(m); }
  function onGo(m) {
    const r = num(m.r) | 0, seed = num(m.seed) >>> 0; if (r < 1 || !seed || M.mode === 'off') return;
    if (r === M.round && M.mode === 'count') { if (seed >= M.seed) return; } // deux départs lancés en même temps : la plus petite graine l'emporte partout
    else if (r <= M.round) return;
    M.round = r; M.seed = seed; M.fin = null; M.endAt = 0; M.resAt = 0; M.shown = -1; M.roster.clear(); for (const p of M.players.values()) { p.fin = null; p.has = false; }
    if (!M.solo) { game.flushSale(); M.solo = save.data; save.locked = true; }
    const S = save.fresh(); S.tool = 2; S.phare = true; S.up.bottes = 1; S.up.dash = 1; S.perk.rappel = 1; save.data = S;
    if (ui.modal) ui.closeModal(); c.enter(c.worldSpec(2, seed, true));
    const ids = [M.mesh.id].concat(Array.from(M.players.keys())).sort(), n = ids.length, a = ids.indexOf(M.mesh.id) / n * 6.283, sp = world.anchors.spawn, k = n > 1 ? 1.7 : 0;
    player.teleport(tmp.set(sp.x + Math.cos(a) * k, 0.05, sp.z + Math.sin(a) * k), 0); player.pitch = 0.12;
    document.body.classList.add('racing'); M.mode = 'count'; M.frozen = true; M.countAt = performance.now() + clamp(num(m.in, 5000), 300, 10000); game.raceTxt = 'Départ imminent'; game.syncHud(); hello(); renderHud();
    ui.chapter('', 'MANCHE ' + r, world.spec.name + ' — le premier au Phare l\u2019emporte');
  }
  function finish() {
    if (M.mode !== 'race') return; M.fin = Math.round(performance.now() - M.t0); M.mode = 'done'; M.mesh.send({ t: 'fin', r: M.round, ms: M.fin }); hello(); firstFin();
    const place = 1 + racers().filter(p => p.fin !== null && p.fin < M.fin).length; ui.chapter('✦', 'ARRIVÉE', (place === 1 ? 'Premier au Phare' : place + 'e au Phare') + ' — ' + clock(M.fin));
    audio.play('level_up', { vol: 0.7 }); audio.chord([0, 4, 7, 12, 16], { vol: 0.16, dur: 3, stagger: 0.1, base: 55 }); game.trauma = 0.6; ui.flash('#fff6dd', 0.5); game.raceTxt = 'Arrivé en ' + clock(M.fin); game.syncHud();
  }
  function results() {
    const rows = [{ id: M.mesh.id, name: me.name, fin: M.fin, me: true }].concat(Array.from(M.roster.values()).map(p => ({ id: p.id, name: p.name, fin: p.fin })));
    rows.sort((a, b) => (a.fin === null) - (b.fin === null) || (a.fin === null ? 0 : a.fin - b.fin) || (a.id < b.id ? -1 : 1));
    const scored = rows.length > 1; rows.forEach((r, i) => { r.gain = scored && r.fin !== null ? (POINTS[i] || 1) : 0; });
    const mine = rows.find(r => r.me); me.pts += mine.gain; persist(); M.last = rows; M.mode = 'results'; M.frozen = false; hello();
    const list = $('rs-list'); list.textContent = '';
    rows.forEach((r, i) => { const d = el('div', 'prow' + (r.me ? ' me' : '')); d.appendChild(el('em', '', r.fin === null ? '—' : String(i + 1))); d.appendChild(el('b', '', r.name + (r.me ? ' (vous)' : ''))); d.appendChild(el('span', '', r.fin === null ? 'pas arrivé' : clock(r.fin))); d.appendChild(el('i', '', r.gain ? '+' + r.gain + ' pts' : '0 pt')); list.appendChild(d); });
    $('rs-note').textContent = scored ? `Vous avez ${me.pts} point${me.pts > 1 ? 's' : ''}. Ils sont gardés pour la course suivante.` : 'Course en solitaire : pas de points. Invitez un autre joueur avec le code ' + M.code + '.';
    audio.chord([0, 5, 9, 12], { vol: 0.12, dur: 2 }); ui.openModal('results');
  }
  // Retour au salon : la partie solo reprend sa place, telle qu'elle était.
  function exitRace() {
    document.body.classList.remove('racing'); $('count').classList.remove('on'); dropAvatars(); M.frozen = false; game.raceTxt = '';
    if (M.solo) { save.data = M.solo; M.solo = null; save.locked = false; }
    c.toTitle(); if (ui.modal) ui.closeModal(); c.ensureWorld(c.specOf(save.data)); game.resync(); M.mode = M.mesh ? 'lobby' : 'off'; M.fin = null; hello();
  }
  function back() { if (M.mode === 'off') return; exitRace(); open(); }
  game.onIsland = isl => { if (isl.id === 'S') finish(); };

  // ---------- Chaque image ----------
  function renderHud() {
    const rows = [{ name: me.name, fin: M.fin, y: player.pos.y, me: true }].concat(racers().map(p => ({ name: p.name, fin: p.fin, y: p.has ? p.ty : 0 })));
    rows.sort((a, b) => (a.fin === null) - (b.fin === null) || (a.fin === null ? b.y - a.y : a.fin - b.fin));
    const box = $('race'); box.textContent = ''; box.appendChild(el('small', '', 'Course — manche ' + M.round));
    rows.forEach((r, i) => { const d = el('div', 'prow' + (r.me ? ' me' : '')); d.appendChild(el('em', '', String(i + 1))); d.appendChild(el('b', '', r.name)); d.appendChild(el('span', '', r.fin !== null ? clock(r.fin) : Math.max(0, Math.round(r.y)) + ' m')); box.appendChild(d); });
  }
  function update(dt) {
    if (M.mode === 'off' || !M.mesh) return; const now = performance.now();
    if (!racingNow()) return;
    if (M.mode === 'count') {
      const left = M.countAt - now, n = Math.ceil(left / 1000);
      if (n !== M.shown) { M.shown = n; const o = $('count'); if (n > 0 && n <= 3) { o.textContent = String(n); o.classList.add('on'); audio.bell(audio.note(0, 62), { vol: 0.16, dur: 0.3 }); } else if (n > 3) { o.textContent = 'Prêt'; o.classList.add('on'); } }
      if (left <= 0) { M.mode = 'race'; M.frozen = false; M.t0 = now; const o = $('count'); o.textContent = 'Partez'; o.classList.add('on'); setTimeout(() => o.classList.remove('on'), 900); audio.bell(audio.note(7, 62), { vol: 0.2, dur: 0.8 }); audio.whoosh({ dur: 0.5, f0: 300, f1: 3000, vol: 0.2 }); hello(); }
    }
    M.sendT -= dt; if (M.sendT <= 0) { M.sendT = 0.1; const p = player.pos; M.mesh.send({ t: 'p', x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), w: +player.yaw.toFixed(2), a: player.grounded ? 0 : 1 }); }
    M.hudT -= dt; if (M.hudT <= 0) { M.hudT = 0.25; renderHud(); if (M.mode === 'race') { game.raceTxt = clock(now - M.t0); game.syncHud(); } }
    // Avatars : position lissée vers la dernière reçue ; course au sol, pose figée en l'air.
    for (const p of M.players.values()) {
      if (!p.has || !inRace(p.st)) { if (p.av) p.av.group.visible = false; continue; }
      const f = avatar(p), ox = p.x, oz = p.z; p.x = damp(p.x, p.tx, 12, dt); p.y = damp(p.y, p.ty, 14, dt); p.z = damp(p.z, p.tz, 12, dt);
      let dy = p.tyaw - p.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); p.yaw += dy * Math.min(1, dt * 10);
      p.sp = damp(p.sp, Math.hypot(p.x - ox, p.z - oz) / Math.max(dt, 1e-3), 8, dt);
      f.group.visible = true; f.group.position.set(p.x, p.y, p.z); f.group.rotation.y = p.yaw + Math.PI;
      f.w = damp(f.w, p.air ? 0.85 : clamp(p.sp / 5, 0, 1), 10, dt); f.run.setEffectiveWeight(f.w); f.run.timeScale = p.air ? 0.35 : clamp(p.sp / 7, 0.5, 1.5); f.mixer.update(dt);
    }
    // Fin de manche : tout le monde est arrivé, ou 45 secondes après le premier.
    if (M.mode !== 'count') {
      const all = M.fin !== null && racers().every(p => p.fin !== null);
      if ((all || (M.endAt && now >= M.endAt)) && !M.resAt) M.resAt = now + (all ? 2600 : 0);
      if (M.resAt && now >= M.resAt) results();
    }
  }
  // Noms au-dessus des avatars, projetés à l'écran.
  function labels(w, h) {
    if (!racingNow() && M.mode !== 'results') return;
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
  $('lb-start').addEventListener('click', launch);
  $('lb-copy').addEventListener('click', () => { const t = link(), ok = () => { $('lb-copy').textContent = web ? 'Lien copié' : 'Code copié'; setTimeout(() => { $('lb-copy').textContent = web ? 'Copier le lien' : 'Copier le code'; }, 1600); }; const old = () => { const i = el('textarea'); i.value = t; document.body.appendChild(i); i.select(); try { if (document.execCommand('copy')) ok(); } catch (e) { } i.remove(); }; if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok).catch(old); else old(); });
  $('rs-back').addEventListener('click', back);
  addEventListener('pagehide', () => { if (M.mesh) M.mesh.stop(); });

  return {
    M, me, update, labels, open, join, leave, launch, back, selfTest,
    frozen: () => M.frozen, racing: racingNow, active: () => M.mode !== 'off',
    // Pause puis « Retour au titre » pendant une course : on revient au salon, la course continue pour les autres.
    abandon: back,
    boot() { const code = cleanCode(params.get('salon')); if (code.length === 4) open(code); },
  };
}
