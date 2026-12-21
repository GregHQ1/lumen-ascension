// Boucle complète : vendre, acheter chaque palier, paliers de la Balise, rampes, chute, sauvegarde.
export default async (page, shot, logs) => {
  const ev = (f, a) => page.evaluate(f, a); const out = (k, v) => console.log(k, JSON.stringify(v));
  await ev(() => { const L = window.__LUMEN; L.play(true); L.step(1 / 60, 30);
    window.face = (x, z, y = 1.2) => { const p = L.player, dx = x - p.pos.x, dz = z - p.pos.z; p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(y - 1.62 - p.pos.y + p.pos.y, Math.hypot(dx, dz)) * 0; };
    window.tp = (x, y, z) => { L.player.teleport({ x, y, z }); L.player.pos.set(x, y, z); L.step(1 / 60, 12); };
    window.press = n => { L.input.edge(n); L.step(1 / 60, 2); }; });
  // 1. Vente
  out('vente', await ev(() => { const L = window.__LUMEN, g = L.game, S = L.save.data; S.bag = [10, 2, 0, 0, 0]; g.syncHud(); window.tp(0, 0.05, 2.2); window.face(0, -3); L.step(1 / 60, 3); const prompt = document.getElementById('prompt').textContent; window.press('interact'); L.step(1 / 60, 30); return { prompt, selling: !!g.selling, bag: g.bagCount() }; }));
  await shot('l1_selling');
  out('vente fin', await ev(() => { const L = window.__LUMEN, g = L.game, S = L.save.data; L.step(1 / 60, 240); return { flux: S.flux, sold: S.sold, obj: document.getElementById('objective').textContent, lvl: document.getElementById('lvltxt').textContent, saved: !!L.save.peek() && L.save.peek().flux }; }));
  // 2. Achat refusé puis achats
  out('achats', await ev(() => { const L = window.__LUMEN, g = L.game, S = L.save.data, res = [];
    const goPed = p => { const b = L.world.anchors.beacon, dx = b.x - p.pos.x, dz = b.z - p.pos.z, d = Math.hypot(dx, dz); window.tp(p.pos.x + dx / d * 2.2, 0.05, p.pos.z + dz / d * 2.2); window.face(p.pos.x, p.pos.z); L.step(1 / 60, 3); };
    const t3 = g.pedestals.find(p => p.kind === 'tool' && p.id === 3); goPed(t3); res.push(['prompt verrouillé', document.getElementById('prompt').textContent]); window.press('interact'); res.push(['tool après refus', S.tool]);
    S.flux = 60000; g.refreshShop();
    for (const id of [2, 3, 4]) { const p = g.pedestals.find(p => p.kind === 'tool' && p.id === id); goPed(p); const pr = document.getElementById('prompt').textContent; window.press('interact'); L.step(1 / 60, 20); res.push([pr, 'tool=' + S.tool, 'flux=' + S.flux]); }
    for (const id of ['sac', 'sac', 'sac', 'sac', 'aimant', 'aimant', 'bottes', 'dash']) { const p = g.pedestals.find(p => p.kind === 'up' && p.id === id); goPed(p); window.press('interact'); L.step(1 / 60, 10); }
    res.push(['up', JSON.stringify(S.up), 'cap=' + g.bagCap(), 'flux=' + S.flux, 'double=' + L.player.canDouble, 'dash=' + L.player.canDash]); return res; }));
  await ev(() => { const L = window.__LUMEN; window.tp(0, 0.05, 12); window.face(0, -3); L.step(1 / 60, 30); });
  await shot('l2_shop');
  // 3. Paliers et rampes
  out('paliers', await ev(() => { const L = window.__LUMEN, g = L.game, S = L.save.data; S.bag = [0, 0, 0, 250, 0]; window.tp(0, 0.05, 2.2); window.face(0, -3); L.step(1 / 60, 3); window.press('interact'); L.step(1 / 60, 60); return { level: S.level, chapter: document.getElementById('chapter').textContent, cine: g.cine }; }));
  await shot('l3_levelup');
  out('paliers fin', await ev(() => { const L = window.__LUMEN, S = L.save.data; L.step(1 / 60, 400); return { level: S.level, sold: S.sold, flux: S.flux }; }));
  const pads = [];
  for (let i = 0; i < 3; i++) {
    pads.push(await ev(i => { const L = window.__LUMEN, g = L.game, pad = g.pads[i], p = L.player; window.tp(pad.pos.x, 0.3, pad.pos.z); let n = 0, maxY = 0; L.step(1 / 60, 20); const launched = p.launched; window.midShot = null; while (n < 600 && !(p.grounded && n > 30)) { L.step(1 / 60, 1); n++; maxY = Math.max(maxY, p.pos.y); }
      return { pad: pad.name, launched, frames: n, maxY: +maxY.toFixed(1), y: +p.pos.y.toFixed(1), on: p.ground && (p.ground.id || 'box'), fell: g.rescue > 0 }; }, i));
  }
  out('rampes', pads);
  // 4. Chute : rappel par la Balise, sac intact
  out('chute', await ev(() => { const L = window.__LUMEN, g = L.game, S = L.save.data, p = L.player; S.bag = [3, 0, 0, 0, 0]; window.tp(200, 5, 200); let n = 0; while (n < 900 && !(g.rescue === 0 && p.grounded)) { L.step(1 / 60, 1); n++; } return { frames: n, pos: p.pos.toArray().map(v => +v.toFixed(1)), bag: g.bagCount(), falls: S.stats.falls }; }));
  // 5. Phare
  // Le Verrou de Vehl tient le Phare éteint : son combat est joué par « boss », ici on le tient pour vaincu.
  out('phare', await ev(() => { const L = window.__LUMEN, g = L.game, S = L.save.data, isl = L.world.byId('S'); S.flux = 45000; S.boss.S = 1; g.bosses.load(); window.tp(isl.x + 5, isl.y + 0.05, isl.z + 1); window.face(isl.x, isl.z); L.step(1 / 60, 3); const pr = document.getElementById('prompt').textContent; window.press('interact'); L.step(1 / 60, 90); return { pr, phare: S.phare, flux: S.flux }; }));
  await ev(() => { const L = window.__LUMEN, isl = L.world.byId('S'); window.tp(isl.x + 11, isl.y + 0.05, isl.z + 6); window.face(isl.x, isl.z); L.player.pitch = 0.5; L.step(1 / 60, 30); });
  await shot('l4_phare');
  out('fin', await ev(() => { const L = window.__LUMEN; L.step(1 / 60, 560); return { modal: L.ui.modal, time: document.getElementById('e-time').textContent, cry: document.getElementById('e-cry').textContent }; }));
  await shot('l5_ending');
  // 6. Sauvegarde : écrire, relire, exporter, importer
  await page.waitForTimeout(150); // le navigateur rend la souris à l'ouverture de la fenêtre : on le laisse faire avant de la refermer
  await page.click('#b-econt'); await page.waitForTimeout(150);
  out('sauvegarde', await ev(() => { const L = window.__LUMEN, S = L.save.data; if (L.state === 'pause') L.resume(); L.step(1 / 60, 320); const raw = JSON.parse(localStorage.getItem('lumen-ascension.sauvegarde.v1')); const txt = L.save.exportText(); const before = { flux: S.flux, tool: S.tool, up: S.up, level: S.level, phare: S.phare, pos: S.pos };
    L.save.reset(); L.save.importText(txt); const after = L.save.data; return { rawFlux: raw.flux, rawPos: raw.pos, date: raw.date, same: JSON.stringify(before) === JSON.stringify({ flux: after.flux, tool: after.tool, up: after.up, level: after.level, phare: after.phare, pos: after.pos }), bytes: txt.length }; }));
};
