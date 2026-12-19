// Essai de la page de diagnostic dans trois situations : WebGL 2, WebGL 1 seul, aucun WebGL.
// Avec JEU=1, un quatrième cas : WebGL 2 présent mais rendu du jeu en échec pour une autre raison.
// JEU=1 passe aussi par le jeu dans les deux dernières : message d'échec, bouton de mesure, retour.
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const base = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'];
const cases = { webgl2: { args: base }, webgl1: { args: base, init: () => { const o = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, a) { return t === 'webgl2' ? null : o.call(this, t, a); }; } }, aucun: { args: [...base, '--disable-3d-apis'] }, autre: { args: base, jeuSeul: true, init: () => { const o = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, a) { return this.id === 'c' && t === 'webgl2' ? null : o.call(this, t, a); }; } } };
for (const [name, c] of Object.entries(cases)) {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: c.args });
  const page = await browser.newPage({ viewport: { width: 854, height: 400 }, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 5.1; KidiCom Build/LMY47I; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/60.0.3112.116 Safari/537.36' });
  const errs = []; page.on('pageerror', e => errs.push(e.message.slice(0, 200)));
  if (c.init) await page.addInitScript(c.init);
  if (c.jeuSeul) { // seul le message du jeu compte ici : il doit donner l'erreur réelle, pas « WebGL 1 seulement »
    if (process.env.JEU) { await page.goto('http://127.0.0.1:8123/docs/index.html', { waitUntil: 'load' }); await page.waitForSelector('#b-diag', { timeout: 30000 }); console.log('—', name, '— message du jeu :', await page.evaluate(() => document.getElementById('booterr').textContent)); }
    await browser.close(); continue;
  }
  await page.goto('http://127.0.0.1:8123/docs/diag.html', { waitUntil: 'load' });
  // La page mesure la 3D puis la 2D : on attend son « mesures terminées » (lent en rendu logiciel).
  const fini = await page.waitForFunction(() => document.getElementById('v').textContent.indexOf('mesures terminées') >= 0, null, { timeout: 60000 }).then(() => true, () => false);
  const out = await page.evaluate(() => ({ verdict: document.getElementById('v').textContent, lignes: [...document.querySelectorAll('#t tr')].map(r => r.cells[0].textContent + ' : ' + r.cells[1].textContent), hauteur: document.documentElement.scrollHeight }));
  console.log('—', name, '—', out.verdict, '| hauteur', out.hauteur, fini ? '' : '| MESURES NON TERMINÉES'); console.log(out.lignes.join('\n'));
  await page.screenshot({ path: `/tmp/shots/diag_${name}.jpg`, type: 'jpeg', quality: 80, fullPage: true });
  if (name !== 'webgl2' && process.env.JEU) {
    // Depuis le jeu : message d'échec, bouton « Mesurer cet appareil », mesures affichées à la même adresse, puis retour au jeu.
    await page.goto('http://127.0.0.1:8123/docs/index.html', { waitUntil: 'load' }); await page.waitForSelector('#b-diag', { timeout: 30000 });
    console.log('  message du jeu :', await page.evaluate(() => document.getElementById('booterr').textContent));
    await page.screenshot({ path: `/tmp/shots/jeu_${name}.jpg`, type: 'jpeg', quality: 80 });
    await page.click('#b-diag');
    const ok = await page.waitForFunction(() => { const v = document.getElementById('v'); return !!v && v.textContent.indexOf('mesures terminées') >= 0; }, null, { timeout: 60000 }).then(() => true, () => false);
    const r = await page.evaluate(() => ({ verdict: document.getElementById('v').textContent, lignes: [...document.querySelectorAll('#t tr')].map(x => x.cells[0].textContent + ' : ' + x.cells[1].textContent), url: location.pathname }));
    console.log('  depuis le jeu (' + r.url + ') :', r.verdict, ok ? '' : '| MESURES NON TERMINÉES'); console.log('  ' + r.lignes.slice(2, 8).join('\n  '));
    await page.screenshot({ path: `/tmp/shots/jeu_diag_${name}.jpg`, type: 'jpeg', quality: 80, fullPage: true });
    await page.click('#back'); await page.waitForSelector('#b-diag', { timeout: 30000 }); console.log('  retour au jeu : message et bouton de nouveau affichés');
  }
  if (errs.length) console.log('  erreurs :', errs.join(' ; '));
  await browser.close();
}
