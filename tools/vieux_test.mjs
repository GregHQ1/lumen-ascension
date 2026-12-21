// Le jeu tel que le verrait un Chrome 74 (WebView Android de 2019) sur une tablette à 1 Go de mémoire.
// On part d'un Chrome récent et on lui retire ce que la version 74 n'a pas encore :
//  - les fonctions JavaScript apparues depuis (une erreur « is not defined » ou « is not a function » désigne alors un oubli) ;
//  - les déclarations CSS qu'elle ignore (inset, gap des conteneurs flex, min(), max(), clamp(), :focus-visible, backdrop-filter…).
// Ce n'est pas un vrai Chrome 74 : son moteur de rendu, sa puce graphique et sa mémoire ne sont pas imités.
// Usage : node tools/vieux_test.mjs [page]   (page dans dist/ ou docs/, par défaut docs/index.html) ; serveur local sur le port 8123.
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import { retire, cssAncien } from './vieux_retire.mjs';
const page0 = process.argv[2] || 'docs/index.html';

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 800, height: 399 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1.5, userAgent: 'Mozilla/5.0 (Linux; Android 10; tablette Build/QD4A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/74.0.3729.186 Mobile Safari/537.36' });
const page = await ctx.newPage(); const errs = [];
page.on('pageerror', e => errs.push('exception : ' + e.message.slice(0, 300)));
page.on('console', m => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errs.push('console : ' + m.text().slice(0, 300)); });
await page.addInitScript(retire);
let retirees = 0;
await page.route('**/' + page0.split('/').pop() + '*', async route => {
  const r = await route.fetch(); let html = await r.text();
  html = html.replace(/<style>([\s\S]*?)<\/style>/, (all, css) => { const out = cssAncien(css); retirees = css.length - out.length; return '<style>' + out + '</style>'; });
  await route.fulfill({ response: r, body: html });
});
const shot = n => page.screenshot({ path: `/tmp/shots/vieux_${n}.jpg`, type: 'jpeg', quality: 80 });
await page.goto('http://127.0.0.1:8123/' + page0, { waitUntil: 'load' });
await page.waitForFunction(() => !!window.__LUMEN || !!document.getElementById('booterr').textContent, null, { timeout: 90000 }).catch(() => { });
await page.waitForTimeout(1500);
const etat = await page.evaluate(() => ({ message: document.getElementById('booterr').textContent, pret: !!window.__LUMEN, webgl2: !!document.createElement('canvas').getContext('webgl2'), bouton: !!document.getElementById('b-diag') }));
console.log('CSS retiré :', retirees, 'caractères | WebGL 2 :', etat.webgl2, '| jeu prêt :', etat.pret, '| message :', etat.message || '(aucun)', etat.bouton ? '| bouton de mesure affiché' : '');
await shot('titre');
if (etat.pret) {
  const r1 = await page.evaluate(() => { const L = window.__LUMEN; L.play(true); return { qualite: L.save.opts.quality, auto: !!L.save.opts.auto, tactile: !!L.input.touchMode }; });
  await page.waitForTimeout(7000); await shot('jeu');
  const r2 = await page.evaluate(() => { const L = window.__LUMEN, i = L.renderer.info.render; L.pause(); return { etat: L.state, appels: i.calls, triangles: i.triangles, fluidite: document.getElementById('p-fps').textContent, erreur: (document.getElementById('jserr') || {}).textContent || '' }; });
  await page.waitForTimeout(600); await shot('pause');
  await page.click('#b-popt'); await page.waitForTimeout(600); await shot('options');
  console.log('partie :', JSON.stringify(r1), JSON.stringify(r2));
}
if (etat.pret) {
  // Gardiens, archipel tiré au hasard, signatures et salon multijoueur : le code ajouté doit lui aussi tourner sans les fonctions récentes.
  await page.click('#b-oback'); await page.click('#b-resume'); await page.waitForTimeout(400);
  const r3 = await page.evaluate(() => { const L = window.__LUMEN, g = L.game; const a = { gardiens: g.bosses.list.length, cle: L.world.spec.key }; g.advance(); L.ensureWorld(L.specOf(L.save.data)); g.resync(); return { ...a, cle2: L.world.spec.key, nom2: L.world.spec.name, gardiens2: g.bosses.list.length, cristaux2: g.crystals.length }; });
  await page.waitForTimeout(2500); await shot('archipel2');
  const r4 = await page.evaluate(() => window.__LUMEN.multi.selfTest().then(r => r, e => ({ erreur: String(e && e.message || e) })));
  // Ajouts de décembre : sentinelles, énigme de la Stèle, boosts, gadgets, grands nombres. Même exigence : aucune fonction postérieure à Chrome 74.
  const r6 = await page.evaluate(() => { const L = window.__LUMEN, g = L.game, S = L.save.data, sp = L.world.spec, o = { sentinelles: g.sentinels.list.length, espece: sp.foe, loi: sp.law, forme: sp.shape, defi: sp.defi };
    S.shield = null; g.openStele(); o.enigme = !!(g.riddle && g.riddle.q && g.riddle.choices.length === 4); g.answer(g.riddle.ok); L.step(1 / 60, 200); if (L.ui.modal) L.ui.closeModal(); o.bouclier = g.shieldN() + ' sur ' + g.shieldMax();
    g.boost('afflux'); g.boost('ardeur'); L.step(1 / 60, 70); o.boosts = document.getElementById('fx').textContent; S.gad.drone = 1; S.gad.onde = 1; S.gad.grappin = 1; g.applyUpgrades(); L.input.edge('onde'); L.step(1 / 60, 30); o.onde = g.ondeCd > 0; o.puces = document.body.className; return o; });
  await page.waitForTimeout(600); await shot('ajouts');
  await page.evaluate(() => window.__LUMEN.toTitle()); await page.waitForTimeout(500);
  await page.tap('#b-multi'); await page.waitForTimeout(500); await shot('salon_entree');
  const r5 = await page.evaluate(() => { const p = document.querySelector('#lobby .panel'), r = p.getBoundingClientRect(); return { ecran: [innerWidth, innerHeight], panneau: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)], contenu: p.scrollHeight, visible: p.clientHeight }; });
  console.log('décembre :', JSON.stringify(r6));
  console.log('ajouts :', JSON.stringify(r3), '| signatures :', JSON.stringify(r4), '| salon :', JSON.stringify(r5));
}
console.log(errs.length ? errs.join('\n') : 'aucune erreur');
await browser.close();
