// Téléphone : commandes tactiles réelles (événements du navigateur), mise en page, pause, tenue verticale.
export default async (page, shot, logs) => {
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(p => ({ x: p.x, y: p.y, id: p.id, radiusX: 8, radiusY: 8, force: 1 })) });
  const step = n => page.evaluate(n => window.__LUMEN.step(1 / 60, n), n);
  const info = () => page.evaluate(() => { const L = window.__LUMEN, p = L.player; return { state: L.state, touch: document.body.classList.contains('touch'), layer: getComputedStyle(document.getElementById('touch')).display, x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2), yaw: +p.yaw.toFixed(3), pitch: +p.pitch.toFixed(3), speed: +p.speed.toFixed(2), fire: L.input.fire, ax: [+L.input.axisX.toFixed(2), +L.input.axisY.toFixed(2)], sprint: L.input.touchSprint, grounded: p.grounded }; });
  console.log('départ', JSON.stringify(await page.evaluate(() => ({ touch: document.body.classList.contains('touch'), opts: window.__LUMEN.save.opts, canvas: [document.getElementById('c').width, document.getElementById('c').height], coarse: matchMedia('(pointer:coarse)').matches }))));
  await page.waitForTimeout(800); await shot('mob1_titre');
  const fit = await page.evaluate(() => { const r = document.querySelector('#title .col').getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), h: innerHeight }; }); console.log('titre tient dans l\'écran', JSON.stringify(fit));
  await page.tap('#b-new'); await step(40); console.log('nouvelle partie', JSON.stringify(await info())); await shot('mob2_jeu');
  // Manette : pousser vers l'avant à fond (course), 1 s.
  const a = await info();
  await touch('touchStart', [{ x: 120, y: 290, id: 1 }]); await touch('touchMove', [{ x: 120, y: 250, id: 1 }]); await step(30); const b = await info();
  await touch('touchMove', [{ x: 120, y: 200, id: 1 }]); await step(60); const c = await info(); await shot('mob3_marche');
  console.log('manette', JSON.stringify({ demi: b.ax, vitesseDemi: b.speed, fond: c.ax, vitesseFond: c.speed, course: c.sprint, avance: +Math.hypot(c.x - a.x, c.z - a.z).toFixed(2) }));
  // Regard au second doigt pendant que le premier reste posé.
  await touch('touchStart', [{ x: 120, y: 200, id: 1 }, { x: 560, y: 180, id: 2 }]); await touch('touchMove', [{ x: 120, y: 200, id: 1 }, { x: 640, y: 150, id: 2 }]); await step(3); const d = await info();
  console.log('regard', JSON.stringify({ dyaw: +(d.yaw - c.yaw).toFixed(3), dpitch: +(d.pitch - c.pitch).toFixed(3), encoreEnMarche: d.speed > 5 }));
  await touch('touchEnd', [{ x: 120, y: 200, id: 1 }]); await touch('touchEnd', []); await step(30); const e = await info(); console.log('relâché', JSON.stringify({ ax: e.ax, speed: e.speed }));
  // Saut, puis Récolter maintenu avec visée du même doigt.
  const jr = await page.evaluate(() => { const r = document.getElementById('t-jump').getBoundingClientRect(), f = document.getElementById('t-fire').getBoundingClientRect(), p = document.getElementById('t-pause').getBoundingClientRect(); const c = r => ({ x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), w: Math.round(r.width) }); return { jump: c(r), fire: c(f), pause: c(p), dash: getComputedStyle(document.getElementById('t-dash')).display }; });
  console.log('boutons', JSON.stringify(jr));
  await touch('touchStart', [{ ...jr.jump, id: 3 }]); await step(12); const j = await info(); await touch('touchEnd', []); await step(60); console.log('saut', JSON.stringify({ y: j.y, enLair: !j.grounded }));
  await touch('touchStart', [{ ...jr.fire, id: 4 }]); await step(5); const f1 = await info(); await touch('touchMove', [{ x: jr.fire.x - 40, y: jr.fire.y, id: 4 }]); await step(20); const f2 = await info(); await shot('mob4_recolte'); await touch('touchEnd', []); await step(3); const f3 = await info();
  console.log('récolter', JSON.stringify({ maintenu: f1.fire, viseEnMemeTemps: +(f2.yaw - f1.yaw).toFixed(3), relache: f3.fire }));
  // Invite tactile : se placer près de la Balise avec un éclat, toucher l'invite.
  await page.evaluate(() => { const L = window.__LUMEN; L.save.data.bag[0] = 5; L.player.teleport(L.game.beaconPos.clone().add(new L.THREE.Vector3(0, 0.05, 4)), 0); L.player.pitch = 0; }); await step(30);
  const pr = await page.evaluate(() => { const p = document.getElementById('prompt'), r = p.getBoundingClientRect(); return { on: p.classList.contains('on'), txt: p.textContent, kbd: p.querySelector('kbd') ? getComputedStyle(p.querySelector('kbd')).display : '', x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; });
  await shot('mob5_invite'); await touch('touchStart', [{ x: pr.x, y: pr.y, id: 5 }]); await touch('touchEnd', []); await step(240);
  console.log('invite', JSON.stringify(pr), 'après toucher : flux', await page.evaluate(() => window.__LUMEN.save.data.flux), 'sac', await page.evaluate(() => window.__LUMEN.save.data.bag[0]));
  // Ruée visible une fois achetée.
  await page.evaluate(() => { const L = window.__LUMEN; L.save.data.up.dash = 1; L.game.resync(); }); await step(3); console.log('bouton ruée', await page.evaluate(() => getComputedStyle(document.getElementById('t-dash')).display)); await shot('mob6_ruee');
  // Pause au doigt, options à la taille d'un téléphone.
  await touch('touchStart', [{ ...jr.pause, id: 6 }]); await touch('touchEnd', []); await step(2); console.log('pause', JSON.stringify(await info())); await page.waitForTimeout(300); await shot('mob7_pause');
  await page.tap('#b-popt'); await page.waitForTimeout(300); await shot('mob8_options');
  console.log('options défilables', JSON.stringify(await page.evaluate(() => { const p = document.querySelector('#options .panel'); return { h: p.clientHeight, contenu: p.scrollHeight, ecran: innerHeight }; })));
  await page.tap('#b-oback'); await page.tap('#b-resume'); await step(5); console.log('reprise', (await info()).state);
  // Téléphone redressé : message et pause.
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(400); await step(2);
  console.log('vertical', JSON.stringify(await page.evaluate(() => ({ state: window.__LUMEN.state, message: getComputedStyle(document.getElementById('rotate')).display })))); await shot('mob9_vertical');
  await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(300);
};
