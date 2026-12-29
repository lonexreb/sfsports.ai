"""Finds and reads clocks in styles drawn here, over a moving picture. Needs ffmpeg and the packages in requirements.txt."""
import os, subprocess, sys, tempfile, unittest
import cv2
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
import scoreboard as S
from scoreboard import Box, choose, find, find_in, readings, seconds

F = {'plain': cv2.FONT_HERSHEY_SIMPLEX, 'double': cv2.FONT_HERSHEY_DUPLEX, 'serif': cv2.FONT_HERSHEY_TRIPLEX}
# place, size in pixels, letter colour, box colour, font, how the clock is written
STYLES = {
    'white on black, bottom right': ((1010, 660), 1.2, (255, 255, 255), (20, 20, 20), 'double', '{m}:{s:02d}'),
    'black on white, top left': ((60, 60), 1.0, (10, 10, 10), (240, 240, 240), 'plain', '{m}:{s:02d}'),
    'small yellow, bottom middle': ((600, 690), .8, (60, 220, 250), (60, 20, 10), 'double', '{m:02d}:{s:02d}'),
    'with the period beside it': ((520, 60), 1.0, (255, 255, 255), (120, 30, 30), 'serif', '2ND {m}:{s:02d}'),
}


def film(path, style, length=120, start=605, stop=(30, 50), wall=False):
    """The clock runs down from `start`, stopped between two film seconds. A shot clock and scores sit beside it."""
    place, size, ink, back, font, words = STYLES[style] if style else (None,) * 6
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', '1280x720', '-r', '4', '-i', '-', '-pix_fmt', 'yuv420p', '-g', '20', '-crf', '28', path], stdin=subprocess.PIPE)
    rng = np.random.default_rng(1); court = cv2.resize(rng.integers(90, 190, (12, 40, 3), np.uint8), (2600, 720), interpolation=cv2.INTER_CUBIC)
    truth = {}
    for f in range(length * 4):
        t = f / 4; pan = int(600 + 500 * np.sin(t / 7)); img = court[:, pan:pan + 1280].copy()
        ran = min(int(t), stop[0]) + max(0, int(t) - stop[1]); v = start - ran; truth[t] = v; m, s = divmod(v, 60)
        if wall: cv2.putText(img, f'{m}:{s:02d}', (1500 - pan, 200), F['double'], 1.2, (40, 40, 220), 3, cv2.LINE_AA)
        if style:
            text = words.format(m=m, s=s); (w, h), _ = cv2.getTextSize(text, F[font], size, 2); x, y = place
            cv2.rectangle(img, (x - 200, y - h - 14), (x + w + 90, y + 14), back, -1)
            cv2.putText(img, text, (x, y), F[font], size, ink, 2, cv2.LINE_AA); cv2.putText(img, str(30 - int(t) % 30), (x + w + 30, y), F[font], size, ink, 2, cv2.LINE_AA)
            cv2.putText(img, '41 38', (x - 180, y), F[font], size, ink, 2, cv2.LINE_AA)
        p.stdin.write(img.tobytes())
    p.stdin.close(); assert p.wait() == 0
    return truth


class Styles(unittest.TestCase):
    def setUp(self): self.was, S.SAMPLES = S.SAMPLES, 14  # these films are short
    def tearDown(self): S.SAMPLES = self.was

    def test_each_style(self):
        for style in STYLES:
            with self.subTest(style), tempfile.TemporaryDirectory() as d:
                truth = film(d + '/f.mp4', style); box = find(d + '/f.mp4'); self.assertIsNotNone(box, 'not found')
                got = readings(d + '/f.mp4', box); read = [(t, v) for t, v in got if v is not None]
                self.assertGreater(len(read), .9 * 120)
                wrong = [(t, v, truth[round(t * 4) / 4]) for t, v in read if abs(v - truth[round(t * 4) / 4]) > 0]
                self.assertLessEqual(len(wrong), .01 * len(read), wrong[:5])

    def test_inside_a_box_drawn_by_hand(self):
        with tempfile.TemporaryDirectory() as d:
            truth = film(d + '/f.mp4', 'small yellow, bottom middle')
            for loose in ((.45, .9, .56, .99), (.3, .85, .7, 1)):  # close round the clock, and with the scores beside it
                with self.subTest(loose):
                    read = [(t, v) for t, v in readings(d + '/f.mp4', find_in(d + '/f.mp4', loose), S.CLOSE) if v is not None]
                    self.assertGreater(len(read), .9 * 120); self.assertLessEqual(sum(v != truth[round(t * 4) / 4] for t, v in read), .01 * len(read))
            empty = readings(d + '/f.mp4', find_in(d + '/f.mp4', (.1, .3, .3, .4)), S.CLOSE)
            self.assertFalse([v for _, v in empty if v is not None], 'nothing is made up where there is no clock')

    def test_a_clock_on_the_wall_is_not_used(self):
        with tempfile.TemporaryDirectory() as d: film(d + '/f.mp4', None, wall=True); self.assertIsNone(find(d + '/f.mp4'))


class Words(unittest.TestCase):
    def test_clock_text(self):
        for text, want in {'9:43': 583, '09:43': 583, '20:00': 1200, '2ND 9:43': 583, '9:43 2ND': 583, '9:432ND': 583, '9 : 43': 583, '9：43': 583, '43.1': 43, ':43.1': 43, '0:07': 7,
                           '12': None, '9:75': None, '9:43 14:20': None, '7-2': None, '41 38': None, '59.99': None, '12:30:15': None, '21:15': None, '': None}.items():
            self.assertEqual(seconds(text), want, text)


class Choose(unittest.TestCase):
    AT = Box(100, 100, 200, 130)

    def test_time_of_day_and_still_text_are_not_a_game_clock(self):
        self.assertIsNone(choose([(t * 100, 600 + t, self.AT) for t in range(20)]))
        self.assertIsNone(choose([(t * 100, 600, self.AT) for t in range(20)]))

    def test_two_halves(self):
        self.assertIsNotNone(choose([(t * 100, (1100 - 50 * t) if t < 20 else 1100 - 50 * (t - 20), self.AT) for t in range(40)]))


if __name__ == '__main__': unittest.main()
