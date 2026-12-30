"""Voices of the mammoths and of the pack, the sword, breaking trees and stones, and the music that goes with them.   python wild_sounds.py [fx] [music]"""
import sys
import numpy as np
import tones, game_sounds as S
from tones import *
from game_sounds import keep, add, layer, N, BEAT

rng = np.random.default_rng(7); tones.rng = rng


def curve(s, keys): t = np.linspace(0, 1, int(s * SR)); return np.interp(t, [k[0] for k in keys], [k[1] for k in keys])


def soft(x, w=.02): n = max(1, int(w * SR)); k = np.hanning(n + 2)[1:-1]; return np.convolve(np.r_[np.full(n, x[0]), x, np.full(n, x[-1])], k / k.sum(), 'same')[n:-n]


def throat(src, forms, q=5., steps=14):
    """a voice's source through hollows that change their size: forms = [(contour of the middle, strength), ...]"""
    n = len(src); t = np.linspace(0, 1, n); out = np.zeros(n)
    for f, g in forms:
        for i in range(steps):
            u = (i + .5) / steps; w = np.clip(1 - np.abs(t * steps - i - .5), 0, 1)
            if i == 0: w[t < u] = 1
            if i == steps - 1: w[t > u] = 1
            c = np.interp(u, np.linspace(0, 1, len(f)), f) if np.ndim(f) else f; out += band(src * w, c * (1 - .5 / q), min(c * (1 + .5 / q), 20000), 1) * g
    return out


def voice(s, pitch, forms, rough=0., rate=60., breath=.2, amp=((0, 0), (.08, 1), (.8, .8), (1, 0)), shake=.0, hard=1., q=3.):
    t = t_(s); n = len(t); f = soft(curve(s, pitch)) * (1 + shake * np.sin(2 * np.pi * 6.3 * t) + .012 * soft(rng.normal(size=n), .02) * 30 ** .5); ph = np.cumsum(f) / SR; saw = 2 * (ph % 1) - 1
    r = 1 - rough * (.5 + .5 * np.sign(np.sin(2 * np.pi * np.cumsum(rate * (1 + .25 * soft(rng.normal(size=n), .03) * 12)) / SR))) if rough else 1.
    y = throat(saw * soft(np.broadcast_to(r, (n,)), .003) + breath * noise(s)[:n], forms, q); y = np.tanh(y / (np.abs(y).max() + 1e-9) * 2.2 * hard); return y * soft(curve(s, amp), .01)


def far(y, room=2.6, wet=.8):
    m = Mix(len(y) / SR + room); m.put(y, 0, 1., 0, wet); return m.done(room, .9).mean(1)


def fx():
    # mammoths
    def brass(s, pitch, amp, rough):
        """a trunk blown like a horn: the edge of the tone breaks where it is loudest"""
        t = t_(s); n = len(t); f = soft(curve(s, pitch)) * (1 + .010 * soft(rng.normal(size=n), .012) * 24 ** .5 + .012 * np.sin(2 * np.pi * 7.1 * t)); ph = np.cumsum(f) / SR; a = soft(curve(s, amp), .012)
        saw = 2 * (ph % 1) - 1; under = np.sin(np.pi * ph) * np.clip(a * 2.2 - 1.3, 0, 1)                                   # an octave below comes in when it is blown hard
        rasp = 1 - rough * a * (.5 + .5 * np.sign(np.sin(2 * np.pi * 57 * t + 3 * soft(rng.normal(size=n), .03) * 20))); y = np.tanh((saw + .5 * under) * soft(rasp, .002) * (1.2 + 2.2 * a)); y = throat(y + .12 * noise(s)[:n], [([420, 700, 820, 640], 1.), ([1200, 1750, 1900, 1500], 1.1), ([2500, 3100, 3200, 2700], .9), (4600, .45)], 1.5); return y / np.abs(y).max() * a
    for i, (s, k) in enumerate(((2.0, 1.), (1.8, .92))):
        v = brass(s, [(0, 170 * k), (.10, 270 * k), (.26, 410 * k), (.42, 470 * k), (.60, 455 * k), (.78, 430 * k), (.92, 300 * k), (1, 210 * k)], ((0, 0), (.06, .5), (.2, 1), (.75, .9), (1, 0)), .42)
        low = voice(s, [(0, 34), (.5, 46), (1, 28)], [(110, 1.), (230, .7), (420, .3)], .3, 21, .15, ((0, 0), (.1, 1), (.8, .7), (1, 0))); keep(f'trumpet_{i}', far(add((0, v), (0, low * .45)), 2.4, .35), .72)
    v = brass(1.0, [(0, 210), (.2, 390), (.45, 510), (.7, 440), (1, 240)], ((0, 0), (.08, .7), (.25, 1), (.7, .8), (1, 0)), .48); keep('trumpet_short', far(add((0, v), (0, voice(1.0, [(0, 40), (1, 30)], [(120, 1.), (260, .6)], .3, 22, .2) * .4)), 1.8, .28), .68)
    for i in range(3): s = rng.uniform(1.1, 1.5); keep(f'rumble_{i}', voice(s, [(0, 30), (.3, rng.uniform(38, 46)), (1, 26)], [(95, 1.), (190, .9), (390, .45), (800, .14)], .55, rng.uniform(17, 23), .25, ((0, 0), (.15, 1), (.7, .8), (1, 0))), .85)
    # the pack
    for i in range(4): s = rng.uniform(.8, 1.3); keep(f'growl_{i}', voice(s, [(0, 58), (.4, rng.uniform(66, 84)), (1, 52)], [(330, 1.), ([800, 1000, 760], .8), (1900, .3), (3300, .12)], .8, rng.uniform(24, 33), .5, ((0, 0), (.12, .8), (.6, 1), (1, 0))), .6)
    for i in range(3): s = rng.uniform(.42, .58); keep(f'snarl_{i}', voice(s, [(0, 95), (.35, rng.uniform(165, 200)), (1, 88)], [([500, 900, 600], 1.), ([1300, 1900, 1400], .9), (3000, .45)], .7, rng.uniform(40, 52), .8, ((0, 0), (.10, .9), (.5, 1), (1, 0)), 0, 1.4), .75)
    for i, k in enumerate((1., .86, 1.12)):
        s = 3.0; t = t_(s); f = soft(curve(s, [(0, 215 * k), (.10, 330 * k), (.18, 455 * k), (.55, 470 * k), (.80, 430 * k), (1, 300 * k)]), .10) * (1 + .010 * np.sin(2 * np.pi * 4.6 * t) * np.clip(t - .8, 0, 1)); ph = 2 * np.pi * np.cumsum(f) / SR; v = np.sin(ph) + .55 * np.sin(2 * ph + .4) + .26 * np.sin(3 * ph) + .10 * np.sin(4 * ph) + .05 * band(noise(s), 400, 1500)
        keep(f'howl_{i}', far(v * soft(curve(s, [(0, 0), (.08, .6), (.25, 1), (.75, .8), (1, 0)]), .05), 3.4, 1.1), .62)
    for i in range(3): s = .24; a = voice(s, [(0, 480), (.3, rng.uniform(980, 1200)), (1, 520)], [([1000, 1800, 1200], 1.), (3000, .5)], .1, 60, .15, ((0, 0), (.06, 1), (.6, .7), (1, 0))); b = voice(.3, [(0, 420), (.25, rng.uniform(760, 900)), (1, 380)], [([900, 1400, 900], 1.), (2700, .4)], .1, 60, .2, ((0, 0), (.06, .8), (.5, .5), (1, 0))); keep(f'yelp_{i}', add((0, a), (.24, b * .7)), .62)
    for i in range(2): keep(f'bite_{i}', add((0, drum(1, 70, .4, 1.)), (0, clink(.5, 1.2, 1100, 16)), (.0, band(noise(.12), 900, 4200) * env(int(.12 * SR), .001, .02) * 1.4), (.03, voice(.45, [(0, 120), (.4, 190), (1, 90)], [(700, 1.), (1700, .8), (3100, .4)], .7, 46, .8) * .9)), .9)
    for i in range(3): keep(f'claw_{i}', add((0, drum(1, 62, .5, .9)), *[(.015 + .045 * j + rng.uniform(0, .02), band(noise(.16), 1100, 4800) * env(int(.16 * SR), .012, .035) * .55) for j in range(4)], (0, whoosh(.3, 300, 900, .4))), .75)
    # the sword
    ring = lambda s, k: sum(np.sin(2 * np.pi * f * t_(s) + rng.uniform(0, 6)) * np.exp(-t_(s) / d) * g for f, d, g in ((2310 * k, .30, .5), (3890 * k, .22, .4), (5470 * k, .14, .3), (7210 * k, .09, .2)))
    for i in range(4): k = rng.uniform(.9, 1.1); keep(f'slash_{i}', add((0, whoosh(.34, 500 * k, 3400 * k, 1.1)), (.05, whoosh(.24, 1800, 6500, .5)), (.10, ring(.4, k) * .06)), .55)
    for i in range(4): k = rng.uniform(.88, 1.1); keep(f'hit_{i}', add((0, drum(1.2, 74 * k, .5, 1.2)), (0, band(noise(.2), 300, 1500) * env(int(.2 * SR), .001, .030) * 1.7), (0, band(noise(.3), 2200, 7000) * env(int(.3 * SR), .001, .022) * .7), (.004, ring(.5, k) * .16), (.03, band(noise(.25), 500, 2600) * env(int(.25 * SR), .01, .05) * .5)), .95)
    n = noise(.42); t = np.linspace(0, 1, len(n)); keep('draw', add((0, (band(n, 2600, 5200) * (1 - t) + band(n, 5200, 11000) * t) * np.sin(np.pi * t ** .7) ** 1.2 * .5), (.30, ring(1.1, 1.06) * .35), (0, clink(.3, .4, 1500, 8))), .5)
    # wood, stone, the ground
    def snap(k=1.): return band(noise(.05), 500 * k, 4200 * k) * env(int(.05 * SR), .0005, .006) * 2 + np.sin(2 * np.pi * 420 * k * t_(.05)) * env(int(.05 * SR), .0005, .010)
    for i in range(3):
        s = .75; t = t_(s); r = np.cumsum(np.interp(t, [0, s], [16, 46]) * (1 + .3 * np.sin(2 * np.pi * 3.1 * t))) / SR; p = np.diff(np.floor(r), prepend=0) * rng.uniform(.5, 1.3, len(t)); creak = sum(np.convolve(p, np.exp(-t_(.04) / d) * np.sin(2 * np.pi * f * t_(.04)))[:len(t)] * g for f, d, g in ((310, .010, 1.), (690, .007, .8), (1430, .004, .5))) * env(len(t), .02, .5)
        keep(f'crack_{i}', add((0, drum(1, 58, .4, 1.3)), *[(max(0., rng.normal(.03, .03)) + .02 * j, snap(rng.uniform(.7, 1.4)) * rng.uniform(.5, 1.2)) for j in range(7)], (.05, creak * .55), (0, band(noise(.7), 1500, 6500) * env(int(.7 * SR), .06, .20) * .22)), .85)
    for i in range(3): keep(f'crash_{i}', add((0, drum(1.1, 44, .9, .8)), (0, band(noise(1.5), 1300, 7500) * env(int(1.5 * SR), .03, .34) * .55), (.02, band(noise(.8), 200, 1100) * env(int(.8 * SR), .01, .14) * .9), *[(rng.uniform(.02, .5), snap(rng.uniform(.8, 1.6)) * rng.uniform(.2, .6)) for _ in range(9)]), .85)
    for i in range(3): keep(f'smash_{i}', add((0, drum(1.1, 56, .6, 1.4)), *[(rng.uniform(0, .10) if j < 6 else rng.uniform(.12, .75), (band(noise(.07), 700, 5200) * env(int(.07 * SR), .0005, .010) * 2 + np.sin(2 * np.pi * rng.uniform(600, 1900) * t_(.07)) * env(int(.07 * SR), .0005, .008)) * rng.uniform(.25, 1.) * (1 if j < 6 else .4)) for j in range(18)]), .85)
    t = t_(2.2); f = 27 + 34 * np.exp(-t / .16); keep('boom', add((0, np.sin(2 * np.pi * np.cumsum(f) / SR) * env(len(t), .004, .60) * 1.2), (0, band(noise(2.2), 35, 260) * env(len(t), .01, .42) * 1.5), (0, band(noise(1.4), 260, 2400) * env(int(1.4 * SR), .01, .16) * .35), *[(rng.uniform(.25, 1.3), (band(noise(.06), 700, 4200) * env(int(.06 * SR), .0005, .010)) * rng.uniform(.1, .4)) for _ in range(12)]), .95)
    mountain(); print('ready')


def mountain():
    """what is heard when the ground itself moves"""
    s = 7.; t = t_(s); slow = lambda k, lo=.35: np.interp(t, np.arange(0, s + 1, k), rng.uniform(lo, 1., len(np.arange(0, s + 1, k)))); shape = curve(s, ((0, 0), (.12, .8), (.4, 1), (.75, .7), (1, 0)))
    rattle = sum((lambda i, g, f: np.r_[np.zeros(i), (np.sin(2 * np.pi * f * t_(.06)) * np.exp(-t_(.06) / .010) + band(noise(.06), 600, 4000) * np.exp(-t_(.06) / .008) * .7) * g, np.zeros(max(0, len(t) - i - len(t_(.06))))][:len(t)])(int(rng.uniform(.3, s - .3) * SR), rng.uniform(.1, 1) ** 2, rng.uniform(500, 1700)) for _ in range(130))
    keep('quake', (band(noise(s), 38, 120) * 1.5 * slow(.22) + band(noise(s), 120, 420) * .55 * slow(.13) + band(noise(s), 420, 1500) * .10 * slow(.3) + rattle * .30) * shape, .92)
    s = 3.4; t = t_(s); n = len(t); jerk = np.clip(soft(np.interp(t, np.arange(0, s + 1, .045), rng.uniform(-.5, 1., len(np.arange(0, s + 1, .045)))), .012), 0, 1); r = np.cumsum(np.interp(t, [0, s * .5, s], [34, 21, 40]) * (1 + .35 * soft(rng.normal(size=n), .06) * 40 ** .5)) / SR; tick = np.diff(np.floor(r), prepend=0); stone = sum(np.convolve(tick, np.exp(-t_(.05) / d) * np.sin(2 * np.pi * f * t_(.05)))[:n] * g for f, d, g in ((190, .013, 1.), (430, .009, .8), (980, .005, .5), (2100, .003, .25)))
    keep('grind', far((band(noise(s)[:n], 130, 900) * jerk * .8 + stone * .9 + band(noise(s)[:n], 45, 130) * 1.1) * curve(s, ((0, 0), (.08, .8), (.6, 1), (.9, .6), (1, 0))), 3., .4), .8)
    s = 6.4; t = t_(s); n = len(t); inn = np.clip(np.sin(np.pi * np.clip(t / 2.7, 0, 1)), 0, 1) ** 1.3; out = np.clip(np.sin(np.pi * np.clip((t - 3.0) / 3.4, 0, 1) ** .6), 0, 1) ** 1.2; w = noise(s)[:n]
    keep('breath', far(throat(w, [([180, 260, 420, 300, 180, 150], 1.), ([500, 760, 1100, 700, 460, 400], .45)], 1.4, 22) * (inn * .6 + out) + band(noise(s)[:n], 35, 110) * out * 1.2, 3.4, .5), .7)
    for i, keys in enumerate((((0, 49), (.14, 55), (.34, 82.4), (.60, 77.8), (.80, 58.3), (1, 46.2)), ((0, 58), (.2, 73.4), (.5, 65.4), (.8, 98), (1, 87.3)))):
        s = 7.; t = t_(s); n = len(t); f = soft(curve(s, keys), .30) * (1 + .006 * np.sin(2 * np.pi * 3.1 * t)); ph = 2 * np.pi * np.cumsum(f) / SR; v = sum(np.sin(ph * k + k * k) * g for k, g in ((1, 1.), (2, .9), (3, .62), (4, .40), (5, .26), (6, .18), (8, .10), (11, .05))) * (1 - .30 * (.5 + .5 * np.sin(2 * np.pi * 15.5 * t)) * np.clip(1 - t / 2.5, 0, 1)); v = v + .10 * throat(noise(s)[:n], [([240, 420, 300], 1.), ([900, 1300, 800], .4)], 2.) * 6
        keep(f'mountain_{i}', far(np.tanh(v * .45) * soft(curve(s, ((0, 0), (.10, .8), (.4, 1), (.75, .8), (1, 0))), .12), 5., .8), .92)
    s = 2.6; keep('flutter', sum((lambda at, f, g: add((at, band(noise(1.4), 700, 3600) * np.clip(np.sin(2 * np.pi * f * t_(1.4)), 0, 1) ** 2 * env(int(1.4 * SR), .05, .45) * g), (s - .01, np.zeros(2))))(rng.uniform(0, 1.1), rng.uniform(11, 19), rng.uniform(.3, 1)) for _ in range(12)), .4)


def music():
    b = lambda bar, beat=0.: (bar * 4 + beat) * BEAT
    good = [('D2', 'D3 A3 D4 F#4'), ('C#2', 'C#3 A3 C#4 E4'), ('B1', 'B2 F#3 B3 D4'), ('G1', 'G2 G3 B3 D4'), ('F#1', 'F#2 A3 D4 F#4'), ('G1', 'G2 G3 B3 E4'), ('A1', 'A2 E3 A3 C#4'), ('A1', 'A2 G3 C#4 E4')]
    def giant(m):
        for i, (low, ch) in enumerate(good):
            m.put(horn(N(low) * 2, BEAT * 3.6), b(i), .34, 0, .35); m.put(horn(N(low) * 3, BEAT * 3.6), b(i), .13, .2, .35); m.put(bow(N(low), BEAT * 3.9, 1, .4), b(i), .40, 0, .2)
            m.put(pad([N(n) for n in ch.split()], BEAT * 5., 1, .35), b(i), .34, 0, .6)
            for n in ch.split()[1:]:
                for q in range(16): m.put(bow(N(n), BEAT * .22, 1, .35), b(i, q * .25) + rng.uniform(0, .012), .028 * (1.5 if q % 4 == 0 else 1.), .4, .35)
            for q, k in ((0, 1.), (1.5, .45), (2, .85), (3, .4), (3.5, .6)): m.put(drum(1, 43, 1.5, .28), b(i, q), .85 * k, 0, .4); m.put(drum(1, 88, .5, .7), b(i, q), .18 * k, -.3, .3)
            if i % 4 == 3:
                for q in range(6): m.put(drum(1, 70 + 6 * q, .6, .6), b(i, 2.5 + q * .25), .16 + .05 * q, -.3 + .1 * q, .3)
        for bar, q, n, L in ((0, 0, 'D4', 1.9), (0, 2, 'A4', 1.9), (1, 0, 'G4', .95), (1, 1, 'F#4', .95), (1, 2, 'E4', 1.9), (2, 0, 'F#4', 2.9), (2, 3, 'D4', .95), (3, 0, 'B3', 3.6), (4, 0, 'D4', 1.9), (4, 2, 'F#4', 1.9), (5, 0, 'B4', 2.9), (5, 3, 'A4', .95), (6, 0, 'A4', 1.9), (6, 2, 'E4', 1.9), (7, 0, 'E4', 1.4), (7, 1.5, 'G4', .45), (7, 2, 'C#4', 1.8)):
            for o, k in ((1, .26), (.5, .20)): m.put(horn(N(n) * o, BEAT * L), b(bar, q), k, -.15 if o == 1 else .2, .5)
    dark = ['D', 'D', 'Bb', 'Bb', 'G', 'G', 'A', 'A']; run = {'D': 'D4 F4 E4 D4 A4 F4 E4 F4', 'Bb': 'D4 F4 E4 D4 Bb4 F4 E4 F4', 'G': 'D4 G4 F4 D4 Bb4 G4 F4 G4', 'A': 'C#4 E4 G4 E4 A4 G4 E4 G4'}
    def pack(m):
        for i, k_ in enumerate(dark):
            r = run[k_].split()
            for q in range(16): m.put(bow(N(r[q % 8]), BEAT * .20, 1, .85), b(i, q * .25), .105 * (1.5 if q in (0, 3, 6, 10, 12) else .85), .35 if q % 2 else -.1, .25); m.put(band(noise(.05), 2500, 8000) * env(int(.05 * SR), .001, .012), b(i, q * .25), .05 * (1.6 if q % 4 == 2 else 1), -.35, .15)
            for q, k in ((0, 1.), (.75, .8), (1.5, .9), (2.5, .8), (3, 1.), (3.25, .5), (3.5, .7), (3.75, .8)): m.put(drum(1, 48, .8, .5), b(i, q), .62 * k, 0, .25)
            lo = {'D': 'D2', 'Bb': 'Bb1', 'G': 'G1', 'A': 'A1'}[k_]
            for q in (0, .75, 1.5, 2.5, 3): m.put(horn(N(lo) * 2, BEAT * .35), b(i, q), .22, 0, .3); m.put(bow(N(lo), BEAT * .5, 1, .8), b(i, q), .30, 0, .2)
            if i % 2 == 0:
                for n, k in ((dict(D='A4', Bb='Bb4', G='Bb4', A='C#5')[k_], .22), (dict(D='D4', Bb='F4', G='G4', A='E4')[k_], .16)): m.put(horn(N(n), BEAT * 1.4), b(i, 2), k, .15, .5)
            else: m.put(horn(N(dict(D='G#4', Bb='A4', G='A4', A='Bb4')[k_]), BEAT * 1.9), b(i, 1), .17, .15, .5)
    for name, f, r, l in (('giant', giant, 2.8, .68), ('pack', pack, 2.0, .66)): layer(name, f, r, level=l)


if __name__ == '__main__':
    if len(sys.argv) < 2 or 'fx' in sys.argv: fx()
    if 'mountain' in sys.argv: mountain()
    if len(sys.argv) < 2 or 'music' in sys.argv: sys.argv = sys.argv[:1]; music()
