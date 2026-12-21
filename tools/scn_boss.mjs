// Gardiens, dons, Phare verrouillé, Passage vers l'archipel suivant, Surcharge. Un robot mène chaque combat comme un joueur :
// il vise, avance à portée, frappe, saute par-dessus les ondes.
export default async (page, shot, logs) => {
  const ev = (f, a) => page.evaluate(f, a); const out = (k, v) => console.log(k, JSON.stringify(v));
  await ev(() => { const L = window.__LUMEN, g = L.game; L.play(true); L.step(1 / 60, 30);
    window.tp = (x, y, z) => { L.player.teleport({ x, y, z }); L.player.pos.set(x, y, z); L.step(1 / 60, 12); };
    window.press = n => { L.input.edge(n); L.step(1 / 60, 2); };
    window.aimAt = c => { const p = L.player, dx = c.x - p.pos.x, dy = c.y - p.pos.y - 1.62, dz = c.z - p.pos.z; p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(dy, Math.hypot(dx, dz)); return Math.hypot(dx, dz); };
    window.hurts = 0; const h0 = g.hurt.bind(g); g.hurt = (a, b, c) => { const r = h0(a, b, c); if (r) window.hurts++; return r; };
    window.fight = (id, tool, maxS, dodge = true) => {
      const S = L.save.data, b = g.bosses.list.find(x => x.id === id), p = L.player, inp = L.input; if (!b) return { err: 'pas de Gardien ' + id };
      S.tool = tool; g.setTool(tool, true); g.vm.equip = 1; window.hurts = 0; const f0 = S.flux;
      window.tp(b.c.x + b.orbitR + 2.5, b.c.y + 0.05, b.c.z); let n = 0, opens = 0, last = b.state, falls = 0; const reach = g.tool().reach, far = reach > 8;
      let tgt = null; const R0 = b.orbitR + 2.5, th0 = 0;
      for (; n < maxS * 60 && b.state !== 'dead'; n++) {
        if (g.rescue > 0) { falls++; while (g.rescue > 0) L.step(1 / 60, 1); window.tp(b.c.x + R0, b.c.y + 0.05, b.c.z); }
        // Cible : le cœur s'il est exposé, sinon l'éclat le plus proche, gardé jusqu'à ce qu'il casse.
        if (b.state === 'open') tgt = b.coreE; else if (!tgt || tgt === b.coreE || !tgt.alive) { tgt = null; let bd = 1e9; for (const e of b.nodes) { if (!e.alive || e.grow < 0.6) continue; const d = Math.hypot(e.center.x - p.pos.x, e.center.z - p.pos.z); if (d < bd) { bd = d; tgt = e; } } }
        inp.axisX = inp.axisY = 0; inp.fire = false; let ux = 0, uz = 0;
        if (tgt) { const d = window.aimAt(tgt.center); inp.fire = true;
          if (far) { const th = th0 + 0.4 * Math.sin(n / 60 * 3.9), tx = b.c.x + Math.cos(th) * R0 - p.pos.x, tz = b.c.z + Math.sin(th) * R0 - p.pos.z, tl = Math.hypot(tx, tz); if (tl > 0.3) { ux = tx / tl; uz = tz / tl; } } // à distance : va-et-vient, les orbes passent à côté
          else if (d > reach - 1.3) { ux = (tgt.center.x - p.pos.x) / d; uz = (tgt.center.z - p.pos.z) / d; } }
        const sy = Math.sin(p.yaw), cy = Math.cos(p.yaw); inp.axisY = -sy * ux - cy * uz; inp.axisX = cy * ux - sy * uz;
        const dc = Math.hypot(p.pos.x - b.c.x, p.pos.z - b.c.z); let jump = false;
        if (dodge) for (const w of b.waves) if (w.on && w.r < dc && dc - w.r < 2.2) jump = true;
        if (jump && p.grounded) { inp.keys.add('Space'); inp.edge('jump'); } else if (p.grounded) inp.keys.delete('Space');
        if (b.state !== last) { if (b.state === 'open') opens++; last = b.state; }
        L.step(1 / 60, 1);
      }
      inp.axisX = inp.axisY = 0;
      inp.keys.delete('KeyW'); inp.keys.delete('Space'); inp.fire = false; L.step(1 / 60, 30);
      return { id, outil: tool, etat: b.state, secondes: +(n / 60).toFixed(1), ouvertures: opens, coups: window.hurts, chutes: falls, cycle: b.cycle, vaincu: S.boss[id] || 0, dons: Object.keys(S.perk).join(','), prime: S.flux - f0, barre: document.getElementById('boss').className };
    }; });
  // SEUL=I:3 : un seul combat (Gardien, outil), pour régler une attaque sans rejouer toute la suite.
  if (process.env.SEUL) { const [id, tool] = process.env.SEUL.split(':'); out('combat ' + id, await ev(([id, tool]) => window.fight(id, +tool, 400), [id, tool])); await shot('b_seul'); return; }
  out('gardiens au départ', await ev(() => { const L = window.__LUMEN, g = L.game; return { n: g.bosses.list.length, ids: g.bosses.list.map(b => b.id + ':' + b.state).join(' '), entites: g.crystals.filter(c => c.boss).length, verrou: g.bosses.locked() }; }));
  // 1. Gardien du Verger à la Hachette.
  out('éveil C', await ev(() => { const L = window.__LUMEN, g = L.game, b = g.bosses.list.find(x => x.id === 'C'); window.tp(b.c.x + 6, b.c.y + 0.05, b.c.z); window.aimAt({ x: b.c.x, y: b.c.y + 2.6, z: b.c.z }); L.step(1 / 60, 50); return { etat: b.state, barre: document.getElementById('bossn').textContent, note: document.getElementById('bosst').textContent, toast: document.getElementById('toasts').textContent.slice(0, 80) }; }));
  await shot('b1_eveil');
  out('combat C', await ev(() => window.fight('C', 1, 240)));
  await shot('b2_vaincu');
  // 2. Résonance : briser un cristal entame ses voisins.
  out('résonance', await ev(() => { const L = window.__LUMEN, g = L.game, cs = g.crystals.filter(c => !c.boss && c.alive && c.def.tier === 1); let a = null, bq = null;
    for (const c of cs) { const o = cs.find(o => o !== c && o.center.distanceTo(c.center) < 5); if (o) { a = c; bq = o; break; } } if (!a) return { err: 'pas de paire' };
    const hp0 = bq.hp; g.target = a; g.targetT = 2; g.hit(a, 999, true); L.step(1 / 60, 5); return { voisinAvant: hp0, voisinApres: bq.hp, max: bq.def.hp, vivant: bq.alive }; }));
  // 3. Gardien de la Nef : l'onde frappe un joueur immobile, le sac se vide en partie ; puis combat à l'Arclame.
  out('onde F', await ev(() => { const L = window.__LUMEN, g = L.game, S = L.save.data, b = g.bosses.list.find(x => x.id === 'F'), p = L.player; S.bag = [10, 0, 0, 0, 0]; S.up.sac = 2; window.hurts = 0;
    window.tp(b.c.x + 6.5, b.c.y + 0.05, b.c.z); let n = 0; while (n < 600 && !window.hurts) { L.step(1 / 60, 1); n++; } const bag = g.bagCount(), sol = g.shards.filter(s => s.on).length; L.step(1 / 60, 200);
    return { etat: b.state, images: n, coups: window.hurts, sacApres: bag, eclatsAuSol: sol, sacRamasse: g.bagCount(), chute: g.rescue > 0 }; }));
  out('combat F', await ev(() => window.fight('F', 2, 300)));
  // 4. Rappel : une chute repose sur la dernière île atteinte.
  out('rappel', await ev(() => { const L = window.__LUMEN, g = L.game, p = L.player, isl = L.world.byId('F'); window.tp(isl.x + 3, isl.y + 2, isl.z + 8); L.step(1 / 60, 60); const safe = g.safe && g.safe.id; window.tp(isl.x + 60, isl.y, isl.z + 60); let n = 0; while (n < 900 && !(g.rescue === 0 && p.grounded)) { L.step(1 / 60, 1); n++; }
    return { ileSure: safe, images: n, y: +p.pos.y.toFixed(1), yIle: isl.y, dIle: +Math.hypot(p.pos.x - isl.x, p.pos.z - isl.z).toFixed(1), rIle: isl.r }; }));
  // 5. Gardien du Dépôt à la Grande Arclame, puis Plané.
  out('combat I', await ev(() => window.fight('I', 3, 400)));
  out('plané', await ev(() => { const L = window.__LUMEN, p = L.player, isl = L.world.byId('I'); window.tp(isl.x, isl.y + 30, isl.z); L.step(1 / 60, 40); const libre = +p.vel.y.toFixed(1); L.input.keys.add('Space'); L.step(1 / 60, 40); const plane = +p.vel.y.toFixed(1), gl = p.gliding; L.input.keys.delete('Space'); L.step(1 / 60, 200); return { chuteLibre: libre, enPlanant: plane, gliding: gl, peut: p.canGlide }; }));
  // 6. Phare verrouillé, Verrou de Vehl à la Foreuse, Phare, fin, Passage.
  out('phare verrouillé', await ev(() => { const L = window.__LUMEN, g = L.game, S = L.save.data, isl = L.world.byId('S'); S.flux = 60000; window.tp(isl.x + 5, isl.y + 0.05, isl.z + 1); window.aimAt({ x: isl.x, y: isl.y + 1.6, z: isl.z }); L.step(1 / 60, 3); const pr = document.getElementById('prompt').textContent; window.press('interact'); L.step(1 / 60, 20); return { pr, phare: S.phare, flux: S.flux, verrou: g.bosses.locked() }; }));
  await ev(() => { const L = window.__LUMEN, isl = L.world.byId('S'); window.tp(isl.x + 12, isl.y + 0.05, isl.z + 3); window.aimAt({ x: isl.x, y: isl.y + 5, z: isl.z }); L.step(1 / 60, 90); });
  await shot('b3_verrou');
  out('combat S', await ev(() => window.fight('S', 4, 500)));
  await shot('b4_verrou_cede');
  out('phare', await ev(() => { const L = window.__LUMEN, g = L.game, S = L.save.data, isl = L.world.byId('S'); L.step(1 / 60, 260); window.tp(isl.x + 5, isl.y + 0.05, isl.z + 1); window.aimAt({ x: isl.x, y: isl.y + 1.6, z: isl.z }); L.step(1 / 60, 3); const pr = document.getElementById('prompt').textContent; window.press('interact'); L.step(1 / 60, 90); return { pr, phare: S.phare, flux: S.flux, passage: g.gate.g.visible }; }));
  out('fin', await ev(() => { const L = window.__LUMEN; L.step(1 / 60, 560); return { modal: L.ui.modal, titre: document.getElementById('e-title').textContent }; }));
  await page.waitForTimeout(150); // le navigateur rend la souris à l'ouverture de la fenêtre : on le laisse faire avant de la refermer
  await page.click('#b-econt'); await page.waitForTimeout(150);
  out('après la fin', await ev(() => { const L = window.__LUMEN; if (L.state === 'pause') L.resume(); L.step(1 / 60, 30); return { etat: L.state, modal: L.ui.modal }; }));
  await ev(() => { const L = window.__LUMEN, g = L.game; window.tp(g.gate.pos.x + 4.5, g.gate.pos.y + 0.05, g.gate.pos.z + 2.5); window.aimAt({ x: g.gate.pos.x, y: g.gate.pos.y + 2.1, z: g.gate.pos.z }); L.step(1 / 60, 20); });
  await shot('b5_passage');
  out('passage', await ev(() => { const L = window.__LUMEN, g = L.game, S = L.save.data, p = L.player, k0 = L.world.spec.key; window.tp(g.gate.pos.x + 2, g.gate.pos.y + 0.05, g.gate.pos.z + 1); window.aimAt({ x: g.gate.pos.x, y: g.gate.pos.y + 1.6, z: g.gate.pos.z }); L.step(1 / 60, 3); const pr = document.getElementById('prompt').textContent; window.press('interact'); L.step(1 / 60, 240);
    const c = g.crystals.find(c => !c.boss && c.type === 'pale'); return { pr, monde: S.world, cleAvant: k0, cle: L.world.spec.key, nom: L.world.spec.name, mult: g.mult(), gain: +g.gain().toFixed(2), phare: S.phare, coutPhare: g.phareCost(), boss: JSON.stringify(S.boss), gardiens: g.bosses.list.length, dons: Object.keys(S.perk).join(','), outil: S.tool, pos: p.pos.toArray().map(v => +v.toFixed(1)), pvPale: c && c.hp, etiquette: document.getElementById('wtag').textContent, passageVisible: g.gate.g.visible, cristaux: g.crystals.length }; }));
  await ev(() => { const L = window.__LUMEN; L.step(1 / 60, 200); L.player.pitch = 0.25; L.step(1 / 60, 2); });
  await shot('b6_archipel2');
  // 7. Surcharge, puis sauvegarde relue : même archipel.
  out('surcharge', await ev(() => { const L = window.__LUMEN, g = L.game, S = L.save.data, ped = g.pedestals.find(p => p.id === 'forge'), b = L.world.anchors.beacon, dx = b.x - ped.pos.x, dz = b.z - ped.pos.z, d = Math.hypot(dx, dz); S.flux = 20000; g.refreshShop(); window.tp(ped.pos.x + dx / d * 2.2, 0.05, ped.pos.z + dz / d * 2.2); window.aimAt({ x: ped.pos.x, y: 1.6, z: ped.pos.z }); L.step(1 / 60, 3); const pr = document.getElementById('prompt').textContent; window.press('interact'); L.step(1 / 60, 20); return { pr, niveau: S.up.forge, flux: S.flux, puissance: g.power(), suivant: ped.st.name + ' ' + ped.st.cost }; }));
  out('sauvegarde', await ev(() => { const L = window.__LUMEN, S = L.save.data; L.writeSave(); const txt = L.save.exportText(), k = L.world.spec.key; L.save.reset(); const fresh = L.specOf(L.save.data).key; L.save.importText(txt); return { monde: L.save.data.world, cle: L.specOf(L.save.data).key, memeCle: L.specOf(L.save.data).key === k, cleNeuve: fresh, forge: L.save.data.up.forge, dons: Object.keys(L.save.data.perk).join(',') }; }));
  // 8. Gardien déjà vaincu une fois : en archipel II il verse une prime, pas de nouveau don.
  out('combat C, archipel II', await ev(() => window.fight('C', 4, 300)));
};
