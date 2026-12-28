"""Turns raw clock readings into one clean track: which period and which clock time was on screen at each film second.

One bad reading cannot move a play, because anything a real clock could not show is dropped. Where the clock is hidden,
the track stays blank.
"""
import numpy as np

RESET = 45          # a clock that jumps up by more than this was reset for a new period
AFTER, BEFORE = 30, 60  # readings looked at on each side of a jump. '7:28' can be misread as '1:28' for half a minute
SHORTEST = 90       # a period that ran for fewer clock seconds than this is noise


def track(readings, tolerance=1.6):
    """readings: [(film second, clock seconds or None)]. Returns [(film second, period, clock seconds)].

    Warm-ups and half-time often have a countdown on the same clock. A game clock stops for whistles and a countdown does
    not, so a run that never stopped is left out, unless no run stopped at all."""
    pts = [(t, v) for t, v in readings if v is not None]
    cuts = [0]
    for i in range(1, len(pts)):
        if pts[i][1] - pts[i - 1][1] <= RESET: continue
        after, before = [v for _, v in pts[i:i + AFTER]], [v for _, v in pts[max(cuts[-1], i - BEFORE):i]]
        # A real new period starts above nearly all that was just shown. A misread clock only comes back to where it was.
        if np.median(after) - np.percentile(before, 80) > RESET: cuts.append(i)
    runs = [r for a, b in zip(cuts, cuts[1:] + [len(pts)]) if (r := longest(pts[a:b], tolerance)) and r[0][1] - r[-1][1] >= SHORTEST]
    stops = [r for r in runs if (r[-1][0] - r[0][0]) > 1.08 * (r[0][1] - r[-1][1])]
    return [(t, n, v) for n, r in enumerate(stops or runs, 1) for t, v in r]


def longest(pts, tolerance, window=400):
    """The longest run of readings a clock could show: it never goes up, and never falls faster than real time."""
    n = len(pts)
    if not n: return []
    best, back = [1] * n, [-1] * n
    for i in range(n):
        t, v = pts[i]
        for j in range(i - 1, max(-1, i - window), -1):
            dt, dv = t - pts[j][0], pts[j][1] - v
            if 0 <= dv <= dt + tolerance and best[j] + 1 > best[i]:
                best[i], back[i] = best[j] + 1, j
                if best[j] == j + 1: break
    i = int(np.argmax(best)); keep = []
    while i >= 0: keep.append(pts[i]); i = back[i]
    return keep[::-1]


def moments(clock_track, period, clock):
    """The film seconds when this clock time was on screen: (first, last). When the clock was stopped they are far apart.
    If that exact second was hidden, the neighbours give the place; None if the gap is too wide to trust."""
    same = [t for t, p, v in clock_track if p == period and v == clock]
    if same: return min(same), max(same), 'seen'
    before = [(t, v) for t, p, v in clock_track if p == period and v > clock]
    after = [(t, v) for t, p, v in clock_track if p == period and v < clock]
    if not before or not after: return None
    (t0, v0), (t1, v1) = before[-1], after[0]
    if t1 - t0 > 25: return None
    # The clock ran for v0-v1 seconds somewhere inside the gap.
    return t0 + min(v0 - clock, t1 - t0), max(t0, t1 - (clock - v1)), 'between'
