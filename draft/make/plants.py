"""Trees, bushes, rocks, a fallen trunk, tufts of grass: cut in planes and painted like the figures.  Written into land/*.glb"""
import os, sys
import numpy as np
import bake, shapes as S, planes as P, meshes as M
from meshes import hexc, mix, step
from mocap import unit

OUT = '/home/user/Game-and-Game/draft/game/land'; V = lambda *a: np.array(a, float)
OCT = np.array([(np.cos(a), np.sin(a)) for a in np.linspace(0, 2 * np.pi, 8)[:-1]])


def ico(k):
    t = (1 + 5 ** .5) / 2; v = [(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)]
    f = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    v = unit(np.array(v, float)); f = np.array(f)
    for _ in range(k):
        e = {}; nv = list(v); nf = []
        def mid(a, b):
            q = (min(a, b), max(a, b))
            if q not in e: e[q] = len(nv); nv.append(unit(nv[a] + nv[b]))
            return e[q]
        for a, b, c in f: x, y, z = mid(a, b), mid(b, c), mid(c, a); nf += [(a, x, z), (b, y, x), (c, z, y), (x, y, z)]
        v, f = np.array(nv), np.array(nf)
    return v, f


def blob(c, r, seed, lit, dark, i, leaves=70, squash=(1, .82, 1), cut=20, leaf=.20, sub=2):
    """a cloud of leaves: flat planes, and leaves that break the outline"""
    rng = np.random.default_rng(seed); u, f = ico(sub); v = u * (1 + .20 * S.noise(u, .62, seed) + .10 * S.noise(u, .3, seed + 5))[:, None]; v[:, 1] = np.where(v[:, 1] < 0, v[:, 1] * .62, v[:, 1]); v, _ = P.carve(v, f, cut, np.full(len(v), .95), spread=1., soften=0, seed=seed)
    v = v * r * np.array(squash) + c; w, g, n = M.creased(v, f, 14); q = np.clip(n[:, 1] * .5 + .5, 0, 1); col = mix(np.tile(dark, (len(w), 1)), lit, step(.25, .85, q)); col *= (1 + .05 * S.noise(w, r * .5, seed))[:, None]
    out = [dict(name='leaf', v=w, f=g, n=n, c=np.c_[col, np.clip(.35 + .65 * q, 0, 1)], id=i, kind=0)]
    d = unit(rng.normal(size=(leaves, 3)) * [1, .8, 1]); d[:, 1] = np.abs(d[:, 1]) * rng.choice([1, 1, -.35], leaves); d = unit(d); lv, lf, ln, lc = [], [], [], []
    from scipy.spatial import cKDTree
    j = cKDTree(u).query(d)[1] if leaves else np.zeros(0, int); p = v[j]; nn = unit(u[j] / np.array(squash))
    for a, m in zip(p, nn):
        t = unit(rng.normal(size=3)); t = unit(t - (t @ m) * m * .4); side = unit(np.cross(t, m)); L = r * leaf * rng.uniform(.7, 1.35); wd = L * .30; k = len(lv); a = a - m * L * .15
        lv += [a, a + t * L * .5 + side * wd + m * L * .30, a + (t + m * .75) * L * .95, a + t * L * .5 - side * wd + m * L * .30]; lf += [[k, k + 1, k + 2], [k, k + 2, k + 3], [k, k + 2, k + 1], [k, k + 3, k + 2]]; ln += [unit(m + V(0, .35, 0))] * 4
        cc = mix(dark[None], lit[None] * rng.uniform(.96, 1.10), V(step(.25, .85, m[1] * .5 + .5)))[0]; lc += [cc] * 4
    if not leaves: return out
    out.append(dict(name='leaf', v=np.array(lv), f=np.array(lf), n=np.array(ln), c=np.c_[np.clip(lc, 0, 1), np.ones(len(lc))], id=i, kind=0)); return out


def bark(pts, w, i, colour='#7c5a41', k=9, seed=0):
    c = S.curve(pts, k); up = V(0, 0, 1.); z = S.sweep(c, np.interp(np.linspace(0, 1, k), np.linspace(0, 1, len(w)), w), np.interp(np.linspace(0, 1, k), np.linspace(0, 1, len(w)), w), up, OCT * (1 + .10 * np.sin(np.arange(7) * 2.4 + seed))[:, None]); v, f, n, al = M.creased(z[0], z[1], 22, z[2])
    col = np.tile(hexc(colour), (len(v), 1)) * (1 + .10 * S.noise(v * [3, .6, 3], .8, seed))[:, None]; return dict(name='bark', v=v, f=f, n=n, c=np.c_[np.clip(col, 0, 1), np.full(len(v), .85)], id=i, kind=1)


def oak(seed, tall=7.5, lit='#8fa14e', dark='#4d6b45', far=False):
    rng = np.random.default_rng(seed); a, b = hexc(lit), hexc(dark); bend = rng.uniform(-.5, .5, 2); top = V(bend[0], tall * .52, bend[1]); out = [bark([(0, -.4, 0), (.02, .3, 0), (bend[0] * .4, tall * .25, bend[1] * .5), top], [.62, .36, .27, .20], 70, seed=seed)]
    for m in range(5): t = m / 5 * 6.28 + rng.uniform(-.3, .3); out.append(bark([(np.cos(t) * .18, .35, np.sin(t) * .18), (np.cos(t) * .46, .10, np.sin(t) * .46), (np.cos(t) * .85, -.18, np.sin(t) * .85)], [.17, .13, .04], 70, k=5, seed=seed + m))
    n = 9
    for m in range(n):
        t = m / (n - 2) * 6.28 + rng.uniform(-.25, .25); h = tall * rng.uniform(.58, .74); R = tall * rng.uniform(.23, .31); c = V(np.cos(t) * R, h, np.sin(t) * R) + V(bend[0], 0, bend[1])
        if m >= n - 2: c = V(bend[0] + rng.uniform(-.5, .5), tall * (.80 if m == n - 2 else .92), bend[1] + rng.uniform(-.5, .5))
        r = tall * (rng.uniform(.16, .205) if m < n - 2 else .19 - .03 * (m == n - 1)); out += blob(c, r, seed * 31 + m, a * rng.uniform(.96, 1.05), b, 2 + m, leaves=14 if far else 80, sub=1 if far else 2)
        if m < n - 2: out.append(bark([top * [1, .78, 1], (top * [1, .8, 1] + c) / 2 + V(0, .1, 0), c - V(0, r * .3, 0)], [.17, .12, .06], 70, k=5, seed=m))
    return out


def pine(seed, tall=11., lit='#5f8256', dark='#31504a'):
    rng = np.random.default_rng(seed); a, b = hexc(lit), hexc(dark); out = [bark([(0, -.4, 0), (.03, tall * .3, 0), (0, tall * .9, 0)], [.34, .20, .05], 70, '#6d4d3a', seed=seed)]; m = 8
    for i in range(m):
        t = i / (m - 1); y = tall * (.16 + .74 * t); r = tall * (.215 * (1 - t) ** .85 + .035); h = tall * (.20 - .06 * t); k = 22; an = np.linspace(0, 2 * np.pi, k + 1)[:-1] + rng.uniform(0, 1); jag = np.where(np.arange(k) % 2, 1., .70) * rng.uniform(.88, 1.10, k); drop = np.where(np.arange(k) % 2, -.18, .03) * r
        rim = np.c_[np.cos(an) * r * jag, y + drop, np.sin(an) * r * jag]; mid = np.c_[np.cos(an) * r * .52, np.full(k, y + h * .40), np.sin(an) * r * .52]; v = np.vstack([rim, mid, [[0, y + h, 0]], [[0, y + h * .10, 0]]]); f = []
        for j in range(k): q = (j + 1) % k; f += [[j, k + j, k + q], [j, k + q, q], [k + j, 2 * k, k + q], [j, q, 2 * k + 1]]
        w, g, n = M.creased(v, np.array(f), 30); q = np.clip(n[:, 1] * .5 + .5, 0, 1); col = mix(np.tile(b, (len(w), 1)), a * (1 + .10 * t), step(.35, .92, q)); out.append(dict(name='leaf', v=w, f=g, n=n, c=np.c_[np.clip(col, 0, 1), np.clip(.4 + .6 * q, 0, 1)], id=2 + i, kind=0))
    return out


def rock(seed, r=1., flat=.72, colour='#a39c92', moss='#8d9355', i=64):
    u, f = ico(3); v = u * (1 + .34 * S.noise(u, .8, seed) + .14 * S.noise(u, .35, seed + 3))[:, None] * [1.15, flat, .95]; v, _ = P.carve(v, f, 17, np.full(len(v), 1.), spread=1.1, soften=0, seed=seed); w, g, n = M.creased(v * r, f, 13)
    col = np.tile(hexc(colour), (len(w), 1)) * (1 + .07 * S.noise(w, r * .4, seed))[:, None]; col = mix(col, hexc(moss), step(.72, .90, n[:, 1] + .15 * S.noise(w, r * .22, seed + 1)) * .85); w[:, 1] += r * flat * .35; return [dict(name='stone', v=w, f=g, n=n, c=np.c_[np.clip(col, 0, 1), np.ones(len(w))], id=i, kind=1)]


def bush(seed, r=.9, lit='#97a552', dark='#566f43'):
    rng = np.random.default_rng(seed); out = []
    for m in range(4): t = m * 1.7 + rng.uniform(-.3, .3); q = r * rng.uniform(.52, .78); out += blob(V(np.cos(t) * r * .55, q * .42, np.sin(t) * r * .55) * (m < 3) + V(0, r * .55, 0) * (m == 3), q, seed * 7 + m, hexc(lit) * rng.uniform(.95, 1.06), hexc(dark), 12 + m, leaves=60, leaf=.30)
    return out


def log(seed=1, L=5.2, r=.44):
    """a fallen trunk: bark in long plates, moss on top"""
    rng = np.random.default_rng(seed); c = S.curve([(-L / 2, r * .8, 0), (-L / 4, r * .92, .06), (L / 4, r * .9, -.05), (L / 2, r * .86, .02)], 9); m = 13; a = np.linspace(0, 2 * np.pi, m + 1)[:-1]; out = []; R = r * np.interp(np.linspace(0, 1, 9), [0, .5, 1], [1.06, 1., .90]); dent = rng.uniform(.93, 1.07, m)
    ring = np.array([[c[i] + V(0, np.sin(t) * R[i] * dent[k], np.cos(t) * R[i] * dent[k]) + V(rng.uniform(-.05, .05) if 0 < i < 8 else 0, 0, 0) for k, t in enumerate(a)] for i in range(9)]); base, dark, moss = hexc('#8d6a4a'), hexc('#5f4433'), hexc('#8b9a4a')
    for k in range(m):                                                              # one plate after the other, each with its own tone and a gap beside it
        q = (k + 1) % m; v = np.array([p for i in range(9) for p in (ring[i, k], ring[i, k] * .06 + ring[i, q] * .94)]); f = np.array([t for i in range(8) for t in ([2 * i, 2 * i + 2, 2 * i + 3], [2 * i, 2 * i + 3, 2 * i + 1])]); n = V(0, np.sin(a[k] + .24), np.cos(a[k] + .24)); fn = np.cross(v[f[0, 1]] - v[f[0, 0]], v[f[0, 2]] - v[f[0, 0]]); f = f if fn @ n > 0 else f[:, ::-1]
        w, g, nn = M.flat(v, f); tone = np.repeat(rng.uniform(.84, 1.14, len(f)), 3); green = np.repeat(np.clip((n[1] - .45) * 1.7 + rng.uniform(-.35, .30, len(f)), 0, 1), 3); col = mix(np.tile(base, (len(w), 1)) * tone[:, None], moss, green * .9); out.append(dict(name='bark', v=w, f=g, n=nn, c=np.c_[np.clip(col, 0, 1), np.ones(len(w))], id=71 + k % 2 * 4, kind=1))
    inner = S.sweep(c, R * .93, R * .93, V(0, 1., 0), np.c_[np.cos(a), np.sin(a)]); w, g, nn = M.creased(inner[0], inner[1], 40); out.append(dict(name='bark', v=w, f=g, n=nn, c=np.c_[np.tile(dark, (len(w), 1)), np.ones(len(w))], id=73, kind=0))
    for s, i in ((-1, 0), (1, 8)):
        b = np.linspace(0, 2 * np.pi, 25)[:-1]; x = c[i, 0] + s * .015; cc = c[i]
        for q, (ra, col) in enumerate(((.92, '#d9b27c'), (.70, '#e8c892'), (.62, '#caa069'), (.40, '#e8c892'), (.32, '#caa069'), (.12, '#a87f52'))):
            v = np.vstack([[x + s * .002 * q, cc[1], cc[2]], np.c_[np.full(24, x + s * .002 * q), cc[1] + np.sin(b) * R[i] * ra, cc[2] + np.cos(b) * R[i] * ra]]); f = np.array([[0, 1 + k, 1 + (k + 1) % 24][::(-s)] for k in range(24)]); out.append(dict(name='bark', v=v, f=f, n=np.tile(V(s, 0, 0), (25, 1)), c=np.c_[np.tile(hexc(col), (25, 1)), np.ones(25)], id=72, kind=0))
    out.append(bark([(L * .12, r * 1.3, 0), (L * .16, r * 2.4, .16), (L * .22, r * 3.1, .20)], [.15, .11, .05], 74, '#80604a', k=5)); out.append(bark([(-L * .22, r * 1.3, .05), (-L * .25, r * 2.0, .4), (-L * .24, r * 2.2, .8)], [.13, .09, .04], 74, '#80604a', k=5)); return out


def tuft(seed, k=7, h=.42, wide=.030, flower=None):
    """blades; the colour is laid on by the shader: vertex colour r = height along the blade, g = own tone, b = 1 for a flower"""
    rng = np.random.default_rng(seed); v, f, c = [], [], []
    for i in range(k):
        t = i / k * 6.28 + rng.uniform(-.4, .4); o = V(np.cos(t), 0, np.sin(t)); s = V(-o[2], 0, o[0]); b = o * rng.uniform(.01, .09); L = h * rng.uniform(.62, 1.15); out = rng.uniform(.18, .52) * L; tone = rng.uniform(0, 1); n0 = len(v)
        for q in (0, .45, .8, 1.): p = b + o * out * q ** 1.8 + V(0, L * (q - .12 * q * q), 0); w = wide * (1 - q ** 1.5) * rng.uniform(.9, 1.1); v += [p - s * w, p + s * w] if q < 1 else [p]; c += [[q, tone, 0]] * (2 if q < 1 else 1)
        f += [[n0, n0 + 1, n0 + 3], [n0, n0 + 3, n0 + 2], [n0 + 2, n0 + 3, n0 + 5], [n0 + 2, n0 + 5, n0 + 4], [n0 + 4, n0 + 5, n0 + 6]]
        if flower and i < 3:
            p = V(*v[-1]) + V(0, .02, 0); r = .030 * rng.uniform(.8, 1.2); n0 = len(v); v += [p + V(0, .012, 0)] + [p + V(np.cos(a) * r, .0, np.sin(a) * r) for a in np.linspace(0, 6.28, 7)[:-1]]; c += [[.2, tone, 1]] + [[1, tone, 1]] * 6; f += [[n0, n0 + 1 + (j + 1) % 6, n0 + 1 + j] for j in range(6)]
    v = np.array(v); return [dict(name='grass', v=v, f=np.array(f), n=np.tile(V(0, 1., 0), (len(v), 1)), c=np.c_[np.array(c, float), np.ones(len(v))], id=0, kind=0)]


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); w = lambda n, p: (bake.still(f'{OUT}/{n}.glb', p), print(n, sum(len(q['f']) for q in p)))
    w('oak_0', oak(1)); w('oak_1', oak(4, 6.4, '#a3a84f', '#5d7345')); w('oak_2', oak(9, 8.6, '#7f9a50', '#466648')); w('pine_0', pine(2)); w('pine_1', pine(5, 8.5)); w('bush_0', bush(3)); w('bush_1', bush(8, 1.15, '#a9a457', '#657546'))
    w('oak_0_far', oak(1, far=True)); w('oak_1_far', oak(4, 6.4, '#a3a84f', '#5d7345', True)); w('oak_2_far', oak(9, 8.6, '#7f9a50', '#466648', True))
    w('rock_0', rock(2)); w('rock_1', rock(6, 1., .95)); w('rock_2', rock(11, 1., .5)); w('log', log()); w('puff', [dict(q, id=76, kind=0) for c, r, k in ((V(0, 0, 0), .72, 1), (V(.62, -.12, .1), .50, 2), (V(-.55, -.10, .25), .55, 3), (V(.05, -.05, -.6), .48, 4), (V(.1, .42, .1), .46, 5)) for q in blob(c, r, k, hexc('#efe2c2'), hexc('#cdb58d'), 76, leaves=0, sub=2, squash=(1, 1, 1), cut=60)]); w('tuft_0', tuft(1)); w('tuft_1', tuft(2, 9, .30, .026)); w('flower', tuft(5, 6, .36, .022, True))
