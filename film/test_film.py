"""Run: python3 -m unittest film/test_film.py"""
import os, sys, unittest
import cv2
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from clock import SEGMENTS, digit, moments, read, track
from match import changes, match

BOX = {'digits': [(4, 24, 4, 39), (28, 48, 4, 39), (68, 88, 4, 39), (92, 112, 4, 39)], 'dots': [(58, 12), (58, 32)], 'dark': (50, 15, 66, 28)}
FACES = {n: s for s, n in SEGMENTS.items() if s not in ('1110010', '1110011')}


def draw(seconds, blank_first=False):
    """A clock face with the same shape as the real one."""
    img = np.full((44, 116), 45, np.uint8)
    for x, y in BOX['dots']: img[y - 2:y + 3, x - 2:x + 3] = 230
    m, s = divmod(seconds, 60)
    for place, ((x0, x1, y0, y1), n) in enumerate(zip(BOX['digits'], [m // 10, m % 10, s // 10, s % 10])):
        if place == 0 and n == 0 and blank_first: continue
        a, b, c, d, e, f, g = (k == '1' for k in FACES[n]); mid = (y0 + y1) // 2
        for on, box in [(a, (y0, y0 + 4, x0 + 4, x1 - 4)), (b, (y0 + 4, mid - 2, x1 - 5, x1)), (c, (mid + 3, y1 - 4, x1 - 5, x1)), (d, (y1 - 4, y1, x0 + 4, x1 - 4)),
                        (e, (mid + 3, y1 - 4, x0, x0 + 5)), (f, (y0 + 4, mid - 2, x0, x0 + 5)), (g, (mid - 2, mid + 2, x0 + 4, x1 - 4))]:
            if on: img[box[0]:box[1], box[2]:box[3]] = 230
    return img


class Clock(unittest.TestCase):
    def test_reads_every_second_of_a_half(self):
        for s in range(0, 1201): self.assertEqual(read(draw(s), BOX), s)

    def test_reads_a_clock_with_no_leading_zero(self): self.assertEqual(read(draw(543, True), BOX), 543)

    def test_reads_the_last_minute_in_tenths(self):
        img = draw(53 * 60 + 10); img[2:20, 50:66] = 45; img[:, 90:] = 45  # "53.1": no upper dot, no fourth digit
        self.assertEqual(read(img, BOX), 53)

    def test_says_nothing_when_a_segment_is_half_lit(self):
        img = draw(600); img[img > 200] = np.where(np.arange(img.shape[1])[None].repeat(44, 0)[img > 200] > 90, 140, 230)
        self.assertIsNone(read(img, BOX))

    def test_says_nothing_with_no_clock(self):
        self.assertIsNone(read(np.full((44, 116), 45, np.uint8), BOX)); self.assertIsNone(read(np.full((44, 116), 220, np.uint8), BOX))


def game(skip=(), wrong={}):
    """Two 60-second periods. The clock stops at 40 for 20 seconds in the first."""
    t, out = 0.0, []
    for period in (1, 2):
        v = 60
        while v >= 0:
            for _ in range(20 if period == 1 and v == 40 else 1): out.append((t, period, v)); t += 1
            v -= 1
        t += 30
    return [x[0] for x in out], [None if x[0] in skip else wrong.get(x[0], x[2]) for x in out], out


class Track(unittest.TestCase):
    def test_finds_both_periods(self):
        t, v, truth = game(); self.assertEqual(track(t, v, 60), truth)

    def test_drops_impossible_readings(self):
        t, v, truth = game(wrong={5.0: 59, 10.0: 20, 90.0: 3}); got = track(t, v, 60)
        self.assertTrue(set(got) <= set(truth)); self.assertGreater(len(got), len(truth) - 6)

    def test_hidden_clock(self):
        t, v, _ = game(skip=set(map(float, range(5, 9)))); tr = track(t, v, 60); first, last, how = moments(tr, 1, 53)
        self.assertEqual(how, 'between'); self.assertTrue(first <= 7 <= last)

    def test_long_gap_is_not_guessed(self):
        t, v, _ = game(skip=set(map(float, range(42, 75)))); self.assertIsNone(moments(track(t, v, 60), 1, 20))


class Match(unittest.TestCase):
    def setUp(self): t, v, _ = game(); self.track = track(t, v, 60)

    def test_basket_goes_to_its_clock_time(self):
        got = match([{'id': 'a', 'period': 1, 'clock': 50, 'team': 'X', 'points': 2}], self.track, {'X': [14.0]})[0]
        self.assertEqual((got['at'], got['status']), (10.0, 'strong'))

    def test_two_free_throws_at_one_clock_time(self):
        plays = [{'id': i, 'period': 1, 'clock': 40, 'team': 'X', 'points': 1} for i in 'ab']
        got = match(plays, self.track, {'X': [27.0, 36.0]}); self.assertEqual([g['at'] for g in got], [24.0, 33.0])

    def test_basket_with_no_scoreboard_change_is_weak(self):
        self.assertEqual(match([{'id': 'a', 'period': 1, 'clock': 50, 'team': 'X', 'points': 2}], self.track, {'X': []})[0]['status'], 'weak')

    def test_play_off_the_film_is_not_found(self):
        self.assertEqual(match([{'id': 'a', 'period': 3, 'clock': 50, 'team': 'X', 'points': 2}], self.track, {'X': []})[0]['status'], 'not_found')


class LateScoreboard(unittest.TestCase):
    TRACK = [(float(t), 1, 1200 - t) for t in range(100)] + [(float(t), 1, 1100) for t in range(100, 160)]
    THROWS = [{'id': str(i), 'period': 1, 'clock': 1100, 'team': 'A', 'points': 1} for i in range(2)]

    def status(self, seen): return [l['status'] for l in match(self.THROWS, self.TRACK, {'A': seen})]

    def test_two_throws_entered_together_are_not_both_sure(self):
        self.assertEqual(self.status([140.0, 143.0]), ['weak', 'strong'])

    def test_one_entry_for_two_throws_makes_both_unsure(self):
        self.assertEqual(self.status([140.0]), ['weak', 'weak'])

    def test_throws_entered_at_a_normal_pace_are_sure(self):
        self.assertEqual(self.status([120.0, 140.0]), ['strong', 'strong'])


def tile(text, dx=0, scale=1.0):
    img = np.full((38, 62), 255, np.uint8); cv2.putText(img, text, (8 + dx, 30), cv2.FONT_HERSHEY_SIMPLEX, scale, 0, 3, cv2.LINE_AA)
    return img


class Changes(unittest.TestCase):
    def test_a_flash_is_not_a_change(self):
        a, b = tile('16'), tile('18')
        self.assertEqual(changes(range(9), [a, a, b, a, a, None, b, b, b]), [6])

    def test_a_small_move_or_zoom_is_not_a_change(self):
        self.assertEqual(changes(range(12), [tile('28')] * 4 + [tile('28', 2)] * 4 + [tile('28', 1, .95)] * 4), [])

    def test_every_step_from_0_to_99_is_seen(self):
        t = [tile(str(n)) for n in range(100) for _ in range(3)]
        self.assertEqual(changes(range(300), t), list(range(3, 300, 3)))


if __name__ == '__main__': unittest.main()
