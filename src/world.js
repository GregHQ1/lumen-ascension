// Monde : ciel, mer de nuages, archipel procédural, plateformes, décor instancié, faune, lumière.
import * as THREE from 'three';
import { models, textures, spawn, spawnAnimated, instanced } from './assets.js';
import { rng, clamp, lerp } from './data.js';

export const SUN_DIR = new THREE.Vector3(-0.58, 0.36, -0.73).normalize();

// Îles jouables. ring : 0 = départ, 1 à 3 = anneaux, 4 = sommet.
export const ISLANDS = [
  { id: 'H', name: 'L\u2019Îlot sans nom', x: 0, y: 0, z: 0, r: 27, depth: 20, ring: 0, biome: 'pre', seed: 11 },
  { id: 'A', name: 'Les Pins Hauts', x: 44, y: 6, z: -14, r: 12, depth: 11, ring: 1, biome: 'foret', seed: 23 },
  { id: 'B', name: 'Le Belvédère', x: 62, y: 12, z: 22, r: 10, depth: 9, ring: 1, biome: 'foret', seed: 31 },
  { id: 'C', name: 'Le Verger gris', x: -42, y: 8, z: 22, r: 13, depth: 12, ring: 1, biome: 'foret', seed: 47 },
  { id: 'D', name: 'Les Colonnades', x: 23, y: 26, z: -70, r: 14, depth: 13, ring: 2, biome: 'ruines', seed: 59 },
  { id: 'E', name: 'L\u2019Obélisque', x: -34, y: 34, z: -58, r: 11, depth: 10, ring: 2, biome: 'ruines', seed: 61 },
  { id: 'F', name: 'La Nef brisée', x: -66, y: 42, z: -10, r: 12, depth: 11, ring: 2, biome: 'ruines', seed: 73 },
  { id: 'G', name: 'Poste d\u2019écoute 9', x: -42, y: 46, z: 66, r: 13, depth: 12, ring: 3, biome: 'dominion', seed: 83 },
  { id: 'I', name: 'Le Dépôt', x: 20, y: 54, z: 74, r: 11, depth: 10, ring: 3, biome: 'dominion', seed: 97 },
  { id: 'J', name: 'La Rampe', x: 66, y: 62, z: 30, r: 13, depth: 12, ring: 3, biome: 'dominion', seed: 101 },
  { id: 'S', name: 'Le Phare', x: 10, y: 84, z: -8, r: 15, depth: 16, ring: 4, biome: 'sommet', seed: 113 },
  { id: 'X', name: 'Le Recoin', x: 84, y: 3, z: 44, r: 5.5, depth: 6, ring: 1, biome: 'foret', seed: 127, secret: true },
];

// Îlot de départ : parvis de pierre autour de la Balise et sentier jusqu'au camp.
const STONE_A = new THREE.Color(0xe4d5c8), STONE_B = new THREE.Color(0xd3c0b4), STONE_RIM = new THREE.Color(0xb9a79b), DIRT = new THREE.Color(0xd9bd98);
const HUB_PAINT = (x, z, c) => { const d = Math.hypot(x, z + 3); if (d < 13.0) c.copy(STONE_RIM); else if (Math.abs(x + (z - 13) * 0.12) < 1.5 && z > 9 && z < 18.5) c.lerp(DIRT, 0.85); };
const HUB_FLAT = (x, z) => Math.hypot(x, z + 3) < 14.2;

function angleNoise(seed) {
  const r = rng(seed), ph = [r() * 6.28, r() * 6.28, r() * 6.28, r() * 6.28], am = [0.5, 0.28, 0.14, 0.08], fr = [2, 3, 5, 8];
  return a => am.reduce((s, A, i) => s + A * Math.sin(a * fr[i] + ph[i]), 0);
}

const G_DARK = new THREE.Color(0x3aa884), G_LIGHT = new THREE.Color(0x74dcae), G_WARM = new THREE.Color(0xa9dc8c), C_PAVE = new THREE.Color(0xd9c9d2), C_METAL = new THREE.Color(0x7c88a6), C_PALE = new THREE.Color(0xf0e2cf);
const C_GRASS = [new THREE.Color(0x4fc79a), new THREE.Color(0x66d6ab), new THREE.Color(0x3fb58c)];
const C_ROCK = [new THREE.Color(0xf2b78f), new THREE.Color(0xd9997a), new THREE.Color(0x9a6a86), new THREE.Color(0x5b4a78)];
const BIOME_TINT = { pre: 0xffffff, foret: 0xe8fff2, ruines: 0xf3e6ff, dominion: 0xdfe6f2, sommet: 0xfff6e0 };

function prepIsland(isl) { if (isl.id === 'H') { isl.paint = HUB_PAINT; isl.flat = HUB_FLAT; } const n = angleNoise(isl.seed); isl.rad = a => isl.r * (1 + 0.13 * n(a)); isl.radAt = a => isl.rad(a) - 0.35; return isl; }
function buildIslandGeometry(isl, segs = 56, cell = 1.25, hue = 0) {
  if (!isl.rad) prepIsland(isl);
  const r2 = rng(isl.seed * 7 + 1); const pos = [], col = []; const tint = new THREE.Color(BIOME_TINT[isl.biome] || 0xffffff);
  const tri = (a, b, c, color) => { pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z); for (let i = 0; i < 3; i++) col.push(color.r, color.g, color.b); };
  const RINGS = 6, V = (x, y, z) => new THREE.Vector3(x, y, z); const tmpC = new THREE.Color();
  // Dessus : mailles irrégulières teintées par plaques (bruit de valeur). Plat pour la physique, varié pour l'œil.
  const RR = isl.r * 1.16, N = Math.ceil(RR * 2 / cell), o = -N * cell / 2;
  const hash = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7 + isl.seed * 17.3) * 43758.5453; return s - Math.floor(s); };
  const vnoise = (x, z) => { const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz); return (hash(xi, zi) * (1 - u) + hash(xi + 1, zi) * u) * (1 - v) + (hash(xi, zi + 1) * (1 - u) + hash(xi + 1, zi + 1) * u) * v; };
  const P = [];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    let x = o + i * cell + (hash(i, j + 91) - 0.5) * cell * 0.66, z = o + j * cell + (hash(i + 57, j) - 0.5) * cell * 0.66; const d = Math.hypot(x, z), a = Math.atan2(z, x), rim = isl.rad(a), inside = d < rim * 0.965;
    if (!inside) { x = Math.cos(a) * rim * 1.004; z = Math.sin(a) * rim * 1.004; }
    const relief = inside && d < rim * 0.9 && !(isl.flat && isl.flat(x, z)) ? (hash(i + 13, j + 29) - 0.5) * 0.085 * Math.min(cell, 2.5) : 0; // facettes : relief de quelques centimètres, sans effet sur la physique
    const v = V(x, inside ? relief - 0.14 * Math.pow(Math.max(0, (d / rim - 0.82) / 0.18), 2) : -0.15, z); v.inside = inside; P.push(v);
  }
  const paint = (p0, p1, p2) => {
    const cx = (p0.x + p1.x + p2.x) / 3, cz = (p0.z + p1.z + p2.z) / 3, n1 = vnoise(cx * 0.11 + 3, cz * 0.11 + 7), n2 = vnoise(cx * 0.31 + 11, cz * 0.31 + 5), v = n1 * 0.7 + n2 * 0.3;
    const c = tmpC.copy(G_DARK).lerp(G_LIGHT, clamp((v - 0.25) / 0.5, 0, 1)); if (n2 > 0.7 && n1 > 0.45) c.lerp(G_WARM, 0.5);
    if (isl.biome === 'ruines' && n2 > 0.56) c.lerp(C_PAVE, 0.8); if (isl.biome === 'dominion' && n1 > 0.5) c.lerp(C_METAL, 0.85); if (isl.biome === 'sommet' && n2 > 0.28) c.lerp(C_PALE, 0.8);
    c.multiply(tint); if (hue) c.offsetHSL(hue, 0, 0); if (isl.paint) isl.paint(cx, cz, c); return c.offsetHSL(0, 0, (r2() - 0.5) * 0.05).clone();
  };
  const face = (a, b, c) => { if (a.inside || b.inside || c.inside) tri(a, b, c, paint(a, b, c)); };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const p00 = P[j * (N + 1) + i], p10 = P[j * (N + 1) + i + 1], p01 = P[(j + 1) * (N + 1) + i], p11 = P[(j + 1) * (N + 1) + i + 1];
    if ((i + j) % 2) { face(p00, p01, p10); face(p10, p01, p11); } else { face(p00, p01, p11); face(p00, p11, p10); }
  }
  // Dessous : roche en strates, du pêche au mauve, facettes irrégulières.
  const M = 8; const jit = []; for (let j = 0; j <= M; j++) { jit.push([]); for (let i = 0; i < segs; i++) jit[j].push([0.86 + r2() * 0.3, r2() * 1.2]); }
  const side = (j, i) => { const a = (i % segs) / segs * Math.PI * 2, u = j / M, jj = jit[j][i % segs]; const R = j === 0 ? isl.rad(a) * 1.0 : isl.rad(a) * Math.pow(1 - u, 0.75) * jj[0]; const y = j === 0 ? -0.14 : -isl.depth * Math.pow(u, 1.15) - jj[1] * (j < M ? 1 : 0); return j === M ? V(0, -isl.depth - 1.5, 0) : V(Math.cos(a) * R, y, Math.sin(a) * R); };
  for (let j = 0; j < M; j++) for (let i = 0; i < segs; i++) {
    const u = (j + 0.5) / M; const ci = u * 3, c0 = C_ROCK[Math.floor(ci)], c1 = C_ROCK[Math.min(3, Math.floor(ci) + 1)];
    const c = () => (j === 0 ? tmpC.copy(C_GRASS[2]).lerp(C_ROCK[0], 0.35) : tmpC.copy(c0).lerp(c1, ci % 1)).offsetHSL(0, 0, (r2() - 0.5) * 0.07).clone();
    const p00 = side(j, i), p01 = side(j, i + 1), p10 = side(j + 1, i), p11 = side(j + 1, i + 1);
    tri(p00, p01, p11, c()); if (j < M - 1) tri(p00, p11, p10, c());
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

const PSIZE = { s: 3.0, m: 4.2, l: 6.4, f: 3.0 }, PMODEL = { s: 'k_platform', m: 'k_platform-medium', l: 'k_platform-large', f: 'k_platform-falling' }, PH = 0.62;
// Chemin de plateformes entre deux îles. kind : 'base' (saut simple), 'double' (second saut), 'dash' (ruée).
// Les écarts sont égaux d'un appui au suivant, bords d'îles compris. Une montée raide allonge le chemin vers l'intérieur
// de l'île basse et le fait zigzaguer, sans jamais superposer deux plateformes (pas de plafond au-dessus d'un saut).
function planPath(A, B, kind, opts = {}) {
  const ang = Math.atan2(B.z - A.z, B.x - A.x), dir = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang));
  const p0 = new THREE.Vector3(A.x + dir.x * (A.radAt(ang) - 0.4), A.y, A.z + dir.z * (A.radAt(ang) - 0.4));
  const p1 = new THREE.Vector3(B.x - dir.x * (B.radAt(ang + Math.PI) - 0.4), B.y, B.z - dir.z * (B.radAt(ang + Math.PI) - 0.4));
  let D = Math.hypot(p1.x - p0.x, p1.z - p0.z); const dy = p1.y - p0.y;
  const cfg = { base: { size: 'm', gap: 2.6, up: 1.5, sep: 1.0 }, double: { size: 'm', gap: 8, up: 2.7, sep: 2.4 }, dash: { size: 'l', gap: 14, up: 1.3, sep: 0 } }[kind];
  const ps = PSIZE[cfg.size], n = kind === 'dash' ? Math.max(2, Math.round((D + ps) / (ps + cfg.gap))) : Math.max(Math.ceil((D + ps) / (ps + cfg.gap)), Math.ceil(Math.abs(dy) / cfg.up), 2); // ruée : l'écart reste proche de 14 m, hors de portée du double saut seul
  let step = (D + ps) / n; const minStep = kind === 'dash' ? 0 : (ps * 1.42 + 0.3) / 2;
  if (step < minStep) { const extra = n * minStep - ps - D; if (dy >= 0) p0.addScaledVector(dir, -extra); else p1.addScaledVector(dir, extra); D += extra; step = minStep; }
  const need = ps + cfg.sep, amp = step < need ? 0.5 * Math.sqrt(need * need - step * step) : (kind === 'dash' ? 0 : 0.8);
  const nx = -dir.z, nz = dir.x, rec = { plats: [], end: p1.clone().addScaledVector(dir, 2.2), step, rise: dy / n, up: dy >= 0, n };
  // Les plateformes sont comptées depuis l'île haute : aucune ne touche sa roche ; le surplus passe au-dessus de l'île basse.
  const up = dy >= 0, hi = up ? p1 : p0, sgn = up ? -1 : 1, g0 = Math.max(0.6, step - ps);
  for (let k = 0; k < n - 1; k++) {
    const i = up ? n - 1 - k : k + 1, f = g0 + ps / 2 + k * step, side = (k % 2 ? 1 : -1) * amp; const x = hi.x + dir.x * sgn * f + nx * side, z = hi.z + dir.z * sgn * f + nz * side, y = hi.y - (k + 1) * Math.abs(dy) / n;
    const mv = opts.movers && opts.movers.includes(i) && step >= ps + 1.5 ? { axis: new THREE.Vector3(nx, 0, nz), amp: 1.8, speed: 0.9, phase: i } : null;
    rec.plats.push({ x, y, z, size: cfg.size, mv });
  }
  return rec;
}

// ---------- Archipels : le premier est dessiné à la main, les suivants naissent d'une graine ----------
const PATHS_1 = [['H', 'A', 'base'], ['A', 'B', 'base', { movers: [2] }], ['H', 'C', 'base', { movers: [3] }], ['B', 'X', 'base'], ['A', 'D', 'double'], ['D', 'E', 'base', { movers: [3] }], ['E', 'F', 'base', { movers: [2, 5] }], ['F', 'G', 'dash'], ['G', 'I', 'double', { movers: [3] }], ['I', 'J', 'double', { movers: [2, 4] }], ['J', 'S', 'double', { movers: [5] }]];
export const PALETTES = [
  { nom: 'aube', hor: [1.0, 0.66, 0.47], mid: [0.50, 0.44, 0.86], top: [0.12, 0.17, 0.52], low: [0.98, 0.70, 0.66], fog: 0xf0a892, sun: 0xffc98f, hemiS: 0x9db4ff, hemiG: 0xff9a72, amb: 0x7a5a9a, cloud: 0xff8f86, floor: 0xf7b2a2, hue: 0 },
  { nom: 'lagune', hor: [0.60, 0.88, 0.80], mid: [0.26, 0.52, 0.78], top: [0.05, 0.13, 0.40], low: [0.66, 0.88, 0.84], fog: 0x93d2c8, sun: 0xfff0cc, hemiS: 0x9fe0ff, hemiG: 0x6fc8b0, amb: 0x4a6a9a, cloud: 0x58b8b0, floor: 0xa2dcd2, hue: 0.05 },
  { nom: 'ambre', hor: [1.0, 0.80, 0.38], mid: [0.88, 0.50, 0.38], top: [0.30, 0.14, 0.34], low: [1.0, 0.82, 0.54], fog: 0xf2b46e, sun: 0xffb866, hemiS: 0xffc9a0, hemiG: 0xff8a4a, amb: 0x9a5a5a, cloud: 0xff9a4a, floor: 0xf7c07c, hue: -0.07 },
  { nom: 'orage mauve', hor: [0.86, 0.62, 0.92], mid: [0.46, 0.36, 0.82], top: [0.10, 0.07, 0.36], low: [0.90, 0.72, 0.92], fog: 0xc9a2e0, sun: 0xffd4f0, hemiS: 0xb8a8ff, hemiG: 0xd080c0, amb: 0x6a4aa0, cloud: 0xc080d8, floor: 0xd8b2e8, hue: 0.11 },
  { nom: 'menthe', hor: [0.82, 0.95, 0.72], mid: [0.42, 0.72, 0.78], top: [0.08, 0.22, 0.42], low: [0.86, 0.96, 0.80], fog: 0xb9e0b2, sun: 0xfff4d0, hemiS: 0xa8e8ff, hemiG: 0x9ad080, amb: 0x5a7a8a, cloud: 0x90d0a0, floor: 0xc6e8c2, hue: -0.03 },
];
const NOMS = {
  foret: ['Les Pins Hauts', 'Le Belvédère', 'Le Verger gris', 'La Futaie', 'Le Bois penché', 'Les Mousses', 'La Clairière haute', 'Les Aiguilles', 'La Pinède', 'Le Taillis'],
  ruines: ['Les Colonnades', 'L\u2019Obélisque', 'La Nef brisée', 'Le Cloître', 'Les Arches', 'Le Parvis ancien', 'La Salle des veilles', 'Le Portique', 'Les Dalles', 'La Crypte ouverte'],
  dominion: ['Poste d\u2019écoute 9', 'Le Dépôt', 'La Rampe', 'Relais 12', 'Le Quai', 'La Réserve', 'Poste d\u2019écoute 4', 'La Vigie', 'Station 7', 'Le Hangar bas'],
};
const ARCHIPELS = ['du Cap', 'des Brumes', 'de l\u2019Aube lente', 'du Seuil', 'des Lanternes', 'du Silence', 'des Cendres claires', 'du Haut-Vent', 'des Échos', 'du Dernier Feu', 'des Marées hautes', 'du Guet'];
const ROMAINS = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
export const roman = n => ROMAINS[n] || String(n);

// Même plan que le premier archipel (mêmes îles, mêmes liens), positions tirées au sort : une spirale qui monte autour de l'îlot de départ.
function genIslands(seed) {
  const r = rng(seed), u = (a, b) => a + r() * (b - a), deg = Math.PI / 180, dir = r() < 0.5 ? 1 : -1; let a = r() * 6.283;
  const b1 = ['foret', 'foret', 'ruines'][Math.floor(r() * 3)], b2 = ['ruines', 'ruines', 'foret', 'dominion'][Math.floor(r() * 4)], b3 = ['dominion', 'dominion', 'ruines'][Math.floor(r() * 3)];
  const pool = {}, nom = b => { const l = pool[b] || (pool[b] = NOMS[b].slice()); return l.splice(Math.floor(r() * l.length), 1)[0] || 'L\u2019Îlot'; };
  const out = [Object.assign({}, ISLANDS[0])], at = (id, ang, rad, y, R, ring, biome, extra) => { const o = Object.assign({ id, name: nom(biome), x: +(Math.cos(ang) * rad).toFixed(2), y: +y.toFixed(2), z: +(Math.sin(ang) * rad).toFixed(2), r: +R.toFixed(2), depth: +(R - 1 + r()).toFixed(2), ring, biome, seed: 1000 + Math.floor(r() * 90000) }, extra || {}); out.push(o); return o; };
  const aA = a, A = at('A', aA, u(42, 48), u(5, 7), u(11, 13), 1, b1);
  at('B', aA + dir * u(34, 40) * deg, u(62, 67), A.y + u(5, 7), u(9.5, 11), 1, b1);
  at('C', aA + Math.PI + u(-25, 25) * deg, u(44, 50), u(7, 9), u(12, 14), 1, b1);
  a -= dir * u(50, 58) * deg; const D = at('D', a, u(68, 76), u(24, 28), u(13, 15), 2, b2);
  a -= dir * u(46, 52) * deg; const E = at('E', a, u(64, 70), D.y + u(7, 9), u(10.5, 12), 2, b2);
  a -= dir * u(48, 54) * deg; const F = at('F', a, u(64, 70), E.y + u(7, 9), u(11.5, 13), 2, b2);
  a -= dir * u(60, 68) * deg; const G = at('G', a, u(75, 80), F.y + 4, u(12.5, 14), 3, b3);
  { const d = Math.hypot(G.x - F.x, G.z - F.z) - F.r - G.r + 1, n = Math.max(2, Math.round((d + 6.4) / 20.4)); G.y = +(F.y + Math.min(4, 1.25 * n)).toFixed(2); } // ruée : la montée par appui reste franchissable
  a -= dir * u(44, 52) * deg; const I = at('I', a, u(73, 79), G.y + u(7, 9), u(10.5, 12), 3, b3);
  a -= dir * u(46, 54) * deg; const J = at('J', a, u(69, 75), I.y + u(7, 9), u(12.5, 14), 3, b3);
  { const sa = r() * 6.283, sd = u(0, 12); out.push({ id: 'S', name: 'Le Phare', x: +(Math.cos(sa) * sd).toFixed(2), y: +(J.y + u(20, 24)).toFixed(2), z: +(Math.sin(sa) * sd).toFixed(2), r: 15, depth: 16, ring: 4, biome: 'sommet', seed: 1000 + Math.floor(r() * 90000) }); }
  { const B = out.find(o => o.id === 'B'), ab = Math.atan2(B.z, B.x) + dir * u(6, 10) * deg, rad = u(92, 97); out.push({ id: 'X', name: 'Le Recoin', x: +(Math.cos(ab) * rad).toFixed(2), y: +u(2, 4).toFixed(2), z: +(Math.sin(ab) * rad).toFixed(2), r: 5.5, depth: 6, ring: 1, biome: b1, seed: 1000 + Math.floor(r() * 90000), secret: true }); }
  const mv = (lo, hi) => { const n = 1 + Math.floor(r() * 2), l = []; for (let i = 0; i < n; i++) { const k = lo + Math.floor(r() * (hi - lo + 1)); if (!l.includes(k)) l.push(k); } return { movers: l }; };
  const paths = [['H', 'A', 'base', r() < 0.5 ? mv(2, 4) : null], ['A', 'B', 'base', mv(2, 3)], ['H', 'C', 'base', mv(2, 4)], ['B', 'X', 'base'], ['A', 'D', 'double', r() < 0.4 ? mv(3, 6) : null], ['D', 'E', 'base', mv(2, 6)], ['E', 'F', 'base', mv(2, 6)], ['F', 'G', 'dash'], ['G', 'I', 'double', mv(2, 4)], ['I', 'J', 'double', mv(2, 4)], ['J', 'S', 'double', mv(3, 6)]];
  return { islands: out, paths };
}
// Contrôle d'un plan : aucune île dans une autre, aucune plateforme prise dans la roche ou sous une autre plateforme.
function checkLayout(islands, paths) {
  const isls = islands.map(o => prepIsland(Object.assign({}, o))), by = id => isls.find(i => i.id === id), all = [];
  for (let i = 0; i < isls.length; i++) for (let j = i + 1; j < isls.length; j++) { const a = isls[i], b = isls[j]; if (Math.hypot(a.x - b.x, a.z - b.z) > (a.r + b.r) * 1.16 + 2) continue; const hi = a.y > b.y ? a : b, lo = hi === a ? b : a; if (hi.y - hi.depth - 2.5 < lo.y + 11) return `îles ${a.id} et ${b.id} trop proches`; }
  for (const [a, b, kind, o] of paths) {
    const pl = planPath(by(a), by(b), kind, o || {});
    if (kind === 'dash' && Math.abs(pl.rise) > 1.4) return `ruée ${a}>${b} trop raide`;
    for (const q of pl.plats) {
      for (const k of isls) { if (k.id === a || k.id === b) continue; if (Math.hypot(q.x - k.x, q.z - k.z) < k.r * 1.16 + 3.5 && q.y - 0.7 < k.y + 11 && q.y + 2.2 > k.y - k.depth - 2) return `plateforme ${a}>${b} contre l\u2019île ${k.id}`; }
      for (const w of all) if (w.p !== a + b && Math.hypot(q.x - w.x, q.z - w.z) < 6.5 && Math.abs(q.y - w.y) < 4.5) return `plateformes ${a}>${b} et ${w.p} superposées`;
    }
    for (const q of pl.plats) all.push({ x: q.x, y: q.y, z: q.z, p: a + b });
  }
  return null;
}
// Décrit un monde. n = 1 : l'archipel d'origine. n > 1 ou course : plan tiré de la graine (la première graine valable à partir de celle donnée).
export function worldSpec(n, seed, race) {
  if (n <= 1 && !race) return { n: 1, seed: 20261219, key: '1', islands: ISLANDS, paths: PATHS_1, palette: PALETTES[0], name: 'Archipel des Veilleurs', mult: 1 };
  let s = (seed >>> 0) || 1, g = null;
  for (let i = 0; i < 60; i++) { g = genIslands(s); if (!checkLayout(g.islands, g.paths)) break; s = (s + 7919) >>> 0; }
  const r = rng(s ^ 0x2f6b1), pal = race ? PALETTES[Math.floor(r() * PALETTES.length)] : PALETTES[(n - 1) % PALETTES.length];
  return { n, seed: s, key: (race ? 'c' : n) + ':' + (seed >>> 0), race: !!race, islands: g.islands, paths: g.paths, palette: pal, name: 'Archipel ' + ARCHIPELS[Math.floor(r() * ARCHIPELS.length)], mult: race ? 1 : Math.pow(3, n - 1) };
}
export const _check = checkLayout;

export function buildWorld(scene, quality) {
  const W = { islands: [], boxes: [], cyls: [], tops: [], pads: [], crystalSpots: [], terminals: [], mixers: [], staticMixers: [], movers: [], flyers: [], paths: [], arenas: {}, anchors: {}, spec: null };
  const R = rng(20261219);

  // ---------- Ciel ----------
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uSun: { value: SUN_DIR }, uHor: { value: new THREE.Vector3(1.0, 0.66, 0.47) }, uMid: { value: new THREE.Vector3(0.50, 0.44, 0.86) }, uTop: { value: new THREE.Vector3(0.12, 0.17, 0.52) }, uLow: { value: new THREE.Vector3(0.98, 0.70, 0.66) }, uAlt: { value: 0 }, uGlow: { value: 0 }, uTime: { value: 0 }, uPlanet: { value: new THREE.Vector3(0.62, 0.42, -0.66).normalize() } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }',
    fragmentShader: `
      varying vec3 vDir; uniform vec3 uSun; uniform vec3 uPlanet; uniform vec3 uHor; uniform vec3 uMid; uniform vec3 uTop; uniform vec3 uLow; uniform float uAlt; uniform float uGlow; uniform float uTime;
      float hash(vec3 p){ p = fract(p*0.3183099+0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      void main(){
        vec3 d = normalize(vDir); float h = d.y;
        vec3 cHor = uHor, cMid = uMid, cTop = mix(uTop, uTop*0.28, uAlt);
        vec3 col = mix(cHor, cMid, smoothstep(-0.04,0.30,h)); col = mix(col, cTop, smoothstep(0.18,0.85,h));
        col = mix(col, uLow, (1.0-smoothstep(-0.35,0.02,h)));
        float s = max(dot(d,uSun),0.0);
        col += vec3(1.0,0.72,0.42) * (pow(s,6.0)*0.16 + pow(s,48.0)*0.3);
        col += vec3(1.0,0.93,0.78) * smoothstep(0.9993,0.9997,s) * 3.0;
        // Étoiles : plus nettes en altitude.
        vec3 g = d*190.0; vec3 id = floor(g); vec3 f = fract(g)-0.5; float st = step(0.9965, hash(id)) * (1.0-smoothstep(0.0,0.32,length(f)));
        col += vec3(0.85,0.9,1.0) * st * smoothstep(0.12,0.7,h) * (0.35 + uAlt*1.6) * (0.75+0.25*sin(uTime*2.0+hash(id)*40.0));
        // Planète du Dominion, voilée par l'atmosphère.
        float pd = dot(d,uPlanet); float pr = 0.21; float ang = acos(clamp(pd,-1.0,1.0));
        if(ang < pr){ vec3 rt = normalize(cross(uPlanet, vec3(0.0,1.0,0.0))); vec3 up = cross(rt,uPlanet); vec2 p = vec2(dot(d,rt),dot(d,up))/sin(pr); float z = sqrt(max(0.0,1.0-dot(p,p)));
          vec3 nrm = normalize(p.x*rt + p.y*up - z*uPlanet); float l = smoothstep(-0.15,0.6,dot(nrm,uSun));
          float band = 0.5+0.5*sin(p.y*17.0 + sin(p.x*5.0)*1.6); vec3 pc = mix(vec3(0.62,0.48,0.78), vec3(1.0,0.78,0.62), band);
          float edge = (1.0-smoothstep(pr*0.96, pr, ang)); col = mix(col, col*0.62 + pc*l*0.55, edge); }
        // Anneau fin autour de la planète.
        { vec3 rt = normalize(cross(uPlanet, vec3(0.0,1.0,0.0))); vec3 up = cross(rt,uPlanet); vec2 p = vec2(dot(d,rt),dot(d,up)); p = vec2(p.x*0.94+p.y*0.34, (-p.x*0.34+p.y*0.94)*3.4); float rr = length(p)/sin(pr);
          float ring = smoothstep(1.35,1.45,rr)*(1.0-smoothstep(1.9,2.05,rr))*(0.6+0.4*sin(rr*40.0)); if(pd>0.0 && !(ang<pr && p.y>0.0)) col += vec3(1.0,0.85,0.75)*ring*0.16; }
        col += vec3(1.0,0.95,0.85) * uGlow * (0.25 + sqrt(max(d.y,0.0))*0.5);
        gl_FragColor = vec4(col,1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), skyMat); sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);
  W.sky = sky; W.skyMat = skyMat;
  scene.fog = new THREE.FogExp2(0xf0a892, 0.0048);

  // ---------- Lumières ----------
  const sun = new THREE.DirectionalLight(0xffc98f, 3.7); sun.castShadow = quality.shadows > 0;
  sun.shadow.mapSize.set(quality.shadows || 512, quality.shadows || 512); const sc = sun.shadow.camera; sc.left = -52; sc.right = 52; sc.top = 52; sc.bottom = -52; sc.near = 1; sc.far = 320;
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.5; scene.add(sun); scene.add(sun.target);
  const hemi = new THREE.HemisphereLight(0x9db4ff, 0xff9a72, 0.95); scene.add(hemi);
  W.sun = sun; W.hemi = hemi;

  // ---------- Mer de nuages ----------
  const cloudGeo = models['k_cloud'].scene.getObjectByProperty('isMesh', true).geometry;
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0xff8f86, emissiveIntensity: 0.3 });
  const nClouds = quality.clouds, cm = new THREE.InstancedMesh(cloudGeo, cloudMat, nClouds * 4); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3();
  let ci = 0;
  for (let i = 0; i < nClouds; i++) {
    const a = R() * 6.283, d = 55 + Math.pow(R(), 0.7) * 520, cx = Math.cos(a) * d, cz = Math.sin(a) * d, cy = -27 + R() * 5, base = 14 + R() * 26;
    for (let k = 0; k < 4; k++) { const s = base * (0.55 + R() * 0.7); pv.set(cx + (R() - 0.5) * base * 1.7, cy + (R() - 0.3) * base * 0.22, cz + (R() - 0.5) * base * 1.7); q.setFromEuler(new THREE.Euler(R() * 0.4, R() * 6.28, R() * 0.4)); sv.set(s, s * 0.5, s); m4.compose(pv, q, sv); cm.setMatrixAt(ci++, m4); }
  }
  cm.frustumCulled = false; cm.castShadow = false; cm.receiveShadow = false; scene.add(cm); W.cloudSea = cm;
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1400, 48), new THREE.MeshBasicMaterial({ color: 0xf7b2a2, fog: true })); floor.rotation.x = -Math.PI / 2; floor.position.y = -33; scene.add(floor);
  const ambient = new THREE.AmbientLight(0x7a5a9a, 0.4); scene.add(ambient);
  // Voiles hauts : texture de nuage CC0, très diffus.
  if (textures.cloud) {
    const hg = new THREE.Group();
    for (let i = 0; i < quality.veils; i++) { const sm = new THREE.SpriteMaterial({ map: textures.cloud, color: new THREE.Color().setHSL(0.04 + R() * 0.06, 0.8, 0.82), transparent: true, opacity: 0.12 + R() * 0.14, depthWrite: false, fog: false }); const sp = new THREE.Sprite(sm); const a = R() * 6.283, d = 180 + R() * 420; sp.position.set(Math.cos(a) * d, 10 + R() * 140, Math.sin(a) * d); const s = 120 + R() * 220; sp.scale.set(s, s * 0.45, 1); hg.add(sp); }
    scene.add(hg); W.veils = hg;
  }

  // Îles lointaines : silhouettes qui donnent l'échelle.
  const farMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true });
  for (let i = 0; i < quality.farIslands; i++) {
    const a = R() * 6.283, d = 150 + R() * 330, isl = { r: 12 + R() * 34, depth: 14 + R() * 30, seed: 500 + i, biome: 'pre' };
    const mesh = new THREE.Mesh(buildIslandGeometry(isl, 28, 5), farMat); mesh.position.set(Math.cos(a) * d, -12 + R() * 130, Math.sin(a) * d); mesh.rotation.y = R() * 6; scene.add(mesh);
    const trees = []; const nt = 4 + Math.floor(R() * 8); for (let k = 0; k < nt; k++) { const ta = R() * 6.28, td = R() * isl.r * 0.7; trees.push(new THREE.Matrix4().compose(new THREE.Vector3(mesh.position.x + Math.cos(ta) * td, mesh.position.y, mesh.position.z + Math.sin(ta) * td), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1).multiplyScalar(1 + R()))); }
    scene.add(instanced(R() > 0.5 ? 'tree_pine_tall' : 'tree_fat', trees, { height: 9, shadow: false }));
  }
  // Roches flottantes autour de l'archipel.
  { const ms = []; for (let i = 0; i < quality.debris; i++) { const a = R() * 6.283, d = 30 + R() * 110, s = 0.6 + R() * 2.6; ms.push(new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * d, -8 + R() * 100, Math.sin(a) * d), new THREE.Quaternion().setFromEuler(new THREE.Euler(R() * 6, R() * 6, R() * 6)), new THREE.Vector3(s, s, s))); } scene.add(instanced('meteor', ms, { height: 1.6, shadow: false })); }

  // Vaisseaux du Dominion au loin.
  W.ships = [];
  for (let i = 0; i < quality.ships; i++) { const g = spawn(i % 2 ? 'cargo_ship' : 'miner_ship', 9 + R() * 8); g.traverse(o => { if (o.isMesh) { o.castShadow = false; } }); scene.add(g); W.ships.push({ g, rad: 150 + R() * 170, y: 40 + R() * 90, speed: (0.012 + R() * 0.012) * (i % 2 ? 1 : -1), ph: R() * 6.28 }); }

  // ---------- Archipel : tout ce qui change d'un monde à l'autre vit sous `root` ----------
  const islandMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }), paveMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 });
  const screenMat = new THREE.MeshStandardMaterial({ color: 0x0b1020, emissive: 0x39d0ff, emissiveIntensity: 1.6, roughness: 0.4 }), postMat = new THREE.MeshStandardMaterial({ color: 0x2a2f45, roughness: 0.6, metalness: 0.4 }), headMat = new THREE.MeshStandardMaterial({ color: 0x343a55, roughness: 0.5, metalness: 0.5 });
  const postGeo = new THREE.BoxGeometry(0.34, 1.15, 0.34), headGeo = new THREE.BoxGeometry(1.0, 0.62, 0.12), scrGeo = new THREE.PlaneGeometry(0.86, 0.48), flameGeo = new THREE.ConeGeometry(0.22, 0.7, 6), flameMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
  let root = null;
  const applyPalette = pal => {
    const u = skyMat.uniforms; u.uHor.value.fromArray(pal.hor); u.uMid.value.fromArray(pal.mid); u.uTop.value.fromArray(pal.top); u.uLow.value.fromArray(pal.low);
    scene.fog.color.set(pal.fog); sun.color.set(pal.sun); hemi.color.set(pal.hemiS); hemi.groundColor.set(pal.hemiG); ambient.color.set(pal.amb); cloudMat.emissive.set(pal.cloud); floor.material.color.set(pal.floor);
  };
  W.load = spec => {
    if (root) { scene.remove(root); root.traverse(o => { if (o.isInstancedMesh) o.dispose(); else if (o.isSkinnedMesh) o.skeleton.dispose(); else if (o.isMesh && o.userData.own) o.geometry.dispose(); }); }
    root = new THREE.Group(); scene.add(root); W.root = root; W.spec = spec;
    for (const k of ['boxes', 'cyls', 'tops', 'pads', 'crystalSpots', 'terminals', 'mixers', 'movers', 'flyers', 'paths']) W[k].length = 0; W.arenas = {};
    const isls = spec.islands.map(o => prepIsland(Object.assign({}, o))); W.islands = isls; W.top = Math.max(...isls.map(i => i.y)) + 11;
    const pal = spec.palette, R = rng((spec.seed ^ 0x51ed270b) >>> 0); applyPalette(pal);
    // ---------- Îles ----------
    for (const isl of isls) {
      const mesh = new THREE.Mesh(buildIslandGeometry(isl, 56, 1.25, pal.hue), islandMat); mesh.userData.own = true; mesh.position.set(isl.x, isl.y, isl.z); mesh.castShadow = true; mesh.receiveShadow = true; root.add(mesh); isl.mesh = mesh;
    }
    // Parvis de la Balise : dalles concentriques, quelques-unes manquantes.
    { const pos = [], col = [], stone = [0xeee1d4, 0xe0cfc1, 0xd3c1b4, 0xe7d5cb].map(c => new THREE.Color(c)), bx = 0, bz = -3, Y = 0.05, tc = new THREE.Color();
      for (let k = 0; k < 6; k++) { const r0 = 3.75 + k * 1.5, r1 = r0 + 1.43, n = Math.round((r0 + r1) * Math.PI / 2.3), off = R() * 6.283;
        for (let i = 0; i < n; i++) { if (R() < 0.05) continue; const g = 0.035 / r0, a0 = off + i / n * 6.283 + g, a1 = off + (i + 1) / n * 6.283 - g; tc.copy(stone[Math.floor(R() * 4)]).offsetHSL(0, 0, (R() - 0.5) * 0.04);
          const A = [bx + Math.cos(a0) * r0, Y, bz + Math.sin(a0) * r0], B = [bx + Math.cos(a0) * r1, Y, bz + Math.sin(a0) * r1], C = [bx + Math.cos(a1) * r1, Y, bz + Math.sin(a1) * r1], D = [bx + Math.cos(a1) * r0, Y, bz + Math.sin(a1) * r0];
          pos.push(...A, ...C, ...B, ...A, ...D, ...C); for (let q = 0; q < 6; q++) col.push(tc.r, tc.g, tc.b); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
      const m = new THREE.Mesh(g, paveMat); m.userData.own = true; m.receiveShadow = true; root.add(m); }
    // ---------- Collisions : fonctions d'îles ----------
    W.islandAt = (x, z, margin = 0) => { let best = null; for (const isl of isls) { const dx = x - isl.x, dz = z - isl.z, d = Math.hypot(dx, dz); if (d < isl.r * 1.2 && d < isl.radAt(Math.atan2(dz, dx)) - margin) { if (!best || isl.y > best.y) best = isl; } } return best; };

    // ---------- Plateformes ----------
    const platM = { s: [], m: [], l: [], f: [] };
    const addPlat = (x, y, z, size = 'm', move) => {
      const h = PSIZE[size] / 2; const box = { min: new THREE.Vector3(x - h, y - PH, z - h), max: new THREE.Vector3(x + h, y, z + h), vel: new THREE.Vector3(), size };
      if (move) { const mm = models[PMODEL[size]], s = PSIZE[size] / mm.size.x, sy = PH / mm.size.y, g = new THREE.Group(), inner = mm.scene.clone(true); inner.scale.set(s, sy, s); inner.position.set(-mm.center.x * s, -mm.min.y * sy, -mm.center.z * s); g.add(inner); g.position.set(x, y - PH, z); root.add(g); box.move = move; box.base = new THREE.Vector3(x, y, z); box.mesh = g; box.h = h; W.movers.push(box); }
      else { const mm = models[PMODEL[size]], s = PSIZE[size] / mm.size.x; platM[size].push(new THREE.Matrix4().compose(new THREE.Vector3(x, y - PH, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.floor(R() * 4) * Math.PI / 2), new THREE.Vector3(s, PH / mm.size.y, s)).multiply(new THREE.Matrix4().makeTranslation(-mm.center.x, -mm.min.y, -mm.center.z))); }
      W.boxes.push(box); return box;
    };
    const byId = id => isls.find(i => i.id === id); W.byId = byId;
    const path = (idA, idB, kind, opts = {}) => {
      const pl = planPath(byId(idA), byId(idB), kind, opts), rec = { a: idA, b: idB, kind, plats: [], end: pl.end, step: pl.step, rise: pl.rise }; W.paths.push(rec);
      for (const q of pl.plats) rec.plats.push(addPlat(q.x, q.y, q.z, q.size, q.mv));
      if (pl.up) rec.plats.reverse();
    };
    for (const [a, b, kind, o] of spec.paths) path(a, b, kind, o || {});
    for (const k of Object.keys(platM)) if (platM[k].length) { const m = models[PMODEL[k]]; const grp = new THREE.Group(); m.scene.updateMatrixWorld(true); m.scene.traverse(o => { if (!o.isMesh) return; const im = new THREE.InstancedMesh(o.geometry, o.material, platM[k].length); const t = new THREE.Matrix4(); platM[k].forEach((mat, i) => { t.multiplyMatrices(mat, o.matrixWorld); im.setMatrixAt(i, t); }); im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); grp.add(im); }); root.add(grp); }

    // ---------- Décor instancié ----------
    const bag = {}; const put = (name, x, y, z, h, rot = R() * 6.283, tilt = 0) => { (bag[name] = bag[name] || { h, list: [] }).list.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, rot, 0)), new THREE.Vector3(1, 1, 1).multiplyScalar(h / (bag[name].h || h)))); };
    const used = []; // zones occupées (x,z,r)
    const free = (x, z, r) => used.every(u => Math.hypot(u[0] - x, u[1] - z) > u[2] + r);
    const reserve = (x, z, r) => used.push([x, z, r]);
    const H = byId('H');
    for (const pa of W.paths) for (const b of pa.plats) reserve((b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2, (b.max.x - b.min.x) / 2 + (b.move ? 3 : 1.2)); // rien ne pousse sous une plateforme
    // Réserves sur l'îlot de départ : place de la Balise, étals, camp, rampes, sorties de chemins.
    reserve(0, -3, 14.5); reserve(0, 14, 5); reserve(-9, 13, 5); reserve(11, 9, 6.5); reserve(5.5, 11, 2);
    W.anchors = { beacon: new THREE.Vector3(0, 0, -3), spawn: new THREE.Vector3(0, 0, 15), camp: new THREE.Vector3(-9, 0, 13.5), terminal0: new THREE.Vector3(5.5, 0, 11.5), pads: [new THREE.Vector3(9.5, 0, 10.5), new THREE.Vector3(12.5, 0, 7.5), new THREE.Vector3(14.5, 0, 3.5)] };
    for (const [a, b] of spec.paths) { const A = byId(a), B = byId(b), ang = Math.atan2(B.z - A.z, B.x - A.x); reserve(A.x + Math.cos(ang) * (A.r - 2.5), A.z + Math.sin(ang) * (A.r - 2.5), 3.2); reserve(B.x - Math.cos(ang) * (B.r - 2.5), B.z - Math.sin(ang) * (B.r - 2.5), 3.2); }
    const scatter = (isl, name, n, h, { rmin = 0.1, rmax = 0.9, clear = 0.8, col = 0, hj = 0.25, tilt = 0 } = {}) => {
      for (let i = 0, tries = 0; i < n && tries < n * 12; tries++) {
        const a = R() * 6.283, d = isl.rad(a) * (rmin + R() * (rmax - rmin)), x = isl.x + Math.cos(a) * d, z = isl.z + Math.sin(a) * d;
        if (!free(x, z, clear)) continue; const hh = h * (1 - hj + R() * hj * 2); put(name, x, isl.y, z, hh, R() * 6.283, tilt ? (R() - 0.5) * tilt : 0); reserve(x, z, clear); if (col) W.cyls.push({ x, z, r: col * hh / h, y0: isl.y, y1: isl.y + hh }); i++;
      }
    };
    // Emplacements de cristaux : réservés avant le décor pour rester dégagés.
    const RC = rng(4177); // tirage propre aux cristaux : leurs positions ne dépendent pas du niveau de qualité
    const spots = (isl, type, n, rmin = 0.35, rmax = 0.86) => { for (let i = 0, tries = 0; i < n && tries < 200; tries++) { const a = RC() * 6.283, d = isl.rad(a) * (rmin + RC() * (rmax - rmin)), x = isl.x + Math.cos(a) * d, z = isl.z + Math.sin(a) * d; if (!free(x, z, 2.4)) continue; reserve(x, z, 2.2); W.crystalSpots.push({ type, x, y: isl.y, z, s: 0.85 + RC() * 0.4, rot: RC() * 6.28, island: isl.id }); i++; } };
    const CR = { H: [['pale', 10], ['vif', 2]], A: [['vif', 6], ['pale', 2]], B: [['vif', 5], ['dense', 2]], C: [['vif', 7], ['dense', 1]], X: [['coeur', 1]], D: [['dense', 8]], E: [['dense', 5], ['solaire', 1]], F: [['dense', 6], ['solaire', 1]], G: [['solaire', 7]], I: [['solaire', 5]], J: [['solaire', 6], ['coeur', 1]], S: [['coeur', 2], ['solaire', 3]] };
    // Places tenues libres : arènes des Gardiens, terminaux, hangar.
    for (const id of ['C', 'F', 'I']) { const a = byId(id); W.arenas[id] = new THREE.Vector3(a.x, a.y, a.z); reserve(a.x, a.z, 5.2); }
    { const s = byId('S'); W.arenas.S = new THREE.Vector3(s.x, s.y, s.z); }
    const termAng = 0.3 + Math.PI / 8, termSpots = [[W.anchors.terminal0, 0], [new THREE.Vector3(byId('D').x + 2, byId('D').y, byId('D').z + 3), 1], [new THREE.Vector3(byId('G').x - 1, byId('G').y, byId('G').z - 3), 2], [new THREE.Vector3(byId('S').x + Math.cos(termAng) * 10.6, byId('S').y, byId('S').z + Math.sin(termAng) * 10.6), 3], [new THREE.Vector3(byId('X').x, byId('X').y, byId('X').z + 2.2), 1]];
    for (const [tp] of termSpots) reserve(tp.x, tp.z, 1.3);
    { const J = byId('J'); reserve(J.x - 3, J.z + 2, 4.6); }
    for (const isl of isls) {
      if (isl.id === 'S') reserve(isl.x, isl.z, 6.5);
      for (const [type, n] of CR[isl.id] || []) spots(isl, type, n, isl.id === 'H' ? 0.55 : 0.25, isl.id === 'X' ? 0.4 : 0.86);
      const d = quality.decor, area = isl.r * isl.r / 100;
      if (isl.biome === 'pre') { scatter(isl, 'tree_oak', 9 * d, 5.2, { rmin: 0.55, col: 0.4, clear: 2.2 }); scatter(isl, 'tree_fat', 6 * d, 5.6, { rmin: 0.55, col: 0.5, clear: 2.4 }); scatter(isl, 'rock_large', 5, 1.5, { rmin: 0.5, col: 1.0, clear: 2 }); scatter(isl, 'rock_small', 8 * d, 0.6, { rmin: 0.4 }); scatter(isl, 'bush', 16 * d, 0.9, { rmin: 0.4 }); scatter(isl, 'bush_large', 8 * d, 1.3, { rmin: 0.5 }); scatter(isl, 'flower_red', 40 * d, 0.55, { rmin: 0.3, clear: 0.4 }); scatter(isl, 'mushroom_red', 12 * d, 0.5, { rmin: 0.5, clear: 0.4 }); scatter(isl, 'stump', 3, 0.6, { rmin: 0.5 }); }
      if (isl.biome === 'foret') { scatter(isl, 'tree_pine', 9 * area * d, 6.5, { col: 0.35, clear: 1.8 }); scatter(isl, 'tree_pine_tall', 6 * area * d, 9, { col: 0.35, clear: 1.8 }); scatter(isl, 'tree_autumn', 4 * area * d, 5, { col: 0.35, clear: 1.8 }); scatter(isl, 'tree_dark', 4 * area * d, 5.5, { col: 0.35, clear: 1.8 }); scatter(isl, 'rock_large', 2 * area, 1.4, { col: 0.9, clear: 1.8 }); scatter(isl, 'log', 2 * area, 0.6); scatter(isl, 'stump', 3 * area, 0.6); scatter(isl, 'bush', 9 * area * d, 0.9); scatter(isl, 'mushroom_red', 12 * area * d, 0.5, { clear: 0.4 }); scatter(isl, 'flower_red', 10 * area * d, 0.5, { clear: 0.4 }); }
      if (isl.biome === 'ruines') { scatter(isl, 'column', 5 * area, 4.6, { col: 0.55, clear: 2 }); scatter(isl, 'column_broken', 5 * area, 2.6, { col: 0.6, clear: 2 }); scatter(isl, 'obelisk', 2 * area, 5.5, { col: 0.7, clear: 2.2 }); scatter(isl, 'rock_tall', 2 * area, 4, { col: 0.9, clear: 2.2 }); scatter(isl, 'tree_autumn', 5 * area * d, 5.2, { col: 0.35, clear: 1.8 }); scatter(isl, 'bush_large', 7 * area * d, 1.3); scatter(isl, 'rock_small', 8 * area * d, 0.6); scatter(isl, 'flower_red', 10 * area * d, 0.5, { clear: 0.4 }); }
      if (isl.biome === 'dominion') { scatter(isl, 'generator_large', 2 * area, 2.4, { col: 1.3, clear: 2.6 }); scatter(isl, 'generator', 2 * area, 1.5, { col: 0.9, clear: 2 }); scatter(isl, 'satellite_dish', 2 * area, 3.8, { col: 0.9, clear: 2.4 }); scatter(isl, 'turret', 1.5 * area, 2.2, { col: 0.7, clear: 2 }); scatter(isl, 'barrel', 6 * area, 1.1, { col: 0.4, clear: 0.9 }); scatter(isl, 'crate', 5 * area, 0.8, { clear: 1.1 }); scatter(isl, 'rock_large', 3 * area, 1.5, { col: 0.9, clear: 1.8 }); scatter(isl, 'tree_dark', 3 * area * d, 5.5, { col: 0.35, clear: 1.8 }); scatter(isl, 'rock_small', 8 * area * d, 0.6); }
      if (isl.biome === 'sommet') { for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + 0.3, x = isl.x + Math.cos(a) * 9.5, z = isl.z + Math.sin(a) * 9.5; put(i % 3 === 2 ? 'column_broken' : 'column', x, isl.y, z, i % 3 === 2 ? 3 : 5.4, a); reserve(x, z, 1.2); W.cyls.push({ x, z, r: 0.65, y0: isl.y, y1: isl.y + 5 }); } scatter(isl, 'rock_small', 10, 0.6); scatter(isl, 'bush_large', 6, 1.3); }
      scatter(isl, 'k_grass', Math.round(34 * area * quality.grass), 0.5, { rmin: 0.05, rmax: 0.96, clear: 0.3, hj: 0.4 });
      scatter(isl, 'k_grass-small', Math.round(26 * area * quality.grass), 0.42, { rmin: 0.05, rmax: 0.96, clear: 0.25, hj: 0.4 });
    }
    // Camp de Lumen : tente, feu, nacelle écrasée.
    const camp = W.anchors.camp; put('tent', camp.x - 2.2, 0, camp.z + 1.2, 2.6, 0.9); W.cyls.push({ x: camp.x - 2.2, z: camp.z + 1.2, r: 1.6, y0: 0, y1: 2.4 });
    put('campfire', camp.x + 1.2, 0, camp.z - 0.6, 0.45, 0); put('log', camp.x + 2.9, 0, camp.z + 0.6, 0.55, 1.2); put('log', camp.x + 0.4, 0, camp.z - 2.6, 0.55, 0.2); put('crate', camp.x - 0.6, 0, camp.z + 3.2, 0.8, 0.4); put('barrel', camp.x - 3.9, 0, camp.z - 1.4, 1.1, 0);
    put('rocket', -15.5, -0.6, 4.5, 6.2, 0.7, 0.9); W.cyls.push({ x: -15.5, z: 4.5, r: 2.2, y0: 0, y1: 3 }); reserve(-15.5, 4.5, 4);
    for (let i = 0; i < 5; i++) put('fence', -5.2 + i * 1.6, 0, 19.6, 1.0, 0);
    // Hangar du Dominion sur le dernier anneau.
    { const J = byId('J'); put('hangar', J.x - 3, J.y, J.z + 2, 5.2, 0.6); W.cyls.push({ x: J.x - 3, z: J.z + 2, r: 4.2, y0: J.y, y1: J.y + 5 }); }
    for (const n of Object.keys(bag)) { const g = instanced(n, bag[n].list, { height: bag[n].h, shadow: !n.startsWith('k_grass') && n !== 'flower_red' }); root.add(g); }

    // Feu de camp : lueur chaude et vacillante.
    const fire = new THREE.PointLight(0xff8a3c, 11, 14, 2); fire.position.set(camp.x + 1.2, 0.9, camp.z - 0.6); root.add(fire); W.fire = fire;
    const flame = new THREE.Mesh(flameGeo, flameMat); flame.position.set(camp.x + 1.2, 0.55, camp.z - 0.6); root.add(flame); W.flame = flame;

    // ---------- Terminaux du Dominion ----------
    termSpots.forEach(([p, idx], i) => {
      const g = new THREE.Group(); const post = new THREE.Mesh(postGeo, postMat); post.position.y = 0.58; post.castShadow = true;
      const head = new THREE.Mesh(headGeo, headMat); head.position.set(0, 1.42, 0); head.rotation.x = -0.35; head.castShadow = true;
      const scr = new THREE.Mesh(scrGeo, screenMat); scr.position.set(0, 1.44, 0.075); scr.rotation.x = -0.35;
      g.add(post, head, scr); g.position.copy(p); g.lookAt(p.x + (i === 0 ? -1 : 0.3), p.y, p.z + 4); root.add(g);
      W.terminals.push({ pos: p.clone(), idx, id: 't' + i }); W.cyls.push({ x: p.x, z: p.z, r: 0.5, y0: p.y, y1: p.y + 1.7 });
    });

    // ---------- Faune et drones ----------
    const addFlyer = (name, clip, h, cx, cy, cz, rad, speed) => { const f = spawnAnimated(name, h, clip); root.add(f.group); W.mixers.push(f.mixer); W.flyers.push({ g: f.group, cx, cy, cz, rad, speed, ph: R() * 6.28 }); };
    if (quality.life) {
      const near = (id, name, clip, h, up, rad, speed, ox = 0, oz = 0) => { const a = byId(id); addFlyer(name, clip, h, a.x + ox, a.y + up, a.z + oz, rad, speed); };
      addFlyer('jelly_flyer', 'Flying_Idle', 1.3, 6, 6, 2, 13, 0.14); near('A', 'fluffy_flyer', 'Flying_Idle', 1.1, 7, 9, 0.2, -4, 2); near('C', 'jelly_flyer', 'Flying_Idle', 1.6, 7, 11, -0.12, 2, -2);
      near('D', 'fluffy_flyer', 'Flying_Idle', 1.2, 8, 12, 0.16, -1, 2); near('G', 'robot_flyer', 'Idle', 1.5, 5, 10, 0.22); near('I', 'robot_flyer', 'Idle', 1.5, 5, 8, -0.25); near('J', 'robot_flyer', 'Idle', 1.6, 6, 11, 0.2);
      const deer = spawnAnimated('deer', 2.1, 'Eating'); deer.group.position.set(-17, 0, -12); deer.group.rotation.y = 1.1; root.add(deer.group); W.mixers.push(deer.mixer);
      const fox = spawnAnimated('fox', 0.9, 'Idle_2'); const A = byId('A'); fox.group.position.set(A.x - 3, A.y, A.z + 4); fox.group.rotation.y = -0.8; root.add(fox.group); W.mixers.push(fox.mixer);
    }
  };

  // ---------- Mise à jour ----------
  const tmp = new THREE.Vector3();
  W.update = (dt, t, playerPos) => {
    for (const b of W.movers) { const o = Math.sin(t * b.move.speed + b.move.phase) * b.move.amp; const nx = b.base.x + b.move.axis.x * o, nz = b.base.z + b.move.axis.z * o; b.vel.set((nx - (b.min.x + b.h)) / Math.max(dt, 1e-4), 0, (nz - (b.min.z + b.h)) / Math.max(dt, 1e-4)); b.min.x = nx - b.h; b.max.x = nx + b.h; b.min.z = nz - b.h; b.max.z = nz + b.h; b.mesh.position.x = nx; b.mesh.position.z = nz; }
    for (const m of W.mixers) m.update(dt); for (const m of W.staticMixers) m.update(dt);
    for (const f of W.flyers) { const a = f.ph + t * f.speed; f.g.position.set(f.cx + Math.cos(a) * f.rad, f.cy + Math.sin(t * 0.7 + f.ph) * 1.2, f.cz + Math.sin(a) * f.rad); f.g.rotation.y = -a + (f.speed > 0 ? 0 : Math.PI); }
    for (const s of W.ships) { const a = s.ph + t * s.speed; s.g.position.set(Math.cos(a) * s.rad, s.y, Math.sin(a) * s.rad); s.g.rotation.y = -a + (s.speed > 0 ? 0 : Math.PI); }
    W.cloudSea.rotation.y = t * 0.0035; if (W.veils) W.veils.rotation.y = -t * 0.002;
    sky.position.copy(playerPos); skyMat.uniforms.uTime.value = t;
    skyMat.uniforms.uAlt.value = clamp(playerPos.y / (W.top || 95), 0, 1);
    sun.target.position.copy(playerPos); sun.position.copy(playerPos).addScaledVector(SUN_DIR, 150);
    W.fire.intensity = 10 + Math.sin(t * 11) * 2 + Math.sin(t * 23.7) * 1.5; W.flame.scale.set(1 + Math.sin(t * 13) * 0.12, 1 + Math.sin(t * 17) * 0.2, 1);
  };
  return W;
}
