// Luck rehearsal. Run: node engine/own-tests/luck.mjs [seasons] [first seed]
// 1. Shuffle: every possession of the invented season (without its last game) goes into one pile, and new seasons are
//    dealt from it. Nothing differs between the games but luck. This sets the bar.
// 2. Second look: seasons played from scratch with other team strengths, to see that the bar holds elsewhere.
import { readFileSync } from 'node:fs';
import { cutDetailed } from '../possessions.mjs';
import { MEASURES, prepare, measure } from '../measures.mjs';
import { baselineOf, strengthOf, findClaims, clearBar, BAR } from '../claims.mjs';
const SEASONS = +(process.argv[2] || 1000), FIX = MEASURES.filter(m => m.canBeFix).map(m => m.id), SEED = +(process.argv[3] || 90001), t0 = Date.now();
const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 };
const real = JSON.parse(readFileSync(new URL('../../games/season.json', import.meta.url)));
const pile = { us: [], opp: [] }, lengths = [];
for (const g of real.games.slice(0, -1)) {
  const p = cutDetailed(g); lengths.push(p.filter(x => x.team === g.us).length);
  for (const x of p) pile[x.team === g.us ? 'us' : 'opp'].push(x);
}
const clock = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const five = ['1', '2', '3', '4', '5'];
const wrap = (id, events) => ({ id, date: '', home: 'A', away: 'B', us: 'A', opp: 'B', final: { A: 0, B: 0 }, starters: { A: five, B: five }, events, links: [] });
function dealt(R, id) {
  const events = [], n = lengths[Math.floor(R() * lengths.length)]; let seq = 0;
  for (let period = 1; period <= 2; period++) {
    let left = 1200;
    const put = e => events.push({ ...e, id: `${id}-${++seq}`, seq, period, clock: clock(Math.max(0, left)) });
    put({ type: 'start', team: null });
    for (let i = 0; i < n; i++) {
      const side = (i + period) % 2 ? 'us' : 'opp', p = pile[side][Math.floor(R() * pile[side].length)], own = p.team; let was = null;
      left -= p.firstShotSeconds ?? p.seconds;
      for (const e of p.list) { if (was !== null && e.clock !== was) left -= 6; was = e.clock; put({ ...e, team: (e.team === own) === (side === 'us') ? 'A' : 'B' }) }
    }
    put({ type: 'end', team: null });
  }
  return wrap(id, events);
}
function played(R, id, P) {
  const events = []; let seq = 0;
  for (let period = 1; period <= 2; period++) {
    let left = 1200, t = R() < .5 ? 'A' : 'B';
    const put = (type, team, more) => events.push({ id: `${id}-${++seq}`, seq, period, clock: clock(left), type, team, player: '1', ...more });
    put('start', null);
    for (;;) {
      left -= 8 + Math.floor(R() * 21); if (left <= 0) break;
      const q = P[t], d = t === 'A' ? 'B' : 'A';
      for (let live = true; live;) {
        let miss = false; live = false;
        if (R() < q.to) put('turnover', t, { steal: R() < q.steal ? '2' : null });
        else if (R() < q.foul) { put('foul', d); put('ft', t, { made: R() < q.ft, n: 1, of: 2 }); miss = R() >= q.ft; put('ft', t, { made: !miss, n: 2, of: 2 }) }
        else { const kind = R() < q.three ? 'three' : R() < q.layup ? 'layup' : 'jumper'; miss = R() >= { three: .33, layup: .57, jumper: .37 }[kind]; put('shot', t, { kind, made: !miss, assist: !miss && R() < .55 ? '3' : null }) }
        if (miss) { const off = R() < q.oreb; put('rebound', off ? t : d, { off }); live = off && left > 8; if (live) left -= 5 }
      }
      t = d;
    }
    left = 0; put('end', null);
  }
  return wrap(id, events);
}
const NS = [5, 6, 7, 8, 10, 12];
// Strongest fix-worthy strength for every game with n earlier games, using the engine's own claims.
function rehearse(makeGame) {
  const top = Object.fromEntries(NS.map(n => [n, []])); let any = 0, clear = 0, count = 0;
  for (let s = 0; s < SEASONS; s++) {
    const R = rng(SEED + s * 7919), next = makeGame(R), games = Array.from({ length: 13 }, (_, i) => next(`s${s}g${i}`));
    const season = { teams: {}, games };
    for (const n of NS) {
      const fixes = findClaims(season, games[n].id).fixes.filter(f => f.kind === 'tonight');
      top[n].push(fixes.length ? fixes[0].strength : 0); count++; any += fixes.length > 0; clear += fixes.some(f => f.standsOut === 'clear');
    }
  }
  return { top, any: any / count, clear: clear / count };
}
const pct = x => `${(x * 100).toFixed(1)}%`;
const spread = R => ({ to: .13 + R() * .08, steal: .4 + R() * .25, foul: .1 + R() * .08, three: .28 + R() * .15, layup: .42 + R() * .2, oreb: .2 + R() * .14, ft: .65 + R() * .1 });
for (const [name, make] of [['shuffle', R => id => dealt(R, id)], ['played', R => { const P = { A: spread(R), B: spread(R) }; return id => played(R, id, P) }]]) {
  const r = rehearse(make);
  console.log(`${name}: ${SEASONS} seasons. Any fix ${pct(r.any)}, a clear fix ${pct(r.clear)}`);
  for (const n of NS) {
    const v = r.top[n].slice().sort((a, b) => b - a), q = f => v[Math.floor(v.length * f)].toFixed(2);
    console.log(`  ${n} earlier games: any ${pct(v.filter(x => x >= BAR).length / v.length)}, clear at ${clearBar(n)} ${pct(v.filter(x => x >= clearBar(n)).length / v.length)}, bar for 10% ${q(.1)}, for 8% ${q(.08)}`);
  }
}
console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s`);
