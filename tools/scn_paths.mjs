// Un robot parcourt chaque chemin de plateformes avec les seules commandes du joueur : vérifie que tout est franchissable.
// GRAINES=3,8,21 : même contrôle sur des archipels tirés de ces graines (ceux qui suivent un Passage, et ceux des courses).
// GRAINES=4:13,6:15 : numéro d'archipel puis graine. Le numéro fixe la silhouette et la loi (gravité réduite au 4e, courants au 6e).
// Sentinelles et courants sont retirés pour ce contrôle : il ne juge que les sauts.
export default async (page, shot, logs) => {
  const seeds = process.env.GRAINES ? process.env.GRAINES.split(',').map(s => s.includes(':') ? s.split(':').map(Number) : [2, Number(s)]) : [null]; let bad = 0;
  for (const seed of seeds) {
  const res = await page.evaluate(seed => {
    const L = window.__LUMEN, p = L.player, inp = L.input, W = L.world; L.play(true); const S = L.save.data; const out = [];
    if (seed !== null) { const sp = L.worldSpec(seed[0], seed[1]); L.ensureWorld(sp); L.game.resync(); out.push(`graine ${seed[1]} -> ${sp.seed} : ${sp.name}, archipel ${seed[0]}, ${sp.shape}, loi ${sp.law || 'aucune'}, ${W.boxes.length} plateformes, sommet à ${W.byId('S').y} m`); }
    L.game.sentinels.clear(); W.vents.length = 0; const GK = p.gravK || 1;
    L.step(1 / 60, 10);
    const center = t => t.id ? null : { x: (t.min.x + t.max.x) / 2, y: t.max.y, z: (t.min.z + t.max.z) / 2 };
    const hop = (target, tp, kind) => { // target : boîte ou { isl, pt }
      let n = 0, usedDouble = false, usedDash = false, jumped = false; inp.keys.add('ShiftLeft'); const c0 = target.isl ? target.pt : center(target), start = { y: p.pos.y, d: Math.hypot(c0.x - p.pos.x, c0.z - p.pos.z) };
      const edgeDist = (c, dx, dz) => target.isl ? Math.max(0, Math.hypot(target.isl.x - p.pos.x, target.isl.z - p.pos.z) - target.isl.radAt(Math.atan2(p.pos.z - target.isl.z, p.pos.x - target.isl.x))) : Math.max(Math.abs(dx) - (target.max.x - target.min.x) / 2, Math.abs(dz) - (target.max.z - target.min.z) / 2, 0);
      const stop = r => { inp.keys.delete('KeyW'); inp.keys.delete('KeyS'); inp.keys.delete('KeyA'); inp.keys.delete('KeyD'); inp.keys.delete('Space'); return r; };
      while (n < 900) {
        const c = target.isl ? target.pt : center(target), lead = target.vel ? 0.25 : 0; const tx = c.x + (target.vel ? target.vel.x * lead : 0), tz = c.z + (target.vel ? target.vel.z * lead : 0);
        const dx = tx - p.pos.x, dz = tz - p.pos.z, d = Math.hypot(dx, dz); p.yaw = Math.atan2(-dx, -dz); p.pitch = 0; const eD = edgeDist(c, dx, dz), higher = c.y > p.pos.y + 0.3;
        const onTarget = p.grounded && (target.isl ? p.ground === target.isl : p.ground === target);
        if (onTarget) { stop(); L.step(1 / 60, 6); return { ok: true, n }; }
        inp.keys.delete('KeyW'); inp.keys.delete('KeyS');
        if (p.grounded && !jumped) {
          const ahead = p.support(p.pos.x + dx / d * 0.5, p.pos.z + dz / d * 0.5, p.pos.y + 0.35), noGround = !ahead.ref || ahead.y < p.pos.y - 0.2;
          if (higher && eD < 0.9 && !noGround) inp.keys.add('KeyS'); // trop près, sous la cible : on recule
          else { inp.keys.add('KeyW'); if (noGround || (higher && eD < 2.0 && p.speed > 5)) { inp.edge('jump'); inp.keys.add('Space'); jumped = true; } }
        } else if (!p.grounded) {
          // En l'air : viser le centre de la cible, freiner si l'élan dépasse.
          const h = p.pos.y - c.y, vy = p.vel.y; let T; if (vy > 0) { const ha = h + vy * vy / (52 * GK); T = vy / (26 * GK) + Math.sqrt(Math.max(0, 2 * ha) / (35.1 * GK)); } else T = (vy + Math.sqrt(vy * vy + 2 * 35.1 * GK * Math.max(h, 0))) / (35.1 * GK);
          const toward = (p.vel.x * dx + p.vel.z * dz) / Math.max(d, 0.01), want = d / Math.max(T, 0.08); if (toward > want + 0.8) inp.keys.add('KeyS'); else if (toward < want - 0.8 || h < 0) inp.keys.add('KeyW');
          if (jumped) { const above = p.support(p.pos.x, p.pos.z, p.pos.y + 0.35).ref === (target.isl || target);
            if (kind === 'dash' && !usedDash && p.vel.y < 2) { inp.edge('dash'); usedDash = true; }
            else if (kind !== 'base' && !usedDouble && p.vel.y < -0.5 && !above && (kind !== 'dash' || p.dashT <= 0)) { inp.edge('jump'); usedDouble = true; } }
        } else if (jumped && n > 5) { jumped = false; usedDouble = false; usedDash = false; inp.keys.delete('Space'); }
        if (p.grounded && !jumped && n > 30 && p.speed < 1.5 && n % 90 < 45) inp.keys.add(n % 180 < 90 ? 'KeyA' : 'KeyD'); else { inp.keys.delete('KeyA'); inp.keys.delete('KeyD'); } // bloqué par un arbre : on contourne
        L.step(1 / 60, 1); n++;
        if (p.pos.y < Math.min(c.y, start.y) - 14 || L.game.rescue > 0) return stop({ ok: false, n, info: `cible(${c.x.toFixed(1)},${c.y.toFixed(1)},${c.z.toFixed(1)}) depuis y=${start.y.toFixed(1)} d=${start.d.toFixed(1)}` });
      }
      return stop({ ok: false, n, info: 'délai' });
    };
    for (const path of W.paths) {
      S.up.bottes = path.kind === 'base' ? 0 : 1; S.up.dash = path.kind === 'dash' ? 1 : 0; L.game.applyUpgrades();
      const A = W.byId(path.a), B = W.byId(path.b); const first = center(path.plats[0]); const ang = Math.atan2(first.z - A.z, first.x - A.x);
      const fd = Math.hypot(first.x - A.x, first.z - A.z), back = Math.min(A.radAt(ang) - 2.5, fd - 6); const sx = A.x + Math.cos(ang) * back, sz = A.z + Math.sin(ang) * back;
      let fails = 0, tries = 0, steps = [];
      for (let attempt = 0; attempt < 3; attempt++) {
        p.teleport({ x: sx, y: A.y + 0.05, z: sz }); p.pos.set(sx, A.y + 0.05, sz); L.game.rescue = 0; L.game.rescued = false; L.step(1 / 60, 10 + attempt * 37); let ok = true; steps = [];
        const targets = [...path.plats, { isl: B, pt: { x: path.end.x, y: B.y, z: path.end.z } }];
        for (const t of targets) { const r = hop(t, null, path.kind); steps.push(r.ok ? r.n : 'X ' + (r.info || 'délai')); if (!r.ok) { ok = false; break; } }
        tries++; if (ok) break; fails++;
      }
      out.push(`${path.a}>${path.b} ${path.kind} plats=${path.plats.length} pas=${path.step.toFixed(1)} montée=${path.rise.toFixed(2)} essais=${tries} ${fails === tries ? 'ECHEC' : 'ok'} [${steps.join(',')}]`);
    }
    return out;
  }, seed);
  bad += res.filter(l => l.includes('ECHEC')).length; console.log(seeds.length > 6 ? res.filter(l => l.includes('graine') || l.includes('ECHEC') || / essais=[23] /.test(l)).join('\n') : res.join('\n'));
  if (seed !== null && seeds.length <= 3) await shot('monde_' + seed.join('_'));
  }
  console.log(`${seeds.length} archipel(s) contrôlé(s), ${bad} chemin(s) en échec`);
};
