export default async (page, shot, logs) => {
  const ev = (f, a) => page.evaluate(f, a);
  await ev(() => { const L = window.__LUMEN; L.step(1 / 60, 240); }); await page.waitForTimeout(700); await shot('f0_title');
  await ev(() => { const L = window.__LUMEN, g = L.game, p = L.player; L.play(true); L.step(1 / 60, 30); document.getElementById('chapter').style.display = 'none'; document.getElementById('hint').style.display = 'none';
    window.aimAt = c => { const dx = c.center.x - p.pos.x, dy = c.center.y - (p.pos.y + 1.62), dz = c.center.z - p.pos.z; p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(dy, Math.hypot(dx, dz)); };
    window.goTo = (c, d = 2.6, a = null) => { const dx = c.center.x, dz = c.center.z; a = a === null ? Math.atan2(15 - dz, 0 - dx) : a; p.teleport({ x: dx + Math.cos(a) * d, y: c.g.position.y + 0.05, z: dz + Math.sin(a) * d }); p.pos.set(dx + Math.cos(a) * d, c.g.position.y + 0.05, dz + Math.sin(a) * d); L.step(1 / 60, 15); window.aimAt(c); L.step(1 / 60, 2); };
    const c = g.crystals.filter(c => c.type === 'vif' && c.island === 'H')[0]; window.C = c; window.goTo(c); });
  await shot('f1_aim');
  const frames = { f2_windup: 5, f3_impact: 6, f4_after: 3, f5_after2: 8 };
  await ev(() => { window.__LUMEN.input.fire = true; });
  for (const [name, n] of Object.entries(frames)) { await ev(n => { const L = window.__LUMEN; for (let i = 0; i < n; i++) { window.aimAt(window.C); L.step(1 / 60, 1); } }, n); await shot(name); }
  await ev(() => { const L = window.__LUMEN; let n = 0; while (window.C.alive && n < 600) { window.aimAt(window.C); L.step(1 / 60, 1); n++; } L.step(1 / 60, 4); });
  await shot('f6_shatter');
  await ev(() => { const L = window.__LUMEN; L.input.fire = false; L.step(1 / 60, 16); }); await shot('f7_shards');
  const info = await ev(() => { const L = window.__LUMEN, r = L.renderer.info; L.render(); return { calls: r.render.calls, tris: r.render.triangles, geos: r.memory.geometries, tex: r.memory.textures, programs: r.programs.length }; });
  console.log('rendu', JSON.stringify(info));
  // Foreuse sur un cristal solaire.
  await ev(() => { const L = window.__LUMEN, g = L.game; L.save.data.tool = 4; g.setTool(4, true); const c = g.crystals.filter(c => c.type === 'solaire')[0]; window.C = c; window.goTo(c, 7, 0.6); L.input.fire = true; for (let i = 0; i < 24; i++) { window.aimAt(c); L.step(1 / 60, 1); } });
  await shot('f8_beam');
  await ev(() => { const L = window.__LUMEN, g = L.game; L.input.fire = false; L.save.data.tool = 3; g.setTool(3, true); const c = g.crystals.filter(c => c.type === 'dense' && c.alive)[2]; window.C = c; window.goTo(c, 3, 2.2); L.input.fire = true; for (let i = 0; i < 12; i++) { window.aimAt(c); L.step(1 / 60, 1); } });
  await shot('f9_cleave');
};
