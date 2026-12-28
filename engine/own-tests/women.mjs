// Test helper: an invented women's season in shapes version 2 (four 10-minute quarters). Adapted from games/make.mjs.
// Rosters hold 15 players, with two who share a last name and some whose names are ordinary words.
// Rebounds carry no clock, as in real files, when `noClock` is on. unknown: share of player names that could not be matched.
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 };
export const US = 'EXW';
const names = { EXW: 'Example College', UPC: 'University of the Coast', SMP: 'Sample State', SMU: 'Sample', NOR: "St. Nora's", LAK: 'Lakeside A&M', PIN: 'Pinecrest', HAR: 'The Harbor', MES: 'Mesa Valley', RID: 'Ridgeway' };
const nos = ['4', '11', '23', '30', '12', '5', '15', '21', '32', '0', '00', '1', '2', '3', '10'];
const last = ['Adler', 'You', 'Long', 'Smith', 'Smith', 'Box', 'Smith-Jones', "O'Dell", 'Points', 'Sample', 'Young Jr.', 'Take', 'Best', 'Ruiz III', 'Free'];
const first = ['Ana', 'Bea', 'Cam', 'Dee', 'Eve', 'Fay', 'Gia', 'Hal', 'Ida', 'Joy', 'Kay', 'Liv', 'Mia', 'Nia', 'Ona'];
export const teams = Object.fromEntries(Object.keys(names).map((c, k) => [c, { name: names[c], roster: nos.map((no, i) => ({ no, name: k % 2 ? `${last[i]}, ${first[i]}` : `${first[i]} ${last[i]}` })) }]));
const base = { to: .19, steal: .55, oreb: .32, three: .3, layup: .55, foul: .14, p: { tip: .5, layup: .52, jumper: .34, three: .31 }, ft: .7, ast: .6 };

export function womensSeason(seed = 1, { count = 9, noClock = true, unknown = 0, version2 = true, format = { periods: 4, minutes: 10, overtime: 5 }, tie = false, tonight = {} } = {}) {
  let eid = 0;
  const play = (id, opp, home, R, mod) => {
    const pick = a => a[Math.floor(R() * a.length)], away = home === US ? opp : US, other = t => t === home ? away : home, P = { [US]: { ...base, ...mod.us }, [opp]: { ...base, ...mod.opp } };
    const ev = [], on = {}, starters = {}, score = { [home]: 0, [away]: 0 }; for (const c of [home, away]) { on[c] = nos.slice(0, 5); starters[c] = on[c].slice() }
    let per, left; const ck = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; let shown = '';
    const name = p => p != null && R() < unknown ? `?RAW${p}` : p;
    // An event with no time keeps the last time shown.
    const add = (team, type, player, x = {}, time = true) => { if (time) shown = ck(left); ev.push({ id: `${id}/${++eid}`, seq: ev.length + 1, period: per, clock: shown, team, type, player: name(player), ...x, ...(time ? {} : { noClock: true }) }) };
    const fts = (t, p, of) => { let m; for (let n = 1; n <= of; n++) { m = R() < P[t].ft; add(t, 'ft', p, { made: m, n, of }); if (m) score[t]++ } return m };
    const reb = t => { const off = R() < P[t].oreb, c = off ? t : other(t); add(c, 'rebound', R() < .1 ? null : pick(on[c]), { off }, !noClock); return off };
    const period = (p, len, t) => {
      per = p; left = len; add(null, 'start', null);
      while (left > 0) {
        let use = R() < .2 ? 3 + Math.floor(R() * 6) : 10 + Math.floor(R() * 16), go = true, again = false;
        while (go) {
          if (use >= left) { left = 0; break } left -= use; const q = P[t];
          if (R() < q.to) { add(t, 'turnover', pick(on[t]), { steal: R() < q.steal ? name(pick(on[other(t)])) : null }); go = false }
          else if (R() < q.foul) { const d = other(t); add(d, 'foul', pick(on[d])); if (!fts(t, pick(on[t]), 2) && reb(t)) { use = 2 + Math.floor(R() * 12); again = true } else go = false }
          else {
            const k = again && R() < .3 ? 'tip' : R() < q.three ? 'three' : R() < q.layup ? 'layup' : 'jumper', s = pick(on[t]), made = R() < q.p[k];
            add(t, 'shot', s, { kind: k, made, assist: made && R() < q.ast ? name(pick(on[t].filter(n => n !== s))) : null });
            if (made) { score[t] += k === 'three' ? 3 : 2; go = false } else if (reb(t)) { use = 2 + Math.floor(R() * 12); again = true } else go = false;
          }
        }
        if (R() < .12 && left > 0) { const c = pick([home, away]), i = Math.floor(R() * 5), n = pick(nos.filter(n => !on[c].includes(n))); add(c, 'sub', null, { in: n, out: on[c][i] }); on[c][i] = n }
        t = other(t);
      }
      left = 0; add(null, 'end', null);
    };
    for (let p = 1; p <= format.periods; p++) period(p, format.minutes * 60, R() < .5 ? home : away);
    if (tie && score[home] !== score[away]) { const t = score[home] < score[away] ? home : away, x = ev.pop(); while (score[home] !== score[away]) { score[t]++; add(t, 'ft', '4', { made: true, n: 1, of: 1 }) } x.seq = ev.length + 1; ev.push(x) }
    for (let p = format.periods + 1; score[home] === score[away]; p++) period(p, format.overtime * 60, R() < .5 ? home : away);
    return { id, date: `2027-01-${String(+id.split('g')[1]).padStart(2, '0')}`, home, away, us: US, opp, final: score, starters, events: ev, links: [], ...(version2 ? { format, problems: [] } : {}) };
  };
  const R = rng(seed), opps = Object.keys(names).filter(c => c !== US);
  const games = Array.from({ length: count }, (_, i) => play(`w${seed}g${i + 1}`, opps[(i + seed) % opps.length], i % 2 ? US : opps[(i + seed) % opps.length], R, i === count - 1 ? tonight : {}));
  return { version: 2, us: US, teams, games, fixes: [], tonight: games.at(-1).id, next: null };
}
// Copies a season and marks a problem in one game.
export const withProblem = (season, gameId, blocks, text = 'The page and the plays do not agree on this') =>
  ({ ...season, games: season.games.map(g => g.id === gameId ? { ...g, problems: [...(g.problems || []), { code: 'test', text, blocks }] } : g) });
