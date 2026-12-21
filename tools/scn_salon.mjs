// Multijoueur sur petit écran tenu à l'horizontale : salon, course seul, classement.
// MOBILE=1 Q=local node tools/t1.mjs salon   (VUE=800x399 pour la fenêtre de la Kidicom)
export default async (page, shot, logs) => {
  const out = (k, v) => console.log(k, JSON.stringify(v));
  const vue = (process.env.VUE || '').split('x').map(Number); if (vue.length === 2 && vue[0] > 0) { await page.setViewportSize({ width: vue[0], height: vue[1] }); await page.waitForTimeout(300); }
  const tag = vue[0] > 0 ? vue[0] : 'mob';
  // Rien ne doit dépasser de l'écran ni se chevaucher dans un panneau.
  const fit = sel => page.evaluate(sel => { const p = document.querySelector(sel + ' .panel') || document.querySelector(sel); const r = p.getBoundingClientRect(); const bad = [];
    for (const el of p.querySelectorAll('button, input, .codebox, .plist, .msg, h2')) { if (!el.offsetParent) continue; const b = el.getBoundingClientRect(); if (b.left < -1 || b.right > innerWidth + 1) bad.push((el.id || el.className) + ' hors largeur'); }
    return { ecran: [innerWidth, innerHeight], panneau: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], contenu: p.scrollHeight, visible: p.clientHeight, defile: p.scrollHeight > p.clientHeight + 1, defaut: bad }; }, sel);
  await page.tap('#b-multi'); await page.waitForTimeout(250);
  out('entrée', await fit('#lobby')); await shot('s_' + tag + '_1_entree');
  await page.fill('#lb-name', 'Élodie-Marie9'); await page.tap('#lb-create'); await page.waitForSelector('#lb-room:not(.hidden)', { timeout: 15000 }); await page.waitForTimeout(250);
  out('salon', { ...(await fit('#lobby')), code: await page.textContent('#lb-shown'), nom: await page.evaluate(() => window.__LUMEN.multi.me.name), statut: await page.textContent('#lb-status'), bouton: await page.textContent('#lb-start') });
  await shot('s_' + tag + '_2_salon');
  await page.evaluate(() => { window.__LUMEN.multi.M.delay = 900; }); await page.tap('#lb-start');
  const run = async (ms, cond) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { await page.evaluate(() => window.__LUMEN.step(1 / 60, 6)); await page.waitForTimeout(60); if (cond && await cond()) return true; } return !cond; };
  await run(500); await shot('s_' + tag + '_3_decompte');
  await run(6000, () => page.evaluate(() => window.__LUMEN.multi.M.mode === 'race')); await run(1500);
  out('course', await page.evaluate(() => { const L = window.__LUMEN, g = id => { const el = document.getElementById(id); if (!el || getComputedStyle(el).display === 'none') return null; const r = el.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; };
    return { mode: L.multi.M.mode, etat: L.state, monde: L.world.spec.key, course: g('race'), texte: document.getElementById('race').textContent, objectif: g('objective'), tl: g('tl'), sac: g('bag'), manette: g('t-stick'), saut: g('t-jump'), pause: g('t-pause') }; }));
  await shot('s_' + tag + '_4_course');
  await page.evaluate(() => { const L = window.__LUMEN, isl = L.world.byId('S'); L.player.teleport({ x: isl.x + 6, y: isl.y + 2, z: isl.z + 3 }); L.player.pos.set(isl.x + 6, isl.y + 2, isl.z + 3); });
  await run(8000, () => page.evaluate(() => window.__LUMEN.multi.M.mode === 'results')); await page.waitForTimeout(250);
  out('classement', { ...(await fit('#results')), mode: await page.evaluate(() => window.__LUMEN.multi.M.mode), liste: await page.textContent('#rs-list'), note: await page.textContent('#rs-note') });
  await shot('s_' + tag + '_5_classement');
  await page.tap('#rs-back'); await run(500);
  out('retour', await page.evaluate(() => ({ mode: window.__LUMEN.multi.M.mode, ecran: window.__LUMEN.ui.current, etat: window.__LUMEN.state })));
  await page.tap('#lb-leave'); await page.waitForTimeout(200); await page.tap('#lb-back'); await page.waitForTimeout(200);
  out('titre', await page.evaluate(() => ({ ecran: window.__LUMEN.ui.current, mode: window.__LUMEN.multi.M.mode })));
};
