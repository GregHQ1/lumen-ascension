// Données de jeu : outils, améliorations, cristaux, paliers de la Balise, récit.
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const smooth = t => t * t * (3 - 2 * t);
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// Au-delà du milliard (archipels lointains), le nombre est abrégé à trois chiffres, arrondi vers le bas : Md, B (billion), Bd (billiard), T (trillion).
export const fmt = n => { n = Math.floor(n); if (n >= 1e9) { const u = n >= 1e18 ? [1e18, 'T'] : n >= 1e15 ? [1e15, 'Bd'] : n >= 1e12 ? [1e12, 'B'] : [1e9, 'Md'], v = n / u[0], d = v < 10 ? 2 : v < 100 ? 1 : 0, k = Math.pow(10, d); return (Math.floor(v * k) / k).toFixed(d).replace('.', ',') + '\u202f' + u[1]; } return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f'); };

export const FLUX = '◈';

// Outils : chaque palier change le geste, pas seulement un chiffre.
export const TOOLS = [
  null,
  { id: 1, name: 'Hachette', model: 'axe', dmg: 1, swing: 0.40, reach: 3.6, cost: 0, desc: 'Un fer de récupération. 1 dégât par coup.' },
  { id: 2, name: 'Arclame', model: 'sword', dmg: 4, swing: 0.30, reach: 4.0, cost: 40, desc: 'Lame des Veilleurs. Coups rapides, 4 dégâts. Entame les éclats denses.' },
  { id: 3, name: 'Grande Arclame', model: 'greatsword', dmg: 16, swing: 0.36, reach: 4.6, cleave: 3.4, cost: 900, desc: 'Fauche tous les cristaux proches du point d\u2019impact. 16 dégâts.' },
  { id: 4, name: 'Foreuse à Flux', model: 'blaster_k', beam: true, dps: 140, reach: 18, cost: 9000, desc: 'Rayon continu à distance. Maintenir le clic.' },
];

export const CRYSTAL_ORDER = ['pale', 'vif', 'dense', 'solaire', 'coeur'];
export const CRYSTALS = {
  pale: { name: 'Éclat pâle', hp: 3, value: 1, shards: 3, tier: 1, color: 0x7fe9ff, emis: 0x1fb8e6, respawn: 22 },
  vif: { name: 'Éclat vif', hp: 6, value: 2, shards: 4, tier: 1, color: 0x8dffc4, emis: 0x1fd68a, respawn: 26 },
  dense: { name: 'Éclat dense', hp: 16, value: 8, shards: 4, tier: 2, color: 0xc19bff, emis: 0x7a3cff, respawn: 30 },
  solaire: { name: 'Éclat solaire', hp: 64, value: 60, shards: 5, tier: 3, color: 0xffd98a, emis: 0xff9a1f, respawn: 36 },
  coeur: { name: 'Cœur de Veilleur', hp: 320, value: 400, shards: 8, tier: 3, color: 0xffffff, emis: 0xbfe8ff, respawn: 120 },
};

export const UPGRADES = {
  sac: { name: 'Sac', model: 'chest', levels: [{ cap: 12 }, { cap: 30, cost: 30 }, { cap: 60, cost: 250 }, { cap: 120, cost: 1800 }, { cap: 250, cost: 9000 }], desc: l => `Porte ${l.cap} éclats avant de devoir rentrer.` },
  aimant: { name: 'Aimant', model: 'gem_pink', levels: [{ r: 3.2 }, { r: 6.5, cost: 80 }, { r: 13, cost: 1200 }], desc: l => `Attire les éclats à ${String(l.r).replace('.', ',')} m.` },
  bottes: { name: 'Bottes d\u2019Élan', model: 'rocket', levels: [{}, { cost: 150 }], desc: () => 'Un second saut en plein vol. Ouvre les îles hautes.' },
  dash: { name: 'Impulsion', model: 'generator', levels: [{}, { cost: 2500 }], desc: () => 'Ruée horizontale (clic droit ou F). Franchit les grands vides.' },
};

// Surcharge : amélioration sans plafond, proposée une fois la Foreuse acquise. Elle donne de quoi dépenser dans les archipels suivants.
export const FORGE = { name: 'Surcharge', model: 'crystal_rock', step: 1.5, cost: l => Math.round(12000 * Math.pow(2.4, l) / 1000) * 1000 };

// Boosts : achetés à la Balise, actifs trois minutes de jeu. Le prix suit le palier de la Balise et l'archipel (voir Game.boostCost).
export const BOOSTS = {
  afflux: { name: 'Afflux', model: 'k_coin', dur: 180, cost: [25, 120, 700, 4500], color: 0xffc266, desc: 'Pendant 3 minutes, chaque éclat ramassé compte double à la vente.' },
  ardeur: { name: 'Ardeur', model: 'campfire', dur: 180, cost: [20, 100, 600, 4000], color: 0xff8f7a, desc: 'Pendant 3 minutes, l\u2019outil frappe deux fois plus fort et les cristaux repoussent trois fois plus vite.' },
};
// Gadgets : un nouveau à chaque palier de la Balise, un autre au deuxième archipel. Leur niveau ne dépasse pas le numéro de l'archipel.
// need : palier de la Balise ; world : archipel minimal ; cost : prix par niveau.
export const GADGETS = {
  drone: { name: 'Drone récolteur', model: 'miner_ship', need: 1, world: 1, cost: [350, 30000, 180000], range: [9, 13, 18], zap: [0.35, 0.6, 1], desc: l => `Vous suit, attire les éclats à ${[9, 13, 18][l]} m et entame le cristal visé, ou le plus proche.` },
  onde: { name: 'Onde de choc', model: 'satellite_dish', need: 2, world: 1, cost: [2800, 60000, 320000], r: [6, 8, 10], mul: [3, 5, 8], cd: [9, 8, 7], desc: l => `Touche R : frappe tout ce qui se trouve à ${[6, 8, 10][l]} m, cristaux et sentinelles.` },
  grappin: { name: 'Grappin de Flux', model: 'turret', need: 3, world: 1, cost: [14000], range: [66], cd: 8, desc: () => 'Touche G, près du bord : tire jusqu\u2019à l\u2019anneau doré de l\u2019île suivante. Une île à la fois, puis 8 secondes de recharge.' },
  relais: { name: 'Relais de poche', model: 'generator_large', need: 0, world: 2, cost: [90000, 400000], cd: [150, 80], desc: l => `Vend le sac à distance, sans redescendre. Une fois toutes les ${[150, 80][l]} secondes.` },
};
// Bouclier : obtenu à la Stèle des Veilleurs, contre une énigme. Il encaisse les coups à la place du sac.
export const SHIELD = { base: 3, max: 6 };
// Tente du camp : énigme en deux étapes ; juste, dur secondes d'invincibilité puis cd secondes avant la suivante ; fausse, miss secondes d'attente.
export const TENT = { dur: 60, cd: 180, miss: 45 };
// Duel (multijoueur) : chacun part avec life points de vie. Un coup reçu en retire hit, une chute fall ; une énigme en rend heal[niveau - 1],
// un cristal brisé crystal, un adversaire mis hors jeu ko. À zéro : hors jeu out secondes, puis retour avec back points. Le score est la vie au terme du temps.
export const DUEL = { life: 100, max: 999, hit: 12, fall: 15, heal: [20, 25, 30], miss: 5, crystal: 3, ko: 20, out: 4, back: 30, dur: 240, steleCd: 25, steleMiss: 12 };
// Adversaires : cinq espèces humanoïdes (modèles Quaternius, CC0), teintées en pastel. Elles servent de sentinelles (taille h) et de Gardiens (géants).
export const FOES = {
  yeti: { name: 'Sentinelle pâle', h: 2.0, speed: 4.6 },
  demon_blue: { name: 'Rôdeur des ruines', h: 1.9, speed: 5.4 },
  ninja_brute: { name: 'Lame grise', h: 1.9, speed: 5.8 },
  alien_big: { name: 'Cornu des vergers', h: 2.2, speed: 4.8 },
  orc_brute: { name: 'Brise-roc', h: 2.3, speed: 4.2 },
};
export const FOE_ORDER = ['yeti', 'demon_blue', 'ninja_brute', 'alien_big', 'orc_brute'];
// Sentinelles par anneau : points de vie (comme un cristal du même anneau), éclats lâchés, teinte.
export const FOE_RING = [null, { hp: 6, type: 'vif', shards: 3, color: 0x8dffc4 }, { hp: 30, type: 'dense', shards: 4, color: 0xc19bff }, { hp: 110, type: 'solaire', shards: 4, color: 0xffd98a }];
// Lois d'archipel : chaque archipel après le premier en suit une. Elles changent la façon de jouer ou de voir, pas la difficulté des sauts.
export const LAWS = {
  leger: { name: 'Air léger', desc: 'On saute plus haut et on retombe moins vite.', grav: 0.8 },
  geants: { name: 'Cristaux géants', desc: 'Moins de cristaux, plus gros, bien plus riches.', count: 0.5, scale: 1.5, hp: 3, shards: 3 },
  nuit: { name: 'Nuit des Veilleurs', desc: 'Le ciel s\u2019éteint. Les cristaux et les ancres servent de repères.', night: true },
  garnison: { name: 'Garnison', desc: 'Deux fois plus de sentinelles. Elles lâchent deux fois plus d\u2019éclats.', posts: 2, loot: 2 },
  courants: { name: 'Courants ascendants', desc: 'Des colonnes d\u2019air portent d\u2019une île à la suivante.', vents: true },
  essaim: { name: 'Essaim', desc: 'Des cristaux partout, petits et vite brisés.', count: 1.7, scale: 0.72, hp: 0.45, shards: 0.75 },
  brume: { name: 'Brume dorée', desc: 'On n\u2019y voit pas loin. Suivez les lueurs.', fog: 2.1 },
};
export const LAW_ORDER = ['geants', 'nuit', 'leger', 'garnison', 'courants', 'essaim', 'brume'];
// Mission d'archipel : un but propre à chaque archipel, payé en Flux (part du prix du Phare). Deux archipels de suite n'ont jamais la même.
// ids : la mission se joue en des lieux précis, un par île citée (voir World.sites).
export const DEFIS = {
  foes: { n: 6, txt: n => `Vaincre ${n} sentinelles`, part: 0.04 },
  sceaux: { n: 4, txt: n => `Réveiller ${n} sceaux des Veilleurs`, part: 0.3, ids: ['B', 'D', 'E', 'G'] },
  gardiens: { n: 3, txt: n => `Vaincre ${n} Gardiens`, part: 0.3 },
  bornes: { n: 3, txt: n => `Répondre juste à ${n} bornes des Veilleurs`, part: 0.3, ids: ['A', 'E', 'J'] },
  coeurs: { n: 3, at: ['C', 'D', 'G'], txt: n => `Briser ${n} Cœurs de Veilleur`, part: 0.25 },
  eclair: { n: 1, txt: () => 'Réussir l\u2019épreuve du sablier', part: 0.3, to: 'E' },
};
export const DEFI_ORDER = ['foes', 'sceaux', 'gardiens', 'bornes', 'coeurs', 'eclair'];

// Dons des Gardiens : ils ne s'achètent pas.
export const PERKS = {
  reson: { name: 'Résonance', desc: 'Un cristal brisé entame ses voisins.', r: 5.5, part: 0.5 },
  rappel: { name: 'Rappel', desc: 'Après une chute, la Balise vous repose sur la dernière île atteinte.' },
  plane: { name: 'Plané', desc: 'Gardez Saut enfoncé en l\u2019air pour planer.', fall: 3.2 },
};
// Gardiens : trois sur le parcours (facultatifs), un au sommet (il verrouille le Phare). tier : outil minimal, comme pour un cristal.
export const BOSSES = {
  C: { body: 'alien_big', name: 'Gardien du Verger', perk: 'reson', tier: 1, color: 0x8dffc4, emis: 0x1fd68a, shard: 'vif', nodes: 3, nodeHp: 8, coreHp: 14, cycles: 2, wave: 6, orb: 0, open: 9, bounty: 100, line: 'bossC' },
  F: { body: 'demon_blue', name: 'Gardien de la Nef', perk: 'rappel', tier: 2, color: 0xc19bff, emis: 0x7a3cff, shard: 'dense', nodes: 4, nodeHp: 40, coreHp: 80, cycles: 3, wave: 5, orb: 3.4, open: 7.5, bounty: 800, line: 'bossF' },
  I: { body: 'ninja_brute', name: 'Gardien du Dépôt', perk: 'plane', tier: 3, color: 0xffd98a, emis: 0xff9a1f, shard: 'solaire', nodes: 5, nodeHp: 120, coreHp: 260, cycles: 3, wave: 4.6, orb: 2.8, open: 8.5, bounty: 5000, line: 'bossI' },
  S: { body: 'orc_brute', name: 'Le Verrou de Vehl', final: true, tier: 3, color: 0xff9ab8, emis: 0xff2f6f, shard: 'coeur', nodes: 6, nodeHp: 300, coreHp: 900, cycles: 4, wave: 4.2, orb: 2.3, open: 7.5, bounty: 0, line: 'bossS' },
};

// Paliers de la Balise : Flux vendu cumulé. Chaque palier pose une rampe de lancement.
export const BEACON = [
  { need: 0 },
  { need: 100, chapter: 'I', title: 'LE SIGNAL', sub: 'La Balise ouvre un chemin vers le haut.' },
  { need: 1200, chapter: 'II', title: 'LES RUINES', sub: 'Les Veilleurs entretenaient la lumière ici.' },
  { need: 12000, chapter: 'III', title: 'L\u2019INTENDANT', sub: 'Plus haut, il ne reste que le Phare.' },
];
export const PHARE_COST = 40000;

// Répliques de l'Intendant Vehl : sous-titres + synthèse vocale.
export const LINES = {
  intro: ['INTENDANT VEHL', 'Dossier L-17. Vous êtes tombé sur un îlot que mes cartes disent vide. Rien n\u2019y brille. Restez où vous êtes.'],
  firstHit: ['INTENDANT VEHL', 'Vous frappez la lumière et elle vous obéit. Je le note.'],
  bagFull: ['LUMEN', 'Le sac est plein. La Balise prendra les éclats.'],
  firstSale: ['INTENDANT VEHL', 'Cette balise est recensée éteinte depuis quatre cents ans. Vous faussez mes registres.'],
  tool2: ['INTENDANT VEHL', 'Une Arclame. On n\u2019en forge plus. D\u2019où tenez-vous le geste ?'],
  tool3: ['INTENDANT VEHL', 'La Grande Arclame. Les Veilleurs la gardaient pour les récoltes d\u2019hiver.'],
  tool4: ['INTENDANT VEHL', 'Cette foreuse appartient au Dominion. Vous retournez nos outils contre nos cartes.'],
  bottes: ['LUMEN', 'Un second appui dans le vide. Les îles hautes sont à portée.'],
  dash: ['LUMEN', 'L\u2019Impulsion couvre les grands vides. Le dernier anneau s\u2019ouvre.'],
  tooHard: ['LUMEN', 'Ce cristal est trop dense pour cet outil. Il me faut une meilleure lame.'],
  level1: ['INTENDANT VEHL', 'La Balise tire un chemin vers le haut. Je vous déconseille de le prendre.'],
  level2: ['INTENDANT VEHL', 'Les Veilleurs vivaient là-haut. Ils entretenaient la lumière. Nous l\u2019avons classée.'],
  level3: ['INTENDANT VEHL', 'Au-dessus, il n\u2019y a que le Phare. Je l\u2019ai éteint moi-même.'],
  ring1: ['LUMEN', 'Les éclats sont plus vifs ici. Plus on monte, plus la lumière est dense.'],
  ring2: ['INTENDANT VEHL', 'Vous marchez dans des ruines que j\u2019ai rayées de la carte. Elles n\u2019existent pas. Redescendez.'],
  ring3: ['INTENDANT VEHL', 'Mes drones vous voient, L-17. Ils ont ordre de regarder, pas d\u2019intervenir. Pour l\u2019instant.'],
  summit: ['INTENDANT VEHL', 'Si vous rallumez ce Phare, tout ce que le Dominion a rangé dans l\u2019ombre redevient visible. Moi compris.'],
  fall: ['LUMEN', 'La Balise m\u2019a rappelé. Le sac est intact.'],
  ending: ['INTENDANT VEHL', 'Dossier L-17 : clos. Motif : la carte était fausse.'],
  bossWake: ['INTENDANT VEHL', 'Les Veilleurs ont laissé des gardiens. Ils ne font pas la différence entre vous et moi.'],
  bossC: ['LUMEN', 'Le Gardien s\u2019est tu. Les cristaux se répondent : en briser un fait vibrer ses voisins.'],
  bossF: ['LUMEN', 'La Balise me suit plus haut. Si je tombe, elle me repose sur la dernière île.'],
  bossI: ['LUMEN', 'L\u2019air me porte. En gardant le saut enfoncé, je plane.'],
  verrou: ['INTENDANT VEHL', 'Ce verrou est le mien. J\u2019y ai mis quatre cents ans de silence. Reculez, L-17.'],
  bossS: ['INTENDANT VEHL', 'Le verrou a cédé. Il ne reste que vous, le Phare, et ma signature au bas de l\u2019ordre d\u2019extinction.'],
  foe: ['INTENDANT VEHL', 'Les sentinelles ne dorment pas, L-17. Elles gardent ce que j\u2019ai classé. Leurs coups vident les sacs.'],
  stele: ['LUMEN', 'Une stèle des Veilleurs. Elle pose une question, et donne un bouclier à qui répond juste.'],
  m_sceaux: ['INTENDANT VEHL', 'Quatre sceaux tiennent cet archipel en sommeil. Le Dominion préfère qu\u2019ils y restent, L-17.'],
  m_gardiens: ['INTENDANT VEHL', 'Trois Gardiens veillent ici. Aucun dossier ne mentionne qu\u2019un L-17 en soit revenu.'],
  m_bornes: ['LUMEN', 'Des bornes des Veilleurs. Chacune garde une question. Trois réponses justes, et le Phare sera plus proche.'],
  m_coeurs: ['LUMEN', 'Des Cœurs de Veilleur battent encore dans la roche. En briser trois rendra au Phare une part de sa lumière.'],
  m_eclair: ['LUMEN', 'Un sablier des Veilleurs. Le retourner lance une épreuve : atteindre l\u2019île marquée avant le dernier grain.'],
  m_done: ['INTENDANT VEHL', 'Mission accomplie. Je note que le Dominion ne vous avait rien demandé.'],
  tente: ['LUMEN', 'Les Veilleurs gardaient leurs meilleures questions sous la toile. Tant que la réponse me porte, rien ne m\u2019atteint.'],
  shield: ['LUMEN', 'Le bouclier prend les coups à ma place. Quand il est vide, la Stèle en redonne un contre une autre énigme.'],
  drone: ['INTENDANT VEHL', 'Ce drone portait mon matricule. Vous lui avez appris à ramasser pour vous.'],
  grappin: ['LUMEN', 'Les anneaux dorés sont des ancres. Le grappin m\u2019y tire d\u2019un trait.'],
  loi: ['INTENDANT VEHL', 'Chaque archipel a sa loi. Je les ai écrites pour qu\u2019on s\u2019y perde.'],
  passage: ['INTENDANT VEHL', 'Un phare rallumé. J\u2019en ai éteint d\u2019autres, plus loin. Le passage qui vient de s\u2019ouvrir y mène.'],
  world2: ['LUMEN', 'Un autre archipel autour de la même Balise. La lumière y est plus dense, les éclats valent davantage.'],
};

export const TERMINALS = [
  { title: 'RELEVÉ 0417 — ÎLOT SANS NOM', text: 'Statut : vide. Aucune source lumineuse. Balise des Veilleurs désactivée par ordre de l\u2019Intendant Vehl. Motif consigné : « ce qui ne figure pas sur la carte ne doit pas briller ».' },
  { title: 'NOTE D\u2019UN VEILLEUR', text: 'Nous ne possédions pas la lumière. Nous la récoltions, nous la rendions à la Balise, et la Balise la rendait au ciel. Le Dominion a compté les éclats. Il n\u2019a jamais compris le geste.' },
  { title: 'DOSSIER L-17 — ACCÈS RESTREINT', text: 'Anomalie : la lumière répond au sujet. Dossier ouvert douze ans avant sa naissance. Question en suspens de l\u2019Intendant : « qui a écrit ce dossier ? »' },
  { title: 'JOURNAL DU PHARE', text: 'Dernière entrée. Extinction ordonnée. Le gardien refuse. Il descend vers l\u2019îlot du bas avec un enfant et une hachette. Le Phare attend qu\u2019on lui rende ce qu\u2019il a donné.' },
];
