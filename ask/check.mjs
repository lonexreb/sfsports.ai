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

const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 }, ONES = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
const WORDS = { none: 0, zero: 0, ...ONES, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, ...TENS, hundred: 100, once: 1, twice: 2, couple: 2, dozen: 12 };
const any = o => Object.keys(o).join('|');
// Words that look like numbers and are not: "a three-pointer", "hit a three", "no one", "one-on-one".
const NOT = /\b(?:two|three|2|3)[ -]?(?:pt|point)(?:er)?s?\b|\b(?<=\b(?:a|another|each|every|open|corner|tying|winning) )(?:two|three)\b(?=\s*(?:[.,;:!?)]|$)| (?:to|at|in|from|with|by|that|and|or|but|before|after|tied|put|cut|gave|made)\b)|\b(?:no|any|every|some|this|that|which|each)[ -]?one\b|\bone(?:[ -]on[ -]one| another)\b/gi;
// "Half of their shots" is 50%. "The second half" is a part of the game.
const HALF = /(?<!\b(?:first|second|1st|2nd|this|that|each|either|last|other|the|a) )\bhalf(?= (?:of|the|their|our|his|her|its)\b)|(?<=\b(?:about|around|nearly|almost|over|under|than|only|just|exactly) )half\b/gi;
// The numbers in a text, each kind kept apart: "6:20" is a clock time and never a 6, "45-41" is a score, "40%" is not a 40, and "5 minutes" is not a 5.
export function numbersIn(text) {
  const plain = text.replace(TOKEN, ' ').replace(HALF, '50%').replace(NOT, ' ').replace(new RegExp(`\\b(${any(TENS)})[ -](${any(ONES)})\\b`, 'gi'), (_, t, o) => String(TENS[t.toLowerCase()] + ONES[o.toLowerCase()]))
    .replace(new RegExp(`\\b(?:(${any(ONES)}) )?hundred(?:(?: and)? (\\d{1,2}|${any(WORDS)})\\b(?! hundred))?`, 'gi'), (_, h, r) => String((h ? ONES[h.toLowerCase()] : 1) * 100 + (r ? WORDS[r.toLowerCase()] ?? Number(r) : 0)))
    .replace(new RegExp(`\\b(?:${any(WORDS)})\\b`, 'gi'), w => String(WORDS[w.toLowerCase()])).replace(/\b(\d+) and a half\b/gi, '$1.5');
  return [...plain.matchAll(/(\d{1,2}:\d{2})|(\d+)\s*[-\u2013]\s*(\d+)|(\d+)(?:st|nd|rd|th)\b|(\d+(?:\.\d+)?)(?:\s*(%|per ?cent\b)|[ -]?(min|sec)(?:ute|ond)?s?\b)?/gi)]
    .map(([, clock, a, b, nth, n, percent, time]) => clock ? clock.replace(/^0(?=\d:)/, '') : a ? `${a}-${b}` : nth ? `${nth}th` : `${Number(n)}${percent ? '%' : time ? ` ${time.toLowerCase()}` : ''}`);
}
export class Counted {
  #seen = new Set();
  add(...texts) { for (const t of texts) for (const n of numbersIn(String(t))) this.#keep(n); }
  // Only when something happened (clock times, parts of the game, lengths of time), never how many. For words that nobody counted, like the question.
  addWhen(...texts) { for (const t of texts) for (const n of numbersIn(String(t))) if (/:|th$|min$|sec$/.test(n)) this.#keep(n); }
  #keep(n) { this.#seen.add(n); const s = n.split('-'); if (s.length === 2) this.#seen.add(`${s[1]}-${s[0]}`); }
  has(n) { return this.#seen.has(n); }
}
// The numbers in this text that none of these counted.
export const strange = (text, ...counted) => [...new Set(numbersIn(text).filter(n => !counted.some(c => c.has(n))))];
