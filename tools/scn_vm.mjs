export default async (page, shot, logs) => {
  const ev = (f, a) => page.evaluate(f, a);
  await ev(() => { const L = window.__LUMEN; L.play(true); L.step(1 / 60, 30); document.getElementById('chapter').style.display = 'none'; document.getElementById('sub').style.display = 'none'; });
  for (const id of [1, 2, 3, 4]) {
    await ev(id => { const L = window.__LUMEN; L.save.data.tool = id; L.game.setTool(id, true); L.input.fire = false; L.player.yaw = -2.2; L.step(1 / 60, 20); }, id);
    await shot('vm' + id + '_rest');
    const sw = [0, 0.4, 0.3, 0.36, 0.3][id], n1 = Math.round(sw * 0.2 * 60), n2 = Math.round(sw * 0.46 * 60) - n1;
    await ev(n => { const L = window.__LUMEN; L.input.fire = true; L.step(1 / 60, n); }, n1);
    await shot('vm' + id + '_a');
    await ev(n => { const L = window.__LUMEN; L.step(1 / 60, n); }, n2);
    await shot('vm' + id + '_b');
    await ev(() => { const L = window.__LUMEN; L.input.fire = false; L.step(1 / 60, 40); });
  }
};
