"""The worker against the local database and storage stand-in. Settings come from `npm run dev:env -w apps/web`."""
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
        while worker.work_once(): pass
        try: worker.store().create_bucket(Bucket=os.environ['FILM_BUCKET'])
        except Exception: pass
        cls.film = make('-f', 'lavfi', '-i', 'testsrc=s=320x180:r=10:d=3', '-pix_fmt', 'yuv420p')
        cls.team = str(uuid.uuid4()); worker.ask('teams', {'id': cls.team, 'name': 'Worker test'})

    @classmethod
    def tearDownClass(cls): worker.ask(f'teams?id=eq.{cls.team}', method='DELETE')

    def send(self, body, size=None, stored=True):
        game, film = str(uuid.uuid4()), str(uuid.uuid4())
        worker.ask('games', {'id': game, 'team_id': self.team, 'opponent': 'X', 'played_on': '2026-12-20'})
        worker.ask('films', {'id': film, 'team_id': self.team, 'game_id': game, 'file_name': 'f.mp4', 'mime': 'video/mp4', 'bytes': size or len(body), 'status': 'uploaded'})
        if stored: worker.store().put_object(Bucket=os.environ['FILM_BUCKET'], Key=f'{self.team}/{film}', Body=body)
        worker.ask('jobs', {'kind': 'read_film', 'film_id': film})
        return film

    def row(self, film): return worker.ask(f'films?id=eq.{film}&select=*', method='GET')[0]
    def job(self, film): return worker.ask(f'jobs?film_id=eq.{film}&select=*', method='GET')[0]

    def test_good_film(self):
        film = self.send(self.film); self.assertTrue(worker.work_once()); r = self.row(film)
        self.assertEqual((r['status'], r['width'], r['height'], r['codec'], round(r['seconds'])), ('ready', 320, 180, 'h264', 3))
        self.assertIsNotNone(self.job(film)['done_at'])

    def test_bad_films_fail_once_with_a_reason(self):
        sound = make('-f', 'lavfi', '-i', 'sine=d=1', ext='m4a')
        for body, size, stored, word in [(b'not a film' * 100, None, True, 'not a video'), (self.film[:len(self.film) // 2], None, True, 'damaged'),
                                         (sound, None, True, 'no picture'), (self.film, 999999, True, 'Only part'), (self.film, None, False, 'did not arrive')]:
            with self.subTest(word):
                film = self.send(body, size, stored); worker.work_once(); r = self.row(film)
                self.assertEqual(r['status'], 'failed'); self.assertIn(word, r['problem'])
                self.assertIsNotNone(self.job(film)['failed_at'])

    def test_trouble_on_our_side_is_tried_again(self):
        film, real = self.send(self.film), worker.check
        def broken(_): raise ConnectionError('secret-link')
        worker.check = broken
        try: worker.work_once()
        finally: worker.check = real
        j = self.job(film); self.assertIsNone(j['failed_at']); self.assertIsNone(j['lease']); self.assertNotIn('secret-link', j['problem'])
        self.assertEqual(self.row(film)['status'], 'processing')
        self.assertFalse(worker.work_once(), 'it waits before the next try')
        worker.ask(f'jobs?film_id=eq.{film}', {'run_after': '2000-01-01'}, 'PATCH'); worker.work_once()
        self.assertEqual(self.row(film)['status'], 'ready')


class Facts(unittest.TestCase):
    def test_upright_phone(self):
        p = {'streams': [{'codec_type': 'video', 'codec_name': 'hevc', 'width': 1920, 'height': 1080, 'duration': '5', 'side_data_list': [{'rotation': -90}]}]}
        self.assertEqual(worker.facts(p), {'seconds': 5.0, 'width': 1080, 'height': 1920, 'codec': 'hevc'})


if __name__ == '__main__': unittest.main()
