"""The eye of the mountain: a ball that looks, and two lids of rock that turn about one hinge (x).  +Z looks out of the rock, +Y is up.  land/eye_ball.glb, eye_up.glb, eye_low.glb, eye_brow.glb, bird.glb"""
import numpy as np
import bake, planes as P, meshes as M
from meshes import hexc, mix, step
OUT = '/home/user/Game-and-Game/draft/game/land'
R = 8.5


def grid(n, m, wrap=False):
    i = np.arange(n * m).reshape(n, m); a, b, c, d = i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]; q = np.stack([a, b, c, d], -1).reshape(-1, 4); return np.vstack([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])


def ball():
    th = np.r_[0, np.linspace(.03, 1.0, 34), np.linspace(1.08, 2.4, 14)]; ph = np.linspace(0, 2 * np.pi, 73); T, F = np.meshgrid(th, ph, indexing='ij'); d = np.stack([np.sin(T) * np.cos(F), np.sin(T) * np.sin(F), np.cos(T)], -1).reshape(-1, 3); f = grid(len(th), len(ph)); v = d * R
    n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); f = np.where(((n * v[f[:, 0]]).sum(1) < 0)[:, None], f[:, ::-1], f); bake.still(f'{OUT}/eye_ball.glb', [dict(name='ball', v=v, f=f, n=d, c=np.ones((len(v), 4)), id=70, kind=0)])


def rock(v, f, seed, count, size, strength=.95, angle=9):
    """cut into planes and painted like the mountain round it"""
    rng = np.random.default_rng(seed); v, _ = P.carve(v, f, count, strength if np.ndim(strength) else np.full(len(v), strength), size=np.full(len(f), size), spread=1.1, soften=0); w, g, nn = M.creased(v, f, angle); y = w[:, 1]
    col = mix(np.tile(hexc('#8f8a86'), (len(w), 1)), hexc('#a99a86'), np.clip(.5 + .35 * np.sin(y * .55 + w[:, 0] * .12) + .2 * np.sin(y * 1.3 + 1), 0, 1)); green = mix(np.tile(hexc('#7e9150'), (len(w), 1)), hexc('#5f7a4a'), np.clip(.5 + .5 * np.sin(w[:, 0] * .5), 0, 1)); return w, g, nn, mix(col, green, step(.60, .80, nn[:, 1]))


def lid(name, e0, e1, seed):
    """a shell from the edge (e0) to deep in the rock (e1), angles about the hinge measured from the view upwards"""
    m, k = 41, 26; u = np.linspace(-1.42, 1.42, m); w = np.linspace(0, 1, k) ** 1.25; E, U = np.meshgrid(e0 + (e1 - e0) * w, u, indexing='ij'); sgn = np.sign(e1 - e0); E = E + (1 - w[:, None]) * sgn * .10 * np.cos(U * 1.1) ** 2 * (1 if sgn > 0 else -.3)
    d = np.stack([np.sin(U), np.cos(U) * np.sin(E), np.cos(U) * np.cos(E)], -1); lip = np.exp(-(w / .12) ** 2)[:, None]; fold = np.exp(-((w - .30) / .07) ** 2)[:, None] + .7 * np.exp(-((w - .50) / .07) ** 2)[:, None]; r = 9.35 + (1.05 * lip + .75 * fold) * np.cos(U); out = d * r[..., None]; inn = d[0] * 8.62; v = np.vstack([inn, out.reshape(-1, 3)]); f = grid(k + 1, m)
    n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); c = v[f].mean(1); f = f if (n[len(f) // 4] @ c[len(f) // 4]) > 0 else f[:, ::-1]
    w_, g, nn, col = rock(v, f, seed, 40, 5.0, np.r_[np.zeros(m), np.full(k * m, .8)]); edge = np.linalg.norm(w_, axis=1) < 9.0; col[edge] = col[edge] * .50; bake.still(f'{OUT}/{name}.glb', [dict(name='lid', v=w_, f=g, n=nn, c=np.c_[np.clip(col, 0, 1), np.ones(len(w_))], id=66, kind=1)]); print(name, len(g))


def brow():
    """the old rock over the eye and the fold below it, one piece that never moves; made for the eye on its left (+x), the other is its mirror image"""
    from plants import ico
    a, f = ico(4); parts = []
    for c, r, tilt, seed in (((1.0, 10.6, 1.2), (15.5, 4.4, 6.0), -.24, 1), ((-9.5, 7.0, -1.5), (6.5, 4.6, 5.0), .35, 2), ((12.8, 1.5, -2.6), (4.2, 8.0, 5.0), -.12, 3), ((1.5, -9.6, -.6), (12.5, 2.7, 4.2), .10, 4), ((3.0, -13.2, -1.8), (10.0, 2.2, 3.6), .16, 5)):
        ct, st = np.cos(tilt), np.sin(tilt); v = a * r; arch = np.array([0, -1., -.35]) * ((a[:, :1] * r[0]) ** 2 * (.020 if c[1] > 0 else -.018)); v = v + arch; v = np.c_[v[:, 0] * ct - v[:, 1] * st, v[:, 0] * st + v[:, 1] * ct, v[:, 2]] + c; rng = np.random.default_rng(seed); v = v + .35 * np.sin(v[:, [1, 2, 0]] * .9 + seed) ; w, g, nn, col = rock(v, f, seed, 46, 5.5); parts.append((w, g, nn, col))
    n = np.cumsum([0] + [len(p[0]) for p in parts]); bake.still(f'{OUT}/eye_brow.glb', [dict(name='brow', v=np.vstack([p[0] for p in parts]), f=np.vstack([p[1] + k for p, k in zip(parts, n)]), n=np.vstack([p[2] for p in parts]), c=np.c_[np.clip(np.vstack([p[3] for p in parts]), 0, 1), np.ones(n[-1])], id=66, kind=1)]); print('brow', sum(len(p[1]) for p in parts))


def bird():
    """seen from below or from the side, wings spread along x; the shader beats them"""
    v = np.array([[0, 0, .30], [0, .03, -.05], [0, 0, -.34], [.34, .03, .06], [.34, .03, -.10], [.78, .02, -.12], [-.34, .03, .06], [-.34, .03, -.10], [-.78, .02, -.12], [.06, 0, .05], [-.06, 0, .05], [.06, 0, -.12], [-.06, 0, -.12], [.09, 0, -.42], [-.09, 0, -.42]], float); f = np.array([[0, 9, 10], [9, 11, 10], [10, 11, 12], [11, 2, 12], [2, 13, 14], [9, 3, 11], [3, 4, 11], [3, 5, 4], [10, 12, 6], [6, 12, 7], [6, 7, 8]]); w, g, *_ = M.flat(v, f); n = np.tile([0, 1., 0], (len(w), 1)); g2 = np.vstack([g, g[:, ::-1]]); bake.still(f'{OUT}/bird.glb', [dict(name='bird', v=w, f=g2, n=n, c=np.c_[np.tile(hexc('#3a3440'), (len(w), 1)), np.ones(len(w))], id=3, kind=1)])


if __name__ == '__main__':
    ball(); lid('eye_up', -.20, 2.5, 3); lid('eye_low', -.22, -2.4, 4); brow(); bird()
