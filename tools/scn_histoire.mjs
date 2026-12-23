// Histoire : tente à énigme et invincibilité, interrupteur du drone, grappin (une île à la fois, près du bord, recharge),
// et les six missions qui alternent d'un archipel au suivant, chacune menée jusqu'à sa prime.
export default async (page, shot, logs) => {
  const ev = (f, a) => page.evaluate(f, a); let bad = 0;
  const out = (k, v) => console.log(k, JSON.stringify(v)); const ok = (name, cond, detail) => { if (!cond) bad++; console.log((cond ? 'ok    ' : 'ECHEC ') + name + (detail !== undefined ? ' ' + JSON.stringify(detail) : '')); };
  await ev(() => { const L = window.__LUMEN, g = L.game; L.play(true); L.step(1 / 60, 30);
    window.tp = (x, y, z) => { L.player.teleport({ x, y, z }); L.player.pos.set(x, y, z); L.step(1 / 60, 12); };
    window.press = n => { L.input.edge(n); L.step(1 / 60, 2); };
    window.aimAt = c => { const p = L.player, dx = c.x - p.pos.x, dy = c.y - p.pos.y - 1.62, dz = c.z - p.pos.z; p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(dy, Math.hypot(dx, dz)); };
    window.goSpot = (kind, mid) => { const sp = g.spots.find(s => s.kind === kind && (!mid || s.mid === mid)); if (!sp) return null; window.tp(sp.pos.x + 2.3, sp.pos.y + 0.05, sp.pos.z + 0.4); window.aimAt({ x: sp.pos.x, y: sp.pos.y + 1.2, z: sp.pos.z }); L.step(1 / 60, 4); return document.getElementById('prompt').textContent; };
    window.toWorld = (n, seed) => { const S = L.save.data; S.world = n; S.seed = seed; S.defi = null; S.boss = {}; S.phare = false; L.ensureWorld(L.specOf(S)); g.resync(); window.tp(0, 0.05, 15); return { cle: L.world.spec.key, mission: L.world.spec.defi, objectif: document.getElementById('objective').textContent.split('\n').pop(), lieux: g.spots.map(s => s.kind + (s.mid ? ':' + s.mid : '')).join(' ') }; };
  });
  const closeModal = async () => { await page.waitForTimeout(250); await ev(() => { const L = window.__LUMEN; L.step(1 / 60, 150); if (L.ui.modal) L.ui.closeModal(); }); await page.waitForTimeout(250); await ev(() => window.__LUMEN.step(1 / 60, 6)); };
  // ---------- Tente ----------
  const pr = await ev(() => window.goSpot('tente')); await ev(() => { window.press('interact'); window.__LUMEN.step(1 / 60, 40); }); await page.waitForTimeout(250);
  const t1 = await ev(() => { const L = window.__LUMEN, g = L.game; return { modal: L.ui.modal, tente: document.getElementById('stele').classList.contains('tente'), titre: document.getElementById('st-title').textContent, question: g.riddle && g.riddle.q, choix: g.riddle && g.riddle.choices, bonne: g.riddle && g.riddle.choices && g.riddle.choices[g.riddle.ok] }; });
  out('tente', { invite: pr, ...t1 }); ok('entrée sous la tente : énigme ouverte', t1.modal === 'stele' && t1.tente && !!t1.question);
  await ev(() => window.__LUMEN.render()); await shot('h1_tente');
  await ev(() => { const L = window.__LUMEN, g = L.game; g.answer(g.riddle.ok); L.step(1 / 60, 20); }); await closeModal();
  const t2 = await ev(() => { const L = window.__LUMEN, g = L.game, S = L.save.data; S.bag = [8, 0, 0, 0, 0]; S.shield = 2; g.syncHud(); const r = g.hurt(1, 0); L.step(1 / 60, 3); return { inv: Math.round(g.invT), fx: document.getElementById('fx') ? document.getElementById('fx').textContent : '', touche: r, sac: g.bagCount(), bouclier: S.shield, invite: window.goSpot('tente'), etat: L.state }; });
  ok('bonne réponse : 60 secondes d\u2019invincibilité, un coup ne retire rien', t2.inv >= 55 && t2.touche === false && t2.sac === 8 && t2.bouclier === 2 && /Invincible/.test(t2.fx), t2);
  ok('tente refermée pour trois minutes', /de nouveau dans 1[78]\d s/.test(t2.invite || ''), t2.invite);
  const t3 = await ev(() => { const L = window.__LUMEN, g = L.game; L.step(1 / 30, 1830); const r = g.hurt(1, 0); return { inv: g.invT, touche: r, annonces: document.getElementById('toasts').textContent.slice(-60) }; });
  ok('invincibilité terminée après 60 secondes', t3.inv === 0 && t3.touche === true, t3);
  await ev(() => { const L = window.__LUMEN, g = L.game; g.hurtT = 0; g.spots.find(s => s.kind === 'tente').lock = 0; window.goSpot('tente'); window.press('interact'); L.step(1 / 60, 40); }); await page.waitForTimeout(250);
  await ev(() => { const L = window.__LUMEN, g = L.game; g.answer((g.riddle.ok + 1) % 4); L.step(1 / 60, 20); }); await closeModal();
  const t4 = await ev(() => { const g = window.__LUMEN.game; return { inv: g.invT, invite: window.goSpot('tente'), modal: window.__LUMEN.ui.modal }; });
  ok('mauvaise réponse : pas d\u2019invincibilité, tente fermée 45 secondes', t4.inv === 0 && /de nouveau dans 4\d s/.test(t4.invite || ''), t4);
  // ---------- Drone ----------
  const d1 = await ev(() => { const L = window.__LUMEN, g = L.game, S = L.save.data; S.gad.drone = 1; g.resync(); window.tp(0, 0.05, 15); L.step(1 / 60, 20); const a = { visible: g.drone.g.visible, aimant: g.magnetR(), puce: document.getElementById('g-drone').textContent };
    window.press('drone'); L.step(1 / 60, 20); const b = { coupe: S.droneOff, visible: g.drone.g.visible, aimant: g.magnetR(), puce: document.getElementById('g-drone').textContent, annonce: document.getElementById('toasts').textContent.slice(-48) };
    window.press('drone'); L.step(1 / 60, 20); return { a, b, c: { coupe: S.droneOff, visible: g.drone.g.visible, aimant: g.magnetR() } }; });
  ok('drone coupé puis remis d\u2019une touche', d1.a.visible && !d1.b.visible && d1.b.coupe === 1 && d1.b.aimant < d1.a.aimant && d1.c.visible && !d1.c.coupe, d1);
  // ---------- Grappin ----------
  const g1 = await ev(() => { const L = window.__LUMEN, g = L.game, S = L.save.data, W = L.world; S.gad.grappin = 1; g.resync(); window.tp(0, 0.05, 15); L.step(1 / 60, 20);
    const anc = W.grabs.map(x => ({ de: x.a, vers: x.b, portee: +g.grabReach(x).toFixed(1), centre: +Math.hypot(x.pos.x - W.byId(x.a).x, x.pos.y - W.byId(x.a).y, x.pos.z - W.byId(x.a).z).toFixed(1) }));
    const H = W.byId('H'), gA = W.grabs.find(x => x.a === 'H'); window.aimAt(gA.pos); L.step(1 / 60, 3); const centre = !!g.grabTarget(true);
    // au bord qui regarde l'ancre
    const a = Math.atan2(gA.pos.z - H.z, gA.pos.x - H.x), r = H.rad(a) - 1.5; window.tp(H.x + Math.cos(a) * r, 0.05, H.z + Math.sin(a) * r); window.aimAt(gA.pos); L.step(1 / 60, 3);
    const bord = g.grabTarget(true), puce = document.getElementById('g-grap-to').textContent; const other = W.grabs.find(x => x.a !== 'H'); window.aimAt(other.pos); L.step(1 / 60, 3); const autre = g.grabTarget(false);
    window.aimAt(gA.pos); L.step(1 / 60, 2); window.press('grap'); let n = 0; while (n < 400 && g.zip) { L.step(1 / 60, 1); n++; } L.step(1 / 60, 30);
    const sur = g.safe && g.safe.id, cd = +g.grapCd.toFixed(1); window.press('grap'); const refus = document.getElementById('toasts').textContent.slice(-40), enVol = !!g.zip;
    return { ancres: anc, depuisLeCentre: centre, auBord: bord && bord.b, puce, ancreDUneAutreIle: autre && autre.b, arriveSur: sur, recharge: cd, refus, reparti: enVol }; });
  out('grappin', g1);
  ok('grappin : hors de portée du centre de l\u2019île, à portée au bord', !g1.depuisLeCentre && !!g1.auBord, [g1.depuisLeCentre, g1.auBord]);
  ok('grappin : une île à la fois, puis recharge', g1.arriveSur === g1.auBord && !g1.ancreDUneAutreIle && g1.recharge > 6 && !g1.reparti && /encore/.test(g1.refus), { sur: g1.arriveSur, recharge: g1.recharge, refus: g1.refus });
  // ---------- Missions ----------
  const m = {};
  // Archipel 2 : sceaux.
  m.sceaux = await ev(() => { const L = window.__LUMEN, g = L.game, S = L.save.data; const w = window.toWorld(2, 4242), f0 = S.flux; const pr = []; for (const sp of g.spots.filter(s => s.kind === 'sceau')) { pr.push(window.goSpot('sceau', sp.mid)); window.press('interact'); L.step(1 / 60, 20); }
    return { ...w, invites: pr[0], n: S.defi.n, fait: S.defi.done, prime: S.flux - f0, apres: document.getElementById('objective').textContent.split('\n').pop() }; });
  ok('archipel 2, sceaux : réveillés un à un, prime versée', m.sceaux.mission === 'sceaux' && m.sceaux.fait && m.sceaux.prime > 0, m.sceaux);
  await ev(() => { const L = window.__LUMEN; window.goSpot('sceau'); L.player.pitch = -0.25; L.step(1 / 60, 10); L.render(); }); await shot('h2_sceau');
  // Archipel 3 : Gardiens.
  m.gardiens = await ev(() => { const L = window.__LUMEN, g = L.game, S = L.save.data; const w = window.toWorld(3, 4243), f0 = S.flux; let prime = 0; for (const id of ['C', 'F', 'I']) { const b = g.bosses.list.find(x => x.id === id); const f1 = S.flux; g.bosses.die(b); L.step(1 / 60, 30); }
    return { ...w, n: S.defi.n, fait: S.defi.done, gain: S.flux - f0 }; });
  ok('archipel 3, Gardiens : trois vaincus, mission réussie', m.gardiens.mission === 'gardiens' && m.gardiens.fait && m.gardiens.n === 3, m.gardiens);
  // Archipel 4 : bornes à énigme.
  m.bornes = await ev(() => window.toWorld(4, 4244));
  for (let i = 0; i < 3; i++) { const r = await ev(i => { const L = window.__LUMEN, g = L.game, sp = g.spots.filter(s => s.kind === 'borne')[i]; if (!sp) return null; const pr = window.goSpot('borne', sp.mid); window.press('interact'); L.step(1 / 60, 6); return pr; }, i); if (!r) break; await page.waitForTimeout(250);
    if (i === 0) { m.bornes.invite = r; m.bornes.question = await ev(() => window.__LUMEN.game.riddle && window.__LUMEN.game.riddle.q); }
    await ev(() => { const L = window.__LUMEN, g = L.game; if (g.riddle) g.answer(g.riddle.ok); L.step(1 / 60, 20); }); await closeModal(); }
  Object.assign(m.bornes, await ev(() => { const S = window.__LUMEN.save.data; return { n: S.defi.n, fait: S.defi.done }; }));
  ok('archipel 4, bornes : trois énigmes résolues, mission réussie', m.bornes.mission === 'bornes' && m.bornes.fait, m.bornes);
  // Archipel 5 : cœurs de Flux.
  m.coeurs = await ev(() => { const L = window.__LUMEN, g = L.game, S = L.save.data; const w = window.toWorld(5, 4245); const cs = g.crystals.filter(c => c.type === 'coeur' && !c.boss && c.alive); for (const c of cs.slice(0, 3)) { g.shatter(c); L.step(1 / 60, 10); }
    return { ...w, coeurs: cs.length, n: S.defi.n, fait: S.defi.done }; });
  ok('archipel 5, cœurs : trois brisés, mission réussie', m.coeurs.mission === 'coeurs' && m.coeurs.fait, m.coeurs);
  // Archipel 6 : sablier. Un premier essai laissé filer, un second réussi.
  m.eclair = await ev(() => { const L = window.__LUMEN, g = L.game, S = L.save.data; const w = window.toWorld(6, 4246); const pr = window.goSpot('sablier'); window.press('interact'); L.step(1 / 60, 10); const T = g.trial && g.trial.sec, obj = document.getElementById('objective').textContent;
    L.step(1 / 30, (T + 2) * 30); const rate = { epreuve: !!g.trial, fait: S.defi.done, annonce: document.getElementById('toasts').textContent.slice(-70) };
    g.spots.find(s => s.kind === 'sablier').lock = 0; window.goSpot('sablier'); window.press('interact'); L.step(1 / 60, 10); const to = L.world.byId(g.trial.to); window.tp(to.x + 2, to.y + 2, to.z + 2); L.step(1 / 60, 60);
    return { ...w, invite: pr, secondes: T, objectif2: obj, rate, n: S.defi.n, fait: S.defi.done, epreuve: !!g.trial }; });
  ok('archipel 6, sablier : essai manqué sans prime, puis réussi', m.eclair.mission === 'eclair' && !m.eclair.rate.fait && !m.eclair.rate.epreuve && m.eclair.fait && !m.eclair.epreuve, m.eclair);
  // Archipel 7 : retour à la première mission ; deux archipels voisins n'ont jamais la même.
  const suite = await ev(() => { const L = window.__LUMEN; return [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => L.worldSpec(n, 99 + n).defi); });
  ok('missions : jamais deux fois de suite la même', suite.every((k, i) => i === 0 || k !== suite[i - 1]), suite);
  console.log(bad ? bad + ' contrôle(s) en échec' : 'tous les contrôles passent');
};
