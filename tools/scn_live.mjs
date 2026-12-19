// Boucle réelle (requestAnimationFrame) : la page tourne seule quelques secondes, sans mode test.
export default async (page, shot, logs) => {
  await page.goto('http://127.0.0.1:8123/dist/index.html', { waitUntil: 'load' }); await page.waitForFunction(() => window.__LUMEN, null, { timeout: 90000 });
  await page.waitForTimeout(1500); await page.click('#b-new'); await page.waitForTimeout(600);
  const before = await page.evaluate(() => ({ t: performance.now(), play: window.__LUMEN.save.data.play, locked: !!document.pointerLockElement, state: window.__LUMEN.state }));
  await page.mouse.move(640, 360); await page.keyboard.down('KeyW'); await page.mouse.move(700, 350, { steps: 5 }); await page.waitForTimeout(2500); await page.keyboard.up('KeyW'); await page.keyboard.press('Space'); await page.waitForTimeout(700);
  const after = await page.evaluate(() => { const L = window.__LUMEN; return { play: L.save.data.play, pos: L.player.pos.toArray().map(v => +v.toFixed(1)), yaw: +L.player.yaw.toFixed(2), state: L.state, locked: !!document.pointerLockElement }; });
  console.log('avant', JSON.stringify(before), 'après', JSON.stringify(after));
  await page.screenshot({ path: '/tmp/shots/live.jpg', type: 'jpeg', quality: 80 });
  const info = await page.evaluate(() => { const L = window.__LUMEN, r = L.renderer; r.info.autoReset = false; r.info.reset(); L.render(); const o = { calls: r.info.render.calls, tris: r.info.render.triangles }; r.info.autoReset = true; return o; });
  console.log('une image :', JSON.stringify(info));
};
