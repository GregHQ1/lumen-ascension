// Gardiens : trois sur le parcours (îles C, F, I), un au sommet. Chacun est un géant humanoïde, teinté de sa couleur, à l'abri d'un
// bouclier que des éclats en orbite entretiennent. On brise les éclats avec l'outil : le géant chancelle, son cœur descend, on le
// frappe ; il se relève et recommence, plus vite. Ses attaques se voient venir : il abat son arme (onde au sol, on saute) ou lance
// le poing (orbe lent, on s'écarte). Un coup reçu repousse et fait tomber une part du sac, sauf si le bouclier du joueur l'encaisse.
import * as THREE from 'three';
import { models } from './assets.js';
import { BOSSES, PERKS, FLUX, FOE_ORDER, clamp, damp, fmt } from './data.js';
import { figure } from './foes.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const tA = V(), tB = V(), tD = V();

export class Bosses {
  constructor(game) {
    this.g = game; this.list = [];
    this.cm = models.crystal; this.cgeo = this.cm.scene.getObjectByProperty('isMesh', true).geometry;
    this.coreGeo = new THREE.IcosahedronGeometry(1, 0); this.shieldGeo = new THREE.SphereGeometry(1, 20, 14); this.arcGeo = new THREE.TorusGeometry(1, 0.035, 6, 40, Math.PI * 1.3);
    this.waveGeo = new THREE.RingGeometry(0.95, 1, 72); this.orbGeo = new THREE.SphereGeometry(0.36, 12, 8);
    // Une seule lumière pour tous les Gardiens, toujours présente : le nombre de lumières de la scène ne change jamais en cours de jeu.
    // En qualité basse (machines modestes) on s'en passe : une lumière de plus se paie sur chaque pixel de la scène.
    this.light = game.lite ? null : new THREE.PointLight(0xffffff, 0, 20, 2); if (this.light) game.scene.add(this.light);
  }
  // Le Phare reste éteint tant que le Gardien du sommet tient.
  locked() { const G = this.g, S = G.S; return !G.race() && !S.phare && !S.boss.S; }

  clear() {
    const G = this.g;
    for (const b of this.list) { G.scene.remove(b.root); b.mats.forEach(m => m.dispose()); b.fig.dispose(); for (const cy of [b.cyl, b.bodyCyl]) { const i = G.world.cyls.indexOf(cy); if (i >= 0) G.world.cyls.splice(i, 1); } }
    for (let i = G.crystals.length - 1; i >= 0; i--) if (G.crystals[i].boss) G.crystals.splice(i, 1);
    this.list.length = 0; if (this.light) this.light.intensity = 0; G.ui.boss(null);
  }
  load() {
    this.clear(); const G = this.g, S = G.S; if (G.race()) return;
    for (const id of Object.keys(BOSSES)) { const c = G.world.arenas[id]; if (!c || S.boss[id] || (id === 'S' && S.phare)) continue; this.list.push(this.make(id, c)); }
  }

  make(id, c) {
    const G = this.g, def = BOSSES[id], m = G.mult(), fin = !!def.final;
    const b = { id, def, c: c.clone(), state: 'sleep', cycle: 0, t: 0, ang: id.charCodeAt(0), phi: 1.2, waveT: 2.5, orbT: 3, openT: 0, away: 0, tele: false, mats: [], dead: 0,
      orbitR: fin ? 6.6 : 3.7, coreR: fin ? 5.4 : 0, coreH: fin ? 6.2 : 6.0, size: fin ? 1.2 : 0.7, wakeR: fin ? 12.5 : 8.5, coreY: fin ? 6.2 : 6.0, coreMax: def.coreHp * m, coreHp: def.coreHp * m,
      bodyH: fin ? 7.2 : 4.6, yaw: 0, off: 0, ox: 0, oz: 1, anim: 0, pose: '', coreHits: 0 };
    const root = new THREE.Group(); b.root = root; G.scene.add(root); const mat = x => { b.mats.push(x); return x; };
    // Le corps : une des cinq espèces, qui change d'un archipel au suivant. Il se tient au centre de l'arène et suit le joueur du regard.
    const kind = FOE_ORDER[(FOE_ORDER.indexOf(def.body) + (G.world.spec.n || 1) - 1) % FOE_ORDER.length];
    b.fig = figure(kind, b.bodyH, def.color); b.fig.group.position.copy(c); root.add(b.fig.group);
    b.bubbleMat = mat(new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    b.bubble = new THREE.Mesh(this.shieldGeo, b.bubbleMat); b.bubble.scale.setScalar(b.bodyH * 0.64); b.bubble.position.set(c.x, c.y + b.bodyH * 0.5, c.z); root.add(b.bubble);
    b.coreMat = mat(new THREE.MeshStandardMaterial({ color: def.color, emissive: def.emis, emissiveIntensity: 1.2, roughness: 0.25, flatShading: true }));
    b.core = new THREE.Group(); b.coreMesh = new THREE.Mesh(this.coreGeo, b.coreMat); b.coreMesh.scale.setScalar(b.size); b.coreMesh.castShadow = true; b.core.add(b.coreMesh);
    const glow = mat(new THREE.MeshStandardMaterial({ color: 0x101522, emissive: def.color, emissiveIntensity: 2 }));
    b.arcs = [0, 1, 2].map(i => { const a = new THREE.Mesh(this.arcGeo, glow); a.scale.setScalar(b.size * (1.5 + i * 0.28)); b.core.add(a); return a; });
    b.shieldMat = mat(new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    b.shield = new THREE.Mesh(this.shieldGeo, b.shieldMat); b.shield.scale.setScalar(b.size * 2.1); b.core.add(b.shield); root.add(b.core);
    // Le cœur et les éclats se visent et se frappent comme des cristaux : même geste, mêmes retours.
    const mk = (name, hp, rad, shards, g, mt) => ({ boss: b, type: def.shard, def: { name, hp, shards, tier: def.tier, color: def.color, emis: def.emis, respawn: 1e9 }, g, mat: mt, h: rad * 2, hp, alive: false, respawn: 0, shake: 0, flash: 0, grow: 1, given: 0, cyl: { off: true }, center: V(), rad, hits: 0 });
    b.coreE = mk(fin ? 'Cœur du Verrou' : 'Cœur du Gardien', b.coreMax, b.size * 1.05, 6, b.core, b.coreMat); b.coreE.onBreak = () => this.coreBroken(b);
    b.nodes = [];
    for (let i = 0; i < def.nodes; i++) {
      const nm = mat(new THREE.MeshStandardMaterial({ color: def.color, emissive: def.emis, emissiveIntensity: 0.7, roughness: 0.3, flatShading: true }));
      const h = fin ? 1.7 : 1.4, s = h / this.cm.size.y, mesh = new THREE.Mesh(this.cgeo, nm); mesh.scale.setScalar(s); mesh.position.set(-this.cm.center.x * s, -this.cm.center.y * s, -this.cm.center.z * s); mesh.castShadow = true;
      const g = new THREE.Group(); g.add(mesh); root.add(g);
      const e = mk(fin ? 'Éclat du Verrou' : 'Éclat du Gardien', def.nodeHp * m, h * 0.5, 2, g, nm); e.alive = true; e.i = i; e.onBreak = () => this.nodeBroken(b); b.nodes.push(e); G.crystals.push(e);
    }
    G.crystals.push(b.coreE);
    const hot = new THREE.Color(def.color).multiplyScalar(1.7);
    b.waves = [0, 1].map(() => { const wm = mat(new THREE.MeshBasicMaterial({ color: hot, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); const mesh = new THREE.Mesh(this.waveGeo, wm); mesh.rotation.x = -Math.PI / 2; mesh.position.set(c.x, c.y + 0.14, c.z); mesh.visible = false; root.add(mesh); return { mesh, mat: wm, on: false, r: 0, prev: 0, hit: false }; });
    const om = mat(new THREE.MeshBasicMaterial({ color: new THREE.Color(def.color).multiplyScalar(2.2), fog: false }));
    b.orbs = [0, 1, 2, 3].map(() => { const mesh = new THREE.Mesh(this.orbGeo, om); mesh.visible = false; root.add(mesh); return { mesh, on: false, p: V(), v: V(), life: 0 }; });
    b.cyl = { x: c.x, z: c.z, r: b.size + 0.25, y0: c.y, y1: c.y + 2.4, off: true }; G.world.cyls.push(b.cyl);
    b.bodyCyl = { x: c.x, z: c.z, r: b.bodyH * 0.2, y0: c.y, y1: c.y + b.bodyH * 0.8, off: false }; G.world.cyls.push(b.bodyCyl);
    return b;
  }

  regen(b) { for (const e of b.nodes) { e.alive = true; e.hp = e.def.hp; e.hits = 0; e.given = 0; e.mine = 0; e.grow = 0; } }
  quiet(b) { for (const w of b.waves) { w.on = false; w.mesh.visible = false; } for (const o of b.orbs) { o.on = false; o.mesh.visible = false; } b.tele = false; }
  wake(b) {
    const G = this.g; b.state = 'fight'; b.waveT = 2.4; b.orbT = 3.2; b.away = 0; b.anim = b.fig.play('Jump', true, 1.1); b.pose = 'once';
    if (!this.near(b)) return; // en histoire commune, un Gardien éveillé par un compagnon au loin ne fait pas de bruit ici
    G.audio.play('boss', { vol: 0.8 }); G.audio.thump(0.6, 50, 0.6); G.trauma = Math.min(1, G.trauma + 0.5); G.ui.toast(b.def.name + ' s\u2019éveille', 'warn', 'eveil' + b.id); G.say(b.def.final ? 'verrou' : 'bossWake');
  }
  near(b) { const p = this.g.player.pos; return Math.hypot(p.x - b.c.x, p.z - b.c.z) < 70 && Math.abs(p.y - b.c.y) < 30; }
  sleep(b) { b.state = 'sleep'; b.coreE.alive = false; b.coreHp = Math.max(1, Math.min(b.coreHp, b.coreE.hp > 0 ? b.coreE.hp : b.coreHp)); this.regen(b); this.quiet(b); }
  // En histoire commune, l'hôte tient le combat : chez un invité, un éclat ou un cœur brisé attend sa décision.
  nodeBroken(b) {
    if (this.g.guest()) return; if (b.state === 'sleep') this.wake(b);
    if (b.nodes.some(e => e.alive)) return;
    // Plus d'éclats : le bouclier tombe, le cœur descend à portée pour quelques secondes, du côté du joueur le plus proche.
    let T = null, bd = 1e9; for (const q of this.g.pty) { if (!q.ok) continue; const d = Math.hypot(q.x - b.c.x, q.z - b.c.z); if (d < bd) { bd = d; T = q; } }
    if (!T) T = this.g.pty[0]; const dx = T.x - b.c.x, dz = T.z - b.c.z, l = Math.hypot(dx, dz) || 1; b.ox = dx / l; b.oz = dz / l; this.open(b, b.def.open);
  }
  open(b, left) {
    const G = this.g, e = b.coreE; b.state = 'open'; b.openT = left; e.alive = true; e.hp = b.coreHp; e.hits = 0; b.coreHits = 0; this.quiet(b);
    if (this.near(b)) { G.audio.play('downed', { vol: 0.8 }); G.audio.chord([0, 5, 9], { vol: 0.1, base: 56 }); G.ui.toast('Bouclier tombé : frappez le cœur', 'gold', 'ouvert' + b.id); }
  }
  close(b) {
    const G = this.g, ce = b.coreE; b.coreHp = Math.max(1, ce.hp); ce.alive = false; this.regen(b); b.state = 'fight'; b.waveT = 1.6; if (G.target === ce) G.ui.target(null);
    if (this.near(b)) { G.audio.play('revive', { vol: 0.6 }); G.ui.toast('Le bouclier se referme', 'warn', 'ferme' + b.id); }
  }
  coreBroken(b) {
    const G = this.g, ce = b.coreE; if (G.guest()) { b.myKill = performance.now(); return; }
    b.cycle++; b.coreHp = b.coreMax; ce.hp = b.coreMax; ce.mine = 0; ce.given = 0;
    if (b.cycle >= b.def.cycles) { this.die(b, !!b.byNet); return; }
    this.phase(b);
  }
  phase(b) { const G = this.g; this.regen(b); b.state = 'fight'; b.waveT = 1.3; b.orbT = 2.6; if (this.near(b)) { G.audio.play('revive', { vol: 0.7 }); G.ui.toast(`${b.def.name} : phase ${b.cycle + 1} sur ${b.def.cycles}`, 'warn'); } }

  // ----- Histoire commune : état du combat annoncé par l'hôte, coups annoncés par les invités -----
  snapshot() {
    return this.list.map(b => { const ce = b.coreE; let m = 0; const hp = b.nodes.map((e, i) => { if (e.alive) m |= 1 << i; return Math.max(0, Math.round(e.hp / e.def.hp * 1000)); });
      return [b.id, b.state === 'dead' ? 3 : b.state === 'open' ? 2 : b.state === 'fight' ? 1 : 0, b.cycle, +(b.ang % 6.2832).toFixed(2), m, hp, Math.round((b.state === 'open' ? Math.max(ce.hp, 0) : b.coreHp) / b.coreMax * 1000), Math.round(b.openT * 10), Math.round(b.waveT * 100), +b.yaw.toFixed(2), +Math.atan2(b.ox, b.oz).toFixed(2)]; });
  }
  applyNet(list) {
    if (!Array.isArray(list)) return; const G = this.g, now = performance.now(), n = v => (typeof v === 'number' && isFinite(v) ? v : 0);
    for (const a of list) {
      if (!Array.isArray(a)) continue; const b = this.list.find(x => x.id === a[0]); if (!b || b.state === 'dead') continue;
      const st = n(a[1]) | 0, cyc = clamp(n(a[2]) | 0, 0, b.def.cycles), mask = n(a[4]) | 0, hps = Array.isArray(a[5]) ? a[5] : [], core = clamp(n(a[6]) / 1000, 0, 1), ce = b.coreE;
      if (st === 3) { this.die(b, !(b.myKill && now - b.myKill < 3000)); continue; }
      const want = st === 2 ? 'open' : st === 1 ? 'fight' : 'sleep';
      if (cyc !== b.cycle) { // le cœur a cédé : phase suivante
        if (cyc > b.cycle && this.near(b)) { G.particles.emit(b.core.position, { n: 70, color: b.def.color, speed: 9, up: 4, life: 0.9, size: 0.26, gravity: 12 }); G.audio.play('p_break', { vol: 0.5, rate: 0.9, rev: 0.4 }); }
        b.cycle = cyc; b.coreHp = b.coreMax; ce.hp = b.coreMax; ce.alive = false; ce.mine = 0; ce.given = 0; if (G.target === ce) G.ui.target(null); if (want !== 'sleep') this.phase(b);
      }
      if (want !== b.state) {
        if (want === 'sleep') this.sleep(b);
        else if (want === 'open') { const oa = n(a[10]); b.ox = Math.sin(oa); b.oz = Math.cos(oa); b.coreHp = Math.max(1, core * b.coreMax); for (const e of b.nodes) if (e.alive) G.netBreak(e); this.open(b, clamp(n(a[7]) / 10, 0.2, 30)); }
        else if (b.state === 'sleep') this.wake(b);
        else this.close(b);
      }
      if (b.state !== 'open') b.nodes.forEach((e, i) => {
        const up = mask >> i & 1, hp = clamp(n(hps[i]) / 1000, 0, 1) * e.def.hp;
        if (!up) { if (e.alive) G.netBreak(e); }
        else if (!e.alive) { if (now - (e.killT || 0) > 1500) { e.alive = true; e.hp = Math.max(hp, 0.001); e.hits = 0; e.given = 0; e.mine = 0; e.grow = 0; } }
        else if (hp < e.hp - 1e-6 && hp > 0) { e.hp = hp; e.flash = Math.max(e.flash, 0.6); }
      });
      if (b.state === 'open') { const hp = core * b.coreMax; b.openT = clamp(n(a[7]) / 10, 0, 30); if (ce.alive) { if (hp < ce.hp - 1e-6 && hp > 0) { ce.hp = hp; ce.flash = Math.max(ce.flash, 0.6); } } else if (now - (ce.killT || 0) > 1500) { ce.alive = true; ce.hp = Math.max(hp, 0.001); } }
      else b.coreHp = Math.max(1, core * b.coreMax);
      let da = n(a[3]) - b.ang % 6.2832; b.angErr = Math.atan2(Math.sin(da), Math.cos(da)); b.netYaw = n(a[9]);
      if (b.state === 'fight') { const w = n(a[8]) / 100; if (Math.abs(w - b.waveT) > 0.35) b.waveT = w; }
    }
  }
  // Chez l'hôte : coup d'un invité sur un éclat (n >= 0) ou sur le cœur (n < 0).
  remoteHit(id, n, d) {
    const b = this.list.find(x => x.id === id); if (!b || b.state === 'dead' || !(d > 0)) return; const e = n < 0 ? b.coreE : b.nodes[n | 0]; if (!e || !e.alive) return;
    e.hp -= Math.min(d, e.def.hp); e.hits++; e.shake = 1; e.flash = 1; if (e.hp <= 0) { b.byNet = true; this.g.netBreak(e); b.byNet = false; }
  }

  // remote : en coopération, le Gardien est tombé chez un autre joueur ; il tombe ici aussi, sans cinématique.
  // Chez un invité, don et prime viennent de l'hôte, qui tient la partie commune.
  die(b, remote) {
    const G = this.g, S = G.S, def = b.def, p = b.core.position, guest = G.guest(), perk = !guest && def.perk && !S.perk[def.perk] ? def.perk : null, bounty = guest ? 0 : Math.round(def.bounty * G.gain());
    b.state = 'dead'; b.dead = 0; for (const e of b.nodes) e.alive = false; b.coreE.alive = false; b.cyl.off = true; b.bodyCyl.off = true; this.quiet(b); b.fig.play('Death', true, 0.9);
    if (!guest) G.defi('gardiens', b.id); // en histoire commune, c'est l'hôte qui compte le Gardien et annonce sa chute
    G.particles.emit(tA.copy(b.c).setY(b.c.y + b.bodyH * 0.5), { n: 120, color: def.color, speed: 9, up: 4, life: 1.6, size: 0.3, gravity: 5 });
    S.boss[b.id] = 1; if (perk) S.perk[perk] = 1; S.flux += bounty; G.applyUpgrades();
    G.particles.emit(p, { n: 260, color: def.color, speed: 14, up: 5, life: 1.8, size: 0.32, gravity: 6 }); G.particles.emit(p, { n: 80, color: 0xffffff, speed: 20, life: 0.6, size: 0.2, gravity: 2, boost: 3 });
    G.rings.spawn(tA.copy(b.c).setY(b.c.y + 0.2), { color: def.color, r1: 22, dur: 1.2 }); G.rings.spawn(tB.copy(p), { color: 0xffffff, r1: 9, dur: 0.6 });
    if (perk) G.ui.toast('Don du Gardien : ' + PERKS[perk].name, 'gold'); if (bounty) G.ui.toast(`+${fmt(bounty)} ${FLUX}`, 'gold');
    if (remote) { G.audio.play('big_kill', { vol: 0.4 }); G.ui.toast(def.name + ' est tombé', 'gold'); if (G.target && G.target.boss === b) G.ui.target(null); G.refreshShop(); G.save.write(); G.syncHud(); return; }
    G.audio.play('big_kill', { vol: 0.9 }); G.audio.thump(0.9, 45, 1.2); G.audio.chord([0, 4, 7, 12, 16], { vol: 0.16, dur: 3.5, stagger: 0.12, base: 50 }); G.trauma = 1; G.fovKick = 8; G.ui.flash('#ffffff', 0.6);
    const back = V(0, 0, 0); for (let i = 0; i < 12; i++) G.spawnShard(b.coreE, p, back);
    if (def.final) G.ui.chapter('✦', 'LE VERROU CÈDE', 'Le Phare peut être rallumé.');
    else if (perk) G.ui.chapter('✦', PERKS[perk].name.toUpperCase(), PERKS[perk].desc);
    else G.ui.chapter('✦', 'GARDIEN VAINCU', guest ? 'Le don et la prime vont au groupe.' : bounty ? `Prime : ${fmt(bounty)} ${FLUX}` : '');
    G.say(def.line); G.cine = 3.5; G.ui.letterbox(true); G.ui.target(null); G.refreshShop(); G.save.write(); G.syncHud();
  }

  update(dt, t, playing) {
    const G = this.g, pl = G.player, dir = G.camera.getWorldDirection(tD), puppet = G.guest(); let bar = null, lit = null;
    for (const b of this.list) {
      if (b.state === 'dead') { if (b.root.visible) { b.dead += dt; const k = Math.max(0, 1 - b.dead * 1.6), kb = Math.max(0, 1 - Math.max(0, b.dead - 1.5) * 1.4); b.core.scale.setScalar(k); b.bubble.visible = false; b.fig.mixer.update(dt); b.fig.group.scale.setScalar(kb); b.fig.mat.emissiveIntensity = 0.2 + (1 - kb) * 3; for (const e of b.nodes) e.g.visible = false; if (kb <= 0) b.root.visible = false; } continue; }
      b.t += dt; const def = b.def, c = b.c, dx = pl.pos.x - c.x, dz = pl.pos.z - c.z, d = Math.hypot(dx, dz), dy = pl.pos.y - c.y;
      // Réveil et rendormissement suivent tous les joueurs présents (le joueur seul, ou le groupe d'une histoire commune, chez l'hôte).
      let T = null, td = 1e9, here = false, close = false, any = false;
      if (!puppet) for (const q of G.pty) { if (!q.ok) continue; any = true; const qx = q.x - c.x, qz = q.z - c.z, qd = Math.hypot(qx, qz), qy = Math.abs(q.y - c.y); if (qd < 30 && qy <= 14) here = true; if (qd < b.wakeR && qy < 4) close = true; if (qd < td) { td = qd; T = q; } }
      if (puppet) { if (b.angErr) { const k = Math.min(1, dt * 5); b.ang += b.angErr * k; b.angErr *= 1 - k; } }
      else if (b.state === 'sleep') { if (any && (close || b.nodes.some(e => !e.alive || e.hp < e.def.hp))) this.wake(b); }
      else { b.away = here ? 0 : b.away + dt; if (b.away > 4) this.sleep(b); }
      const asleep = b.state === 'sleep', open = b.state === 'open';
      // Éclats en orbite.
      b.ang += dt * (asleep ? 0.25 : 0.85 + b.cycle * 0.2); let alive = 0;
      for (const e of b.nodes) {
        const a = b.ang + e.i / b.nodes.length * 6.283, r = b.orbitR + Math.sin(t * 1.3 + e.i) * 0.25;
        e.center.set(c.x + Math.cos(a) * r, c.y + 1.35 + Math.sin(t * 2 + e.i * 1.7) * 0.18, c.z + Math.sin(a) * r); e.g.position.copy(e.center); e.g.rotation.set(0.5, t * 1.2 + e.i, 0.3);
        e.grow = damp(e.grow, e.alive ? 1 : 0, e.alive ? 5 : 16, dt); e.shake = damp(e.shake, 0, 9, dt); e.flash = damp(e.flash, 0, 7, dt); if (e.alive) alive++;
        e.g.visible = e.grow > 0.02; e.g.scale.setScalar(e.grow * (0.8 + 0.2 * e.hp / e.def.hp) * (1 + e.shake * 0.15 * Math.sin(t * 60)));
        e.mat.emissiveIntensity = (asleep ? 0.3 : 0.75) + e.flash * 1.6 + (e === G.target ? 0.3 : 0);
      }
      // Cœur : haut et protégé, ou bas et exposé.
      const ce = b.coreE; if (!open) b.phi -= dt * 0.22;
      b.coreY = damp(b.coreY, open ? 1.45 : b.coreH + (b.tele ? 0.5 : 0), open ? 8 : 4, dt); b.off = damp(b.off, open && !b.coreR ? b.bodyH * 0.22 + 1.7 : 0, open ? 9 : 5, dt); // le cœur tombe vite à portée : la fenêtre d'ouverture sert à frapper, pas à attendre
      b.core.position.set(c.x + Math.cos(b.phi) * b.coreR + b.ox * b.off, c.y + b.coreY + Math.sin(t * 1.4) * 0.12, c.z + Math.sin(b.phi) * b.coreR + b.oz * b.off); ce.center.copy(b.core.position);
      ce.shake = damp(ce.shake, 0, 9, dt); ce.flash = damp(ce.flash, 0, 7, dt);
      b.coreMesh.rotation.set(t * 0.5, t * 0.8, 0); b.coreMesh.scale.setScalar(b.size * (1 + ce.shake * 0.12 * Math.sin(t * 60) + (b.tele ? 0.12 * Math.sin(t * 40) : 0)));
      b.arcs.forEach((arc, i) => arc.rotation.set(t * (0.6 + i * 0.25) + i, t * (0.4 + i * 0.2), i * 1.3));
      b.shield.visible = !open && alive > 0; b.shieldMat.opacity = asleep ? 0.07 : 0.13 + 0.05 * Math.sin(t * 5); b.bubble.visible = b.shield.visible; b.bubbleMat.opacity = asleep ? 0.05 : 0.1 + 0.04 * Math.sin(t * 5 + 1);
      // Corps : il dort debout, suit le joueur du regard, annonce ses attaques par un geste, chancelle quand son bouclier tombe.
      // Le corps n'est dessiné et animé que s'il est devant la caméra et assez près : 6 000 à 7 700 triangles par Gardien, qui pèsent sur les petites machines.
      const fig = b.fig, seen = Math.hypot(d, dy) < (G.lite ? 40 : 170) && (d < 16 || dx * dir.x + dz * dir.z < d * 0.3); fig.group.visible = seen;
      if (!open && (puppet || T || d > 0.5)) { let da = (puppet && b.netYaw !== undefined ? b.netYaw : T && !T.me ? Math.atan2(T.x - c.x, T.z - c.z) : Math.atan2(dx, dz)) - b.yaw; da = Math.atan2(Math.sin(da), Math.cos(da)); b.yaw += da * Math.min(1, dt * (asleep ? 0.6 : 3)); fig.group.rotation.y = b.yaw; }
      b.anim -= dt; const want = asleep ? 'sleep' : open ? 'open' : 'idle';
      if (ce.hits !== b.coreHits) { b.coreHits = ce.hits; if (open) { b.anim = fig.play('HitReact', true, 1.4, 0.05); b.pose = 'once'; } }
      if (b.anim <= 0 && b.pose !== want) { b.pose = want; if (want === 'open') fig.play('HitReact', false, 0.45, 0.3); else fig.play('Idle', false, asleep ? 0.3 : 1, 0.3); }
      if (seen) fig.mixer.update(dt);
      fig.mat.emissiveIntensity = (asleep ? 0.05 : open ? 0.3 + 0.15 * Math.sin(t * 9) : 0.16) + ce.flash * 0.9 + (b.tele ? 0.35 : 0);
      b.coreMat.emissiveIntensity = (asleep ? 0.5 : open ? 2.2 : 1.2) + ce.flash * 2 + (b.tele ? 1.5 : 0) + (ce === G.target ? 0.3 : 0);
      b.cyl.x = b.core.position.x; b.cyl.z = b.core.position.z; b.cyl.off = !open;
      if (b.state === 'fight') {
        // Onde au sol : le cœur monte et vibre avant de la lâcher. Elle se franchit d'un saut.
        b.waveT -= dt;
        if (!b.tele && b.waveT < 0.9) { b.tele = true; G.audio.whoosh({ dur: 0.9, f0: 200, f1: 1600, vol: 0.16 }); b.anim = b.fig.play('Weapon', true, Math.max(0.6, (b.fig.dur('Weapon') || 1) / 1.25), 0.1); b.pose = 'once'; }
        if (b.waveT <= 0) { const w = b.waves.find(x => !x.on) || b.waves[0]; w.on = true; w.r = 0.6; w.prev = 0; w.hit = false; w.mesh.visible = true; b.waveT = def.wave * (1 - 0.1 * b.cycle); b.tele = false; G.audio.thump(0.5, 55, 0.5); G.audio.play('dash', { vol: 0.4, rate: 0.6 }); }
        if (def.orb) { b.orbT -= dt; if (b.orbT <= 0) { if (playing && d < 45) this.fire(b, pl); b.orbT = def.orb * (1 - 0.08 * b.cycle); if (!b.tele) { b.anim = b.fig.play('Punch', true, 1.3, 0.08); b.pose = 'once'; } } }
      } else if (open) { b.openT -= dt; if (b.openT <= 0 && !puppet) this.close(b); }
      const maxR = b.orbitR + 13;
      for (const w of b.waves) {
        if (!w.on) continue; w.prev = w.r; w.r += 9 * dt; if (w.r > maxR) { w.on = false; w.mesh.visible = false; continue; }
        w.mesh.scale.set(w.r, w.r, 1); w.mat.opacity = 0.95 * Math.sqrt(1 - w.r / maxR);
        if (Math.random() < dt * 40) { const a = Math.random() * 6.283; G.particles.emit(tA.set(c.x + Math.cos(a) * w.r, c.y + 0.2, c.z + Math.sin(a) * w.r), { n: 1, color: def.color, speed: 0.6, up: 2.5, life: 0.5, size: 0.16, gravity: 3 }); }
        if (!w.hit && playing && w.prev <= d + 0.35 && w.r >= d - 0.35) { w.hit = true; if (dy < 0.75 && dy > -1.5) G.hurt(dx, dz); }
      }
      for (const o of b.orbs) {
        if (!o.on) continue; o.life -= dt; o.p.addScaledVector(o.v, dt); o.mesh.position.copy(o.p);
        if (Math.random() < dt * 30) G.particles.emit(o.p, { n: 1, color: def.color, speed: 0.4, life: 0.35, size: 0.14, gravity: 0, boost: 1 });
        const hit = playing && Math.hypot(o.p.x - pl.pos.x, o.p.y - pl.pos.y - 1.0, o.p.z - pl.pos.z) < 0.95;
        if (hit) G.hurt(o.v.x, o.v.z, 0.8);
        if (hit || o.life <= 0 || o.p.y < c.y + 0.25) { o.on = false; o.mesh.visible = false; G.particles.emit(o.p, { n: 14, color: def.color, speed: 4, life: 0.4, size: 0.18, gravity: 4 }); }
      }
      if (!asleep) {
        const nodesPart = open ? 1 : 1 - alive / b.nodes.length, corePart = 1 - (open ? Math.max(ce.hp, 0) : b.coreHp) / b.coreMax;
        if (this.near(b)) bar = { name: def.name, frac: 1 - (b.cycle + 0.5 * nodesPart + 0.5 * corePart) / def.cycles, note: open ? 'Cœur exposé' : `Éclats : ${alive} sur ${b.nodes.length}` }; lit = b;
      }
    }
    if (!this.light) { /* qualité basse : pas de lumière de Gardien */ } else if (lit) { this.light.position.copy(lit.core.position); this.light.color.set(lit.def.color); this.light.intensity = damp(this.light.intensity, lit.state === 'open' ? 18 : 9, 4, dt); } else this.light.intensity = damp(this.light.intensity, 0, 4, dt);
    G.ui.boss(bar);
  }
  // Orbe lent, tiré vers l'endroit où le joueur sera dans un instant : un pas de côté suffit.
  fire(b, pl) {
    const G = this.g, o = b.orbs.find(x => !x.on); if (!o) return;
    o.on = true; o.life = 3.6; if (b.coreR) o.p.copy(b.core.position); else o.p.set(b.c.x + Math.sin(b.yaw) * 0.5, b.c.y + b.bodyH + 0.7, b.c.z + Math.cos(b.yaw) * 0.5); // part d'au-dessus de la tête : le joueur a le temps de s'écarter, même au pied du géant o.mesh.visible = true;
    tA.set(pl.pos.x + pl.vel.x * 0.35, pl.pos.y + 1.0, pl.pos.z + pl.vel.z * 0.35).sub(o.p); o.v.copy(tA).normalize().multiplyScalar(11);
    G.audio.play('shoot', { vol: 0.45, rate: 0.7 });
  }
}
