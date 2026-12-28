# Luck rehearsal: where the "clear" bar sits

Run: `node engine/own-tests/luck.mjs 1000 5000003` (about 1 minute).

**The bar.** A tonight claim is `clear` when it is this many standard deviations from the usual figure, else `maybe`. With few earlier games the usual range is less certain, so the bar is higher.

| Earlier games | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 or more |
|---|---|---|---|---|---|---|---|---|
| Bar | 3.95 | 3.65 | 3.45 | 3.3 | 3.2 | 3.1 | 3.05 | 2.95 |

**How it was set.** Shuffle: every possession of the invented season (g1 to g9, never the later game) goes into one pile, and 1,000 seasons are dealt from it, so games differ only by luck. The bar was set to about 8% on one set of 1,000 seasons, to leave room under the 1 in 10 limit. 9 and 11 are read between their neighbours.

**Measured on 1,000 fresh seasons** (another seed, not used to set the bar). Share of luck-only games with a `clear` fix:

| Earlier games | 5 | 6 | 7 | 8 | 10 | 12 | All |
|---|---|---|---|---|---|---|---|
| Shuffle | 8.8% | 8.3% | 7.6% | 7.1% | 7.0% | 6.8% | **7.6%** |
| Second look: seasons played from scratch, other team strengths | 6.8% | 8.8% | 7.4% | 7.5% | 8.5% | 8.5% | 7.9% |

With 1,000 games in each cell, a figure can be off by about 2 points either way.

**Still true.** 69% of luck-only games get at least one fix of some kind, because the 1.28 bar is low and nine measures are tried. That is why a `maybe` says it could be a one-off. Real opponents also differ in strength, which this rehearsal does not cover.

**Rerun after the version 1.2 overlap rule** (M06, M07 and M08 count as one story). The bar and every rate above came out the same. That is expected: the overlap rule keeps the strongest of a group, so the strongest fix of a game never changes, and that fix decides both "any fix" and "a clear fix". Only the number of fixes per game can go down.
