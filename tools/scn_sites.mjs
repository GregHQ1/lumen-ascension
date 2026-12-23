// Lieux libres pour les stèles, sceaux et bornes : nombre par île sur plusieurs archipels, et écart au décor.
export default async (page) => {
  const r = await page.evaluate(() => { const L = window.__LUMEN, out = {}; L.play(true); L.step(1 / 60, 10);
    const dump = () => { const W = L.world, s = W.sites; if (!s) return 'sites absents'; let near = 99; for (const k in s) for (const v of s[k]) for (const c of W.cyls) if (Math.abs(c.y0 - v.y) < 4) near = Math.min(near, Math.hypot(c.x - v.x, c.z - v.z) - c.r); return Object.keys(s).map(k => k + ':' + s[k].length).join(' ') + ' | obstacle le plus proche ' + near.toFixed(1) + ' m'; };
    out.monde1 = dump(); out.lieux1 = L.game.spots.map(s => s.kind + (s.mid ? ':' + s.mid : '')).join(' ');
    out.H = L.world.sites.H.map(v => [+v.x.toFixed(1), +v.z.toFixed(1)]);
    for (const seed of [3, 8, 21, 77, 1234]) { for (const n of [2, 3, 4, 5, 6, 7]) { const sp = L.worldSpec(n, seed + n); L.ensureWorld(sp); const d = dump(); const zero = Object.keys(L.world.sites).filter(k => k !== 'S' && k !== 'X' && !L.world.sites[k].length); out['a' + n + '_' + seed] = (zero.length ? 'VIDE ' + zero.join(',') + ' ' : '') + d.split('|')[1]; } }
    return out; });
  for (const k in r) console.log(k, JSON.stringify(r[k]));
};
