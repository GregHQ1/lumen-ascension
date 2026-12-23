# LUMEN — Ascension : crédits et licences

Le jeu tient dans un seul fichier (`dist/index.html`, ou `docs/index.html` pour la version en ligne). Le code, les modèles, les sons et la texture y sont embarqués. En solo il n'appelle aucun serveur ; le multijoueur, lui, joint des services tiers (voir plus bas).

## Assets (tous CC0 1.0, domaine public)

- **Quaternius** (quaternius.com) : personnage encapuchonné, cinq créatures humanoïdes animées pour les sentinelles et les Gardiens (yéti, démon bleu, ninja, extraterrestre, orque ; recolorées en deux tons pastel au chargement), créatures volantes, cerf, renard, armes (hachette, épées), cristaux, arbres, rochers, colonnes, obélisque, vaisseaux, générateurs, décor de camp. Récupérés via le paquet npm `@netforge/asset-library-files` 0.2.0, dont le fichier NOTICE liste les sources pack par pack.
- **Kenney** (kenney.nl) : blaster (Blaster Kit), plateformes, nuage, herbes, pièces et sons du « Starter Kit 3D Platformer » (dépôt GitHub KenneyNL/Starter-Kit-3D-Platformer, assets CC0, code du kit sous MIT et non utilisé ici), sons d'impact et d'interface (même paquet npm).
- **pmndrs/assets** 1.7.0 (CC0) : texture de nuage `cloud.webp`.

Le CC0 n'impose pas de crédit ; il est donné quand même.

## Code

- **three.js** r187, licence MIT (moteur de rendu, chargeur glTF, post-traitement).
- **@noble/secp256k1** 3.3.0 (Paul Miller), licence MIT : signatures de Schnorr des messages de mise en relation.
- La liste des relais par défaut et le principe de la mise en relation (messages Nostr éphémères, puis WebRTC) viennent de la bibliothèque **Trystero** (Dan Motzenbecker, MIT). Son code n'est pas embarqué.
- Tout le reste (`src/`) est écrit pour ce projet.

## Services tiers joints par le multijoueur

- Relais Nostr publics : relay.primal.net, relay.snort.social, relay.nostr.net, yabu.me, relay.ditto.pub, relay.mostro.network, nostr-01.yakihonne.com. Ils transportent la poignée de main chiffrée, rien d'autre.
- Serveurs STUN de Google et de Cloudflare : ils indiquent à chaque navigateur son adresse publique pour la liaison directe.

Ces services sont gratuits, tenus par des tiers et sans engagement de leur part. Les outils d'essai utilisent en plus `ws` (MIT) et `nostr-tools` (Unlicense), non embarqués dans le jeu.

## Ce qui est généré à l'exécution

La musique, le vent, les cloches et les souffles sont synthétisés par WebAudio. La voix de l'Intendant Vehl et celle de Lumen passent par la synthèse vocale du navigateur ; les sous-titres restent si elle est absente.

## Préparation des modèles

`tools/prep.mjs` décompresse les GLB (meshopt) et convertit leurs textures en couleurs de sommet, ce qui évite tout chargement d'image à l'exécution. `tools/prep_perso.mjs` fait de même pour les créatures animées, en gardant leur squelette et leurs animations.

## Reconstruire

```
npm install        # three, esbuild, gltf-transform, sharp (voir package.json)
node build.mjs     # produit dist/index.html (autonome) et docs/ (version en ligne)
```

Cinq images ont été générées avec Higgsfield le 23 décembre 2026 pour ce jeu, à partir de descriptions écrites pour l'occasion : herbe, roche, peau écailleuse, toile (`assets/tex/detail_*.jpg`, réduites en niveaux de gris) et intérieur de tente (`assets/tex/tente.jpg`). Ce ne sont pas des assets CC0 : leur usage relève des conditions de Higgsfield, dont le centre d'aide indique (page consultée le 23 décembre 2026) que l'utilisateur est propriétaire de ce qu'il génère et que l'usage commercial n'est pas restreint, quelle que soit l'offre : https://higgsfield.ai/creator-hub/help-center/account-and-privacy/who-owns-my-generations-and-can-i-use-them-commercially Le grain du bois, du métal et de la peau du personnage est dessiné par le code du jeu (`src/detail.js`, bruit périodique).

Essais sans tête (Chrome + Playwright, serveur local sur le port 8123) : `node tools/t1.mjs loop|paths|gate|menus|audio|feel|views|bob|boss|foes|grap|tour`, `MOBILE=1 node tools/t1.mjs mobile` pour l'écran tactile, `node tools/multi_test.mjs` pour la course, `node tools/coop_test.mjs` pour l'histoire à plusieurs, `node tools/duel_test.mjs` pour le duel.
