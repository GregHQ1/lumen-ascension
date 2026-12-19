// Produit les icônes de la version hébergée (web/icon-*.png) à partir d'un dessin vectoriel.
import sharp from 'sharp';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<defs><radialGradient id="g" cx="50%" cy="58%" r="70%"><stop offset="0" stop-color="#3a2f6e"/><stop offset=".6" stop-color="#151a3a"/><stop offset="1" stop-color="#0b1020"/></radialGradient>
<linearGradient id="c" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e6fbff"/><stop offset=".5" stop-color="#7fe9ff"/><stop offset="1" stop-color="#3aa7d8"/></linearGradient></defs>
<rect width="512" height="512" fill="url(#g)"/>
<ellipse cx="256" cy="392" rx="150" ry="26" fill="#ffc266" opacity=".28"/>
<path d="M256 96l92 140-92 160-92-160z" fill="url(#c)"/>
<path d="M256 96l92 140H164z" fill="#fff" opacity=".35"/><path d="M256 96v300l-92-160z" fill="#0b1020" opacity=".18"/>
<path d="M256 96l92 140-92 160-92-160z" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round" opacity=".85"/>
</svg>`;
for (const n of [180, 192, 512]) await sharp(Buffer.from(svg)).resize(n, n).png().toFile(path.join(out, `icon-${n}.png`));
console.log('icônes écrites dans web/');
