// Le jeu tel que le verrait un Chrome 74 (WebView Android de 2019) sur une tablette à 1 Go de mémoire.
// On part d'un Chrome récent et on lui retire ce que la version 74 n'a pas encore :
//  - les fonctions JavaScript apparues depuis (une erreur « is not defined » ou « is not a function » désigne alors un oubli) ;
//  - les déclarations CSS qu'elle ignore (inset, gap des conteneurs flex, min(), max(), clamp(), :focus-visible, backdrop-filter…).
// Ce n'est pas un vrai Chrome 74 : son moteur de rendu, sa puce graphique et sa mémoire ne sont pas imités.
// Usage : node tools/vieux_test.mjs [page]   (page dans dist/ ou docs/, par défaut docs/index.html) ; serveur local sur le port 8123.
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const page0 = process.argv[2] || 'docs/index.html';

const retire = () => {
  for (const n of ['WeakRef', 'FinalizationRegistry', 'structuredClone', 'AggregateError', 'speechSynthesis', 'SpeechSynthesisUtterance', 'reportError', 'Float16Array', 'VideoFrame', 'ImageDecoder', 'scheduler', 'navigation']) { try { delete window[n]; if (n in window) Object.defineProperty(window, n, { value: undefined, configurable: true }); } catch (e) { } }
  const del = (o, ks) => { for (const k of ks) { try { delete o[k]; } catch (e) { } } };
  del(Array.prototype, ['at', 'findLast', 'findLastIndex', 'toSorted', 'toReversed', 'toSpliced', 'with']);
  del(Object.getPrototypeOf(Int8Array.prototype), ['at', 'findLast', 'findLastIndex', 'toSorted', 'toReversed', 'with']);
  del(String.prototype, ['at', 'replaceAll', 'isWellFormed', 'toWellFormed']);
  del(Object, ['hasOwn', 'groupBy']); del(Promise, ['allSettled', 'any', 'withResolvers', 'try']); del(Array, ['fromAsync']); del(Map, ['groupBy']);
  del(Blob.prototype, ['text', 'arrayBuffer', 'stream']); del(Element.prototype, ['replaceChildren', 'checkVisibility']); del(Crypto.prototype, ['randomUUID']);
  del(Set.prototype, ['union', 'intersection', 'difference', 'symmetricDifference', 'isSubsetOf', 'isSupersetOf', 'isDisjointFrom']);
  del(AbortSignal, ['timeout', 'any']); del(Navigator.prototype, ['wakeLock', 'userAgentData', 'gpu', 'xr']); del(Math, ['f16round', 'sumPrecise']);
  Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => 1, configurable: true });
};

// CSS : chaque bloc de déclarations perd ce que Chrome 74 ignore ; une règle dont le sélecteur lui est inconnu disparaît en entier.
const cssAncien = css => css.replace(/([^{}]+)\{([^{}]*)\}/g, (all, sel, body) => {
  if (/:focus-visible|:is\(|:where\(|:has\(/.test(sel)) return '';
  const grid = /display:\s*(inline-)?grid/.test(body);
  const kept = body.split(';').filter(d => {
    const i = d.indexOf(':'); if (i < 0) return true;
    const prop = d.slice(0, i).trim(), val = d.slice(i + 1);
    if (/^(inset|aspect-ratio|accent-color|backdrop-filter|-webkit-backdrop-filter|inset-inline|inset-block)$/.test(prop)) return false;
    if (/^(gap|row-gap|column-gap)$/.test(prop) && !grid) return false;
    return !/(^|[^\w-])(min|max|clamp)\(/.test(val);
  });
  return sel + '{' + kept.join(';') + '}';
});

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
console.log(errs.length ? errs.join('\n') : 'aucune erreur');
await browser.close();
