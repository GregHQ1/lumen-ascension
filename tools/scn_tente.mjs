// Écran de la tente sur petit écran tactile : la fenêtre doit rester lisible sur l'image de fond.
export default async (page, shot) => {
  const ev = (f, a) => page.evaluate(f, a);
  const vue = (process.env.VUE || '').split('x').map(Number); if (vue.length === 2 && vue[0] > 0) { await page.setViewportSize({ width: vue[0], height: vue[1] }); await page.waitForTimeout(300); }
  await ev(() => { const L = window.__LUMEN; L.play(true); L.step(1 / 60, 30); });
  await ev(() => { const L = window.__LUMEN, g = L.game; const sp = g.spots.find(s => s.kind === 'tente'); window.__r = { sp: !!sp, lock: sp && sp.lock, state: L.game.state, modal: L.ui.modal }; g.openSpot(sp); L.step(1 / 60, 40); });
  await page.waitForTimeout(400);
  const r = await ev(() => { const s = document.getElementById('stele'), p = s.querySelector('.panel').getBoundingClientRect(), cs = getComputedStyle(s); return { avant: window.__r, modal: window.__LUMEN.ui.modal, on: s.classList.contains('on'), tente: s.classList.contains('tente'), fond: cs.backgroundImage.slice(0, 60), taille: cs.backgroundSize, panneau: [Math.round(p.left), Math.round(p.top), Math.round(p.right), Math.round(p.bottom)], ecran: [innerWidth, innerHeight] }; });
  console.log(JSON.stringify(r)); await shot('t1_tente');
};
