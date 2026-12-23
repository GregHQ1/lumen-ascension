// Énigmes de la Stèle des Veilleurs : calcul et logique pour 10 à 12 ans, jamais au-delà du programme de sixième.
// Chaque énigme a une seule bonne réponse parmi quatre, et une explication courte montrée après une erreur.
// niveau = numéro de l'archipel (1 à 4, plafonné) : les nombres grandissent et les questions demandent une étape de plus.
const fr = n => { const s = (Math.round(n * 100) / 100).toString().replace('.', ','), p = s.split(','); p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f'); return p.join(','); };
const R = (rnd, a, b) => a + Math.floor(rnd() * (b - a + 1));
const P = (rnd, l) => l[Math.floor(rnd() * l.length)];

// Chaque fabrique renvoie { q, a (nombre), u (unité), why, faux (réponses fausses plausibles) }.
const N1 = [
  r => { const s = R(r, 2, 9), k = R(r, 3, 9), l = [0, 1, 2, 3].map(i => s + i * k); return { q: `Quel nombre continue la suite ?\n${l.join(', ')}, …`, a: s + 4 * k, why: `On ajoute ${k} à chaque fois : ${l[3]} + ${k} = ${s + 4 * k}.`, faux: [s + 4 * k + 1, s + 4 * k - k + 1, s + 5 * k] }; },
  r => { const a = R(r, 3, 9), b = R(r, 4, 9); return { q: `Quel nombre manque ?\n${a} × ? = ${a * b}`, a: b, why: `${a} × ${b} = ${a * b}.`, faux: [b + 1, b - 1, b + 2] }; },
  r => { const n = R(r, 3, 6), c = P(r, [8, 12, 15, 20, 25]); return { q: `Lumen vide ${n} sacs de ${c} éclats à la Balise.\nCombien d\u2019éclats cela fait-il ?`, a: n * c, why: `${n} × ${c} = ${n * c}.`, faux: [n * c + c, n * c - n, n + c] }; },
  r => { const h = P(r, [18, 24, 32, 36, 48, 54, 64, 72, 96]); return { q: `Quelle est la moitié de ${h} ?`, a: h / 2, why: `${h} ÷ 2 = ${h / 2}.`, faux: [h / 2 + 2, h / 2 - 4, h * 2] }; },
  r => { const a = R(r, 26, 68), b = R(r, 15, 29); return { q: `Le sac porte ${a + b} éclats. Lumen en a déjà ${a}.\nCombien peut-il encore en ramasser ?`, a: b, why: `${a + b} − ${a} = ${b}.`, faux: [b + 10, b - 2, a + b + a] }; },
];
const N2 = [
  r => { const a = R(r, 2, 9), b = R(r, 3, 7), c = R(r, 3, 8); return { q: `Combien font ${a} + ${b} × ${c} ?`, a: a + b * c, why: `La multiplication passe avant l\u2019addition : ${b} × ${c} = ${b * c}, puis ${a} + ${b * c} = ${a + b * c}.`, faux: [(a + b) * c, a + b + c, a * b + c] }; },
  r => { const s = R(r, 1, 4), k = P(r, [2, 3]), l = [0, 1, 2, 3].map(i => s * Math.pow(k, i)); return { q: `Quel nombre continue la suite ?\n${l.join(', ')}, …`, a: l[3] * k, why: `Chaque nombre vaut ${k} fois le précédent : ${l[3]} × ${k} = ${l[3] * k}.`, faux: [l[3] + (l[3] - l[2]), l[3] * k + k, l[3] + k] }; },
  r => { const q = R(r, 12, 45), d = P(r, [3, 4]); return { q: `Quel est le ${d === 4 ? 'quart' : 'tiers'} de ${q * d} ?`, a: q, why: `${q * d} ÷ ${d} = ${q}.`, faux: [q + d, q * 2, q - 5] }; },
  r => { const n = R(r, 2, 4), sac = P(r, [50, 100, 150]), a = P(r, [100, 150, 200, 250, 300, 400]), prix = a + n * sac + P(r, [50, 100, 150, 200]); return { q: `Un outil coûte ${fr(prix)} ◈. Lumen a ${fr(a)} ◈ et vend ${n} sacs à ${sac} ◈ chacun.\nCombien lui manque-t-il ?`, a: prix - a - n * sac, u: ' ◈', why: `${n} × ${sac} = ${n * sac}. Il a donc ${fr(a + n * sac)} ◈, et ${fr(prix)} − ${fr(a + n * sac)} = ${prix - a - n * sac} ◈.`, faux: [prix - a, prix - a - sac, prix - a - n * sac + 100] }; },
  r => { const b = R(r, 6, 12), c = R(r, 11, 19); return { q: `Combien font ${b} × ${c} ?`, a: b * c, why: `${b} × 10 = ${b * 10} et ${b} × ${c - 10} = ${b * (c - 10)}. En tout : ${b * c}.`, faux: [b * c + b, b * c - 10, b * (c + 1) + 2] }; },
];
const N3 = [
  r => { const L = R(r, 8, 18), l = R(r, 4, 7); return { q: `Le parvis de la Balise est un rectangle de ${L} m sur ${l} m.\nQuel est son périmètre ?`, a: 2 * (L + l), u: ' m', why: `On fait le tour : 2 × (${L} + ${l}) = ${2 * (L + l)} m.`, faux: [L * l, L + l, 2 * L + l] }; },
  r => { const L = R(r, 6, 12), l = R(r, 4, 9); return { q: `Une dalle rectangulaire mesure ${L} m sur ${l} m.\nQuelle est son aire ?`, a: L * l, u: ' m²', why: `Longueur × largeur : ${L} × ${l} = ${L * l} m².`, faux: [2 * (L + l), L * l + L, L + l] }; },
  r => { const p = P(r, [10, 25, 50]), base = p === 25 ? R(r, 3, 20) * 4 : p === 10 ? R(r, 4, 40) * 10 : R(r, 12, 60) * 2; return { q: `Combien font ${p} % de ${base} ?`, a: base * p / 100, why: p === 50 ? `50 %, c\u2019est la moitié : ${base} ÷ 2 = ${base / 2}.` : p === 25 ? `25 %, c\u2019est le quart : ${base} ÷ 4 = ${base / 4}.` : `10 %, c\u2019est le dixième : ${base} ÷ 10 = ${base / 10}.`, faux: [base * p / 100 + 5, base - p, base * p / 100 * 2] }; },
  r => { const m = R(r, 1, 4), s = P(r, [15, 20, 30, 40, 45]); return { q: `Un boost dure ${m} min ${s} s.\nCombien de secondes cela fait-il ?`, a: m * 60 + s, u: ' s', why: `${m} min = ${m * 60} s, et ${m * 60} + ${s} = ${m * 60 + s} s.`, faux: [m * 100 + s, m * 60, m * 60 + s + 60] }; },
  r => { const d = P(r, [4, 5]), q = R(r, 6, 15), k = R(r, 2, d - 1); return { q: `Combien font les ${k}/${d} de ${q * d} ?`, a: q * k, why: `Un ${d === 4 ? 'quart' : 'cinquième'} de ${q * d}, c\u2019est ${q}. On en prend ${k} : ${k} × ${q} = ${q * k}.`, faux: [q, q * d - k, q * (k + 1)] }; },
];
const N4 = [
  r => { const v = R(r, 6, 11), t = R(r, 8, 15); return { q: `Lumen court à ${v} m par seconde.\nQuelle distance parcourt-il en ${t} secondes ?`, a: v * t, u: ' m', why: `${v} × ${t} = ${v * t} m.`, faux: [v + t, v * t + v, v * (t - 2)] }; },
  r => { const c = R(r, 2, 4), e = R(r, 3, 6), n = R(r, 5, 9); return { q: `${c} cristaux donnent ${c * e} éclats.\nCombien d\u2019éclats donnent ${n} cristaux ?`, a: n * e, why: `Un cristal donne ${c * e} ÷ ${c} = ${e} éclats. Donc ${n} × ${e} = ${n * e}.`, faux: [c * e + n, n * e + e, n * c] }; },
  r => { const x = R(r, 3, 9), a = R(r, 4, 8), b = R(r, 2, 9); return { q: `Quel nombre manque ?\n? × ${a} + ${b} = ${x * a + b}`, a: x, why: `${x * a + b} − ${b} = ${x * a}, et ${x * a} ÷ ${a} = ${x}.`, faux: [x + 1, x - 1, x + 2] }; },
  r => { const s = R(r, 1, 5), l = [s]; for (let i = 1; i < 5; i++) l.push(l[i - 1] + i); return { q: `Quel nombre continue la suite ?\n${l.join(', ')}, …`, a: l[4] + 5, why: `On ajoute 1, puis 2, puis 3, puis 4. Il faut maintenant ajouter 5 : ${l[4]} + 5 = ${l[4] + 5}.`, faux: [l[4] + 4, l[4] + 6, l[4] * 2 - l[3]] }; },
  r => { const m = R(r, 11, 24), d = R(r, 2, 6); return { q: `Trois sacs contiennent ${m - d}, ${m} et ${m + d} éclats.\nCombien cela fait-il en moyenne par sac ?`, a: m, why: `${m - d} + ${m} + ${m + d} = ${3 * m}, et ${3 * m} ÷ 3 = ${m}.`, faux: [m + d, 3 * m, m - 1] }; },
  r => { const a = P(r, [1.5, 2.5, 3.5, 4.5]), b = P(r, [2, 4, 6]); return { q: `Combien font ${fr(a)} × ${b} ?`, a: a * b, why: `${b} × ${Math.floor(a)} = ${b * Math.floor(a)}, et ${b} × 0,5 = ${fr(b / 2)}. En tout : ${fr(a * b)}.`, faux: [a * b + 1, a * b - b / 2, Math.floor(a) * b + 0.5] }; },
];
const NIVEAUX = [N1, N2, N3, N4];
// Énigmes de la tente : deux étapes de raisonnement, toujours avec les outils de l'école primaire et de la sixième (pas d'équation à écrire).
const TENTE = [
  r => { const x = R(r, 6, 19), a = R(r, 3, 9); return { q: `Lumen pense à un nombre. Il le double, puis ajoute ${a}.\nIl trouve ${2 * x + a}. À quel nombre pensait-il ?`, a: x, why: `On défait dans l\u2019ordre inverse : ${2 * x + a} − ${a} = ${2 * x}, puis ${2 * x} ÷ 2 = ${x}.`, faux: [2 * x, x + a, x - 1] }; },
  r => { const x = R(r, 2, 6), a = R(r, 2, 5), b = a + 2 * x; return { q: `Sur une balance, 3 cristaux et un poids de ${a} kg pèsent autant qu\u2019un cristal et un poids de ${b} kg.\nCombien pèse un cristal ?`, a: x, u: ' kg', why: `On retire un cristal et ${a} kg de chaque côté : 2 cristaux pèsent ${b - a} kg, donc un cristal pèse ${x} kg.`, faux: [b - a, x + 1, x + a] }; },
  r => { const n = R(r, 7, 12), c = R(r, 2, n - 3); return { q: `Sous la tente, il y a ${n} sièges : des tabourets à 3 pieds et des chaises à 4 pieds.\nOn compte ${3 * n + c} pieds en tout. Combien y a-t-il de chaises ?`, a: c, why: `Si tous étaient des tabourets : 3 × ${n} = ${3 * n} pieds. Il en reste ${c}, un par chaise : ${c} chaises.`, faux: [n - c, c + 1, c + 2] }; },
  r => { const l = P(r, [2, 3, 4, 5]), k = R(r, 5, 9); return { q: `Une corde de ${l * k} m doit être coupée en morceaux de ${l} m.\nCombien de coups de lame faut-il ?`, a: k - 1, why: `${l * k} ÷ ${l} = ${k} morceaux. Le dernier coup en sépare deux : il faut ${k - 1} coups.`, faux: [k, k + 1, k - 2] }; },
  r => { const x = R(r, 8, 14), k = P(r, [3, 4, 5]); return { q: `Un Veilleur a ${k} fois l\u2019âge de son apprenti.\nÀ eux deux, ils ont ${x * (k + 1)} ans. Quel âge a l\u2019apprenti ?`, a: x, u: ' ans', why: `Ensemble, cela fait ${k + 1} fois l\u2019âge de l\u2019apprenti : ${x * (k + 1)} ÷ ${k + 1} = ${x} ans.`, faux: [x * k, x + k, x - 2] }; },
  r => { const e = P(r, [4, 5, 6, 8]), k = R(r, 5, 9); return { q: `Le long d\u2019un chemin de ${e * k} m, on plante un piquet tous les ${e} m, en commençant tout au début.\nCombien de piquets faut-il ?`, a: k + 1, why: `${e * k} ÷ ${e} = ${k} intervalles. Il faut un piquet de plus que d\u2019intervalles : ${k + 1}.`, faux: [k, k - 1, k + 2] }; },
  r => { const t = R(r, 4, 7), c = R(r, 3, 8), n = P(r, [2, 3]); return { q: `${n} torches et 2 cordes coûtent ${n * t + 2 * c} ◈. Une torche coûte ${t} ◈.\nCombien coûte une corde ?`, a: c, u: ' ◈', why: `Les torches coûtent ${n} × ${t} = ${n * t} ◈. Il reste ${2 * c} ◈ pour 2 cordes : ${c} ◈ chacune.`, faux: [2 * c, c + t, c + 1] }; },
  r => { const k = R(r, 2, 7), m = 12 * k; return { q: `Quel nombre, entre ${m - 5} et ${m + 5}, est à la fois dans la table de 4 et dans la table de 6 ?`, a: m, why: `${m} = 4 × ${m / 4} et ${m} = 6 × ${m / 6}. Aucun autre nombre entre ${m - 5} et ${m + 5} n\u2019est dans les deux tables.`, faux: [m - 4, m + 4, m - 2] }; },
];

export const enigmeTente = (rnd = Math.random) => pose(P(rnd, TENTE)(rnd), 5, rnd);
export function enigme(niveau = 1, rnd = Math.random) {
  const n = Math.max(1, Math.min(NIVEAUX.length, Math.floor(niveau)));
  // Deux fois sur trois une question du niveau, sinon une du niveau précédent : la difficulté monte sans mur.
  return pose(P(rnd, NIVEAUX[n > 1 && rnd() < 0.33 ? n - 2 : n - 1])(rnd), n, rnd);
}
// Met une énigme en forme : quatre réponses distinctes dans le désordre, dont une seule juste.
function pose(e, n, rnd) {
  const u = e.u || '';
  const vals = [e.a]; for (const f of e.faux) if (f > 0 && !vals.some(v => Math.abs(v - f) < 1e-9)) vals.push(f);
  for (let k = 1; vals.length < 4; k++) { const f = e.a + k * (e.a >= 20 ? 10 : 1); if (!vals.some(v => Math.abs(v - f) < 1e-9)) vals.push(f); }
  const order = vals.slice(0, 4).map((v, i) => ({ v, i, k: rnd() })).sort((x, y) => x.k - y.k);
  return { q: e.q, choices: order.map(o => fr(o.v) + u), ok: order.findIndex(o => o.i === 0), why: e.why, niveau: n };
}
