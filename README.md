# LUMEN — Ascension

Jeu 3D à la première personne, jouable dans le navigateur. On récolte des éclats de lumière sur des îles flottantes, on les vend à la Balise, on achète de meilleurs outils et de quoi sauter plus loin, puis on monte rallumer le Phare.

**Jouer : https://greghq1.github.io/lumen-ascension/**

## Commandes

| | Ordinateur | Téléphone (à l'horizontale) |
|---|---|---|
| Se déplacer | ZQSD (ou WASD), Maj pour courir | manette sous le pouce gauche, à fond pour courir |
| Regarder | souris | glisser le pouce droit |
| Sauter | Espace | bouton Saut |
| Récolter | clic gauche maintenu | bouton Récolter maintenu (il sert aussi à viser) |
| Vendre, acheter, lire | E | toucher l'invite à l'écran |
| Ruée (une fois achetée) | F ou clic droit | bouton Ruée |
| Pause, options | Échap | bouton en haut à droite |

La partie s'enregistre seule dans le navigateur (JSON, `localStorage`). Le menu Sauvegarde permet de copier ce JSON ou d'en charger un.

Sur iPhone, Safari n'offre pas le plein écran aux pages web : « Partager », puis « Sur l'écran d'accueil » lance le jeu sans les barres du navigateur.

## Contenu du dépôt

- `docs/` : la version en ligne, servie par GitHub Pages (un seul `index.html` autonome, le manifeste et les icônes).
- `src/` : le code du jeu (three.js, sans framework).
- `assets/` : modèles, sons et texture déjà préparés (CC0, voir `CREDITS.md`).
- `web/` : manifeste et icônes copiés dans `docs/` à la construction.
- `tools/` : préparation des modèles, icônes, essais automatisés.

## Reconstruire

```
npm install
node build.mjs
```

`build.mjs` écrit `dist/index.html` (fichier autonome, à ouvrir directement) et `docs/` (version en ligne). Pour publier une modification : reconstruire, puis valider `docs/`.

Les essais de `tools/t1.mjs` pilotent Chrome avec Playwright ; les chemins vers Chrome et Playwright en tête du fichier sont ceux de la machine où ils ont été écrits.

Le jeu tourne aussi sur les navigateurs de 2019-2020, dont le WebView Chrome 74 de tablettes Android encore en service : `src/compat.js` fournit les deux classes que three.js appelle et qu'ils n'ont pas (`WeakRef`, `FinalizationRegistry`), le code est compilé en ES2019 et la feuille de style évite `inset`, le `gap` des conteneurs flex, `min()` et `clamp()` sans valeur de repli. `node tools/vieux_test.mjs` relance le jeu dans un Chrome privé de ce que la version 74 ne connaît pas (fonctions JavaScript et déclarations CSS) ; ce n'est pas un vrai Chrome 74, seul l'appareil tranche. Une erreur JavaScript s'affiche à l'écran, et le menu Pause donne la fluidité mesurée.

Le jeu demande WebGL 2. `web/diag.html` (en ligne : `diag.html`) affiche ce que le navigateur d'un appareil prend en charge : version, WebGL 1 et 2, puce graphique, vitesse du dessin 2D. Elle mesure aussi une scène 3D d'essai en WebGL 1 (63 000 puis 159 000 triangles, sans ombres ni effets) pour juger si une version allégée tiendrait sur un appareil qui refuse WebGL 2. Elle est écrite en ES5 pour s'ouvrir sur les navigateurs anciens ; Elle est aussi embarquée dans le fichier du jeu : quand WebGL 2 manque, le message d'échec propose un bouton « Mesurer cet appareil » qui l'affiche à la même adresse, utile sur les navigateurs filtrés qui n'autorisent que celle du jeu. `node tools/diag_test.mjs` vérifie la page dans trois situations, et `JEU=1 node tools/diag_test.mjs` le passage par le jeu.

Deux essais surveillent le rendu sur les cartes Apple, où `pow()` d'une base négative rend NaN alors que le rendu logiciel de Chrome rend un nombre fini : `EMU=1 node tools/t1.mjs nan` reproduit ce comportement et compte les pixels invalides de l'image HDR vue par vue (attendu : 0), `node tools/t1.mjs guard` force un halo à émettre une valeur invalide et vérifie que le reste de l'écran reste intact.

## Crédits

Modèles et sons : Quaternius et Kenney (CC0). Moteur : three.js (MIT). Détail dans `CREDITS.md`.
