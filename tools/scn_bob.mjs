// Marche : la vue monte et descend au rythme des pas, sans saut d'une image à l'autre.
export default async (page, shot, logs) => {
  await page.click('#b-new'); await page.evaluate(() => window.__LUMEN.step(1 / 60, 30));
  const r = await page.evaluate(() => { const L = window.__LUMEN, p = L.player; let steps = 0; const h = L.game.onStep.bind(L.game); L.game.onStep = s => { steps++; h(s); };
    L.input.keys.add('KeyW'); const ys = [], xs = [], rolls = []; for (let i = 0; i < 180; i++) { L.step(1 / 60, 1); ys.push(L.camera.position.y - p.pos.y - 1.62); rolls.push(L.camera.rotation.z); }
    const walk = { min: Math.min(...ys.slice(60)), max: Math.max(...ys.slice(60)), jump: Math.max(...ys.slice(61).map((v, i) => Math.abs(v - ys[60 + i]))), roll: Math.max(...rolls.map(Math.abs)), steps, speed: p.speed, vmY: L.game.vm.pivot.position.y };
    L.input.keys.delete('KeyW'); for (let i = 0; i < 60; i++) L.step(1 / 60, 1); const rest = L.camera.position.y - p.pos.y - 1.62;
    L.save.opts.bob = 0; L.input.keys.add('KeyW'); const y0 = []; for (let i = 0; i < 90; i++) { L.step(1 / 60, 1); y0.push(L.camera.position.y - p.pos.y - 1.62); } L.input.keys.delete('KeyW'); L.save.opts.bob = 1;
    return { walk, rest: +rest.toFixed(4), off: { min: Math.min(...y0.slice(30)), max: Math.max(...y0.slice(30)) } }; });
  console.log(JSON.stringify(r, (k, v) => typeof v === 'number' ? +v.toFixed(4) : v));
};
