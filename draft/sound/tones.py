"""Sounds made by calculation: hooves, steps in armour, wind, a drum, strings, horns.  Everything is numpy, 48 kHz."""
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

SR = 48000
rng = np.random.default_rng(1)
t_ = lambda s: np.arange(int(s * SR)) / SR


def band(x, lo=None, hi=None, order=2):
    if lo and hi: s = butter(order, [lo, hi], 'band', fs=SR, output='sos')
    elif lo: s = butter(order, lo, 'high', fs=SR, output='sos')
    else: s = butter(order, hi, 'low', fs=SR, output='sos')
    return sosfilt(s, x)


def env(n, a, d, p=1.):
    t = np.arange(n) / SR; return np.minimum(t / max(a, 1e-5), 1) * np.exp(-np.maximum(t - a, 0) / d) ** p


def noise(s): return rng.normal(size=int(s * SR))


def hoof(k=1., pitch=1., soft=.5):
    """a hoof on turf: a dull blow, a knock, a rustle"""
    t = t_(.26); f = (62 + 78 * np.exp(-t / .016)) * pitch; body = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(len(t), .002, .050); knock = band(noise(.26), 260 * pitch, 900 * pitch) * env(len(t), .001, .016) * 1.1; grass = band(noise(.26), 2200, 7500) * env(len(t), .006, .040) * .22 * soft
    return (body * .50 + knock * 1.05 + grass * 1.3) * k


def step_(k=1., pitch=1.):
    """an iron foot"""
    t = t_(.36); f = (54 + 60 * np.exp(-t / .02)) * pitch; body = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(len(t), .003, .060); grass = band(noise(.36), 1500, 6000) * env(len(t), .010, .050) * .20
    return (body * .55 + band(noise(.36), 240, 800) * env(len(t), .002, .022) * .8 + grass * 1.2 + clink(.36, .38)) * k


def clink(s=.4, k=1., low=1500, n=9):
    """plates that touch"""
    t = t_(s); o = np.zeros(len(t))
    for _ in range(n):
        d = int(rng.uniform(0, .05) * SR); f = low * rng.uniform(1, 4.2); e = np.exp(-t / rng.uniform(.015, .070)); o[d:] += (np.sin(2 * np.pi * f * t + rng.uniform(0, 6)) * e)[:len(t) - d] * rng.uniform(.2, 1) / n ** .5
    return band(o, 900) * k


def whoosh(s, lo=220, hi=1300, k=1.):
    n = noise(s); t = np.linspace(0, 1, len(n)); out = np.zeros(len(n)); steps = 10
    for i in range(steps):                                                          # the band wanders up and down again
        c = lo + (hi - lo) * np.sin(np.pi * (i + .5) / steps) ** 1.4; w = np.clip(1 - np.abs(t * steps - i - .5), 0, 1); out += band(n, c * .7, c * 1.5) * w
    return out * np.sin(np.pi * t) ** 1.5 * k


def grunt(s=.55, f0=118, k=1.):
    """a deep animal voice"""
    t = t_(s); f = f0 * (1 + .16 * np.sin(np.pi * t / s) - .28 * (t / s) ** 2) * (1 + .02 * np.sin(2 * np.pi * 31 * t)); ph = np.cumsum(f) / SR; saw = 2 * (ph % 1) - 1; saw = saw + .35 * noise(s) * .5
    v = sum(band(saw, a, b) * g for a, b, g in ((260, 520, 1.), (720, 1150, .55), (1900, 2700, .16))); return v * np.sin(np.pi * np.clip(t / s, 0, 1)) ** .7 * k


def drum(k=1., f0=58, s=.9, bright=.5):
    t = t_(s); f = f0 * (1 + 1.3 * np.exp(-t / .028)); return (np.sin(2 * np.pi * np.cumsum(f) / SR) * env(len(t), .002, .20) + band(noise(s), 150, 1200) * env(len(t), .001, .030) * bright) * k


def bow(f, s, k=1., hard=.5, voices=3):
    """a stroke of strings"""
    t = t_(s + .10); o = np.zeros(len(t))
    for v in range(voices): ph = np.cumsum(np.full(len(t), f * (1 + (v - 1) * .0032)) * (1 + .003 * np.sin(2 * np.pi * (5.1 + v * .3) * t + v))) / SR + rng.uniform(); o += 2 * (ph % 1) - 1
    a = np.minimum(t / (.012 + .05 * (1 - hard)), 1) * np.where(t < s, 1 - .45 * t / s, .55 * np.exp(-(t - s) / .035)); return band(o / voices, None, 900 + 2600 * hard) * a * k


def horn(f, s, k=1.):
    t = t_(s + .30); o = np.zeros(len(t))
    for v in range(3): ph = np.cumsum(f * (1 + (v - 1) * .0021) * (1 + .0035 * np.sin(2 * np.pi * 5 * t) * np.minimum(t / .5, 1) - .012 * np.exp(-t / .04))) / SR + rng.uniform(); o += 2 * (ph % 1) - 1
    a = np.minimum(t / .07, 1) * np.where(t < s, 1., np.exp(-(t - s) / .10)); dull, bright = band(o / 3, None, 650), band(o / 3, None, 2100); m = np.clip(np.minimum(t / .16, 1) * .75, 0, 1); return (dull * (1 - m) + bright * m) * a * k


def pad(fs, s, k=1., a=.5):
    t = t_(s); o = np.zeros(len(t))
    for f in fs:
        for v in range(4): o += np.sin(2 * np.pi * np.cumsum(f * (1 + (v - 1.5) * .0028) * (1 + .002 * np.sin(2 * np.pi * (.3 + v * .17) * t + v))) / SR) + .30 * (2 * ((f * (1 + (v - 1.5) * .003) * t + v * .3) % 1) - 1)
    return band(o / (4 * len(fs)), None, 1500) * np.minimum(t / a, 1) * np.minimum((s - t) / a, 1) * k


def wind(s, k=1.):
    n = noise(s); t = t_(s); slow = np.interp(t, np.arange(0, s + 1, .7), rng.uniform(.45, 1., len(np.arange(0, s + 1, .7)))); return (band(n, 180, 620) * .7 + band(n, 700, 1700) * .16) * slow * k


def shelf(y, below=110, low=.5, above=1800, high=.5):
    """less at the bottom, more at the top"""
    return np.stack([band(c - (1 - low) * band(c, None, below, 1) + high * band(c, above, None, 1), 34) for c in y.T], 1)


class Mix:
    def __init__(s, length): s.x = np.zeros((int(length * SR) + SR * 3, 2)); s.wet = np.zeros_like(s.x); s.n = int(length * SR)

    def put(s, sound, at, k=1., pan=0., send=.15):
        i = int(at * SR); sound = sound[max(0, -i):]; i = max(i, 0); m = min(len(sound), len(s.x) - i)
        if m <= 0: return
        g = np.array([np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)]) * 1.41 * k; a = sound[:m, None] * g; s.x[i:i + m] += a; s.wet[i:i + m] += a * send

    def done(s, room=1.9, level=.9):
        t = t_(room); ir = np.stack([band(rng.normal(size=len(t)), 160, 5200) for _ in range(2)], 1) * np.exp(-t / (room / 5.2))[:, None]; ir /= np.sqrt((ir ** 2).sum(0)); w = np.stack([fftconvolve(s.wet[:, i], ir[:, i])[:len(s.x)] for i in (0, 1)], 1); y = (s.x + w)[:s.n]
        y = np.tanh(y / np.percentile(np.abs(y), 99.7) * .9) ; return y / np.abs(y).max() * level


def save(path, y):
    import wave
    w = wave.open(path, 'wb'); y = np.atleast_2d(y.T).T; w.setnchannels(y.shape[1]); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(y, -1, 1) * 32767).astype('<i2').tobytes()); w.close()
