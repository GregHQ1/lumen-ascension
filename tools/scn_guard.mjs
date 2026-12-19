// Garde-fou de bout en bout : on force un halo d'étal à émettre une valeur invalide et on mesure la part de l'écran touchée.
export default async (page, shot, logs) => {
  const ev = (f, a) => page.evaluate(f, a);
  const r = await ev(() => {
    const L = window.__LUMEN; L.play(true); L.step(1 / 60, 30);
    for (const id of ['chapter', 'sub', 'hint']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; }
    const p = L.player; p.teleport({ x: 3, y: 0.05, z: -6 }, 0); const dx = -9, dy = 2.4, dz = -6; p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(dy, Math.hypot(dx, dz)); L.step(1 / 60, 2); p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(dy, Math.hypot(dx, dz)); L.step(1 / 60, 1);
    const measure = () => { L.render(); const c = document.getElementById('c'), k = document.createElement('canvas'); k.width = 320; k.height = 180; const g = k.getContext('2d'); g.drawImage(c, 0, 0, 320, 180); const d = g.getImageData(0, 0, 320, 180).data; let sat = 0, dark = 0; for (let i = 0; i < d.length; i += 4) { if (d[i] > 250 && d[i + 1] > 250 && d[i + 2] > 250) sat++; if (d[i] + d[i + 1] + d[i + 2] < 6) dark++; } return { blancs: +(100 * sat / 57600).toFixed(1), noirs: +(100 * dark / 57600).toFixed(1) }; };
    const avant = measure();
    for (const q of L.game.pedestals) q.halo.material.uniforms.uStrength.value = NaN;
    const apres = measure(); return { sain: avant, haloInvalide: apres };
  });
  console.log('part de l\'écran (%) :', JSON.stringify(r));
  await shot('guard_' + (process.env.TAG || 'new'));
};
