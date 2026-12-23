// Assemble le jeu en un seul fichier HTML autonome : code + three.js + modèles, sons et texture en base64.
// Usage : node build.mjs   (produit dist/index.html, autonome, et docs/ pour GitHub Pages : même jeu + manifeste et icônes)
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const b64dir = (dir, ext) => Object.fromEntries(fs.readdirSync(path.join(root, dir)).filter(f => f.endsWith(ext)).sort().map(f => [f.slice(0, -ext.length), fs.readFileSync(path.join(root, dir, f)).toString('base64')]));

const MIME = { webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png' };
const dataUri = f => `data:${MIME[f.split('.').pop().toLowerCase()]};base64,${fs.readFileSync(path.join(root, 'assets/tex', f)).toString('base64')}`;
const texFiles = fs.readdirSync(path.join(root, 'assets/tex')).filter(f => MIME[f.split('.').pop().toLowerCase()]).sort();
// Images facultatives : detail_<nom>.* remplace le grain dessiné par le code (herbe, roche, peau, toile, bois, metal) ; tente.* habille le panneau de la tente.
const detail = Object.fromEntries(texFiles.filter(f => f.startsWith('detail_')).map(f => [f.slice(7, f.lastIndexOf('.')), dataUri(f)]));
const tente = texFiles.find(f => f.startsWith('tente.'));
const assets = { models: b64dir('assets/models', '.glb'), audio: b64dir('assets/audio', '.ogg'), tex: { cloud: fs.readFileSync(path.join(root, 'assets/tex/cloud.webp')).toString('base64'), detail } };
const res = await build({
  entryPoints: [path.join(root, 'src/main.js')], bundle: true, format: 'iife', minify: !process.argv.includes('--dev'), write: false, target: 'es2019', supported: { bigint: true }, // BigInt (Chrome 67) sert aux signatures du multijoueur
  // lisible par Chrome 74 (WebView Android de 2019) : ni ?. ni ?? legalComments: 'none',
  alias: { 'three/addons': path.join(root, 'node_modules/three/examples/jsm') },
});
const esc = s => s.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
// La page de diagnostic est embarquée telle quelle : le jeu l'affiche à la demande quand WebGL 2 manque.
const diag = fs.readFileSync(path.join(root, 'web/diag.html'), 'utf8');
const js = esc(res.outputFiles[0].text), data = esc('window.__LUMEN_ASSETS__=' + JSON.stringify(assets) + ';window.__LUMEN_DIAG__=' + JSON.stringify(diag) + ';');
let html = fs.readFileSync(path.join(root, 'src/index.html'), 'utf8');
if (!html.includes('/*__ASSETS__*/') || !html.includes('/*__BUNDLE__*/')) throw new Error('repères absents du gabarit');
html = html.replace('/*__ASSETS__*/', () => data).replace('/*__BUNDLE__*/', () => js);
if (!html.includes('/*__TENTE__*/')) throw new Error('repère TENTE absent du gabarit');
// Avec l'image, c'est tout l'écran de l'énigme qui montre l'intérieur de la tente ; le panneau reste sombre pour la lecture.
html = html.replace('/*__TENTE__*/', () => tente ? `#stele.tente{background:linear-gradient(rgba(10,8,6,.25),rgba(10,8,6,.5)),url(${dataUri(tente)}) center/cover no-repeat;backdrop-filter:none;-webkit-backdrop-filter:none}#stele.tente .panel{background:rgba(22,15,9,.9)}` : '');
if (!html.includes('<!--HEAD-->')) throw new Error('repère HEAD absent du gabarit');
// Version hébergée : le manifeste et les icônes permettent d'installer le jeu sur l'écran d'accueil d'un téléphone.
const pagesHead = '<link rel="manifest" href="manifest.webmanifest">\n<link rel="icon" type="image/png" href="icon-192.png">\n<link rel="apple-touch-icon" href="icon-180.png">';
const pages = html.replace('<!--HEAD-->', () => pagesHead);
html = html.replace('<!--HEAD-->', '');
fs.mkdirSync(path.join(root, 'docs'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/index.html'), html);
fs.writeFileSync(path.join(root, 'docs/index.html'), pages);
for (const f of fs.readdirSync(path.join(root, 'web'))) fs.copyFileSync(path.join(root, 'web', f), path.join(root, 'docs', f));
console.log(`dist/index.html : ${(html.length / 1048576).toFixed(2)} Mo (code ${(js.length / 1024).toFixed(0)} ko, ${Object.keys(assets.models).length} modèles, ${Object.keys(assets.audio).length} sons)`);
