// Grain des surfaces : herbe, roche, bois, métal, pelage, toile.
// Les modèles du jeu n'ont qu'une couleur par facette. Une texture de détail en niveaux de gris, projetée selon trois axes
// (aucune coordonnée de texture n'est nécessaire), module cette couleur, la rugosité et, à partir de la qualité haute, la normale.
// Qualité basse (Kidicom) : rien n'est créé, les matériaux restent ceux d'avant.
// Herbe, roche, peau et toile viennent d'images embarquées (assets/tex/detail_<nom>.*). Les autres, et celles-là si leur image manque,
// sont dessinées ici par du bruit périodique.
import * as THREE from 'three';

let level = 0, aniso = 1;            // 0 : aucun détail ; 1 : couleur et rugosité ; 2 : relief en plus
const cache = {}, images = {};

// surface -> texture du dessus (a) et des côtés (b), répétitions par mètre (sa, sb), contraste de couleur (k), relief, liseré clair des personnages (rim)
const KINDS = {
  sol: { a: 'herbe', b: 'roche', sa: 0.55, sb: 0.2, k: 0.24, bump: 0.8 },
  dalle: { a: 'roche', sa: 0.42, k: 0.16, bump: 0.6 },
  herbe: { a: 'herbe', sa: 1.1, k: 0.18, bump: 0.45 },
  roche: { a: 'roche', sa: 0.4, k: 0.28, bump: 0.9 },
  bois: { a: 'bois', sa: 0.8, k: 0.26, bump: 0.7 },
  metal: { a: 'metal', sa: 1.6, k: 0.13, bump: 0.35 },
  peau: { a: 'peau', sa: 0.7, k: 0.36, bump: 1.0, rim: 0.34 },
  poil: { a: 'poil', sa: 1.1, k: 0.22, bump: 0.6, rim: 0.3 },
  toile: { a: 'toile', sa: 2.4, k: 0.22, bump: 0.6, rim: 0.3 },
  chair: { a: 'poil', sa: 2.4, k: 0.05, bump: 0, rim: 0.3 },
};
const RIM = 0x9db4ff; // couleur du ciel : le bord des personnages prend sa lumière

// ---------- Bruit périodique : les textures se raccordent sans couture ----------
function hash(i, j, s) { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
// Bruit de valeur, pu × pv cellules sur la texture : des périodes différentes sur les deux axes donnent des fibres.
function vn(u, v, pu, pv, s) {
  const x = u * pu, y = v * pv, xf = Math.floor(x), yf = Math.floor(y), fx = x - xf, fy = y - yf, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const x0 = ((xf % pu) + pu) % pu, y0 = ((yf % pv) + pv) % pv, x1 = (x0 + 1) % pu, y1 = (y0 + 1) % pv;
  const a = hash(x0, y0, s), b = hash(x1, y0, s), c = hash(x0, y1, s), d = hash(x1, y1, s);
  return a + (b - a) * sx + (c - a + (a - b - c + d) * sx) * sy;
}
function fbm(u, v, p, oct, s) { let a = 0, w = 1, t = 0; for (let o = 0; o < oct; o++) { a += w * vn(u, v, p << o, p << o, s + o); t += w; w *= 0.5; } return a / t; }
// Distance au bord de cellule (Voronoï) : fissures de la roche.
function crack(u, v, p, s) {
  const x = u * p, y = v * p, xf = Math.floor(x), yf = Math.floor(y); let d1 = 9, d2 = 9;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = xf + i, cy = yf + j, wx = ((cx % p) + p) % p, wy = ((cy % p) + p) % p, d = Math.hypot(cx + hash(wx, wy, s) - x, cy + hash(wx, wy, s + 7) - y);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return Math.min(1, (d2 - d1) * 3.5);
}
const GEN = {
  herbe: { n: 256, f: (u, v) => 0.4 * fbm(u, v, 6, 3, 11) + 0.35 * vn(u, v, 110, 110, 12) + 0.25 * vn(u, v, 52, 52, 13) },
  roche: { n: 256, f: (u, v) => 0.5 * (1 - Math.abs(2 * fbm(u, v, 4, 5, 22) - 1)) + 0.25 * vn(u, v, 3, 20, 23) + 0.25 * crack(u, v, 7, 21) },
  peau: { n: 128, f: (u, v) => 0.5 * vn(u, v, 64, 9, 31) + 0.2 * vn(u, v, 40, 5, 32) + 0.3 * fbm(u, v, 5, 3, 33) },
  poil: { n: 128, f: (u, v) => 0.5 * vn(u, v, 64, 9, 31) + 0.2 * vn(u, v, 40, 5, 32) + 0.3 * fbm(u, v, 5, 3, 33) },
  toile: { n: 128, f: (u, v) => { const a = Math.sin(u * Math.PI * 24), b = Math.sin(v * Math.PI * 24); return 0.6 * Math.max(a * a * (0.6 + 0.4 * vn(u, v, 6, 48, 41)), b * b * (0.6 + 0.4 * vn(u, v, 48, 6, 42))) + 0.4 * fbm(u, v, 4, 3, 43); } },
  bois: { n: 128, f: (u, v) => 0.6 * vn(u + 0.05 * fbm(u, v, 3, 2, 51), v, 40, 3, 52) + 0.25 * vn(u, v, 64, 5, 53) + 0.15 * fbm(u, v, 4, 3, 54) },
  metal: { n: 128, f: (u, v) => 0.5 * vn(u, v, 4, 64, 61) + 0.3 * vn(u, v, 64, 6, 62) + 0.2 * fbm(u, v, 6, 3, 63) },
};

// Hauteurs (0 à 1) -> texture : rouge = clair-obscur, vert et bleu = pente selon u et v (0,5 = à plat). Données brutes, sans espace de couleur.
function pack(h, n) {
  let lo = Infinity, hi = -Infinity; for (let i = 0; i < h.length; i++) { if (h[i] < lo) lo = h[i]; if (h[i] > hi) hi = h[i]; }
  const span = hi - lo || 1; let mean = 0; for (let i = 0; i < h.length; i++) { h[i] = (h[i] - lo) / span; mean += h[i]; } mean /= h.length;
  const px = new Uint8Array(n * n * 4), gx = new Float32Array(n * n), gy = new Float32Array(n * n); let sq = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; gx[i] = h[y * n + (x + 1) % n] - h[y * n + (x + n - 1) % n]; gy[i] = h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x]; sq += gx[i] * gx[i] + gy[i] * gy[i]; }
  const gain = 0.22 / (Math.sqrt(sq / (2 * n * n)) || 1), q = v => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let i = 0; i < n * n; i++) { px[i * 4] = q(h[i] - mean + 0.5); px[i * 4 + 1] = q(0.5 + gx[i] * gain); px[i * 4 + 2] = q(0.5 + gy[i] * gain); px[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(px, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; return t;
}
// Une image ne se raccorde pas forcément à elle-même : chaque bord est fondu avec le bord opposé sur un huitième de la largeur.
// Le mélange de deux grains sans rapport aplatit le contraste ; il est rétabli en divisant par la norme des deux poids.
function seamless(h, n) {
  const m = n >> 3, out = new Float32Array(h); let mean = 0; for (let i = 0; i < out.length; i++) mean += out[i]; mean /= out.length;
  const mix = (a, b, w) => { const va = out[a] - mean, vb = out[b] - mean, k = 1 / Math.sqrt((1 - w) * (1 - w) + w * w); out[a] = mean + ((1 - w) * va + w * vb) * k; out[b] = mean + ((1 - w) * vb + w * va) * k; };
  for (let y = 0; y < n; y++) for (let x = 0; x < m; x++) mix(y * n + x, y * n + n - 1 - x, 0.5 * (1 - x / m));
  for (let x = 0; x < n; x++) for (let y = 0; y < m; y++) mix(y * n + x, (n - 1 - y) * n + x, 0.5 * (1 - y / m));
  return out;
}
function tex(name) {
  if (cache[name]) return cache[name];
  const G = GEN[name], img = images[name], n = img ? Math.max(64, Math.min(512, img.naturalWidth || G.n)) : G.n; let h = null;
  if (img) try {
    const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'); x.drawImage(img, 0, 0, n, n); const d = x.getImageData(0, 0, n, n).data;
    h = new Float32Array(n * n); for (let i = 0; i < n * n; i++) h[i] = (d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114) / 255; h = seamless(h, n);
  } catch (e) { h = null; }
  if (!h) { h = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = G.f(x / n, y / n); }
  return (cache[name] = pack(h, n));
}

export function setupDetail(lv, maxAniso) { level = lv | 0; aniso = Math.max(1, Math.min(4, maxAniso || 1)); }
export function detailLevel() { return level; }
// Image embarquée qui remplace le dessin par le code (à appeler avant le premier matériau).
export function detailImage(name, img) { if (GEN[name]) images[name] = img; }

const VS = {
  monde: '{ vec4 dP = vec4( transformed, 1.0 );\n#ifdef USE_INSTANCING\n dP = instanceMatrix * dP;\n#endif\n vDP = ( modelMatrix * dP ).xyz; }',
  // L'échelle de l'objet est lue dans sa matrice : le grain garde la même taille en mètres quel que soit le modèle, et il suit l'objet qui bouge.
  objet: '{ float dS = length( modelMatrix[ 0 ].xyz );\n#ifdef USE_INSTANCING\n dS *= length( instanceMatrix[ 0 ].xyz );\n#endif\n vDP = transformed * ( dS * uDS ); }',
};
const FS_COLOR = `
{
  vec3 dN = cross( dFdx( vDP ), dFdy( vDP ) );
  vec3 dA = abs( dN );
  float dM = max( dA.x, max( dA.y, dA.z ) );
  vec3 dW = dM > 0.0 ? dA / dM : vec3( 0.0, 1.0, 0.0 );
  dW = dW * dW * dW;
  dW /= ( dW.x + dW.y + dW.z );
  vec4 dX = texture2D( uDB, vDP.zy * uDK.y );
  vec4 dY = texture2D( uDA, vDP.xz * uDK.x );
  vec4 dZ = texture2D( uDB, vDP.xy * uDK.y );
  dG = dX.r * dW.x + dY.r * dW.y + dZ.r * dW.z;
  dGrad = vec3( 0.0, dX.b - 0.5, dX.g - 0.5 ) * dW.x + vec3( dY.g - 0.5, 0.0, dY.b - 0.5 ) * dW.y + vec3( dZ.g - 0.5, dZ.b - 0.5, 0.0 ) * dW.z;
  diffuseColor.rgb *= 1.0 + uDK.z * ( dG * 2.0 - 1.0 );
}`;
const FS_ROUGH = '\nroughnessFactor = clamp( roughnessFactor - uDK.z * ( dG - 0.5 ), 0.05, 1.0 );';
// Relief : la normale penche selon la pente lue dans la texture. La pente est connue dans le repère du grain ; elle est ramenée
// dans celui de la vue par les dérivées d'écran des deux positions, ce qui reste exact pour un personnage animé ou un objet instancié.
// Déterminant, longueur et bornes sont vérifiés avant chaque division et chaque normalisation.
const FS_BUMP = `
{
  vec3 dPx = dFdx( vDP ), dPy = dFdy( vDP );
  float dE = dot( dPx, dPx ), dC = dot( dPx, dPy ), dH = dot( dPy, dPy ), dDet = dE * dH - dC * dC;
  if ( dDet > 1e-20 ) {
    float dU = dot( dGrad, dPx ), dV = dot( dGrad, dPy );
    vec3 dT = clamp( ( ( dH * dU - dC * dV ) * dFdx( vViewPosition ) + ( dE * dV - dC * dU ) * dFdy( vViewPosition ) ) / dDet, vec3( -2.0 ), vec3( 2.0 ) );
    vec3 dQ = normal + uDK.w * dT;
    float dL = dot( dQ, dQ );
    if ( dL > 1e-6 ) normal = dQ * inversesqrt( dL );
  }
}`;
// Liseré : le bord d'un personnage vu de biais prend la couleur du ciel. Cube d'une valeur bornée entre 0 et 1, sans pow().
const FS_RIM = '\n{ float dE = dot( vViewPosition, vViewPosition ); float dF = dE > 0.0 ? clamp( 1.0 - abs( dot( vViewPosition, normal ) ) * inversesqrt( dE ), 0.0, 1.0 ) : 0.0; totalEmissiveRadiance += uDR * ( dF * dF * dF ); }';

function put(src, mark, add, before) { if (src.indexOf(mark) < 0) throw new Error('repère de shader absent : ' + mark); return src.replace(mark, before ? add + '\n' + mark : mark + add); }

// Pose le grain sur un MeshStandardMaterial. mode 'monde' : objets fixes, la texture ne se coupe pas d'un objet à l'autre.
// mode 'objet' (par défaut) : la texture suit l'objet ; scale convertit les unités du modèle en mètres pour les personnages à squelette.
export function applyDetail(mat, kind, opt = {}) {
  const K = KINDS[kind]; if (!level || !K || !mat || !mat.isMeshStandardMaterial) return mat;
  const mode = opt.mode === 'monde' ? 'monde' : 'objet', bump = level > 1 && K.bump > 0, rim = K.rim ? 1 : 0, scale = opt.scale || 1;
  const U = { uDA: { value: tex(K.a) }, uDB: { value: tex(K.b || K.a) }, uDK: { value: new THREE.Vector4(K.sa, K.sb || K.sa, K.k, K.bump) }, uDS: { value: scale }, uDR: { value: new THREE.Color(RIM).multiplyScalar(K.rim || 0) } };
  mat.userData.detail = { kind, mode, scale };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = put(put(sh.vertexShader, '#include <common>', '\nvarying vec3 vDP;\nuniform float uDS;'), '#include <begin_vertex>', '\n' + VS[mode]);
    let f = put(sh.fragmentShader, '#include <common>', '\nvarying vec3 vDP;\nuniform sampler2D uDA;\nuniform sampler2D uDB;\nuniform vec4 uDK;\nuniform vec3 uDR;\nfloat dG;\nvec3 dGrad;');
    f = put(f, '#include <color_fragment>', FS_COLOR); f = put(f, '#include <roughnessmap_fragment>', FS_ROUGH);
    if (bump) f = put(f, '#include <normal_fragment_maps>', FS_BUMP);
    if (rim) f = put(f, '#include <emissivemap_fragment>', FS_RIM);
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => 'grain:' + mode + (bump ? 'b' : '') + (rim ? 'r' : '');
  mat.needsUpdate = true; return mat;
}
// clone() ne recopie pas onBeforeCompile : le grain est reposé d'après la note laissée dans userData.
export function dclone(mat) { const c = mat.clone(), d = mat.userData && mat.userData.detail; return d ? applyDetail(c, d.kind, d) : c; }

// Surface d'un sous-maillage de modèle, d'après le nom du modèle et celui de son matériau d'origine.
export function kindOf(model, mat, skinned) {
  if (/^(crystal|gem_|k_coin|k_cloud|k_flag|blaster|robot_flyer|jelly_flyer)/.test(model)) return null;
  if (skinned) return model === 'hooded_adventurer' ? (/Skin/.test(mat) ? 'chair' : /Metal|Gold/.test(mat) ? 'metal' : 'toile') : /Eye|Hooves/.test(mat) ? null : 'poil';
  if (/^k_platform/.test(model)) return 'sol';
  if (/^(k_grass|bush|flower|mushroom)/.test(model) || /leaf|grass/i.test(mat)) return 'herbe';
  if (model === 'tent') return /colorRed/.test(mat) ? 'toile' : 'bois';
  if (/wood|bark/i.test(mat)) return 'bois';
  if (/stone|rock|dirt/i.test(mat)) return 'roche';
  if (/metal|steel|dark|black|atlas/i.test(mat)) return 'metal';
  return null;
}
