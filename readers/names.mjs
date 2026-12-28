// Matches a name in the plays to the box score roster. Never guesses between two people.
const SUFFIX = new Set(['JR', 'SR', 'II', 'III', 'IV', 'V']);
export const flat = s => String(s).normalize('NFD').replace(/\p{M}/gu, '').toUpperCase().replace(/[^\p{L}\p{N}]/gu, '');
const printed = s => s.toUpperCase().replace(/\s*,\s*/g, ',').replace(/\s+/g, ' ').trim();
const words = s => s.split(/\s+/).filter(w => flat(w));

// Every way to read a printed name as surname and first name. "Last, First" has one; "First Last" has a few.
function readings(name, dropSuffix, swapped = false) {
  let segs = name.split(',').slice(0, 6).map(s => words(s).slice(0, 12)).filter(s => s.length);
  if (dropSuffix) {
    const count = () => segs.reduce((n, s) => n + s.length, 0);
    segs = segs.filter(s => !(s.length === 1 && flat(s[0]) !== 'V' && SUFFIX.has(flat(s[0])) && count() > 2));
    segs = segs.map(s => { const kept = s.filter((w, i) => i === 0 || !SUFFIX.has(flat(w))); return kept });
  }
  const make = (last, first) => ({ last: flat(last.join('')), first: flat(first.join('')) });
  if (!segs.length) return [];
  if (segs.length > 1) return [make(segs[0], segs.slice(1).flat())];
  const w = segs[0], out = [];
  if (w.length === 1) return [make(w, [])];
  for (let i = 1; i < w.length; i++) { out.push(make(w.slice(i), w.slice(0, i))); if (swapped) out.push(make(w.slice(0, i), w.slice(i))) }
  return out;
}
const keys = (name, drop) => new Set(readings(name, drop, true).map(r => `${r.last}|${r.first}`));

// roster: [{id, name}] -> function(raw) -> {id, how}: how is null for a plain match, a reason for a repaired one, "none" or "tie" when it stays "?".
export function matcher(roster) {
  const people = roster.map(p => ({ id: p.id, printed: printed(p.name), commas: p.name.includes(','), exact: keys(p.name, false), plain: keys(p.name, true), parts: readings(p.name, true),
    long: [...readings(p.name, false), ...readings(p.name, true)].flatMap(r => [r.last + r.first, r.first + r.last]) }));
  const known = new Map();
  const meets = (a, b) => { for (const x of a) if (b.has(x)) return true; return false };
  const work = raw => {
    const exact = keys(raw, false), plain = keys(raw, true), parts = readings(raw, true), short = flat(raw), comma = raw.includes(',');
    const cut = raw.length >= 18 && raw.length <= 20;
    const steps = [
      [p => meets(exact, p.exact), p => p.commas !== comma ? 'the box prints the first name first or last' : p.printed === printed(raw) ? null : 'same name apart from accents, punctuation or spacing'],
      [p => meets(plain, p.plain), () => 'same name apart from a suffix or its order'],
      [p => cut && short.length > 8 && p.long.some(l => l.length > short.length && l.startsWith(short)), () => 'name cut at 20 characters'],
      [p => parts.some(a => a.first && p.parts.some(b => b.last === a.last && b.first && b.first[0] === a.first[0])), () => 'same surname and first initial'],
      [p => parts.some(a => a.last && p.parts.some(b => b.last === a.last)), () => 'the only player with that surname'],
    ];
    for (const [test, how] of steps) {
      const hits = people.filter(test);
      if (hits.length === 1) return { id: hits[0].id, how: how(hits[0]) };
      if (hits.length > 1) return { id: '?' + raw, how: 'tie' };
    }
    return { id: '?' + raw, how: 'none' };
  };
  return raw => { let r = known.get(raw); if (!r) known.set(raw, r = work(raw)); return r };
}
