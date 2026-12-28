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
