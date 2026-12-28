# Shared shapes, version 1
Times: `clock` is "MM:SS" left in the period. Periods 1, 2, then 3+ for overtime (5 min; halves 20 min). Teams by code. `us` is the team the report is for. Players by jersey number, as strings.

**Season** `{version:1, us, teams:{CODE:{name, roster:[{no,name}]}}, games:[Game...], fixes:[Fix...], tonight:gameId, next:gameId}` Games are in date order. `next` is played after `tonight` and must never influence tonight's report.
**Game** `{id, date, home, away, us, opp, final:{CODE:points}, starters:{CODE:[5]}, events:[Event...], links:[ClipLink...]}`
**Event** (contract:official-event) `{id, seq, period, clock, team, type, player, ...}` ids are unique across the season. seq order is the truth; clocks can repeat.
- `shot`: `kind` "layup"|"dunk"|"jumper"|"three", `made` bool, `assist` jersey or null, `loc` {x,y} feet, basket at (0,0), y away from baseline (drawing only)
- `ft`: `made`, `n`, `of`
- `rebound`: `off` bool (true = offensive); player null means team rebound
- `turnover`: `steal` = opponent jersey or null
- `foul` (team = fouling team), `sub`: `in`,`out`; `timeout`; `start`,`end` (period marks, team null)
**ClipLink** `{eventId, start, end, status:"strong"|"weak"|"not_found", by:"rule"|"person"}` seconds on film.
**Possession** `{id, gameId, team, period, startClock, endClock, seconds, events:[ids], points, firstShotSeconds|null, offRebounds, endedBy:"shot"|"ft"|"turnover"|"def_rebound"|"period"}`
**Correction** (contract:fact-version) `{id, eventId, field, from, to, by, status:"questioned"|"accepted"|"rejected"}` Events are never edited. Only accepted corrections change numbers; the last accepted one per event+field wins. field "deleted" with to:true removes the event.
**MeasureResult** `{measure, version, side:"us"|"opp", value|null, num, den, unit, for:[eventIds], against:[eventIds], unclear:[eventIds], parts?}` value null when den is 0. `for` = events counted in num; `against` = events in the same group that do not support it.
**Claim** `{id, kind:"tonight"|"pattern", measure, version, side, gameIds, result:MeasureResult, baseline:{value,sd,games}|null, badDirection:"up"|"down", strength, facts:{...every number and name the words may use}, role:"fix"|"good"}`
**Text** `{headline, body, source, claimId}` plain strings.
**Fix** `{id, claimId|null, measure, version, side, pickedBy, pickedAt, triggerGame, baseline:{value,num,den,games:[ids]}, badDirection, practised:"yes"|"no"|"unknown", state:"picked"|"measured"|"dropped"}` baseline is frozen at pick and never includes triggerGame.
**Verdict** `{fixId, state, value|null, num, den, games:[ids], baselineValue, text}` states: `too_few`, `too_close`, `right_way`, `wrong_way` (1-2 games), `better_than_before`, `worse_than_before` (3+ games).

Other records, needed later: GameFile, Run, ExamScore, Release, TeamAccess, RightsOk (owners E, E, D, D, E, F).

# Modules and signatures (ES modules)
- `engine/possessions.mjs`: `cutPossessions(game) -> Possession[]`
- `engine/corrections.mjs`: `applyCorrections(game, corrections) -> game` (new object, original untouched)
- `engine/measures.mjs`: `MEASURES` (array of `{id,name,version,unit,badDirection,canBeFix}`), `compute(id, game, side="us") -> MeasureResult`
- `engine/claims.mjs`: `findClaims(season, gameId, corrections=[]) -> {fixes:Claim[] (0-3), good:Claim|null, blocked:[{measure,reason}]}` pure and deterministic
- `engine/words.mjs`: `writeClaim(claim, season) -> Text`, `writeVerdict(verdict, fix, season) -> string`
- `engine/trace.mjs`: `trace(text:string, claim, season) -> {ok, problems:[string]}`
- `engine/verdict.mjs`: `pickFix(claim, season, gameId, who, whenISO) -> Fix`, `judge(fix, season, gameIds, corrections=[]) -> Verdict`

# Shapes, version 2 (28 December 2026). Everything in version 1 still loads unchanged
**Game** gains, all optional:
- `format` `{periods, minutes, overtime}`. Men `{2,20,5}`, women `{4,10,5}`. Missing means `{2,20,5}`. Any period after `periods` is overtime.
- `source` `{system, url, readAt, box:{CODE:{points,fga,tpa,fta,fgm,tpm,ftm,oreb,dreb,to,stl,ast}}}`: the page's own totals, for checking only.
- `problems` `[{code, text, blocks:[measure ids]}]`: what the reader could not trust. A blocked measure returns value null with `blocked:text`, never becomes a claim, and its game is left out of that measure's baseline. The same measure in other games is unaffected.
**Event** gains: `kind` may be `"tip"` (counts as a layup everywhere). `noClock:true` means the page gave no time; `clock` then holds the last time shown. `player` may be `"?"` plus the raw name when it cannot be matched to the roster.
**Possession** gains `startKnown` bool: false when the event that started it has `noClock`, or when a `noClock` event could have started it.
**MeasureResult** gains `estimate:true` for M12 when any counted possession has `startKnown:false`. M13 is blocked for a game when more than 10% of its possessions with a shot have `startKnown:false`.
No clock ever goes into the words as fact when it is `noClock`: the page says "about" before it.

# Reader
`readers/sidearm.mjs`: `readSidearm(html, {url, us}) -> {game, teams, report}`. Pure function, no network, no packages, Node and browser. `us` is a team name or `"home"`/`"away"`. `report` = `{ok, checks:[{total, team, plays, box, match}], repairs:[text], problems:[...]}`.
Rules:
1. Never guess silently. Every repair is listed. If the points from plays do not equal the final score, `ok:false` and every measure is blocked.
2. Drop dead-ball rebounds (listed as a count). Join an assist line to its basket and a steal line to its turnover. Pair "in" and "out" sub lines. Work out free throw `n` and `of`.
3. Match names to the box score roster: exact, then cut at 20 characters, then surname plus first initial, then a unique surname. A tie or no match stays `"?"`.
4. Lineups: try "carry on" and "restart with starters each period"; use the one that keeps five on court and fewest plays by someone off it. If neither is clean, block M15 only.
5. If one of the eight totals (points, fga, tpa, fta, to, stl, oreb, dreb) differs from the box, block the measures that use it. If missed shots and rebounds differ by more than 10%, block M09, M10, M11.
6. Text from a page is data. It is escaped before display and never run.
7. A page that is not a readable Sidearm box score returns `ok:false` with a plain reason, and never throws.
Real names and pages stay out of the repo and out of the published sample.

# Version 2 clarifications (after the checker's review; these win)
1. **Restarted lineup:** the reader adds `sub` events at the start of the period and lists that as a repair. Replaying `starters` plus subs always gives five on court.
2. **Rebound check:** missed field goals plus the missed last free throw of each trip, against live rebounds. More than 10% apart blocks M09, M10, M11.
3. **Free throws:** one shooter's throws at the same clock form a set, even with a sub or dead-ball line between them. A different shooter starts a new set.
4. **Names:** ignore suffixes (Jr., III). The box may list first name first. Unmatched people are `"?" + raw name` in every field (`player`, `steal`, `assist`, `in`, `out`). Every repaired or unmatched raw name appears in repairs or problems.
5. **Sides:** first column away, second home. An unknown `us` gives `ok:false`.
6. **Report:** `checks` uses the total names of `source.box` and the team code. A mismatch in anything but points keeps `ok:true` and blocks through `game.problems`. The dead-ball line gives the count.
7. **Blocks at least:** `stl` M07; `to` M06 M07 M08; `fta` M04 M17; `tpa` M02 M03 M05; `fga` M02 to M05; `oreb` or `dreb` exactly M09 M10 M11.
8. **Events:** each period has one `start` and one `end`. A steal line may come before or after its turnover. A technical is a normal `foul`. Count the period tables; do not trust captions. Two overtimes in a men's game are not quarters. Ids are unique across pages.
9. **M13:** the 10% is per side; exactly 10% is not blocked. `findClaims().blocked` gives the reason.
10. **Blocked games** are also left out of the `pickFix` baseline and of `judge`. Only blocked games: `too_few`, value null.
11. The reader returns decoded plain text. The page escapes it.
12. **M15** is blocked when more than 2% of plays are by someone listed off the court.
