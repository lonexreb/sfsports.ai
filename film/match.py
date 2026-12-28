"""Finds the film moment of each play in an official list, using the game clock on the picture.

A play in the list has a period and a clock time. The clock track says when that time was on screen. For a basket
that is close to one moment. For a free throw the clock is stopped, sometimes for a minute, so the moment the
scoreboard changes picks the right attempt. Plays keep their order in the list.
"""
import cv2
import numpy as np

from clock import moments

BEFORE, AFTER = 7, 3        # seconds of film kept before and after the play
LATE = 12                   # the scoreboard may change this long after the ball goes in
STOPPED = 4                 # a clock time on screen longer than this means the clock was stopped
THROW = 12   # a free-throw clip starts this long before the scoreboard changed, because the entry is often late
APART = 8    # two free throws are never closer than this


def digits_only(tile, size=(40, 32)):
    """The dark digits of a light tile, cut to their edges and set to one size, so small moves and zooms do not matter."""
    dark = tile < 128
    rows, cols = np.flatnonzero(dark.sum(1) > 1), np.flatnonzero(dark.sum(0) > 1)
    if len(rows) < 8 or len(cols) < 3: return None
    cut = tile[rows[0]:rows[-1] + 1, cols[0]:cols[-1] + 1].astype(np.float32)
    return cv2.resize(cut, size, interpolation=cv2.INTER_AREA), cut.shape[1] / cut.shape[0]


def apart(a, b):
    """How different two tiles are: the most different patch, so an 8 and a 9 are told apart. Wide against narrow counts too."""
    if abs(a[1] - b[1]) > .15: return 255.0
    d = cv2.blur(np.abs(a[0] - b[0]), (7, 7))
    return float(d.max())


def changes(times, tiles, level=110.0, hold=3):
    """Film seconds when one score tile changed and stayed changed. `tiles` is one small grey picture per time, or None
    when the scoreboard was hidden."""
    out, last, pending = [], None, None
    for t, tile in zip(times, tiles):
        tile = None if tile is None else digits_only(tile)
        if tile is None: continue
        if last is None: last = tile; continue
        if apart(tile, last) <= level: pending = None; continue
        if pending is None or apart(tile, pending[1]) > level: pending = [t, tile, 1]
        else: pending[2] += 1
        if pending[2] >= hold: out.append(pending[0]); last, pending = pending[1], None
    return out


def match(plays, clock_track, score_changes):
    """plays: [{id, period, clock (seconds left), team, points}]. score_changes: {team: [film seconds]}.
    Returns one link for each play: {id, at, start, end, status, why}. Status is strong, weak or not_found."""
    used, links, floor, entered, missing = {team: 0 for team in score_changes}, [], -1.0, [], set()
    for play in plays:
        found = moments(clock_track, play['period'], play['clock'])
        if not found:
            links.append({'id': play['id'], 'status': 'not_found', 'why': 'the clock was not on the picture near this time'}); continue
        first, last, how = found
        change = None
        if play.get('points'):
            for i in range(used[play['team']], len(score_changes[play['team']])):
                t = score_changes[play['team']][i]
                if t > last + LATE: break
                if t >= max(first - 1, floor): change = t; used[play['team']] = i + 1; break
        stopped = last - first > STOPPED
        if play.get('points') == 1 or stopped:
            at = max(first, change - 3) if change is not None else first
            status = 'strong' if change is not None else 'weak'
            why = 'placed by the scoreboard change while the clock was stopped' if change is not None else 'the clock was stopped here and the scoreboard gave no help'
        else:
            at, status, why = first, 'strong', 'the clock showed this time once'
            if play.get('points') and change is None: status, why = 'weak', 'the clock fits, but the scoreboard did not change nearby'
            if how == 'between' and last - first > STOPPED: status, why = 'weak', 'the clock was hidden here, so the place is an estimate'
        if at < floor - 1: status, why = 'weak', 'this breaks the order of the plays'
        floor = max(floor, at)
        start = change - THROW if play.get('points') == 1 and change is not None else at - BEFORE
        if change is not None and stopped: entered.append((play['team'], first, change, len(links)))
        elif play.get('points') and stopped: missing.add((play['team'], first))
        links.append({'id': play['id'], 'at': round(at, 1), 'start': round(max(0, start), 1), 'end': round(max(at, change or at) + AFTER, 1) if stopped else round(at + AFTER, 1), 'status': status, 'why': why})
    # Two free throws cannot be a few seconds apart. If the scoreboard says so, or shows fewer entries than plays, it was
    # updated late, and nothing tells us when the earlier one happened. Say so instead of showing the wrong seconds with confidence.
    for (team, stop, change, i), later in zip(entered, entered[1:] + [None]):
        close = later and later[:2] == (team, stop) and later[2] - change < APART
        if close or (team, stop) in missing: links[i].update(status='weak', why='the scoreboard was updated late here, so this may start after the play')
    return links
