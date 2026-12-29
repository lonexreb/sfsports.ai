"""Finds the game clock on a film's picture by itself, then reads it through the whole film.

No layout is set by hand. Text is read on sample pictures, and the game clock is the text that stays in one place on the
screen, looks like a clock, and runs down. A clock on the wall moves when the camera turns, so it does not qualify.
If nothing fits, the answer is None: the film has no usable clock, and we say so instead of guessing. A coach can then
draw a box round it, and the search is made again inside that box only.
"""
import json, logging, re, subprocess
from collections import namedtuple
import cv2
import numpy as np

Box = namedtuple('Box', 'x0 y0 x1 y1')  # in the pixels of the sample pictures
WIDE = 1280         # pictures are read at this width at most
CLOSE = 1920        # and at this width inside a box a coach drew, where the digits may be small
SAMPLES = 40
SURE = .8           # the reader's own confidence, from 0 to 1
_reader = None


def reader():
    global _reader
    if _reader is None:
        import onnxruntime
        from rapidocr import RapidOCR
        onnxruntime.disable_telemetry_events()  # nothing about a team's film leaves this machine
        logging.getLogger('RapidOCR').setLevel(logging.ERROR)
        _reader = RapidOCR(params={'Global.log_level': 'error'})
    return _reader


def seconds(text):
    """The clock time in a piece of text, or None. '9:43' and '2ND 9:43' are 583, and '43.1' is 43. Two clocks in one text say nothing."""
    text = re.sub(r'\s*:\s*', ':', text.replace('：', ':'))
    found = re.findall(r'(?<![\d:.])(\d{1,2}):([0-5]\d)(?:\.\d)?(?=$|[^\d:]|\d(?:ST|ND|RD|TH))', text, re.I)
    if len(found) == 1 and int(found[0][0]) <= 20: return int(found[0][0]) * 60 + int(found[0][1])
    if found: return None
    last = re.fullmatch(r'\D*?:?([0-5]?\d)\.(\d)', text.strip())  # the last minute, in tenths
    return int(last[1]) if last else None


def tool(*args, timeout=600): return subprocess.run(args, capture_output=True, check=True, timeout=timeout).stdout


def about(film, wide=WIDE):
    p = json.loads(tool('ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:stream_side_data=rotation:format=duration', '-of', 'json', film))
    s = p['streams'][0]; w, h = s['width'], s['height']
    if any(abs(int(d.get('rotation', 0))) % 180 == 90 for d in s.get('side_data_list', [])): w, h = h, w
    scale = min(1, wide / w)
    return float(p['format']['duration']), round(w * scale / 2) * 2, round(h * scale / 2) * 2


def picture(film, at, w, h):
    raw = tool('ffmpeg', '-v', 'error', '-ss', f'{at:.2f}', '-i', film, '-frames:v', '1', '-vf', f'scale={w}:{h}', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-', timeout=60)
    return np.frombuffer(raw, np.uint8).reshape(h, w, 3) if len(raw) == w * h * 3 else None


def clocks_in(img):
    """Everything on one picture that looks like a clock: [(seconds, Box)]."""
    r = reader()(img, use_det=True, use_rec=True, use_cls=False)
    if r.boxes is None: return []
    return [(v, Box(*b.min(0), *b.max(0))) for b, t, c in zip(r.boxes, r.txts, r.scores) if c >= SURE and (v := seconds(t)) is not None]


def same_place(a, b):
    """The right edge and the middle line stay put when '10:00' becomes '9:59' or the text is centred; allow for both."""
    tall = min(a.y1 - a.y0, b.y1 - b.y0)
    near = min(abs(a.x1 - b.x1), abs(a.x0 - b.x0), abs(a.x0 + a.x1 - b.x0 - b.x1) / 2)
    return abs(a.y0 + a.y1 - b.y0 - b.y1) / 2 < tall * .35 and near < tall * .5 and max(a.y1 - a.y0, b.y1 - b.y0) < tall * 1.6


def choose(seen, least=5):
    """seen: [(film second, clock seconds, Box)] from the sample pictures. The place of the game clock, or None."""
    groups = []
    for t, v, b in seen:
        g = next((g for g in groups if same_place(g[0][2], b)), None)
        if g: g.append((t, v, b))
        else: groups.append([(t, v, b)])
    def runs_down(g):
        """Between two pictures a clock goes down by no more than the time that passed, unless it was reset."""
        g = sorted(g); steps = [(t1 - t0, v0 - v1) for (t0, v0, _), (t1, v1, _) in zip(g, g[1:]) if v1 <= v0]
        return len({v for _, v, _ in g}) >= 4 and len(steps) >= len(g) / 2 and sum(dv <= dt + 2 for dt, dv in steps) >= .85 * len(steps)
    good = [g for g in groups if len(g) >= least and runs_down(g)]
    if not good: return None
    b = np.array([x[2] for x in max(good, key=len)])
    pad = np.median(b[:, 3] - b[:, 1]) * .25
    return Box(*(np.percentile(b[:, :2], 10, 0) - pad), *(np.percentile(b[:, 2:], 90, 0) + pad))


def find(film):
    length, w, h = about(film)
    seen = []
    for t in np.linspace(length * .04, length * .96, SAMPLES):
        img = picture(film, t, w, h)
        if img is not None: seen += [(t, v, b) for v, b in clocks_in(img)]
    b = choose(seen)
    return None if b is None else inside(b, w, h)


def inside(b, w, h):
    """The box in whole, even pixels, kept on the picture."""
    x0, y0 = max(0, int(b.x0)) // 2 * 2, max(0, int(b.y0)) // 2 * 2
    return Box(x0, y0, x0 + (min(w, int(b.x1) + 1) - x0) // 2 * 2, y0 + (min(h, int(b.y1) + 1) - y0) // 2 * 2)


def find_in(film, shares):
    """The clock inside a box a coach drew: left, top, right and bottom as shares of the picture. The box itself if no text in it stands out."""
    length, w, h = about(film, CLOSE); area = inside(Box(shares[0] * w, shares[1] * h, shares[2] * w, shares[3] * h), w, h)
    bigger = min(4, max(1, 120 / (area.y1 - area.y0))); seen = []
    for t in np.linspace(length * .04, length * .96, SAMPLES):
        img = picture(film, t, w, h)
        if img is None: continue
        part = cv2.resize(img[area.y0:area.y1, area.x0:area.x1], None, fx=bigger, fy=bigger, interpolation=cv2.INTER_CUBIC)
        # Text that touches the edge of a picture is often missed, so it gets a margin.
        seen += [(t, v, Box(*(np.array(b) / bigger - 20 + [area.x0, area.y0] * 2))) for v, b in clocks_in(cv2.copyMakeBorder(part, *[int(20 * bigger)] * 4, cv2.BORDER_REPLICATE))]
    b = choose(seen, 4)
    return area if b is None else inside(b, w, h)


def gap_between_keys(film):
    """Seconds between key pictures. Those can be read without working through every picture in between."""
    out = tool('ffprobe', '-v', 'error', '-select_streams', 'v:0', '-skip_frame', 'nokey', '-read_intervals', '%+60', '-show_entries', 'frame=pts_time', '-of', 'csv=p=0', film)
    t = [float(x.strip(b',')) for x in out.split() if x.strip(b',')]
    return max(np.diff(t)) if len(t) > 5 else 999


def readings(film, box, wide=WIDE):
    """[(film second, clock seconds or None)] through the whole film, about one a second."""
    _, w, h = about(film, wide); bw, bh = box.x1 - box.x0, box.y1 - box.y0
    fast = ['-skip_frame', 'nokey'] if gap_between_keys(film) <= 2.1 else []
    take = [] if fast else ['fps=1:round=down']
    if not fast: fast = ['-skip_frame', 'noref', '-skip_loop_filter', 'all']  # a third quicker, and text stays readable
    p = subprocess.Popen(['ffmpeg', '-v', 'info', '-nostats', *fast, '-i', film, '-an', '-vf', ','.join([*take, f'scale={w}:{h},crop={bw}:{bh}:{box.x0}:{box.y0},showinfo']),
                          '-fps_mode', 'passthrough', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    raw, log = p.communicate(timeout=3600)
    if p.returncode: raise RuntimeError('ffmpeg could not read the film to its end')
    times = [float(x) for x in re.findall(rb'pts_time:\s*([\d.]+)', log)]
    imgs = np.frombuffer(raw, np.uint8).reshape(-1, bh, bw, 3)
    out, last, value = [], None, None
    for t, img in zip(times, imgs):
        if last is None or cv2.absdiff(img, last).max() > 40:  # nothing changed, so neither did the clock
            r = reader()(img, use_det=False, use_rec=True, use_cls=False)
            value = seconds(r.txts[0]) if r.txts and r.scores[0] >= SURE else None
            last = img
        out.append((t, value))
    return out
