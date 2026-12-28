// build.mjs uses this form only when it gives back exactly the same season. If not, it sends the season as it is, in `plain`.
// Season data made small for the page, and unpacked again. build.mjs proves pack then unpack gives the same season.
const S = { s: 'strong', w: 'weak', n: 'not_found' };
export function packSeason(season) {
  const sigs = [], idx = new Map(), strs = [], sidx = new Map();
  const str = v => { if (typeof v !== 'string') return v; if (!sidx.has(v)) { sidx.set(v, strs.length); strs.push(v); } return [sidx.get(v)]; };
  const games = season.games.map(g => {
    const { events, links, ...meta } = g;
    const first = Number(events[0].id.slice(1));
    const ev = events.map(e => {
      const { id, seq, period, clock, ...rest } = e, keys = Object.keys(rest), k = keys.join();
      if (!idx.has(k)) { idx.set(k, sigs.length); sigs.push(keys); }
      const c = Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));
      return [idx.get(k), period, c, ...keys.map(x => typeof rest[x] === 'boolean' ? (rest[x] ? 1 : 0) : x === 'loc' ? [rest[x].x, rest[x].y] : str(rest[x]))];
    });
    const lk = links.map(l => [Number(l.eventId.slice(1)) - first, l.start, l.status[0]]);
    return { meta, first, ev, lk };
  });
  const { games: _, ...meta } = season;
  return { meta, sigs, strs, games };
}
export function unpackSeason(p) {
  if (p.plain) return p.plain;
  const pad = n => String(n).padStart(2, '0'), eid = n => 'e' + String(n).padStart(5, '0');
  const bools = new Set(['made', 'off', 'noClock']);
  return {
    ...p.meta, games: p.games.map(g => ({
      ...g.meta,
      events: g.ev.map(([s, period, c, ...v], i) => {
        const e = { id: eid(g.first + i), seq: i + 1, period, clock: pad(Math.floor(c / 60)) + ':' + pad(c % 60) };
        p.sigs[s].forEach((k, j) => { const x = v[j]; e[k] = bools.has(k) ? !!x : k === 'loc' ? { x: x[0], y: x[1] } : Array.isArray(x) ? p.strs[x[0]] : x; });
        return e;
      }),
      links: g.lk.map(([n, start, st]) => ({ eventId: eid(g.first + n), start, end: start ? start + 10 : 10, status: S[st], by: 'rule' })),
    })),
  };
}
