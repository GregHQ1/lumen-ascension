// Adversaires humanoïdes. `figure` fabrique une silhouette animée teintée en pastel (Gardiens et sentinelles s'en servent).
// Les sentinelles gardent les îles : elles patrouillent, poursuivent le joueur sur leur île, frappent après un geste qui se voit venir.
// Un coup reçu repousse et vide une part du sac, sauf si le bouclier l'encaisse. Elles se frappent avec l'outil, comme un cristal.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { models } from './assets.js';
import { FOES, FOE_RING, damp, clamp } from './data.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const tA = V(), tB = V();
const cache = new Map();
// Teinte pastel à deux tons. La couleur dominante du modèle (sa peau) prend la teinte demandée ; les autres couleurs (ventre, cornes,
// tissu) gardent une part de leur écart de teinte et deviennent l'accent. Le métal reste un gris à peine teinté, les parties sombres
// un ton profond de la teinte. Les yeux, pupilles et dents (blanc pur, noir des pupilles) ne changent pas : le visage reste lisible.
const domHue = {};
function dominant(name) {
  if (name in domHue) return domHue[name];
  const bins = new Float32Array(24), c = new THREE.Color(), o = {};
  models[name].scene.traverse(m => { const a = m.isMesh && m.geometry.attributes.color; if (!a) return; for (let i = 0; i < a.count; i++) { c.fromBufferAttribute(a, i); c.getHSL(o, THREE.SRGBColorSpace); if (o.s >= 0.2) bins[Math.floor(o.h * 24) % 24]++; } });
  let best = 0; for (let i = 1; i < 24; i++) if (bins[i] > bins[best]) best = i; return domHue[name] = (best + 0.5) / 24;
}
function pastel(geo, hex, key, hd) {
  const k = key + ':' + hex; if (cache.has(k)) return cache.get(k);
  const g = geo.clone(), a = geo.attributes.color.clone(), th = {}, o = {}, c = new THREE.Color(); new THREE.Color(hex).getHSL(th, THREE.SRGBColorSpace); g.setAttribute('color', a);
  for (let i = 0; i < a.count; i++) {
    c.fromBufferAttribute(a, i); c.getHSL(o, THREE.SRGBColorSpace);
    if (o.s < 0.16) {
      if (o.l > 0.8 || Math.abs(o.l - 0.11) < 0.02) continue; // yeux, dents, pupilles
      if (o.l < 0.3) c.setHSL(th.h, 0.24, 0.2 + o.l * 0.6, THREE.SRGBColorSpace); else c.setHSL(th.h, 0.1, o.l * 0.42 + 0.44, THREE.SRGBColorSpace);
    } else {
      let dh = o.h - hd; dh -= Math.round(dh); const h = th.h + clamp(dh * 0.6, -0.3, 0.3);
      c.setHSL((h + 1) % 1, Math.min(0.6, o.s * 0.5 + 0.24), o.l * 0.62 + 0.27, THREE.SRGBColorSpace);
    }
    a.setXYZ(i, c.r, c.g, c.b);
  }
  a.needsUpdate = true; cache.set(k, g); return g;
}
// À chaque changement d'archipel, une fois les silhouettes retirées de la scène : les géométries teintées de l'espèce précédente sont libérées.
export function flushFigures() { for (const g of cache.values()) g.dispose(); cache.clear(); }

// Silhouette animée : hauteur en mètres, pieds à y = 0. Clips : Idle, Walk, Run, Punch, Weapon, HitReact, Death, Jump.
export function figure(name, height, tint) {
  const m = models[name], inner = SkeletonUtils.clone(m.scene), s = height / m.size.y, group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0, emissive: new THREE.Color(tint), emissiveIntensity: 0.14 });
  const hd = dominant(name); let n = 0; inner.traverse(o => { if (o.isMesh) { o.geometry = pastel(o.geometry, tint, name + n++, hd); o.material = mat; o.frustumCulled = false; o.castShadow = true; o.receiveShadow = false; } });
  inner.scale.setScalar(s); inner.position.set(-m.center.x * s, -m.min.y * s, -m.center.z * s); group.add(inner);
  const mixer = new THREE.AnimationMixer(inner), acts = {}; for (const c of m.animations) acts[c.name] = mixer.clipAction(c);
  const f = {
    group, mixer, mat, h: height, cur: null, name: '',
    // Joue un clip, en boucle ou une fois (il tient alors sa dernière pose). Renvoie sa durée à cette vitesse.
    play(clip, once = false, speed = 1, fade = 0.16) {
      const a = acts[clip]; if (!a) return 0; if (f.cur === a && !once) { a.timeScale = speed; return a.getClip().duration / speed; }
      a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = once; a.timeScale = speed; a.setEffectiveWeight(1); a.fadeIn(fade); a.play();
      if (f.cur && f.cur !== a) f.cur.fadeOut(fade); f.cur = a; f.name = clip; return a.getClip().duration / speed;
    },
    dur(clip) { const a = acts[clip]; return a ? a.getClip().duration : 0; },
    dispose() { mat.dispose(); inner.traverse(o => { if (o.isSkinnedMesh && o.skeleton) o.skeleton.dispose(); }); },
  };
  f.play('Idle'); mixer.update(Math.random() * 2);
  return f;
}

export class Sentinels {
  constructor(game) { this.g = game; this.list = []; this.warnGeo = new THREE.RingGeometry(0.8, 1, 36); this.seen = false; }
  clear() {
    const G = this.g;
    for (const s of this.list) { G.scene.remove(s.fig.group); G.scene.remove(s.warn); s.fig.dispose(); s.warn.material.dispose(); const i = G.world.cyls.indexOf(s.e.cyl); if (i >= 0) G.world.cyls.splice(i, 1); }
    for (let i = G.crystals.length - 1; i >= 0; i--) if (G.crystals[i].foe) G.crystals.splice(i, 1);
    this.list.length = 0;
  }
  // Une sentinelle par poste de garde de l'archipel. Aucune en course.
  load() {
    this.clear(); const G = this.g; if (G.race()) return;
    for (const post of G.world.posts) this.list.push(this.make(post));
  }
  make(post) {
    const G = this.g, R = FOE_RING[post.ring] || FOE_RING[1], kind = G.world.spec.foe || 'yeti', F = FOES[kind], law = G.law(), hp = R.hp * G.mult();
    const fig = figure(kind, F.h, R.color); fig.group.position.set(post.x, post.y, post.z); G.scene.add(fig.group);
    const warn = new THREE.Mesh(this.warnGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(R.color).multiplyScalar(1.8), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); warn.rotation.x = -Math.PI / 2; warn.visible = false; G.scene.add(warn);
    // Elle se vise et se frappe comme un cristal : même geste, mêmes retours, et les éclats tombent au fil des coups.
    const e = { foe: true, type: R.type, def: { name: F.name, hp, shards: Math.round(R.shards * (law.loot || 1)), tier: 1, color: R.color, respawn: 70 }, g: fig.group, mat: fig.mat, h: F.h, hp, alive: true, respawn: 0, shake: 0, flash: 0, grow: 1, given: 0, hits: 0,
      cyl: { x: post.x, z: post.z, r: 0.55, y0: post.y, y1: post.y + F.h * 0.9, off: false }, center: V(post.x, post.y + F.h * 0.55, post.z), rad: F.h * 0.4 };
    const s = { e, fig, warn, kind, F, isl: post.isl, home: V(post.x, post.y, post.z), pos: V(post.x, post.y, post.z), yaw: Math.random() * 6.283, state: 'idle', t: 1 + Math.random() * 3, cd: 0, stun: 0, aggro: 0, dead: 0, seenHits: 0, tx: post.x, tz: post.z, struck: false };
    e.onBreak = () => this.killed(s); G.world.cyls.push(e.cyl); G.crystals.push(e); return s;
  }
  killed(s) {
    const G = this.g, S = G.S; s.dead = 0; s.state = 'dead'; s.warn.visible = false; s.fig.play('Death', true, 1.2); S.stats.foes = (S.stats.foes || 0) + 1; G.defi('foes');
    G.audio.play('downed', { vol: 0.5, rate: 1.3 });
  }
  // Reste sur son île et près de son poste, contourne le décor.
  walk(s, tx, tz, speed, dt) {
    const p = s.pos, dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz); if (d < 0.05) return 0;
    const st = Math.min(d, speed * dt); p.x += dx / d * st; p.z += dz / d * st;
    const hx = p.x - s.home.x, hz = p.z - s.home.z, hd = Math.hypot(hx, hz); if (hd > 9.5) { p.x = s.home.x + hx / hd * 9.5; p.z = s.home.z + hz / hd * 9.5; }
    const isl = s.isl, ix = p.x - isl.x, iz = p.z - isl.z, id = Math.hypot(ix, iz), lim = isl.radAt(Math.atan2(iz, ix)) - 1.1; if (id > lim) { p.x = isl.x + ix / id * lim; p.z = isl.z + iz / id * lim; }
    for (const c of this.g.world.cyls) { if (c === s.e.cyl || c.off || Math.abs(c.y0 - p.y) > 1.2) continue; const cx = p.x - c.x, cz = p.z - c.z, cd = Math.hypot(cx, cz), rr = c.r + 0.5; if (cd < rr && cd > 1e-3) { p.x = c.x + cx / cd * rr; p.z = c.z + cz / cd * rr; } }
    let da = Math.atan2(dx, dz) - s.yaw; da = Math.atan2(Math.sin(da), Math.cos(da)); s.yaw += da * Math.min(1, dt * 9); return d;
  }
  update(dt, t, playing) {
    const G = this.g, pl = G.player, far = G.lite ? 60 : 90, dir = G.camera.getWorldDirection(tA);
    for (const s of this.list) {
      const e = s.e, p = s.pos, fig = s.fig, dx = pl.pos.x - p.x, dz = pl.pos.z - p.z, d = Math.hypot(dx, dz), dy = pl.pos.y - p.y;
      // Affichée et animée seulement si elle est à portée de vue et devant la caméra.
      const shown = d < far && (d < 7 || dx * dir.x + dz * dir.z < d * 0.3);
      if (s.state === 'dead') {
        s.dead += dt; const k = clamp(1 - (s.dead - 1.1) * 2.2, 0, 1); fig.group.visible = shown && k > 0; if (fig.group.visible) { fig.mixer.update(dt); fig.group.scale.setScalar(k); fig.mat.emissiveIntensity = 0.14 + (1 - k) * 2; }
        if (s.dead > e.def.respawn && d > 16) { s.state = 'idle'; s.t = 1; p.copy(s.home); e.alive = true; e.hp = e.def.hp; e.hits = 0; s.seenHits = 0; e.given = 0; e.cyl.off = false; fig.group.scale.setScalar(1); fig.play('Idle'); }
        continue;
      }
      s.cd -= dt; s.stun -= dt; s.aggro -= dt; e.shake = damp(e.shake, 0, 9, dt); e.flash = damp(e.flash, 0, 7, dt);
      const see = playing && Math.abs(dy) < 2.6 && d < 11 && G.rescue <= 0;
      if (e.hits !== s.seenHits) { // touchée : elle chancelle, recule d'un pas et s'en prend au joueur, même s'il est loin
        s.seenHits = e.hits; s.stun = 0.32; s.aggro = 6; fig.play('HitReact', true, 1.6, 0.06); if (d > 0.1) this.walk(s, p.x - dx / d * 0.7, p.z - dz / d * 0.7, 30, dt); if (s.state === 'idle' || s.state === 'back') s.state = 'chase'; if (s.state === 'wind') { s.state = 'chase'; s.warn.visible = false; s.cd = 0.5; }
      }
      if (s.stun > 0) { /* chancelle */ }
      else if (s.state === 'idle') {
        s.t -= dt; if (s.t <= 0) { s.t = 2.5 + Math.random() * 3.5; const a = Math.random() * 6.283, r = 1 + Math.random() * 3.5; s.tx = s.home.x + Math.cos(a) * r; s.tz = s.home.z + Math.sin(a) * r; }
        const left = this.walk(s, s.tx, s.tz, 1.7, dt); fig.play(left > 0.15 ? 'Walk' : 'Idle');
        if (see) { s.state = 'chase'; s.aggro = 3; if (shown) G.audio.play('boss', { vol: 0.25, rate: 1.7 }); if (!this.seen) { this.seen = true; G.say('foe'); } }
      } else if (s.state === 'chase') {
        if (see) s.aggro = Math.max(s.aggro, 2);
        if (s.aggro <= 0 || d > 22 || !playing) s.state = 'back';
        else if (d < 2.3 && Math.abs(dy) < 2.2 && s.cd <= 0 && G.hurtT <= 0) { s.state = 'wind'; s.t = 0.55; s.struck = false; fig.play('Punch', true, 1.15, 0.08); s.warn.visible = true; if (shown) G.audio.whoosh({ dur: 0.5, f0: 250, f1: 1300, vol: 0.12 }); }
        else if (d > 1.7) { this.walk(s, pl.pos.x, pl.pos.z, s.F.speed, dt); fig.play('Run'); }
        else { let da = Math.atan2(dx, dz) - s.yaw; da = Math.atan2(Math.sin(da), Math.cos(da)); s.yaw += da * Math.min(1, dt * 9); fig.play('Idle'); }
      } else if (s.state === 'wind') {
        s.t -= dt; const u = clamp(1 - s.t / 0.55, 0, 1); s.warn.position.set(p.x, p.y + 0.12, p.z); s.warn.scale.setScalar(0.6 + u * 2.3); s.warn.material.opacity = 0.25 + 0.6 * u;
        if (s.t <= 0 && !s.struck) { s.struck = true; s.warn.visible = false; if (playing && d < 2.9 && Math.abs(dy) < 2.2) G.hurt(dx, dz, 0.85); }
        if (s.t <= -0.35) { s.state = 'chase'; s.cd = 1.7; }
      } else { // retour au poste
        const left = this.walk(s, s.home.x, s.home.z, 2.6, dt); fig.play('Walk'); if (left < 0.4) { s.state = 'idle'; s.t = 1; } if (see) { s.state = 'chase'; s.aggro = 3; }
      }
      fig.group.position.copy(p); fig.group.rotation.y = s.yaw; e.center.set(p.x, p.y + s.F.h * 0.55, p.z); e.cyl.x = p.x; e.cyl.z = p.z; e.g.visible = shown; fig.group.visible = shown;
      if (shown) { fig.mixer.update(dt); fig.mat.emissiveIntensity = 0.14 + e.flash * 1.3 + (s.state === 'wind' ? 0.5 : 0) + (e === G.target ? 0.12 : 0); }
    }
  }
}
