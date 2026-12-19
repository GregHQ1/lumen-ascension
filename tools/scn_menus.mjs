export default async (page, shot, logs) => {
  const st = () => page.evaluate(() => ({ state: window.__LUMEN.state, screen: window.__LUMEN.ui.current, hud: !document.getElementById('hud').classList.contains('hidden') }));
  const step = n => page.evaluate(n => window.__LUMEN.step(1 / 60, n), n);
  console.log('titre', JSON.stringify(await st()), 'continuer visible=', await page.isVisible('#b-continue'));
  await page.click('#b-new'); await step(30); console.log('nouvelle partie', JSON.stringify(await st()));
  await page.keyboard.press('Escape'); await step(2); console.log('échap', JSON.stringify(await st())); await page.waitForTimeout(350); await shot('m1_pause');
  await page.click('#b-popt'); await page.waitForTimeout(350); await shot('m2_options');
  const o1 = await page.evaluate(() => { const L = window.__LUMEN, set = (id, v, ev = 'input') => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event(ev, { bubbles: true })); };
    const c = document.getElementById('c'), before = [c.width, c.height]; set('o-fov', 100); set('o-music', 20); set('o-sfx', 35); set('o-voice', 0); set('o-sens', 150); set('o-res', '0.5', 'change'); const mid = [c.width, c.height]; set('o-quality', 'low', 'change'); const low = { shadow: L.world.sun.castShadow, note: document.getElementById('o-qnote').textContent }; set('o-quality', 'ultra', 'change'); const ultra = { shadow: L.world.sun.castShadow, map: L.world.sun.shadow.mapSize.x };
    document.getElementById('o-inv').click();
    return { before, mid, low, ultra, opts: JSON.parse(localStorage.getItem('lumen-ascension.options.v1')), vol: L.audio.vol, resLabels: [...document.getElementById('o-res').options].map(o => o.textContent) }; });
  console.log('options', JSON.stringify(o1));
  await page.keyboard.press('Escape'); console.log('échap depuis options', JSON.stringify(await st()));
  await page.click('#b-save'); await page.waitForTimeout(300); await shot('m3_save'); console.log('json', (await page.inputValue('#savebox')).slice(0, 160).replace(/\s+/g, ' '));
  await page.fill('#savebox', '{"rien": 1}'); await page.click('#b-import'); console.log('import invalide :', await page.textContent('#savemsg'));
  await page.click('#b-sback'); await page.click('#b-resume'); await step(40);
  const o2 = await page.evaluate(() => { const L = window.__LUMEN; return { state: L.state, fov: +L.camera.fov.toFixed(1), canvas: [document.getElementById('c').width, document.getElementById('c').height] }; });
  console.log('reprise', JSON.stringify(o2)); await shot('m4_fov100_ultra_res50');
  await page.keyboard.press('KeyP'); await page.click('#b-quit'); await step(5); console.log('retour titre', JSON.stringify(await st()), 'continuer visible=', await page.isVisible('#b-continue'), await page.textContent('#b-continue'));
  await page.click('#b-new'); console.log('nouvelle partie avec sauvegarde :', await page.textContent('#b-new'), JSON.stringify(await st()));
  await page.click('#b-continue'); await step(10); console.log('continuer', JSON.stringify(await st()));
  // Rechargement de la page : la partie et les options reviennent.
  await page.evaluate(() => { const L = window.__LUMEN; L.save.data.flux = 777; L.writeSave(); });
  await page.reload({ waitUntil: 'load' }); await page.waitForFunction(() => window.__LUMEN, null, { timeout: 90000 });
  console.log('après rechargement', JSON.stringify(await page.evaluate(() => ({ cont: document.getElementById('b-continue').textContent, opts: window.__LUMEN.save.opts }))));
  await page.click('#b-continue'); await step(5); console.log('flux relu', await page.evaluate(() => window.__LUMEN.save.data.flux));
};
