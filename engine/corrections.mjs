// Applies accepted corrections to a copy of the game. The game passed in is never changed.
export function applyCorrections(game, corrections = []) {
  const byEvent = new Map(), known = new Set(game.events.map(e => e.id));
  for (const c of corrections || []) {
    if (!known.has(c.eventId) || c.field === 'id') continue;
    if (!byEvent.has(c.eventId)) byEvent.set(c.eventId, new Map());
    const fields = byEvent.get(c.eventId), f = fields.get(c.field) || { asked: false };
    if (c.status === 'accepted') { f.set = true; f.to = c.to; f.asked = false }
    else if (c.status === 'questioned') f.asked = true;
    else if (c.status === 'rejected') f.asked = false;
    fields.set(c.field, f);
  }
  const questioned = new Set(game.questioned || []), events = [];
  for (const e of game.events) {
    const copy = { ...e }; if (e.loc) copy.loc = { ...e.loc };
    let gone = false;
    for (const [field, f] of byEvent.get(e.id) || []) {
      if (f.asked) questioned.add(e.id);
      if (!f.set) continue;
      if (field === 'deleted') gone = f.to === true; else copy[field] = f.to;
      if (field === 'clock') delete copy.noClock;   // a person has now given the time
    }
    if (!gone) events.push(copy);
  }
  const out = { ...game, final: { ...game.final }, starters: Object.fromEntries(Object.entries(game.starters || {}).map(([k, v]) => [k, v.slice()])),
    events, links: (game.links || []).map(l => ({ ...l })) };
  // Kept on the game so that measures can list these events as unclear.
  if (questioned.size) out.questioned = [...questioned];
  return out;
}
