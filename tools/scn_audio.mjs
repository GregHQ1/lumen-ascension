export default async (page, shot, logs) => {
  const rms = () => page.evaluate(() => { const a = window.__an, buf = new Float32Array(a.fftSize); a.getFloatTimeDomainData(buf); let s = 0, pk = 0; for (const v of buf) { s += v * v; pk = Math.max(pk, Math.abs(v)); } return [Math.sqrt(s / buf.length), pk]; });
  await page.evaluate(() => { const L = window.__LUMEN, a = L.audio; L.play(true); window.__an = a.ctx.createAnalyser(); window.__an.fftSize = 8192; a.master.connect(window.__an); });
  console.log('contexte audio :', await page.evaluate(() => window.__LUMEN.audio.ctx.state));
  const vals = [];
  for (let i = 0; i < 24; i++) { await page.evaluate(i => { const L = window.__LUMEN; L.step(1 / 60, 15); if (i === 8) { L.audio.play('hit'); L.audio.bell(440); } }, i); await page.waitForTimeout(250); vals.push(await rms()); }
  console.log('en jeu (musique + vent) : rms min/max', Math.min(...vals.map(v => v[0])).toFixed(4), Math.max(...vals.map(v => v[0])).toFixed(4), 'crête max', Math.max(...vals.map(v => v[1])).toFixed(3));
  // Musique et vent coupés : après la queue de réverbération, la sortie doit retomber à zéro (aucun oscillateur oublié).
  await page.evaluate(() => { const a = window.__LUMEN.audio; a.stopMusic(); a.setWind(0, 0); a.hush(); });
  const tail = []; for (let i = 0; i < 14; i++) { await page.waitForTimeout(1000); tail.push((await rms())[0]); }
  console.log('après arrêt, rms seconde par seconde :', tail.map(v => v.toFixed(5)).join(' '));
};
