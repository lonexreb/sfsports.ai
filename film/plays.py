"""Watches a film in short pieces with an AI model, and saves the plays it thinks it sees as suggestions for a coach.

Models look at about one picture a second, which is too few for a shot. So each piece is slowed down first, and the film's
own time is written on every picture, so the model reads the time instead of guessing it.
"""
import base64, json, math, os, subprocess, sys, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor

PIECE, EDGE, SLOW = 30, 3, 3  # seconds in a piece, extra seconds each side so no play is cut, pictures for each second of film
HOLD = .06                    # dollars: the most one piece can cost, set aside before it is sent
AT_ONCE = 4
SHOTS, KINDS = ('two', 'three', 'ft'), ('two', 'three', 'ft', 'off', 'def', 'steal', 'block', 'turnover')


class Stop(Exception):
    """Another try would not help. The coach reads this text."""


class Refused(OSError):
    """The AI did not run, so nothing was spent. It can be tried again."""


def ai():
    key = os.environ.get('OPENROUTER_API_KEY')
    if not key: raise Stop('The AI is not connected. Run npm run ai, then start the app again.')
    return {'key': key, 'url': os.environ.get('AI_URL') or 'https://openrouter.ai/api/v1', 'model': os.environ.get('AI_FILM_MODEL') or 'google/gemini-3.8-flash', 'limit': float(os.environ.get('AI_MONTHLY_LIMIT') or 20)}


def pieces(start, until, done):
    """The numbers of the pieces to watch. Piece 3 always covers the same seconds, whatever was asked for."""
    return [n for n in range(int(start // PIECE), math.ceil(until / PIECE)) if n not in done]


def cut(url, n):
    """One piece as a small, slow, silent video with the film's time in the corner."""
    start = max(0, n * PIECE - EDGE); length = (n + 1) * PIECE + EDGE - start
    stamp = f"drawtext=text='%{{eif\\:floor(t+{start})\\:d}}.%{{eif\\:floor(mod(t*10\\,10))\\:d}}':x=8:y=8:fontsize=34:fontcolor=white:box=1:boxcolor=black:boxborderw=8"
    out = subprocess.run(['ffmpeg', '-v', 'error', '-protocol_whitelist', 'http,https,tcp,tls,pipe', '-ss', str(start), '-t', str(length), '-i', url, '-map', '0:v:0', '-an', '-sn', '-dn',
                          '-vf', f"setpts=PTS-STARTPTS,fps={SLOW},scale=-2:'min(720,ih)',{stamp},setpts={SLOW}*PTS,fps=2", '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28', '-pix_fmt', 'yuv420p',
                          '-movflags', 'frag_keyframe+empty_moov', '-f', 'mp4', 'pipe:1'], capture_output=True, timeout=240)
    if out.returncode: raise OSError('ffmpeg could not cut the film')
    return out.stdout


SEEN = {'type': 'object', 'additionalProperties': False, 'required': ['plays'], 'properties': {'plays': {'type': 'array', 'items': {'type': 'object', 'additionalProperties': False,
        'required': ['time', 'team', 'number', 'kind', 'made', 'sure'], 'properties': {'time': {'type': 'number'}, 'team': {'type': 'string', 'enum': ['A', 'B']}, 'number': {'type': ['string', 'null']},
                                                                               'kind': {'type': 'string', 'enum': list(KINDS)}, 'made': {'type': ['boolean', 'null']}, 'sure': {'type': 'boolean'}}}}}}


def words(us, them):
    return f"""This is a short piece of a basketball game, slowed to a third of its speed. The number in the top left corner is the time on the full film, in seconds.
Team A wears: {json.dumps(us)}. Team B wears: {json.dumps(them)}.
List every play you can see happen, in order. Kinds: two and three (a shot from inside or outside the arc), ft (a free throw), off and def (an offensive or defensive rebound), steal, block, turnover.
- time: read it from the corner at the moment the ball reaches the rim, or the moment the play happens.
- team: the team of the player who did it. number: that player's shirt number, only if you can read it in the picture. Otherwise null. Never guess a number.
- made: for shots and free throws, true only if you see the ball go through the net. For everything else, null.
- sure: false if anything about the play was hidden, off the picture or unclear.
Leave out passes, dribbles, fake shots, warm-ups, breaks and replays (slow motion, a close-up, or a play shown again). An empty list is a good answer when nothing happens."""


def ask(s, video, us, them):
    """(plays as the model said them, dollars)."""
    body = {'model': s['model'], 'max_tokens': 6000, 'reasoning': {'effort': 'low'}, 'provider': {'zdr': True, 'data_collection': 'deny', 'require_parameters': True},
            'response_format': {'type': 'json_schema', 'json_schema': {'name': 'plays', 'strict': True, 'schema': SEEN}},
            'messages': [{'role': 'user', 'content': [{'type': 'video_url', 'video_url': {'url': 'data:video/mp4;base64,' + base64.b64encode(video).decode()}}, {'type': 'text', 'text': words(us, them)}]}]}
    req = urllib.request.Request(s['url'] + '/chat/completions', data=json.dumps(body).encode(), headers={'authorization': f"Bearer {s['key']}", 'content-type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=180) as r: said = json.load(r)
    except urllib.error.HTTPError as e: said = {'error': {'code': e.code}}
    if said.get('error'):
        code = said['error'].get('code')
        if code == 401: raise Stop('OpenRouter did not accept the key. Run npm run ai again with a new one.')
        if code in (402, 403): raise Stop('OpenRouter refused: the account is out of credit, or the key reached its own limit.')
        if code == 404: raise Stop('OpenRouter has no private way to run this AI model right now.')
        if code in (400, 413): raise Stop('The AI model could not take this film.')
        raise Refused(f'AI error {code}')
    cost = float((said.get('usage') or {}).get('cost') or 0)
    try: plays = json.loads(said['choices'][0]['message']['content'])['plays']
    except (KeyError, IndexError, TypeError, ValueError): plays = None  # cut short, or not what we asked for. It still cost money
    return plays, cost


def tidy(plays, n):
    """What can be saved: a play this piece is the one to report, in the shape of a tag. Anything odd is left out."""
    out = []
    for p in plays:
        try: at, kind, made, no = float(p['time']), p['kind'], p['made'], p['number']
        except (KeyError, TypeError, ValueError): continue
        if not n * PIECE <= at < (n + 1) * PIECE or kind not in KINDS or p.get('team') not in ('A', 'B') or (kind in SHOTS and not isinstance(made, bool)): continue
        no = no if isinstance(no, str) and no.isascii() and no.isdigit() and len(no) <= 2 else None
        out.append({'at': round(at, 1), 'whose': 'us' if p['team'] == 'A' else 'them', 'player': no, 'kind': kind, 'made': made if kind in SHOTS else None, 'sure': p.get('sure') is True})
    return out


def watch(url, job, read, call):
    """Watches every piece still missing. True when all are done, False when a coach stopped it. `call` runs a database function."""
    s, mine = ai(), {'job': job['id'], 'held': job['lease']}

    def one(n):
        for go in (1, 2):
            video = cut(url, n) if go == 1 else video
            piece = call('start_piece', {**mine, 'hold': HOLD, 'month_limit': s['limit']})
            if piece == 'gone': return False
            if piece == 'limit': raise Stop(f"This month's AI limit of ${s['limit']:g} is used up. Raise it with npm run ai, or carry on next month.")
            plays, spent = None, HOLD  # if it breaks while it runs, count the most it can have cost
            try: plays, spent = ask(s, video, read['us'], read['them'])
            except (Stop, Refused, urllib.error.URLError): spent = 0; raise
            finally: held = call('finish_piece', {**mine, 'piece': piece, 'spent': spent, 'part': n, 'plays': None if plays is None else tidy(plays, n)})
            if plays is not None: return held
            time.sleep(1)
        raise OSError('the AI gave no usable answer twice')

    todo = pieces(read['from_s'], read['until_s'], read['done'])
    with ThreadPoolExecutor(AT_ONCE) as pool:
        for i in range(0, len(todo), AT_ONCE):  # a few at a time, so little is lost when it stops
            answers, trouble = [], []
            for f in [pool.submit(one, n) for n in todo[i:i + AT_ONCE]]:
                try: answers.append(f.result())
                except Exception as e: trouble.append(e)
            if trouble: raise next((e for e in trouble if isinstance(e, Stop)), trouble[0])
            if not all(answers): return False
    return True
