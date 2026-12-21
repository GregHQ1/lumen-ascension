// Tour des archipels : une vue d'ensemble depuis l'îlot de départ et un Gardien de près, pour chaque numéro demandé (N=2,3,4…).
export default async (page, shot, logs) => {
  const out = (k, v) => console.log(k, JSON.stringify(v));
  const list = (process.env.N || '2,3,4,5,6,7,8').split(',').map(Number);
  await page.evaluate(() => { const L = window.__LUMEN; L.play(true); L.step(1 / 60, 10);
    window.tp = (x, y, z) => { L.player.teleport({ x, y, z }); L.player.pos.set(x, y, z); L.step(1 / 60, 12); };
    window.aimAt = c => { const p = L.player, dx = c.x - p.pos.x, dy = c.y - p.pos.y - 1.62, dz = c.z - p.pos.z; p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(dy, Math.hypot(dx, dz)); return Math.hypot(dx, dz); }; });
  for (const n of list) {
    out('archipel ' + n, await page.evaluate(n => { const L = window.__LUMEN, S = L.save.data, g = L.game; S.world = n; S.seed = 100 + n * 7; S.phare = false; S.boss = {}; S.level = 3; L.ensureWorld(L.specOf(S)); g.resync(); const W = L.world, sp = W.spec; document.getElementById('toasts').textContent = '';
      const A = W.byId('D'); window.tp(0, 0.05, 15); window.aimAt({ x: A.x * 0.4, y: A.y * 0.7 + 6, z: A.z * 0.4 }); L.step(1 / 60, 40);
      return { nom: sp.name, forme: sp.shape, loi: sp.law, espece: sp.foe, defi: sp.defi, sentinelles: g.sentinels.list.length, cristaux: g.crystals.filter(c => !c.boss && !c.foe).length, courants: W.vents.length, hudLoi: document.getElementById('wlaw').textContent, objectif: document.getElementById('objective').textContent.replace(/\n/g, ' | '), grav: L.player.gravK }; }, n));
    await shot('t' + n + '_vue');
    await page.evaluate(() => { const L = window.__LUMEN, g = L.game, b = g.bosses.list.find(x => x.id === 'C') || g.bosses.list[0]; window.tp(b.c.x + 7.5, b.c.y + 0.05, b.c.z + 2); window.aimAt({ x: b.c.x, y: b.c.y + 2.8, z: b.c.z }); L.step(1 / 60, 50); window.aimAt({ x: b.c.x, y: b.c.y + 2.8, z: b.c.z }); L.step(1 / 60, 1); });
    await shot('t' + n + '_gardien');
  }
};
