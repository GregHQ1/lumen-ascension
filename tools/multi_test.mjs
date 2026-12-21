// Multijoueur, deux joueurs dans deux pages du même navigateur.
// Par défaut la liaison passe par BroadcastChannel (`?local`). RELAIS=ws://127.0.0.1:8124 : vraie poignée de main (relais Nostr
// local, voir tools/relais_local.mjs) puis liaison WebRTC directe entre les deux pages.
// VIEUX=1 : les deux pages sont privées des fonctions JavaScript apparues après Chrome 74 (voir vieux_retire.mjs).
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import { retire } from './vieux_retire.mjs';
const relais = process.env.RELAIS || '', q = relais ? '&relais=' + encodeURIComponent(relais) : '&local';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }); const logs = [];
const mk = async (name, extra = '') => { const p = await ctx.newPage(); if (process.env.VIEUX) await p.addInitScript(retire); p.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) logs.push(name + ' ' + m.text().slice(0, 300)); }); p.on('pageerror', e => logs.push(name + ' PAGEERROR ' + (e.stack || e.message).slice(0, 500)));
  await p.goto('http://127.0.0.1:8123/dist/index.html?test' + q + extra, { waitUntil: 'load' }); await p.waitForFunction(() => window.__LUMEN, null, { timeout: 90000 }); return p; };
const out = (k, v) => console.log(k, JSON.stringify(v));
const shot = async (p, name) => { await p.evaluate(() => window.__LUMEN.render()); await p.screenshot({ path: `/tmp/shots/${name}.jpg`, type: 'jpeg', quality: 80 }); };
// Le jeu n'avance que quand on le lui demande ; les messages, eux, voyagent en temps réel.
const run = async (pages, ms, cond) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { for (const p of pages) await p.evaluate(() => window.__LUMEN.step(1 / 60, 6)); await pages[0].waitForTimeout(60); if (cond && await cond()) return true; } return !cond; };
const st = p => p.evaluate(() => { const L = window.__LUMEN, M = L.multi.M; return { mode: M.mode, manche: M.round, graine: M.seed, joueurs: Array.from(M.players.values()).map(x => x.name + ':' + x.st + ':' + x.pts + (x.fin !== null ? ':' + x.fin : '')).join(' '), monde: L.world.spec.key, etat: L.state, moi: L.multi.me.name + ':' + L.multi.me.pts, fin: M.fin, statut: document.getElementById('lb-status').textContent }; });
try {
  const A = await mk('A');
  await A.evaluate(() => { const L = window.__LUMEN; L.play(true); L.save.data.flux = 777; L.save.data.tool = 3; L.save.write(); }); await A.waitForTimeout(300);
  const solo = await A.evaluate(() => { const L = window.__LUMEN; L.toTitle(); return localStorage.getItem('lumen-ascension.sauvegarde.v1').length; }); await A.waitForTimeout(300);
  out('contrôle des signatures', await A.evaluate(() => window.__LUMEN.multi.selfTest()));
  await A.click('#b-multi'); await A.fill('#lb-name', 'Ada'); await A.click('#lb-create'); await A.waitForSelector('#lb-room:not(.hidden)', { timeout: 15000 });
  const code = await A.textContent('#lb-shown'); out('salon', { code, lien: await A.textContent('#lb-link') });
  const B = await mk('B', '&salon=' + code);
  out('B, écran à l\u2019ouverture', await B.evaluate(() => ({ ecran: window.__LUMEN.ui.current, code: document.getElementById('lb-code').value })));
  await B.fill('#lb-name', 'Bob<script>'); await B.click('#lb-go'); await B.waitForSelector('#lb-room:not(.hidden)', { timeout: 15000 });
  const linked = await run([A, B], 40000, async () => (await st(A)).joueurs.includes('Bob') && (await st(B)).joueurs.includes('Ada'));
  out('reliés', linked); out('A', await st(A)); out('B', await st(B)); out('liste A', await A.textContent('#lb-list'));
  await shot(A, 'm1_salon');
  // Manche 1.
  await A.evaluate(() => { window.__LUMEN.multi.M.delay = 1500; }); await A.click('#lb-start');
  await run([A, B], 1200); out('décompte A', { ...(await st(A)), fige: await A.evaluate(() => window.__LUMEN.multi.frozen()), texte: await A.textContent('#count') }); out('décompte B', await st(B));
  await shot(B, 'm2_decompte');
  await run([A, B], 6000, async () => (await st(A)).mode === 'race' && (await st(B)).mode === 'race');
  // B court devant A : A doit voir son avatar de dos, avec son nom.
  await B.evaluate(() => { const L = window.__LUMEN, sp = L.world.anchors.spawn; L.player.teleport({ x: sp.x, y: 0.05, z: sp.z - 5 }); L.player.pos.set(sp.x, 0.05, sp.z - 5); L.player.yaw = 0; L.input.keys.add('KeyW'); });
  await A.evaluate(() => { const L = window.__LUMEN, sp = L.world.anchors.spawn; L.player.teleport({ x: sp.x + 0.8, y: 0.05, z: sp.z - 3.5 }); L.player.pos.set(sp.x + 0.8, 0.05, sp.z - 3.5); L.player.yaw = 0.12; L.player.pitch = -0.1; });
  await run([A, B], 450);
  out('A voit B', await A.evaluate(() => { const L = window.__LUMEN, p = Array.from(L.multi.M.players.values())[0]; return { a: !!p.av, visible: p.av && p.av.group.visible, pos: [p.x, p.y, p.z].map(v => +v.toFixed(1)), cible: [p.tx, p.ty, p.tz].map(v => +v.toFixed(1)), vitesse: +p.sp.toFixed(1), course: p.av && +p.av.w.toFixed(2), nom: p.label && p.label.textContent, moi: L.player.pos.toArray().map(v => +v.toFixed(1)), hud: document.getElementById('race').textContent, sauvegardeVerrouillee: !!L.save.locked, outil: L.save.data.tool, objectif: document.getElementById('objective').textContent }; }));
  await shot(A, 'm3_avatar');
  if (process.env.COURT) throw new Error('arrêt demandé après la capture de l\u2019avatar');
  await B.evaluate(() => window.__LUMEN.input.keys.delete('KeyW'));
  // B atteint le Phare, puis A.
  const land = p => p.evaluate(() => { const L = window.__LUMEN, isl = L.world.byId('S'); L.player.teleport({ x: isl.x + 6, y: isl.y + 2, z: isl.z + 3 }); L.player.pos.set(isl.x + 6, isl.y + 2, isl.z + 3); });
  await land(B); await run([A, B], 1500);
  out('B arrivé', await st(B)); out('A après l\u2019arrivée de B', { ...(await st(A)), toasts: await A.textContent('#toasts'), finDans: await A.evaluate(() => Math.round((window.__LUMEN.multi.M.endAt - performance.now()) / 1000)) });
  await land(A); await run([A, B], 6000, async () => (await st(A)).mode === 'results' && (await st(B)).mode === 'results');
  out('classement A', { ...(await st(A)), liste: await A.textContent('#rs-list'), note: await A.textContent('#rs-note'), modal: await A.evaluate(() => window.__LUMEN.ui.modal) });
  out('classement B', { ...(await st(B)), liste: await B.textContent('#rs-list') });
  await shot(A, 'm4_classement');
  await A.click('#rs-back'); await B.click('#rs-back'); await run([A, B], 600);
  out('retour A', { ...(await st(A)), ecran: await A.evaluate(() => window.__LUMEN.ui.current), solo: await A.evaluate(() => { const L = window.__LUMEN, S = L.save.data; return { flux: S.flux, outil: S.tool, verrou: !!L.save.locked, enregistre: localStorage.getItem('lumen-ascension.sauvegarde.v1').length }; }), avant: solo, liste: await A.textContent('#lb-list') });
  // Manche 2, lancée par B ; A abandonne, B termine seul et marque quand même.
  await B.evaluate(() => { window.__LUMEN.multi.M.delay = 600; }); await B.click('#lb-start');
  await run([A, B], 6000, async () => (await st(A)).mode === 'race' && (await st(B)).mode === 'race');
  out('manche 2', { A: await st(A), B: await st(B) });
  await A.evaluate(() => window.__LUMEN.multi.abandon()); await run([A, B], 500); await land(B);
  await run([A, B], 6000, async () => (await st(B)).mode === 'results');
  out('manche 2, B', { ...(await st(B)), liste: await B.textContent('#rs-list') }); out('manche 2, A', { ...(await st(A)), bouton: await A.textContent('#lb-start') });
  // B ferme sa page : A le voit partir.
  await B.close(); await run([A], 8000, async () => !(await st(A)).joueurs);
  out('après le départ de B', await st(A));
  await A.click('#lb-leave'); out('salon quitté', { ...(await st(A)), ecran: await A.evaluate(() => window.__LUMEN.ui.current) });
} catch (e) { logs.push('SCENARIO ' + (e.stack || e.message).slice(0, 900)); }
console.log(logs.slice(0, 30).join('\n') || 'aucune erreur console');
await browser.close();
