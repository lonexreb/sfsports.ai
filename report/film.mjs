// Where a play is on the film. The worker saved when each clock time was on the picture: [[first second, last second, period, clock], ...].
const BEFORE = 7, AFTER = 3, STOPPED = 4, LONGEST = 60, GAP = 25;

// The clock on the film is only used when it shows the same number of periods as the official record.
// Otherwise a second half could be taken for a first, and every clip would be wrong.
export const usable = (track, periods) => track.length > 0 && Math.max(...track.map(x => x[2])) === periods;

export function clip(track, { period, clock, about = false }) {
  const mine = track.filter(x => x[2] === period), here = mine.filter(x => x[3] === clock);
  let first, last;
  if (here.length) { first = here[0][0]; last = here.at(-1)[1]; }
  else {
    const before = mine.filter(x => x[3] > clock).at(-1), after = mine.find(x => x[3] < clock);
    if (!before || !after || after[0] - before[1] > GAP) return null;
    first = before[1]; last = after[0];
  }
  const loose = about || last - first > STOPPED;
  return { start: Math.max(0, Math.round((first - BEFORE) * 10) / 10), end: Math.round((Math.min(last, first + LONGEST) + AFTER) * 10) / 10, sure: !loose };
}

// With no clock to read, plays a coach placed by hand say where others are. moments: [{ at, period, clock }].
// Between two of them the clock ran for a known time, so a play can only be in one stretch of film. The more the clock stopped, the longer that stretch.
const EARLY = 6, LATE = 2, WIDEST = 30, NEXT = 90;
export const placed = at => ({ start: Math.max(0, Math.round((at - EARLY) * 10) / 10), end: Math.round((at + LATE) * 10) / 10, sure: true });
export function nearby(moments, { period, clock, about = false }) {
  const mine = moments.filter(m => m.period === period).sort((a, b) => a.at - b.at), before = mine.filter(m => m.clock >= clock).at(-1), after = mine.find(m => m.clock <= clock);
  // Places that go against each other, like a later play with more time on the clock: one is wrong, so none is used.
  if (!before || mine.some((m, i) => i && m.clock > mine[i - 1].clock)) return null;
  const first = before.at + before.clock - clock, last = after ? after.at - (clock - after.clock) : null;
  // The same clock time as a placed play, like two free throws: close to it, on either side.
  if (after && before.clock === clock && after.clock === clock) return around(Math.min(before.at, after.at) - 10, Math.max(before.at, after.at) + 20, false);
  if (last === null) return before.clock - clock > NEXT ? null : around(first - EARLY, first + WIDEST, false); // the stops since then are not known yet
  if (last - first > WIDEST || last - first < -STOPPED) return null;
  return around(Math.min(first, last) - EARLY, Math.max(first, last) + AFTER, !about && last - first <= STOPPED);
}
const around = (start, end, sure) => ({ start: Math.max(0, Math.round(start * 10) / 10), end: Math.round(end * 10) / 10, sure });
