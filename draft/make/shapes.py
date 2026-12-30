"""Hand-cut pieces: locks of hair, ribbons, bands."""
import numpy as np


def curve(pts, n):
    """a smooth line through the points (Catmull-Rom), n places along it"""
    p = np.asarray(pts, float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    t = np.linspace(0, len(p) - 3 - 1e-9, n); i = t.astype(int); u = (t - i)[:, None]
    a, b, c, d = p[i], p[i + 1], p[i + 2], p[i + 3]
    return .5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u ** 2 + (3 * b - a - 3 * c + d) * u ** 3)


def frames(p, up):
    """tangent, side and top along a line; up: wished top direction, one or per point"""
    t = np.gradient(p, axis=0); t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9)
    u = np.broadcast_to(np.asarray(up, float), p.shape)
    s = np.cross(t, u); s /= np.maximum(np.linalg.norm(s, axis=1, keepdims=True), 1e-9)
    return t, s, np.cross(s, t)


LENS = np.array([(-1, 0), (-.55, .72), (.12, 1.0), (.70, .55), (1, 0), (.45, -.45), (-.45, -.45)])
STRAP = np.array([(-1, -.5), (-1, .5), (0, .62), (1, .5), (1, -.5)])


def sweep(p, w, t, up, sect=LENS, close=True):
    """draws a cross-section along a line. w: half width, t: thickness, per point"""
    n, k = len(p), len(sect)
    _, s, u = frames(p, up)
    w = np.broadcast_to(w, n); t = np.broadcast_to(t, n)
    v = (p[:, None] + s[:, None] * (sect[None, :, 0:1] * w[:, None, None]) + u[:, None] * (sect[None, :, 1:2] * t[:, None, None])).reshape(-1, 3)
    f = []
    for i in range(n - 1):
        for j in range(k):
            a, b = i * k + j, i * k + (j + 1) % k
            f += [[a, b, b + k], [a, b + k, a + k]]
    if close:
        for r, flip in ((0, 1), (n - 1, 0)):
            c = len(v); v = np.vstack([v, p[r]])
            for j in range(k):
                a, b = r * k + j, r * k + (j + 1) % k
                f.append([c, b, a] if flip else [c, a, b])
    along = np.r_[np.repeat(np.linspace(0, 1, n), k), [0, 1] if close else []]
    return v, np.array(f)[:, ::-1], along


def join(parts):
    """list of dicts with the same arrays -> one"""
    out, base = {}, 0
    fs = []
    for p in parts:
        fs.append(p['f'] + base); base += len(p['v'])
    out['f'] = np.vstack(fs)
    for k in parts[0]:
        if k != 'f':
            out[k] = np.concatenate([p[k] for p in parts])
    return out


def noise(p, scale, seed=0):
    """soft 3D noise in -1..1"""
    q = p / scale + seed * 17.31
    i = np.floor(q).astype(np.int64); u = q - i; u = u * u * (3 - 2 * u)
    def h(a):
        x = (a[..., 0] * 374761393 + a[..., 1] * 668265263 + a[..., 2] * 2147483647 + seed * 144665) & 0xffffffff
        x = ((x ^ (x >> 13)) * 1274126177) & 0xffffffff
        return ((x ^ (x >> 16)) & 0xffff) / 32767.5 - 1
    r = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (u[..., 0] if dx else 1 - u[..., 0]) * (u[..., 1] if dy else 1 - u[..., 1]) * (u[..., 2] if dz else 1 - u[..., 2])
                r = r + w * h(i + np.array([dx, dy, dz]))
    return r


def seg_dist(p, a, b):
    """distance of points to a line piece, and how far along it"""
    d = b - a; t = np.clip(((p - a) @ d) / max(d @ d, 1e-12), 0, 1)
    return np.linalg.norm(p - (a + t[..., None] * d), axis=-1), t


def stroke(p, pts, w0, w1=None, n=24):
    """signed distance to a brush stroke along a curve, thick w0 at the start and w1 at the end"""
    c = curve(pts, n); w1 = w0 if w1 is None else w1
    best = np.full(p.shape[:-1], 1e9)
    for i in range(n - 1):
        d, t = seg_dist(p, c[i], c[i + 1])
        w = w0 + (w1 - w0) * (i + t) / (n - 1)
        best = np.minimum(best, d - w)
    return best
