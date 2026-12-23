// Très gros plans pour régler le grain tiré d'images : sentinelle, toile de la tente, pierre de la Stèle, sol.
export default async (page, shot) => {
  const ev = (f, a) => page.evaluate(f, a);
  await ev(() => { const L = window.__LUMEN; L.play(true); L.step(1 / 60, 30); for (const id of ['chapter', 'sub', 'hint', 'hud']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; } });
  const look = async (name, x, y, z, yaw, pitch) => { await ev(v => { const L = window.__LUMEN, p = L.player; p.teleport({ x: v[0], y: v[1], z: v[2] }, v[3]); p.pos.set(v[0], v[1], v[2]); p.pitch = v[4]; L.step(1 / 60, 3); p.pos.set(v[0], v[1], v[2]); p.vel.set(0, 0, 0); p.yaw = v[3]; p.pitch = v[4]; L.step(1 / 60, 1); }, [x, y, z, yaw, pitch]); await shot(name); };
  const info = await ev(() => { const L = window.__LUMEN, G = L.game, W = L.world, q = G.sentinels.list[0].fig.group.position, c = W.anchors.camp, st = G.spots ? G.spots.map(s => [s.kind, s.pos.x, s.pos.y, s.pos.z]) : null; return { s: [q.x, q.y, q.z], c: [c.x, c.y, c.z], st, stele: W.anchors.stele ? [W.anchors.stele.x, W.anchors.stele.y, W.anchors.stele.z] : null, keys: Object.keys(W.anchors).join(',') }; });
  console.log(JSON.stringify(info));
  await look('k1_sentinelle', info.s[0], info.s[1] + 0.05, info.s[2] + 1.5, 0, 0.15);
  await look('k2_toile', info.c[0] - 0.6, 0.05, info.c[2] + 3.2, 0.55, 0.0);
  await look('k3_sol', 6, 0.05, 20, 0, -0.75);
  await look('k4_stele', -4.6, 0.05, 9.4, 0.0, 0.25);
  await look('k5_falaise', 0, -5, 46, 0, 0.12);
  const b = await ev(() => { const B = window.__LUMEN.game.bosses.list[0], q = (B.fig && B.fig.group ? B.fig.group : B.root).position; return [q.x, q.y, q.z]; });
  await look('k6_gardien', b[0], b[1] + 0.05, b[2] + 6, 0, 0.3);
};
