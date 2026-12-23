// Histoire à plusieurs : deux joueurs dans deux pages du même navigateur, Ada lance (hôte), Bob rejoint (invité).
// Par défaut la liaison passe par BroadcastChannel (`?local`). RELAIS=ws://127.0.0.1:8124 : relais local puis liaison WebRTC.
// VIEUX=1 : les deux pages sont privées des fonctions JavaScript apparues après Chrome 74 (voir vieux_retire.mjs).
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import { retire } from './vieux_retire.mjs';
const relais = process.env.RELAIS || '', q = relais ? '&relais=' + encodeURIComponent(relais) : '&local';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
const logs = []; let bad = 0;
// Un contexte par joueur : chacun a sa propre sauvegarde, comme sur deux machines. (BroadcastChannel ne traverse pas les contextes :
// en liaison locale les deux pages partagent donc un contexte, et la sauvegarde de Bob est rangée sous une autre clef.)
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const mk = async (name, extra = '') => { const p = await ctx.newPage(); if (process.env.VIEUX) await p.addInitScript(retire); p.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) logs.push(name + ' ' + m.text().slice(0, 300)); }); p.on('pageerror', e => logs.push(name + ' PAGEERROR ' + (e.stack || e.message).slice(0, 500)));
  await p.goto('http://127.0.0.1:8123/dist/index.html?test' + q + extra, { waitUntil: 'load' }); await p.waitForFunction(() => window.__LUMEN, null, { timeout: 90000 });
  await p.evaluate(() => { const L = window.__LUMEN, g = L.game;
    window.tp = (x, y, z) => { L.player.teleport({ x, y, z }); L.player.pos.set(x, y, z); L.step(1 / 60, 12); };
    window.aimAt = c => { const p = L.player, dx = c.x - p.pos.x, dy = c.y - p.pos.y - 1.62, dz = c.z - p.pos.z; p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(dy, Math.hypot(dx, dz)); };
    window.use = () => { L.input.edge('interact'); L.step(1 / 60, 2); };
    window.goPed = (k, id) => { const p = g.pedestals.find(q => q.kind === k && q.id === id), b = L.world.anchors.beacon, dx = b.x - p.pos.x, dz = b.z - p.pos.z, d = Math.hypot(dx, dz); window.tp(p.pos.x + dx / d * 2.4, 0.05, p.pos.z + dz / d * 2.4); window.aimAt({ x: p.pos.x, y: 1.4, z: p.pos.z }); L.step(1 / 60, 3); return document.getElementById('prompt').textContent; };
    window.goSell = () => { window.tp(0, 0.05, 2.2); window.aimAt({ x: 0, y: 1.2, z: -3 }); L.step(1 / 60, 3); return document.getElementById('prompt').textContent; }; });
  return p; };
const out = (k, v) => console.log(k, JSON.stringify(v));
const ok = (name, cond, detail) => { if (!cond) bad++; console.log((cond ? 'ok    ' : 'ECHEC ') + name + (detail !== undefined ? ' ' + JSON.stringify(detail) : '')); };
const shot = async (p, name) => { await p.evaluate(() => window.__LUMEN.render()); await p.screenshot({ path: `/tmp/shots/${name}.jpg`, type: 'jpeg', quality: 80 }); };
// Le jeu n'avance que quand on le lui demande ; les messages, eux, voyagent en temps réel.
const run = async (pages, ms, cond) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { for (const p of pages) await p.evaluate(() => window.__LUMEN.step(1 / 60, 6)); await pages[0].waitForTimeout(60); if (cond && await cond()) return true; } return !cond; };
const st = p => p.evaluate(() => { const L = window.__LUMEN, M = L.multi.M, S = L.save.data, g = L.game; return { mode: M.mode, hote: !!(M.coop && M.coop.isHost), etat: L.state, monde: L.world.spec.key, flux: Math.round(S.flux), vendu: Math.round(S.sold), palier: S.level, outil: S.tool, up: JSON.stringify(S.up), gad: JSON.stringify(S.gad), phare: !!S.phare, boss: Object.keys(S.boss).join(''), dons: Object.keys(S.perk).join(','), defi: S.defi ? S.defi.n + (S.defi.done ? '!' : '') : '', bouclier: g.shieldN(), boost: Math.round(S.boost.afflux || 0), sac: g.bagCount(), verrou: !!L.save.locked, equipe: g.coop ? g.coop.count() : 0, attente: g.pend.length, joueurs: Array.from(M.players.values()).map(x => x.name + ':' + x.st).join(' ') }; });
const both = async (A, B, f, ms = 5000) => run([A, B], ms, async () => f(await st(A), await st(B)));
try {
  // Deux parties solo différentes. Bob range la sienne sous une autre clef pour la retrouver à la fin.
  const A = await mk('A');
  await A.evaluate(() => { const L = window.__LUMEN; L.play(true); L.save.data.flux = 500; L.save.write(); L.toTitle(); }); await A.waitForTimeout(200);
  await A.click('#b-multi'); await A.fill('#lb-name', 'Ada'); await A.click('#lb-create'); await A.waitForSelector('#lb-room:not(.hidden)', { timeout: 15000 });
  const code = await A.textContent('#lb-shown');
  const B = await mk('B', '&salon=' + code);
  await B.evaluate(() => { const L = window.__LUMEN, S = L.save.fresh(); S.flux = 42; S.tool = 2; S.sold = 60; S.bag = [5, 0, 0, 0, 0]; L.save.data = S; window.soloB = S; });
  await B.fill('#lb-name', 'Bob'); await B.click('#lb-go'); await B.waitForSelector('#lb-room:not(.hidden)', { timeout: 15000 });
  ok('reliés', await run([A, B], 40000, async () => (await st(A)).joueurs.includes('Bob') && (await st(B)).joueurs.includes('Ada')));
  out('bouton', { A: await A.textContent('#lb-coop'), B: await B.textContent('#lb-coop') });
  await shot(A, 'c0_salon');
  // 1. Ada lance l'histoire : Bob est emmené, sur la partie d'Ada.
  await A.click('#lb-coop');
  ok('entrée des deux joueurs', await both(A, B, (a, b) => a.mode === 'coop' && b.mode === 'coop' && b.etat === 'play'), { A: await st(A), B: await st(B) });
  { const a = await st(A), b = await st(B); ok('Ada est l\u2019hôte, Bob l\u2019invité', a.hote && !b.hote); ok('Bob voit le Flux d\u2019Ada', b.flux === 500 && b.outil === 1, [b.flux, b.outil]); ok('sauvegarde de Bob verrouillée, celle d\u2019Ada non', b.verrou && !a.verrou); ok('équipe de 2 chez les deux', a.equipe === 2 && b.equipe === 2, [a.equipe, b.equipe]); }
  out('affichage B', await B.evaluate(() => ({ etiquette: document.getElementById('wtag').textContent, equipe: document.getElementById('race').textContent, classe: document.body.className })));
  // 2. Avatars : Ada voit Bob.
  await B.evaluate(() => { const L = window.__LUMEN, sp = L.world.anchors.spawn; window.tp(sp.x, 0.05, sp.z - 5); L.player.yaw = 0; });
  await A.evaluate(() => { const L = window.__LUMEN, sp = L.world.anchors.spawn; window.tp(sp.x + 0.8, 0.05, sp.z - 1.5); L.player.yaw = 0.12; L.player.pitch = -0.1; });
  await run([A, B], 700);
  { const v = await A.evaluate(() => { const L = window.__LUMEN, p = Array.from(L.multi.M.players.values())[0]; return { visible: !!(p.av && p.av.group.visible), pos: [p.x, p.y, p.z].map(v => +v.toFixed(1)), nom: p.label && p.label.textContent }; }); ok('Ada voit l\u2019avatar de Bob', v.visible && /Bob/.test(v.nom || ''), v); }
  await shot(A, 'c1_avatar');
  // 3. Bob vend 10 éclats pâles : le Flux commun monte chez les deux.
  out('vente de Bob', await B.evaluate(() => { const L = window.__LUMEN; L.save.data.bag = [10, 0, 0, 0, 0]; L.game.syncHud(); const pr = window.goSell(); window.use(); return pr; }));
  ok('vente créditée chez l\u2019hôte et chez l\u2019invité', await both(A, B, (a, b) => a.flux === 510 && b.flux === 510 && b.attente === 0 && a.vendu === 10 && b.vendu === 10, 9000), { A: (await st(A)).flux, B: (await st(B)).flux, attente: (await st(B)).attente });
  // 4. Bob achète l'Arclame (40) : payée sur le Flux commun, tout le monde l'a.
  out('achat de Bob', await B.evaluate(() => { const pr = window.goPed('tool', 2); window.use(); return pr; }));
  ok('Arclame pour le groupe', await both(A, B, (a, b) => a.outil === 2 && b.outil === 2 && a.flux === 470 && b.flux === 470), { A: await st(A), B: await st(B) });
  out('annonces', { A: (await A.textContent('#toasts')).slice(-90), B: (await B.textContent('#toasts')).slice(-90) });
  // 5. Bob achète un Sac (30) puis l'Afflux (25) : l'amélioration est commune, le boost est à lui.
  await B.evaluate(() => { window.goPed('up', 'sac'); window.use(); }); await both(A, B, (a, b) => a.flux === 440 && b.flux === 440);
  await B.evaluate(() => { window.goPed('boost', 'afflux'); window.use(); });
  ok('Sac commun, Afflux pour Bob seul', await both(A, B, (a, b) => a.flux === 415 && b.flux === 415 && b.boost > 170 && a.boost === 0 && /"sac":1/.test(a.up) && /"sac":1/.test(b.up)), { A: await st(A), B: await st(B) });
  // 6. Achat refusé : Bob demande la Grande Arclame sans que le Flux suffise (demande forcée, hors des contrôles de son écran).
  await B.evaluate(() => window.__LUMEN.game.coop.send({ t: 'buy', k: 'tool', id: 3 })); await run([A, B], 600);
  ok('achat refusé par l\u2019hôte', (await st(A)).outil === 2 && /refusé/.test(await B.textContent('#toasts')), (await B.textContent('#toasts')).slice(-60));
  // 7. Vente invraisemblable (hors du jeu normal) : ignorée par l'hôte, l'affichage de Bob revient au compte commun.
  await B.evaluate(() => { const g = window.__LUMEN.game; g.pend.push({ q: ++g.sellSeq, value: 5e9 }); g.coop.send({ t: 'sell', v: 5e9, q: g.sellSeq }); g.coopFlux(); }); await run([A, B], 1500);
  ok('vente invraisemblable ignorée', (await st(A)).flux === 415 && (await st(B)).flux === 415, [(await st(A)).flux, (await st(B)).flux]);
  // 8. Palier de la Balise : Bob vend de quoi passer 100 ◈ vendus.
  await B.evaluate(() => { const L = window.__LUMEN; L.save.data.bag = [0, 0, 0, 2, 0]; L.save.data.bonus = 0; L.save.data.boost.afflux = 0; L.game.syncHud(); window.goSell(); window.use(); });
  ok('palier 1 chez les deux', await both(A, B, (a, b) => a.palier === 1 && b.palier === 1 && a.flux === 535 && b.flux === 535, 9000), { A: await st(A), B: await st(B) });
  // 9. Bouclier : chacun le sien.
  // La stèle ouvre une fenêtre : la souris est rendue, et la page l'apprend un instant plus tard. On laisse donc passer ce délai avant de répondre, comme un joueur.
  await B.evaluate(() => { const L = window.__LUMEN; window.goPed('stele'); window.use(); L.step(1 / 60, 3); }); await B.waitForTimeout(200);
  await B.evaluate(() => { const L = window.__LUMEN, g = L.game; g.answer(g.riddle.ok); L.step(1 / 60, 150); }); await B.waitForTimeout(200);
  await B.evaluate(() => { const L = window.__LUMEN; if (L.ui.modal) L.ui.closeModal(); }); await B.waitForTimeout(200); await run([A, B], 400);
  ok('bouclier de Bob, pas d\u2019Ada', (await st(B)).bouclier === 3 && (await st(A)).bouclier === 0, [(await st(A)).bouclier, (await st(B)).bouclier]);
  // 10. Sentinelle commune : un coup de Bob (invité) baisse ses points de vie chez Ada (hôte), un coup d'Ada se voit chez Bob,
  // elle tombe chez les deux et ne compte qu'une fois pour la mission.
  const foe = p => p.evaluate(() => { const L = window.__LUMEN, s = L.game.sentinels.list[0]; return { pv: +s.e.hp.toFixed(2), max: s.e.def.hp, etat: s.state, debout: s.e.alive, vaincues: L.save.data.stats.foes || 0, x: +s.pos.x.toFixed(1), z: +s.pos.z.toFixed(1), anim: s.fig.name }; });
  const f1 = await foe(A);
  await B.evaluate(() => { const L = window.__LUMEN, g = L.game, s = g.sentinels.list[0]; window.tp(s.home.x + 5, s.home.y + 0.05, s.home.z); g.dmg(s.e, 2); });
  await run([A, B], 2500, async () => (await foe(A)).pv <= f1.pv - 2 + 1e-6);
  { const a = await foe(A); ok('coup de Bob compté chez Ada', Math.abs(a.pv - (f1.pv - 2)) < 0.01, { avant: f1.pv, A: a.pv }); }
  await A.evaluate(() => { const g = window.__LUMEN.game, s = g.sentinels.list[0]; g.dmg(s.e, 1); });
  await run([A, B], 2500, async () => (await foe(B)).pv <= f1.pv - 3 + 0.05);
  { const a = await foe(A), b = await foe(B); ok('coup d\u2019Ada vu chez Bob, sentinelle au même endroit chez les deux', Math.abs(b.pv - (f1.pv - 3)) < 0.05 && Math.hypot(a.x - b.x, a.z - b.z) < 2.5, { A: a, B: b }); }
  await B.evaluate(() => { const g = window.__LUMEN.game, s = g.sentinels.list[0]; g.dmg(s.e, s.e.hp + 1); });
  await run([A, B], 4000, async () => (await foe(A)).etat === 'dead' && (await foe(B)).etat === 'dead');
  { const a = await foe(A), b = await foe(B); ok('sentinelle tombée chez les deux, comptée une fois', a.etat === 'dead' && b.etat === 'dead' && a.vaincues === 1 && await both(A, B, (x, y) => x.defi === '1' && y.defi === '1'), { A: a, B: b, defi: [(await st(A)).defi, (await st(B)).defi] }); }
  await B.evaluate(() => { window.tp(0, 0.05, 15); });
  // 11. Gardien commun : Bob brise les éclats et le cœur, l'hôte tient les phases ; le Gardien tombe chez les deux, don et prime une seule fois.
  const gar = p => p.evaluate(() => { const b = window.__LUMEN.game.bosses.list.find(x => x.id === 'C'); return b ? { etat: b.state, cycle: b.cycle, eclats: b.nodes.filter(e => e.alive).length, coeur: b.coreE.alive } : { etat: 'dead' }; });
  await B.evaluate(() => { const L = window.__LUMEN, b = L.game.bosses.list.find(x => x.id === 'C'); window.tp(b.c.x + 6, b.c.y + 0.05, b.c.z + 6); });
  await run([A, B], 3000, async () => (await gar(A)).etat === 'fight' && (await gar(B)).etat === 'fight');
  const g0 = { A: await gar(A), B: await gar(B) }; ok('Gardien réveillé par Bob chez les deux', g0.A.etat === 'fight' && g0.B.etat === 'fight', g0);
  const phases = [];
  for (let k = 0; k < 14 && (await gar(A)).etat !== 'dead'; k++) {
    await B.evaluate(() => { const L = window.__LUMEN, g = L.game, b = g.bosses.list.find(x => x.id === 'C'); if (!b || b.state === 'dead') return; g.hurtT = 9; if (b.state === 'open' && b.coreE.alive) g.dmg(b.coreE, b.coreE.hp + 1); else for (const e of b.nodes) if (e.alive) g.dmg(e, e.hp + 1); });
    await run([A, B], 900); const a = await gar(A), b = await gar(B); phases.push(a.etat[0] + a.cycle + '/' + b.etat[0] + b.cycle);
  }
  await run([A, B], 2500, async () => (await gar(B)).etat === 'dead');
  out('phases du Gardien (hôte/invité)', phases.join(' '));
  ok('Gardien tombé chez les deux, don commun, prime versée une fois', await both(A, B, (a, b) => a.boss === 'C' && b.boss === 'C' && a.dons === 'reson' && b.dons === 'reson' && a.flux === 635 && b.flux === 635), { A: await st(A), B: await st(B) });
  ok('chez Ada, le Gardien n\u2019est plus debout', (await gar(A)).etat === 'dead' && (await gar(B)).etat === 'dead');
  await B.evaluate(() => { window.__LUMEN.game.hurtT = 0; window.tp(0, 0.05, 15); });
  await shot(B, 'c2_invite');
  // 12. Phare : le Verrou est tenu pour vaincu chez l'hôte, le Flux commun suffit, Bob le rallume.
  await A.evaluate(() => { const L = window.__LUMEN, S = L.save.data; S.flux = 50000; S.boss.S = 1; L.game.bosses.load(); L.game.refreshShop(); L.multi.sync(); });
  await both(A, B, (a, b) => b.flux === 50000 && /S/.test(b.boss));
  out('Phare, Bob', await B.evaluate(() => { const L = window.__LUMEN, isl = L.world.byId('S'); L.game.bosses.load(); window.tp(isl.x + 5, isl.y + 0.05, isl.z + 1); window.aimAt({ x: isl.x, y: isl.y + 1.6, z: isl.z }); L.step(1 / 60, 3); const pr = document.getElementById('prompt').textContent; window.use(); return pr; }));
  ok('Phare rallumé pour le groupe', await both(A, B, (a, b) => a.phare && b.phare && a.flux === 10000 && b.flux === 10000), { A: await st(A), B: await st(B) });
  out('Phare, annonces', { A: (await A.textContent('#toasts')).slice(-70), cineA: await A.evaluate(() => window.__LUMEN.game.cine > 0), cineB: await B.evaluate(() => window.__LUMEN.game.cine > 0) });
  // 13. Passage : Bob le demande, l'hôte part, Bob suit sur le même archipel.
  await run([A, B], 9000, async () => !(await B.evaluate(() => window.__LUMEN.game.cine > 0)));
  for (const p of [A, B]) { await p.waitForTimeout(150); if (await p.evaluate(() => window.__LUMEN.ui.modal === 'ending')) await p.click('#b-econt'); await p.waitForTimeout(150); await p.evaluate(() => { const L = window.__LUMEN; if (L.state === 'pause') L.resume(); }); }
  out('Passage, Bob', await B.evaluate(() => { const L = window.__LUMEN, g = L.game; window.tp(g.gate.pos.x + 2, g.gate.pos.y + 0.05, g.gate.pos.z + 1); window.aimAt({ x: g.gate.pos.x, y: g.gate.pos.y + 1.6, z: g.gate.pos.z }); L.step(1 / 60, 3); const pr = document.getElementById('prompt').textContent; window.use(); return pr; }));
  ok('même archipel II chez les deux', await both(A, B, (a, b) => a.monde === b.monde && a.monde.startsWith('2:') && !a.phare && !b.phare && b.boss === '' && b.bouclier === 0, 12000), { A: await st(A), B: await st(B) });
  out('archipel II', await B.evaluate(() => { const L = window.__LUMEN; return { nom: L.world.spec.name, loi: L.world.spec.law, pos: L.player.pos.toArray().map(v => +v.toFixed(1)), flux: L.save.data.flux, outil: L.save.data.tool, gardiens: L.game.bosses.list.length, sentinelles: L.game.sentinels.list.length }; }));
  await run([A, B], 1500); await shot(B, 'c3_archipel2');
  // 14. Bob quitte l'histoire (pause, retour au titre) : il retrouve sa partie solo, Ada continue seule.
  await B.evaluate(() => window.__LUMEN.multi.abandon()); await run([A, B], 800);
  { const b = await st(B), a = await st(A); ok('Bob retrouve sa partie solo', b.mode === 'lobby' && b.flux === 42 && b.outil === 2 && b.vendu === 60 && b.sac === 5 && !b.verrou && b.monde === '1', b); ok('Ada continue, équipe de 1', a.mode === 'coop' && a.equipe === 1 && a.etat === 'play', a); }
  out('salon de Bob', { bouton: await B.textContent('#lb-coop'), liste: await B.textContent('#lb-list') });
  // 15. Bob rejoint en cours de route.
  await B.click('#lb-coop');
  ok('Bob rejoint l\u2019histoire en cours', await both(A, B, (a, b) => b.mode === 'coop' && b.etat === 'play' && b.monde === a.monde && b.flux === a.flux && a.equipe === 2, 9000), { A: await st(A), B: await st(B) });
  // 16. L'hôte passe en pause : il sert encore les demandes (vente de Bob).
  await A.evaluate(() => window.__LUMEN.pause()); const f0 = (await st(A)).flux;
  await B.evaluate(() => { const L = window.__LUMEN; L.save.data.bag = [4, 0, 0, 0, 0]; L.game.syncHud(); window.goSell(); window.use(); });
  ok('hôte en pause, vente de Bob créditée', await both(A, B, (a, b) => a.flux > f0 && b.flux === a.flux && b.attente === 0, 9000), { avant: f0, A: (await st(A)).flux, B: (await st(B)).flux });
  await A.evaluate(() => window.__LUMEN.resume());
  // 17. Ada met fin à l'histoire : sa partie est enregistrée avec ce que le groupe a gagné, Bob revient au salon avec sa partie solo.
  const fin = (await st(A)).flux; await A.evaluate(() => window.__LUMEN.multi.abandon()); await run([A, B], 1200);
  { const a = await st(A), b = await st(B), saved = await A.evaluate(() => { const d = JSON.parse(localStorage.getItem('lumen-ascension.sauvegarde.v1')); return { flux: Math.round(d.flux), monde: d.world, outil: d.tool, dons: Object.keys(d.perk).join(',') }; });
    ok('Ada au salon, partie enregistrée', a.mode === 'lobby' && a.etat === 'title' && saved.flux === fin && saved.monde === 2 && saved.outil === 2 && saved.dons === 'reson', saved);
    ok('Bob renvoyé au salon avec sa partie solo', b.mode === 'lobby' && b.flux === 42 && b.outil === 2 && !b.verrou, { ...b, statut: await B.textContent('#lb-status') }); }
  // 18. Bob lance à son tour (sa partie solo devient celle du groupe), puis ferme sa page : Ada revient au salon.
  await B.evaluate(() => { const L = window.__LUMEN; L.save.locked = false; L.save.data = window.soloB; L.save.write(); }); await B.click('#lb-coop');
  ok('rôles inversés', await both(A, B, (a, b) => b.mode === 'coop' && b.hote && a.mode === 'coop' && !a.hote && a.flux === 42 && a.outil === 2 && a.verrou, 9000), { A: await st(A), B: await st(B) });
  await B.close(); await run([A], 9000, async () => (await st(A)).mode === 'lobby');
  { const a = await st(A); ok('hôte parti : Ada au salon, sa partie retrouvée', a.mode === 'lobby' && a.flux === fin && !a.verrou && a.joueurs === '', { ...a, statut: await A.textContent('#lb-status') }); }
} catch (e) { bad++; console.log('ERREUR ' + (e.stack || e.message).slice(0, 700)); }
console.log(logs.slice(0, 20).join('\n') || 'aucune erreur console'); console.log(bad ? bad + ' contrôle(s) en échec' : 'tous les contrôles passent');
await browser.close();
