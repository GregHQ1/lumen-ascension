// Nouveautés sur écran tactile tenu à l'horizontale : boutons des gadgets, énigme de la Stèle, bouclier, boosts, histoire à plusieurs.
// MOBILE=1 Q=local node tools/t1.mjs tactile   (VUE=800x399 pour la fenêtre de la Kidicom)
export default async (page, shot, logs) => {
  const out = (k, v) => console.log(k, JSON.stringify(v));
  let bad = 0; const ok = (k, c, v) => { if (!c) bad++; console.log((c ? 'ok    ' : 'ECHEC ') + k + (v !== undefined ? ' ' + JSON.stringify(v) : '')); };
  const vue = (process.env.VUE || '').split('x').map(Number); if (vue.length === 2 && vue[0] > 0) { await page.setViewportSize({ width: vue[0], height: vue[1] }); await page.waitForTimeout(300); }
  const tag = vue[0] > 0 ? vue[0] : 'mob';
  const rects = ids => page.evaluate(ids => { const o = {}; for (const id of ids) { const el = document.getElementById(id); if (!el || getComputedStyle(el).display === 'none' || el.classList.contains('hidden') || !el.getClientRects().length) { o[id] = null; continue; } const r = el.getBoundingClientRect(); o[id] = [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; } o._ = [innerWidth, innerHeight]; return o; }, ids);
  const clash = r => { const k = Object.keys(r).filter(x => x !== '_' && r[x]), res = []; for (let i = 0; i < k.length; i++) { const a = r[k[i]]; if (a[0] < -1 || a[1] < -1 || a[2] > r._[0] + 1 || a[3] > r._[1] + 1) res.push(k[i] + ' hors écran'); for (let j = i + 1; j < k.length; j++) { const b = r[k[j]]; if (a[0] < b[2] - 1 && b[0] < a[2] - 1 && a[1] < b[3] - 1 && b[1] < a[3] - 1) res.push(k[i] + ' × ' + k[j]); } } return res; };
  await page.tap('#b-new'); await page.waitForTimeout(300);
  await page.evaluate(() => { const L = window.__LUMEN, S = L.save.data, g = L.game; S.level = 3; S.flux = 5000; S.up.dash = 1; S.gad.onde = 1; S.gad.grappin = 1; S.gad.drone = 1; g.applyUpgrades(); g.refreshShop(); g.boost('afflux'); g.boost('ardeur'); S.shield = { w: 1, n: 2 }; g.syncHud(); L.step(1 / 60, 30);
    window.tp = (x, y, z) => { L.player.teleport({ x, y, z }); L.player.pos.set(x, y, z); L.step(1 / 60, 12); };
    window.aimAt = c => { const p = L.player, dx = c.x - p.pos.x, dy = c.y - p.pos.y - 1.62, dz = c.z - p.pos.z; p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(dy, Math.hypot(dx, dz)); }; });
  // 1. Boutons : tous visibles, dans l'écran, sans chevauchement, assez grands pour un doigt.
  const B = await rects(['t-jump', 't-fire', 't-dash', 't-onde', 't-grap', 't-drone', 't-pause', 'tl', 'tc', 'tr', 'objective']);
  ok('boutons et cartes sans chevauchement', clash(B).length === 0, clash(B)); out('boutons', B);
  ok('boutons des gadgets présents, 44 px au moins', ['t-onde', 't-grap', 't-dash', 't-drone'].every(k => B[k] && B[k][2] - B[k][0] >= 44 && B[k][3] - B[k][1] >= 44), [B['t-onde'], B['t-grap'], B['t-drone']]);
  out('affichage', await page.evaluate(() => ({ boosts: document.getElementById('fx').textContent, bouclier: document.querySelectorAll('#shield i.on').length + ' sur ' + document.querySelectorAll('#shield i').length, pucesClavier: getComputedStyle(document.getElementById('gads')).display, objectif: document.getElementById('objective').textContent.replace(/\n/g, ' | ') })));
  await shot('t_' + tag + '_1_jeu');
  // 2. Onde de choc au doigt.
  await page.tap('#t-onde'); await page.evaluate(() => window.__LUMEN.step(1 / 60, 6));
  ok('onde de choc déclenchée au toucher', await page.evaluate(() => window.__LUMEN.game.ondeCd > 0), await page.evaluate(() => ({ recharge: +window.__LUMEN.game.ondeCd.toFixed(1), classe: document.getElementById('t-onde').className })));
  // 3. Grappin au doigt : depuis le bord de l'îlot de départ, vers la première ancre.
  const gr = await page.evaluate(() => { const L = window.__LUMEN, W = L.world, a = W.grabs[0], A = W.byId(a.a), Bi = W.byId(a.b), ang = Math.atan2(Bi.z - A.z, Bi.x - A.x), r = A.radAt(ang) - 1.2; window.tp(A.x + Math.cos(ang) * r, A.y + 0.1, A.z + Math.sin(ang) * r); window.aimAt(a.pos); L.step(1 / 60, 4); return { de: a.a, vers: a.b, cible: !!L.game.grabTarget() }; });
  await shot('t_' + tag + '_2_ancre'); await page.tap('#t-grap');
  const land = await page.evaluate(() => { const L = window.__LUMEN, g = L.game, p = L.player; L.step(1 / 60, 2); const parti = !!g.zip; let n = 0; while (n < 500 && !(p.grounded && n > 20) && g.rescue <= 0) { L.step(1 / 60, 1); n++; } return { parti, images: n, sur: p.ground && (p.ground.id || 'plateforme'), chute: g.rescue > 0 }; });
  ok('grappin au toucher : traction puis pose sur l’île visée', gr.cible && land.parti && land.sur === gr.vers && !land.chute, { ...gr, ...land });
  // 3b. Grappin au doigt, dos tourné à l'ancre : au toucher, la visée n'est pas demandée. Loin du bord, il refuse.
  const gr2 = await page.evaluate(() => { const L = window.__LUMEN, g = L.game, W = L.world, a = W.grabs[0], A = W.byId(a.a), Bi = W.byId(a.b), ang = Math.atan2(Bi.z - A.z, Bi.x - A.x), r = A.radAt(ang) - 1.2; g.zip = null; g.grapCd = 0; window.tp(A.x, A.y + 0.1, A.z + 6); L.step(1 / 60, 20); const loin = { pret: document.getElementById('t-grap').classList.contains('ready'), cible: !!g.grabTarget(true) };
    window.tp(A.x + Math.cos(ang) * r, A.y + 0.1, A.z + Math.sin(ang) * r); window.aimAt(a.pos); L.player.yaw += Math.PI; L.player.pitch = 0; L.step(1 / 60, 20); return { loin, pret: document.getElementById('t-grap').classList.contains('ready'), viseeFine: !!g.grabTarget(false) }; });
  await page.tap('#t-grap'); const gr3 = await page.evaluate(() => { const L = window.__LUMEN, g = L.game; L.step(1 / 60, 2); const parti = !!g.zip; let n = 0; while (n < 500 && g.zip) { L.step(1 / 60, 1); n++; } L.step(1 / 60, 30); return { parti, sur: g.safe && g.safe.id }; });
  ok('grappin au toucher sans viser : bouton allumé au bord, éteint au centre, départ dos tourné', !gr2.loin.pret && !gr2.loin.cible && gr2.pret && !gr2.viseeFine && gr3.parti && gr3.sur === gr.vers, { ...gr2, ...gr3 });
  // 3c. Drone : coupé puis remis d'un toucher.
  await page.tap('#t-drone'); const dr1 = await page.evaluate(() => { const L = window.__LUMEN; L.step(1 / 60, 6); return { coupe: L.save.data.droneOff, visible: L.game.drone.g.visible, texte: document.getElementById('t-drone').textContent }; });
  await page.tap('#t-drone'); const dr2 = await page.evaluate(() => { const L = window.__LUMEN; L.step(1 / 60, 6); return { coupe: L.save.data.droneOff, visible: L.game.drone.g.visible, texte: document.getElementById('t-drone').textContent }; });
  ok('drone coupé puis remis au toucher', dr1.coupe === 1 && !dr1.visible && /coupé/.test(dr1.texte) && !dr2.coupe && dr2.visible, [dr1, dr2]);
  // 4. Stèle : la fenêtre tient dans l'écran, les quatre réponses se touchent au doigt.
  await page.evaluate(() => { const L = window.__LUMEN, g = L.game, S = L.save.data; S.shield = null; g.syncHud(); const p = g.pedestals.find(q => q.kind === 'stele'), b = L.world.anchors.beacon, dx = b.x - p.pos.x, dz = b.z - p.pos.z, d = Math.hypot(dx, dz); window.tp(p.pos.x + dx / d * 2.4, 0.05, p.pos.z + dz / d * 2.4); window.aimAt({ x: p.pos.x, y: 1.4, z: p.pos.z }); L.step(1 / 60, 3); });
  const pr = await rects(['prompt']); await page.touchscreen.tap((pr.prompt[0] + pr.prompt[2]) / 2, (pr.prompt[1] + pr.prompt[3]) / 2); await page.evaluate(() => window.__LUMEN.step(1 / 60, 3)); await page.waitForTimeout(250);
  const st = await page.evaluate(() => { const p = document.querySelector('#stele .panel'), r = p.getBoundingClientRect(), bs = Array.from(document.querySelectorAll('#st-choices button')).map(b => { const q = b.getBoundingClientRect(); return [Math.round(q.left), Math.round(q.top), Math.round(q.width), Math.round(q.height)]; }); return { ouverte: window.__LUMEN.ui.modal, ecran: [innerWidth, innerHeight], panneau: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)], defile: p.scrollHeight > p.clientHeight + 1, question: document.getElementById('st-q').textContent, reponses: bs }; });
  ok('stèle ouverte au toucher de l’invite', st.ouverte === 'stele', { invite: pr.prompt });
  ok('fenêtre de l’énigme dans l’écran', st.panneau[1] >= -1 && st.panneau[3] <= st.ecran[1] + 1 && st.panneau[0] >= -1 && st.panneau[2] <= st.ecran[0] + 1, st);
  ok('réponses : 4 boutons de 40 px de haut au moins, tous dans l’écran', st.reponses.length === 4 && st.reponses.every(b => b[3] >= 40 && b[1] >= 0 && b[1] + b[3] <= st.ecran[1] + 1), st.reponses);
  await shot('t_' + tag + '_3_enigme');
  // Mauvaise réponse au doigt, « Autre énigme », puis la bonne.
  const wrong = await page.evaluate(() => { const g = window.__LUMEN.game; return (g.riddle.ok + 1) % 4; }); await page.tap(`#st-choices button:nth-child(${wrong + 1})`); await page.waitForTimeout(150); await page.evaluate(() => window.__LUMEN.step(1 / 60, 6));
  const w = await page.evaluate(() => ({ msg: document.getElementById('st-msg').textContent, suite: !document.getElementById('st-next').classList.contains('hidden'), bouclier: window.__LUMEN.game.shieldN() })); const nx = await rects(['st-next', 'st-close']);
  ok('mauvaise réponse : explication et « Autre énigme » dans l’écran', w.suite && w.bouclier === 0 && nx['st-next'] && nx['st-next'][3] <= nx._[1] + 1, { ...w, bouton: nx['st-next'] }); await shot('t_' + tag + '_4_explication');
  await page.tap('#st-next'); await page.waitForTimeout(150); const right = await page.evaluate(() => window.__LUMEN.game.riddle.ok); await page.tap(`#st-choices button:nth-child(${right + 1})`); await page.waitForTimeout(150);
  await page.evaluate(() => window.__LUMEN.step(1 / 60, 200)); await page.waitForTimeout(250); await page.evaluate(() => { const L = window.__LUMEN; if (L.ui.modal) L.ui.closeModal(); }); await page.waitForTimeout(250);
  const sh = await page.evaluate(() => { const L = window.__LUMEN; if (L.state === 'pause') L.resume(); L.step(1 / 60, 5); return { bouclier: L.game.shieldN(), pips: document.querySelectorAll('#shield i.on').length, modal: L.ui.modal, etat: L.state }; });
  ok('bonne réponse : bouclier de 3 charges', sh.bouclier === 3 && sh.pips === 3 && !sh.modal, sh);
  // 5. Histoire à plusieurs : bouton du salon, puis affichage en jeu.
  await page.evaluate(() => window.__LUMEN.pause()); await page.waitForTimeout(150); await page.tap('#b-quit'); await page.waitForTimeout(300); await page.tap('#b-multi'); await page.waitForTimeout(250);
  await page.fill('#lb-name', 'Élodie-Marie9'); await page.tap('#lb-create'); await page.waitForSelector('#lb-room:not(.hidden)', { timeout: 15000 }); await page.waitForTimeout(250);
  const lb = await page.evaluate(() => { const p = document.querySelector('#lobby .panel'), b = document.getElementById('lb-coop'), s = document.getElementById('lb-start'); b.scrollIntoView({ block: 'nearest' }); const r = b.getBoundingClientRect(), q = s.getBoundingClientRect(); return { ecran: [innerWidth, innerHeight], coop: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)], course: [Math.round(q.left), Math.round(q.top), Math.round(q.right), Math.round(q.bottom)], texte: b.textContent, defile: p.scrollHeight > p.clientHeight + 1 }; });
  ok('salon : bouton « Jouer l’histoire ensemble » atteignable, dans la largeur', lb.coop[0] >= 0 && lb.coop[2] <= lb.ecran[0] + 1 && lb.coop[1] >= 0 && lb.coop[3] <= lb.ecran[1] + 1 && lb.coop[3] - lb.coop[1] >= 38, lb); await shot('t_' + tag + '_5_salon');
  await page.tap('#lb-coop'); await page.waitForTimeout(300); await page.evaluate(() => window.__LUMEN.step(1 / 60, 90)); await page.waitForTimeout(1200); await page.evaluate(() => window.__LUMEN.step(1 / 60, 90));
  const H = await rects(['tl', 'race', 'tc', 'tr', 'objective', 't-jump', 't-fire', 't-dash', 't-onde', 't-grap', 't-drone', 't-pause', 'stick']);
  const co = await page.evaluate(() => { const L = window.__LUMEN; return { mode: L.multi.M.mode, etat: L.state, etiquette: document.getElementById('wtag').textContent, equipe: document.getElementById('race').textContent, flux: Math.round(L.save.data.flux), outil: L.save.data.tool }; });
  ok('histoire lancée seul depuis le salon, sur la partie en cours', co.mode === 'coop' && co.etat === 'play' && co.flux === 5000, co);
  ok('en histoire : rien ne se chevauche ni ne sort de l’écran', clash(H).length === 0, { defauts: clash(H), H }); await shot('t_' + tag + '_6_histoire');
  console.log(bad ? bad + ' contrôle(s) en échec' : 'tous les contrôles passent');
};
