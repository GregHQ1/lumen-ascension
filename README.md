# LUMEN — Ascension

Jeu 3D à la première personne, jouable dans le navigateur. On récolte des éclats de lumière sur des îles flottantes, on les vend à la Balise, on achète de meilleurs outils et de quoi sauter plus loin, puis on monte rallumer le Phare. Quatre Gardiens tiennent le parcours, des sentinelles gardent les îles, le Phare rallumé ouvre un Passage vers un archipel tiré au hasard. À plusieurs, on joue l'histoire ensemble ou on fait la course.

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
| Onde de choc (une fois achetée) | R | bouton Onde |
| Grappin (une fois acheté) | G, près du bord de l'île | bouton Grappin, allumé quand une ancre est à portée (inutile de viser) |
| Couper ou remettre le drone | T | bouton Drone |
| Répondre à une énigme (Stèle, tente, borne) | 1, 2, 3, 4 ou clic | toucher la réponse |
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

## Sentinelles, bouclier, boosts et gadgets

Des sentinelles gardent les îles : cinq espèces humanoïdes (Sentinelle pâle, Rôdeur des ruines, Lame grise, Cornu des vergers, Brise-roc), une par archipel, teintées en deux tons pastel. Elles approchent, lèvent le bras pendant une demi-seconde (un anneau au sol marque la zone), puis frappent. Un coup repousse et fait tomber une partie du sac. On les bat avec l'outil, comme un cristal ; elles lâchent des éclats et reviennent au bout de 70 secondes. Les Gardiens sont les mêmes espèces en géants de 4,6 m (7,2 m pour le Verrou de Vehl).

La Stèle des Veilleurs, près de la Balise, donne un bouclier contre une énigme de calcul (niveau 10 à 12 ans, programme de sixième au plus : opérations, suites, fractions simples, périmètre et aire, pourcentages, durées, proportionnalité ; les questions montent d'un cran à chacun des quatre premiers archipels). Quatre réponses proposées. Une erreur affiche la solution et propose une autre énigme, sans pénalité. Le bouclier encaisse 3 coups dans le premier archipel, un de plus à chaque archipel, 6 au plus ; tant qu'il tient, un coup ne repousse pas et ne vide pas le sac. Il se recharge à la Stèle et repart de zéro à chaque archipel.

Deux boosts s'achètent à la Balise avec le Flux du jeu, pour 3 minutes : Afflux (chaque éclat ramassé compte double à la vente) et Ardeur (l'outil frappe deux fois plus fort, les cristaux repoussent trois fois plus vite). Leur prix suit le palier de la Balise : 25 et 20 ◈ au départ, 4 500 et 4 000 ◈ au dernier palier. Il n'y a aucun achat en argent réel.

Un gadget se débloque à chaque palier de la Balise, un quatrième au deuxième archipel :

| Gadget | Débloqué | Effet |
|---|---|---|
| Drone récolteur | palier 1 | suit le joueur, attire les éclats, entame le cristal visé ; se coupe et se remet d'une touche, le choix est enregistré |
| Onde de choc | palier 2 | frappe tout ce qui se trouve autour, cristaux et sentinelles |
| Grappin de Flux | palier 3 | tire le joueur jusqu'à l'île suivante, une île à la fois : il ne prend que les ancres qui quittent l'île où l'on se tient, depuis son bord, puis se recharge 8 secondes après l'atterrissage |
| Relais de poche | archipel 2 | vend le sac à distance, sans redescendre à la Balise |

## Ce qui change d'un archipel à l'autre

Chaque archipel tiré au hasard combine une silhouette (tour, plateau large, spirale), une loi, une espèce d'adversaires et un défi. Les sept lois : Air léger (on saute plus haut), Cristaux géants, Nuit des Veilleurs, Garnison (deux fois plus de sentinelles), Courants ascendants (des colonnes d'air portent d'une île à l'autre), Essaim (cristaux petits et nombreux), Brume dorée. Silhouette, loi, espèce et mission tournent chacune à leur rythme.

Chaque archipel donne une mission différente de la précédente, affichée sous l'objectif et payée en Flux (une part du prix du Phare) : vaincre 6 sentinelles, réveiller 4 sceaux des Veilleurs posés sur quatre îles, vaincre 3 Gardiens, répondre juste à 3 bornes à énigme, briser 3 Cœurs de Veilleur signalés par une colonne rose, ou réussir l'épreuve du sablier (rejoindre une île donnée en temps limité). Les six missions se suivent dans cet ordre, d'archipel en archipel.

La tente du premier terrain s'ouvre avec E. Elle pose une énigme en deux étapes (niveau 10 à 12 ans), une seule tentative. Une bonne réponse rend invincible 60 secondes : aucun coup ne repousse ni ne vide le sac. La tente se rouvre 3 minutes plus tard, 45 secondes après une erreur.

## Multijoueur

### Histoire à plusieurs

Dans un salon, « Jouer l'histoire ensemble » emmène tous les joueurs présents dans la partie de celui qui clique : il devient l'hôte et sa partie devient celle du groupe. Les autres peuvent rejoindre en cours de route depuis le salon.

- En commun : le Flux, les outils, les améliorations, les gadgets, les paliers de la Balise, les Gardiens vaincus et leurs bonus, le défi, le Phare, le Passage. Une vente ou un achat de n'importe quel joueur compte pour tous.
- À chacun : son sac, son bouclier, ses boosts et ses cristaux.
- Sentinelles et Gardiens sont les mêmes pour tous : l'hôte les anime et diffuse leur état huit fois par seconde, chaque coup porté par un invité lui est transmis, et les éclats lâchés vont à chacun selon les dégâts qu'il a faits.
- Le Passage emmène tout le groupe sur le même archipel.
- La partie est enregistrée chez l'hôte seulement. Un invité retrouve sa partie solo intacte en quittant ; ce que son sac contenait à ce moment est perdu.
- Si l'hôte quitte ou perd la liaison, l'histoire s'arrête pour les invités, qui reviennent au salon.

### Course au Phare

1. Écran-titre, « Multijoueur », un pseudo, « Créer un salon ».
2. Le jeu affiche un code de quatre lettres et un lien. Les autres joueurs ouvrent le lien, ou saisissent le code dans « Rejoindre un salon ».
3. N'importe quel joueur du salon lance la course. Tous partent ensemble, après un décompte, sur le même archipel tiré au hasard, avec le même équipement.
4. Le premier arrivé sur l'île du Phare l'emporte. Les autres ont 45 secondes pour finir.

Un salon relie au plus huit joueurs. Chaque joueur voit les avatars des autres avec leur pseudo, jamais le sien : la vue reste à la première personne. Points par manche : 10, 6, 4, 3, 2, 1 selon l'ordre d'arrivée, rien sans arriver. Ils s'additionnent d'une manche à l'autre et restent enregistrés dans le navigateur. La partie solo n'est pas touchée par une course. Il n'y a pas de sentinelles en course.

### Duel

« Lancer un duel » envoie les joueurs du salon sur un archipel tiré au hasard pour quatre minutes. Chacun part avec 100 points de vie, et ces points sont le score : le plus haut total à la fin l'emporte.

- Un coup d'outil reçu retire 12 points, une chute 15.
- Huit stèles posent une énigme de calcul (niveau 10 à 12 ans). Une bonne réponse rend 20, 25 ou 30 points selon la difficulté, une erreur en retire 5. Un joueur est protégé pendant qu'il répond.
- Briser un cristal rend 3 points.
- À zéro, le joueur est hors jeu 4 secondes, revient au départ avec 30 points, et celui qui l'a mis hors jeu en gagne 20.

Le classement donne les mêmes points de manche que la course (10, 6, 4, 3, 2, 1).

### Comment ça tient dans l'offre gratuite de GitHub

GitHub Pages ne sert que la page, comme avant ; il n'y a ni serveur de jeu ni compte à créer. Les navigateurs d'un même salon se trouvent par des relais publics et gratuits (protocole Nostr, messages éphémères), puis échangent leurs positions directement entre eux (WebRTC), quinze fois par seconde, sur un canal sans retransmission : un paquet perdu est remplacé par le suivant au lieu de retarder les autres. Chaque avatar est affiché 120 millisecondes en arrière, par interpolation entre deux positions reçues, ce qui lui donne un déplacement régulier ; ses gestes (coup d'outil, ruée, onde, grappin, coup reçu) voyagent dans le même paquet. Pendant une partie à plusieurs, le menu Pause n'arrête plus le monde. Les relais ne voient que la poignée de main, chiffrée avec une clef tirée du code du salon. Le classement repose sur le temps de course mesuré par chaque joueur, pas sur l'ordre d'arrivée des messages.

Ce que cela implique :

- Les relais et les serveurs STUN (Google, Cloudflare) sont des services tiers, sans garantie. Si un relais refuse ou ne répond pas, le jeu passe par les autres et l'indique dans le salon.
- La liaison est directe : les joueurs d'un salon peuvent connaître l'adresse IP les uns des autres, comme dans tout jeu en pair à pair. À réserver aux gens à qui l'on donne le code.
- Il n'y a pas de relais de secours (TURN). Certains réseaux d'entreprise et certaines connexions mobiles empêchent la liaison directe ; ces joueurs restent « en attente ».
- Le multijoueur est prévu pour la version en ligne (https). Depuis le fichier ouvert sur le disque, il n'y a pas de lien d'invitation, seulement le code, et la liaison n'est pas garantie.
- Rien n'empêche un joueur de tricher : chaque navigateur annonce son propre temps en course, et ses ventes en histoire (l'hôte écarte seulement les montants impossibles).

`?relais=wss://un.relais,wss://un.autre` remplace la liste des relais. `?local` relie les onglets d'un même navigateur sans passer par le réseau (essais).

Sur iPhone, Safari n'offre pas le plein écran aux pages web : « Partager », puis « Sur l'écran d'accueil » lance le jeu sans les barres du navigateur.

## Contenu du dépôt

- `docs/` : la version en ligne, servie par GitHub Pages (un seul `index.html` autonome, le manifeste et les icônes).
- `src/` : le code du jeu (three.js, sans framework).
- `assets/` : modèles, sons et texture déjà préparés (CC0, voir `CREDITS.md`).
- `web/` : manifeste et icônes copiés dans `docs/` à la construction.
- `tools/` : préparation des modèles, icônes, essais automatisés.

## Grain des surfaces et qualité

À partir de la qualité moyenne, une texture de détail en niveaux de gris module la couleur, la rugosité et (qualités haute et ultra) le relief des surfaces : herbe, roche, bois, métal, toile, pelage des créatures. Elle est projetée selon trois axes, sans coordonnées de texture (`src/detail.js`). L'herbe, la roche, la peau des sentinelles et des Gardiens et la toile viennent de quatre images générées avec Higgsfield, réduites en niveaux de gris (512 pixels de côté pour l'herbe et la roche, 256 pour les deux autres) et rendues raccordables au lancement. Le bois, le métal et la peau du personnage sont dessinés par le code. Les personnages reçoivent en plus un liseré de lumière sur leur contour. En qualité basse rien de cela n'est créé : la charge reste celle de la version précédente (230 appels de dessin et 192 000 triangles au départ).

Une image placée dans `assets/tex/` sous le nom `detail_herbe`, `detail_roche`, `detail_peau`, `detail_toile`, `detail_bois` ou `detail_metal` (webp, jpg ou png) remplace le dessin par le code à la reconstruction ; si elle manque, le code dessine le grain. `tente.*` est le fond de l'écran d'énigme de la tente : on y voit l'intérieur, lanterne, cartes et caisse de cristaux. Ces images ajoutent 0,6 Mo au fichier du jeu. En qualité basse elles ne sont pas décodées, sauf celle de la tente quand on y entre.

La qualité ultra ajoute des vols d'oiseaux, des papillons sur les îles, davantage d'îles lointaines, de nuages et de décor.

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

Essais de la mise à jour « adversaires et coopération » : `node tools/t1.mjs foes` (sentinelles, énigme, bouclier, boosts, gadgets), `GRAINES=2:3,3:8 node tools/t1.mjs grap` (chaque ancre du grappin), `GRAINES=2:3,3:8 node tools/t1.mjs paths` (chemins des archipels, avec leur loi), `N=2,3,4 node tools/t1.mjs tour` (vues d'ensemble), `node tools/coop_test.mjs` (histoire à deux joueurs dans deux pages : ventes, achats, Gardien, Phare, Passage, départs ; mêmes options `RELAIS=` et `VIEUX=1` que `multi_test.mjs`), `MOBILE=1 Q=local node tools/t1.mjs tactile` (nouveautés au doigt, `VUE=800x399` pour la fenêtre de la Kidicom).

Essais de la mise à jour « duel, grain et missions » : `node tools/duel_test.mjs` (duel à deux joueurs), `node tools/coop_test.mjs` (sentinelle et Gardien frappés par l'invité), `node tools/t1.mjs histoire` (tente, drone, grappin, six missions), `node tools/t1.mjs sites` (emplacements de mission sur 30 archipels), `node tools/t1.mjs grain` et `ultra` (captures et charge par qualité), `node tools/t1.mjs gros` (très gros plans du grain), `MOBILE=1 VUE=800x399 node tools/t1.mjs tente` (écran de la tente à la taille de la Kidicom).

## Crédits

Modèles et sons : Quaternius et Kenney (CC0). Moteur : three.js (MIT). Signatures du multijoueur : @noble/secp256k1 (MIT). Détail dans `CREDITS.md`.
