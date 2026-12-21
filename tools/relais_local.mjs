// Relais Nostr minimal pour les essais (NIP-01, messages éphémères non conservés). Il refuse tout événement dont l'identifiant ou la
// signature ne se vérifie pas avec nostr-tools, la bibliothèque de référence : c'est le contrôle indépendant du code de src/net.js.
// Usage : node tools/relais_local.mjs [port]
import { WebSocketServer } from 'ws';
import { verifyEvent, matchFilters } from 'nostr-tools';
const port = +(process.argv[2] || 8124), wss = new WebSocketServer({ host: '127.0.0.1', port }), stats = { connexions: 0, acceptes: 0, refuses: 0, diffuses: 0, octets: 0, types: {} };
wss.on('connection', ws => {
  stats.connexions++; ws.subs = new Map();
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw.toString()); } catch (e) { return ws.send(JSON.stringify(['NOTICE', 'invalid: json'])); }
    if (m[0] === 'REQ') { ws.subs.set(m[1], m.slice(2)); ws.send(JSON.stringify(['EOSE', m[1]])); }
    else if (m[0] === 'CLOSE') ws.subs.delete(m[1]);
    else if (m[0] === 'EVENT') {
      const ev = m[1]; let ok = false; try { ok = verifyEvent(ev); } catch (e) { }
      const age = Math.abs(Date.now() / 1000 - (ev && ev.created_at || 0));
      if (!ok) { stats.refuses++; return ws.send(JSON.stringify(['OK', ev && ev.id, false, 'invalid: identifiant ou signature'])); }
      if (age > 60) { stats.refuses++; return ws.send(JSON.stringify(['OK', ev.id, false, 'invalid: horodatage trop éloigné'])); }
      stats.acceptes++; stats.octets += raw.length; stats.types[ev.kind] = (stats.types[ev.kind] || 0) + 1; ws.send(JSON.stringify(['OK', ev.id, true, '']));
      for (const c of wss.clients) for (const [id, filters] of c.subs || []) if (matchFilters(filters, ev)) { stats.diffuses++; c.send(JSON.stringify(['EVENT', id, ev])); }
    }
  });
});
process.on('SIGTERM', () => { console.log(JSON.stringify(stats)); process.exit(0); });
console.log('relais local sur ws://127.0.0.1:' + port);
