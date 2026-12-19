// Compatibilité avec les navigateurs de 2019-2020 (Chrome 74 à 83, dont le WebView de tablettes Android encore en service).
// three.js appelle WeakRef et FinalizationRegistry, que ces navigateurs n'ont pas : sans elles, la création du rendu échoue
// avec « FinalizationRegistry is not defined ». Ce fichier doit rester le premier import de main.js.
// Les remplaçants gardent une référence forte : la mémoire d'une géométrie ou d'une texture se libère alors par dispose(), jamais d'elle-même.
if (typeof WeakRef === 'undefined') window.WeakRef = class { constructor(o) { this.o = o; } deref() { return this.o; } };
if (typeof FinalizationRegistry === 'undefined') window.FinalizationRegistry = class { register() { } unregister() { return false; } };
