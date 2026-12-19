export default async (page, shot, logs) => {
  const res = await page.evaluate(() => {
    const L = window.__LUMEN, p = L.player, inp = L.input, W = L.world; L.play(true); L.step(1 / 60, 10); const S = L.save.data; const out = [];
    for (const [pa, pb] of [['A', 'D'], ['D', 'E'], ['B', 'X']]) {
      const path = W.paths.find(q => q.a === pa && q.b === pb); S.up.bottes = path.kind === 'base' ? 0 : 1; L.game.applyUpgrades();
      const A = W.byId(pa), t = path.plats[0], c = { x: (t.min.x + t.max.x) / 2, y: t.max.y, z: (t.min.z + t.max.z) / 2 }; const ang = Math.atan2(c.z - A.z, c.x - A.x), fd = Math.hypot(c.x - A.x, c.z - A.z), back = Math.min(A.radAt(ang) - 2.5, fd - 6);
      const sx = A.x + Math.cos(ang) * back, sz = A.z + Math.sin(ang) * back; p.teleport({ x: sx, y: A.y + 0.05, z: sz }); p.pos.set(sx, A.y + 0.05, sz); L.step(1 / 60, 10);
      out.push(`${pa}>${pb} île(${A.x},${A.y},${A.z}) r=${A.r} radAt=${A.radAt(ang).toFixed(1)} fd=${fd.toFixed(1)} cible(${c.x.toFixed(1)},${c.y.toFixed(1)},${c.z.toFixed(1)}) box[${t.min.x.toFixed(1)}..${t.max.x.toFixed(1)}, ${t.min.z.toFixed(1)}..${t.max.z.toFixed(1)}] départ(${sx.toFixed(1)},${sz.toFixed(1)}) sol=${p.grounded} y=${p.pos.y.toFixed(2)}`);
      inp.keys.add('KeyW'); inp.keys.add('ShiftLeft'); let jumped = false, dbl = false;
      for (let n = 0; n < 110; n++) { const dx = c.x - p.pos.x, dz = c.z - p.pos.z, d = Math.hypot(dx, dz); p.yaw = Math.atan2(-dx, -dz); const eD = Math.max(Math.abs(dx) - 1.7, Math.abs(dz) - 1.7, 0);
        if (p.grounded && !jumped && eD < 2 && p.speed > 5) { inp.edge('jump'); inp.keys.add('Space'); jumped = true; } if (jumped && !dbl && !p.grounded && p.vel.y < -0.5 && path.kind !== 'base') { inp.edge('jump'); dbl = true; }
        L.step(1 / 60, 1); if (n % 6 === 0) out.push(`  n=${n} pos(${p.pos.x.toFixed(1)},${p.pos.y.toFixed(2)},${p.pos.z.toFixed(1)}) v(${p.vel.x.toFixed(1)},${p.vel.y.toFixed(1)},${p.vel.z.toFixed(1)}) sol=${p.grounded} eD=${eD.toFixed(1)} jumps=${p.jumps} gnd=${p.ground ? (p.ground.id || 'box') : '-'}`); }
      inp.keys.delete('KeyW'); inp.keys.delete('Space');
    }
    return out; });
  console.log(res.join('\n'));
};
