// Essai sans tête : charge le jeu en mode test, exécute un scénario, capture des images.
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import fs from 'node:fs';
const scenario = process.argv[2] || 'title';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
// MOBILE=1 : téléphone tenu à l'horizontale (écran tactile, 844 × 390, densité 3).
const mobile = !!process.env.MOBILE;
const page = await browser.newPage(mobile ? { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' } : { viewport: { width: 1280, height: 720 } });
const logs = []; page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text().slice(0, 300)); }); page.on('pageerror', e => logs.push('PAGEERROR: ' + (e.stack || e.message).slice(0, 600))); page.on('response', r => { if (r.status() >= 400) logs.push('HTTP ' + r.status() + ' ' + r.url().slice(0, 200)); });
await page.goto('http://127.0.0.1:8123/dist/' + (process.env.PAGE || 'index.html') + '?test' + (process.env.Q ? '&' + process.env.Q : ''), { waitUntil: 'load' });
try { await page.waitForFunction(() => window.__LUMEN || document.getElementById('booterr').textContent, null, { timeout: 90000 }); } catch (e) { logs.push('TIMEOUT boot'); }
const shot = async name => { await page.evaluate(() => window.__LUMEN && window.__LUMEN.render()); await page.screenshot({ path: `/tmp/shots/${name}.jpg`, type: 'jpeg', quality: 80 }); };
const mod = await import('./scn_' + scenario + '.mjs');
try { await mod.default(page, shot, logs); } catch (e) { logs.push('SCENARIO: ' + (e.stack || e.message).slice(0, 800)); }
console.log(logs.slice(0, 40).join('\n') || 'aucune erreur console');
await browser.close();
