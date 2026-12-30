"""The mountain: music for climbing it, for the night on its back, for the shaking and for the sunrise, and what is heard up there.   python high_sounds.py [fx] [music] [names...]"""
import subprocess, sys
import numpy as np
import tones, game_sounds as S
from tones import *
from game_sounds import keep, add, N, BEAT, OUT
from wild_sounds import soft, curve, voice, far

rng = np.random.default_rng(21); tones.rng = rng
BAR = 4 * BEAT
two = lambda y: [(y, -.5), (np.roll(y, 311), .5)]


# ---- instruments: whole sections instead of one player
def many(f, s, n=8, spread=.0035, vib=.0032, rate=5.3):
    """n players with a saw each, none quite in tune or in time; left and right hear different ones"""
    t = t_(s); o = np.zeros((2, len(t))); f = np.broadcast_to(f, t.shape)
    for i in range(n):
        d = rng.normal() * spread; v = rate * rng.uniform(.88, 1.12); ph = np.cumsum(f * (1 + d) * (1 + vib * np.sin(2 * np.pi * v * t + rng.uniform(0, 6.3)) * np.minimum(t / .4, 1))) / SR + rng.uniform(); o[i % 2] += 2 * (ph % 1) - 1
    return o / n ** .5


def shape(s, a, r, sag=.15): t = t_(s + r); return np.sin(np.pi / 2 * np.minimum(t / a, 1)) ** 2 * np.where(t < s, 1 - sag * t / s, (1 - sag) * np.exp(-(t - s) / (r / 4.5)))


def violins(f, s, k=1., a=.09, bright=2600, n=8):
    o = many(f, s + .4, n); e = shape(s, a, .4); return np.stack([band(band(c, f * .8, None, 1), None, bright, 2) + .35 * band(c, 1800, 5200, 1) for c in o]) * e * k * .5


def singers(f, s, k=1., a=.35, vowel='a', n=8):
    forms = {'a': ((680, 1.), (1120, .62), (2700, .20)), 'o': ((420, 1.), (780, .42), (2500, .06)), 'u': ((320, 1.), (640, .20))}[vowel]
    o = many(f, s + .7, n, .0045, .0065, 5.6); e = shape(s, a, .7); air = noise(s + .7)[:o.shape[1]] * .05; return np.stack([sum(band(c + air, m * .84, m * 1.19, 1) * g for m, g in forms) + .25 * band(c, None, 400, 2) for c in o]) * e * k * .9


def horns(f, s, k=1., a=.10, bright=1500, n=6):
    o = many(f, s + .35, n, .0022, .0022, 4.9); t = t_(s + .35)[:o.shape[1]]; e = shape(s, a, .35, .08); m = np.minimum(t / (a * 2.2), 1) ** 1.5 * (.75 + .25 * np.exp(-t / .5)); return np.stack([band(c, None, 520, 2) * (1 - .55 * m) + band(c, None, bright, 2) * m for c in o]) * e * k * .55


def brasses(f, s, k=1., a=.05, n=6):
    o = many(f, s + .3, n, .0026, .0018, 5.); t = t_(s + .3)[:o.shape[1]]; e = shape(s, a, .3, .22); m = np.minimum(t / .11, 1) * np.exp(-t / 2.5); return np.stack([np.tanh(1.5 * (band(c, None, 900, 2) + m * band(c, 900, 4200, 1))) for c in o]) * e * k * .42


def harp(f, k=1., s=3.2):
    t = t_(s); o = np.zeros(len(t))
    for n in range(1, 12):
        if f * n > 11000: break
        o += np.sin(2 * np.pi * f * n * (1 + .00025 * n * n) * t + rng.uniform(0, .4)) / n ** 1.25 * abs(np.sin(np.pi * n * .19)) ** .6 * np.exp(-t / (1.5 * (220 / f) ** .45 / (1 + .42 * (n - 1))))
    return (o + band(noise(s)[:len(t)], 900, 4000) * np.exp(-t / .005) * .10) * np.minimum(t / .0025, 1) * k


def glass(f, k=1., s=3.): t = t_(s); return (np.sin(2 * np.pi * f * t) * np.exp(-t / .95) + .34 * np.sin(2 * np.pi * 4.02 * f * t) * np.exp(-t / .20) + .10 * np.sin(2 * np.pi * 9.1 * f * t) * np.exp(-t / .05)) * np.minimum(t / .002, 1) * k


def kettle(f, k=1., s=2.4):
    t = t_(s); g = f * (1 + .07 * np.exp(-t / .03)); ph = 2 * np.pi * np.cumsum(g) / SR; return (np.sin(ph) * np.exp(-t / .75) + .55 * np.sin(1.504 * ph) * np.exp(-t / .5) + .30 * np.sin(1.99 * ph) * np.exp(-t / .4) + .18 * np.sin(2.44 * ph) * np.exp(-t / .25) + band(noise(s)[:len(t)], 90, 900) * np.exp(-t / .022) * 1.1) * np.minimum(t / .002, 1) * k


def crash(k=1., s=4.2): t = t_(s); n = noise(s)[:len(t)]; return (band(n, 2200, 7500) * np.exp(-t / 1.1) + band(n, 5500, 11500) * np.exp(-t / .45) * .6 + sum(np.sin(2 * np.pi * f * t + f) * np.exp(-t / .7) for f in (3170, 4210, 5630, 7090)) * .03) * np.minimum(t / .004, 1) * k


def swelling(s, k=1.): t = t_(s); n = noise(s)[:len(t)]; u = t / s; return (band(n, 1800, 6500) * u ** 3.2 + band(n, 5000, 10500) * u ** 5 * .7) * np.minimum((s - t) / .03, 1) * k * .75


def big(k=1., f=41, s=1.9): t = t_(s); g = f * (1 + 1.1 * np.exp(-t / .03)); return (np.sin(2 * np.pi * np.cumsum(g) / SR) * np.exp(-t / .5) + band(noise(s)[:len(t)], 60, 420) * np.exp(-t / .05) * 1.2 + band(noise(s)[:len(t)], 700, 3000) * np.exp(-t / .012) * .25) * np.minimum(t / .003, 1) * k


# ---- laying it out
class Score(Mix):
    def two(s, y, at, k=1., send=.35, wide=.75): s.put(y[0], at, k * .72, -wide, send); s.put(y[1], at, k * .72, wide, send)


def lay(name, fill, bars, room=3., eq=(95, .6, 2200, .55), level=.7, loop=True, wave=False):
    long = bars * BAR; m = Score(long + (6. if loop else 3.5)); fill(m); y = shelf(m.done(room, 1.), *eq); n = int(round(long * SR))
    if loop: o = y[:n].copy(); tail = y[n:n * 2]; o[:len(tail)] += tail
    else: o = y; u = np.arange(len(o)) / SR - long; o *= np.exp(-np.maximum(u, 0) / .42)[:, None]; o[-SR // 2:] *= np.linspace(1, 0, SR // 2)[:, None]
    o = np.tanh(o * .9); o = o / np.abs(o).max() * level; save(f'/tmp/{name}.wav', o)
    subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', f'/tmp/{name}.wav', '-c:a', 'libvorbis', '-q:a', '5', f'{OUT}/music_{name}.ogg'], check=True); print(name, 'rms', np.sqrt((o ** 2).mean()).round(3), 'seconds', round(len(o) / SR, 3))


b = lambda bar, beat=0.: (bar * 4 + beat) * BEAT
GOOD = [('D2', 'D3 F#3 A3 D4'), ('C#2', 'C#3 E3 A3 C#4'), ('B1', 'B2 F#3 B3 D4'), ('G1', 'G2 G3 B3 D4'), ('F#1', 'F#2 A3 D4 F#4'), ('G1', 'G2 G3 B3 E4'), ('A1', 'A2 E3 A3 C#4'), ('A1', 'A2 G3 C#4 E4')]
TUNE = [(0, 0, 'A4', 2.9), (0, 3, 'D5', .95), (1, 0, 'C#5', 1.9), (1, 2, 'E5', 1.9), (2, 0, 'D5', 2.9), (2, 3, 'B4', .95), (3, 0, 'B4', 1.9), (3, 2, 'A4', .95), (3, 3, 'G4', .95),
        (4, 0, 'F#4', 1.9), (4, 2, 'A4', 1.9), (5, 0, 'B4', 2.9), (5, 3, 'D5', .95), (6, 0, 'E5', 3.6), (7, 0, 'C#5', 1.9), (7, 2, 'E5', 1.9)]
OVER = [(8, 0, 'F#5', 2.9), (8, 3, 'E5', .95), (9, 0, 'E5', 1.9), (9, 2, 'C#5', 1.9), (10, 0, 'D5', 1.9), (10, 2, 'F#5', 1.9), (11, 0, 'G5', 2.9), (11, 3, 'F#5', .95),
        (12, 0, 'F#5', 1.9), (12, 2, 'D5', 1.9), (13, 0, 'B4', .95), (13, 1, 'D5', .95), (13, 2, 'G5', 1.9), (14, 0, 'E5', 1.9), (14, 2, 'A5', 1.9), (15, 0, 'A5', 1.9), (15, 2, 'G5', .95), (15, 3, 'E5', .95)]
DEEP = [(0, 0, 'D4', 1.9), (0, 2, 'A4', 1.9), (1, 0, 'G4', .95), (1, 1, 'F#4', .95), (1, 2, 'E4', 1.9), (2, 0, 'F#4', 2.9), (2, 3, 'D4', .95), (3, 0, 'B3', 3.6), (4, 0, 'D4', 1.9), (4, 2, 'F#4', 1.9), (5, 0, 'B4', 2.9), (5, 3, 'A4', .95), (6, 0, 'E4', 1.9), (6, 2, 'A4', 1.9), (7, 0, 'C#4', 3.6)]


def dawn(m):
    """the tune of the deer, now for everybody: once broad, once with all there is"""
    for r in range(2):
        for i, (low, ch) in enumerate(GOOD):
            c = ch.split(); at = r * 8 + i
            m.two(violins(N(low), BEAT * 3.95, 1., .06, 900), b(at), .62, .2, .3); m.two(violins(N(low) * 2, BEAT * 3.95, 1., .06, 1300), b(at), .40, .25, .4)
            for n in c: m.two(singers(N(n), BEAT * 3.9, 1., .25), b(at), .10 + .035 * r, .6); m.two(violins(N(n), BEAT * 3.95, 1., .10, 1900), b(at), .085, .4)
            arp = [c[1], c[2], c[3], c[2]] * 2; up = 12 if r else 0
            for q in range(8 if r == 0 else 16): f = N(arp[q % 8]) * (2 if q % 4 == 3 or r else 1); m.put(harp(f, 1., 1.8), b(at, q * (.5 if r == 0 else .25)), .055 if r else .085, .55 - .3 * (q % 2), .5)
            m.put(kettle(N(low) * (2 if N(low) < 58 else 1), 1.), b(at), .62 + .2 * r, .15, .35)
            if i % 2 == 1: m.put(kettle(N(low) * (2 if N(low) < 58 else 1), 1.), b(at, 3), .34, .15, .35); m.put(kettle(N(low) * (2 if N(low) < 58 else 1), 1.), b(at, 3.5), .42, .15, .35)
            if r:
                for q, k in ((0, 1.), (1.5, .5), (2, .8), (3, .55), (3.5, .6)): m.put(big(1.), b(at, q), .50 * k, 0, .3)
    for bar, q, n, L in TUNE:
        f = N(n); m.two(violins(f, BEAT * L, 1., .07, 3400, 10), b(bar, q), .40, .4); m.two(violins(f * 2, BEAT * L, 1., .09, 4200, 8), b(bar, q), .15, .5, .5); m.two(horns(f / 2, BEAT * L, 1.), b(bar, q), .34, .4, .3); m.two(violins(f / 2, BEAT * L, 1., .07, 2200), b(bar, q), .22, .4)
    for bar, q, n, L in OVER:
        f = N(n); m.two(violins(f, BEAT * L, 1., .05, 4000, 10), b(bar, q), .44, .4); m.two(violins(f * 2, BEAT * L, 1., .07, 5000, 8), b(bar, q), .15, .5, .5); m.two(brasses(f / 2, BEAT * L, 1.), b(bar, q), .30, .35, .25); m.two(horns(f / 2, BEAT * L, 1.), b(bar, q), .30, .4, .5); m.two(singers(f, BEAT * L, 1., .12), b(bar, q), .15, .6)
    for bar, q, n, L in DEEP: m.two(horns(N(n) / 2, BEAT * L, 1.), b(bar + 8, q), .26, .4, .6); m.two(brasses(N(n) / 4, BEAT * L, 1.), b(bar + 8, q), .22, .3, .2)
    for bar, n, L in ((0, 'F#4', 3.8), (1, 'E4', 3.8), (2, 'F#4', 3.8), (3, 'D4', 3.8), (4, 'D4', 3.8), (5, 'G4', 3.8), (6, 'A4', 3.8), (7, 'G4', 3.8)): m.two(horns(N(n), BEAT * L, 1., .3, 1200), b(bar), .16, .5, .5)
    m.put(crash(1.), b(0), .30, .2, .4); m.put(crash(1.), b(8), .38, -.2, .4); m.put(crash(.8), b(12), .22, .3, .4)
    for at, L in ((7, 1.), (3, .5), (15, 1.)): m.put(swelling(BAR * L), b(at + 1 - L), .20, 0, .4)
    for q in range(16): m.put(kettle(N('A2'), 1., 1.2), b(7, q * .25), .10 + .022 * q, .15, .3); m.put(kettle(N('A2'), 1., 1.2), b(15, q * .25), .10 + .018 * q, .15, .3)


def swell(m):
    """five bars from the first grey to the first ray"""
    for i, (low, ch, k) in enumerate((('D1', 'D3 G3 Bb3 E4', .35), ('D1', 'D3 G3 Bb3 E4', .5), ('A1', 'D3 E3 A3 D4', .65), ('A1', 'D3 E3 A3 D4 F#4', .85), ('A1', 'C#3 E3 G3 C#4 E4', 1.))):
        m.two(violins(N(low) * 2, BAR, 1., .25, 700), b(i), .55 * k, .3, .3); m.two(violins(N(low) * 2, BAR, 1., .25, 900), b(i), .25 * k, .3, .5)
        for n in ch.split():
            m.two(singers(N(n), BAR, 1., .7, 'o' if i < 3 else 'a'), b(i), .12 * k, .7); tr = violins(N(n) * 2, BAR, 1., .3, 2600); t = np.arange(tr.shape[1]) / SR; m.two(tr * (.62 + .38 * np.sin(2 * np.pi * 11.5 * t)), b(i), .085 * k, .5)
    for bar, q, n, L in ((0, 1, 'A3', 2.9), (1, 0, 'D4', 3.6), (2, 0, 'C#4', 1.9), (2, 2, 'E4', 1.9), (3, 0, 'F#4', 3.8), (4, 0, 'G4', 3.8)): m.two(horns(N(n), BEAT * L, 1., .16, 1300), b(bar, q), .34, .5, .3)
    for q, n in enumerate('A4 B4 C#5 D5 E5 F#5 G5 G#5'.split()): m.two(violins(N(n), BEAT * .5, 1., .03, 4200), b(4, q * .5), .16 + .035 * q, .4, .4); m.two(violins(N(n) / 2, BEAT * .5, 1., .03, 3000), b(4, q * .5), .12 + .03 * q, .4, .4)
    for q in range(48): m.put(kettle(N('A2'), 1., 1.), b(3, q / 48 * 8), .035 + .0075 * q, .1, .3)
    m.put(swelling(BAR * 1.6), b(3.4), .34, 0, .4)
    for k, f in enumerate(('D5', 'A5', 'D6')): m.put(glass(N(f), 1.), b(0, k * 1.), .05, .4 - .3 * k, .9)


def night(m):
    """stars, and a hint of the tune"""
    path = [('D2', 'D3 A3 D4 E4 F#4 A4 E4 D4', 'D3 F#3 A3 E4'), ('D2', 'D3 B3 D4 F#4 G4 B4 F#4 D4', 'D3 G3 B3 F#4'), ('B1', 'B2 F#3 A3 D4 F#4 A4 D4 A3', 'B2 F#3 A3 D4'), ('E2', 'E3 B3 D4 F#4 G4 B4 F#4 D4', 'E3 G3 B3 F#4'),
            ('F#1', 'F#2 A3 D4 E4 F#4 A4 E4 D4', 'F#2 A3 D4 E4'), ('G1', 'G2 B3 D4 F#4 A4 B4 A4 F#4', 'G2 B3 D4 F#4'), ('A1', 'A2 E3 A3 D4 E4 A4 E4 D4', 'A2 E3 A3 D4'), ('A1', 'A2 E3 A3 C#4 E4 A4 E4 C#4', 'A2 E3 A3 C#4')]
    for i, (low, a, ch) in enumerate(path):
        m.two(violins(N(low) * (2 if N(low) < 60 else 1), BEAT * 7.8, 1., .9, 600), b(i * 2), .20, .4, .3)
        for n in ch.split(): m.two(singers(N(n), BEAT * 7.7, 1., 1.3, 'u'), b(i * 2), .15, .8); m.two(violins(N(n) * 2, BEAT * 7.8, 1., 1.4, 1500), b(i * 2), .045, .7)
        for q, n in enumerate(a.split()): m.put(harp(N(n), 1.), b(i * 2, q) + rng.uniform(0, .015), .21 * (1.15 if q == 0 else rng.uniform(.75, 1.)), -.4 + .1 * q, .7)
    for bar, q, n, k in ((0, 1, 'A5', 1.), (1, 2, 'D6', .8), (2, 1, 'C#6', .9), (3, 0, 'E6', .8), (4, 1, 'D6', 1.), (5, 2, 'B5', .7), (6, 1, 'B5', .9), (7, 0, 'A5', .7), (7, 2, 'G5', .6), (8, 1, 'F#5', .9), (9, 1, 'A5', .8), (10, 1, 'B5', 1.), (11, 2, 'D6', .8), (12, 1, 'E6', 1.), (14, 1, 'C#6', .8), (15, 1, 'E6', .6)): m.put(glass(N(n), 1., 3.6), b(bar, q), .115 * k, .35, 1.)


def climb(m):
    """hand over hand: something keeps pulsing below"""
    path = [('D2', 'D3 A3 D4 A3 F4 D4 A3 D4'), ('C2', 'C3 A3 D4 A3 F4 D4 A3 D4'), ('Bb1', 'Bb2 F3 D4 F3 F4 D4 F3 D4'), ('Bb1', 'Bb2 F3 D4 F3 G4 D4 F3 D4'), ('G1', 'G2 D3 Bb3 D3 D4 Bb3 D3 Bb3'), ('G1', 'F3 D3 Bb3 D3 D4 Bb3 D3 Bb3'), ('A1', 'A2 E3 D4 E3 E4 D4 E3 D4'), ('A1', 'A2 E3 C#4 E3 E4 C#4 G3 C#4')]
    for i, (low, a) in enumerate(path):
        m.two(violins(N(low) * (2 if N(low) < 58 else 1), BEAT * 3.95, 1., .12, 800), b(i), .34, .25, .3)
        for q, n in enumerate(a.split()): hit = q in (0, 3, 6); m.put(bow(N(n), BEAT * .30, 1, .55 if hit else .35), b(i, q * .5) + rng.uniform(0, .008), .23 if hit else .13, -.25 + .5 * (q % 2), .35); m.put(harp(N(n) * 2, 1., 1.2), b(i, q * .5), .055 if hit else .03, .4, .5)
        for q, k in ((0, 1.), (1.5, .6), (3, .75)): m.put(big(1., 55), b(i, q), .42 * k, 0, .4)
        for q in range(8): m.put(band(noise(.05), 2600, 8200) * env(int(.05 * SR), .001, .010), b(i, q * .5), .07 if q in (0, 3, 6) else .03, .3, .3)


def high(m):
    """one step higher with every bar"""
    for i, (n, ch) in enumerate(zip('D4 E4 F4 G4 A4 Bb4 C#5 E5'.split(), ('D3 A3 D4', 'C3 A3 D4', 'Bb2 F3 D4', 'Bb2 G3 D4', 'G2 D3 Bb3', 'G2 D3 G3', 'A2 E3 A3', 'A2 G3 C#4'))):
        m.two(horns(N(n), BEAT * 3.8, 1., .14), b(i), .30 + .015 * i, .5, .3); m.two(violins(N(n), BEAT * 3.9, 1., .2, 2600), b(i), .24 + .015 * i, .5); m.two(violins(N(n) * 2, BEAT * 3.9, 1., .25, 3600), b(i), .10 + .008 * i, .6, .5)
        for c in ch.split(): m.two(singers(N(c), BEAT * 3.9, 1., .3, 'o'), b(i), .13 + .008 * i, .6)
        for q in range(16): m.two(violins(N(ch.split()[q % 3]) * 2, BEAT * .2, 1., .02, 3000, 4), b(i, q * .25), .055 * (1.5 if q % 6 == 0 else 1.), .4, .6)


def crown(m):
    """it wants him off"""
    low = ['D2', 'D2', 'Bb1', 'Bb1', 'G1', 'G1', 'A1', 'A1']; run = {'D2': 'D4 E4 F4 A4', 'Bb1': 'D4 F4 Bb4 F4', 'G1': 'D4 G4 Bb4 G4', 'A1': 'C#4 E4 G4 A4'}; ch = {'D2': 'D3 F3 A3 D4', 'Bb1': 'D3 F3 Bb3 D4', 'G1': 'D3 G3 Bb3 D4', 'A1': 'C#3 E3 G3 A3'}
    for i, l in enumerate(low):
        for q in range(16): m.two(violins(N(run[l].split()[q % 4]), BEAT * .21, 1., .015, 3600, 6), b(i, q * .25), .15 * (1.45 if q in (0, 3, 6, 10, 12) else .8), .3, .5)
        for q in range(8): m.put(bow(N(l), BEAT * .4, 1, .75), b(i, q * .5), .26 * (1.3 if q in (0, 3, 6) else .8), 0, .2)
        for q, k in ((0, 1.), (.75, .55), (1.5, .85), (2.25, .5), (3, .9), (3.5, .6), (3.75, .5)): m.put(big(1., 55), b(i, q), .55 * k, 0, .3); m.put(drum(1, 96, .4, .8), b(i, q), .15 * k, .3, .3)
        for q, L, k in ((0, 1.3, 1.), (1.5, 1.3, .8), (3, .9, .9)):
            for n in ch[l].split(): m.two(brasses(N(n), BEAT * L, 1.), b(i, q), .125 * k, .4, .5); m.two(singers(N(n) * 2, BEAT * L, 1., .06), b(i, q), .085 * k, .5)
        m.two(brasses(N(l), BEAT * 3.6, 1.), b(i), .26, .3, .3)
    for bar, q, n, L in ((0, 0, 'D4', 1.9), (0, 2, 'A4', 1.9), (1, 0, 'G4', .95), (1, 1, 'F4', .95), (1, 2, 'E4', 1.9), (2, 0, 'F4', 2.9), (2, 3, 'D4', .95), (3, 0, 'Bb3', 3.6), (4, 0, 'D4', 1.9), (4, 2, 'G4', 1.9), (5, 0, 'Bb4', 2.9), (5, 3, 'A4', .95), (6, 0, 'E4', 1.9), (6, 2, 'A4', 1.9), (7, 0, 'C#5', 3.6)): m.two(horns(N(n), BEAT * L, 1., .06, 2000), b(bar, q), .36, .4, .3); m.two(brasses(N(n) / 2, BEAT * L, 1.), b(bar, q), .18, .4, .5)


def fx():
    ring = lambda y, w=1.: (lambda n: np.r_[y[:n] * np.linspace(0, 1, n) + y[-n:] * np.linspace(1, 0, n), y[n:-n]])(int(w * SR))                                 # ends where it begins
    s = 11.; t = t_(s); n = noise(s)[:len(t)]; slow = lambda k, a=.3: soft(np.interp(t, np.arange(0, s + k, k), rng.uniform(a, 1., len(np.arange(0, s + k, k)))), .2); w = band(n, 90, 420) * .9 * slow(.9) + band(n, 420, 1300) * .30 * slow(.6, .1)
    for f in (610, 890): w += band(n, f * .985, f * 1.015, 2) * 1.6 * slow(1.3, .0) ** 2                                                                         # it whistles round the edges
    keep('gale', ring(w, 1.5), .55)
    s = 7.; t = t_(s); o = np.zeros(len(t))
    for f, r, g, a in ((4180, 2.6, 1., .0), (4630, 2.1, .7, .3), (3890, 3.1, .5, .6)): pulse = np.clip(np.sin(2 * np.pi * (28 + 4 * a) * t), 0, 1) ** 2 * (np.sin(2 * np.pi * r * t / 2 + 6 * a) > .15); o += np.sin(2 * np.pi * f * t) * soft(pulse.astype(float), .004) * g * (.7 + .3 * np.sin(2 * np.pi * t / s * 2 + a * 5))
    keep('crickets', ring(o + band(noise(s)[:len(t)], 3000, 6000) * .05, .5), .16)
    for i, k in enumerate((1., .9)):
        def hoot(L, f, g): u = t_(L); return np.sin(2 * np.pi * np.cumsum(f * (1 + .035 * np.sin(np.pi * u / L))) / SR) * np.sin(np.pi * u / L) ** .8 * g + band(noise(L)[:len(u)], f * .8, f * 1.3) * np.sin(np.pi * u / L) * .10 * g
        keep(f'owl_{i}', far(add((0, hoot(.34, 392 * k, .7)), (.62, hoot(.16, 385 * k, .5)), (.86, hoot(.62, 372 * k, 1.))), 2.8, .9), .45)
    for i in range(4):                                                                 # a hand finds a hold: grit under leather, a plate on stone
        L = .34; u = t_(L); keep(f'grip_{i}', add((0, band(noise(L)[:len(u)], 700, 3800) * np.exp(-u / .045) * np.minimum(u / .01, 1)), (.012, band(noise(L)[:len(u)], 180, 520) * np.exp(-u / .03) * 1.5), (.02, clink(.25, .22, 1700 * rng.uniform(.8, 1.3), 5))), .42)
    for i in range(3):                                                                 # small stones on their way down
        L = 1.7; parts = [(rng.uniform(0, 1.) ** 1.3 * 1.3, (np.sin(2 * np.pi * rng.uniform(900, 2600) * t_(.05)) * np.exp(-t_(.05) / .007) + band(noise(.05), 900, 5200) * np.exp(-t_(.05) / .006)) * rng.uniform(.2, 1.)) for _ in range(26)]; keep(f'gravel_{i}', far(add((0, band(noise(L), 1200, 5200) * np.exp(-t_(L) / .35) * .35), *parts), 1.6, .3), .5)
    for i in range(2):                                                                 # its foot comes down, heard from its back: far below, and then through the rock
        L = 4.2; u = t_(L); f = 31 + 26 * np.exp(-u / .10)
        keep(f'tread_{i}', far(add((0, np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-u / .85) * np.minimum(u / .02, 1) * 1.3), (.02, band(noise(L)[:len(u)], 40, 190) * np.exp(-u / .7) * 1.6), (.10, band(noise(L)[:len(u)], 190, 900) * np.exp(-u / .22) * .35), *[(rng.uniform(.15, 1.6), band(noise(.12), 500, 2600) * np.exp(-t_(.12) / .02) * rng.uniform(.05, .22)) for _ in range(16)]), 3.4, .5), .85)
    print('ready')


SCORES = {'dawn': (dawn, 16, 3.4, .74, True), 'swell': (swell, 5, 3.4, .66, False), 'night': (night, 16, 4.6, .5, True), 'climb': (climb, 8, 2.4, .62, True), 'high': (high, 8, 3.2, .58, True), 'crown': (crown, 8, 2.4, .72, True)}
if __name__ == '__main__':
    want = sys.argv[1:]
    if not want or 'fx' in want: fx()
    for n, (f, bars, room, level, loop) in SCORES.items():
        if not want or 'music' in want or n in want: tones.rng = rng = np.random.default_rng(len(n) * 7 + bars); lay(n, f, bars, room, level=level, loop=loop)
