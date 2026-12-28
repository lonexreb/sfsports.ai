// Follows a picked fix into later games. Rules: engine/MEASURES.md, "Verdict rules".
import { MEASURES, prepare, measure } from './measures.mjs';
import { applyCorrections } from './corrections.mjs';
import { writeVerdict } from './words.mjs';

const TEN_PERCENT = 1.2816;   // one-sided test at the 10% level
// Shares use a two-proportion z test. The others are totals per chance, so they use a Poisson-style variance:
// spread = CLUMP x rate. Points come in twos and threes and free throws in pairs, so CLUMP is above 1.
const CLUMP = { M04: 1.9, M08: 2.2, M11: 2.2, M13: 2.2, M17: 1.9 };

// num and den of the figure a fix follows. For the quick/slow pattern that is the weaker of the two sides.
const figure = (r, part) => part ? r.parts[part] : { num: r.num, den: r.den };
const sum = (list, k) => list.reduce((s, x) => s + x[k], 0);

export function pickFix(claim, season, gameId, who, whenISO) {
  const at = season.games.findIndex(g => g.id === gameId);
  if (at < 0) throw new Error(`Unknown game ${gameId}`);
  const part = claim.measure === 'M13' ? claim.facts.bad : null;
  const games = season.games.slice(0, at).filter(g => claim.kind !== 'pattern' || claim.gameIds.includes(g.id));
  const rows = games.map(g => ({ id: g.id, r: measure(prepare(g), claim.measure, claim.side) })).filter(x => !x.r.blocked).map(x => ({ id: x.id, ...figure(x.r, part) })).filter(r => r.den > 0);
  const num = sum(rows, 'num'), den = sum(rows, 'den');
  return { id: `fix-${claim.id}`, claimId: claim.id, measure: claim.measure, version: claim.version, side: claim.side, pickedBy: who, pickedAt: whenISO, triggerGame: gameId,
    baseline: { value: den ? num / den : null, num, den, games: rows.map(r => r.id) }, badDirection: claim.badDirection, practised: 'unknown', state: 'picked', ...(part ? { part } : {}) };
}

export function judge(fix, season, gameIds, corrections = []) {
  const skip = new Set([fix.triggerGame, ...(fix.baseline.games || [])]), want = new Set(gameIds || []);
  const all = season.games.filter(g => want.has(g.id) && !skip.has(g.id)).map(g => ({ id: g.id,
    r: measure(prepare(corrections?.length ? applyCorrections(g, corrections) : g), fix.measure, fix.side) }));
  // A game where this measure is blocked tells us nothing, so it is left out and named in `skipped`.
  const skipped = all.filter(x => x.r.blocked).map(x => x.id), rows = all.filter(x => !x.r.blocked).map(x => ({ id: x.id, ...figure(x.r, fix.part) }));
  const num = sum(rows, 'num'), den = sum(rows, 'den'), base = fix.baseline, value = den ? num / den : null;
  let state = 'too_few';
  if (den >= 10 && base.den > 0) {
    const pooled = (num + base.num) / (den + base.den), clump = CLUMP[fix.measure];
    const se = Math.sqrt((clump ? clump * pooled : pooled * (1 - pooled)) * (1 / den + 1 / base.den));
    const bad = fix.badDirection || MEASURES.find(m => m.id === fix.measure).badDirection;
    // A picked M13 fix always follows the weaker side, where more points is the right way.
    const gain = (fix.part || bad === 'down' ? 1 : -1) * (value - base.value), z = se > 0 ? gain / se : 0, many = rows.length >= 3;
    state = z >= TEN_PERCENT ? (many ? 'better_than_before' : 'right_way') : z <= -TEN_PERCENT ? (many ? 'worse_than_before' : 'wrong_way') : 'too_close';
  }
  const verdict = { fixId: fix.id, state, value, num, den, games: rows.map(r => r.id), baselineValue: base.value, text: '', ...(skipped.length ? { skipped } : {}) };
  verdict.text = writeVerdict(verdict, fix, season);
  return verdict;
}
