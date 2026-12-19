// Essai de la page de diagnostic dans trois situations : WebGL 2, WebGL 1 seul, aucun WebGL.
// JEU=1 relit aussi le message d'échec du jeu dans les deux dernières.
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const base = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'];
const cases = { webgl2: { args: base }, webgl1: { args: base, init: () => { const o = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, a) { return t === 'webgl2' ? null : o.call(this, t, a); }; } }, aucun: { args: [...base, '--disable-3d-apis'] } };
for (const [name, c] of Object.entries(cases)) {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: c.args });
  const page = await browser.newPage({ viewport: { width: 854, height: 400 }, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 5.1; KidiCom Build/LMY47I; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/60.0.3112.116 Safari/537.36' });
  const errs = []; page.on('pageerror', e => errs.push(e.message.slice(0, 200)));
  if (c.init) await page.addInitScript(c.init);
  await page.goto('http://127.0.0.1:8123/docs/diag.html', { waitUntil: 'load' });
  // La page mesure la 3D puis la 2D : on attend son « mesures terminées » (lent en rendu logiciel).
  const fini = await page.waitForFunction(() => document.getElementById('v').textContent.indexOf('mesures terminées') >= 0, null, { timeout: 60000 }).then(() => true, () => false);
  const out = await page.evaluate(() => ({ verdict: document.getElementById('v').textContent, lignes: [...document.querySelectorAll('#t tr')].map(r => r.cells[0].textContent + ' : ' + r.cells[1].textContent), hauteur: document.documentElement.scrollHeight }));
  console.log('—', name, '—', out.verdict, '| hauteur', out.hauteur, fini ? '' : '| MESURES NON TERMINÉES'); console.log(out.lignes.join('\n'));
  await page.screenshot({ path: `/tmp/shots/diag_${name}.jpg`, type: 'jpeg', quality: 80, fullPage: true });
  if (name !== 'webgl2' && process.env.JEU) { await page.goto('http://127.0.0.1:8123/docs/index.html', { waitUntil: 'load' }); await page.waitForTimeout(2500); console.log('  message du jeu :', await page.evaluate(() => document.getElementById('booterr').textContent)); }
  if (errs.length) console.log('  erreurs :', errs.join(' ; '));
  await browser.close();
}
