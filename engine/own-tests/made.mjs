// Made-up seasons for the tests: the invented season's possessions, shuffled into new games with real-looking teams and players.
import { readFileSync } from 'node:fs';
import { cutDetailed, pointsOf } from '../possessions.mjs';
import { findClaims } from '../claims.mjs';
export const season = JSON.parse(readFileSync(new URL('../../games/season.json', import.meta.url)));
const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 };
const clock = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const pile = { us: [], opp: [] };
for (const g of season.games) for (const p of cutDetailed(g)) pile[p.team === g.us ? 'us' : 'opp'].push({ p, g });
export function madeSeason(seed, count = 9) {
  const R = rng(seed), us = season.us, others = Object.keys(season.teams).filter(c => c !== us), move = (no, from, to) => {
    if (no == null) return no;
    const a = season.teams[from].roster, b = season.teams[to].roster; return b[Math.max(0, a.findIndex(x => x.no === no)) % b.length].no };
  const games = Array.from({ length: count }, (_, k) => {
    const opp = others[(k + seed) % others.length], events = [], id = `m${seed}g${k + 1}`, n = 28 + Math.floor(R() * 10), final = { [us]: 0, [opp]: 0 }; let seq = 0;
    for (let period = 1; period <= 2; period++) {
      let left = 1200; const put = e => events.push({ ...e, id: `${id}-${++seq}`, seq, period, clock: clock(Math.max(0, left)) });
      put({ type: 'start', team: null });
      for (let i = 0; i < n * 2; i++) {
        const side = (i + period) % 2 ? 'us' : 'opp', { p, g } = pile[side][Math.floor(R() * pile[side].length)]; let was = null; left -= p.firstShotSeconds ?? p.seconds;
        for (const e of p.list) {
          if (was !== null && e.clock !== was) left -= 6; was = e.clock;
          const team = e.team === g.us ? us : opp, x = { ...e, team, player: move(e.player, e.team, team) }, foe = team === us ? opp : us;
          if (e.assist != null) x.assist = move(e.assist, e.team, team); if (e.steal != null) x.steal = move(e.steal, e.team === g.us ? g.opp : g.us, foe);
          put(x); final[team] += pointsOf(x);
        }
      }
      put({ type: 'end', team: null });
    }
    return { id, date: '', home: us, away: opp, us, opp, final, starters: { [us]: season.teams[us].roster.slice(0, 5).map(p => p.no), [opp]: season.teams[opp].roster.slice(0, 5).map(p => p.no) }, events, links: [] };
  });
  return { ...season, games };
}
// Claims from many made-up games, up to `each` for every measure and role.
export function madeClaims(seasons, each = 12) {
  const out = [], seen = {};
  for (let s = 1; s <= seasons; s++) { const x = madeSeason(s); for (const g of x.games.slice(2)) { const r = findClaims(x, g.id); for (const c of [...r.fixes, r.good]) if (c && (seen[c.role + c.measure + !!c.baseline] = (seen[c.role + c.measure + !!c.baseline] || 0) + 1) <= each) out.push({ claim: c, season: x }) } }
  return out;
}
