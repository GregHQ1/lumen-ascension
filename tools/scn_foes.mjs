// Sentinelles, bouclier à énigme, boosts et gadgets : le robot provoque chaque cas et relève l'état du jeu.
export default async (page, shot, logs) => {
  const ev = (f, a) => page.evaluate(f, a); const out = (k, v) => console.log(k, JSON.stringify(v));
  await ev(() => { const L = window.__LUMEN, g = L.game; L.play(true); L.step(1 / 60, 30);
    window.tp = (x, y, z) => { L.player.teleport({ x, y, z }); L.player.pos.set(x, y, z); L.step(1 / 60, 12); };
    window.press = n => { L.input.edge(n); L.step(1 / 60, 2); };
    window.aimAt = c => { const p = L.player, dx = c.x - p.pos.x, dy = c.y - p.pos.y - 1.62, dz = c.z - p.pos.z; p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(dy, Math.hypot(dx, dz)); return Math.hypot(dx, dz); };
    window.goPed = p => { const b = L.world.anchors.beacon, dx = b.x - p.pos.x, dz = b.z - p.pos.z, d = Math.hypot(dx, dz); window.tp(p.pos.x + dx / d * 2.4, 0.05, p.pos.z + dz / d * 2.4); window.aimAt({ x: p.pos.x, y: 1.4, z: p.pos.z }); L.step(1 / 60, 3); };
    window.hurts = 0; const h0 = g.hurt.bind(g); g.hurt = (a, b, c) => { const r = h0(a, b, c); if (r) window.hurts++; return r; }; });
  // 1. Postes de garde et espèce de l'archipel
  out('sentinelles', await ev(() => { const L = window.__LUMEN, g = L.game; return { n: g.sentinels.list.length, espece: L.world.spec.foe, iles: g.sentinels.list.map(s => s.isl.id).join(''), loi: L.world.spec.law, forme: L.world.spec.shape, defi: L.world.spec.defi, pv: g.sentinels.list.map(s => s.e.def.hp).join(',') }; }));
  // 2. Une sentinelle au repos, vue de près
  await ev(() => { const L = window.__LUMEN, g = L.game, s = g.sentinels.list[0]; window.s0 = s; window.tp(s.pos.x + 4.2, s.pos.y + 0.05, s.pos.z + 1.5); window.aimAt({ x: s.pos.x, y: s.pos.y + 1.2, z: s.pos.z }); L.state === 'play' && (g.rescue = 0); s.state = 'idle'; s.t = 9; s.tx = s.pos.x; s.tz = s.pos.z; s.yaw = Math.atan2(L.player.pos.x - s.pos.x, L.player.pos.z - s.pos.z); L.step(1 / 60, 2); });
  await shot('f1_sentinelle');
  // 3. Coup reçu sans bouclier : repoussé, une part du sac tombe
  out('coup sans bouclier', await ev(() => { const L = window.__LUMEN, g = L.game, S = L.save.data, s = window.s0, p = L.player; S.bag = [10, 0, 0, 0, 0]; S.up.sac = 2; g.syncHud(); window.hurts = 0; let n = 0, wind = 0; const x0 = p.pos.x;
    while (n < 600 && !window.hurts) { L.step(1 / 60, 1); n++; if (s.state === 'wind' && !wind) wind = n; } const bag = g.bagCount(); return { images: n, gesteA: wind, coups: window.hurts, sacAvant: 10, sacApres: bag, etat: s.state, recul: +(Math.hypot(p.pos.x - x0, 0)).toFixed(1), toast: document.getElementById('toasts').textContent.slice(0, 120) }; }));
  await ev(() => { const L = window.__LUMEN, s = window.s0; window.aimAt({ x: s.pos.x, y: s.pos.y + 1.2, z: s.pos.z }); L.step(1 / 60, 1); });
  await shot('f2_apres_coup');
  // 4. Stèle : énigme, mauvaise réponse, bonne réponse, bouclier
  out('stèle', await ev(() => { const L = window.__LUMEN, g = L.game, S = L.save.data, st = g.pedestals.find(p => p.kind === 'stele'); window.goPed(st); const pr = document.getElementById('prompt').textContent; window.press('interact'); L.step(1 / 60, 5);
    const r = g.riddle; return { pr, modal: L.ui.modal, question: document.getElementById('st-q').textContent, choix: [...document.querySelectorAll('#st-choices button span')].map(b => b.textContent), bonne: r && r.choices[r.ok], etat: L.state }; }));
  await page.waitForTimeout(200);
  await shot('f3_enigme');
  out('mauvaise réponse', await ev(() => { const L = window.__LUMEN, g = L.game, S = L.save.data, r = g.riddle, bad = (r.ok + 1) % 4; g.answer(bad); return { msg: document.getElementById('st-msg').textContent, bouclier: g.shieldN(), suite: getComputedStyle(document.getElementById('st-next')).display, modal: L.ui.modal }; }));
  await shot('f4_erreur');
  out('nouvelle énigme puis bonne réponse', await ev(() => { const L = window.__LUMEN, g = L.game, S = L.save.data; const q0 = document.getElementById('st-q').textContent; document.getElementById('st-next').click(); const q1 = document.getElementById('st-q').textContent; const r = g.riddle; g.answer(r.ok); return { autre: q0 !== q1, msg: document.getElementById('st-msg').textContent, bouclier: g.shieldN(), max: g.shieldMax(), sauv: JSON.stringify(S.shield), modal: L.ui.modal }; }));
  await shot('f5_bouclier');
  await page.waitForTimeout(100);
  out('fermeture', await ev(() => { const L = window.__LUMEN; const b = document.getElementById('st-close'); b.click(); L.step(1 / 60, 150); if (L.state === 'pause') L.resume(); L.step(1 / 60, 5); return { modal: L.ui.modal, etat: L.state, pips: document.querySelectorAll('#shield i.on').length, ligne: getComputedStyle(document.getElementById('shrow')).display, prompt: document.getElementById('prompt').textContent }; }));
  // 5. Coup reçu avec bouclier : une charge part, le sac reste
  out('coup avec bouclier', await ev(() => { const L = window.__LUMEN, g = L.game, S = L.save.data, s = window.s0, p = L.player; S.bag = [10, 0, 0, 0, 0]; g.syncHud(); window.hurts = 0; s.state = 'idle'; s.cd = 0; g.hurtT = 0; window.tp(s.pos.x + 1.6, s.pos.y + 0.05, s.pos.z); let n = 0; const c0 = g.shieldN();
    while (n < 600 && g.shieldN() === c0) { L.step(1 / 60, 1); n++; } return { images: n, chargesAvant: c0, chargesApres: g.shieldN(), sac: g.bagCount(), pips: document.querySelectorAll('#shield i.on').length }; }));
  // 6. Vaincre la sentinelle à l'outil : éclats, défi
  out('sentinelle vaincue', await ev(() => { const L = window.__LUMEN, g = L.game, S = L.save.data, s = window.s0, p = L.player, inp = L.input; S.bag = [0, 0, 0, 0, 0]; S.tool = 2; g.setTool(2, true); g.vm.equip = 1; let n = 0; const d0 = S.defi ? JSON.stringify(S.defi) : '';
    for (; n < 1500 && s.state !== 'dead'; n++) { const d = window.aimAt(s.e.center); inp.fire = true; inp.axisX = 0; inp.axisY = d > 2.4 ? 1 : 0; L.step(1 / 60, 1); if (g.rescue > 0) break; } inp.fire = false; inp.axisY = 0; L.step(1 / 60, 90);
    return { images: n, etat: s.state, pvMax: s.e.def.hp, sac: g.bagCount(), vaincues: S.stats.foes, defi: JSON.stringify(S.defi), objectif: document.getElementById('objective').textContent, chute: g.rescue > 0 }; }));
  await shot('f6_vaincue');
  // 7. Défi : les suivantes sont tenues pour vaincues, la prime tombe
  out('défi', await ev(() => { const L = window.__LUMEN, g = L.game, S = L.save.data, f0 = S.flux; for (let i = 0; i < 8; i++) g.defi('foes'); L.step(1 / 60, 30); return { defi: JSON.stringify(S.defi), prime: S.flux - f0, objectif: document.getElementById('objective').textContent, toast: document.getElementById('toasts').textContent.slice(-160) }; }));
  // 8. Boosts
  out('boosts', await ev(() => { const L = window.__LUMEN, g = L.game, S = L.save.data, res = {}; S.flux = 5000; g.refreshShop();
    for (const id of ['afflux', 'ardeur']) { const p = g.pedestals.find(p => p.kind === 'boost' && p.id === id); window.goPed(p); const pr = document.getElementById('prompt').textContent, f = S.flux, pw = g.power(); window.press('interact'); L.step(1 / 60, 10); res[id] = { pr, cout: f - S.flux, reste: Math.round(S.boost[id] || 0), puissance: [pw, g.power()], apres: document.getElementById('prompt').textContent }; }
    res.hud = document.getElementById('fx').textContent; S.bag = [0, 0, 0, 0, 0]; S.bonus = 0; const c = g.crystals.find(c => !c.boss && !c.foe && c.alive && c.def.tier === 1); const v0 = g.bagValue(); g.collect && 0; res.type = c.type; return res; }));
  out('afflux', await ev(() => { const L = window.__LUMEN, g = L.game, S = L.save.data, p = L.player; const c = g.crystals.filter(c => !c.boss && !c.foe && c.alive && c.def.tier === 1).sort((a, b) => a.center.distanceTo(p.pos) - b.center.distanceTo(p.pos))[0]; window.tp(c.center.x + 1.6, c.center.y + 0.3, c.center.z); const inp = L.input; let n = 0; for (; n < 600 && c.alive; n++) { window.aimAt(c.center); inp.fire = true; L.step(1 / 60, 1); } inp.fire = false; L.step(1 / 60, 150);
    const base = S.bag.reduce((a, q, i) => a + q * [1, 4, 18, 60, 250][i], 0); return { images: n, sac: g.bagCount(), bonus: S.bonus, valeurSac: g.bagValue(), fx: document.getElementById('fx').textContent }; }));
  await shot('f7_boosts');
  out('boost expiré', await ev(() => { const L = window.__LUMEN, g = L.game, S = L.save.data; S.boost.afflux = 0.5; S.boost.ardeur = 0.5; L.step(1 / 60, 90); return { boost: JSON.stringify(S.boost), puissance: g.power(), fx: document.getElementById('fx').textContent }; }));
  // 9. Gadgets : cachés avant leur palier, visibles ensuite, puis essayés
  out('gadgets cachés', await ev(() => { const L = window.__LUMEN, g = L.game, S = L.save.data; return g.pedestals.filter(p => p.kind === 'gad').map(p => p.id + ':' + (p.g.visible ? 'visible' : 'caché') + ':' + (p.st && p.st.name)); }));
  out('gadgets ouverts', await ev(() => { const L = window.__LUMEN, g = L.game, S = L.save.data; S.level = 3; S.flux = 200000; g.refreshShop(); L.step(1 / 60, 5); const res = [];
    for (const p of g.pedestals.filter(p => p.kind === 'gad')) { if (!p.g.visible) { res.push([p.id, 'caché']); continue; } window.goPed(p); const pr = document.getElementById('prompt').textContent; window.press('interact'); L.step(1 / 60, 10); res.push([p.id, pr, 'niv=' + (S.gad[p.id] || 0), document.getElementById('prompt').textContent]); }
    return { res, puces: document.getElementById('gads').textContent.replace(/\s+/g, ' '), onde: L.player.canOnde || g.canOnde, grap: g.canGrap }; }));
  await ev(() => { const L = window.__LUMEN; window.tp(0, 0.05, 12.5); window.aimAt({ x: 0, y: 1.5, z: -3 }); L.step(1 / 60, 40); });
  await shot('f8_etals');
  out('onde de choc', await ev(() => { const L = window.__LUMEN, g = L.game, S = L.save.data, p = L.player; const c = g.crystals.filter(c => !c.boss && !c.foe && c.alive).sort((a, b) => a.center.distanceTo(p.pos) - b.center.distanceTo(p.pos))[0]; window.tp(c.center.x + 2, c.center.y + 0.3, c.center.z); const hp0 = c.hp; window.press('onde'); L.step(1 / 60, 6); const r = { pvAvant: hp0, pvApres: c.hp, vivant: c.alive, recharge: +g.ondeCd.toFixed(1), puce: document.getElementById('g-onde').className }; L.step(1 / 60, 20); return r; }));
  await shot('f9_onde');
  out('drone', await ev(() => { const L = window.__LUMEN, g = L.game, S = L.save.data, p = L.player; const c = g.crystals.filter(c => !c.boss && !c.foe && c.alive).sort((a, b) => a.center.distanceTo(p.pos) - b.center.distanceTo(p.pos))[0]; window.tp(c.center.x + 3, c.center.y + 0.3, c.center.z); window.aimAt(c.center); const hp0 = c.hp; L.step(1 / 60, 150); return { pvAvant: hp0, pvApres: c.hp, vivant: c.alive, drone: g.drone && g.drone.visible, portee: +g.magnetR().toFixed(1) }; }));
  await shot('f10_drone');
  out('grappin', await ev(() => { const L = window.__LUMEN, g = L.game, S = L.save.data, p = L.player, W = L.world, res = [];
    for (const a of W.grabs.slice(0, 6)) { const fromI = W.byId(a.a) || W.islands.find(i => i.id === a.a); const from = fromI || { x: 0, y: 0, z: 0 }; const dx = a.pos.x - from.x, dz = a.pos.z - from.z, d = Math.hypot(dx, dz) || 1; const r = (fromI && fromI.r ? fromI.r : 10) * 0.55; window.tp(from.x + dx / d * r, from.y + 0.3, from.z + dz / d * r); window.aimAt(a.pos); L.step(1 / 60, 4); const tgt = g.grabTarget && g.grabTarget(); const dist = +Math.hypot(a.pos.x - p.pos.x, a.pos.y - p.pos.y, a.pos.z - p.pos.z).toFixed(1); g.grapCd = 0; window.press('grap'); let n = 0, maxY = -1e9; while (n < 400 && !(p.grounded && n > 20) && g.rescue <= 0) { L.step(1 / 60, 1); n++; maxY = Math.max(maxY, p.pos.y); }
      res.push({ ancre: a.name, de: a.a, vers: a.b, dist, visee: !!tgt, images: n, sur: p.ground && (p.ground.id || 'plateforme'), chute: g.rescue > 0, y: +p.pos.y.toFixed(1), yCible: +a.land.y.toFixed(1) }); while (g.rescue > 0) L.step(1 / 60, 1); }
    return { ancres: W.grabs.length, res }; }));
  out('courants', await ev(() => { const L = window.__LUMEN, W = L.world; return { vents: W.vents.length, loi: W.spec.law }; }));
  out('relais de poche', await ev(() => { const L = window.__LUMEN, g = L.game, S = L.save.data; const p = g.pedestals.find(p => p.kind === 'gad' && p.id === 'relais'); return { visible: p.g.visible, etat: p.st && p.st.name, monde: S.world }; }));
};
