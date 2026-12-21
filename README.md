# LUMEN — Ascension

Jeu 3D à la première personne, jouable dans le navigateur. On récolte des éclats de lumière sur des îles flottantes, on les vend à la Balise, on achète de meilleurs outils et de quoi sauter plus loin, puis on monte rallumer le Phare. Quatre Gardiens tiennent le parcours, le Phare rallumé ouvre un Passage vers un archipel tiré au hasard, et une course en ligne oppose plusieurs joueurs.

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
| Planer (une fois gagné) | Espace maintenu en l'air | bouton Saut maintenu |
| Pause, options | Échap | bouton en haut à droite |

La partie s'enregistre seule dans le navigateur (JSON, `localStorage`). Le menu Sauvegarde permet de copier ce JSON ou d'en charger un.

## Gardiens et archipels suivants

Trois Gardiens attendent sur le parcours, un quatrième au sommet. Ils ne se frappent pas directement : des éclats tournent autour d'eux et alimentent leur bouclier. On brise les éclats, le cœur descend, on le frappe, et le cycle recommence deux à quatre fois. Leurs ondes se sautent, leurs orbes s'évitent d'un pas de côté. Un coup reçu repousse et fait tomber une partie du sac, qu'on peut ramasser ; il n'y a pas de points de vie.

| Gardien | Île | Ce qu'il donne |
|---|---|---|
| Gardien du Verger | le Verger gris | Résonance : un cristal brisé entame ses voisins |
| Gardien de la Nef | la Nef brisée | Rappel : après une chute, la Balise repose le joueur sur la dernière île atteinte |
| Gardien du Dépôt | le Dépôt | Plané : Saut maintenu en l'air ralentit la chute |
| Le Verrou de Vehl | le sommet | tient le Phare éteint tant qu'il n'est pas vaincu |

Les trois premiers sont facultatifs. Aucun de ces bonus ne s'achète.

Le Phare rallumé, un Passage s'ouvre au sommet. Il mène à un nouvel archipel tiré au hasard : îles déplacées, autre palette, cristaux et Gardiens trois fois plus résistants à chaque archipel, gains en proportion. Outils, améliorations, bonus et Flux sont conservés. La Surcharge, vendue à la Balise une fois la Foreuse acquise, augmente la puissance de moitié à chaque niveau et n'a pas de niveau maximal. Dans les archipels suivants, les Gardiens du parcours versent une prime en Flux à la place d'un bonus.

## Multijoueur : course au Phare

1. Écran-titre, « Multijoueur », un pseudo, « Créer un salon ».
2. Le jeu affiche un code de quatre lettres et un lien. Les autres joueurs ouvrent le lien, ou saisissent le code dans « Rejoindre un salon ».
3. N'importe quel joueur du salon lance la course. Tous partent ensemble, après un décompte, sur le même archipel tiré au hasard, avec le même équipement.
4. Le premier arrivé sur l'île du Phare l'emporte. Les autres ont 45 secondes pour finir.

Un salon relie au plus huit joueurs. Chaque joueur voit les avatars des autres avec leur pseudo, jamais le sien : la vue reste à la première personne. Points par manche : 10, 6, 4, 3, 2, 1 selon l'ordre d'arrivée, rien sans arriver. Ils s'additionnent d'une manche à l'autre et restent enregistrés dans le navigateur. La partie solo n'est pas touchée par une course.

### Comment ça tient dans l'offre gratuite de GitHub

GitHub Pages ne sert que la page, comme avant ; il n'y a ni serveur de jeu ni compte à créer. Les navigateurs d'un même salon se trouvent par des relais publics et gratuits (protocole Nostr, messages éphémères), puis échangent leurs positions directement entre eux (WebRTC), dix fois par seconde. Les relais ne voient que la poignée de main, chiffrée avec une clef tirée du code du salon. Le classement repose sur le temps de course mesuré par chaque joueur, pas sur l'ordre d'arrivée des messages.

Ce que cela implique :

- Les relais et les serveurs STUN (Google, Cloudflare) sont des services tiers, sans garantie. Si un relais refuse ou ne répond pas, le jeu passe par les autres et l'indique dans le salon.
- La liaison est directe : les joueurs d'un salon peuvent connaître l'adresse IP les uns des autres, comme dans tout jeu en pair à pair. À réserver aux gens à qui l'on donne le code.
- Il n'y a pas de relais de secours (TURN). Certains réseaux d'entreprise et certaines connexions mobiles empêchent la liaison directe ; ces joueurs restent « en attente ».
- Le multijoueur est prévu pour la version en ligne (https). Depuis le fichier ouvert sur le disque, il n'y a pas de lien d'invitation, seulement le code, et la liaison n'est pas garantie.
- Rien n'empêche un joueur de tricher : chaque navigateur annonce son propre temps.

`?relais=wss://un.relais,wss://un.autre` remplace la liste des relais. `?local` relie les onglets d'un même navigateur sans passer par le réseau (essais).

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

Essais des ajouts de décembre 2026 : `node tools/t1.mjs boss` fait battre les quatre Gardiens par un robot, vérifie les trois bonus, le verrou du Phare, le Passage et la Surcharge ; `GRAINES=3,8,21 node tools/t1.mjs paths` fait parcourir au robot les archipels tirés de ces graines ; `node tools/multi_test.mjs` joue deux manches à deux joueurs dans deux pages. Par défaut les deux pages se parlent par `?local`. Pour la vraie mise en relation, lancer `node tools/relais_local.mjs` (relais Nostr local qui vérifie les signatures) puis `RELAIS=ws://127.0.0.1:8124 node tools/multi_test.mjs` ; `VIEUX=1` y ajoute les restrictions de Chrome 74. `MOBILE=1 Q=local node tools/t1.mjs salon` contrôle le salon et la course sur un écran de téléphone. Les relais publics ont été essayés une fois à la main depuis la version en ligne (21/12/2026, deux onglets d'un même Mac : sept relais joints, liaison en 7 secondes, course complète). La liaison entre deux réseaux différents n'est couverte par aucun essai.

Deux essais surveillent le rendu sur les cartes Apple, où `pow()` d'une base négative rend NaN alors que le rendu logiciel de Chrome rend un nombre fini : `EMU=1 node tools/t1.mjs nan` reproduit ce comportement et compte les pixels invalides de l'image HDR vue par vue (attendu : 0), `node tools/t1.mjs guard` force un halo à émettre une valeur invalide et vérifie que le reste de l'écran reste intact.

## Crédits

Modèles et sons : Quaternius et Kenney (CC0). Moteur : three.js (MIT). Signatures du multijoueur : @noble/secp256k1 (MIT). Détail dans `CREDITS.md`.
