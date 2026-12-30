"""All sounds of the draft and its music, made by calculation and written into draft/game/sound.
The music is seven layers of eight bars that run side by side; the game lets them swell and fade.   python game_sounds.py [fx] [music]"""
import os, subprocess, sys
import tones
from tones import *

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'game', 'sound'); os.makedirs(OUT, exist_ok=True)
R = 32000                                                                               # what the effects are kept in


def keep(name, y, level=.8):
    from scipy.signal import resample_poly
    import wave
    y = resample_poly(y, 2, 3); y = y / (np.abs(y).max() + 1e-9) * level; k = min(len(y), int(.01 * R)); y[-k:] *= np.linspace(1, 0, k)
    w = wave.open(f'{OUT}/{name}.wav', 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(R); w.writeframes((y * 32767).astype('<i2').tobytes()); w.close()


def add(*parts):
    n = max(int(at * SR) + len(y) for at, y in parts); o = np.zeros(n)
    for at, y in parts: i = int(at * SR); o[i:i + len(y)] += y
    return o


def endless(y, s):
    """end and beginning run into one another"""
    n, m = int(s * SR), len(y) - int(s * SR); o = y[:n].copy(); u = np.linspace(0, np.pi / 2, m); o[:m] = o[:m] * np.sin(u) + y[n:] * np.cos(u); return o


def effects():
    for i in range(9): keep(f'hoof_{i}', shelf(hoof(1, rng.uniform(.86, 1.12))[:, None], 120, .7, 1500, .4)[:, 0], .75 * rng.uniform(.8, 1))
    for i in range(6): keep(f'stamp_{i}', add((0, drum(1, 40 * rng.uniform(.9, 1.1), .9, .9)), (.01, band(noise(.5), 120, 900) * env(int(.5 * SR), .004, .09) * .5), (.02, band(noise(.6), 1200, 5000) * env(int(.6 * SR), .03, .12) * .10)), .9)
    for i in range(7): keep(f'step_{i}', shelf(step_(1, rng.uniform(.88, 1.1))[:, None], 120, .7, 1500, .3)[:, 0], .6 * rng.uniform(.8, 1))
    for i in range(3): keep(f'jump_{i}', add((0, whoosh(.38, 300, 1500, .5)), (0, clink(.4, .5, 1300, 9)), (0, step_(.5))), .55)
    for i in range(2): keep(f'leap_{i}', add((0, whoosh(.95, 200, 1100, .9)), (0, whoosh(.4, 500, 2600, .4)), (.03, clink(.6, .5, 1300, 12))), .7)
    for i in range(2): keep(f'catch_{i}', add((0, drum(1, 46, .9, .9)), (0, clink(.8, .9, 1000, 18)), (.02, band(noise(.3), 300, 1500) * env(int(.3 * SR), .003, .05) * .5)), .9)
    for i in range(3): keep(f'land_{i}', add((0, drum(1, 50, .6, 1.)), (0, band(noise(.5), 700, 4500) * env(int(.5 * SR), .012, .09) * .35), (.02, clink(.5, .4, 1200, 10))), .8)
    for i in range(2): keep(f'fall_{i}', add((0, drum(1, 55, .5, 1.)), (0, clink(.7, 1., 900, 20)), (.12, clink(.6, .6, 1100, 12)), (0, band(noise(.6), 500, 3500) * env(int(.6 * SR), .02, .14) * .4)), .85)
    for i in range(2): keep(f'thrown_{i}', add((0, whoosh(.6, 250, 1600, .8)), (.05, clink(.6, .7, 1200, 14))), .7)
    for i in range(4): keep(f'thump_{i}', add((0, drum(1, 52, .5, 1.)), (0, hoof(.8)), (.03, hoof(.7, .9)), (0, clink(.35, .35, 1400, 8))), .8)
    for i in range(3): keep(f'spring_{i}', add((0, whoosh(.55, 200, 900, .6)), (0, hoof(.7)), (.04, hoof(.7, .9))), .6)
    # voices of the deer: a snort, a short bark, the long call of the stag
    for i in range(4):
        s = rng.uniform(.28, .42); n = noise(s); t = np.linspace(0, 1, len(n)); keep(f'snort_{i}', (band(n, 500, 1400) + band(n, 1800, 4200) * .6) * np.sin(np.pi * t ** .5) ** 2 * (1 + .6 * np.sin(2 * np.pi * rng.uniform(26, 34) * t * s)) + grunt(s, 92) * .25, .55)
    for i in range(2): keep(f'cry_{i}', add((0, grunt(1.15, rng.uniform(128, 146))), (.02, grunt(1.0, 262) * .22), (0, band(noise(1.1), 700, 1800) * env(int(1.1 * SR), .15, .5) * .10)), .7)
    keep('bell', add((0, grunt(1.9, 118)), (0, grunt(1.9, 236) * .35), (.5, grunt(1.3, 354) * .14)), .75)                              # the call when it gives in
    keep('wind', endless(wind(9.), 7.), .5); n = band(noise(7.), 350, 2400) * (.75 + .25 * np.interp(t_(7.), np.linspace(0, 7, 15), rng.uniform(0, 1, 15))); keep('rush', endless(n, 5.5), .6)
    for i in range(6):                                                                    # small birds
        o = []; at = 0.
        for _ in range(rng.integers(2, 6)):
            s = rng.uniform(.05, .13); t = t_(s); f = rng.uniform(2600, 4300); g = f * rng.uniform(.8, 1.3); o.append((at, np.sin(2 * np.pi * np.cumsum(np.linspace(f, g, len(t)) * (1 + .02 * np.sin(2 * np.pi * 40 * t))) / SR) * np.sin(np.pi * t / s) ** 1.5)); at += s + rng.uniform(.03, .16)
        keep(f'bird_{i}', add(*o), .28)
    B = .22; o = [(k * B * .5, horn(N(n), B * L, .8)) for k, n, L in ((0, 'D4', .9), (1, 'F#4', .9), (2, 'A4', .9), (3, 'D5', 5.))] + [(B * 1.5, horn(N(n), B * 5, .35)) for n in ('D3', 'A3', 'F#4', 'A4')] + [(B * 1.5, drum(.9, 48, 1.4, .6))]; keep('won', add(*o), .8)
    print('effects', len(os.listdir(OUT)))


N = lambda name: 440 * 2 ** ((dict(C=-9, D=-7, E=-5, F=-4, G=-2, A=0, B=2)[name[0]] + (name[1] == '#') - (name[1] == 'b')) / 12 + int(name[-1]) - 4)
BEAT = 21400 / SR; LONG = 32 * BEAT


def layer(name, fill, room=2.2, eq=(105, .55, 1500, .7), level=.7):
    m = Mix(LONG + 4.5); fill(m); y = shelf(m.done(room, 1.), *eq); n = int(LONG * SR); o = y[:n].copy(); tail = y[n:]; o[:len(tail)] += tail[:n]; o = np.tanh(o * .9); o = o / np.abs(o).max() * level
    save(f'/tmp/{name}.wav', o); subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', f'/tmp/{name}.wav', '-c:a', 'libvorbis', '-q:a', '5', f'{OUT}/music_{name}.ogg'], check=True); print(name, 'rms', np.sqrt((o ** 2).mean()).round(3), 'length', len(o))


def music():
    b = lambda bar, beat=0.: (bar * 4 + beat) * BEAT
    # the way home: major, broad
    good = [('D2', 'F#3 A3 D4', 'D4 F#4 A4 F#4 D4 F#4 A4 F#4'), ('C#2', 'E3 A3 C#4', 'C#4 E4 A4 E4 C#4 E4 A4 E4'), ('B1', 'F#3 B3 D4', 'B3 D4 F#4 D4 B3 D4 F#4 D4'), ('G1', 'G3 B3 D4', 'B3 D4 G4 D4 B3 D4 G4 D4'),
            ('F#1', 'F#3 A3 D4', 'A3 D4 F#4 D4 A3 D4 F#4 D4'), ('G1', 'G3 B3 D4', 'B3 D4 G4 D4 B3 E4 G4 E4'), ('A1', 'E3 A3 C#4', 'C#4 E4 A4 E4 C#4 E4 A4 E4'), ('A1', 'E3 G3 C#4', 'C#4 E4 G4 E4 C#4 E4 A4 E4')]
    tune = [(0, 0, 'A4', 2.9), (0, 3, 'D5', .95), (1, 0, 'C#5', 1.9), (1, 2, 'E5', 1.9), (2, 0, 'D5', 2.9), (2, 3, 'B4', .95), (3, 0, 'B4', 1.9), (3, 2, 'A4', .95), (3, 3, 'G4', .95),
            (4, 0, 'F#4', 1.9), (4, 2, 'A4', 1.9), (5, 0, 'B4', 2.9), (5, 3, 'D5', .95), (6, 0, 'E5', 3.5), (7, 0, 'C#5', 1.9), (7, 2, 'E5', 1.8)]
    dark = [('D2', 'D3 D3 A3 D3 F3 D3 A3 D3'), ('D2', 'D3 D3 A3 D3 F3 D3 G3 F3'), ('Bb1', 'D3 D3 Bb3 D3 F3 D3 Bb3 D3'), ('Bb1', 'D3 D3 Bb3 D3 F3 E3 F3 D3'), ('G1', 'D3 D3 G3 D3 Bb3 D3 G3 D3'), ('G1', 'D3 D3 G3 D3 Bb3 A3 G3 D3'), ('A1', 'E3 E3 A3 E3 C#4 E3 A3 E3'), ('A1', 'E3 E3 A3 E3 C#4 A3 G3 E3')]
    def strings(m, bar, names, k, hard, pan, up=0):
        for i, n in enumerate(names.split()): n = n[:-1] + str(int(n[-1]) + up); m.put(bow(N(n), BEAT * .36, 1, hard + (.18 if i % 4 == 0 else 0)), b(bar, i * .5) + rng.uniform(0, .008), k * (1.25 if i % 4 == 0 else .9), pan, .22)
    def f_chase(m):
        for i, (low, r) in enumerate(dark): strings(m, i, r, .20, .62, -.25); strings(m, i, r, .09, .8, .35, 1); m.put(bow(N(low), BEAT * 3.85, 1, .32), b(i), .34, 0, .2); m.put(bow(N(low) * 2, BEAT * 3.85, 1, .3), b(i), .18, .1, .2)
    def f_beat(m):
        for i in range(8):
            for q, k in ((0, 1.), (1.5, .55), (2, .8), (3, .7), (3.5, .6)) + (((2.5, .5), (3.25, .5), (3.75, .6)) if i % 4 == 3 else ()): m.put(drum(1, 62, .7, .35), b(i, q), .6 * k, 0, .25)
            for q in range(8): m.put(band(noise(.09), 3000, 9000) * env(int(.09 * SR), .002, .018), b(i, q * .5), .10 if q % 2 else .05, .4, .2)
    def f_fight(m):
        for i in range(8):
            for q in range(16): m.put(bow(N(('D2', 'D2', 'Eb2', 'D2', 'F2', 'D2', 'Eb2', 'C#2')[i]), BEAT * .2, 1, .75), b(i, q * .25), .16 * (1.4 if q % 4 == 0 else 1), -.2, .2); m.put(bow(N(('D3', 'D3', 'Eb3', 'D3', 'F3', 'D3', 'Eb3', 'C#3')[i]), BEAT * .2, 1, .85), b(i, q * .25), .10 * (1.4 if q % 6 == 0 else 1), .3, .2)
            for q, k in ((0, 1.), (.75, .7), (1.5, .8), (2.5, .7), (3, .9), (3.5, .6)): m.put(drum(1, 52, .8, .5), b(i, q), .7 * k, 0, .25)
            if i % 2 == 1: m.put(horn(N(('A3', 'Bb3', 'C4', 'C#4')[i // 2]), BEAT * 1.8), b(i, 2), .22, .1, .5)
    def f_ride(m):
        for i, (low, ch, r) in enumerate(good):
            strings(m, i, r, .13, .68, .25); m.put(bow(N(low), BEAT * 3.9, 1, .35), b(i), .34, 0, .2); m.put(bow(N(low) * 2, BEAT * 3.9, 1, .35), b(i), .22, .1, .2)
            for n in ch.split(): m.put(bow(N(n), BEAT * 3.9, 1, .22, 4), b(i), .085, -.3, .35)
    def f_horn(m):
        for bar, q, n, L in tune: m.put(horn(N(n), BEAT * L), b(bar, q), .30, -.12, .45); m.put(horn(N(n) / 2, BEAT * L), b(bar, q), .15, -.3, .4)
        for i, (_, ch, _) in enumerate(good):
            for n in ch.split(): m.put(horn(N(n), BEAT * 3.7), b(i), .05, .3, .4)
    def f_gallop(m):
        for i in range(8):
            for q in range(4):
                for o, k in ((0, 1.), (.5, .42), (.75, .55)): m.put(drum(1, 60 if q % 2 == 0 else 74, .6, .4), b(i, q + o), .5 * k * (1.2 if q == 0 else .85), 0, .22)
            if i % 4 == 3:
                for q in range(8): m.put(drum(1, 80 + 4 * q, .4, .6), b(i, 2 + q * .25), .16 + .04 * q, .2, .3)
    def f_calm(m):
        for i, ch in enumerate(('D3 A3 E4', 'D3 A3 F#4', 'B2 F#3 D4', 'G2 D3 B3', 'D3 A3 E4', 'G2 D3 A3', 'A2 E3 B3', 'A2 E3 C#4')): m.put(pad([N(n) for n in ch.split()], BEAT * 5.2, 1, .9), b(i) + .001, .30, -.1 + .05 * (i % 3), .5)
        for bar, q, n in ((0, 1, 'A5'), (0, 2.5, 'E5'), (1, 1, 'F#5'), (2, 1.5, 'D5'), (2, 3, 'F#5'), (3, 1, 'B4'), (4, 1, 'A5'), (4, 2.5, 'B5'), (5, 1, 'A5'), (6, 1.5, 'E5'), (7, 1, 'C#5'), (7, 2.5, 'E5')):
            t = t_(2.6); f = N(n); pl = (np.sin(2 * np.pi * f * t) + .4 * np.sin(4 * np.pi * f * t) * np.exp(-t / .3) + .15 * np.sin(6 * np.pi * f * t) * np.exp(-t / .12)) * np.exp(-t / .8) * np.minimum(t / .004, 1); m.put(pl, b(bar, q), .10, .25, .8)
    for name, f, r, l in (('chase', f_chase, 2.0, .62), ('beat', f_beat, 1.8, .7), ('fight', f_fight, 2.0, .7), ('ride', f_ride, 2.2, .62), ('horn', f_horn, 2.6, .62), ('gallop', f_gallop, 1.8, .66), ('calm', f_calm, 3.2, .5)):
        if len(sys.argv) < 3 or name in sys.argv[2:]: layer(name, f, r, level=l)


if __name__ == '__main__':
    if len(sys.argv) < 2 or 'fx' in sys.argv: effects()
    if len(sys.argv) < 2 or 'music' in sys.argv: music()
