// Cuts a game into possessions. Rules: engine/MEASURES.md, "Possession".
export const toSeconds = clock => { const [m, s] = String(clock).split(':'); return +m * 60 + +s };
const points = e => !e.made ? 0 : e.type === 'ft' ? 1 : e.type === 'shot' ? (e.kind === 'three' ? 3 : 2) : 0;
export const pointsOf = points;
// Period lengths. A game without a format has two 20-minute halves and 5-minute overtimes.
export const formatOf = game => { const f = game.format || {}, ok = (x, d) => x > 0 ? +x : d; return { periods: ok(f.periods, 2), minutes: ok(f.minutes, 20), overtime: ok(f.overtime, 5) } };
const fullClock = (game, period) => { const f = formatOf(game); return `${String(period > f.periods ? f.overtime : f.minutes).padStart(2, '0')}:00` };
export const inOrder = game => game.events.slice().sort((a, b) => a.seq - b.seq);

// Is there a bonus free throw for this made shot: same team, same clock, "1 of 1", before the ball is live again?
function hasBonusThrow(events, i) {
  const s = events[i];
  for (let j = i + 1; j < events.length; j++) {
    const e = events[j];
    if (e.period !== s.period || e.clock !== s.clock) return false;
    if (e.type === 'ft') return e.team === s.team && e.of === 1;
    if (e.type === 'shot' || e.type === 'turnover' || e.type === 'rebound' || e.type === 'end') return false;
  }
  return false;
}

// Internal form: `list` holds the event objects. The exported cutPossessions gives the shared shape.
export function cutDetailed(game, events = inOrder(game)) {
  const out = [];
  let cur = null, period = null, startClock = null, waiting = [], lastClock = null;
  // startKnown: is the time of the event that starts the next possession on record? unsure: an event with no time came since the last play.
  let startKnown = true, unsure = false;
  const open = team => { cur = { team, period, startClock, startKnown, list: waiting, acted: false, last: null }; waiting = [] };
  const close = (endClock, endedBy, known) => {
    if (cur && cur.acted) {
      let pts = 0, off = 0, first = null;
      for (const e of cur.list) if (e.team === cur.team) {
        pts += points(e);
        if (e.type === 'rebound' && e.off) off++;
        if (e.type === 'shot' && !first) first = e;
      }
      const start = toSeconds(cur.startClock);
      out.push({ id: `${game.id}-p${out.length + 1}`, gameId: game.id, team: cur.team, period: cur.period, startClock: cur.startClock, endClock,
        seconds: start - toSeconds(endClock), list: cur.list, points: pts,
        firstShotSeconds: first ? start - toSeconds(first.clock) : null, offRebounds: off, endedBy, startKnown: cur.startKnown });
    } else if (cur) waiting = cur.list;
    cur = null; startClock = endClock; startKnown = known;
  };
  const noReason = () => cur.last === 'ft' ? 'ft' : 'shot';
  events.forEach((e, i) => {
    if (e.period !== period) {
      if (cur) close('00:00', 'period', true);
      period = e.period; waiting = []; cur = null;
      startClock = fullClock(game, period); startKnown = true; unsure = false;
    }
    lastClock = e.clock;
    if (e.type === 'start') { startClock = e.noClock ? fullClock(game, period) : e.clock; startKnown = !e.noClock; return }
    if (e.type === 'end') { if (cur) close(e.clock, 'period', !e.noClock); return }
    if (e.noClock) unsure = true;
    if (e.type === 'foul') { (cur ? cur.list : waiting).push(e); return }
    if (e.type === 'rebound' && !e.off) {
      if (cur && cur.team !== e.team) { cur.list.push(e); close(e.clock, 'def_rebound') }
      else if (cur && e.noClock && !cur.acted) cur.startKnown = false;
      if (!cur) { startClock = e.clock; startKnown = !e.noClock; open(e.team) }
      return;
    }
    if (e.type !== 'shot' && e.type !== 'ft' && e.type !== 'turnover' && e.type !== 'rebound') return;
    if (cur && cur.team !== e.team) close(e.clock, noReason(), !unsure);
    if (!cur) { if (e.type === 'rebound' && e.noClock) startKnown = false; open(e.team) }
    cur.list.push(e);
    if (e.type === 'rebound') return;
    cur.acted = true; cur.last = e.type; unsure = false;
    if (e.type === 'turnover') close(e.clock, 'turnover', !e.noClock);
    else if (e.type === 'ft') { if (e.made && e.n === e.of) close(e.clock, 'ft', !e.noClock) }
    else if (e.made && !hasBonusThrow(events, i)) close(e.clock, 'shot', !e.noClock);
  });
  if (cur) close(lastClock, 'period', true);
  return out;
}

export function cutPossessions(game) {
  return cutDetailed(game).map(({ list, id, gameId, team, period, startClock, endClock, seconds, points, firstShotSeconds, offRebounds, endedBy, startKnown }) =>
    ({ id, gameId, team, period, startClock, endClock, seconds, events: list.map(e => e.id), points, firstShotSeconds, offRebounds, endedBy, startKnown }));
}
