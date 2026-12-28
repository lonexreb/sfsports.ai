"""Reads a seven-segment game clock drawn on the picture, then turns the readings into one clean track.

A reading is kept only when every segment is clearly on or off. The track then drops readings that a real clock
could not show, so one bad digit cannot move a play. Where the clock is hidden, the track stays blank.
"""
import numpy as np

SEGMENTS = {'1111110': 0, '0110000': 1, '1101101': 2, '1111001': 3, '0110011': 4, '1011011': 5, '1011111': 6, '1110000': 7, '1110010': 7, '1111111': 8, '1111011': 9, '1110011': 9}


def digit(img, x0, x1, y0, y1, on, off):
    """One digit in the box, None if any segment is unclear, '' if the box is empty."""
    w, h, mid = x1 - x0, y1 - y0, (y0 + y1) // 2
    third, bar = w // 3, 4
    def horizontal(y): return img[y:y + bar, x0 + third:x1 - third].mean(1).max()
    def vertical(x, a, b): return img[a:b, x:x + 5].mean(0).max()
    s = [horizontal(y0), vertical(x1 - 5, y0 + 5, mid - 3), vertical(x1 - 5, mid + 4, y1 - 5), horizontal(y1 - bar),
         vertical(x0, mid + 4, y1 - 5), vertical(x0, y0 + 5, mid - 3), horizontal(mid - 2)]
    if all(v < off for v in s): return ''
    if any(off <= v <= on for v in s): return None
    return SEGMENTS.get(''.join('1' if v > on else '0' for v in s))


def read(img, box, on=165, off=120):
    """Seconds left on the clock in one grey picture, or None. `box` holds the four digit places and the two dots."""
    dots = [img[y - 1:y + 2, x - 1:x + 2].mean() for x, y in box['dots']]
    if dots[1] < 150 or img[box['dark'][1]:box['dark'][3], box['dark'][0]:box['dark'][2]].mean() > 75: return None
    d = [digit(img, *b, on, off) for b in box['digits']]
    if d[0] == '': d[0] = 0
    if d[3] == '' and dots[0] < 110:  # the last minute shows seconds and tenths, with one dot
        return d[0] * 10 + d[1] if isinstance(d[0], int) and isinstance(d[1], int) and d[2] not in (None, '') else None
    if dots[0] < 150: return None
    if any(v is None or v == '' for v in d) or d[2] > 5: return None
    return d[0] * 600 + d[1] * 60 + d[2] * 10 + d[3]


def track(times, values, period_seconds, tolerance=1.6):
    """Keeps the longest run of readings that a clock could show: it never goes up inside a period and never falls
    faster than real time. A period starts where the clock returns to near its full time and stays there.
    Returns [(film second, period, clock seconds)]."""
    pts = [(t, v) for t, v in zip(times, values) if v is not None and v <= period_seconds]
    # Split at the big jumps upwards that last: the clock is reset between periods.
    cuts, low = [0], period_seconds
    for i in range(1, len(pts)):
        after = [v for _, v in pts[i:i + 6]]
        before = [v for _, v in pts[max(0, i - 6):i]]
        if np.median(after) - np.median(before) > period_seconds * .3 and pts[i][1] - pts[i - 1][1] > period_seconds * .3: cuts.append(i)
    out, period = [], 0
    for a, b in zip(cuts, cuts[1:] + [len(pts)]):
        part = pts[a:b]
        if len(part) < period_seconds * .25: continue
        period += 1
        out += [(t, period, v) for t, v in longest(part, tolerance)]
    return out


def longest(pts, tolerance, window=400):
    n = len(pts)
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
