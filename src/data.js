// Données de jeu : outils, améliorations, cristaux, paliers de la Balise, récit.
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const smooth = t => t * t * (3 - 2 * t);
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const fmt = n => Math.floor(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f');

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
};

export const TERMINALS = [
  { title: 'RELEVÉ 0417 — ÎLOT SANS NOM', text: 'Statut : vide. Aucune source lumineuse. Balise des Veilleurs désactivée par ordre de l\u2019Intendant Vehl. Motif consigné : « ce qui ne figure pas sur la carte ne doit pas briller ».' },
  { title: 'NOTE D\u2019UN VEILLEUR', text: 'Nous ne possédions pas la lumière. Nous la récoltions, nous la rendions à la Balise, et la Balise la rendait au ciel. Le Dominion a compté les éclats. Il n\u2019a jamais compris le geste.' },
  { title: 'DOSSIER L-17 — ACCÈS RESTREINT', text: 'Anomalie : la lumière répond au sujet. Dossier ouvert douze ans avant sa naissance. Question en suspens de l\u2019Intendant : « qui a écrit ce dossier ? »' },
  { title: 'JOURNAL DU PHARE', text: 'Dernière entrée. Extinction ordonnée. Le gardien refuse. Il descend vers l\u2019îlot du bas avec un enfant et une hachette. Le Phare attend qu\u2019on lui rende ce qu\u2019il a donné.' },
];
