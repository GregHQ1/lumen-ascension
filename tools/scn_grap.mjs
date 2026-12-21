// Grappin : depuis le bord de l'île de départ de chaque chemin, viser l'ancre, tirer, vérifier la pose. GRAINES=… pour des archipels tirés au hasard.
export default async (page, shot, logs) => {
  const out = (k, v) => console.log(k, JSON.stringify(v));
  await page.evaluate(() => { const L = window.__LUMEN; L.play(true); L.step(1 / 60, 10);
    window.tp = (x, y, z) => { L.player.teleport({ x, y, z }); L.player.pos.set(x, y, z); L.step(1 / 60, 12); };
    window.aimAt = c => { const p = L.player, dx = c.x - p.pos.x, dy = c.y - p.pos.y - 1.62, dz = c.z - p.pos.z; p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(dy, Math.hypot(dx, dz)); return Math.hypot(dx, dz); };
    window.grapAll = () => { const g = L.game, S = L.save.data, p = L.player, W = L.world, res = []; S.gad.grappin = 1; g.applyUpgrades();
      for (const a of W.grabs) { const A = W.byId(a.a), B = W.byId(a.b), ang = Math.atan2(B.z - A.z, B.x - A.x), r = A.radAt(ang) - 1.2; window.tp(A.x + Math.cos(ang) * r, A.y + 0.1, A.z + Math.sin(ang) * r); window.aimAt(a.pos); L.step(1 / 60, 4); const tgt = g.grabTarget(); const dist = Math.round(Math.hypot(a.pos.x - p.pos.x, a.pos.y - p.pos.y - 1.6, a.pos.z - p.pos.z)); g.grapCd = 0; L.input.edge('grap'); L.step(1 / 60, 2); let n = 0; while (n < 500 && !(p.grounded && n > 20) && g.rescue <= 0) { L.step(1 / 60, 1); n++; }
        const ok = !!tgt && tgt === a && g.rescue <= 0 && p.ground && p.ground.id === a.b; res.push(a.a + a.b + ':' + dist + 'm:' + (ok ? 'ok' : (!tgt ? 'hors portée' : tgt !== a ? 'autre ancre ' + tgt.a + tgt.b : g.rescue > 0 ? 'chute' : 'sur ' + (p.ground && (p.ground.id || 'plateforme'))))); while (g.rescue > 0) L.step(1 / 60, 1); }
      return { loi: W.spec.law, forme: W.spec.shape, grav: p.gravK, n: res.length, echecs: res.filter(r => !r.endsWith(':ok')), tout: res.join(' ') }; }; });
  out('archipel 1', await page.evaluate(() => window.grapAll()));
  for (const s of (process.env.GRAINES || '').split(',').filter(Boolean)) { const [n, seed] = s.split(':').map(Number);
    out('archipel ' + n + ' graine ' + seed, await page.evaluate(([n, seed]) => { const L = window.__LUMEN, S = L.save.data; S.world = n; S.seed = seed; S.phare = false; S.boss = {}; L.ensureWorld(L.specOf(S)); L.game.resync(); L.step(1 / 60, 5); return window.grapAll(); }, [n, seed])); }
};
