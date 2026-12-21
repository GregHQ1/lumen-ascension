// Ce qu'un Chrome 74 n'a pas encore, retiré d'un Chrome récent (voir vieux_test.mjs).
export const retire = () => {
  for (const n of ['WeakRef', 'FinalizationRegistry', 'structuredClone', 'AggregateError', 'speechSynthesis', 'SpeechSynthesisUtterance', 'reportError', 'Float16Array', 'VideoFrame', 'ImageDecoder', 'scheduler', 'navigation']) { try { delete window[n]; if (n in window) Object.defineProperty(window, n, { value: undefined, configurable: true }); } catch (e) { } }
  const del = (o, ks) => { for (const k of ks) { try { delete o[k]; } catch (e) { } } };
  del(Array.prototype, ['at', 'findLast', 'findLastIndex', 'toSorted', 'toReversed', 'toSpliced', 'with']);
  del(Object.getPrototypeOf(Int8Array.prototype), ['at', 'findLast', 'findLastIndex', 'toSorted', 'toReversed', 'with']);
  del(String.prototype, ['at', 'replaceAll', 'isWellFormed', 'toWellFormed']);
  del(Object, ['hasOwn', 'groupBy']); del(Promise, ['allSettled', 'any', 'withResolvers', 'try']); del(Array, ['fromAsync']); del(Map, ['groupBy']);
  del(Blob.prototype, ['text', 'arrayBuffer', 'stream']); del(Element.prototype, ['replaceChildren', 'checkVisibility']); del(Crypto.prototype, ['randomUUID']);
  del(Set.prototype, ['union', 'intersection', 'difference', 'symmetricDifference', 'isSubsetOf', 'isSupersetOf', 'isDisjointFrom']);
  del(AbortSignal, ['timeout', 'any']); del(Navigator.prototype, ['wakeLock', 'userAgentData', 'gpu', 'xr']); del(Math, ['f16round', 'sumPrecise']);
  del(Uint8Array.prototype, ['toHex', 'toBase64', 'setFromHex', 'setFromBase64']); del(Uint8Array, ['fromHex', 'fromBase64']); del(RTCPeerConnection.prototype, ['restartIce']);
  Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => 1, configurable: true });
};

// CSS : chaque bloc de déclarations perd ce que Chrome 74 ignore ; une règle dont le sélecteur lui est inconnu disparaît en entier.
export const cssAncien = css => css.replace(/([^{}]+)\{([^{}]*)\}/g, (all, sel, body) => {
  if (/:focus-visible|:is\(|:where\(|:has\(/.test(sel)) return '';
  const grid = /display:\s*(inline-)?grid/.test(body);
  const kept = body.split(';').filter(d => {
    const i = d.indexOf(':'); if (i < 0) return true;
    const prop = d.slice(0, i).trim(), val = d.slice(i + 1);
    if (/^(inset|aspect-ratio|accent-color|backdrop-filter|-webkit-backdrop-filter|inset-inline|inset-block)$/.test(prop)) return false;
    if (/^(gap|row-gap|column-gap)$/.test(prop) && !grid) return false;
    return !/(^|[^\w-])(min|max|clamp)\(/.test(val);
  });
  return sel + '{' + kept.join(';') + '}';
});

