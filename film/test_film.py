"""Run: python3 -m unittest film/test_film.py"""
import os, sys, unittest
import cv2
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from clock import moments, track
from match import changes, match

def game(skip=(), wrong={}):
    """Two periods of 160 seconds. The clock stops at 140 for 20 seconds in each."""
    t, out = 0.0, []
    for period in (1, 2):
        v = 160
        while v >= 0:
            for _ in range(20 if v == 140 else 1): out.append((t, period, v)); t += 1
            v -= 1
        t += 30
    return [(x[0], None if x[0] in skip else wrong.get(x[0], x[2])) for x in out], out


class Track(unittest.TestCase):
    def test_finds_both_periods(self):
        r, truth = game(); self.assertEqual(track(r), truth)

    def test_drops_impossible_readings(self):
        r, truth = game(wrong={5.0: 159, 10.0: 120, 90.0: 3}); got = track(r)
        self.assertTrue(set(got) <= set(truth)); self.assertGreater(len(got), len(truth) - 6)

    def test_a_long_misread_does_not_split_a_period(self):
        r = [(float(i), 1200 - i) for i in range(500)] + [(500.0 + i, 700) for i in range(40)] + [(540.0 + i, 700 - i) for i in range(701)]
        bad = [(t, v - 600 if 495 < t < 505 or 512 <= t < 534 else v) for t, v in r]
        got = track(bad); self.assertEqual({p for _, p, _ in got}, {1}); self.assertGreater(len(got), len(r) - 40)

    def test_hidden_clock(self):
        r, _ = game(skip=set(map(float, range(5, 9)))); tr = track(r); first, last, how = moments(tr, 1, 153)
        self.assertEqual(how, 'between'); self.assertTrue(first <= 7 <= last)

    def test_long_gap_is_not_guessed(self):
        r, _ = game(skip=set(map(float, range(42, 75)))); self.assertIsNone(moments(track(r), 1, 120))

    def test_countdowns_before_the_game_and_at_half_time_are_left_out(self):
        r, truth = game()
        def down(at, n): return [(at + i, n - i) for i in range(n)]
        half = [(t + 1000, v) for t, v in down(0, 600)]
        first = [x for x in r if x[0] <= 180]; second = [(t + 2000, v) for t, v in r if t > 180]
        got = track([(t - 700, v) for t, v in down(0, 600)] + first + half + second)
        self.assertEqual([(p, v) for _, p, v in got], [(p, v) for _, p, v in truth])

    def test_a_running_clock_that_never_stops_still_counts(self):
        r = [(float(i), 480 - i) for i in range(481)]
        self.assertEqual(len(track(r)), 481)

    def test_no_readings(self): self.assertEqual(track([(1.0, None)]), [])


class Match(unittest.TestCase):
    def setUp(self): r, _ = game(); self.track = track(r)

    def test_basket_goes_to_its_clock_time(self):
        got = match([{'id': 'a', 'period': 1, 'clock': 150, 'team': 'X', 'points': 2}], self.track, {'X': [14.0]})[0]
        self.assertEqual((got['at'], got['status']), (10.0, 'strong'))

    def test_two_free_throws_at_one_clock_time(self):
        plays = [{'id': i, 'period': 1, 'clock': 140, 'team': 'X', 'points': 1} for i in 'ab']
        got = match(plays, self.track, {'X': [27.0, 36.0]}); self.assertEqual([g['at'] for g in got], [24.0, 33.0])

    def test_basket_with_no_scoreboard_change_is_weak(self):
        self.assertEqual(match([{'id': 'a', 'period': 1, 'clock': 150, 'team': 'X', 'points': 2}], self.track, {'X': []})[0]['status'], 'weak')

    def test_play_off_the_film_is_not_found(self):
        self.assertEqual(match([{'id': 'a', 'period': 3, 'clock': 150, 'team': 'X', 'points': 2}], self.track, {'X': []})[0]['status'], 'not_found')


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
