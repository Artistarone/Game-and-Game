"""The land of the draft: 2 km across, heights in metres, and where trees, bushes and stones stand.  Written into land/"""
import json
import numpy as np
from meshes import step

OUT = '/home/user/Game-and-Game/draft/game/land'; N, SPAN = 1024, 2048.
rng = np.random.default_rng(20)


def noise2(x, z, scale, seed=0):
    q = np.stack([x, z], -1) / scale + seed * 13.7; i = np.floor(q).astype(np.int64); u = q - i; u = u * u * u * (u * (u * 6 - 15) + 10)
    def g(a, d):
        h = (a[..., 0] * 374761393 + a[..., 1] * 668265263 + seed * 144665) & 0xffffffff; h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff; t = ((h ^ (h >> 16)) & 0xffff) / 65535. * 2 * np.pi; return np.cos(t) * d[..., 0] + np.sin(t) * d[..., 1]
    d = q - i; a, b, c, e = g(i, d), g(i + [1, 0], d - [1, 0]), g(i + [0, 1], d - [0, 1]), g(i + 1, d - 1); return ((a * (1 - u[..., 0]) + b * u[..., 0]) * (1 - u[..., 1]) + (c * (1 - u[..., 0]) + e * u[..., 0]) * u[..., 1]) * 1.55


def way(z):
    """the middle line of the open valley, from the first meadow to the sleeping mountain"""
    return 60 * np.sin(z / 260.) - 22 * np.sin(z / 95. + .6)


BZ = -250.


def brook(x):
    """a bed that water has cut across the valley: z of its middle"""
    return BZ + 20 * np.sin(x / 58. + .8) + 7 * np.sin(x / 21.)


def high(x, z):
    h = 11 * noise2(x, z, 230, 1) + 5.5 * noise2(x, z, 105, 2) + 1.7 * noise2(x, z, 44, 3) + .30 * noise2(x, z, 15, 4); d = np.abs(x - way(z)); valley = step(150, 30, d); h = h * (1 - .62 * valley) - 5.0 * valley + 7 * step(120, 420, d)
    r = np.hypot(x, z * .96); rim = step(720, 1010, r + 60 * noise2(x, z, 150, 7)); h += rim * (95 + 55 * noise2(x, z, 120, 8) + 16 * noise2(x, z, 40, 9))
    side = np.abs(z - brook(x)) / np.sqrt(1 + (20 / 58. * np.cos(x / 58. + .8) + 7 / 21. * np.cos(x / 21.)) ** 2); off = np.abs(x - way(BZ)); ford = np.maximum(step(16, 4, np.abs(x - way(BZ) - 74)), step(16, 4, np.abs(x - way(BZ) + 66)))
    return h - 5.2 * step(5.2, 2.0, side) * step(230, 150, off) * (1 - .82 * ford) + .35 * step(8.5, 5.2, side) * step(3.5, 5.2, side) * step(230, 150, off)


if __name__ == '__main__':
    S = np.fromfile(f'{OUT}/sleeper.f32', '<f4').reshape(221, 215); lies = lambda x, z: (lambda i, j: np.where((i >= 0) & (j >= 0) & (i < 215) & (j < 221), S[np.clip(j, 0, 220), np.clip(i, 0, 214)] > 1., False))(((x - way(620) * .5 + 214) / 2).astype(int), ((z - 640 + 240) / 2).astype(int))          # where the mountain sleeps nothing stands
    a = (np.arange(N) + .5) * SPAN / N - SPAN / 2; x, z = np.meshgrid(a, a); h = high(x, z); h.astype('<f4').tofile(f'{OUT}/heights.f32')
    put = {}
    def scatter(n, dens, low, up, far=900, near=0., space=0.):
        p = rng.uniform(-far, far, (n * 14, 2)); r = np.hypot(p[:, 0], p[:, 1]); d = dens(p[:, 0], p[:, 1]) * (r < far) * (r > near) * ~lies(p[:, 0], p[:, 1]); p = p[rng.uniform(0, 1, len(p)) < d]
        if space:
            keep = []; grid = {}
            for q in p:
                k = (int(q[0] // space), int(q[1] // space))
                if any(np.hypot(*(q - o)) < space for i in (-1, 0, 1) for j in (-1, 0, 1) for o in grid.get((k[0] + i, k[1] + j), ())): continue
                grid.setdefault(k, []).append(q); keep.append(q)
                if len(keep) >= n: break
            p = np.array(keep)
        p = p[:n]; return np.c_[p, rng.uniform(low, up, len(p)), rng.uniform(0, 2 * np.pi, len(p))]
    off = lambda x, z, a, b: step(a, b, np.abs(x - way(z))); wood = lambda x, z: step(.02, .38, noise2(x, z, 120, 21) + .25 * noise2(x, z, 35, 22))
    steep = lambda x, z: np.hypot(high(x + 2, z) - high(x - 2, z), high(x, z + 2) - high(x, z - 2)) / 4
    oaks = scatter(420, lambda x, z: off(x, z, 26, 60) * wood(x, z) * step(.5, .3, steep(x, z)), .8, 1.35, space=7.5); pines = scatter(420, lambda x, z: off(x, z, 90, 190) * step(.05, .35, noise2(x, z, 160, 31)) * step(.8, .5, steep(x, z)), .8, 1.5, far=1000, space=6.)
    # young trees in groves right in the way of the herd: a deer goes round them, a mammoth through them
    q = np.c_[rng.uniform(-66, 66, 2600), rng.uniform(-50, 372, 2600)]; q[:, 0] += way(q[:, 1]); d = step(-.02, .22, noise2(q[:, 0], q[:, 1], 34, 61)) * step(-50, -10, q[:, 1]) * step(372, 330, q[:, 1]) * step(66, 40, np.abs(q[:, 0] - way(q[:, 1]))) * ~lies(q[:, 0], q[:, 1]) * .5; q = q[rng.uniform(0, 1, len(q)) < d]; keep = []
    for p in q:
        if all(np.hypot(*(p - o)) > 4.4 for o in keep): keep.append(p)
    q = np.array(keep); q = np.c_[q, rng.uniform(.42, .82, len(q)), rng.uniform(0, 2 * np.pi, len(q))]; oak = rng.uniform(0, 1, len(q)) < .28; young, saplings = q[~oak], q[oak] * [1, 1, .82, 1]
    pines = np.vstack([pines, young]); oaks = np.vstack([oaks, saplings]); print('young', len(young), len(saplings))
    for k in range(3): put[f'oak_{k}'] = oaks[k::3]
    for k in range(2): put[f'pine_{k}'] = pines[k::2]
    b = scatter(360, lambda x, z: off(x, z, 11, 34) * (.25 + .75 * wood(x, z)), .6, 1.3, space=3.); r = scatter(330, lambda x, z: off(x, z, 9, 26) * (.35 + .65 * step(0, .5, noise2(x, z, 70, 41))), .35, 1.5, space=3.); big = r[:, 2] > 1.25; r[big, 2] *= rng.uniform(1.2, 2.6, big.sum())
    for k in range(2): put[f'bush_{k}'] = b[k::2]
    for k in range(3): put[f'rock_{k}'] = r[k::3]
    json.dump({k: np.round(v, 3).tolist() for k, v in put.items()}, open(f'{OUT}/things.json', 'w')); print('heights', h.min().round(1), h.max().round(1), {k: len(v) for k, v in put.items()})
