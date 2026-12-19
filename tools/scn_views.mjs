export default async (page, shot, logs) => {
  const ev = (f, a) => page.evaluate(f, a);
  await ev(() => { const L = window.__LUMEN; L.play(true); L.step(1 / 60, 30); document.getElementById('chapter').style.display = 'none'; document.getElementById('sub').style.display = 'none'; document.getElementById('hint').style.display = 'none'; });
  const isl = id => ev(id => { const i = window.__LUMEN.world.byId(id); return [i.x, i.y, i.z, i.r]; }, id);
  const A = await isl('A'), D = await isl('D'), G = await isl('G'), S = await isl('S'), J = await isl('J');
  const views = {
    v1_spawn: [0, 0.05, 15, 0, -0.02], v2_plaza: [3, 0.05, 9, 0.35, -0.05], v3_sun: [0, 0.05, 15, 0.9, 0.12], v4_camp: [-4, 0.05, 17, 1.3, -0.1],
    v5_A: [A[0] + 4, A[1] + 0.05, A[2] + 5, 0.9, -0.15], v6_D: [D[0] + 5, D[1] + 0.05, D[2] + 6, 0.6, -0.1], v7_G: [G[0] + 3, G[1] + 0.05, G[2] - 5, -2.4, -0.12], v8_S: [S[0] + 9, S[1] + 0.05, S[2] + 9, 0.78, 0.2], v9_Sdown: [S[0] - 9, S[1] + 0.05, S[2] + 8, -2.2, -0.45],
  };
  for (const [name, v] of Object.entries(views)) {
    await ev(v => { const L = window.__LUMEN, p = L.player; p.teleport({ x: v[0], y: v[1], z: v[2] }, v[3]); p.pos.set(v[0], v[1], v[2]); p.pitch = v[4]; L.step(1 / 60, 20); p.yaw = v[3]; p.pitch = v[4]; L.step(1 / 60, 2); }, v);
    await shot(name);
  }
};
