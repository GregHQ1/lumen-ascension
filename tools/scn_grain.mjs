// Vues rapprochées pour juger le grain des surfaces : sol, roche, tente, sentinelle, personnage, Gardien.
export default async (page, shot, logs) => {
  const ev = (f, a) => page.evaluate(f, a);
  await ev(() => { const L = window.__LUMEN; L.play(true); L.step(1 / 60, 30); for (const id of ['chapter', 'sub', 'hint']) document.getElementById(id).style.display = 'none'; });
  const look = async (name, x, y, z, yaw, pitch) => { await ev(v => { const L = window.__LUMEN, p = L.player; p.teleport({ x: v[0], y: v[1], z: v[2] }, v[3]); p.pos.set(v[0], v[1], v[2]); p.pitch = v[4]; L.step(1 / 60, 3); p.pos.set(v[0], v[1], v[2]); p.vel.set(0, 0, 0); p.yaw = v[3]; p.pitch = v[4]; L.step(1 / 60, 1); }, [x, y, z, yaw, pitch]); await shot(name); };
  await look('g1_sol', 0, 0.05, 15, 0, -0.35);
  await look('g2_camp', -4, 0.05, 17, 1.3, -0.1);
  const info = await ev(() => { const L = window.__LUMEN, G = L.game, P = o => o && o.group ? o.group.position : o && o.fig ? o.fig.group.position : o && o.position ? o.position : null, v = o => { const q = P(o); return q ? [q.x, q.y, q.z] : null; }; return { s: v(G.sentinels.list[0]), f: v(G.figure), b: v(G.bosses.list && G.bosses.list[0] && (G.bosses.list[0].fig || G.bosses.list[0].g || G.bosses.list[0])), bk: G.bosses.list && G.bosses.list[0] ? Object.keys(G.bosses.list[0]).join(',') : '' }; });
  console.log(JSON.stringify(info));
  const face = async (name, t, d, h) => { if (!t) return; await look(name, t[0], t[1] + 0.05, t[2] + d, 0, h); };
  await face('g4_sentinelle', info.s, 2.8, 0.1); await face('g5_gardien', info.b, 9, 0.2);
};
