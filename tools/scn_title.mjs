export default async (page, shot, logs) => {
  console.log('booterr=', await page.evaluate(() => document.getElementById('booterr').textContent));
  await page.evaluate(() => { const L = window.__LUMEN; L.step(1 / 60, 30); });
  await page.waitForTimeout(800);
  await shot('title');
  const info = await page.evaluate(() => { const L = window.__LUMEN, r = L.renderer.info; return { calls: r.render.calls, tris: r.render.triangles, geos: r.memory.geometries, tex: r.memory.textures, crystals: L.game.crystals.length, boxes: L.world.boxes.length }; });
  console.log(JSON.stringify(info));
};
