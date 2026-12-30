"""The film of the whole draft: one play of the robot, cut to the music.
    python trailer.py list                      what is shown when
    python trailer.py take <folder> [names]     photographs the stretches (four at a time), 30 pictures a second
    python trailer.py sound <folder>            mixes what the game has played (NOTES) and the music
    python trailer.py join <folder> <out.mp4>"""
import json, os, subprocess, sys, wave
import numpy as np
SR, FPS, BEAT = 48000, 30, 21400 / 48000; BAR = 4 * BEAT
GAME = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'game')
# name, the second of the play it begins with, how many bars it lasts, anything special
SHOTS = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'trailer.json')))
at = 0
for s in SHOTS['shots']: s['f0'] = round(at * BAR * FPS); s['bar'] = at; at += s['bars']; s['f1'] = round(at * BAR * FPS); s['n'] = s['f1'] - s['f0']; s['t0'] = round(s['from'] * FPS)
BARS = at; TAIL = SHOTS['tail']; SHOTS['shots'][-1]['n'] += round(TAIL * FPS); LENGTH = at * BAR + TAIL


def take(folder, names):
    # only what is not there yet (empty a scene's folder to have it again), in stretches of a hundred pictures, four at a time
    every = int(os.environ.get('EVERY', 1)); todo = []; run = []
    for s in SHOTS['shots']:
        if names and s['name'] not in names: continue
        d = f"{folder}/{s['name']}"; os.makedirs(d, exist_ok=True); want = range(s['t0'], s['t0'] + s['n'], every); old = {int(f[1:6]) for f in os.listdir(d)}; [os.remove(f'{d}/f{k:05d}.jpg') for k in old - set(want)]
        for k in want:
            if k in old: continue
            if todo and todo[-1][0] is s and todo[-1][2] == k - every and (k - todo[-1][1]) // every < 100: todo[-1][2] = k
            else: todo.append([s, k, k])
    print(len(todo), 'stretches,', sum((b - a) // every + 1 for _, a, b in todo), 'pictures', flush=True)
    while todo or run:
        while todo and len(run) < 4:
            s, a, b = todo.pop(0); d = f"{folder}/{s['name']}"
            e = {**os.environ, 'SEED': str(SHOTS['seed']), 'ROBOT': '1', 'BARE': '1', 'FILM': str(a / FPS), 'TO': str((b + .5) / FPS), 'SCENE': 'res://play.tscn', 'LIMIT': '6000', 'LINES_': '3', **s.get('env', {})}; e.pop('AT', None)
            run.append((f"{s['name']} {a}..{b}", subprocess.Popen(['/home/user/film/film.sh', d, os.environ.get('W', '1920'), os.environ.get('H', '1080')], env=e, stdout=open(f'{d}_{a}.log', 'w'), stderr=subprocess.STDOUT)))
        done = [r for r in run if r[1].poll() is not None]; run = [r for r in run if r[1].poll() is None]
        for n, _ in done: print(n, flush=True)
        if run and not done: __import__('time').sleep(.5)


def load(path):
    p = path + '.wav' if os.path.exists(path + '.wav') else path + '.ogg'
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', p, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True).stdout; return np.frombuffer(raw, np.float32).reshape(-1, 2).astype(float)


def sound(folder):
    n = int((LENGTH + .5) * SR); fx = np.zeros((n, 2)); mu = np.zeros((n, 2)); shelf = {}; bent = {}
    get = lambda k: shelf.setdefault(k, load(f'{GAME}/sound/{k}'))
    db = lambda x: 10 ** (x / 20)
    # what the game has played in these stretches, from where the camera stood
    for s in SHOTS['shots']:
        notes = [json.loads(l) for l in open(f"{folder}/{s.get('notes', 'notes')}.txt")]
        for T, name, rate, vol, size, x, y, z in notes:
            t = T - s['t0'] / FPS; early = s.get('early', .0)
            if t < -early or t >= s['n'] / FPS: continue
            if any(name.startswith(b) for b in s.get('without', [])): continue
            d = max((x * x + y * y + z * z) ** .5, .01); w = get(name); v = vol
            if size > 0: v = min(vol - 20 * np.log10(d / size + 1e-5), 3.); v += 20 * np.log10(max(1 - d / max(110., size * 14), 1e-4))
            if v < -50: continue
            key = (name, round(rate * 40)); 
            if key not in bent: q = key[1] / 40; i = np.arange(int(len(w) / q)) * q; bent[key] = np.stack([np.interp(i, np.arange(len(w)), w[:, c]) for c in (0, 1)], 1)
            o = bent[key] * db(v)
            if size > 0: p = np.clip(x / d * .75, -.9, .9); o = o.mean(1, keepdims=True) * np.array([[np.cos((p + 1) * np.pi / 4), np.sin((p + 1) * np.pi / 4)]]) * 1.41
            a = int((s['f0'] / FPS + t) * SR); j = max(0, -a); a = max(a, 0); m = min(len(o) - j, n - a)
            if m <= 0: continue
            o = o[j:j + m].copy(); end = int(s['f1'] / FPS * SR) + int(.25 * SR) - a                         # what still sounds when the picture changes dies away, unless it is big
            if end < m and not name.startswith(('boom', 'crash', 'grind', 'stamp', 'roar', 'call', 'won', 'awake')) and s is not SHOTS['shots'][-1]: k = max(0, end); f = int(.35 * SR); g = np.ones(m); g[k:] = np.clip(1 - np.arange(m - k) / f, 0, 1); o *= g[:, None]
            fx[a:a + m] += o * s.get('fx', 1.)
        for k, v in s.get('loops', {}).items():
            w = get(k); a, b = int(s['f0'] / FPS * SR), min(int((s['f0'] + s['n']) / FPS * SR), n); r = int(.12 * SR); i = (np.arange(max(a - r, 0), min(b + r, n))) ; g = np.clip((i - a + r) / (2 * r), 0, 1) * np.clip((b + r - i) / (2 * r), 0, 1); fx[i] += w[i % len(w)] * g[:, None] * v
    # the music: stretches of the layers the game itself plays
    for m in SHOTS['music']:
        a = int(m['bar'] * BAR * SR); L = int(m['bars'] * BAR * SR)
        for k, v in m['layers'].items():
            w = get('music_' + k); v0, v1 = v if isinstance(v, list) else (v, v); i = np.arange(L + int(m.get('ring', .25) * SR)); g = v0 + (v1 - v0) * np.clip(i / L, 0, 1); g *= np.clip(i / (m.get('in', .02) * SR), 0, 1) * np.clip((len(i) - i) / (len(i) - L + 1), 0, 1)
            src = i + int(m.get('loop', 0) * BAR * SR); o = w[src % len(w)] if m.get('round', True) else np.where((src < len(w))[:, None], w[np.minimum(src, len(w) - 1)], 0.); e = min(len(i), n - a); mu[a:a + e] += (o * g[:, None])[:e]
    y = mu * db(SHOTS.get('music_db', -7.5)) + fx * db(SHOTS.get('fx_db', -2.)); end = int(LENGTH * SR); y = y[:end]; f = int(SHOTS.get('fade', 2.2) * SR); y[-f:] *= np.cos(np.linspace(0, np.pi / 2, f))[:, None]
    # a gentle limiter: 5 ms ahead
    from scipy.ndimage import maximum_filter1d, uniform_filter1d
    p = np.abs(y).max(1); w = int(.005 * SR) * 2 + 1; g = np.minimum(1., .92 / np.maximum(maximum_filter1d(p, w), 1e-6)); g = uniform_filter1d(maximum_filter1d(-g, int(.06 * SR)) * -1, w); y = np.clip(y * g[:, None], -.97, .97)
    w = wave.open(f'{folder}/sound.wav', 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((y * 32767).astype('<i2').tobytes()); w.close()
    print(subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', f'{folder}/sound.wav', '-filter_complex', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr[-420:])


def join(folder, out):
    os.makedirs(f'{folder}/all', exist_ok=True); [os.remove(f'{folder}/all/{f}') for f in os.listdir(f'{folder}/all')]; k = 0
    for s in SHOTS['shots']:
        have = sorted(os.listdir(f"{folder}/{s['name']}"))
        gone = [s['t0'] + i for i in range(s['n']) if f"f{s['t0'] + i:05d}.jpg" not in have]
        if gone: print('missing in', s['name'], gone, flush=True)
        for i in range(s['n']): f = f"f{s['t0'] + i:05d}.jpg"; f = f if f in have else have[-1]; os.symlink(os.path.abspath(f"{folder}/{s['name']}/{f}"), f'{folder}/all/{k:05d}.jpg'); k += 1
    fade = SHOTS.get('fade', 2.2); vf = f"scale={os.environ.get('SIZE', '1920:1080')}:flags=lanczos,fade=t=in:st=0:d=0.5:color=0xF6ECD5,fade=t=out:st={k / FPS - fade:.3f}:d={fade}:color=0xF6ECD5,format=yuv420p"
    subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-framerate', str(FPS), '-i', f'{folder}/all/%05d.jpg', '-i', f'{folder}/sound.wav', '-vf', vf, '-c:v', 'libx264', '-preset', 'slow', '-crf', os.environ.get('CRF', '21'), '-c:a', 'aac', '-b:a', '224k', '-movflags', '+faststart', '-shortest', out], check=True); print(k, 'pictures', round(k / FPS, 2), 's', os.path.getsize(out) // 1024, 'KB')


if __name__ == '__main__':
    w = sys.argv[1]
    if w == 'list': [print(f"{s['f0'] / FPS:6.2f}  bar {s['bar']:2d}  {s['name']:10s} {s['from']:7.2f} .. {s['from'] + s['n'] / FPS:7.2f}  {s['n']} pictures") for s in SHOTS['shots']]; print('all', round(LENGTH, 2), 's')
    elif w == 'take': take(sys.argv[2], sys.argv[3:])
    elif w == 'sound': sound(sys.argv[2])
    elif w == 'join': join(sys.argv[2], sys.argv[3])
