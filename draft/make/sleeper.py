"""The mountain asleep, as it is seen from the valley: land/sleeper.glb and where trees stand on it (land/sleeper.json)"""
import json
import numpy as np
import bake, planes as P, meshes as M
from meshes import hexc, mix, step
from land import noise2
OUT = '/home/user/Game-and-Game/draft/game/land'


def high(x, z):
    """metres above the plain; it lies with the head towards us (-z)"""
    g = lambda x0, z0, a, b, h, p=1.3: h * np.exp(-(((x - x0) / a) ** 2 + ((z - z0) / b) ** 2) ** p * .9)
    top = np.maximum.reduce([g(0, 10, 118, 150, 92, 1.7), g(-8, 40, 58, 66, 168, .72), g(26, -28, 40, 52, 128, .80), g(-46, 96, 50, 62, 112, .85), g(0, -168, 46, 56, 58, 1.8), g(24, -158, 15, 40, 78, 1.1), g(-24, -158, 15, 40, 78, 1.1), g(104, -78, 44, 52, 56, 1.6), g(-104, -78, 44, 52, 56, 1.6), g(108, 100, 46, 58, 60, 1.6), g(-108, 100, 46, 58, 60, 1.6)])
    r = 9 * noise2(x, z, 46, 51) + 5 * noise2(x, z, 21, 52); ridge = -np.abs(noise2(x, z, 62, 53)) * 26 + 6; return top + (r + ridge) * step(4, 60, top) - 5


if __name__ == '__main__':
    n = 120; a = np.linspace(-215, 215, n); b = np.linspace(-240, 200, n); x, z = np.meshgrid(a, b); v = np.stack([x, high(x, z), z], -1).reshape(-1, 3); i = np.arange(n * n).reshape(n, n); q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4); f = np.vstack([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
    v, _ = P.carve(v, f, 760, np.full(len(v), .96), size=np.full(len(f), 26.), spread=1.25, soften=0); w, g, nn = M.creased(v, f, 9); y = w[:, 1]; up = nn[:, 1]; nz = noise2(w[:, 0], w[:, 2], 24, 61)
    rock = mix(np.tile(hexc('#8f8a86'), (len(w), 1)), hexc('#a99a86'), np.clip(.5 + noise2(w[:, 0] * .2 + y * 2.2, w[:, 2] * .2, 30, 62), 0, 1)); green = mix(np.tile(hexc('#7e9150'), (len(w), 1)), hexc('#5f7a4a'), step(-.2, .4, nz)); col = mix(rock, green, step(.52, .74, up + nz * .10) * step(136, 96, y + nz * 14)); col = mix(col, hexc('#f1eee6'), step(118, 134, y + nz * 12) * step(.42, .62, up)); k = y > -4
    f_ = g[k[g].any(1)]; bake.still(f'{OUT}/sleeper.glb', [dict(name='stone', v=w, f=f_, n=nn, c=np.c_[np.clip(col, 0, 1), np.ones(len(w))], id=66, kind=1)]); print('faces', len(f_), 'top', y.max().round())
    from scipy.interpolate import LinearNDInterpolator
    rng = np.random.default_rng(6); p = np.c_[rng.uniform(-190, 190, 2600), rng.uniform(-215, 180, 2600)]; H = LinearNDInterpolator(v[:, [0, 2]], v[:, 1]); h = H(p); s = np.hypot(H(p + [3, 0]) - H(p - [3, 0]), H(p + [0, 3]) - H(p - [0, 3])) / 6; ok = (h > 3) & (h < 104) & (s < .95) & (noise2(p[:, 0], p[:, 1], 60, 71) > -.12); p, h = p[ok][:420], h[ok][:420]
    X_, Z_ = np.meshgrid(np.arange(-214, 215, 2.), np.arange(-240, 201, 2.)); np.nan_to_num(H(X_, Z_), nan=-50).astype('<f4').tofile(f'{OUT}/sleeper.f32'); print('grid', X_.shape)                    # its heights, for those who climb it
    json.dump(np.round(np.c_[p[:, 0], h, p[:, 1], rng.uniform(.8, 1.5, len(p)), rng.uniform(0, 6.28, len(p))], 2).tolist(), open(f'{OUT}/sleeper.json', 'w')); print('trees', len(p))
