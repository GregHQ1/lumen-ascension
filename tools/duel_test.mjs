// Duel (deathmatch), deux joueurs dans deux pages du même navigateur. Mêmes options que multi_test.mjs (RELAIS=, VIEUX=1).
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
  let bad = 0; const ok = (name, cond, detail) => { if (!cond) bad++; console.log((cond ? 'ok    ' : 'ECHEC ') + name + (detail !== undefined ? ' ' + JSON.stringify(detail) : '')); };
  const du = p => p.evaluate(() => { const L = window.__LUMEN, M = L.multi.M, D = M.duel, o = Array.from(M.players.values())[0]; return { mode: M.mode, genre: M.kind, vie: D ? D.life : null, hors: D ? +D.out.toFixed(1) : null, abri: D ? D.safeT > 0 : null, autre: o ? o.life : null, note: o && o.label ? o.label.textContent : '', carte: document.getElementById('lvlname').textContent + ' ' + document.getElementById('lvltxt').textContent, steles: L.game.spots.filter(s => s.kind === 'duel').length, pos: L.player.pos.toArray().map(v => +v.toFixed(1)), geste: o ? o.gN : 0, modal: L.ui.modal }; });
  // Lancement du duel par A.
  out('bouton', await A.textContent('#lb-duel'));
  await A.evaluate(() => { const M = window.__LUMEN.multi.M; M.delay = 900; M.duelDur = 300; }); await A.click('#lb-duel');
  await run([A, B], 9000, async () => (await du(A)).mode === 'race' && (await du(B)).mode === 'race');
  const a0 = await du(A), b0 = await du(B); out('départ A', a0); out('départ B', b0);
  ok('duel lancé chez les deux, 100 points de vie chacun', a0.genre === 'duel' && b0.genre === 'duel' && a0.vie === 100 && b0.vie === 100, [a0.vie, b0.vie]);
  ok('stèles de duel posées, les mêmes chez les deux', a0.steles >= 4 && a0.steles === b0.steles, [a0.steles, b0.steles]);
  ok('joueurs écartés au départ', Math.hypot(a0.pos[0] - b0.pos[0], a0.pos[2] - b0.pos[2]) > 2, [a0.pos, b0.pos]);
  await shot(A, 'd1_depart');
  // A se place à deux mètres de B et frappe : la vie de B baisse chez B, puis chez A.
  const near = async (P, Q) => { const q = await Q.evaluate(() => window.__LUMEN.player.pos.toArray()); await P.evaluate(q => { const L = window.__LUMEN; L.player.teleport({ x: q[0] + 1.9, y: q[1] + 0.05, z: q[2] }); L.player.pos.set(q[0] + 1.9, q[1] + 0.05, q[2]); }, q); };
  const strike = (P, n) => P.evaluate(n => { const L = window.__LUMEN, p = L.player, o = Array.from(L.multi.M.players.values())[0], c = o.ent ? o.ent.center : null; if (!c) return 'pas de cible'; for (let i = 0; i < n; i++) { const dx = c.x - p.pos.x, dy = c.y - p.pos.y - 1.62, dz = c.z - p.pos.z; p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(dy, Math.hypot(dx, dz)); L.input.fire = true; L.step(1 / 60, 1); } L.input.fire = false; return { cible: L.game.target && L.game.target.pvp ? 'joueur' : L.game.target ? L.game.target.type : null, d: +Math.hypot(c.x - p.pos.x, c.z - p.pos.z).toFixed(1), vivant: o.ent.alive }; }, n);
  await run([A, B], 3600); // les trois secondes d'abri du départ, s'il y en a
  await near(A, B); await run([A, B], 500); const g0 = (await du(B)).geste;
  out('frappe de A', await strike(A, 40)); await run([A, B], 1200, async () => (await du(B)).vie < 100);
  const a1 = await du(A), b1 = await du(B);
  ok('le coup de A retire 12 points de vie à B', b1.vie === 88, { B: b1.vie });
  await run([A, B], 800, async () => (await du(A)).autre === 88);
  ok('A lit la vie de B (88) sur son avatar', (await du(A)).autre === 88 && /88/.test((await du(A)).note), { vu: (await du(A)).autre, note: (await du(A)).note });
  ok('B a vu le geste de A', (await du(B)).geste !== g0, { avant: g0, apres: (await du(B)).geste });
  ok('vie affichée chez B', /88/.test(b1.carte), b1.carte);
  await shot(B, 'd2_touche');
  // B s'éloigne vers une stèle : protégé pendant l'énigme, soigné par une bonne réponse.
  const pr = await B.evaluate(() => { const L = window.__LUMEN, g = L.game, sp = g.spots.find(s => s.kind === 'duel'), p = L.player; p.teleport({ x: sp.pos.x + 2.2, y: sp.pos.y + 0.05, z: sp.pos.z }); p.pos.set(sp.pos.x + 2.2, sp.pos.y + 0.05, sp.pos.z); const dx = sp.pos.x - p.pos.x, dz = sp.pos.z - p.pos.z; p.yaw = Math.atan2(-dx, -dz); p.pitch = -0.1; L.step(1 / 60, 6); const t = document.getElementById('prompt').textContent; L.input.edge('interact'); L.step(1 / 60, 3); return t; });
  await B.waitForTimeout(250); await run([A, B], 400);
  const b2 = await du(B); out('stèle', { invite: pr, modal: b2.modal, titre: await B.textContent('#st-title'), aide: await B.textContent('#st-hint').catch(() => '') });
  ok('énigme ouverte à la stèle', b2.modal === 'stele', b2.modal);
  await shot(B, 'd3_enigme');
  await near(A, B); await run([A, B], 400); out('frappe pendant l\u2019énigme', await strike(A, 40)); await run([A, B], 900);
  ok('aucun coup pendant l\u2019énigme', (await du(B)).vie === 88, (await du(B)).vie);
  await B.evaluate(() => { const L = window.__LUMEN, g = L.game; g.answer(g.riddle.ok); L.step(1 / 60, 20); }); await B.waitForTimeout(250);
  await B.evaluate(() => { const L = window.__LUMEN; L.step(1 / 60, 150); if (L.ui.modal) L.ui.closeModal(); }); await B.waitForTimeout(250); await run([A, B], 500);
  const b3 = await du(B); ok('bonne réponse : +20 points de vie', b3.vie === 108 && !b3.modal, { vie: b3.vie, modal: b3.modal, etat: await B.evaluate(() => window.__LUMEN.state) });
  // Mauvaise réponse de A à une autre stèle : -5.
  await A.evaluate(() => { const L = window.__LUMEN, g = L.game, sp = g.spots.filter(s => s.kind === 'duel')[1], p = L.player; p.teleport({ x: sp.pos.x + 2.2, y: sp.pos.y + 0.05, z: sp.pos.z }); p.pos.set(sp.pos.x + 2.2, sp.pos.y + 0.05, sp.pos.z); const dx = sp.pos.x - p.pos.x, dz = sp.pos.z - p.pos.z; p.yaw = Math.atan2(-dx, -dz); p.pitch = -0.1; L.step(1 / 60, 6); L.input.edge('interact'); L.step(1 / 60, 3); });
  await A.waitForTimeout(250); await A.evaluate(() => { const L = window.__LUMEN, g = L.game; if (g.riddle) g.answer((g.riddle.ok + 1) % 4); L.step(1 / 60, 20); }); await A.waitForTimeout(250);
  await A.evaluate(() => { const L = window.__LUMEN; L.step(1 / 60, 150); if (L.ui.modal) L.ui.closeModal(); }); await A.waitForTimeout(250); await run([A, B], 500);
  ok('mauvaise réponse : −5 points de vie', (await du(A)).vie === 95, (await du(A)).vie);
  // Chute de A : −15.
  await A.evaluate(() => { const L = window.__LUMEN; L.player.teleport({ x: 300, y: 4, z: 300 }); L.player.pos.set(300, 4, 300); });
  await run([A, B], 6000, async () => (await du(A)).vie === 80 && (await A.evaluate(() => window.__LUMEN.game.rescue)) === 0);
  ok('chute : −15 points de vie', (await du(A)).vie === 80, (await du(A)).vie);
  // Hors jeu : B n'a plus que 10 points de vie, A le frappe.
  await B.evaluate(() => { const M = window.__LUMEN.multi.M; M.duel.life = 10; window.__LUMEN.game.life.v = 10; M.duel.safeT = 0; });
  await run([A, B], 1500); await near(A, B); await run([A, B], 400); out('frappe finale', await strike(A, 50));
  await run([A, B], 2500, async () => (await du(B)).hors > 0);
  const b4 = await du(B); ok('B hors jeu', b4.vie === 0 && b4.hors > 0, b4);
  await run([A, B], 1500, async () => (await du(A)).vie === 100);
  ok('A gagne 20 points de vie pour avoir mis B hors jeu', (await du(A)).vie === 100, { vie: (await du(A)).vie, annonces: await A.textContent('#toasts') });
  await shot(A, 'd4_hors_jeu');
  await run([A, B], 9000, async () => (await du(B)).hors === 0 && (await du(B)).vie === 30);
  const b5 = await du(B); ok('B revient au départ avec 30 points de vie, à l\u2019abri', b5.vie === 30 && b5.abri === true, b5);
  // Fin du temps : classement par points de vie.
  await A.evaluate(() => { window.__LUMEN.multi.M.t0 -= 400000; }); await B.evaluate(() => { window.__LUMEN.multi.M.t0 -= 400000; });
  await run([A, B], 9000, async () => (await st(A)).mode === 'results' && (await st(B)).mode === 'results');
  out('classement A', { ...(await st(A)), titre: await A.textContent('#rs-title'), liste: await A.textContent('#rs-list'), note: await A.textContent('#rs-note') });
  out('classement B', { ...(await st(B)), liste: await B.textContent('#rs-list') });
  ok('A premier (100), B second (30), points 10 et 6', /^Ada:10/.test((await st(A)).moi) && /^Bob.*:6/.test((await st(B)).moi), [(await st(A)).moi, (await st(B)).moi]);
  await shot(A, 'd5_classement');
  await A.click('#rs-back'); await B.click('#rs-back'); await run([A, B], 700);
  const fa = await st(A); ok('retour au salon, partie solo rendue', fa.mode === 'lobby' && fa.etat === 'title' && await A.evaluate(() => { const L = window.__LUMEN; return L.save.data.flux === 777 && !L.save.locked && L.game.life === null && L.game.spots.filter(s => s.kind === 'duel').length === 0; }), fa);
  console.log(bad ? bad + ' contrôle(s) en échec' : 'tous les contrôles passent');
} catch (e) { logs.push('SCENARIO ' + (e.stack || e.message).slice(0, 900)); }
console.log(logs.slice(0, 30).join('\n') || 'aucune erreur console');
await browser.close();
