// Jeu : récolte, éclats, outil en main, Balise (vente), étals (achats), rampes, Phare, récit.
import * as THREE from 'three';
import { models, spawn, spawnAnimated } from './assets.js';
import { TOOLS, CRYSTALS, CRYSTAL_ORDER, UPGRADES, BEACON, PHARE_COST, LINES, TERMINALS, FLUX, FORGE, PERKS, BOOSTS, GADGETS, SHIELD, DEFIS, TENT, clamp, lerp, damp, smooth, fmt } from './data.js';
import { Bosses } from './boss.js';
import { Sentinels, flushFigures } from './foes.js';
import { enigme, enigmeTente } from './enigmes.js';
import { roman } from './world.js';
import { lightColumn } from './fx.js';
import { applyDetail, dclone } from './detail.js';
import { PLAYER } from './player.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const tmpA = V(), tmpB = V(), tmpC = V(), tmpQ = new THREE.Quaternion(), tmpM = new THREE.Matrix4(), tmpS = V(), UP = V(0, 1, 0);
const KEYS = [ // geste de frappe : repos, armé, impact, tenue, retour
  { t: 0, rx: 0, rz: 0, ry: 0, px: 0, py: 0, pz: 0 }, { t: 0.2, rx: 0.7, rz: -0.14, ry: 0.14, px: 0.03, py: 0.08, pz: 0.05 },
  { t: 0.44, rx: -0.95, rz: 0.34, ry: -0.3, px: -0.24, py: 0.13, pz: -0.22 }, { t: 0.6, rx: -0.84, rz: 0.3, ry: -0.26, px: -0.22, py: 0.1, pz: -0.18 }, { t: 1, rx: 0, rz: 0, ry: 0, px: 0, py: 0, pz: 0 },
];
const IMPACT_T = 0.42;
const mmss = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

export class Game {
  constructor(c) { Object.assign(this, c); this.crystals = []; this.shards = []; this.pedestals = []; this.pads = []; this.queue = []; this.t = 0; this.trauma = 0; this.fovKick = 0; this.combo = 0; this.comboT = 0; this.pickCombo = 0; this.pickT = 0; this.intensity = 0; this.selling = null; this.target = null; this.cine = 0; this.hubCyls = []; this.hubTops = []; this.hurtT = 0; this.safe = null; this.coop = null; this.pend = []; this.sellSeq = 0; this.snap = { f: 0, s: 0 }; this.relaisCd = 0; this.ondeCd = 0; this.grapCd = 0; this.fxT = 0; this.steleT = 0; this.riddle = null; this.glowK = 1; this.grab = null; this.zip = null; this.zapT = 0; this.ropeT = 0; this.actK = 0; this.actN = 0; this.netQ = new Map(); this.spots = []; this.invT = 0; this.life = null; this.pty = [{ id: '', me: true, x: 0, y: 0, z: 0, ok: false }]; }

  get S() { return this.save.data; }
  bagCount() { return this.S.bag.reduce((a, b) => a + b, 0); }
  bagCap() { return UPGRADES.sac.levels[this.S.up.sac].cap; }
  // Afflux : la valeur des éclats ramassés pendant le boost est comptée une seconde fois (S.bonus), jusqu'à la vente.
  bagValue() { return Math.round((this.S.bag.reduce((a, n, i) => a + n * CRYSTALS[CRYSTAL_ORDER[i]].value, 0) + (this.S.bonus || 0)) * this.gain()); }
  // D'un archipel au suivant : cristaux plus denses (mult), éclats mieux payés (gain), Phare plus cher. Surcharge : dégâts de tous les outils.
  mult() { return this.world.spec.mult || 1; }
  gain() { const n = this.world.spec.n || 1; return this.mult() * (1 + 0.15 * (n - 1)); }
  phareCost() { const n = this.world.spec.n || 1; return Math.round(PHARE_COST * this.mult() * (1 + 0.25 * (n - 1)) / 1000) * 1000; }
  power() { return Math.pow(FORGE.step, this.S.up.forge || 0) * (this.boostOn('ardeur') ? 2 : 1); }
  race() { return !!this.world.spec.race; }
  magnetR() { const d = this.S.droneOff ? 0 : this.S.gad.drone | 0; return Math.max(UPGRADES.aimant.levels[this.S.up.aimant].r, d > 0 && !this.race() ? GADGETS.drone.range[d - 1] : 0); }
  law() { return this.world.law || {}; }
  worldN() { return this.world.spec.n || 1; }
  guest() { return !!(this.coop && this.coop.guest); }
  // Joueurs présents : le joueur local et, chez l'hôte d'une histoire commune, ses compagnons (position reçue du réseau).
  // ok : en état d'être visé (en jeu, pas en cours de rappel).
  party(playing) { const l = this.pty, me = l[0], p = this.player.pos; l.length = 1; me.x = p.x; me.y = p.y; me.z = p.z; me.ok = playing && this.rescue <= 0; if (this.coop && this.coop.others) for (const o of this.coop.others()) l.push(o); return l; }
  boostOn(k) { return (this.S.boost[k] || 0) > 0; }
  boostCost(k) { const c = BOOSTS[k].cost; return Math.round(c[Math.min(this.S.level, c.length - 1)] * this.gain()); }
  // Bouclier : il vaut pour l'archipel où il a été gagné. Une charge par coup encaissé.
  shieldMax() { return Math.min(SHIELD.max, SHIELD.base + this.worldN() - 1); }
  shieldN() { const s = this.S.shield; return s && s.w === (this.S.world || 1) && !this.race() ? Math.max(0, s.n | 0) : 0; }
  tool() { return TOOLS[this.S.tool]; }

  build() {
    const { scene, world } = this;
    // ----- Éclats (ramassables) : un seul maillage instancié, couleur par instance -----
    const sgeo = models.gem_pink.scene.getObjectByProperty('isMesh', true).geometry.clone(); sgeo.deleteAttribute('color'); const gm = models.gem_pink; sgeo.translate(-gm.center.x, -gm.center.y, -gm.center.z); sgeo.scale(0.3 / gm.size.y, 0.3 / gm.size.y, 0.3 / gm.size.y);
    this.shardMesh = new THREE.InstancedMesh(sgeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), 600); this.shardMesh.frustumCulled = false; this.shardMesh.count = 0; scene.add(this.shardMesh);
    this.shardCol = CRYSTAL_ORDER.map(k => new THREE.Color(CRYSTALS[k].color).lerp(new THREE.Color(CRYSTALS[k].emis), 0.3).multiplyScalar(1.3));
    // ----- Outil en main (scène dédiée, rendue par-dessus) -----
    this.vm = { pivot: new THREE.Group(), swing: -1, variant: 1, hit: false, hitstop: 0, equip: 1, bob: 0, lagX: 0, lagY: 0, dip: 0, kick: 0, tool: null, beamOn: false, tick: 0, cd: 0 };
    this.vmScene.add(this.vm.pivot); this.vmScene.add(new THREE.HemisphereLight(0xdfe6ff, 0xffb48f, 2.6));
    this.vmSun = new THREE.DirectionalLight(0xffd0a0, 3.0); this.vmScene.add(this.vmSun); this.vmGlow = new THREE.PointLight(0x7fe9ff, 0, 3, 2); this.vmGlow.position.set(0.1, -0.1, -0.6); this.vmScene.add(this.vmGlow);
    this.setTool(this.S.tool, true);
    // Rayon de la foreuse.
    const bm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 8, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 3.2, 4), transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    const bm2 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1, 8, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 0.7, 1.2), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.beam = new THREE.Group(); this.beam.add(bm, bm2); this.beam.visible = false; scene.add(this.beam);
    this.flashLight = new THREE.PointLight(0x9fe8ff, 0, 16, 2); scene.add(this.flashLight);
    this.lumenLight = new THREE.PointLight(0xbfe8ff, 1.1, 11, 2); scene.add(this.lumenLight);
    this.buildBeacon(); this.buildShop(); this.buildPads(); this.buildPhare(); this.buildGate(); this.buildGadgets(); this.bosses = new Bosses(this); this.sentinels = new Sentinels(this);
    // Lumen, visible à l'écran-titre.
    const f = spawnAnimated('hooded_adventurer', 1.85, 'Idle_Sword'); f.group.position.copy(world.anchors.spawn).add(V(0.8, 0, -4.5)); f.group.rotation.y = Math.PI + 0.25; scene.add(f.group); world.staticMixers.push(f.mixer); this.figure = f.group;
    this.loadWorld(); this.refreshShop(); this.applyUpgrades();
  }

  // Après un changement d'archipel : cristaux, cibles des rampes, Phare, Passage, Gardiens. La Balise et les étals ne bougent pas.
  loadWorld() {
    const { scene, world } = this, L = this.law(); this.sentinels.clear(); this.bosses.clear(); flushFigures(); this.clearSpots();
    const pvp = this.crystals.filter(c => c.pvp); for (const c of this.crystals) if (!c.pvp) { scene.remove(c.g); c.mat.dispose(); } this.crystals.length = 0; for (const c of pvp) this.crystals.push(c); this.netQ.clear(); const m = this.mult();
    this.player.gravK = L.grav || 1; this.glowK = L.night ? 1.9 : 1;
    const cgeo = models.crystal.scene.getObjectByProperty('isMesh', true).geometry, cm = models.crystal;
    const HS = { pale: 1.5, vif: 1.9, dense: 2.4, solaire: 2.9, coeur: 3.8 };
    const mk = sp => {
      // La loi de l'archipel change la tenue et le rendement des cristaux (sauf les Cœurs de Veilleur).
      const C0 = CRYSTALS[sp.type], lawed = sp.type !== 'coeur' && (L.hp || L.shards);
      const def = m === 1 && !lawed ? C0 : Object.assign({}, C0, { hp: C0.hp * m * (lawed ? L.hp || 1 : 1), shards: lawed ? Math.max(1, Math.round(C0.shards * (L.shards || 1))) : C0.shards }), h = HS[sp.type] * sp.s, s = h / cm.size.y;
      const mat = new THREE.MeshStandardMaterial({ color: def.color, emissive: def.emis, emissiveIntensity: 0.4, roughness: 0.3, metalness: 0, flatShading: true });
      const mesh = new THREE.Mesh(cgeo, mat); mesh.castShadow = true; const g = new THREE.Group(); mesh.scale.setScalar(s); mesh.position.set(-cm.center.x * s, -cm.min.y * s, -cm.center.z * s); g.add(mesh);
      g.position.set(sp.x, sp.y, sp.z); g.rotation.y = sp.rot; scene.add(g);
      const cyl = { x: sp.x, z: sp.z, r: 0.5 * h / 1.7 + 0.15, y0: sp.y, y1: sp.y + h * 0.8 }; world.cyls.push(cyl);
      const c = { type: sp.type, def, g, mat, h, hp: def.hp, alive: true, respawn: 0, shake: 0, flash: 0, grow: 1, given: 0, cyl, center: V(sp.x, sp.y + h * 0.48, sp.z), rad: h * 0.5, hits: 0, island: sp.island }; this.crystals.push(c); return c;
    };
    for (const sp of world.crystalSpots) mk(sp);
    // Mission des Cœurs : un archipel n'en porte qu'un. Trois de plus sont posés sur les lieux libres des îles prévues.
    if (world.spec.defi === 'coeurs' && !this.race()) for (const id of DEFIS.coeurs.at) { const v = world.sites && world.sites[id] && world.sites[id][0]; if (v) mk({ type: 'coeur', x: v.x, y: v.y, z: v.z, s: 0.9, rot: v.x * 1.7 % 6.283, island: id }).mission = true; }
    for (const c of this.hubCyls) world.cyls.push(c); for (const t of this.hubTops) world.tops.push(t);
    const bc = world.anchors.beacon;
    this.pads.forEach((pad, i) => { const isl = world.byId(['A', 'D', 'G'][i]), a = Math.atan2(bc.z - isl.z, bc.x - isl.x); pad.target = V(isl.x + Math.cos(a) * isl.r * 0.35, isl.y + 0.5, isl.z + Math.sin(a) * isl.r * 0.35); pad.T = 2.2 + Math.hypot(pad.target.x - pad.pos.x, pad.target.z - pad.pos.z) / 55 + (isl.y > 40 ? 0.9 : isl.y > 15 ? 0.6 : 0); pad.name = isl.name; pad.shown = undefined; });
    const S4 = world.byId('S'), ph = this.phare; ph.g.position.set(S4.x, S4.y, S4.z); ph.pos.set(S4.x, S4.y, S4.z); world.cyls.push({ x: S4.x, z: S4.z, r: 2.6, y0: S4.y, y1: S4.y + 12 }); world.tops.push({ x: S4.x, z: S4.z, r: 3.8, y: S4.y + 0.6 });
    const ga = 0.3 + Math.PI / 8 + Math.PI, gt = this.gate; gt.pos.set(S4.x + Math.cos(ga) * 10.6, S4.y, S4.z + Math.sin(ga) * 10.6); gt.g.position.copy(gt.pos); gt.g.rotation.y = -ga + Math.PI / 2;
    for (const sh of this.shards) sh.on = false; this.target = null; this.grab = null; this.lastTarget = undefined; this.ui.target(null); this.safe = null;
    this.bosses.load(); this.sentinels.load(); this.buildMission();
  }

  // Après un chargement ou une nouvelle partie : remet la scène en accord avec la sauvegarde.
  resync() {
    const S = this.S; this.setTool(S.tool, true); this.applyUpgrades(); for (const s of this.shards) s.on = false; this.selling = null;
    this.queue.length = 0; this.linePlaying = false; this.lineWait = undefined; this.audio.hush(); this.cine = 0; this.endT = 0; this.rescue = 0; this.rescued = false; this.ui.letterbox(false); this.ui.fade(false);
    const ph = this.phare; if (S.phare) this.lightPhare(true); else { ph.beam.visible = false; ph.light.intensity = 0; ph.coreMat.emissiveIntensity = 0.05; ph.coreMat.color.set(0x2a2433); ph.lit = 0; }
    for (const c of this.crystals) { if (c.boss || c.foe || c.pvp) continue; c.alive = true; c.hp = c.def.hp; c.hits = 0; c.given = 0; c.respawn = 0; c.cyl.off = false; }
    this.bosses.load(); this.sentinels.load(); this.clearSpots(); this.buildMission(); this.invT = 0; this.gate.g.visible = !!S.phare && !this.race(); this.safe = null; this.hurtT = 0;
    this.ondeCd = 0; this.grapCd = 0; this.relaisCd = 0; this.steleT = 0; this.riddle = null; this.grab = null; this.zip = null; this.pend.length = 0; this.gadKey = ''; this.defiState();
    for (const pad of this.pads) pad.shown = undefined;
    this.ring = 0; this.combo = 0; this.intensity = 0; this.trauma = 0; this.lastTarget = undefined; this.shopQuiet = true; this.refreshShop(); this.shopQuiet = false; this.syncHud();
  }
  // Une vente en cours est créditée d'un coup (avant de quitter ou de sauvegarder).
  flushSale() { const sl = this.selling; if (!sl) return; const rest = sl.value - sl.paid; sl.paid = sl.value; if (this.guest()) this.coopFlux(); else { this.S.flux += rest; this.S.sold += rest; } this.selling = null; this.checkLevel(); this.refreshShop(); this.syncHud(); }

  applyUpgrades() {
    const S = this.S, solo = !this.race(); this.player.canDouble = S.up.bottes > 0; this.player.canDash = S.up.dash > 0; this.player.canGlide = !!S.perk.plane;
    this.canOnde = solo && S.gad.onde > 0; this.canGrap = solo && S.gad.grappin > 0; if (this.world.grabMesh) this.world.grabMesh.visible = this.canGrap;
  }

  // ---------- Outil ----------
  setTool(id, silent) {
    const T = TOOLS[id], vm = this.vm; if (vm.tool) vm.pivot.remove(vm.tool);
    const m = models[T.model], g = new THREE.Group(), inner = m.scene.clone(true);
    const cfg = { // h : hauteur à l'écran, grip : point de prise (fraction de la hauteur), rot : orientation du modèle, rest : pose au repos
      axe: { h: 0.34, grip: 0.22, rot: [0, 0.75, -0.42], sw: 1, slash: 1, rest: { x: 0.37, y: -0.36, z: -0.7, rx: -0.25, ry: -0.2, rz: 0.12 } },
      sword: { h: 0.74, grip: 0.12, rot: [0, 0.45, 0], sw: 0.72, slash: 1.9, rest: { x: 0.36, y: -0.42, z: -0.72, rx: -0.5, ry: -0.2, rz: 0.3 } },
      greatsword: { h: 1.0, grip: 0.1, rot: [0, 0.45, 0], sw: 0.6, slash: 2.2, rest: { x: 0.38, y: -0.46, z: -0.78, rx: -0.62, ry: -0.2, rz: 0.36 } },
      blaster_k: { h: 0.15, grip: 0.5, rot: [0, 0, 0], sw: 1, slash: 1, rest: { x: 0.24, y: -0.2, z: -0.56, rx: 0, ry: 0.06, rz: 0 } },
    }[T.model];
    const s = cfg.h / m.size.y; inner.scale.setScalar(s); inner.position.set(-m.center.x * s, (-m.min.y - m.size.y * cfg.grip) * s, -m.center.z * s);
    inner.traverse(o => { if (o.isMesh) { o.material = dclone(o.material); o.castShadow = false; o.receiveShadow = false; if (id >= 2) { o.material.emissive = new THREE.Color([0, 0, 0x1fa8d8, 0x7a3cff, 0xff9a1f][id]); o.material.emissiveIntensity = [0, 0, 0.25, 0.2, 0.08][id]; } o.material.roughness = 0.55; o.material.metalness = 0; } });
    const holder = new THREE.Group(); holder.rotation.set(...cfg.rot); holder.add(inner); g.add(holder); vm.pivot.add(g); vm.tool = g; vm.cfg = cfg; vm.equip = silent ? 1 : 0; vm.swing = -1;
    this.vmGlow.color.set([0, 0xffffff, 0x7fe9ff, 0xb48cff, 0xffc266][id]); this.vmGlow.intensity = [0, 0, 0.05, 0.08, 0.04][id];
    this.audio.stopBeam(); vm.beamOn = false; if (this.beam) this.beam.visible = false;
  }

  // ---------- Balise ----------
  buildBeacon() {
    const { scene, world } = this, p = world.anchors.beacon, g = new THREE.Group(); g.position.copy(p);
    const stone = applyDetail(new THREE.MeshStandardMaterial({ color: 0xe6d3c4, roughness: 0.9, flatShading: true }), 'roche');
    const base = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.8, 0.5, 10), stone); base.position.y = 0.25; base.receiveShadow = true; base.castShadow = true; g.add(base);
    const step = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.4, 0.4, 10), stone); step.position.y = 0.7; step.castShadow = true; step.receiveShadow = true; g.add(step);
    const glow = new THREE.MeshStandardMaterial({ color: 0x0c1a2a, emissive: 0x4fdcff, emissiveIntensity: 2.2 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.75, 0.07, 6, 48), glow); ring.rotation.x = Math.PI / 2; ring.position.y = 0.53; g.add(ring);
    this.beaconArcs = []; for (let i = 0; i < 3; i++) { const a = new THREE.Mesh(new THREE.TorusGeometry(1.5 + i * 0.42, 0.05, 6, 40, Math.PI * (1.1 - i * 0.2)), glow); a.position.y = 3.1; g.add(a); this.beaconArcs.push(a); }
    this.beaconCoreMat = new THREE.MeshStandardMaterial({ color: 0xdff8ff, emissive: 0x6fe4ff, emissiveIntensity: 1.2, roughness: 0.15, flatShading: true });
    this.beaconCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), this.beaconCoreMat); this.beaconCore.position.y = 3.1; this.beaconCore.castShadow = true; g.add(this.beaconCore);
    this.beaconBeam = lightColumn(0.75, 140, 0x7fe9ff, 0.2); this.beaconBeam.position.y = 3.6; g.add(this.beaconBeam);
    this.beaconLight = new THREE.PointLight(0x7fe9ff, 10, 34, 2); this.beaconLight.position.y = 3.2; g.add(this.beaconLight);
    scene.add(g); this.beacon = g; this.beaconPulse = 0; this.beaconPos = p.clone(); this.beaconCorePos = p.clone().add(V(0, 3.1, 0));
    this.hubCyls.push({ x: p.x, z: p.z, r: 2.3, y0: 0, y1: 1.2 }); this.hubTops.push({ x: p.x, z: p.z, r: 3.5, y: 0.5 });
  }
  beaconStrength() { return this.S.phare ? 1.5 : 0.22 + this.S.level * 0.3 + (this.S.sold > 0 ? 0.1 : 0); }

  // ---------- Étals : outils et améliorations posés sur des socles, visibles en 3D ----------
  buildShop() {
    const { scene, world } = this, b = world.anchors.beacon;
    // Seize places à 20° autour de la Balise. La dernière, côté camp, reste libre : c'est l'entrée du parvis.
    const items = [{ kind: 'stele' }, { kind: 'boost', id: 'afflux' }, { kind: 'boost', id: 'ardeur' }, { kind: 'tool', id: 2 }, { kind: 'tool', id: 3 }, { kind: 'tool', id: 4 }, { kind: 'up', id: 'forge' }, { kind: 'up', id: 'sac' }, { kind: 'up', id: 'aimant' }, { kind: 'up', id: 'bottes' }, { kind: 'up', id: 'dash' }, { kind: 'gad', id: 'drone' }, { kind: 'gad', id: 'onde' }, { kind: 'gad', id: 'grappin' }, { kind: 'gad', id: 'relais' }];
    const metal = applyDetail(new THREE.MeshStandardMaterial({ color: 0x3a3f5c, roughness: 0.45, metalness: 0.6, flatShading: true }), 'metal'), stone = applyDetail(new THREE.MeshStandardMaterial({ color: 0xe6d3c4, roughness: 0.9, flatShading: true }), 'roche');
    const baseGeo = new THREE.CylinderGeometry(0.72, 0.95, 0.9, 8), ringGeo = new THREE.TorusGeometry(0.78, 0.05, 6, 32);
    const fit = (name, D) => { const m = models[name]; return D * m.size.y / Math.max(m.size.x, m.size.y, m.size.z); }; // plus grande dimension : D mètres
    items.forEach((it, i) => {
      const phi = (-150 + i * 20) * Math.PI / 180, R = 10.8, x = b.x + Math.sin(phi) * R, z = b.z - Math.cos(phi) * R, g = new THREE.Group(); g.position.set(x, 0, z);
      const stele = it.kind === 'stele', col = it.kind === 'tool' ? 0x4fdcff : it.kind === 'up' ? 0xffc266 : it.kind === 'boost' ? BOOSTS[it.id].color : it.kind === 'gad' ? 0xc19bff : 0xbfe8ff;
      const ringMat = new THREE.MeshStandardMaterial({ color: 0x101522, emissive: col, emissiveIntensity: 2 }); let item, holder = null, halo;
      if (stele) { // Stèle des Veilleurs : un monument, pas un étal. On y gagne le bouclier contre une énigme.
        const base = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.55, 0.5, 8), stone); base.position.y = 0.25; base.castShadow = true; base.receiveShadow = true; g.add(base);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.06, 6, 36), ringMat); ring.rotation.x = Math.PI / 2; ring.position.y = 0.53; g.add(ring);
        halo = lightColumn(1.1, 6, col, 0.45); halo.position.y = 0.53; g.add(halo);
        item = spawn('obelisk', 3.3); item.position.y = 0.5; item.traverse(o => { if (o.isMesh) { o.material = dclone(o.material); o.material.color.set(0xe4ecff); o.material.emissive = new THREE.Color(0x4f9dff); o.material.emissiveIntensity = 0.3; } }); g.add(item);
      } else {
        const base = new THREE.Mesh(baseGeo, metal); base.position.y = 0.45; base.castShadow = true; base.receiveShadow = true; g.add(base);
        const ring = new THREE.Mesh(ringGeo, ringMat); ring.rotation.x = Math.PI / 2; ring.position.y = 0.92; g.add(ring);
        halo = lightColumn(0.62, 3.2, col, 0.5); halo.position.y = 0.92; g.add(halo);
        const name = it.kind === 'tool' ? TOOLS[it.id].model : it.kind === 'boost' ? BOOSTS[it.id].model : it.kind === 'gad' ? GADGETS[it.id].model : it.id === 'forge' ? FORGE.model : UPGRADES[it.id].model;
        const mh = it.kind === 'tool' ? [0, 0, 1.25, 1.6, 0.55][it.id] : it.kind === 'up' ? { sac: 0.75, aimant: 0.8, bottes: 1.1, dash: 0.75, forge: 0.9 }[it.id] : fit(name, { afflux: 0.75, ardeur: 0.8, drone: 1.0, onde: 1.05, grappin: 1.0, relais: 0.95 }[it.id]);
        item = spawn(name, mh); holder = new THREE.Group(); item.position.y = -mh / 2; if (it.kind === 'tool' && it.id < 4) holder.rotation.z = 0.35; holder.add(item); holder.position.y = 2.0; g.add(holder);
        item.traverse(o => { if (o.isMesh) { o.material = dclone(o.material); if (it.id === 'aimant') { o.material.vertexColors = false; o.material.color.set(0xffd98a); o.material.emissive = new THREE.Color(0xff9a1f); o.material.emissiveIntensity = 0.6; } } });
      }
      scene.add(g); const cyl = { x, z, r: stele ? 1.4 : 1.0, y0: 0, y1: stele ? 3.7 : 1.6 }; this.hubCyls.push(cyl);
      this.pedestals.push({ ...it, g, holder, item, ringMat, halo, pos: V(x, 0, z), label: this.ui.makeLabel(), col, cyl, lh: stele ? 4.4 : 3.25 });
    });
  }
  // Drone récolteur, éclair du drone, corde du grappin.
  buildGadgets() {
    const m = models.miner_ship, d = spawn('miner_ship', 0.85 * m.size.y / Math.max(m.size.x, m.size.y, m.size.z));
    d.traverse(o => { if (o.isMesh) { o.castShadow = false; o.material = dclone(o.material); o.material.emissive = new THREE.Color(0x4fdcff); o.material.emissiveIntensity = 0.3; } }); d.visible = false; this.scene.add(d);
    this.drone = { g: d, pos: V(), zapT: 0 }; this.zapTo = V(); this.ropeTo = V();
    const geo = new THREE.CylinderGeometry(0.035, 0.035, 1, 6, 1, true), line = col => { const l = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); l.visible = false; l.frustumCulled = false; this.scene.add(l); return l; };
    this.zapLine = line(new THREE.Color(1.2, 2.6, 3.2)); this.rope = line(new THREE.Color(3, 2.2, 0.8));
  }
  stretch(mesh, a, b, w = 1) { const d = tmpS.copy(b).sub(a), len = d.length() || 1e-3; mesh.position.copy(a).addScaledVector(d, 0.5); mesh.quaternion.setFromUnitVectors(UP, d.multiplyScalar(1 / len)); mesh.scale.set(w, len, w); }
  shopState(p) {
    const S = this.S;
    if (p.kind === 'stele') { const n = this.shieldN(), max = this.shieldMax(); return n >= max ? { name: 'Stèle des Veilleurs', desc: `Bouclier complet : ${max} coups encaissés.`, owned: true, plain: true, keep: true } : { name: 'Stèle des Veilleurs', desc: `Une énigme à résoudre contre un bouclier (${max} coups encaissés).`, plain: true, keep: true }; }
    if (p.kind === 'boost') { const B = BOOSTS[p.id], left = S.boost[p.id] || 0, cost = this.boostCost(p.id); if (left > B.dur) return { name: B.name, desc: `Actif encore ${mmss(left)}. Déjà prolongé au maximum.`, cost, locked: true }; return { name: B.name, desc: left > 0 ? `Actif encore ${mmss(left)}. En racheter un le prolonge.` : B.desc, cost }; }
    if (p.kind === 'gad') { // Un gadget n'apparaît qu'à son palier ; son niveau ne dépasse pas ce que l'archipel permet.
      const Gd = GADGETS[p.id], lv = S.gad[p.id] || 0, max = Gd.cost.length, n = this.worldN(), many = max > 1;
      if (!lv && (n < Gd.world || S.level < Gd.need)) return { name: Gd.name, owned: true, hidden: true };
      if (lv >= max) return { name: Gd.name + (many ? ' ' + lv : ''), desc: Gd.desc(lv - 1), owned: true };
      if (lv > n - Gd.world) return { name: Gd.name + ' ' + lv, desc: Gd.desc(lv - 1) + ` Niveau ${lv + 1} à l\u2019archipel ${roman(Gd.world + lv)}.`, owned: true };
      return { name: Gd.name + (many ? ' ' + (lv + 1) : ''), desc: Gd.desc(lv), cost: Gd.cost[lv] };
    }
    if (p.kind === 'tool') { const T = TOOLS[p.id]; if (S.tool >= p.id) return { name: T.name, desc: T.desc, owned: true }; if (S.tool < p.id - 1) return { name: T.name, desc: 'Il faut d\u2019abord : ' + TOOLS[p.id - 1].name + '.', cost: T.cost, locked: true }; return { name: T.name, desc: T.desc, cost: T.cost }; }
    if (p.id === 'forge') { const lv = S.up.forge || 0, cost = FORGE.cost(lv), tot = Math.pow(FORGE.step, lv + 1); if (S.tool < 4) return { name: FORGE.name, desc: 'Il faut d\u2019abord : ' + TOOLS[4].name + '.', cost, locked: true }; return { name: FORGE.name + ' ' + (lv + 1), desc: `Tous les outils frappent ${String(FORGE.step).replace('.', ',')} fois plus fort (total × ${tot >= 100 ? fmt(tot) : tot.toFixed(1).replace('.', ',')}). Sans limite.`, cost }; }
    const U = UPGRADES[p.id], lv = S.up[p.id], next = U.levels[lv + 1]; const many = U.levels.length > 2;
    if (!next) return { name: U.name + (many ? ' ' + (lv + 1) : ''), desc: U.desc(U.levels[lv]), owned: true };
    return { name: U.name + (many ? ' ' + (lv + 2) : ''), desc: U.desc(next), cost: next.cost };
  }
  refreshShop() {
    for (const p of this.pedestals) {
      const st = this.shopState(p), hid = !!st.hidden; p.st = st;
      if (p.hidden !== hid) { if (p.hidden === true && !this.shopQuiet) this.ui.toast('Nouveau à la Balise : ' + st.name, 'gold'); p.hidden = hid; p.g.visible = !hid; p.cyl.off = hid; }
      if (hid) continue; this.ui.setLabel(p.label, st, this.S.flux); const dim = !!st.owned && !st.keep; if (p.dim !== dim) { p.dim = dim; p.item.traverse(o => { if (o.isMesh) { o.material.transparent = dim; o.material.opacity = dim ? 0.28 : 1; } }); }
      p.ringMat.emissiveIntensity = st.owned ? 0.5 : st.locked ? 0.7 : 2; p.halo.visible = !st.owned;
    }
    if (this.phare) this.ui.setLabel(this.phare.label, this.S.phare ? { name: 'Le Phare', desc: 'Rallumé.', owned: true } : this.bosses.locked() ? { name: 'Le Phare', desc: 'Tenu éteint par le Verrou de Vehl.', owned: true, plain: true } : { name: 'Rallumer le Phare', desc: 'Rend au ciel la lumière récoltée.', cost: this.phareCost() }, this.S.flux);
    this.refreshObjective();
  }
  refreshObjective() {
    const S = this.S; let txt = '';
    const opts = this.pedestals.filter(p => !p.hidden && p.kind !== 'boost' && p.kind !== 'stele').map(p => p.st).filter(st => st && !st.owned && !st.locked).sort((a, b) => a.cost - b.cost);
    if (S.sold === 0 && this.bagCount() === 0) txt = 'Frappez un cristal pour récolter des éclats';
    else if (S.sold === 0) txt = 'Portez les éclats à la Balise';
    else if (opts.length) txt = `Prochain achat : ${opts[0].name} — ${fmt(opts[0].cost)} ${FLUX}`;
    else if (!S.phare) txt = `Rallumez le Phare au sommet — ${fmt(this.phareCost())} ${FLUX}`;
    else txt = 'Phare rallumé. Le Passage, à son pied, mène à l\u2019archipel suivant.';
    if (this.race()) txt = 'Course : le premier au Phare, tout en haut, l\u2019emporte';
    else { const d = this.defiState(), tr = this.trial; if (tr) txt = `Épreuve du sablier : rejoignez ${tr.name} — ${Math.ceil(tr.t)} s`; else if (d && !d.done) txt += `\nMission : ${DEFIS[d.k].txt(this.defiNeed(d.k))}${this.defiNeed(d.k) > 1 ? ` (${d.n}/${this.defiNeed(d.k)})` : ''} · ${fmt(this.defiPrize(d.k))} ${FLUX}`; }
    this.ui.objective(txt);
  }
  // Mission de l'archipel : un but qui change d'un archipel au suivant, payé une fois. En coopération, l'hôte tient le compte.
  defiState() {
    const S = this.S, w = S.world || 1, k = this.world.spec.defi; if (this.race() || !k) return null;
    if (!S.defi || S.defi.w !== w || S.defi.k !== k) S.defi = { w, k, n: k === 'gardiens' ? ['C', 'F', 'I'].filter(id => S.boss[id]).length : 0, done: false };
    return S.defi;
  }
  // Nombre à atteindre : celui de la mission, ramené au nombre de lieux que l'archipel a pu loger.
  defiNeed(k) { const D = DEFIS[k]; return D.ids && this.mPlaced ? Math.min(D.n, this.mPlaced) : D.n; }
  defiPrize(k) { return Math.max(50, Math.round(this.phareCost() * DEFIS[k].part / 50) * 50); }
  defi(kind, id) {
    const d = this.defiState(); if (!d || d.done || d.k !== kind || (kind === 'gardiens' && id === 'S')) return;
    const D = DEFIS[kind]; if (D.ids && (D.ids.indexOf(id) < 0 || (d.ids && d.ids[id]))) return;
    if (this.guest()) { this.coop.send({ t: 'defi', k: kind, id }); return; }
    if (D.ids) (d.ids || (d.ids = {}))[id] = 1;
    d.n++;
    const need = this.defiNeed(kind);
    if (d.n >= need) { d.done = true; const prize = this.defiPrize(kind); this.S.flux += prize; this.ui.toast(`Mission réussie : +${fmt(prize)} ${FLUX}`, 'gold'); this.audio.chord([0, 4, 7, 12], { vol: 0.14, dur: 1.6 }); this.ui.bump('flux'); this.say('m_done'); this.refreshShop(); this.syncHud(); }
    else { this.ui.toast(`Mission : ${d.n} sur ${need}`, 'cyan'); this.refreshObjective(); }
    this.missionSync(); this.save.write();
  }
  // Lieux de la mission et tente du camp, posés à chaque chargement d'archipel.
  buildMission() {
    const W = this.world, scene = this.scene; this.trial = null; this.mPlaced = 0; if (this.race()) return;
    const own = o => { o.traverse(x => { x.userData.own = true; }); return o; }, site = id => W.sites && W.sites[id] && W.sites[id][0];
    const camp = W.anchors.camp; this.addSpot({ kind: 'tente', pos: V(camp.x - 2.2, 0, camp.z + 1.2), range: 4.4, name: 'Tente des Veilleurs', label: 'Entrer sous la tente : une énigme contre un temps d\u2019invincibilité' });
    const d = this.defiState(), D = d && DEFIS[d.k]; if (!D) return;
    if (d.k === 'sceaux') for (const id of D.ids) {
      const v = site(id); if (!v) continue; const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: 0x27303f, emissive: 0x7fe9ff, emissiveIntensity: 0.3, roughness: 0.5, flatShading: true });
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.65, 0.1, 20), mat); disc.position.y = 0.05; disc.receiveShadow = true; const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.08, 6, 28), mat); ring.rotation.x = Math.PI / 2; ring.position.y = 0.16;
      const halo = lightColumn(0.9, 22, 0x7fe9ff, 0.3); halo.position.y = 0.2; g.add(own(disc), own(ring), own(halo)); g.position.copy(v); scene.add(g);
      this.addSpot({ kind: 'sceau', mid: id, pos: v.clone(), range: 3.2, name: 'Sceau des Veilleurs', label: 'Réveiller le sceau des Veilleurs', g, mat, halo, open: sp => { sp.lock = 2; this.audio.chord([0, 7, 12], { vol: 0.14, dur: 1.4, base: 60 }); this.rings.spawn(tmpA.copy(sp.pos).setY(sp.pos.y + 0.15), { color: 0x7fe9ff, r1: 7, dur: 0.7 }); this.particles.emit(tmpA.copy(sp.pos).setY(sp.pos.y + 0.6), { n: 50, color: 0x7fe9ff, speed: 4, up: 6, life: 1, size: 0.22, gravity: 2 }); this.defi('sceaux', sp.mid); } });
    }
    if (d.k === 'bornes') for (const id of D.ids) {
      const v = site(id); if (!v) continue; const g = new THREE.Group(), ob = spawn('obelisk', 2.6), halo = lightColumn(0.8, 9, 0xffd98a, 0.55); halo.position.y = 0.2; g.add(ob, own(halo)); g.position.copy(v); scene.add(g); const cyl = { x: v.x, z: v.z, r: 0.7, y0: v.y, y1: v.y + 2.6 }; W.cyls.push(cyl);
      this.addSpot({ kind: 'borne', cyl, mid: id, pos: v.clone(), range: 3.6, name: 'Borne des Veilleurs', label: 'Répondre à la borne des Veilleurs', g, halo, open: sp => this.openRiddle({ title: 'Borne des Veilleurs', hint: 'Une bonne réponse valide la borne.', make: () => enigme(Math.min(4, this.worldN())), win: () => { sp.lock = 2; this.defi('bornes', sp.mid); return 'Juste. La borne est validée.'; } }) });
    }
    if (d.k === 'coeurs') for (const c of this.crystals) {
      if (!c.mission) continue; const g = new THREE.Group(), halo = own(lightColumn(0.7, 26, 0xff9ad5, 0.6)); g.add(halo); g.position.set(c.g.position.x, c.g.position.y + c.h * 0.9, c.g.position.z); scene.add(g);
      this.addSpot({ kind: 'repere', pos: c.center.clone(), range: 0, g, c });
    }
    if (d.k === 'eclair') {
      const v = site('H'), to = W.byId(D.to); if (!v || !to) return; const g = new THREE.Group(), ob = spawn('column_broken', 2.2), halo = lightColumn(0.8, 9, 0xffd98a, 0.55); halo.position.y = 0.2; g.add(ob, own(halo)); g.position.copy(v); scene.add(g); const cyl = { x: v.x, z: v.z, r: 0.7, y0: v.y, y1: v.y + 2.2 }; W.cyls.push(cyl);
      // Temps accordé : la longueur du chemin jusqu'à l'île visée, à une allure de marche, plus une marge.
      let len = 0, at = 'H'; for (const hop of ['A', 'D', 'E']) { const a = W.byId(at), b = W.byId(hop); if (a && b) len += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); at = hop; if (hop === D.to) break; }
      const T = Math.round((len / 3 + 15) / 5) * 5;
      this.addSpot({ kind: 'sablier', cyl, mid: 'H', pos: v.clone(), range: 3.6, name: 'Sablier des Veilleurs', label: `Retourner le sablier : rejoindre ${to.name} en ${T} secondes`, g, halo, open: sp => { sp.lock = 3; this.trial = { t: T, to: D.to, name: to.name, sec: T }; this.audio.bell(this.audio.note(7, 62), { vol: 0.2, dur: 0.8 }); this.ui.toast(`Sablier retourné : ${T} secondes pour rejoindre ${to.name}`, 'gold', 'sablier'); this.refreshObjective(); } });
    }
    this.mPlaced = this.spots.filter(sp => sp.mid && sp.kind !== 'sablier').length;
    this.missionSync();
    const lk = 'm_' + d.k; if (!d.done && LINES[lk]) this.say(lk);
  }
  // Lieux déjà faits : éteints pour le geste, allumés pour l'œil.
  missionSync() {
    const d = this.S.defi; for (const sp of this.spots) { if (sp.kind === 'repere') { sp.g.visible = sp.c.alive && !(d && d.done); continue; } if (!sp.mid) continue; const done = !!(d && (d.done || (d.ids && d.ids[sp.mid]))) && sp.kind !== 'sablier' || (sp.kind === 'sablier' && !!(d && d.done)); sp.done = done; if (sp.halo) sp.halo.visible = sp.kind === 'sceau' ? done : !done; if (sp.mat) sp.mat.emissiveIntensity = done ? 1.8 : 0.3; }
  }
  buy(p) {
    const S = this.S, st = p.st;
    if (p.kind === 'stele') { this.openStele(); return; }
    if (st.owned) return; if (st.locked || S.flux < st.cost) { this.audio.play('ui', { vol: 0.7, rate: 0.5, jitter: 0 }); this.audio.thump(0.25, 70, 0.12); this.ui.denyLabel(p.label); this.ui.toast(st.locked ? st.desc : `Il manque ${fmt(st.cost - S.flux)} ${FLUX}`, 'warn'); return; }
    // En coopération, l'hôte tient la caisse : l'invité demande, l'hôte achète pour le groupe et renvoie l'état.
    if (this.guest()) { this.coop.send({ t: 'buy', k: p.kind, id: p.id }); this.audio.play('confirm', { vol: 0.5 }); return; }
    S.flux -= st.cost; this.grant(p, st); this.buyFx(p); this.refreshShop(); this.save.write(); this.syncHud();
  }
  // Ce que l'achat donne. Un boost ne vaut que pour le joueur qui l'a pris.
  grant(p, st) {
    const S = this.S;
    if (p.kind === 'tool') { S.tool = p.id; this.setTool(p.id); this.say('tool' + p.id); this.ui.toast('Nouvel outil : ' + TOOLS[p.id].name, 'gold'); }
    else if (p.kind === 'boost') this.boost(p.id);
    else if (p.kind === 'gad') { S.gad[p.id] = (S.gad[p.id] || 0) + 1; this.applyUpgrades(); if (p.id === 'drone') this.say('drone'); if (p.id === 'grappin') this.say('grappin'); this.ui.toast(st.name + ' acquis', 'gold'); }
    else { S.up[p.id] = (S.up[p.id] || 0) + 1; this.applyUpgrades(); if (p.id === 'bottes') this.say('bottes'); if (p.id === 'dash') this.say('dash'); this.ui.toast(st.name + ' acquis' + (p.id === 'sac' ? ` : ${this.bagCap()} éclats` : ''), 'gold'); }
  }
  boost(id) { const B = BOOSTS[id], S = this.S; S.boost[id] = Math.min(B.dur * 2, (S.boost[id] || 0) + B.dur); this.fxT = 0; this.ui.toast(`${B.name} : ${mmss(S.boost[id])}`, 'gold'); }
  buyFx(p) {
    const top = tmpA.copy(p.pos).setY(2);
    this.audio.play('confirm', { vol: 0.8 }); this.audio.play('level_up', { vol: 0.6, delay: 0.05 }); this.audio.chord([0, 2, 4, 7], { vol: 0.14, base: 62 + (p.kind === 'tool' ? 5 : 0) });
    this.particles.emit(top, { n: 60, color: p.col, speed: 6, life: 0.9, size: 0.24, gravity: -1, up: 2 }); this.rings.spawn(tmpB.copy(p.pos).setY(0.95), { color: p.col, r1: 5, dur: 0.6 });
    this.trauma = Math.min(1, this.trauma + 0.3); this.ui.flash('#ffffff', 0.25); this.ui.bump('flux');
  }
  // Achat demandé par un invité (coopération) : même contrôle que pour l'hôte. Renvoie 'boost' si l'invité doit l'activer chez lui.
  buyFor(kind, id) {
    const p = this.pedestals.find(q => q.kind === kind && q.id === id); if (!p || kind === 'stele') return null; const st = p.st = this.shopState(p), S = this.S;
    if (st.owned || st.locked || st.hidden || !(S.flux >= st.cost)) return null; S.flux -= st.cost;
    if (kind === 'boost') { this.refreshShop(); this.syncHud(); return { boost: id, name: st.name }; }
    this.grant(p, st); this.buyFx(p); this.refreshShop(); this.save.write(); this.syncHud(); return { name: st.name };
  }

  // ---------- Énigmes : la Stèle (bouclier), la tente (invincibilité), les bornes (mission), les stèles de duel (points de vie) ----------
  // cx : { title, hint, make() fabrique une énigme, win() applique le gain et renvoie le texte, lose() en cas d'erreur, once : une seule tentative, cls }
  openRiddle(cx) { this.riddleCtx = cx; this.riddle = cx.make(); this.riddleLock = false; this.steleT = 0; this.audio.play('confirm', { vol: 0.6, rate: 0.8 }); this.ui.stele(this.riddle, cx); }
  openStele() {
    if (this.shieldN() >= this.shieldMax()) { this.ui.toast('Bouclier complet', 'cyan', 'plein'); return; }
    this.openRiddle({ title: 'Stèle des Veilleurs', hint: 'Une bonne réponse charge le bouclier.', make: () => enigme(this.worldN()), win: () => { const S = this.S, max = this.shieldMax(); S.shield = { w: S.world || 1, n: max }; this.say('shield'); this.refreshShop(); this.save.write(); return `Juste. Le bouclier encaissera ${max} coups.`; } }); this.say('stele');
  }
  answer(i) {
    const r = this.riddle, cx = this.riddleCtx; if (!r || !cx || this.riddleLock || this.ui.modal !== 'stele' || !(i >= 0 && i < 4)) return; this.riddleLock = true;
    if (i === r.ok) {
      const text = cx.win(); this.act(8); this.ui.steleResult(i, r.ok, text, true); this.steleT = 1.6; this.steleNext = 'close';
      this.audio.play('level_up', { vol: 0.6 }); this.audio.chord([0, 4, 7, 12], { vol: 0.14, dur: 1.6, base: 62 }); this.ui.flash('#bfe8ff', 0.25); this.syncHud();
    } else { const once = !!cx.once; if (cx.lose) cx.lose(); this.ui.steleResult(i, r.ok, r.why, false, once); this.steleT = once ? 7 : 9; this.steleNext = once ? 'close' : 'new'; this.audio.play('ui', { vol: 0.8, rate: 0.5, jitter: 0 }); this.audio.thump(0.3, 70, 0.15); this.syncHud(); }
  }
  // Après une erreur : une autre énigme (bouton « Autre énigme », ou d'elle-même au bout de quelques secondes), ou la fermeture.
  steleStep() {
    if (this.ui.modal !== 'stele') return; if (this.steleNext === 'close') { this.ui.closeModal(); this.riddle = null; return; }
    this.riddle = this.riddleCtx.make(); this.riddleLock = false; this.steleT = 0; this.ui.stele(this.riddle, this.riddleCtx);
  }
  // La tente du camp : on y entre pour une énigme en deux étapes. Une bonne réponse rend invincible un moment ; une erreur ferme la tente quelque temps.
  openTent(sp) {
    this.ui.fade(true); this.audio.whoosh({ dur: 0.4, f0: 900, f1: 300, vol: 0.12 }); this.tentT = 0.32; this.tentSp = sp;
  }
  enterTent() {
    const sp = this.tentSp; this.ui.fade(false);
    this.openRiddle({ title: 'Sous la tente des Veilleurs', cls: 'tente', once: true, hint: `Une seule réponse. Juste : ${TENT.dur} secondes d’invincibilité.`, make: () => enigmeTente(),
      win: () => { this.invT = TENT.dur; sp.lock = TENT.cd; this.fxT = 0; this.say('tente'); return `Juste. Rien ne peut vous atteindre pendant ${TENT.dur} secondes.`; }, lose: () => { sp.lock = TENT.miss; } });
  }
  // Points d'énigme posés dans le monde (tente, bornes de mission, stèles de duel) : même geste que pour un étal.
  addSpot(sp) { sp.lock = sp.lock || 0; this.spots.push(sp); return sp; }
  clearSpots(kind) { const cyls = this.world.cyls; for (const sp of this.spots) { if (kind && sp.kind !== kind) continue; if (sp.cyl) { const i = cyls.indexOf(sp.cyl); if (i >= 0) cyls.splice(i, 1); } if (sp.g) { this.scene.remove(sp.g); sp.g.traverse(o => { if (o.isMesh && o.userData.own) { o.geometry.dispose(); o.material.dispose(); } }); } } this.spots = kind ? this.spots.filter(sp => sp.kind !== kind) : []; }
  openSpot(sp) { if (sp.lock > 0 || sp.done) return; if (sp.kind === 'tente') this.openTent(sp); else if (sp.open) sp.open(sp); }

  // ---------- Rampes de lancement (paliers de la Balise) ----------
  buildPads() {
    const { scene, world } = this; const targets = ['A', 'D', 'G'], times = [3.0, 4.0, 4.6];
    world.anchors.pads.forEach((p, i) => {
      const g = new THREE.Group(); g.position.copy(p); const isl = world.byId(targets[i]);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.7, 0.22, 16), new THREE.MeshStandardMaterial({ color: 0x2a2f45, roughness: 0.5, metalness: 0.5, flatShading: true })); disc.position.y = 0.11; disc.receiveShadow = true; g.add(disc);
      const mat = new THREE.MeshStandardMaterial({ color: 0x101522, emissive: 0x7fe9ff, emissiveIntensity: 0.15 }); const ring = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.08, 6, 36), mat); ring.rotation.x = Math.PI / 2; ring.position.y = 0.24; g.add(ring);
      const col = lightColumn(1.2, 26, 0x7fe9ff, 0.9); col.position.y = 0.25; col.visible = false; g.add(col); scene.add(g);
      world.tops.push({ x: p.x, z: p.z, r: 1.6, y: 0.22 });
      const a = Math.atan2(world.anchors.beacon.z - isl.z, world.anchors.beacon.x - isl.x);
      this.pads.push({ pos: p.clone(), g, mat, col, level: i + 1, target: V(isl.x + Math.cos(a) * isl.r * 0.35, isl.y + 0.5, isl.z + Math.sin(a) * isl.r * 0.35), T: times[i], name: isl.name, label: this.ui.makeLabel(), cool: 0 });
    });
  }

  // ---------- Phare (sommet) ----------
  buildPhare() {
    const { scene } = this, g = new THREE.Group();
    const ob = spawn('obelisk', 13); ob.traverse(o => { if (o.isMesh) { o.material = dclone(o.material); o.material.color.set(0xf2e4d6); } }); g.add(ob);
    const baseM = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 4, 0.6, 10), applyDetail(new THREE.MeshStandardMaterial({ color: 0xe6d3c4, roughness: 0.9, flatShading: true }), 'roche')); baseM.position.y = 0.3; baseM.receiveShadow = true; baseM.castShadow = true; g.add(baseM);
    const coreMat = new THREE.MeshStandardMaterial({ color: 0x2a2433, emissive: 0xfff1c9, emissiveIntensity: 0.05, roughness: 0.2, flatShading: true });
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(1.5, 0), coreMat); core.position.y = 15.4; g.add(core);
    const beam = lightColumn(2.4, 600, 0xfff1c9, 2.2); beam.position.y = 15.5; beam.visible = false; g.add(beam);
    const light = new THREE.PointLight(0xfff1c9, 0, 80, 2); light.position.y = 15; g.add(light); scene.add(g);
    this.phare = { g, core, coreMat, beam, light, pos: V(), label: this.ui.makeLabel(), lit: 0 };
    if (this.S.phare) this.lightPhare(true);
  }
  // Passage vers l'archipel suivant : un anneau dressé au pied du Phare, ouvert quand celui-ci est rallumé.
  buildGate() {
    const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: 0x1a1426, emissive: 0xfff1c9, emissiveIntensity: 2.4 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.12, 8, 40), mat); ring.position.y = 2.1; g.add(ring);
    const veil = new THREE.Mesh(new THREE.CircleGeometry(1.6, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.3, 0.9), transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); veil.position.y = 2.1; g.add(veil);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.8, 0.3, 10), applyDetail(new THREE.MeshStandardMaterial({ color: 0xe6d3c4, roughness: 0.9, flatShading: true }), 'roche')); base.position.y = 0.15; base.receiveShadow = true; g.add(base);
    g.visible = false; this.scene.add(g); this.gate = { g, ring, veil, pos: V(), label: this.ui.makeLabel() };
    this.ui.setLabel(this.gate.label, { name: 'Le Passage', desc: 'Vers l\u2019archipel suivant.', owned: true, plain: true }, 0);
  }
  lightPhare(instant) { const ph = this.phare; ph.beam.visible = true; ph.light.intensity = 600; ph.coreMat.emissiveIntensity = 4; ph.coreMat.color.set(0xffffff); ph.lit = instant ? 1 : 0.001; }

  // ---------- Récit ----------
  say(key, force) {
    const S = this.S; if (!LINES[key] || this.race()) return; if (!force) { if (S.seen[key]) return; S.seen[key] = 1; }
    this.queue.push(key); if (this.queue.length === 1) this.nextLine(0.2);
  }
  nextLine(delay) { this.lineWait = delay; }
  updateLines(dt) {
    if (this.lineWait === undefined || !this.queue.length) return; this.lineWait -= dt; if (this.lineWait > 0) return;
    if (!this.linePlaying) { const [who, text] = LINES[this.queue[0]]; const dur = 2.2 + text.length * 0.058; this.ui.subtitle(who, text, dur); this.audio.speak(text, who); this.linePlaying = true; this.lineWait = dur + 0.5; }
    else { this.linePlaying = false; this.queue.shift(); this.lineWait = this.queue.length ? 0.2 : undefined; }
  }

  // ---------- Récolte ----------
  aim() { // cristal visé : intersection rayon / sphère, avec un peu d'aide à la visée
    const eye = this.player.eye(tmpA), dir = this.camera.getWorldDirection(tmpB), reach = this.tool().reach; let best = null, bt = 1e9;
    for (const c of this.crystals) {
      if (!c.alive || c.grow < 0.6) continue; const ox = c.center.x - eye.x, oy = c.center.y - eye.y, oz = c.center.z - eye.z, tca = ox * dir.x + oy * dir.y + oz * dir.z; if (tca < 0) continue;
      const d2 = ox * ox + oy * oy + oz * oz - tca * tca, r = c.rad * 1.2 + 0.25; if (d2 > r * r) continue; const t = tca - Math.sqrt(r * r - d2); if (t < reach && t < bt) { bt = t; best = c; }
    }
    this.target = best; this.targetT = bt; return best;
  }
  canHarvest(c) { return this.S.tool >= c.def.tier; }
  // Geste du joueur, annoncé aux autres en multijoueur : 1 coup d'outil, 2 ruée, 3 onde de choc, 4 grappin, 5 coup reçu, 6 coup paré, 7 hors jeu, 8 énigme résolue.
  act(k) { this.actK = k; this.actN = (this.actN + 1) % 100000; }
  // Dégâts sur une cible. En histoire commune, sentinelles et Gardiens sont les mêmes pour tous : l'hôte tient leur vie, un invité lui
  // annonce ses coups (file netQ, vidée dix fois par seconde) et chacun reçoit les éclats de ses propres coups.
  dmg(c, d) { c.hp -= d; if (this.coop && (c.foe || c.boss)) { c.mine = (c.mine || 0) + d; if (this.coop.guest) this.netQ.set(c, (this.netQ.get(c) || 0) + d); } }
  // Éclats dus à ce stade : ils tombent au fil des coups, le reste à la rupture.
  due(c) {
    if (this.coop && (c.foe || c.boss)) { const m = Math.min(1, (c.mine || 0) / c.def.hp); return c.hp <= 0 ? Math.max(c.given, Math.ceil(m * c.def.shards - 1e-6)) : Math.floor(m * (c.def.shards - 1)); }
    const frac = 1 - Math.max(c.hp, 0) / c.def.hp; return c.hp <= 0 ? c.def.shards : Math.floor(frac * (c.def.shards - 1));
  }
  // Rupture décidée ailleurs (histoire commune) : la cible tombe ici aussi, sans butin ni secousse.
  netBreak(c) {
    c.alive = false; if (c.cyl) c.cyl.off = true; c.given = 0; c.mine = 0; c.hp = 0; c.killT = performance.now(); const near = c.center.distanceTo(this.player.pos) < 45;
    if (near) { this.particles.emit(c.center, { n: 40, color: c.def.color, speed: 8, up: 3, life: 0.8, size: 0.24, gravity: 12 }); this.audio.play('p_break', { vol: 0.4, rate: 1.1, rev: 0.4 }); }
    if (this.target === c) this.ui.target(null); if (c.onBreak) c.onBreak();
  }
  // Duel : un coup d'outil sur un autre joueur. Sa vie est tenue chez lui ; ici, seulement le retour du coup.
  pvpHit(c, heavy) {
    const eye = this.player.eye(tmpA), dir = this.camera.getWorldDirection(tmpB), pt = tmpC.copy(eye).addScaledVector(dir, Math.max(0.6, this.targetT || 2)).clone(), back = dir.clone().multiplyScalar(-1);
    c.flash = 1; this.audio.play('impact', { vol: 0.6, rate: 1.15 }); this.particles.emit(pt, { n: 16, color: c.def.color, speed: 6, dir: back, spread: 0.75, up: 2, life: 0.5, size: 0.2, gravity: 12 });
    this.trauma = Math.min(1, this.trauma + 0.2); this.vm.hitstop = 0.045; this.vm.kick = 1; this.ui.hitmarker('hit'); if (this.onPvp) this.onPvp(c.pvp);
  }

  hit(c, dmg, heavy) {
    if (c.pvp) { this.pvpHit(c, heavy); return; }
    const S = this.S, eye = this.player.eye(tmpA), dir = this.camera.getWorldDirection(tmpB), pt = tmpC.copy(eye).addScaledVector(dir, Math.max(0.6, this.targetT || 2)).clone(); const back = dir.clone().multiplyScalar(-1);
    if (!this.canHarvest(c)) { // outil trop faible : retour net, sans dégâts
      this.audio.play('ui', { vol: 0.9, rate: 0.45, jitter: 0.02 }); this.audio.thump(0.3, 140, 0.08); this.particles.emit(pt, { n: 8, color: 0x9aa3b5, speed: 4, dir: back, spread: 0.7, life: 0.3, size: 0.12, boost: 0.8 });
      this.trauma = Math.min(1, this.trauma + 0.12); this.vm.kick = 1; c.shake = 0.6; this.ui.hitmarker('deny'); this.ui.toast(`Trop dense : il faut ${TOOLS[c.def.tier].name}`, 'warn', 'dense'); this.say('tooHard'); return;
    }
    this.dmg(c, dmg); c.hits++; c.shake = 1; c.flash = 1; this.combo = this.comboT > 0 ? this.combo + 1 : 0; this.comboT = 1.6; this.intensity = Math.min(1, this.intensity + 0.12);
    const step = Math.min(this.combo, 13), col = c.def.color;
    this.audio.play(c.hits % 2 ? 'hit' : 'impact', { vol: heavy ? 0.75 : 0.55, rate: 0.9 + step * 0.03, rev: 0.3 }); this.audio.bell(this.audio.note(step, 62), { vol: 0.13, dur: 0.7, bright: 1.2 });
    this.particles.emit(pt, { n: heavy ? 26 : 14, color: col, speed: heavy ? 9 : 6, dir: back, spread: 0.75, up: 2, life: 0.55, size: 0.2, gravity: 14 });
    this.particles.emit(pt, { n: 6, color: 0xffffff, speed: 11, dir: back, spread: 0.5, life: 0.22, size: 0.12, gravity: 4, boost: 3 });
    this.trauma = Math.min(1, this.trauma + (heavy ? 0.32 : 0.2)); this.fovKick = Math.max(this.fovKick, heavy ? 2.2 : 1.2); this.vm.hitstop = heavy ? 0.07 : 0.045; this.vm.kick = 1;
    this.flashLight.position.copy(pt); this.flashLight.color.set(col); this.flashLight.intensity = 6; this.ui.hitmarker('hit');
    if (!S.seen.firstHit) this.say('firstHit');
    // Les éclats tombent au fil des coups, le reste à la rupture.
    const due = this.due(c);
    while (c.given < due) { this.spawnShard(c, pt, back); c.given++; }
    if (c.hp <= 0) this.shatter(c, pt);
    this.ui.target({ name: c.def.name, hp: Math.max(c.hp, 0) / c.def.hp });
  }
  shatter(c, pt) {
    c.alive = false; c.cyl.off = true; c.respawn = c.def.respawn / (this.boostOn('ardeur') ? 3 : 1); c.given = 0; c.mine = 0; c.killT = performance.now(); if (!c.boss && !c.foe) { this.S.stats.crystals++; if (c.type === 'coeur') this.defi('coeurs'); if (this.onCrystal) this.onCrystal(c); }
    const p = c.center; this.particles.emit(p, { n: 70, color: c.def.color, speed: 9, up: 4, life: 0.9, size: 0.26, gravity: 12 }); this.particles.emit(p, { n: 24, color: 0xffffff, speed: 14, life: 0.35, size: 0.16, gravity: 2, boost: 3 });
    this.rings.spawn(tmpA.copy(c.g.position).setY(c.g.position.y + 0.08), { color: c.def.color, r1: 4.5 + c.h, dur: 0.55 });
    this.audio.play('p_break', { vol: 0.8, rate: 1.1 - c.h * 0.06, rev: 0.4 }); this.audio.play('kill', { vol: 0.5, rate: 0.8 }); this.audio.chord([0, 4, 7].map(s => s + Math.min(this.combo, 6)), { vol: 0.1, dur: 1.2, stagger: 0.04, base: 62 });
    this.trauma = Math.min(1, this.trauma + 0.4); this.fovKick = 3.2; this.flashLight.intensity = 12; this.ui.hitmarker('break'); this.ui.target(null);
    if (c.onBreak) c.onBreak(); else if (this.S.perk.reson && !this.chaining) this.resonate(c);
  }
  // Résonance (don du Gardien du Verger) : un cristal brisé entame ses voisins.
  resonate(c) {
    this.chaining = true; let n = 0;
    for (const o of this.crystals) {
      if (o === c || o.boss || o.foe || o.pvp || !o.alive || o.grow < 0.6 || !this.canHarvest(o) || o.center.distanceTo(c.center) > PERKS.reson.r) continue;
      o.hp -= o.def.hp * PERKS.reson.part; o.shake = 1; o.flash = 1; n++; const back = tmpB.copy(c.center).sub(o.center).normalize().clone();
      const frac = 1 - Math.max(o.hp, 0) / o.def.hp, due = o.hp <= 0 ? o.def.shards : Math.floor(frac * (o.def.shards - 1)); while (o.given < due) { this.spawnShard(o, o.center, back); o.given++; }
      this.particles.emit(o.center, { n: 12, color: o.def.color, speed: 5, up: 2, life: 0.5, size: 0.18, gravity: 10 }); if (o.hp <= 0) this.shatter(o, o.center);
    }
    if (n) { this.rings.spawn(tmpA.copy(c.g.position).setY(c.g.position.y + 0.1), { color: 0x8dffc4, r1: PERKS.reson.r, dur: 0.5 }); this.audio.chord([7, 11, 14], { vol: 0.06, dur: 0.9, stagger: 0.03, base: 74 }); }
    this.chaining = false;
  }
  // Dégâts sans geste du joueur (drone, onde de choc) : mêmes règles qu'un coup d'outil, retours plus discrets.
  strike(c, dmg, from) {
    if (c.pvp || !c.alive || c.grow < 0.6 || !this.canHarvest(c)) return false;
    this.dmg(c, dmg); c.hits++; c.shake = 1; c.flash = 1; const back = tmpB.copy(from).sub(c.center).normalize().clone();
    const due = this.due(c); while (c.given < due) { this.spawnShard(c, c.center, back); c.given++; }
    this.particles.emit(c.center, { n: 10, color: c.def.color, speed: 5, up: 2, life: 0.45, size: 0.18, gravity: 10 }); if (c.hp <= 0) this.shatter(c, c.center);
    return true;
  }
  // Coup reçu d'un Gardien ou d'une sentinelle. Le bouclier l'encaisse s'il lui reste une charge ; sinon : recul, une part du sac
  // tombe au sol, courte invulnérabilité. Pas de points de vie, pas de mort.
  // pvp : coup d'un autre joueur (duel) ; ni bouclier ni sac, la vie est comptée par le mode.
  hurt(dx, dz, force = 1, pvp = false) {
    if (this.hurtT > 0 || this.rescue > 0) return false;
    if (this.invT > 0) { // invincible (tente) : le coup glisse
      this.hurtT = 0.5; this.act(6); this.audio.bell(this.audio.note(12, 62), { vol: 0.1, dur: 0.4 }); this.rings.spawn(tmpA.copy(this.player.pos).setY(this.player.pos.y + 0.1), { color: 0xffe9a8, r1: 3.2, dur: 0.4 }); this.particles.emit(this.player.eye(tmpB), { n: 18, color: 0xffe9a8, speed: 5, life: 0.4, size: 0.18, gravity: 2 }); return false;
    }
    const sh = pvp ? 0 : this.shieldN();
    if (sh > 0) {
      this.S.shield.n = sh - 1; this.hurtT = 1; this.act(6); this.trauma = Math.min(1, this.trauma + 0.35); this.ui.flash('#7fe9ff', 0.3); this.audio.play('impact', { vol: 0.7, rate: 1.5 }); this.audio.bell(this.audio.note(9, 62), { vol: 0.12, dur: 0.5 });
      this.rings.spawn(tmpA.copy(this.player.pos).setY(this.player.pos.y + 0.1), { color: 0x7fe9ff, r1: 3.2, dur: 0.4 }); this.particles.emit(this.player.eye(tmpB), { n: 26, color: 0x7fe9ff, speed: 5, life: 0.45, size: 0.18, gravity: 2 });
      if (sh === 1) { this.ui.toast('Bouclier épuisé : la Stèle en redonne un contre une énigme', 'warn'); this.refreshShop(); } this.syncHud(); return true;
    }
    this.hurtT = pvp ? 0.6 : 1.3; this.act(5); const pl = this.player, S = this.S, l = Math.hypot(dx, dz) || 1; if (!this.race()) this.ui.toast('La Stèle des Veilleurs, près de la Balise, donne un bouclier', 'cyan', 'stelehint');
    pl.knock(dx / l * 4.4 * force, 5.2, dz / l * 4.4 * force); this.trauma = 1; this.ui.flash('#ff5a7a', 0.35); this.audio.play('hurt', { vol: 0.8 }); this.audio.thump(0.6, 60, 0.3);
    const n0 = this.bagCount(); let drop = Math.min(n0, 2 + Math.floor(n0 * 0.15)); if (n0 > 0 && S.bonus) S.bonus = Math.round(S.bonus * (n0 - drop) / n0);
    for (let i = S.bag.length - 1; i >= 0 && drop > 0; i--) while (S.bag[i] > 0 && drop > 0) { S.bag[i]--; drop--; const s = this.freeShard(); if (!s) continue; const a = Math.random() * 6.283, sp = 3 + Math.random() * 3; Object.assign(s, { on: true, type: i, x: pl.pos.x, y: pl.pos.y + 1.1, z: pl.pos.z, vx: Math.cos(a) * sp, vy: 5 + Math.random() * 3, vz: Math.sin(a) * sp, age: 0, state: 0, spin: Math.random() * 6, rest: 0, mt: 0, hold: 1.6 }); }
    this.particles.emit(pl.eye(tmpA), { n: 30, color: 0xff7aa8, speed: 6, life: 0.5, size: 0.2, gravity: 6 }); this.syncHud(); return true;
  }
  freeShard() { return this.shards.find(x => !x.on) || (this.shards.length < 600 ? (this.shards.push({}), this.shards[this.shards.length - 1]) : null); }
  spawnShard(c, pt, back) {
    const s = this.freeShard(); if (!s) return;
    const a = Math.random() * 6.283, sp = 2.5 + Math.random() * 3.2; Object.assign(s, { hold: 0, on: true, type: CRYSTAL_ORDER.indexOf(c.type), x: c.center.x, y: c.center.y + 0.2, z: c.center.z, vx: Math.cos(a) * sp + back.x * 2.2, vy: 5.5 + Math.random() * 3.5, vz: Math.sin(a) * sp + back.z * 2.2, age: 0, state: 0, spin: Math.random() * 6, rest: 0, mt: 0 });
  }
  collect(s) {
    const S = this.S; s.on = false; S.bag[s.type]++; if (this.boostOn('afflux')) S.bonus = (S.bonus || 0) + CRYSTALS[CRYSTAL_ORDER[s.type]].value; this.pickCombo = this.pickT > 0 ? this.pickCombo + 1 : 0; this.pickT = 0.9; const step = Math.min(this.pickCombo, 13);
    this.audio.play('gem', { vol: 0.5, rate: 0.85 + step * 0.06, jitter: 0.01, gap: 0.03 }); this.audio.bell(this.audio.note(step, 74), { vol: 0.07, dur: 0.35 });
    this.ui.bump('bag'); this.syncHud(); if (S.sold === 0) this.refreshObjective();
    if (this.bagCount() >= this.bagCap()) { this.audio.play('ui', { vol: 0.8, rate: 0.7, jitter: 0, delay: 0.08 }); this.audio.play('ui', { vol: 0.8, rate: 0.55, jitter: 0, delay: 0.2 }); this.ui.toast('Sac plein : rentrez à la Balise', 'warn', 'full'); this.say('bagFull'); }
  }

  // ---------- Vente ----------
  // En coopération, l'hôte tient le compte commun : l'invité annonce sa vente, affiche ce qu'il a déjà versé, et l'état de l'hôte fait foi.
  credit(value) { const S = this.S; if (this.guest()) { const q = ++this.sellSeq; this.pend.push({ q, value }); this.coop.send({ t: 'sell', v: value, q }); this.coopFlux(); return q; } return 0; }
  coopFlux() {
    let f = this.snap.f, s = this.snap.s; const sl = this.selling;
    for (const e of this.pend) { const cur = !!sl && sl.q === e.q; if (!e.acked) { const paid = cur ? sl.paid : e.value; f += paid; s += paid; } else if (cur) { f -= sl.value - sl.paid; s -= sl.value - sl.paid; } }
    this.S.flux = Math.max(0, f); this.S.sold = Math.max(0, s);
  }
  sell(remote) {
    const S = this.S, n = this.bagCount(); if (!n || this.selling) return; const value = this.bagValue(); const orbs = Math.min(n, 40), list = [];
    if (remote) { // Relais de poche : le sac est vendu sur place, d'un coup.
      S.bag.fill(0); S.bonus = 0; this.relaisCd = GADGETS.relais.cd[Math.max(0, (S.gad.relais || 1) - 1)]; if (!this.credit(value)) { S.flux += value; S.sold += value; }
      const up = this.player.eye(tmpA); this.particles.emit(up, { n: 70, color: 0x7fe9ff, speed: 5, up: 9, life: 1, size: 0.22, gravity: -3 }); this.rings.spawn(tmpB.copy(this.player.pos).setY(this.player.pos.y + 0.1), { color: 0x7fe9ff, r1: 6, dur: 0.6 });
      this.audio.chord([0, 4, 7, 12], { vol: 0.14, dur: 1.4 }); this.audio.play('level_up', { vol: 0.4 }); this.ui.toast(`Relais : +${fmt(value)} ${FLUX}`, 'gold'); this.ui.bump('flux'); this.checkLevel(); this.refreshShop(); this.save.write(); this.syncHud(); return;
    }
    const from = this.player.eye(tmpA).clone().add(V(0, -0.45, 0));
    for (let i = 0; i < orbs; i++) { let k = Math.floor(i / orbs * n), type = 0; for (let j = 0, acc = 0; j < S.bag.length; j++) { acc += S.bag[j]; if (k < acc) { type = j; break; } } list.push({ t: -(Math.pow(i / orbs, 0.7) * Math.min(2.2, 0.35 + orbs * 0.06)), type, from: from.clone(), side: V((Math.random() - 0.5) * 5, 1.5 + Math.random() * 3, (Math.random() - 0.5) * 5), done: false }); }
    this.selling = { list, value, paid: 0, per: value / orbs, n: 0, orbs, first: S.sold === 0, q: 0 }; S.bag.fill(0); S.bonus = 0; this.selling.q = this.credit(value); this.audio.play('confirm', { vol: 0.6 }); this.syncHud();
  }
  updateSell(dt) {
    const sl = this.selling; if (!sl) return; const S = this.S; let all = true;
    for (const o of sl.list) {
      if (o.done) continue; all = false; o.t += dt; if (o.t < 0) continue; const u = Math.min(o.t / 0.55, 1), e = u * u * (3 - 2 * u);
      // Courbe de Bézier vers le cœur de la Balise.
      const a = o.from, c = this.beaconCorePos, bx = (a.x + c.x) / 2 + o.side.x, by = Math.max(a.y, c.y) + o.side.y, bz = (a.z + c.z) / 2 + o.side.z, i1 = (1 - e) * (1 - e), i2 = 2 * (1 - e) * e, i3 = e * e;
      o.x = a.x * i1 + bx * i2 + c.x * i3; o.y = a.y * i1 + by * i2 + c.y * i3; o.z = a.z * i1 + bz * i2 + c.z * i3;
      if (u >= 1) { o.done = true; sl.n++; const add = Math.floor(sl.value * sl.n / sl.orbs) - sl.paid; sl.paid += add; if (this.guest()) this.coopFlux(); else { S.flux += add; S.sold += add; } this.beaconPulse = 1; const st = Math.min(Math.floor(sl.n / sl.orbs * 13), 13);
        this.audio.play(sl.n % 2 ? 'coin' : 'p_coin', { vol: 0.45, rate: 0.8 + st * 0.05, jitter: 0.01, gap: 0.025 }); this.audio.bell(this.audio.note(st, 62), { vol: 0.06, dur: 0.3 });
        this.particles.emit(this.beaconCorePos, { n: 5, color: this.shardCol[o.type], speed: 4, life: 0.4, size: 0.16, gravity: 0, boost: 1 }); this.ui.bump('flux'); this.syncHud(); }
    }
    if (all) {
      this.selling = null; this.audio.chord([0, 4, 7, 12], { vol: 0.16, dur: 1.8 }); this.audio.play('level_up', { vol: 0.5 }); this.audio.thump(0.35, 80, 0.3);
      this.rings.spawn(tmpA.copy(this.beaconPos).setY(0.6), { color: 0x7fe9ff, r1: 14, dur: 0.9 }); this.particles.emit(this.beaconCorePos, { n: 80, color: 0x7fe9ff, speed: 9, up: 3, life: 1.1, size: 0.24, gravity: 3 });
      this.trauma = Math.min(1, this.trauma + 0.25); this.ui.toast(`+${fmt(sl.value)} ${FLUX}`, 'gold'); this.ui.flash('#bff3ff', 0.18);
      if (sl.first) this.say('firstSale'); this.checkLevel(); this.refreshShop(); this.save.write(); this.syncHud();
    }
  }
  // remote : en coopération, le palier vient de la vente d'un autre joueur. Il s'annonce sans interrompre celui qui joue ailleurs.
  checkLevel(remote) {
    const S = this.S; if (this.guest()) return; // le palier commun vient de l'hôte
    while (S.level < BEACON.length - 1 && S.sold >= BEACON[S.level + 1].need) { S.level++; this.levelUp(S.level, remote); }
  }
  levelUp(lv, remote) {
    const b = BEACON[lv];
    if (remote) { this.ui.toast(`Balise, palier ${lv} : ${b.sub}`, 'gold'); this.audio.chord([0, 4, 7, 12], { vol: 0.12, dur: 2, base: 50 }); this.world.skyMat.uniforms.uGlow.value = 0.3; }
    else {
      this.cine = 4.2; this.ui.letterbox(true); this.ui.chapter(b.chapter, b.title, b.sub); this.say('level' + lv);
      this.audio.thump(0.7, 55, 0.9); this.audio.whoosh({ dur: 1.6, f0: 200, f1: 3000, vol: 0.2 }); this.audio.chord([0, 2, 4, 7, 9, 12], { vol: 0.14, dur: 3, stagger: 0.12, base: 50 });
      this.trauma = 1; this.world.skyMat.uniforms.uGlow.value = 0.4; this.ui.flash('#ffffff', 0.3);
    }
    const pad = this.pads[lv - 1]; if (pad) { this.particles.emit(tmpA.copy(pad.pos).setY(1), { n: 120, color: 0x7fe9ff, speed: 8, up: 6, life: 1.4, size: 0.26, gravity: 2 }); this.rings.spawn(tmpB.copy(pad.pos).setY(0.3), { color: 0x7fe9ff, r1: 9, dur: 1.2 }); this.ui.toast(`Rampe ouverte : ${pad.name}`, 'gold'); }
    this.rings.spawn(tmpC.copy(this.beaconPos).setY(0.6), { color: 0xffffff, r1: 30, dur: 1.6 });
  }
  // remote : demandé par un invité (coopération). L'hôte paie sur le Flux commun, sans cinématique chez lui.
  relight(remote) {
    const S = this.S, cost = this.phareCost(); if (S.phare) return; if (remote && (this.bosses.locked() || S.flux < cost)) return;
    if (this.bosses.locked()) { this.audio.thump(0.25, 70, 0.12); this.ui.denyLabel(this.phare.label); this.ui.toast('Le Verrou de Vehl tient le Phare éteint', 'warn', 'verrou'); return; }
    if (S.flux < cost) { this.audio.thump(0.25, 70, 0.12); this.ui.denyLabel(this.phare.label); this.ui.toast(`Il manque ${fmt(cost - S.flux)} ${FLUX}`, 'warn'); return; }
    if (this.guest()) { this.coop.send({ t: 'phare' }); return; }
    S.flux -= cost; S.phare = true; this.relightFx(remote); this.refreshShop(); this.save.write(); this.syncHud();
  }
  relightFx(remote) {
    if (remote) { this.gate.g.visible = true; this.lightPhare(false); this.ui.toast('Le Phare est rallumé : le Passage s\u2019ouvre à son pied', 'gold'); this.audio.chord([0, 4, 7, 12, 16], { vol: 0.14, dur: 3, base: 50 }); this.ui.flash('#fff6dd', 0.3); return; }
    this.gate.g.visible = true; this.lightPhare(false); this.cine = 7; this.ui.letterbox(true); this.trauma = 1; this.ui.flash('#fff6dd', 0.9);
    this.audio.thump(0.9, 45, 1.6); this.audio.whoosh({ dur: 2.6, f0: 150, f1: 5000, vol: 0.3 }); this.audio.chord([0, 2, 4, 7, 9, 12, 14], { vol: 0.18, dur: 5, stagger: 0.18, base: 50 });
    this.particles.emit(tmpA.copy(this.phare.pos).setY(this.phare.pos.y + 14), { n: 300, color: 0xfff1c9, speed: 16, up: 6, life: 2.2, size: 0.34, gravity: 2 });
    this.say('ending', true); this.ui.chapter('✦', 'LE PHARE', 'La carte était fausse.'); this.endT = 9;
  }

  // to : en coopération, l'invité suit l'hôte sur l'archipel qu'il annonce.
  advance(to) {
    const S = this.S; this.flushSale(); S.world = to ? to.w : (S.world || 1) + 1; S.seed = to ? to.seed : 1 + Math.floor(Math.random() * 0x7ffffffe); S.phare = false; S.pos = null; S.yaw = 0; S.boss = {}; S.shield = null; S.defi = null;
    for (const k of Object.keys(S.seen)) if (k.slice(0, 3) === 'isl') delete S.seen[k];
  }

  // ---------- Interaction (E) ----------
  findInteract() {
    const race = this.race(); if (race && !this.spots.length) return null; // en course : ni vente, ni achat, ni terminal
    const p = this.player.pos, dir = this.camera.getWorldDirection(tmpB); let best = null, bd = 1e9;
    const consider = (pos, range, o) => { const dx = pos.x - p.x, dz = pos.z - p.z, d = Math.hypot(dx, dz); if (d > range || Math.abs(pos.y - p.y) > 3) return; const facing = d < 1.2 ? 1 : (dx * dir.x + dz * dir.z) / d; if (facing < 0.2) return; const score = d - facing * 1.5; if (score < bd) { bd = score; best = o; } };
    for (const sp of this.spots) if (!sp.done && sp.kind !== 'repere') consider(sp.pos, sp.range || 3.4, { kind: 'spot', sp });
    if (race) return best;
    if (this.bagCount() > 0 && !this.selling) consider(this.beaconPos, 6.5, { kind: 'sell' });
    for (const ped of this.pedestals) if (!ped.hidden) consider(ped.pos, ped.kind === 'stele' ? 4.2 : 3.6, { kind: 'buy', ped });
    for (const t of this.world.terminals) consider(t.pos, 2.8, { kind: 'term', t });
    if (!this.S.phare) consider(this.phare.pos, 6.5, { kind: 'phare' }); else consider(this.gate.pos, 3.6, { kind: 'gate' });
    // Relais de poche : sac au moins à moitié plein, loin de la Balise.
    if (!best && this.S.gad.relais > 0 && this.relaisCd <= 0 && !this.selling && this.bagCount() >= this.bagCap() * 0.5 && Math.hypot(p.x - this.beaconPos.x, p.z - this.beaconPos.z) > 30) best = { kind: 'relais' };
    return best;
  }
  promptFor(it) {
    if (!it) return null; const k = '<kbd>E</kbd> ';
    if (it.kind === 'spot') { const sp = it.sp; return sp.lock > 0 ? `${sp.name} — de nouveau dans ${Math.ceil(sp.lock)} s` : k + sp.label; }
    if (it.kind === 'sell') return k + `Vendre ${this.bagCount()} éclats — <b>${fmt(this.bagValue())} ${FLUX}</b>`;
    if (it.kind === 'relais') return k + `Relais de poche : vendre ${this.bagCount()} éclats — <b>${fmt(this.bagValue())} ${FLUX}</b>`;
    if (it.kind === 'buy' && it.ped.kind === 'stele') return it.ped.st.owned ? 'Stèle des Veilleurs — bouclier complet' : k + 'Répondre à l\u2019énigme de la Stèle';
    if (it.kind === 'buy') { const st = it.ped.st; return st.owned ? `${st.name} — acquis` : st.locked ? `${st.name} — verrouillé` : k + `Acheter ${st.name} — <b class="${this.S.flux >= st.cost ? '' : 'no'}">${fmt(st.cost)} ${FLUX}</b>`; }
    if (it.kind === 'term') return k + 'Lire le terminal';
    if (it.kind === 'phare') return this.bosses.locked() ? 'Le Phare — tenu éteint par le Verrou de Vehl' : k + `Rallumer le Phare — <b class="${this.S.flux >= this.phareCost() ? '' : 'no'}">${fmt(this.phareCost())} ${FLUX}</b>`;
    if (it.kind === 'gate') return k + 'Prendre le Passage vers l\u2019archipel suivant';
  }
  interact(it) {
    if (!it) return; if (it.kind === 'spot') { this.openSpot(it.sp); return; } if (it.kind === 'sell') this.sell(); else if (it.kind === 'buy') this.buy(it.ped); else if (it.kind === 'relais') this.sell(true); else if (it.kind === 'phare') this.relight(); else if (it.kind === 'gate') { if (this.guest()) { this.coop.send({ t: 'gate' }); this.ui.toast('Passage demandé : le groupe part ensemble', 'cyan', 'gate'); } else if (this.onGate) this.onGate(); }
    else if (it.kind === 'term') { const T = TERMINALS[it.t.idx]; this.audio.play('confirm', { vol: 0.6, rate: 0.8 }); this.ui.terminal(T.title, T.text); this.S.seen[it.t.id] = 1; }
  }

  // ---------- Événements du joueur ----------
  onLand(impact, ref, air) {
    const a = this.audio, v = clamp(impact / 28, 0.15, 1); a.play(impact > 14 ? 'land' : 'p_land', { vol: 0.35 + v * 0.5, rate: 1.1 - v * 0.3 }); if (impact > 13) { a.thump(0.3 + v * 0.5, 70, 0.25); this.trauma = Math.min(1, this.trauma + v * 0.6); this.particles.emit(this.player.pos, { n: Math.floor(10 + v * 40), color: 0xffe1c4, speed: 3 + v * 5, up: 1.5, life: 0.6, size: 0.22, gravity: 4, boost: 0.5 }); this.rings.spawn(tmpA.copy(this.player.pos).setY(this.player.pos.y + 0.06), { color: 0xffe1c4, r1: 2 + v * 4, dur: 0.45, boost: 0.5 }); }
    this.vm.dip = Math.min(1, v * 1.4);
    const isl = ref && ref.id ? ref : null;
    if (isl) { const S = this.S, pp = this.player.pos, dx = isl.x - pp.x, dz = isl.z - pp.z, dl = Math.hypot(dx, dz) || 1, k = Math.min(2.5, dl); this.safe = { x: pp.x + dx / dl * k, y: isl.y + 0.2, z: pp.z + dz / dl * k, name: isl.name, id: isl.id }; if (this.onIsland) this.onIsland(isl); if (this.trial && isl.id === this.trial.to) { this.trial = null; this.ui.toast('Épreuve du sablier réussie', 'gold'); this.defi('eclair'); this.refreshObjective(); } if (!S.seen['isl' + isl.id]) { S.seen['isl' + isl.id] = 1; if (isl.id !== 'H') { this.ui.toast('Découverte : ' + isl.name, 'cyan'); a.chord([0, 4, 9], { vol: 0.1, base: 62 + isl.ring * 2 }); } if (isl.secret) this.ui.toast('Secret trouvé', 'gold'); }
      if (isl.ring === 1) this.say('ring1'); if (isl.ring === 2) this.say('ring2'); if (isl.ring === 3) this.say('ring3'); if (isl.ring === 4) this.say('summit'); this.ring = isl.ring; }
  }
  onJump(n) { this.audio.play('p_jump', { vol: 0.5, rate: n === 2 ? 1.35 : 1 }); if (n === 2) { this.audio.whoosh({ dur: 0.2, f0: 500, f1: 2200, vol: 0.12 }); this.particles.emit(this.player.pos, { n: 22, color: 0x7fe9ff, speed: 3.5, up: -2, life: 0.5, size: 0.2, gravity: 2 }); this.rings.spawn(tmpA.copy(this.player.pos), { color: 0x7fe9ff, r1: 2.2, dur: 0.35 }); } }
  onDash() { this.act(2); this.audio.play('dash', { vol: 0.7 }); this.audio.whoosh({ dur: 0.3, f0: 300, f1: 3200, vol: 0.2 }); this.fovKick = 9; this.particles.emit(this.player.eye(tmpA), { n: 30, color: 0xffc266, speed: 5, life: 0.4, size: 0.2, gravity: 0 }); }
  onStep(side) { this.audio.play('step', { vol: (this.player.sprinting ? 0.3 : 0.24) + Math.random() * 0.06, rate: (side > 0 ? 1.18 : 1.3) + Math.random() * 0.1, gap: 0.12 }); }
  onFall() {
    if (this.rescue > 0) return; this.rescue = 1.0; this.S.stats.falls++; if (this.onDrop) this.onDrop(); this.audio.play('p_fall', { vol: 0.6 }); this.audio.whoosh({ dur: 0.9, f0: 2500, f1: 200, vol: 0.2 }); this.ui.fade(true);
  }

  syncHud() { const S = this.S; this.ui.hud({ flux: S.flux, bag: this.bagCount(), cap: this.bagCap(), alt: Math.max(0, this.player.pos.y), best: S.best, sold: S.sold, level: S.level, next: S.level < BEACON.length - 1 ? BEACON[S.level + 1].need : null, prev: BEACON[S.level].need, phare: S.phare, world: S.world || 1, wname: this.world.spec.name, race: this.race(), goal: this.world.byId('S').y, raceTxt: this.raceTxt, law: this.law().name, coop: this.coop ? this.coop.count() : 0, shield: this.race() ? null : { n: this.shieldN(), max: this.shieldMax() }, fx: (this.invT > 0 ? ['Invincible ' + mmss(this.invT)] : []).concat(Object.keys(BOOSTS).filter(k => this.boostOn(k)).map(k => BOOSTS[k].name + ' ' + mmss(S.boost[k]))).join(' · '), life: this.life }); }

  // ---------- Boucle ----------
  update(dt, t, input, playing) {
    this.t = t; const S = this.S, pl = this.player, a = this.audio;
    this.comboT -= dt; this.pickT -= dt; this.intensity = Math.max(0, this.intensity - dt * 0.07); this.trauma = Math.max(0, this.trauma - dt * 1.6); this.fovKick = damp(this.fovKick, 0, 7, dt);
    this.flashLight.intensity = damp(this.flashLight.intensity, 0, 14, dt); this.world.skyMat.uniforms.uGlow.value = damp(this.world.skyMat.uniforms.uGlow.value, S.phare ? 0.12 : 0, 0.8, dt);
    if (this.cine > 0) { this.cine -= dt; if (this.cine <= 0) this.ui.letterbox(false); }
    if (this.endT > 0) { this.endT -= dt; if (this.endT <= 0) { this.ui.ending({ time: S.play, crystals: S.stats.crystals, falls: S.stats.falls, best: S.best, world: S.world || 1 }); this.say('passage'); } }
    this.updateLines(dt);
    if (playing) {
      // Boosts : le temps de jeu les use. L'affichage et l'étiquette de l'étal suivent, une fois par seconde.
      let on = false; for (const k in BOOSTS) if (S.boost[k] > 0) { S.boost[k] = Math.max(0, S.boost[k] - dt); on = true; if (!S.boost[k]) { this.ui.toast(BOOSTS[k].name + ' terminé', 'warn'); this.fxT = 0; } }
      this.fxT -= dt; if (this.invT > 0) on = true; if (this.fxT <= 0 && (on || this.fxOn)) { this.fxT = 1; this.fxOn = on; for (const p of this.pedestals) if (p.kind === 'boost') { p.st = this.shopState(p); this.ui.setLabel(p.label, p.st, S.flux); } this.syncHud(); }
      this.relaisCd -= dt; this.ondeCd -= dt; this.grapCd -= dt;
      if (this.steleT > 0) { this.steleT -= dt; if (this.steleT <= 0) this.steleStep(); }
      if (this.tentT > 0) { this.tentT -= dt; if (this.tentT <= 0) this.enterTent(); }
      if (this.trial) { const tr = this.trial; tr.t -= dt; if (tr.t <= 0) { this.trial = null; this.ui.toast('Sablier vide : retournez-le pour réessayer', 'warn'); this.audio.thump(0.3, 70, 0.2); this.refreshObjective(); } else if (Math.ceil(tr.t) !== tr.sec) { tr.sec = Math.ceil(tr.t); this.refreshObjective(); } }
      for (const sp of this.spots) if (sp.lock > 0) sp.lock = Math.max(0, sp.lock - dt);
      // Invincibilité gagnée sous la tente : un halo doré aux pieds, le temps restant près du sac.
      if (this.invT > 0) { this.invT = Math.max(0, this.invT - dt); on = true; if (Math.random() < dt * 14) this.particles.emit(tmpA.set(pl.pos.x + (Math.random() - 0.5) * 1.1, pl.pos.y + 0.15, pl.pos.z + (Math.random() - 0.5) * 1.1), { n: 1, color: 0xffe9a8, speed: 0.5, up: 2.2, life: 0.7, size: 0.16, gravity: -1 }); if (!this.invT) { this.ui.toast('Invincibilité terminée', 'warn'); this.fxT = 0; } }
      if (input.consume('drone')) this.toggleDrone();
    }
    this.touchUi = !!input.touchMode;
    if (playing) { S.play += dt; if (pl.pos.y > S.best) S.best = pl.pos.y; if (pl.gliding && Math.random() < dt * 30) this.particles.emit(tmpA.set(pl.pos.x + (Math.random() - 0.5) * 1.2, pl.pos.y + 0.2, pl.pos.z + (Math.random() - 0.5) * 1.2), { n: 1, color: 0xffd98a, speed: 0.4, up: 1.5, life: 0.5, size: 0.12, gravity: -1 }); }
    // Rappel par la Balise après une chute dans les nuages.
    if (this.rescue > 0) { this.rescue -= dt; if (this.rescue <= 0.5 && !this.rescued) { this.rescued = true; const sf = (S.perk.rappel || this.race()) && this.safe && this.safe.id !== 'H' ? this.safe : null; this.rescuedTo = sf; if (sf) pl.teleport(V(sf.x, sf.y, sf.z)); else pl.teleport((this.spawnAt || this.world.anchors.spawn).clone().setY(0.2), 0); this.pitchReset = true; } if (this.rescue <= 0) { this.rescue = 0; this.rescued = false; this.ui.fade(false); this.ui.toast(this.rescuedTo ? 'Rappel : ' + this.rescuedTo.name : 'La Balise vous a rappelé', 'cyan', 'fall'); if (!this.race()) this.say('fall'); a.chord([7, 4, 0], { vol: 0.09 }); } }

    // Cristaux : secousse, éclat, repousse.
    for (const c of this.crystals) {
      if (c.boss || c.foe || c.pvp) continue;
      if (!c.alive) { c.grow = damp(c.grow, 0, 16, dt); c.respawn -= dt; if (c.respawn <= 0) { c.alive = true; c.hp = c.def.hp; c.hits = 0; c.cyl.off = false; if (c.center.distanceTo(pl.pos) < 30) { a.bell(a.note(4, 74), { vol: 0.05, dur: 0.8 }); this.particles.emit(c.center, { n: 20, color: c.def.color, speed: 2, up: 2, life: 0.9, size: 0.18, gravity: -1 }); } } }
      else c.grow = damp(c.grow, 1, 5, dt);
      c.shake = damp(c.shake, 0, 9, dt); c.flash = damp(c.flash, 0, 7, dt);
      const dmgS = 0.78 + 0.22 * (c.hp / c.def.hp), sq = 1 + c.shake * 0.16 * Math.sin(t * 60), base = c.grow * dmgS;
      c.g.scale.set(base * (2 - sq), base * sq, base * (2 - sq)); c.g.visible = c.grow > 0.02;
      c.g.rotation.z = c.shake * 0.07 * Math.sin(t * 73); c.mat.emissiveIntensity = (0.36 + 0.1 * Math.sin(t * 1.7 + c.center.x)) * this.glowK + c.flash * 1.4 + (c === this.target ? 0.22 : 0);
    }

    this.hurtT -= dt; this.party(playing); this.bosses.update(dt, t, playing); this.sentinels.update(dt, t, playing);
    const gt = this.gate; if (gt.g.visible) { gt.ring.rotation.z = t * 0.5; gt.veil.material.opacity = 0.26 + Math.sin(t * 2.3) * 0.08; }
    // Visée et récolte.
    const free = playing && !this.ui.modal, tgt = free ? this.aim() : (this.target = null);
    // Sans cristal en vue, le viseur montre l'ancre que le grappin attraperait.
    this.grab = free && !tgt ? this.grabTarget() : null; const shown = tgt || this.grab;
    if (shown !== this.lastTarget) { this.lastTarget = shown; this.ui.target(tgt ? { name: tgt.def.name, hp: tgt.hp / tgt.def.hp, locked: !this.canHarvest(tgt), need: TOOLS[tgt.def.tier].name } : this.grab ? { name: 'Ancre : ' + this.grab.name, hp: 1 } : null); }
    this.updateTool(dt, input, playing);
    if (free) { if (input.consume('onde')) this.shock(); if (input.consume('grap')) this.grapple(); }
    this.updateGadgets(dt, t, playing);

    // Éclats.
    this.updateShards(dt);
    this.updateSell(dt);

    // Balise, Phare, étals, rampes.
    const bs = this.beaconStrength(); this.beaconPulse = damp(this.beaconPulse, 0, 6, dt);
    this.beaconCore.rotation.y = t * 0.8; this.beaconCore.rotation.x = Math.sin(t * 0.5) * 0.3; this.beaconCore.position.y = 3.1 + Math.sin(t * 1.3) * 0.15; this.beaconCore.scale.setScalar(1 + this.beaconPulse * 0.35);
    this.beaconCoreMat.emissiveIntensity = 0.5 + bs * 2.2 + this.beaconPulse * 4; this.beaconLight.intensity = 7 + bs * 20 + this.beaconPulse * 26;
    this.beaconBeam.material.uniforms.uStrength.value = bs * 0.8 + this.beaconPulse * 0.3; this.beaconBeam.material.uniforms.uTime.value = t; this.beaconArcs.forEach((arc, i) => { arc.rotation.set(t * (0.5 + i * 0.2) + i, t * (0.35 + i * 0.15), i * 1.3); });
    const ph = this.phare; ph.core.rotation.y = t * 0.6; if (ph.lit > 0) { ph.lit = Math.min(1, ph.lit + dt * 0.4); ph.beam.material.uniforms.uStrength.value = 2.4 * ph.lit; ph.beam.material.uniforms.uTime.value = t; ph.light.intensity = 700 * ph.lit; }
    for (const p of this.pedestals) { if (p.hidden) continue; if (p.holder) { p.holder.rotation.y = t * 0.9; p.holder.position.y = 2.0 + Math.sin(t * 1.6 + p.pos.x) * 0.12; } p.halo.material.uniforms.uTime.value = t; }
    for (const pad of this.pads) {
      const on = S.level >= pad.level; pad.col.visible = on; pad.mat.emissiveIntensity = on ? 2.2 + Math.sin(t * 4) * 0.6 : 0.12; pad.col.material.uniforms.uTime.value = t; pad.cool -= dt;
      if (on && playing && pad.cool <= 0 && pl.grounded && Math.hypot(pl.pos.x - pad.pos.x, pl.pos.z - pad.pos.z) < 1.25) {
        const T = pad.T, v = tmpA.copy(pad.target).sub(pl.pos).multiplyScalar(1 / T); v.y += 0.5 * PLAYER.G * pl.gravK * T; pl.launch(v.clone()); pad.cool = 2;
        a.whoosh({ dur: 0.9, f0: 250, f1: 4000, vol: 0.3 }); a.thump(0.6, 60, 0.4); a.play('dash', { vol: 0.6, rate: 0.7 }); a.chord([0, 7, 12], { vol: 0.09, stagger: 0.1 }); this.trauma = 0.7; this.fovKick = 14;
        this.particles.emit(tmpB.copy(pad.pos).setY(0.6), { n: 90, color: 0x7fe9ff, speed: 7, up: 9, life: 1, size: 0.26, gravity: 3 }); this.rings.spawn(tmpC.copy(pad.pos).setY(0.3), { color: 0x7fe9ff, r1: 7, dur: 0.6 });
      }
      if (on && Math.random() < dt * 14) this.particles.emit(tmpB.set(pad.pos.x + (Math.random() - 0.5) * 2, 0.3, pad.pos.z + (Math.random() - 0.5) * 2), { n: 1, color: 0x7fe9ff, speed: 0.3, up: 5, life: 1.2, size: 0.14, gravity: -2, drag: 0.4 });
    }
    // Traînée en vol lancé ou en chute rapide.
    if (playing && (pl.launched || pl.vel.y < -22) && Math.random() < dt * 40) this.particles.emit(pl.eye(tmpA).addScaledVector(this.camera.getWorldDirection(tmpB), 3).add(tmpC.set((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 4)), { n: 1, color: 0xffffff, speed: 0.2, life: 0.5, size: 0.1, gravity: 0, boost: 0.8 });

    // Interaction.
    if (playing && !this.ui.modal) { const it = this.findInteract(); this.ui.prompt(this.promptFor(it)); if (input.consume('interact')) this.interact(it); } else this.ui.prompt(null);

    // Lueur de Lumen et ambiance sonore.
    pl.eye(this.lumenLight.position); this.lumenLight.intensity = 1.1 + this.intensity * 1.4;
    const fallSp = Math.max(0, -pl.vel.y - 6) / 40, wind = 0.035 + clamp(pl.pos.y / 90, 0, 1) * 0.07 + clamp(fallSp, 0, 1) * 0.5 + (pl.launched ? 0.25 : 0) + clamp((pl.speed - 9) / 30, 0, 0.2);
    a.setWind(playing ? wind : 0.02, clamp(pl.pos.y / 100 + fallSp, 0, 1)); a.setMood(this.ring >= 3 ? 3 : this.ring || 0, this.intensity);
    this.chirpT = (this.chirpT || 3) - dt; if (this.chirpT <= 0) { this.chirpT = 3 + Math.random() * 7; if (playing && pl.pos.y < 45) a.chirp(); }
  }

  // Onde de choc (R) : frappe tout ce qui se tient autour du joueur, cristaux, sentinelles, éclats de Gardien.
  shock() {
    const S = this.S, lv = (S.gad.onde | 0) - 1; if (lv < 0 || !this.canOnde) return; if (this.ondeCd > 0) { this.ui.toast(`Onde de choc : encore ${Math.ceil(this.ondeCd)} s`, 'warn', 'ondecd'); return; }
    this.act(3); const Gd = GADGETS.onde, R = Gd.r[lv], T = this.tool(), dmg = Gd.mul[lv] * (T.beam ? T.dps * 0.25 : T.dmg) * this.power(), pl = this.player, from = pl.eye(tmpA).clone(); this.ondeCd = Gd.cd[lv];
    for (const c of this.crystals.slice()) if (c.alive && Math.abs(c.center.y - from.y) < 5 && Math.hypot(c.center.x - from.x, c.center.z - from.z) < R + c.rad) this.strike(c, dmg, from);
    const feet = tmpB.copy(pl.pos).setY(pl.pos.y + 0.12); this.rings.spawn(feet, { color: 0xc19bff, r0: 0.6, r1: R, dur: 0.45, boost: 2 }); this.rings.spawn(feet, { color: 0xffffff, r0: 0.3, r1: R * 0.6, dur: 0.3 });
    this.particles.emit(feet, { n: 70, color: 0xc19bff, speed: R * 1.6, up: 1.5, life: 0.5, size: 0.24, gravity: 3 }); this.audio.thump(0.7, 58, 0.4); this.audio.whoosh({ dur: 0.45, f0: 1800, f1: 200, vol: 0.25 }); this.audio.play('dash', { vol: 0.5, rate: 0.6 });
    this.trauma = Math.min(1, this.trauma + 0.55); this.fovKick = Math.max(this.fovKick, 5); this.ui.flash('#c19bff', 0.14);
  }
  // Grappin (G) : une île à la fois. Seules comptent les ancres des passages qui partent de l'île où le joueur se tient.
  // wide : choix au déclenchement, sans viser juste (au doigt, l'ancre la plus proche du regard, où qu'elle soit) ; sinon l'ancre que montre le viseur.
  grabTarget(wide) {
    if (!this.canGrap) return null; const eye = this.player.eye(tmpA), dir = this.camera.getWorldDirection(tmpB), R = GADGETS.grappin.range[0], here = this.safe ? this.safe.id : 'H'; let best = null, bd = wide ? (this.touchUi ? -2 : 0.25) : 0.94;
    for (const g of this.world.grabs) { if (g.a !== here) continue; const ox = g.pos.x - eye.x, oy = g.pos.y - eye.y, oz = g.pos.z - eye.z, d = Math.hypot(ox, oy, oz); if (d > Math.min(R, this.grabReach(g)) || d < 5) continue; const dot = (ox * dir.x + oy * dir.y + oz * dir.z) / d; if (dot > bd) { bd = dot; best = g; } }
    return best;
  }
  // Portée d'une ancre : la distance qui la sépare du bord de l'île de départ, plus huit mètres. Il faut donc avoir traversé
  // l'île jusqu'au bord qui regarde l'île suivante.
  grabReach(g) {
    if (g.reach === undefined) { const A = this.world.byId(g.a); if (!A) g.reach = GADGETS.grappin.range[0]; else { const dx = g.pos.x - A.x, dz = g.pos.z - A.z, flat = Math.hypot(dx, dz), edge = A.rad ? A.rad(Math.atan2(dz, dx)) : A.r; g.reach = clamp(Math.hypot(Math.max(0, flat - edge), g.pos.y - A.y) + 8, 16, GADGETS.grappin.range[0]); } }
    return g.reach;
  }
  grapple() {
    if (!this.canGrap) return; const pl = this.player;
    if (this.grapCd > 0) { this.ui.toast(`Grappin : encore ${Math.ceil(this.grapCd)} s`, 'warn', 'grapcd'); return; }
    const g = this.grab || this.grabTarget(true);
    if (!g) { const here = this.safe ? this.safe.id : 'H', some = this.world.grabs.some(x => x.a === here); this.ui.toast(some ? (this.touchUi ? 'Grappin : approchez-vous du bord, face à l\u2019île suivante' : 'Grappin : tournez-vous vers l\u2019anneau doré de l\u2019île suivante et approchez-vous du bord') : 'Grappin : aucune ancre ne part de cette île', 'warn', 'grapno'); this.audio.play('ui', { vol: 0.6, rate: 0.5, jitter: 0 }); return; }
    // Le grappin tire le joueur le long d'une courbe jusqu'au point de pose, juste derrière l'ancre. Le trajet est imposé :
    // rien ne l'arrête en route, ni une plateforme au-dessus de la tête, ni le bord de l'île visée.
    const d = tmpC.copy(g.land).sub(pl.pos).length(), T = clamp(d / 27, 0.7, 2.4);
    this.act(4); this.zip = { a: pl.pos.clone(), b: g.land.clone(), T, t: 0, h: clamp(d * 0.1, 1.5, 5) }; pl.launch(tmpC.set(0, 0, 0)); this.grapCd = T + GADGETS.grappin.cd; this.ropeTo.copy(g.pos); this.ropeT = T;
    this.audio.play('shoot', { vol: 0.5, rate: 1.4 }); this.audio.whoosh({ dur: 0.7, f0: 300, f1: 3600, vol: 0.25 }); this.fovKick = 11; this.trauma = Math.min(1, this.trauma + 0.3);
    this.particles.emit(g.pos, { n: 30, color: 0xffd98a, speed: 4, life: 0.5, size: 0.2, gravity: 0 }); this.ui.toast('Grappin : ' + g.name, 'cyan', 'grap' + g.b);
  }
  // Drone : coupé ou remis en route d'une touche (T) ou d'un bouton. Le choix est gardé dans la partie.
  toggleDrone() {
    const S = this.S; if (!(S.gad.drone > 0) || this.race()) return; S.droneOff = S.droneOff ? 0 : 1; this.gadKey = '';
    this.audio.play('confirm', { vol: 0.5, rate: S.droneOff ? 0.7 : 1.2 }); this.ui.toast(S.droneOff ? 'Drone coupé : il ne ramasse plus et ne tire plus' : 'Drone en route', 'cyan', 'drone'); this.save.write();
  }
  updateGadgets(dt, t, playing) {
    const S = this.S, pl = this.player, dr = this.drone, has = playing && !this.race() && S.gad.drone > 0 && !S.droneOff; dr.g.visible = has;
    const z = this.zip;
    if (z && this.rescue > 0) this.zip = null;
    else if (z) { // montée rapide d'abord, puis glissade jusqu'à la pose
      z.t += dt; const s = Math.min(1, z.t / z.T), u = s * s * (3 - 2 * s), e = 1 - (1 - u) * (1 - u);
      pl.pos.set(z.a.x + (z.b.x - z.a.x) * u, z.a.y + (z.b.y - z.a.y) * e + z.h * 4 * u * (1 - u), z.a.z + (z.b.z - z.a.z) * u); pl.vel.set(0, 0, 0); pl.launched = true; pl.grounded = false;
      if (s >= 1) { this.zip = null; pl.launched = false; pl.vel.set((z.b.x - z.a.x) / z.T * 0.2, -1, (z.b.z - z.a.z) / z.T * 0.2); }
    }
    if (has) { // Drone récolteur : devant l'épaule droite ; une décharge par seconde sur le cristal visé, sinon sur le plus proche.
      const sy = Math.sin(pl.yaw), cy = Math.cos(pl.yaw); tmpA.set(pl.pos.x - sy * 1.7 + cy * 1.5, pl.pos.y + 2.5 + Math.sin(t * 2.1) * 0.12, pl.pos.z - cy * 1.7 - sy * 1.5);
      if (dr.pos.distanceTo(tmpA) > 30) dr.pos.copy(tmpA); else { dr.pos.x = damp(dr.pos.x, tmpA.x, 5, dt); dr.pos.y = damp(dr.pos.y, tmpA.y, 5, dt); dr.pos.z = damp(dr.pos.z, tmpA.z, 5, dt); }
      dr.g.position.copy(dr.pos); dr.g.rotation.y = pl.yaw + Math.PI; dr.zapT -= dt;
      if (dr.zapT <= 0 && !this.ui.modal) {
        dr.zapT = 1; const lv = S.gad.drone - 1, R = GADGETS.drone.range[lv]; let c = this.target && this.canHarvest(this.target) ? this.target : null;
        if (!c) { let bd = R; for (const o of this.crystals) { if (o.boss || o.foe || o.pvp || !o.alive || o.grow < 0.6 || !this.canHarvest(o)) continue; const d = o.center.distanceTo(pl.pos); if (d < bd) { bd = d; c = o; } } }
        if (c) { const T = this.tool(), dmg = GADGETS.drone.zap[lv] * (T.beam ? T.dps * 0.5 : T.dmg * 1.5) * this.power(); this.zapTo.copy(c.center); this.zapT = 0.16; this.strike(c, dmg, dr.pos); this.audio.play('shoot', { vol: 0.1, rate: 1.9, gap: 0.2 }); }
      }
    }
    this.zapT -= dt; this.zapLine.visible = has && this.zapT > 0; if (this.zapLine.visible) { this.stretch(this.zapLine, dr.pos, this.zapTo); this.zapLine.material.opacity = this.zapT / 0.16 * 0.9; }
    this.ropeT -= dt; this.rope.visible = playing && this.ropeT > 0; if (this.rope.visible) { this.stretch(this.rope, tmpA.set(pl.pos.x, pl.pos.y + 1.1, pl.pos.z), this.ropeTo, 1.4); this.rope.material.opacity = Math.min(1, this.ropeT / 0.2) * 0.9; }
    // Courants ascendants (loi d'archipel) : une colonne d'air porte jusqu'à l'île suivante.
    for (const v of this.world.vents) {
      v.cool -= dt; if (!playing || v.cool > 0 || !pl.grounded || Math.abs(pl.pos.y - v.pos.y) > 1.5 || Math.hypot(pl.pos.x - v.pos.x, pl.pos.z - v.pos.z) > 1.4) continue;
      const d = Math.hypot(v.target.x - pl.pos.x, v.target.z - pl.pos.z), T = 1.6 + d / 40, vel = tmpA.copy(v.target).sub(pl.pos).multiplyScalar(1 / T); vel.y += 0.5 * PLAYER.G * pl.gravK * T; pl.launch(vel.clone()); v.cool = 2.5;
      this.audio.whoosh({ dur: 1.1, f0: 200, f1: 3200, vol: 0.3 }); this.audio.thump(0.4, 70, 0.3); this.fovKick = 12; this.trauma = Math.min(1, this.trauma + 0.4); this.particles.emit(tmpB.copy(v.pos).setY(v.pos.y + 0.6), { n: 70, color: 0xf4f8ff, speed: 6, up: 9, life: 1, size: 0.24, gravity: 2 }); this.ui.toast('Courant vers ' + v.name, 'cyan', 'vent' + v.name);
    }
    // Touches des gadgets : affichées quand le gadget est acquis, grisées pendant la recharge.
    const gw = this.canGrap && this.grapCd <= 0 && playing ? this.grab || this.grabTarget(true) : null, key = (this.canOnde ? (this.ondeCd > 0 ? 'c' : 'r') : '-') + (this.canGrap ? (this.grapCd > 0 ? 'c' : gw ? 'r' : 'n') : '-') + (S.gad.drone > 0 && !this.race() ? (S.droneOff ? 'o' : 'r') : '-') + (gw ? gw.name : ''); if (key !== this.gadKey) { this.gadKey = key; this.ui.gadgets(key); }
  }

  updateTool(dt, input, playing) {
    const vm = this.vm, T = this.tool(), pl = this.player, a = this.audio; const firing = playing && !this.ui.modal && input.key('Fire') && vm.equip >= 1;
    vm.equip = Math.min(1, vm.equip + dt * 2.6); vm.kick = damp(vm.kick, 0, 12, dt); vm.dip = damp(vm.dip, 0, 9, dt); vm.cd -= dt;
    if (T.beam) {
      // Foreuse : rayon continu, dégâts par seconde, retours rythmés.
      if (firing) {
        if (!vm.beamOn) { vm.beamOn = true; a.startBeam(); a.play('shoot', { vol: 0.5 }); }
        const eye = pl.eye(tmpA), dir = this.camera.getWorldDirection(tmpB), c = this.target; const dist = c ? this.targetT : T.reach, end = tmpC.copy(eye).addScaledVector(dir, dist);
        const right = tmpS.crossVectors(dir, UP).normalize(), muzzle = eye.clone().addScaledVector(right, 0.3).addScaledVector(UP, -0.24).addScaledVector(dir, 0.75), d = end.clone().sub(muzzle), len = d.length();
        this.beam.visible = true; this.beam.position.copy(muzzle).addScaledVector(d, 0.5); this.beam.quaternion.setFromUnitVectors(UP, d.normalize()); this.beam.scale.set(1 + Math.sin(this.t * 60) * 0.25, len, 1 + Math.sin(this.t * 60) * 0.25);
        vm.tick -= dt; this.trauma = Math.max(this.trauma, 0.12);
        if (c) { if (c.pvp) { if (vm.tick <= 0) { vm.tick = 0.3; this.pvpHit(c, false); } } else if (this.canHarvest(c)) { this.dmg(c, T.dps * this.power() * dt); c.shake = Math.max(c.shake, 0.5); c.flash = Math.max(c.flash, 0.6); this.intensity = Math.min(1, this.intensity + dt * 0.5); if (vm.tick <= 0) { vm.tick = 0.09; c.hits++; this.combo = Math.min(this.combo + 1, 13); this.comboT = 1.2; a.play('hit', { vol: 0.3, rate: 1.2 + this.combo * 0.03, gap: 0.05 }); a.bell(a.note(this.combo, 62), { vol: 0.05, dur: 0.3 }); this.particles.emit(end, { n: 8, color: c.def.color, speed: 7, dir: dir.clone().multiplyScalar(-1), spread: 0.8, up: 2, life: 0.5, size: 0.2, gravity: 12 }); this.ui.hitmarker('hit'); const due = this.due(c); while (c.given < due) { this.spawnShard(c, end, dir.clone().multiplyScalar(-1)); c.given++; } this.ui.target({ name: c.def.name, hp: Math.max(c.hp, 0) / c.def.hp }); }
            if (c.hp <= 0) this.shatter(c, end); }
          else if (vm.tick <= 0) { vm.tick = 0.3; this.hit(c, 0, false); } }
        else if (vm.tick <= 0) { vm.tick = 0.06; this.particles.emit(end, { n: 1, color: 0x7fe9ff, speed: 1, life: 0.3, size: 0.12, gravity: 0 }); }
        this.flashLight.position.copy(end); this.flashLight.color.set(0x7fe9ff); this.flashLight.intensity = 6;
      } else if (vm.beamOn) { vm.beamOn = false; a.stopBeam(); this.beam.visible = false; }
    } else {
      if (firing && vm.swing < 0 && vm.cd <= 0) { vm.swing = 0; vm.hit = false; this.act(1); vm.variant = -vm.variant; a.whoosh({ dur: T.swing * 0.6, f0: 500 - this.S.tool * 60, f1: 2600 - this.S.tool * 300, vol: 0.14 + this.S.tool * 0.03, delay: T.swing * 0.15 }); }
      if (vm.swing >= 0) {
        if (vm.hitstop > 0) vm.hitstop -= dt; else vm.swing += dt / T.swing;
        if (!vm.hit && vm.swing >= IMPACT_T) {
          vm.hit = true; const c = this.aim();
          const dmg = T.dmg * this.power();
          if (c) { this.hit(c, dmg, this.S.tool >= 3); if (T.cleave) for (const o of this.crystals) if (o !== c && o.alive && this.canHarvest(o) && o.center.distanceTo(c.center) < T.cleave + o.rad) { this.targetT = o.center.distanceTo(pl.eye(tmpA)); const keep = this.target; this.target = o; this.hit(o, dmg, true); this.target = keep; } }
          else this.fovKick = Math.max(this.fovKick, 0.5);
        }
        if (vm.swing >= 1) { vm.swing = -1; vm.cd = 0.02; }
      }
    }
    // Pose de l'outil : repos + geste + balancement + inertie du regard.
    // Le balancement suit le pas du joueur : l'outil descend à la pose du pied et penche du côté de l'appui.
    vm.bob += dt * 2.2; const amp = this.bobAmp || 0, sw = Math.sin((pl.gait || 0) * Math.PI), side = pl.stepSide || 1;
    vm.lagX = damp(vm.lagX, clamp(input.lookDX * 0.0025, -0.12, 0.12), 10, dt); vm.lagY = damp(vm.lagY, clamp(input.lookDY * 0.0025, -0.1, 0.1), 10, dt);
    let k = { rx: 0, rz: 0, ry: 0, px: 0, py: 0, pz: 0 };
    if (vm.swing >= 0) { const s = clamp(vm.swing, 0, 1); let i = 0; while (i < KEYS.length - 2 && s > KEYS[i + 1].t) i++; const A = KEYS[i], B = KEYS[i + 1], u = smooth(clamp((s - A.t) / (B.t - A.t), 0, 1)); for (const n in k) k[n] = lerp(A[n], B[n], u); k.rx *= vm.cfg.sw; k.rz *= vm.cfg.slash * (vm.variant > 0 ? 1 : 0.35); k.ry *= vm.variant > 0 ? 1 : 0.5; }
    const rest = vm.cfg.rest;
    const eq = 1 - smooth(vm.equip), fallOff = clamp(pl.vel.y * 0.006, -0.08, 0.08), fire = T.beam && vm.beamOn ? 1 : 0;
    vm.pivot.position.set(rest.x + k.px + side * sw * 0.022 * amp + Math.sin(vm.bob) * 0.003 - vm.lagX, rest.y + k.py + (sw - 0.6) * 0.03 * amp + Math.sin(vm.bob * 0.7) * 0.003 - vm.dip * 0.09 - eq * 0.7 - fallOff + vm.lagY + (Math.random() - 0.5) * 0.006 * fire, rest.z + k.pz + vm.kick * 0.05 + fire * 0.03);
    vm.pivot.rotation.set(rest.rx + k.rx + vm.kick * 0.1 + eq * 0.9 + vm.dip * 0.12 + (0.6 - sw) * 0.035 * amp, rest.ry + k.ry - vm.lagX * 1.5, rest.rz + k.rz + side * sw * 0.04 * amp, 'YXZ');
    this.vmSun.position.copy(this.sunDir).applyQuaternion(tmpQ.copy(this.camera.quaternion).invert());
  }

  updateShards(dt) {
    const pl = this.player, chest = tmpA.set(pl.pos.x, pl.pos.y + 1.0, pl.pos.z), full = this.bagCount() >= this.bagCap(), mr = this.magnetR(); let n = 0; const mesh = this.shardMesh;
    for (const s of this.shards) {
      if (!s.on) continue; s.age += dt; s.spin += dt * 4;
      const dx = chest.x - s.x, dy = chest.y - s.y, dz = chest.z - s.z, d = Math.hypot(dx, dy, dz);
      if (s.hold > 0) s.hold -= dt;
      if (s.state !== 2 && s.age > 0.4 && !(s.hold > 0) && !full && d < mr) { s.state = 2; s.mt = 0; }
      if (s.state === 2) { if (full) { s.state = 0; s.vx = s.vy = s.vz = 0; } else { s.mt += dt; const sp = 7 + s.mt * 40; s.x += dx / d * sp * dt; s.y += dy / d * sp * dt; s.z += dz / d * sp * dt; if (d < 0.6 || sp * dt > d) { this.collect(s); continue; } } }
      else if (s.state === 0) {
        s.vy -= 20 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; const g = pl.support(s.x, s.z, s.y + 0.8).y;
        if (g > -1e8 && s.y < g + 0.28) { s.y = g + 0.28; if (Math.abs(s.vy) > 2.2) { s.vy = -s.vy * 0.4; s.vx *= 0.6; s.vz *= 0.6; } else { s.state = 1; s.rest = s.y; } }
        else if (g < -1e8 && s.age > 0.7) { s.state = 1; s.rest = s.y; } // au-dessus du vide : l'éclat flotte
      } else { s.y = s.rest + 0.12 + Math.sin(s.spin * 0.6) * 0.07; if (s.age > 90) { s.on = false; continue; } }
      const sc = (s.state === 2 ? 0.8 : 1) * Math.min(1, s.age * 6); tmpQ.setFromAxisAngle(UP, s.spin); tmpM.compose(tmpB.set(s.x, s.y, s.z), tmpQ, tmpS.set(sc, sc, sc)); mesh.setMatrixAt(n, tmpM); mesh.setColorAt(n, this.shardCol[s.type]); n++;
      if (s.state === 2 && Math.random() < dt * 30) this.particles.emit(tmpB, { n: 1, color: this.shardCol[s.type], speed: 0.4, life: 0.3, size: 0.1, gravity: 0, boost: 0.6 });
    }
    if (this.selling) for (const o of this.selling.list) { if (o.done || o.t < 0 || n >= 600) continue; tmpQ.setFromAxisAngle(UP, o.t * 12); tmpM.compose(tmpB.set(o.x, o.y, o.z), tmpQ, tmpS.set(1, 1, 1)); mesh.setMatrixAt(n, tmpM); mesh.setColorAt(n, this.shardCol[o.type]); n++; if (Math.random() < dt * 40) this.particles.emit(tmpB, { n: 1, color: this.shardCol[o.type], speed: 0.3, life: 0.35, size: 0.12, gravity: 0, boost: 0.7 }); }
    mesh.count = n; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  // Étiquettes des étals, des rampes et du Phare : projetées depuis la scène.
  updateLabels(w, h) {
    const cam = this.camera, pp = this.player.pos; const place = (el, pos, y, maxD, show = true) => { const d = Math.hypot(pos.x - pp.x, pos.z - pp.z, pos.y - pp.y); tmpA.set(pos.x, pos.y + y, pos.z).project(cam); const vis = show && d < maxD && tmpA.z < 1 && Math.abs(tmpA.x) < 1.2 && Math.abs(tmpA.y) < 1.2; this.ui.placeLabel(el, (tmpA.x * 0.5 + 0.5) * w, (-tmpA.y * 0.5 + 0.5) * h, clamp(7 / d, 0.45, 1), vis, d < 6); };
    const solo = !this.race(); for (const p of this.pedestals) place(p.label, p.pos, p.lh, 26, solo && !p.hidden);
    for (const pad of this.pads) { const on = this.S.level >= pad.level; if (pad.shown !== on) { pad.shown = on; this.ui.setLabel(pad.label, on ? { name: 'Rampe', desc: 'Vers ' + pad.name, owned: true, plain: true } : { name: 'Rampe éteinte', desc: `Palier ${pad.level} de la Balise : ${fmt(BEACON[pad.level].need)} ${FLUX} vendus`, owned: true, plain: true }, 0); } place(pad.label, pad.pos, 2.4, 14, solo); }
    place(this.phare.label, this.phare.pos, 4.2, 30, !this.race()); place(this.gate.label, this.gate.pos, 4.6, 22, this.gate.g.visible);
  }
}
