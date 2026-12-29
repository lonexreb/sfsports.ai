// Two guards around the AI: player names are swapped for numbers before anything is sent, and an answer may only use numbers our own code counted.
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Every way a name may be typed: "Moss, May", "May Moss", "Moss" and "May". A lone word counts only with a capital, so "long" is not a player.
function ways(name) {
  const flat = name.trim().replace(/\s+/g, ' '); if (!flat) return [];
  const [last, first] = flat.includes(',') ? flat.split(',').map(s => s.trim()) : [flat.split(' ').slice(1).join(' '), flat.split(' ')[0]];
  const both = first && last ? [`${last}, ${first}`, `${first} ${last}`, `${last} ${first}`] : [];
  return [...both.map(w => [w, 'giu']), ...[flat.includes(',') || last ? last : flat, first].filter(w => w && w.replace(/\W/g, '').length > 1).map(w => [w, 'gu'])];
}
export function hideNames(text, game) {
  const found = new Map(); // one way of saying a name can fit two players
  for (const whose of ['us', 'them']) for (const p of game.rosters[whose]) for (const [w, flags] of ways(p.name ?? '')) { const k = flags + w; if (!found.has(k)) found.set(k, { w, flags, who: [] }); found.get(k).who.push(`[${whose} ${p.no}]`); }
  let out = text.normalize('NFC').replace(/[[\]]/g, '');
  for (const whose of ['us', 'them']) if (game.names[whose]) out = out.replace(new RegExp(`(?<![\\p{L}\\d])${esc(game.names[whose])}(?![\\p{L}\\d])`, 'giu'), whose === 'us' ? 'our team' : 'the opponent');
  for (const { w, flags, who } of [...found.values()].sort((a, b) => b.w.length - a.w.length)) out = out.replace(new RegExp(`(?<![\\p{L}\\d])${esc(w)}(?![\\p{L}\\d])`, flags), [...new Set(who)].join(' or '));
  return out;
}

const TOKEN = /\[(us|them) (\d{1,2})\]/g;
export function showNames(text, game) {
  return text.replace(TOKEN, (_, whose, no) => { const p = game.rosters[whose].find(p => p.no === no); return `${whose === 'us' ? '' : `${game.names.them} `}#${no}${p?.name ? ` ${p.name}` : ''}`; });
}

export const strangers = (text, game) => [...text.matchAll(TOKEN)].filter(([, whose, no]) => !game.rosters[whose].some(p => p.no === no) && !game.plays.some(p => p.whose === whose && p.player === no)).map(m => m[0]);

const WORDS = { zero: 0, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, once: 1, twice: 2, dozen: 12 };
// The numbers in a text, each kind kept apart: "6:20" is a clock time and never a 6, and "45-41" is a score.
export function numbersIn(text) {
  const out = [];
  text.replace(TOKEN, ' ').replace(/\b(?:two|three|2|3)[ -]?(?:pt|point)(?:er)?s?\b/gi, ' ').replace(/(\d{1,2}:\d{2})|(\d+)\s*[-\u2013]\s*(\d+)|(\d+)(?:st|nd|rd|th)\b|(\d+(?:\.\d+)?)|\b([a-z]+)\b/gi, (_, clock, a, b, nth, n, word) => {
    if (clock) out.push(clock.replace(/^0(?=\d:)/, '')); else if (a) out.push(`${a}-${b}`); else if (nth) out.push(`${nth}th`); else if (n) out.push(String(Number(n)));
    else { const w = word.toLowerCase(); if (Object.hasOwn(WORDS, w)) out.push(String(WORDS[w])); }
    return '';
  });
  return out;
}
export class Counted {
  #seen = new Set();
  add(...texts) { for (const t of texts) for (const n of numbersIn(String(t))) { this.#seen.add(n); const s = n.split('-'); if (s.length === 2) this.#seen.add(`${s[1]}-${s[0]}`); } }
  // The numbers in this text that nothing we counted contains.
  strange(text) { return [...new Set(numbersIn(text).filter(n => !this.#seen.has(n)))]; }
}
