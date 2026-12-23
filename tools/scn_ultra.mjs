// Qualité ultra : oiseaux, papillons, charge de la scène. Lancer avec Q=q=ultra si l'adresse le permet, sinon l'option est écrite puis la page rechargée.
export default async (page, shot, logs) => {
  const ev = (f, a) => page.evaluate(f, a);
  const q = process.env.QUAL || 'ultra';
  await ev(q => { const k = 'lumen-ascension.options.v1', o = JSON.parse(localStorage.getItem(k) || '{}'); o.quality = q; o.auto = false; localStorage.setItem(k, JSON.stringify(o)); }, q);
  await page.reload({ waitUntil: 'load' }); await page.waitForFunction(() => window.__LUMEN, null, { timeout: 90000 });
  const r = await ev(() => { const L = window.__LUMEN; L.play(true); L.step(1 / 60, 40); for (const id of ['chapter', 'sub', 'hint']) document.getElementById(id).style.display = 'none'; const r = L.renderer; r.info.autoReset = false; r.info.reset(); L.render(); const i = { render: { calls: r.info.render.calls, triangles: r.info.render.triangles }, programs: r.info.programs, memory: r.info.memory }; r.info.autoReset = true; return { q: L.save.opts ? L.save.opts.quality : '?', birds: L.world.birds ? L.world.birds.list.length : 0, flies: L.world.flies ? L.world.flies.list.length : 0, calls: i.render.calls, tris: i.render.triangles, progs: i.programs.length, tex: i.memory.textures }; });
  console.log(JSON.stringify(r));
  const look = async (name, v) => { await ev(v => { const L = window.__LUMEN, p = L.player; p.teleport({ x: v[0], y: v[1], z: v[2] }, v[3]); p.pos.set(v[0], v[1], v[2]); p.pitch = v[4]; L.step(1 / 60, 3); p.pos.set(v[0], v[1], v[2]); p.vel.set(0, 0, 0); p.yaw = v[3]; p.pitch = v[4]; L.step(1 / 60, 1); }, v); await shot(name); };
  await look('u1_ciel_' + q, [0, 0.05, 15, 0.4, 0.35]);
  const f = await ev(() => { const L = window.__LUMEN, F = L.world.flies; if (!F) return null; const m = new L.THREE.Matrix4(), p = new L.THREE.Vector3(); F.im.getMatrixAt(0, m); p.setFromMatrixPosition(m); return [p.x, p.y, p.z]; });
  if (f) await look('u2_papillon_' + q, [f[0], f[1] - 0.9, f[2] + 2.2, 0, -0.05]);
  await ev(() => localStorage.removeItem('lumen-ascension.options.v1'));
};
