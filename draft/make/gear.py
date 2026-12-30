"""Cut pieces a figure wears: plates with an edge of even width, boots, belts.
A piece is a coarse net of flat planes; every plane is lit as one tone, as in a drawing."""
import numpy as np
import shapes as S

BEVEL = np.array([(-1, 0), (-.62, 1), (.62, 1), (1, 0), (.8, -.6), (-.8, -.6)])


def unit(a):
    return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-9)


def trim(p, n, w, th, closed=True, sect=BEVEL):
    """an edge of constant width along a line of corners, mitred at every corner. n: the direction it stands up in"""
    p, n = np.asarray(p, float), unit(np.asarray(n, float)); m = len(p); k = len(sect); v = []
    for i in range(m):
        a, b = p[(i - 1) % m], p[(i + 1) % m]
        if not closed and i == 0: a = p[0] * 2 - p[1]
        if not closed and i == m - 1: b = p[-1] * 2 - p[-2]
        t0, t1 = unit(p[i] - a), unit(b - p[i]); t = unit(t0 + t1); s = unit(np.cross(t, n[i])); u = np.cross(s, t)
        s0 = unit(np.cross(t0, n[i])); wide = min(1 / max(abs(s0 @ s), .45), 1.9) * (w[i] if np.ndim(w) else w)
        v.append(p[i] + s * (sect[:, :1] * wide) + u * (sect[:, 1:] * th))
    v = np.array(v).reshape(-1, 3); f = []
    for i in range(m if closed else m - 1):
        j = (i + 1) % m
        for q in range(k):
            a, b, c, d = i * k + q, i * k + (q + 1) % k, j * k + (q + 1) % k, j * k + q; f += [[a, c, b], [a, d, c]]
    if not closed:
        for r in (0, m - 1):
            for q in range(1, k - 1): f.append([r * k, r * k + q, r * k + q + 1] if r else [r * k, r * k + q + 1, r * k + q])
    return outward(v, np.array(f), v.reshape(m, k, 3).mean(1).repeat(k, 0))


def outward(v, f, core):
    """turns every triangle so that it looks away from the core"""
    c = v[f].mean(1); n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    bad = (n * (c - core[f].mean(1))).sum(1) < 0; f = f.copy(); f[bad] = f[bad][:, ::-1]
    return v, f


def net(P, core, thick=.004, cross=None):
    """P (rows, cols, 3): the outer face; closes it with an inner face. returns v, f, and the outer rim with its normals"""
    r, c = P.shape[:2]; v = P.reshape(-1, 3); f = []
    for i in range(r - 1):
        for j in range(c - 1):
            a, b, d, e = i * c + j, i * c + j + 1, (i + 1) * c + j, (i + 1) * c + j + 1
            # the diagonal follows the shape: always towards the middle ridge
            if (j < (c - 1) / 2) ^ (i % 2 == 0 if cross else False): f += [[a, b, e], [a, e, d]]
            else: f += [[a, b, d], [b, e, d]]
    f = np.array(f); core = np.broadcast_to(core, v.shape) if np.ndim(core) == 1 else core.reshape(-1, 3)
    v, f = outward(v, f, core)
    n = np.zeros_like(v); fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    for q in range(3): np.add.at(n, f[:, q], fn)
    n = unit(n); rim = [(0, j) for j in range(c)] + [(i, c - 1) for i in range(1, r)] + [(r - 1, j) for j in range(c - 2, -1, -1)] + [(i, 0) for i in range(r - 2, 0, -1)]
    ri = np.array([i * c + j for i, j in rim]); m = len(v)
    v2 = np.vstack([v, v - n * thick]); f2 = np.vstack([f, f[:, ::-1] + m]); side = []
    for a, b in zip(ri, np.roll(ri, -1)): side += [[a, b, b + m], [a, b + m, a + m]]
    side = np.array(side); mid = v[ri].mean(0); c_ = v2[side].mean(1); nn = np.cross(v2[side[:, 1]] - v2[side[:, 0]], v2[side[:, 2]] - v2[side[:, 0]])
    bad = (nn * (c_ - mid)).sum(1) < 0; side[bad] = side[bad][:, ::-1]
    return v2, np.vstack([f2, side]), v[ri], n[ri]


def tube(rings, caps=(True, True)):
    """rings (rows, k, 3) of the same number of corners"""
    r, k = rings.shape[:2]; v = rings.reshape(-1, 3); f = []; core = rings.mean(1).repeat(k, 0)
    for i in range(r - 1):
        for j in range(k):
            a, b = i * k + j, i * k + (j + 1) % k; f += [[a, b, b + k], [a, b + k, a + k]] if j % 2 else [[a, b, a + k], [b, b + k, a + k]]
    v, f = outward(v, np.array(f), core); F = [f]
    for q, (i, on) in enumerate(((0, caps[0]), (r - 1, caps[1]))):
        if not on: continue
        c = len(v); v = np.vstack([v, rings[i].mean(0)]); g = np.array([[c, i * k + j, i * k + (j + 1) % k] for j in range(k)])
        o = rings[1].mean(0) if q == 0 else rings[r - 2].mean(0); nn = np.cross(v[g[:, 1]] - v[g[:, 0]], v[g[:, 2]] - v[g[:, 0]]); bad = (nn * (v[c] - o)).sum(1) < 0; g[bad] = g[bad][:, ::-1]; F.append(g)
    return v, np.vstack(F)


class Limb:
    """places on and above the skin around a bone: angle 0 looks to `front`, t runs along the bone"""
    def __init__(self, body, a, b, front, far=.30):
        self.body, self.a, self.b = body, np.asarray(a, float), np.asarray(b, float); self.ax = unit(self.b - self.a)
        f = np.asarray(front, float); self.f = unit(f - (f @ self.ax) * self.ax); self.s = np.cross(self.ax, self.f); self.far = far

    def mid(self, t): return self.a + (self.b - self.a) * t

    def out(self, ang): return np.cos(np.radians(ang)) * self.f + np.sin(np.radians(ang)) * self.s

    def at(self, ang, t, lift=0., floor=.0):
        o = self.mid(t); d = self.out(ang); h = self.body.ray(o, d, self.far); r = max(np.linalg.norm(h - o) if h is not None else floor, floor)
        return o + d * (r + lift)

    def net(self, angs, lo, hi, rows, lift, dent=.0042):
        """lo, hi: where the plate begins and ends along the bone for every angle; lift(u, w): height over the skin, u along 0..1, w across -1..1"""
        P = np.zeros((rows, len(angs), 3)); C = np.zeros_like(P); w = np.linspace(-1, 1, len(angs))
        R = np.zeros((rows, len(angs)))
        for i in range(rows):
            for j, an in enumerate(angs):
                u = i / (rows - 1); t = lo[j] + (hi[j] - lo[j]) * u; C[i, j] = self.mid(t)
                R[i, j] = np.linalg.norm(self.at(an, t) - C[i, j])
        for _ in range(2):                                    # plates bridge the small hollows of the skin
            Q = np.pad(R, 1, mode='edge'); R = np.maximum(R, (Q[:-2, 1:-1] + Q[2:, 1:-1] + Q[1:-1, :-2] + Q[1:-1, 2:]) / 4)
        for i in range(rows):
            for j, an in enumerate(angs):
                inside = 0 < i < rows - 1 and 0 < j < len(angs) - 1                                         # hammered: no two planes alike
                P[i, j] = C[i, j] + self.out(an) * (R[i, j] + lift(i / (rows - 1), w[j]) + (dent * np.sin(i * 12.9 + j * 78.2 + 1.7) if inside else 0)) + (self.ax * dent * 1.6 * np.sin(i * 39.3 + j * 11.1) if inside else 0)
        return P, C
