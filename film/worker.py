"""Takes one waiting film at a time, checks it, and saves what it learned. Run many of these to go faster.

    python film/worker.py          keep working
    python film/worker.py --once   empty the queue, then stop

It never downloads the whole film: ffprobe asks storage only for the bytes it needs.
"""
import json, os, subprocess, sys, time, urllib.request
import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

KINDS = ['read_film']
LEASE = 300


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


def check(film):
    s3, where = store(), {'Bucket': setting('FILM_BUCKET'), 'Key': film['storage_key']}
    try: size = s3.head_object(**where)['ContentLength']
    except ClientError as e:
        if e.response['Error']['Code'] in ('404', 'NoSuchKey'): raise Unusable('The file did not arrive. Remove it and send it again.')
        raise
    if size != film['bytes']: raise Unusable('Only part of the file arrived. Remove it and send it again.')
    url = s3.generate_presigned_url('get_object', Params=where, ExpiresIn=LEASE)
    first_byte(url)
    out = subprocess.run(['ffprobe', '-v', 'error', '-protocol_whitelist', 'http,https,tcp,tls', '-show_streams', '-show_format', '-of', 'json', url], capture_output=True, text=True, timeout=120)
    if out.returncode:
        first_byte(url)  # if storage is what broke, this raises and the job is tried again
        raise Unusable('It is damaged, or it is not a video.')
    return facts(json.loads(out.stdout))


def work_once():
    """Does one job. False when nothing is waiting."""
    jobs = ask('rpc/claim_job', {'kinds': KINDS, 'lease_seconds': LEASE})
    if not jobs: return False
    job, answer = jobs[0], {}
    try:
        films = ask(f"films?id=eq.{job['film_id']}&select=storage_key,bytes", method='GET')
        if not films: return True  # removed while it waited; its job went with it
        answer = {'facts': check(films[0])}
    except Unusable as e: answer = {'problem': str(e), 'final': True}
    except Exception as e:  # the reason goes to the log; its text may hold a private link
        print(f"job {job['id']}: {type(e).__name__}", file=sys.stderr)
        answer = {'problem': 'Our side had a problem reading it.'}
    kept = ask('rpc/finish_job', {'job': job['id'], 'held': job['lease'], **answer})
    print(f"job {job['id']}: {'ready' if 'facts' in answer else answer['problem']}{'' if kept else ' (another worker has it now)'}", flush=True)
    return True


if __name__ == '__main__':
    once = '--once' in sys.argv
    while True:
        try: busy = work_once()
        except OSError as e:  # the database cannot be reached
            if once: raise
            print(f'waiting: {type(e).__name__}', file=sys.stderr); busy = False
        if not busy:
            if once: break
            time.sleep(5)
