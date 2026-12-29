"""The AI's plays, with a stand-in for the AI: nothing is spent. The second half needs the local database, like test_worker."""
import base64, json, os, subprocess, tempfile, threading, unittest, uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import plays, worker
from test_worker import make

GOOD = {'time': 5.0, 'team': 'A', 'number': '12', 'kind': 'three', 'made': True, 'sure': True}


class StandIn:
    """Answers like OpenRouter. `say` gives (http code, plays or raw text) for each request."""
    def __init__(self, say):
        self.sent, me = [], self
        class H(BaseHTTPRequestHandler):
            def do_POST(self):
                body = json.loads(self.rfile.read(int(self.headers['content-length']))); me.sent.append(body); code, said = say(len(me.sent), body)
                text = said if isinstance(said, str) else json.dumps({'plays': said}); out = json.dumps({'usage': {'cost': .01}, 'choices': [{'message': {'content': text}}]} if code == 200 else {'error': {'code': code}}).encode()
                self.send_response(code); self.send_header('content-length', str(len(out))); self.end_headers(); self.wfile.write(out)
            def log_message(self, *_): pass
        self.server = ThreadingHTTPServer(('127.0.0.1', 0), H)
    def __enter__(self):
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.was = dict(os.environ); os.environ.update(OPENROUTER_API_KEY='stand-in', AI_URL=f'http://127.0.0.1:{self.server.server_port}', AI_MONTHLY_LIMIT='100000'); return self
    def __exit__(self, *_): self.server.shutdown(); self.server.server_close(); os.environ.clear(); os.environ.update(self.was)


class Pure(unittest.TestCase):
    def test_pieces(self):
        self.assertEqual(plays.pieces(0, 65, []), [0, 1, 2]); self.assertEqual(plays.pieces(40, 100, [2]), [1, 3]); self.assertEqual(plays.pieces(0, 60, [0, 1]), [])

    def test_only_whole_sensible_plays_are_kept(self):
        bad = [{**GOOD, 'time': 30.0}, {**GOOD, 'time': 'x'}, {**GOOD, 'time': float('nan')}, {**GOOD, 'team': 'C'}, {**GOOD, 'kind': 'dunk'}, {**GOOD, 'made': None}, {}, 'x', None]
        self.assertEqual(plays.tidy([GOOD, *bad], 0), [{'at': 5.0, 'whose': 'us', 'player': '12', 'kind': 'three', 'made': True, 'sure': True}])
        self.assertIsNone(plays.tidy([{**GOOD, 'number': '123'}], 0)[0]['player']); self.assertIsNone(plays.tidy([{**GOOD, 'number': 7}], 0)[0]['player'])
        self.assertIsNone(plays.tidy([{**GOOD, 'kind': 'steal'}], 0)[0]['made'])


class Watching(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.film = make('-f', 'lavfi', '-i', 'testsrc=s=320x180:r=10:d=70', '-pix_fmt', 'yuv420p')
        cls.team = str(uuid.uuid4()); worker.ask('teams', {'id': cls.team, 'name': 'Plays test'})

    @classmethod
    def tearDownClass(cls): worker.ask(f'teams?id=eq.{cls.team}', method='DELETE')

    def start(self):
        worker.ask('jobs?done_at=is.null', method='DELETE'); game, film = str(uuid.uuid4()), str(uuid.uuid4())
        worker.ask('games', {'id': game, 'team_id': self.team, 'opponent': 'X', 'played_on': '2026-12-20'})
        worker.ask('films', {'id': film, 'team_id': self.team, 'game_id': game, 'file_name': 'f.mp4', 'mime': 'video/mp4', 'bytes': len(self.film), 'status': 'ready', 'seconds': 70})
        worker.store().put_object(Bucket=os.environ['FILM_BUCKET'], Key=f'{self.team}/{film}', Body=self.film)
        worker.ask('film_reads', {'film_id': film, 'team_id': self.team, 'us': 'White', 'them': 'Black', 'from_s': 0, 'until_s': 70}); self.queue(film)
        return film

    def queue(self, film): worker.ask(f'jobs?film_id=eq.{film}', method='DELETE'); worker.ask('jobs', {'kind': 'read_plays', 'film_id': film})
    def go(self): return worker.work_once(['read_plays'])
    def read(self, film): return worker.ask(f'film_reads?film_id=eq.{film}&select=*', method='GET')[0]
    def seen(self, film): return worker.ask(f'suggestions?film_id=eq.{film}&select=at,kind,whose&order=at', method='GET')

    def test_the_whole_film_is_watched_and_saved(self):
        film = self.start()
        # The same play seen from both sides of an edge is one play.
        with StandIn(lambda n, b: (200, [GOOD, {**GOOD, 'time': 29.5, 'kind': 'steal'}, {**GOOD, 'time': 30.5, 'kind': 'steal'}, {**GOOD, 'time': 65.0, 'team': 'B'}])) as ai: self.go()
        r = self.read(film); self.assertEqual((r['state'], sorted(r['done'])), ('done', [0, 1, 2])); self.assertAlmostEqual(float(r['cost']), .03)
        self.assertEqual([(p['at'], p['kind'], p['whose']) for p in self.seen(film) if p['kind'] == 'three'], [(5, 'three', 'us'), (65, 'three', 'them')]); self.assertEqual(len([p for p in self.seen(film) if p['kind'] == 'steal']), 1)
        self.assertEqual(worker.ask(f'films?id=eq.{film}&select=status', method='GET'), [{'status': 'ready'}])
        for b in ai.sent:
            self.assertTrue(b['provider']['zdr']); self.assertEqual(b['provider']['data_collection'], 'deny')
        # What was sent: slowed three times, with no sound.
        with tempfile.NamedTemporaryFile(suffix='.mp4') as f:
            f.write(max((base64.b64decode(b['messages'][0]['content'][0]['video_url']['url'].split(',')[1]) for b in ai.sent), key=len)); f.flush()
            p = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-count_frames', '-show_streams', '-show_format', '-of', 'json', f.name], capture_output=True).stdout)
        self.assertEqual([s['codec_type'] for s in p['streams']], ['video']); self.assertGreater(float(p['format']['duration']), 90)

    def test_a_refusal_stops_it_with_a_reason_and_it_can_carry_on(self):
        film = self.start()
        with StandIn(lambda n, b: (402, '') if n > 1 else (200, [GOOD])): self.go()
        r = self.read(film); self.assertEqual((r['state'], len(r['done'])), ('stopped', 1)); self.assertIn('credit', r['problem']); self.assertAlmostEqual(float(r['cost']), .01)
        worker.ask(f'film_reads?film_id=eq.{film}', {'state': 'reading'}, 'PATCH'); self.queue(film)
        with StandIn(lambda n, b: (200, [])) as ai: self.go()
        self.assertEqual(len(ai.sent), 2, 'the piece already watched is not paid for again'); self.assertEqual(self.read(film)['state'], 'done')

    def test_the_monthly_limit_stops_it_before_anything_is_sent(self):
        film = self.start()
        with StandIn(lambda n, b: (200, [])) as ai: os.environ['AI_MONTHLY_LIMIT'] = '0'; self.go()
        self.assertEqual(ai.sent, []); r = self.read(film); self.assertEqual(r['state'], 'stopped'); self.assertIn('limit', r['problem'])

    def test_nonsense_is_asked_again_once_and_its_cost_is_counted(self):
        film = self.start()
        with StandIn(lambda n, b: (200, 'sorry')) as ai: self.go()
        self.assertEqual(len(ai.sent), 6); r = self.read(film); self.assertEqual((r['state'], r['done']), ('reading', [])); self.assertAlmostEqual(float(r['cost']), .06)

    def test_stopping_saves_nothing_more(self):
        film = self.start()
        def say(n, b):
            worker.ask(f'jobs?film_id=eq.{film}', method='DELETE'); return 200, [GOOD]
        with StandIn(say): self.go()
        self.assertEqual(self.seen(film), []); self.assertEqual(self.read(film)['done'], []); self.assertGreater(float(self.read(film)['cost']), 0, 'what was already sent still shows as spent')

    def test_two_players_at_an_edge_are_two_plays(self):
        film = self.start(); off = {**GOOD, 'kind': 'off', 'made': None}
        with StandIn(lambda n, b: (200, [{**off, 'time': 29.5, 'number': '12'}, {**off, 'time': 30.5, 'number': '34'}])): self.go()
        self.assertEqual(len(self.seen(film)), 2)

    def test_a_worker_without_a_key_leaves_it_waiting(self):
        self.start(); was = os.environ.pop('OPENROUTER_API_KEY', None)
        try: self.assertFalse(worker.work_once())
        finally: os.environ.update({'OPENROUTER_API_KEY': was} if was else {})

    def test_without_a_key_it_says_so(self):
        film = self.start(); was = os.environ.pop('OPENROUTER_API_KEY', None)
        try: self.go()
        finally: os.environ.update({'OPENROUTER_API_KEY': was} if was else {})
        self.assertIn('not connected', self.read(film)['problem'])


if __name__ == '__main__': unittest.main()
