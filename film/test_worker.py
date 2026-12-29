"""The worker against the local database and film storage. Settings come from `npm run dev:env -w apps/web`."""
import json, os, subprocess, tempfile, unittest, uuid
import worker


def make(*args, ext='mp4'):
    with tempfile.TemporaryDirectory() as d:
        p = f'{d}/f.{ext}'
        subprocess.run(['ffmpeg', '-v', 'error', *args, p], check=True)
        with open(p, 'rb') as f: return f.read()


class Worker(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.film = make('-f', 'lavfi', '-i', 'testsrc=s=320x180:r=10:d=3', '-pix_fmt', 'yuv420p')
        cls.team = str(uuid.uuid4()); worker.ask('teams', {'id': cls.team, 'name': 'Worker test'})

    @classmethod
    def tearDownClass(cls): worker.ask(f'teams?id=eq.{cls.team}', method='DELETE')

    def setUp(self): worker.ask('jobs?done_at=is.null', method='DELETE')

    def send(self, body, size=None, stored=True):
        game, film = str(uuid.uuid4()), str(uuid.uuid4())
        worker.ask('games', {'id': game, 'team_id': self.team, 'opponent': 'X', 'played_on': '2026-12-20'})
        worker.ask('films', {'id': film, 'team_id': self.team, 'game_id': game, 'file_name': 'f.mp4', 'mime': 'video/mp4', 'bytes': size or len(body), 'status': 'uploaded'})
        if stored: worker.store().put_object(Bucket=os.environ['FILM_BUCKET'], Key=f'{self.team}/{film}', Body=body)
        worker.ask('jobs', {'kind': 'read_film', 'film_id': film})
        return film

    def row(self, film): return worker.ask(f'films?id=eq.{film}&select=*', method='GET')[0]
    def job(self, film): return worker.ask(f'jobs?film_id=eq.{film}&kind=eq.read_film&select=*', method='GET')[0]

    def test_good_film(self):
        film = self.send(self.film); self.assertTrue(worker.work_once(['read_film'])); r = self.row(film)
        self.assertEqual((r['status'], r['width'], r['height'], r['codec'], round(r['seconds'])), ('ready', 320, 180, 'h264', 3))
        self.assertIsNotNone(self.job(film)['done_at'])

    def test_the_clock_is_read_after_the_film_is_ready(self):
        from test_scoreboard import film as draw
        import scoreboard
        with tempfile.TemporaryDirectory() as d:
            draw(d + '/f.mp4', 'white on black, bottom right', 160)
            with open(d + '/f.mp4', 'rb') as f: film = self.send(f.read())
        was, scoreboard.SAMPLES = scoreboard.SAMPLES, 14
        try: worker.work_once(['read_film']); self.assertEqual(self.row(film)['status'], 'ready'); worker.work_once(['read_clock'])
        finally: scoreboard.SAMPLES = was
        track = worker.ask(f'film_clocks?film_id=eq.{film}&select=track', method='GET')[0]['track']
        self.assertGreater(len(track), 120); stop = max(track, key=lambda x: x[1] - x[0])
        self.assertEqual(stop[2:], [1, 575]); self.assertAlmostEqual(stop[0], 30, delta=1.5); self.assertAlmostEqual(stop[1], 50, delta=1.5)

    def test_the_clock_is_read_inside_a_box_drawn_by_hand(self):
        from test_scoreboard import film as draw
        import scoreboard
        with tempfile.TemporaryDirectory() as d:
            draw(d + '/f.mp4', 'small yellow, bottom middle', 160)
            with open(d + '/f.mp4', 'rb') as f: film = self.send(f.read())
        worker.ask(f'films?id=eq.{film}', {'clock_box': [.44, .9, .57, .99]}, 'PATCH'); was, find, scoreboard.SAMPLES, scoreboard.find = scoreboard.SAMPLES, scoreboard.find, 14, None  # the search of the whole picture is not used
        try: worker.work_once(['read_film']); worker.work_once(['read_clock'])
        finally: scoreboard.SAMPLES, scoreboard.find = was, find
        track = worker.ask(f'film_clocks?film_id=eq.{film}&select=track', method='GET')[0]['track']; self.assertGreater(len(track), 120)

    def test_a_film_with_no_clock_still_plays(self):
        film = self.send(self.film); worker.work_once(['read_film']); worker.work_once(['read_clock'])
        self.assertEqual(self.row(film)['status'], 'ready'); self.assertEqual(worker.ask(f'film_clocks?film_id=eq.{film}&select=track', method='GET'), [{'track': []}])

    def test_bad_films_fail_once_with_a_reason(self):
        sound = make('-f', 'lavfi', '-i', 'sine=d=1', ext='m4a')
        for body, size, stored, word in [(b'not a film' * 100, None, True, 'not a video'), (self.film[:len(self.film) // 2], None, True, 'damaged'),
                                         (sound, None, True, 'no picture'), (self.film, 999999, True, 'Only part'), (self.film, None, False, 'did not arrive')]:
            with self.subTest(word):
                film = self.send(body, size, stored); worker.work_once(['read_film']); r = self.row(film)
                self.assertEqual(r['status'], 'failed'); self.assertIn(word, r['problem'])
                self.assertIsNotNone(self.job(film)['failed_at'])

    def test_trouble_on_our_side_is_tried_again(self):
        film, real = self.send(self.film), worker.check
        def broken(_): raise ConnectionError('secret-link')
        worker.check = broken
        try: worker.work_once(['read_film'])
        finally: worker.check = real
        j = self.job(film); self.assertIsNone(j['failed_at']); self.assertIsNone(j['lease']); self.assertNotIn('secret-link', j['problem'])
        self.assertEqual(self.row(film)['status'], 'processing')
        self.assertFalse(worker.work_once(['read_film']), 'it waits before the next try')
        worker.ask(f'jobs?film_id=eq.{film}', {'run_after': '2000-01-01'}, 'PATCH'); worker.work_once(['read_film'])
        self.assertEqual(self.row(film)['status'], 'ready')

    def test_a_clock_job_that_keeps_failing_leaves_the_film_alone(self):
        film, real = self.send(self.film), worker.read_clock
        worker.work_once(['read_film'])
        def broken(_): raise ConnectionError()
        worker.read_clock = broken
        try:
            for _ in range(4): worker.ask(f'jobs?film_id=eq.{film}&kind=eq.read_clock', {'run_after': '2000-01-01'}, 'PATCH'); worker.work_once(['read_clock'])
        finally: worker.read_clock = real
        self.assertIsNotNone(worker.ask(f'jobs?film_id=eq.{film}&kind=eq.read_clock&select=*', method='GET')[0]['failed_at']); self.assertEqual(self.row(film)['status'], 'ready')
        self.assertEqual(worker.ask(f'film_clocks?film_id=eq.{film}&select=track', method='GET'), [{'track': []}])


class Facts(unittest.TestCase):
    def test_upright_phone(self):
        p = {'streams': [{'codec_type': 'video', 'codec_name': 'hevc', 'width': 1920, 'height': 1080, 'duration': '5', 'side_data_list': [{'rotation': -90}]}]}
        self.assertEqual(worker.facts(p), {'seconds': 5.0, 'width': 1080, 'height': 1920, 'codec': 'hevc'})


if __name__ == '__main__': unittest.main()
