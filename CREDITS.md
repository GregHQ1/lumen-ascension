# LUMEN — Ascension : crédits et licences

Le jeu tient dans un seul fichier (`dist/index.html`, ou `docs/index.html` pour la version en ligne). Il n'appelle aucun serveur : le code, les modèles, les sons et la texture y sont embarqués.

## Assets (tous CC0 1.0, domaine public)

- **Quaternius** (quaternius.com) : personnage encapuchonné, créatures volantes, cerf, renard, armes (hachette, épées), cristaux, arbres, rochers, colonnes, obélisque, vaisseaux, générateurs, décor de camp. Récupérés via le paquet npm `@netforge/asset-library-files` 0.2.0, dont le fichier NOTICE liste les sources pack par pack.
- **Kenney** (kenney.nl) : blaster (Blaster Kit), plateformes, nuage, herbes, pièces et sons du « Starter Kit 3D Platformer » (dépôt GitHub KenneyNL/Starter-Kit-3D-Platformer, assets CC0, code du kit sous MIT et non utilisé ici), sons d'impact et d'interface (même paquet npm).
- **pmndrs/assets** 1.7.0 (CC0) : texture de nuage `cloud.webp`.

Le CC0 n'impose pas de crédit ; il est donné quand même.

## Code

- **three.js** r187, licence MIT (moteur de rendu, chargeur glTF, post-traitement).
- Tout le reste (`src/`) est écrit pour ce projet.

## Ce qui est généré à l'exécution

La musique, le vent, les cloches et les souffles sont synthétisés par WebAudio. La voix de l'Intendant Vehl et celle de Lumen passent par la synthèse vocale du navigateur ; les sous-titres restent si elle est absente.

## Préparation des modèles

`tools/prep.mjs` décompresse les GLB (meshopt) et convertit leurs textures en couleurs de sommet, ce qui évite tout chargement d'image à l'exécution.

## Reconstruire

```
npm install        # three, esbuild, gltf-transform, sharp (voir package.json)
node build.mjs     # produit dist/index.html (autonome) et docs/ (version en ligne)
```

Essais sans tête (Chrome + Playwright, serveur local sur le port 8123) : `node tools/t1.mjs loop|paths|gate|menus|audio|feel|views|bob`, et `MOBILE=1 node tools/t1.mjs mobile` pour l'écran tactile.
