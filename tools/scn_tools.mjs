// Planche d'orientation des outils : vue de face (depuis +Z) en haut, vue de côté (depuis +X) en bas.
export default async (page, shot, logs) => {
  const info = await page.evaluate(() => { const L = window.__LUMEN, T = L.THREE; const sc = new T.Scene(); sc.background = new T.Color(0x202430); sc.add(new T.HemisphereLight(0xffffff, 0x444444, 3)); const dl = new T.DirectionalLight(0xffffff, 2); dl.position.set(2, 3, 4); sc.add(dl);
    const names = ['axe', 'sword', 'greatsword', 'blaster_k']; const out = {};
    names.forEach((n, i) => { const m = L.models[n]; out[n] = { size: m.size.toArray().map(v => +v.toFixed(2)), center: m.center.toArray().map(v => +v.toFixed(2)), min: m.min.toArray().map(v => +v.toFixed(2)) };
      for (const row of [0, 1]) { const g = new T.Group(); const inner = m.scene.clone(true); const s = 1.6 / Math.max(m.size.x, m.size.y, m.size.z); inner.scale.setScalar(s); inner.position.set(-m.center.x * s, -m.center.y * s, -m.center.z * s); g.add(inner); g.add(new T.AxesHelper(1.1)); if (row === 1) g.rotation.y = -Math.PI / 2; g.position.set(-3.6 + i * 2.4, row === 0 ? 1.1 : -1.1, 0); sc.add(g); } });
    const cam = new T.OrthographicCamera(-5.2, 5.2, 2.9, -2.9, 0.1, 50); cam.position.set(0, 0, 10); cam.lookAt(0, 0, 0);
    L.renderer.setRenderTarget(null); L.renderer.toneMapping = T.NoToneMapping; L.renderer.render(sc, cam); L.renderer.toneMapping = T.ACESFilmicToneMapping; return out; });
  console.log(JSON.stringify(info));
  await page.evaluate(() => { for (const id of ['title', 'hud', 'boot', 'labels']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; } });
  await page.screenshot({ path: '/tmp/shots/tools.jpg', type: 'jpeg', quality: 85 });
};
