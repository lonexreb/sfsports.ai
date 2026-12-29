"""Does the slow work on film, one job at a time, and saves what it learned. Run many of these to go faster.

Three kinds of job: read_film checks a new film in a second or two. read_clock then finds the game clock on the picture and
reads it through the whole film, which takes minutes. A film can be watched as soon as the first is done. read_plays runs
only when a coach asks for it, because it costs money: an AI model watches the film and suggests plays (plays.py).

    python film/worker.py          keep working
    python film/worker.py --once   empty the queue, then stop
    python film/worker.py --kind read_film   only that kind, so long clock jobs never hold up a new film
"""
import json, os, subprocess, sys, time, urllib.request
import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

LEASE = {'read_film': 300, 'read_clock': 3 * 3600, 'read_plays': 1200}


class Unusable(Exception):
    """The film itself is the problem, so another try cannot help. The coach reads this text."""


def setting(name):
    value = os.environ.get(name)
    if not value: raise SystemExit(f'Missing setting: {name}. See apps/web/.env.example')
    return value


def ask(path, body=None, method='POST'):
    key = setting('SUPABASE_SECRET_KEY')
    req = urllib.request.Request(f"{setting('SUPABASE_URL')}/rest/v1/{path}", method=method, headers={'apikey': key, 'content-type': 'application/json'},
                                 data=None if body is None else json.dumps(body).encode())
    with urllib.request.urlopen(req, timeout=30) as r: return json.loads(r.read() or b'null')


def store():
    return boto3.client('s3', endpoint_url=setting('FILM_ENDPOINT'), region_name=setting('FILM_REGION'), aws_access_key_id=setting('FILM_KEY_ID'),
                        aws_secret_access_key=setting('FILM_SECRET'), config=Config(signature_version='s3v4', s3={'addressing_style': 'path'}))


def facts(probe):
    """What matters in ffprobe's answer, or Unusable."""
    # A cover picture inside a sound file also counts as video to ffprobe.
    video = next((s for s in probe.get('streams', []) if s.get('codec_type') == 'video' and not s.get('disposition', {}).get('attached_pic')), None)
    if not video: raise Unusable('It has no picture in it.')
    seconds = float(video.get('duration') or probe.get('format', {}).get('duration') or 0)
    if seconds <= 0: raise Unusable('It may not have finished recording or exporting.')
    w, h = int(video['width']), int(video['height'])
    turned = any(abs(int(d.get('rotation', 0))) % 180 == 90 for d in video.get('side_data_list', []))  # a phone held upright
    return {'seconds': round(seconds, 2), 'width': h if turned else w, 'height': w if turned else h, 'codec': video['codec_name']}


def first_byte(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={'Range': 'bytes=0-0'}), timeout=30) as r: r.read(1)


def compact(track):
    """[(film second, period, clock)] as [[first second, last second, period, clock], ...]."""
    out = []
    for t, period, clock in track:
        if out and out[-1][2:] == [period, clock]: out[-1][1] = round(t, 1)
        else: out.append([round(t, 1), round(t, 1), period, clock])
    return out


def read_clock(film):
    import scoreboard  # loads the text reader, which checking a film does not need
    from clock import track
    url = link(film, LEASE['read_clock'])
    first_byte(url)
    drawn = film.get('clock_box')  # a coach showed us where the clock is
    box = scoreboard.find_in(url, drawn) if drawn else scoreboard.find(url)
    return {'track': compact(track(scoreboard.readings(url, box, scoreboard.CLOSE if drawn else scoreboard.WIDE))) if box else []}


def read_plays(film, job):
    """None when a coach stopped it: the job is already gone."""
    import plays
    read = ask(f"film_reads?film_id=eq.{job['film_id']}&select=us,them,from_s,until_s,done", method='GET')
    if not read: return None
    url = link(film, 6 * 3600)
    first_byte(url)
    try: return {} if plays.watch(url, job, read[0], lambda name, body: ask(f'rpc/{name}', body)) else None
    except plays.Stop as e: raise Unusable(str(e))


def link(film, seconds):
    return store().generate_presigned_url('get_object', Params={'Bucket': setting('FILM_BUCKET'), 'Key': film['storage_key']}, ExpiresIn=seconds)


def check(film):
    s3, where = store(), {'Bucket': setting('FILM_BUCKET'), 'Key': film['storage_key']}
    try: size = s3.head_object(**where)['ContentLength']
    except ClientError as e:
        if e.response['Error']['Code'] in ('404', 'NoSuchKey'): raise Unusable('The file did not arrive. Remove it and send it again.')
        raise
    if size != film['bytes']: raise Unusable('Only part of the file arrived. Remove it and send it again.')
    url = link(film, LEASE['read_film'])
    first_byte(url)
    out = subprocess.run(['ffprobe', '-v', 'error', '-protocol_whitelist', 'http,https,tcp,tls', '-show_streams', '-show_format', '-of', 'json', url], capture_output=True, text=True, timeout=120)
    if out.returncode:
        first_byte(url)  # if storage is what broke, this raises and the job is tried again
        raise Unusable('It is damaged, or it is not a video.')
    return facts(json.loads(out.stdout))


def able():
    """Without an AI key, the AI's jobs are left for a worker that has one."""
    return [k for k in LEASE if k != 'read_plays' or os.environ.get('OPENROUTER_API_KEY')]


def work_once(kinds=None):
    """Does one job. False when nothing is waiting."""
    kinds = kinds or able()
    jobs = next((j for k in kinds if (j := ask('rpc/claim_job', {'kinds': [k], 'lease_seconds': LEASE[k]}))), None)  # quick jobs first
    if not jobs: return False
    job, answer = jobs[0], {}
    try:
        films = ask(f"films?id=eq.{job['film_id']}&select=storage_key,bytes,clock_box", method='GET')
        if not films: return True  # removed while it waited; its job went with it
        facts = read_plays(films[0], job) if job['kind'] == 'read_plays' else check(films[0]) if job['kind'] == 'read_film' else read_clock(films[0])
        if facts is None: return True
        answer = {'facts': facts}
    except Unusable as e: answer = {'problem': str(e), 'final': True}
    except Exception as e:  # the reason goes to the log; its text may hold a private link
        print(f"job {job['id']}: {type(e).__name__}", file=sys.stderr)
        answer = {'problem': 'Our side had a problem reading it.'}
    kept = ask('rpc/finish_job', {'job': job['id'], 'held': job['lease'], **answer})
    print(f"{job['kind']} {job['id']}: {'done' if 'facts' in answer else answer['problem']}{'' if kept else ' (another worker has it now)'}", flush=True)
    return True


if __name__ == '__main__':
    once = '--once' in sys.argv
    kinds = [sys.argv[sys.argv.index('--kind') + 1]] if '--kind' in sys.argv else able()
    while True:
        try: busy = work_once(kinds)
        except OSError as e:  # the database cannot be reached
            if once: raise
            print(f'waiting: {type(e).__name__}', file=sys.stderr); busy = False
        if not busy:
            if once: break
            time.sleep(5)
