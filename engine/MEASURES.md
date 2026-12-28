# Measure definitions, version 1 (written before the code)
**Possession.** Starts when a team gets the ball, ends on: a made shot (unless a free throw for that shot follows at the same clock), a made last free throw, a defensive rebound, a turnover, or the period end. An offensive rebound continues the same possession. startClock is the clock of the event that ended the previous possession (or the period start). A possession exists only if it holds a shot, free throw or turnover by that team. Points are that team's points in it. firstShotSeconds = startClock minus clock of the first shot (null if none).
FGA = shots. Layups include dunks. "side us" measures our own figure; M08, M10, M11 are always about the side named by `side` as the team that suffers. OREB/DREB include team rebounds.

| id | name | num / den | fix? | bad |
|---|---|---|---|---|
| M01 | points per possession | points / possessions | no | down |
| M02 | three-point share | threes tried / FGA | no | - |
| M03 | layup share of twos | layups tried / two-point tries | yes | down |
| M04 | free throws per shot | FTA / FGA | yes | down |
| M05 | shooting by kind | made / FGA; parts layup, other two, three | no | - |
| M06 | turnovers per possession | turnovers / possessions | yes | up |
| M07 | steals against, per possession | turnovers with a steal / possessions | yes | up |
| M08 | points given up right after our turnovers | opponent points on the possession directly after each of our turnovers / our turnovers | yes | up |
| M09 | offensive rebound rate | our OREB / (our OREB + their DREB) | yes | down |
| M10 | defensive rebound rate | our DREB / (our DREB + their OREB) | yes | down |
| M11 | second-chance points allowed | opponent points scored after their first offensive rebound in a possession / opponent possessions | yes | up |
| M12 | quick first shots | possessions with firstShotSeconds <= 8 / possessions with a shot | no | - |
| M13 | points: quick versus not | parts quick, slow: points / possessions with a shot | pattern | - |
| M14 | assisted baskets | made shots with an assist / made shots; parts by pair "4>23" | good only | down |
| M15 | points by lineup | parts by five players on court: points for, against, possessions | no | - |
| M16 | opponent points per possession | opponent points / opponent possessions | no | up |
| M17 | free throws given up | opponent FTA / opponent possessions | yes | up |

`for` events: the events in num (M08/M11: the opponent's scoring events; M10: our defensive rebounds; but for a claim about M10 the clips shown are the opponent's offensive rebounds, i.e. `against`). `against`: same-group events not in num (M06: none; M07: turnovers without a steal; M09/M10: the other side's rebounds in that pool; M03: other two-point tries; M14: unassisted baskets).
M06 and M07 overlap, as do M10 and M11: never use both of a pair as separate fixes.

# Claim rules (rule card, version 1)
1. **Tonight** claims: at least 8 events behind the claim (M08 and M11: at least 6 scoring points and 8 turnovers / 5 opponent offensive rebounds), at least 5 earlier games, tonight's value worse than the earlier-games mean by at least 1.28 standard deviations (sd over earlier games, floored at 10% of the mean). Baseline = mean of per-game values over earlier games only; never tonight, never later games.
2. **Pattern** claims pool the last games including tonight: at least 3 games and 20 possessions a side, and a shuffle test at the 1% level. Label them as a pattern.
3. Up to 3 fixes, strongest first by standard deviations. Fewer is fine. Ties by id.
4. Shooting percentages and lineups never become fixes.
5. **Good**: the strongest non-overlapping measure at least 1 sd better than the mean, else assists if at least 50% assisted, else null.
# Verdict rules, version 1
Baseline is frozen at pick: pooled num/den over earlier games excluding the trigger game. One-sided test of new pooled num/den against baseline at the 10% level (two-proportion z for shares; for M08, M11, M17 use a per-possession or per-turnover bootstrap or a Poisson-style variance, state which). den under 10 -> too_few. 1-2 games: right_way / wrong_way / too_close. 3 or more: better_than_before / worse_than_before / too_close. Never say "fixed", never say practice caused it. If practised is not "yes", say so.
# Words
Plain coach language. Headline is an instruction ("Protect the ball from steals"). Body states count, comparison, consequence. Never: confidence score, statistically, p-value, effort, attitude, lazy, injury, fixed, guaranteed. "Tonight" claims say tonight; patterns say over how many games.
# Number tracer
Every digit, spelled-out number (one..twenty, twice, half, double), "n of m", jersey (#4), player or team name, and direction word (more, fewer, up, down, above, below, better, worse) must match the claim's facts. Unknown means not ok.

# Clarifications, version 1.1 (after the checker's review, before building)
- **Luck.** The checker found that with the 1.28 bar, about two in three luck-only games still give a "tonight" fix. So every tonight claim carries `standsOut`: `"clear"` or `"maybe"`. Set the `clear` bar by rehearsal so that at most 1 in 10 luck-only games has any `clear` fix. The words for `maybe` must say it could be a one-off. The page shows the difference in words, not only colour.
- M04 needs at least 20 of our shots, not 8 events in num.
- M05 parts `layup`,`other`,`three`; M13 parts `quick`,`slow`: each `{num,den}`. M13 num = points on possessions with a shot, den = those possessions.
- M14 parts: pair such as "4>23" to a count.
- M15 num/den = our points and possessions. parts keyed by the five jerseys sorted and joined with "-", each `{for,against,possessions}`, using the lineup at the possession's first shot, free throw or turnover.
- M08 "directly after" = the opponent's next possession in the same period.
- `judge` ignores the trigger game even if passed in; no games gives `too_few` with value null.
- Fewer than 5 earlier games: no tonight claim; only assists may be "good", with baseline null. `blocked` says why. A pattern needs 3 games including tonight and its text uses the word "pattern" and the number of games.
- A later accepted `deleted:false` restores an event.
- A possession that ends with no recorded reason (say a made shot corrected to a miss) ends when the other team next acts.
- `final` is the official score and never changes. If corrected points differ from it, the page says so.
- `unclear` = events with a questioned correction, or a weak or missing clip link.
- Two teams can share a jersey number, so words must name the team when it is not ours. A team name must be in its right role.

# Clarifications, version 1.2 (after the first check run)
- **Overlap.** Points after turnovers are part of the turnover story. At most one of M06, M07, M08 may be a fix, and the same one group for "good". The strongest is kept, and its words may carry the points.
- **Assist fallback** makes no comparison: its baseline is null and its words make no luck remark.
- **Usual figure in words.** The comparison must be like for like: what would be usual from the same number of chances as tonight, the same figure the page's bar shows. Not the plain per-game count, which can look the same when the rate is very different.
- `against` for M08 = turnovers that cost no points; for M11 = offensive rebounds that led to no points; for M04 = our shots. A correction may change these lists without changing the value.
- A questioned correction changes `unclear` and nothing else.

# Known gaps, found in 30 real games (papers/field-check.md). (1 and 3 are now handled by shapes version 2 and the reader)
1. Women's games have four 10-minute quarters. Shapes version 1 assumes two halves, so women's games cannot be loaded. Fix first.
2. Rebounds and assists carry no clock in real files, so possession start times are often unknown. M12 is optional and M13 is cut for real games. M13 was the only source of pattern claims, so real reports would have none yet.
3. Dead-ball rebounds must be dropped, tip-ins are a fifth shot type, long names are cut short, and some files reset the lineup each quarter.
4. M08 after a correction: the checker suggests counting only the possession straight after the turnover.

# Engine notes, shapes version 2 (28 December 2026)
Gaps 1 and 3 above are now handled in the engine: any `format`, and `tip` counts as a layup. Version 1 data gives the same results as before.
- **Blocked measure:** value null, num and den 0, empty lists, and `blocked` holds the reader's text. It is never a claim. Its game is left out of the usual figure, of the picked fix's baseline and of `judge`, which names it in `skipped`.
- **Supporting figures:** when a claim's words would lean on another measure that is blocked in that game (such as points after turnovers in an M06 claim), that figure is left out of the facts and the words.
- **startKnown** is false when the event that ended the last possession has `noClock`. It is also false when the other team simply has the ball next and an event with `noClock` came since the last play.
- **M13** is blocked for a side when more than 10% of its possessions with a shot have `startKnown:false`.
- **Unknown players:** the words say "a player we could not identify". A bare "?" may be several people, so no pair is named from it.
- **Tracer:** a last name shared by two players on one team needs the number or the first name. Raw unmatched names are refused.

# Where the points came from, version 1 (added after a real season trial)
Why: in a real season, some losses gave no fix, and the report never said how the game was lost. This is exact arithmetic on the score. It describes, and is never a fix.
`engine/score.mjs`: `scoreStory(game) -> {margin, parts, text} | null`
- `parts`, always four, in this order: `rim` (layup, dunk, tip), `mid` (other twos), `three`, `ft`. Each `{kind, us:{made,tries,points,ids}, them:{made,tries,points,ids}, diff}`; `ids` are the made ones, in game order; `diff` = our points minus theirs.
- `margin` = our counted points minus theirs = the sum of the four `diff`. It uses the plays after accepted corrections, not `final`.
- Returns null when M01 or M16 is blocked in `game.problems`, or when `game.problems` blocks M05.
- `text`: plain sentences. Loss: "You lost by N." then the part with the most negative diff, then the part with the most positive diff. Win: "You won by N." then most positive, then most negative. Level: "The points are level." then the most negative. Leave out a sentence when there is no part of that sign. Ties go to the earlier part in the order above.
  - Forms: "They outscored you by N on layups." / "You outscored them by N on layups." with the endings "on layups", "on other twos", "from three", "at the free-throw line".
- No cause, no usual figure, no advice. Pure and deterministic; the game is not changed.
Reader: a jersey number printed with a leading zero ("05") becomes "5". "0" and "00" stay as they are. If that would make two players share a number, keep both as printed.
