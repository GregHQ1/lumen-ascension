// Mise en relation des joueurs d'un salon, sans serveur à nous : la page reste un fichier statique.
// Les navigateurs se trouvent par des relais publics (protocole Nostr, messages éphémères), puis se parlent directement (WebRTC).
// Les relais ne voient passer que la poignée de main, chiffrée avec une clef tirée du code du salon. Aucune donnée de jeu n'y transite.
import { schnorr } from '@noble/secp256k1';

// Le chiffre change quand les messages de jeu changent : deux versions différentes du jeu ne se voient pas dans un salon.
const APP = 'lumen-ascension/2';
// Relais publics : liste par défaut de la bibliothèque Trystero (MIT), moins nostr-pub.wellorder.net, injoignable lors de l'essai du 21/12/2026.
// Un relais qui refuse ou ne répond pas est écarté, les autres suffisent.
export const RELAYS = ['wss://relay.primal.net', 'wss://relay.snort.social', 'wss://relay.nostr.net', 'wss://yabu.me', 'wss://relay.ditto.pub', 'wss://relay.mostro.network', 'wss://nostr-01.yakihonne.com'];
const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }];

const te = new TextEncoder(), td = new TextDecoder();
const hex = b => Array.from(b, x => (x < 16 ? '0' : '') + x.toString(16)).join('');
const sha = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', typeof s === 'string' ? te.encode(s) : s));
const now = () => Math.floor(Date.now() / 1000);
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 4096) s += String.fromCharCode.apply(null, u.subarray(i, i + 4096)); return btoa(s); };
const unb64 = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
// Numéro de type dans la plage éphémère (20000 à 29999) : les relais diffusent sans conserver.
const kindOf = t => { let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); return (h >>> 0) % 10000 + 20000; };
const KIND = kindOf(APP);
const TERMINAL = /^(blocked|restricted|auth-required|pow|invalid):/;
// Bornes : un salon relie au plus 8 joueurs (7 liaisons par navigateur), une description de liaison ou un message de jeu trop long est ignoré.
const MAX_PEERS = 7, MAX_SDP = 20000, MAX_MSG = 4000;

export const netSupport = () => !window.RTCPeerConnection ? 'Ce navigateur ne sait pas relier deux joueurs directement (WebRTC absent).' : !window.WebSocket ? 'Ce navigateur ne sait pas joindre les relais (WebSocket absent).' : !(window.crypto && crypto.subtle) ? 'Le multijoueur demande une page servie en https.' : '';

// Événement Nostr signé (NIP-01) : identifiant = SHA-256 de la forme canonique, signature de Schnorr.
export async function signEvent(sk, pubkey, topic, content, created_at = now()) {
  const tags = [['x', topic]], idb = await sha(JSON.stringify([0, pubkey, created_at, KIND, tags, content]));
  return { id: hex(idb), pubkey, created_at, kind: KIND, tags, content, sig: hex(await schnorr.signAsync(idb, sk)) };
}
export const newKey = () => { const k = schnorr.keygen(); return { sk: k.secretKey, id: hex(k.publicKey) }; };
// Contrôle interne (essais) : une clef, un événement signé, sa vérification.
export async function selfTest() { const k = newKey(), ev = await signEvent(k.sk, k.id, 'essai', 'bonjour'); const ok = await schnorr.verifyAsync(unhex(ev.sig), unhex(ev.id), unhex(ev.pubkey)); return { ok, id: ev.id, kind: ev.kind }; }
const unhex = h => { const u = new Uint8Array(h.length / 2); for (let i = 0; i < u.length; i++) u[i] = parseInt(h.substr(i * 2, 2), 16); return u; };

export class Mesh {
  // cb : onPeer(id), onLeave(id), onMsg(id, objet), onStatus({ relays, total, peers, note })
  constructor(code, cb, opts = {}) { this.code = code; this.cb = cb; this.relays = opts.relays || RELAYS; this.peers = new Map(); this.socks = []; this.seen = new Set(); this.poked = {}; this.stopped = false; this.note = ''; this.hiN = 0; this.nextHi = 0; }

  async start() {
    const k = newKey(); this.sk = k.sk; this.id = k.id; this.sub = 'l' + this.id.slice(0, 12);
    this.root = hex(await sha(APP + '|salon|' + this.code)).slice(0, 40); this.self = await this.topicOf(this.id);
    this.key = await crypto.subtle.importKey('raw', await sha(APP + '|clef|' + this.code), { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
    for (const url of this.relays) this.open({ url, tries: 0, ok: false, mute: 0, dead: false });
    this.timer = setInterval(() => this.tick(), 1000); this.status();
  }
  async topicOf(id) { return hex(await sha(this.root + '|' + id)).slice(0, 40); }
  async seal(o) { const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.key, te.encode(JSON.stringify(o)))), u = new Uint8Array(12 + ct.length); u.set(iv); u.set(ct, 12); return b64(u); }
  async unseal(s) { try { const u = unb64(s); return JSON.parse(td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12) }, this.key, u.subarray(12)))); } catch (e) { return null; } }

  // ----- Relais -----
  open(r) {
    if (this.stopped || r.dead) return; let ws; try { ws = new WebSocket(r.url); } catch (e) { r.dead = true; this.note = 'Relais refusés par la page : ' + (e && e.message || e); this.status(); return; }
    r.ws = ws; if (this.socks.indexOf(r) < 0) this.socks.push(r);
    ws.onopen = () => { r.ok = true; r.tries = 0; ws.send(JSON.stringify(['REQ', this.sub, { kinds: [KIND], '#x': [this.root, this.self], since: now() - 120 }])); this.nextHi = Math.min(this.nextHi, Date.now() + 250); this.status(); };
    ws.onmessage = e => this.onRelay(r, e.data);
    ws.onerror = () => { };
    ws.onclose = () => { r.ok = false; this.status(); if (!this.stopped && !r.dead && r.tries < 5) setTimeout(() => this.open(r), 2500 * Math.pow(2, r.tries++)); };
  }
  onRelay(r, data) {
    let m; try { m = JSON.parse(data); } catch (e) { return; } if (!Array.isArray(m)) return;
    if (m[0] === 'EVENT') { const ev = m[2]; if (!ev || ev.kind !== KIND || ev.pubkey === this.id || typeof ev.content !== 'string' || this.seen.has(ev.id)) return; this.seen.add(ev.id); if (this.seen.size > 4000) this.seen.clear(); const tg = Array.isArray(ev.tags) && ev.tags.find(t => Array.isArray(t) && t[0] === 'x'); if (tg) this.onEvent(ev.pubkey, tg[1], ev.content); return; }
    const why = m[0] === 'OK' && m[2] === false ? m[3] : m[0] === 'CLOSED' ? m[2] : m[0] === 'NOTICE' ? m[1] : null; if (typeof why !== 'string') return;
    if (why.indexOf('duplicate:') === 0) return;
    r.why = why; this.note = r.url.replace('wss://', '') + ' : ' + why.slice(0, 90);
    if (why.indexOf('rate-limited:') === 0) r.mute = Date.now() + 60000;
    else if (TERMINAL.test(why)) { r.dead = true; try { r.ws.close(); } catch (e) { } }
    else if (m[0] === 'CLOSED') setTimeout(() => { if (r.ok && !this.stopped) try { r.ws.send(JSON.stringify(['REQ', this.sub, { kinds: [KIND], '#x': [this.root, this.self], since: now() - 120 }])); } catch (e) { } }, 5000);
    this.status();
  }
  async publish(topic, o) {
    const ev = await signEvent(this.sk, this.id, topic, await this.seal(o)); if (this.stopped) return; this.seen.add(ev.id); const s = JSON.stringify(['EVENT', ev]), t = Date.now();
    for (const r of this.socks) if (r.ok && r.ws.readyState === 1 && t > r.mute) try { r.ws.send(s); } catch (e) { }
  }
  // Annonce : tout de suite, puis de plus en plus espacée. Un nouveau venu qui s'annonce suffit à déclencher les liaisons.
  tick() {
    const t = Date.now(); for (const p of this.peers.values()) if (!p.open && t - p.t0 > 25000) this.drop(p.id, p);
    if (t < this.nextHi || !this.socks.some(r => r.ok)) return; const alone = !this.count();
    this.nextHi = t + (this.hiN < 2 ? 3000 : alone ? 12000 : 60000); this.hiN++; this.publish(this.root, { t: 'hi' }).catch(() => { });
  }
  async onEvent(from, topic, content) {
    const o = await this.unseal(content); if (!o || this.stopped) return; const p = this.peers.get(from);
    if (!p && this.peers.size >= MAX_PEERS) return; if (typeof o.sdp === 'string' && o.sdp.length > MAX_SDP) return;
    if (topic === this.root && o.t === 'hi') {
      if (p) return;
      if (this.id < from) this.offer(from);
      else { const t = Date.now(); if (t - (this.poked[from] || 0) > 4000) { this.poked[from] = t; this.publish(await this.topicOf(from), { t: 'viens' }).catch(() => { }); } } // l'autre a le plus petit identifiant : c'est lui qui appelle
    } else if (topic === this.self) {
      if (o.t === 'viens') { if (!p && this.id < from) this.offer(from); }
      else if (o.t === 'offre' && typeof o.sdp === 'string') { if (p && (p.open || p.initiator)) return; if (p) this.drop(from, p); this.answer(from, o.sdp); }
      else if (o.t === 'reponse' && typeof o.sdp === 'string') { if (p && p.initiator && !p.answered) { p.answered = true; p.pc.setRemoteDescription({ type: 'answer', sdp: o.sdp }).catch(() => this.drop(from, p)); } }
    }
  }

  // ----- Liaisons directes -----
  mk(id, initiator) {
    const pc = new RTCPeerConnection({ iceServers: ICE }), p = { id, pc, ch: null, open: false, t0: Date.now(), initiator }; this.peers.set(id, p);
    const drop = () => this.drop(id, p);
    pc.oniceconnectionstatechange = () => { const s = pc.iceConnectionState; if (s === 'failed' || s === 'closed') drop(); else if (s === 'disconnected') setTimeout(() => { if (pc.iceConnectionState === 'disconnected') drop(); }, 7000); };
    const onmsg = e => { if (typeof e.data !== 'string' || e.data.length > MAX_MSG) return; let m; try { m = JSON.parse(e.data); } catch (x) { return; } if (m && typeof m === 'object') this.cb.onMsg && this.cb.onMsg(id, m); };
    const bind = ch => { p.ch = ch; ch.onopen = () => { p.open = true; this.cb.onPeer && this.cb.onPeer(id); this.status(); }; ch.onclose = drop; ch.onmessage = onmsg; };
    // Canal « vif » : ni ordre ni renvoi. Une position perdue est remplacée par la suivante au lieu de retenir toutes celles qui la suivent,
    // ce qu'un canal fiable fait dès qu'un paquet se perd (Wi-Fi chargé). S'il ne s'ouvre pas, tout passe par le canal fiable.
    const bindFast = ch => { p.fast = ch; ch.onmessage = onmsg; ch.onclose = () => { if (p.fast === ch) p.fast = null; }; };
    if (initiator) { bind(pc.createDataChannel('lumen')); try { bindFast(pc.createDataChannel('lumen-vif', { ordered: false, maxRetransmits: 0 })); } catch (e) { } }
    else pc.ondatachannel = e => { if (e.channel.label === 'lumen-vif') bindFast(e.channel); else bind(e.channel); };
    return p;
  }
  // Les candidats sont attendus puis envoyés d'un bloc : un seul message par sens sur les relais.
  gathered(pc) { return new Promise(res => { if (pc.iceGatheringState === 'complete') return res(); const done = () => { pc.removeEventListener('icegatheringstatechange', chk); res(); }, chk = () => { if (pc.iceGatheringState === 'complete') done(); }; pc.addEventListener('icegatheringstatechange', chk); setTimeout(done, 3500); }); }
  async offer(id) { const p = this.mk(id, true); try { await p.pc.setLocalDescription(await p.pc.createOffer()); await this.gathered(p.pc); await this.publish(await this.topicOf(id), { t: 'offre', sdp: p.pc.localDescription.sdp }); } catch (e) { this.note = 'Liaison : ' + (e && e.message || e); this.drop(id, p); } }
  async answer(id, sdp) { const p = this.mk(id, false); try { await p.pc.setRemoteDescription({ type: 'offer', sdp }); await p.pc.setLocalDescription(await p.pc.createAnswer()); await this.gathered(p.pc); await this.publish(await this.topicOf(id), { t: 'reponse', sdp: p.pc.localDescription.sdp }); } catch (e) { this.note = 'Liaison : ' + (e && e.message || e); this.drop(id, p); } }
  drop(id, p) { if (this.peers.get(id) !== p) return; this.peers.delete(id); try { if (p.fast) { p.fast.onclose = null; p.fast.close(); } } catch (e) { } try { if (p.ch) { p.ch.onclose = null; p.ch.close(); } } catch (e) { } try { p.pc.oniceconnectionstatechange = null; p.pc.close(); } catch (e) { } if (p.open && !this.stopped) this.cb.onLeave && this.cb.onLeave(id); this.status(); }
  count() { let n = 0; for (const p of this.peers.values()) if (p.open) n++; return n; }
  status() { if (this.stopped) return; this.cb.onStatus && this.cb.onStatus({ relays: this.socks.filter(r => r.ok).length, total: this.relays.length, dead: this.socks.filter(r => r.dead).length, peers: this.count(), pending: this.peers.size - this.count(), note: this.note }); }
  // vif : message qui se périme (position, état d'un adversaire). Il part par le canal sans renvoi ; si ce canal est encombré, il est
  // abandonné, le suivant le remplace. Sans canal vif, il passe par le canal fiable tant que celui-ci n'a pas de retard.
  send(o, to, vif) {
    const s = JSON.stringify(o);
    for (const p of this.peers.values()) {
      if (!p.open || (to && p.id !== to)) continue;
      try {
        if (vif && p.fast && p.fast.readyState === 'open') { if (p.fast.bufferedAmount < 16384) p.fast.send(s); }
        else if (p.ch.readyState === 'open' && (!vif || p.ch.bufferedAmount < 8192)) p.ch.send(s);
      } catch (e) { }
    }
  }
  // Nombre de liaisons dont le canal vif est ouvert (affichage, essais).
  fastCount() { let n = 0; for (const p of this.peers.values()) if (p.open && p.fast && p.fast.readyState === 'open') n++; return n; }
  stop() { this.stopped = true; clearInterval(this.timer); for (const p of Array.from(this.peers.values())) { try { p.ch && p.ch.close(); } catch (e) { } try { p.pc.close(); } catch (e) { } } this.peers.clear(); for (const r of this.socks) try { r.ws.onclose = null; r.ws.close(); } catch (e) { } this.socks.length = 0; }
}

// Même interface entre onglets d'un même navigateur (essais automatiques, démonstration hors ligne) : `?local` dans l'adresse.
export class LocalMesh {
  constructor(code, cb) { this.code = code; this.cb = cb; this.last = new Map(); this.stopped = false; }
  async start() {
    this.id = hex(crypto.getRandomValues(new Uint8Array(8))); this.bc = new BroadcastChannel('lumen-salon-' + this.code);
    this.bc.onmessage = e => { const m = e.data; if (!m || m.f === this.id || (m.to && m.to !== this.id) || this.stopped) return; const known = this.last.has(m.f);
      if (m.k === 'bye') { if (known) { this.last.delete(m.f); this.cb.onLeave && this.cb.onLeave(m.f); this.status(); } return; }
      this.last.set(m.f, Date.now()); if (!known) { this.bc.postMessage({ f: this.id, k: 'hi' }); this.cb.onPeer && this.cb.onPeer(m.f); this.status(); }
      if (m.k === 'm') this.cb.onMsg && this.cb.onMsg(m.f, m.d); };
    this.bc.postMessage({ f: this.id, k: 'hi' });
    this.timer = setInterval(() => { this.bc.postMessage({ f: this.id, k: 'hb' }); const t = Date.now(); for (const [id, l] of Array.from(this.last)) if (t - l > 5000) { this.last.delete(id); this.cb.onLeave && this.cb.onLeave(id); this.status(); } }, 1000); this.status();
  }
  count() { return this.last.size; }
  status() { this.cb.onStatus && this.cb.onStatus({ relays: 1, total: 1, dead: 0, peers: this.last.size, pending: 0, note: 'Liaison locale entre onglets (essai).' }); }
  send(o, to) { if (!this.stopped) this.bc.postMessage({ f: this.id, to, k: 'm', d: o }); }
  fastCount() { return 0; }
  stop() { if (this.stopped) return; this.stopped = true; clearInterval(this.timer); try { this.bc.postMessage({ f: this.id, k: 'bye' }); this.bc.close(); } catch (e) { } }
}
