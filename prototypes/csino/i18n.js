// PROTOTYPE - NOT FOR PRODUCTION
// The game's language (the person's rule, 2026-12-29: Russian and English, chosen in the menu). The game is written in Russian,
// and every text in the code goes through tr: tr('Плент') or tr`раунд ${n}`. The English words are in lang_en.js, by the Russian ones.
// A text with markup is looked up piece by piece: what stands between two tags, or in an attribute; <b> alone does not cut a piece.
// {} in a piece is a value; {1}, {2} in the English put the values in another order. Loads first: the other files' texts are made as they load.
'use strict';
(() => {
  const CYR = /[А-Яа-яЁё]/, node = typeof window === 'undefined';
  const kept = k => { try { return localStorage.getItem('csino.' + k); } catch (e) { return null; } };
  /** The language asked for in the address, else the chosen one, else the browser's; who has played before there was a choice keeps Russian. */
  function pick() {
    if (node) return 'ru';
    const asked = new URLSearchParams(location.search).get('lang'); if (asked === 'ru' || asked === 'en') return asked;
    const had = kept('lang'); if (had === 'ru' || had === 'en') return had;
    return kept('learned') || kept('club') || (navigator.languages || [navigator.language || '']).some(l => /^(ru|be|uk|kk|ky|uz|tg)\b/i.test(l)) ? 'ru' : 'en';
  }
  const LANG = pick(), missing = new Set();
  // Kept from the first start: the lesson, once passed, reads as an old player's mark, and an English player would find the game in Russian the next time.
  if (!node && !kept('lang') && !new URLSearchParams(location.search).has('lang')) try { localStorage.setItem('csino.lang', LANG); } catch (e) { /* a page without storage */ }
  /** Cut a text into [is it words, text]: tags other than a bare <b> stand apart, and so do the values of their attributes. */
  function pieces(s) {
    if (!/<[a-z/]/i.test(s)) return [[true, s]];
    const out = [];
    for (const p of s.split(/(<(?!\/?b>)[^>]*>)/)) {
      if (!/^<(?!\/?b>)[^]*>$/.test(p)) { out.push([true, p]); continue; }
      for (const q of p.split(/("[^"]*")/)) out.push(/^"/.test(q) ? [true, q.slice(1, -1), '"'] : [false, q]);
    }
    return out;
  }
  /** One piece in English, the spaces round it kept. */
  function word(p) {
    if (!CYR.test(p)) return p;
    const [, a, t, b] = /^(\s*)([^]*?)(\s*)$/.exec(p), en = (globalThis.LANG_EN || {})[t];
    if (en === undefined) { missing.add(t); return p; }
    return a + en + b;
  }
  /** Give the values without a number the numbers they have in the Russian text, then translate. */
  function translate(s) {
    let n = 0; const out = [];
    for (const [words, p, q = ''] of pieces(s)) { const first = n, count = (p.match(/\{\}/g) || []).length; n += count; let k = 0;
      out.push(q + (words ? word(p) : p).replace(/\{(\d*)\}/g, (m, d) => d ? `\u0001${first + +d - 1}\u0002` : `\u0001${first + k++}\u0002`) + q); }
    return out.join('');
  }
  const made = new WeakMap(), whole = new Map();
  /** A text of the game in the chosen language; see the head of this file. */
  function tr(s, ...values) {
    if (typeof s === 'string') { if (LANG === 'ru') return s; let t = whole.get(s); if (t === undefined) whole.set(s, t = CYR.test(s) ? pieces(s).map(([w, p, q = '']) => q + (w ? word(p) : p) + q).join('') : s); return t; }
    if (LANG === 'ru') return s.reduce((a, p, i) => a + values[i - 1] + p);
    let parts = made.get(s); if (!parts) made.set(s, parts = translate(s.join('{}')).split(/\u0001(\d+)\u0002/));
    return parts.map((p, i) => i % 2 ? values[+p] : p).join('');
  }
  /** A name in the quotation marks of the language. */
  const quoted = s => LANG === 'en' ? `“${s}”` : `«${s}»`;
  Object.assign(globalThis, { tr, quoted, LANG, I18N: { missing, pieces } });
})();
