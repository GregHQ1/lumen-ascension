export default async (page, shot, logs) => {
  const ev = f => page.evaluate(f);
  await ev(() => { const L = window.__LUMEN; L.play(true); L.step(1 / 60, 40); });
  await shot('p1_spawn');
  // Se placer devant le cristal le plus proche et le viser.
  const r1 = await ev(() => { const L = window.__LUMEN, g = L.game, p = L.player; window.aimAt = c => { const dx = c.center.x - p.pos.x, dy = c.center.y - (p.pos.y + 1.62), dz = c.center.z - p.pos.z; p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(dy, Math.hypot(dx, dz)); };
    window.goTo = (c, d = 2.4) => { const dx = c.center.x, dz = c.center.z; const a = Math.atan2(p.pos.z - dz, p.pos.x - dx); p.teleport({ x: dx + Math.cos(a) * d, y: c.g.position.y + 0.05, z: dz + Math.sin(a) * d }); p.pos.set(dx + Math.cos(a) * d, c.g.position.y + 0.05, dz + Math.sin(a) * d); window.aimAt(c); };
    const c = g.crystals.filter(c => c.type === 'pale').sort((a, b) => a.center.distanceTo(p.pos) - b.center.distanceTo(p.pos))[0]; window.C = c; window.goTo(c); L.step(1 / 60, 20); window.aimAt(c); L.step(1 / 60, 2); return { tgt: !!g.target, type: c.type, hp: c.hp, grounded: p.grounded, pos: p.pos.toArray() }; });
  console.log('aim', JSON.stringify(r1));
  await shot('p2_aim');
  await ev(() => { const L = window.__LUMEN; L.input.fire = true; L.step(1 / 60, 12); });
  await shot('p3_swing');
  await ev(() => { const L = window.__LUMEN; L.step(1 / 60, 3); });
  await shot('p4_impact');
  const r2 = await ev(() => { const L = window.__LUMEN, g = L.game; let n = 0; while (window.C.alive && n < 400) { window.aimAt(window.C); L.step(1 / 60, 1); n++; } return { frames: n, alive: window.C.alive, shards: g.shards.filter(s => s.on).length, bag: g.bagCount(), trauma: g.trauma }; });
  console.log('break', JSON.stringify(r2));
  await shot('p5_break');
  const r3 = await ev(() => { const L = window.__LUMEN, g = L.game; L.input.fire = false; L.step(1 / 60, 90); return { shards: g.shards.filter(s => s.on).length, bag: g.bagCount(), bagTxt: document.getElementById('bagn').textContent, obj: document.getElementById('objective').textContent, sub: document.getElementById('sub').textContent }; });
  console.log('collect', JSON.stringify(r3));
  await shot('p6_collected');
};
