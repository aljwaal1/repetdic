'use strict';

(function expose(root) {
  // Normalize only for matches; the word and its translation always display unchanged.
  const normalize = value => String(value ?? '').normalize('NFKD').toLowerCase()
    .replace(/[\p{M}\u0640]/gu, '')
    .replace(/[ىی]/g, 'ي')
    .replace(/ک/g, 'ك')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

  function createIndex(words) {
    const indexed = words.map((word, index) => {
      const forms = [normalize(word.en), normalize(word.ar)];
      const tokens = forms.flatMap(form => form.split(' '));
      return {word, index, forms, tokens};
    });
    return function search(query, {category = '', reviewKeys = null} = {}) {
      const value = normalize(query);
      const sought = [...new Set(value.split(' ').filter(Boolean))];
      const results = [];
      for (const item of indexed) {
        if (category && item.word.cat !== category) continue;
        if (reviewKeys && !reviewKeys.has(item.word.en)) continue;
        let score = item.forms.includes(value) ? 8 * sought.length : 0;
        const found = sought.every(token => {
          if (item.tokens.includes(token)) { score += 4; return true; }
          if (item.tokens.some(part => part.startsWith(token))) { score += 2; return true; }
          if (item.tokens.some(part => part.includes(token))) { score++; return true; }
          return false;
        });
        if (found) results.push({index:item.index,score});
      }
      return results.sort((a,b) => b.score-a.score || a.index-b.index).map(x => x.index);
    };
  }

  if (typeof module === 'object') module.exports = {createIndex};
  else root.RepetdicWordSearch = {createIndex};
})(globalThis);
