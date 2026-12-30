"""Small mesh tools shared by the makers."""
import numpy as np


def tri(faces):
    out = []
    for f in faces:
        for k in range(1, len(f) - 1):
            out.append([f[0], f[k], f[k + 1]])
    return np.array(out, int)


def normals(v, f):
    n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    out = np.zeros_like(v)
    for k in range(3):
        np.add.at(out, f[:, k], n)
    return out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-12)


def compact(v, f, *more):
    u, inv = np.unique(f, return_inverse=True)
    return (v[u], inv.reshape(f.shape)) + tuple(m[u] for m in more) + (u,)


def flat(v, f, *more):
    """every face gets its own corners, so it is lit as one plane"""
    i = f.reshape(-1)
    n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    return (v[i], np.arange(len(i)).reshape(-1, 3), np.repeat(n, 3, 0)) + tuple(m[i] for m in more)


def outward(v, f):
    """every closed piece shows its outside"""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    _, i = np.unique(np.round(v, 6), axis=0, return_inverse=True); g = i.reshape(-1)[f]; m = g.max() + 1
    e = np.vstack([g[:, [0, 1]], g[:, [1, 2]], g[:, [2, 0]]]); _, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (m, m)), directed=False); lf = lab[g[:, 0]]; k = lab.max() + 1
    u, n = np.unique(np.sort(e, 1), axis=0, return_counts=True); closed = np.ones(k, bool); closed[lab[u[n != 2, 0]]] = False
    c = np.stack([np.bincount(lf, v[f].mean(1)[:, q], k) for q in range(3)], 1) / np.maximum(np.bincount(lf, minlength=k), 1)[:, None]; w = v[f] - c[lf][:, None]
    vol = np.bincount(lf, np.einsum('ij,ij->i', w[:, 0], np.cross(w[:, 1], w[:, 2])), k); turn = (closed & (vol < 0))[lf]; f = f.copy(); f[turn] = f[turn][:, ::-1]; return f


def creased(v, f, angle=38, *more):
    """smooth inside a plane, sharp where two planes meet at more than `angle`"""
    f = outward(v, f)
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    area = np.linalg.norm(fn, axis=1, keepdims=True)
    un = fn / np.maximum(area, 1e-12)
    c = np.cos(np.radians(angle))
    corner = [[] for _ in range(len(v))]
    for fi, t in enumerate(f):
        for k in range(3):
            corner[t[k]].append((fi, k))
    nv, nn, src, nf = [], [], [], np.zeros_like(f)
    for vi, cs in enumerate(corner):
        left = list(cs)
        while left:
            grp = [left.pop(0)]
            grew = True
            while grew:
                grew = False
                for x in list(left):
                    if any((un[x[0]] @ un[y[0]]) > c for y in grp):
                        grp.append(x); left.remove(x); grew = True
            s = sum(fn[x[0]] for x in grp)
            for fi, k in grp:
                nf[fi, k] = len(nv)
            nv.append(v[vi]); src.append(vi); nn.append(s / max(np.linalg.norm(s), 1e-12))
    src = np.array(src)
    return (np.array(nv), nf, np.array(nn)) + tuple(m[src] for m in more)


def top4(W):
    if W.shape[1] < 4: W = np.c_[W, np.zeros((len(W), 4 - W.shape[1]))]
    j = np.argsort(-W, axis=1, kind="stable")[:, :4]
    w = np.take_along_axis(W, j, 1)
    s = w.sum(1, keepdims=True); s[s == 0] = 1
    return j, w / s


def openness(v, n, f, rays=48, far=0.6, seed=1, shell=None):
    """how much sky a place sees: 1 open, 0 closed in. Rays against the mesh (or `shell` = (v,f))."""
    from mathutils.bvhtree import BVHTree
    from mathutils import Vector
    if len(v) > 2500:                                    # soft enough to be measured at every few points only
        from scipy.spatial import cKDTree
        pick = np.random.default_rng(2).permutation(len(v))[:max(2000, len(v) // 6)]
        o = openness(v[pick], n[pick], f, rays, far, seed, shell if shell else (v, f))
        d, i = cKDTree(np.c_[v[pick], n[pick] * .02]).query(np.c_[v, n * .02], k=4); w = 1 / (d + .002) ** 2
        return (o[i] * w).sum(1) / w.sum(1)
    sv, sf = shell if shell else (v, f)
    t = BVHTree.FromPolygons([Vector(p) for p in sv], [tuple(int(i) for i in q) for q in sf])
    rng = np.random.default_rng(seed)
    d = rng.normal(size=(rays, 3)); d /= np.linalg.norm(d, axis=1, keepdims=True)
    out = np.zeros(len(v))
    for i in range(len(v)):
        a = d @ n[i]
        dd = np.where(a[:, None] < 0, -d, d); a = np.abs(a)
        o = Vector(v[i] + n[i] * 0.004)
        s = 0.0
        for q, w in zip(dd, a):
            h = t.ray_cast(o, Vector(q), far)
            s += w * (1.0 if h[0] is None else (h[3] / far) ** 0.7)
        out[i] = s / a.sum()
    return out


def hexc(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)]) / 255


def mix(a, b, t):
    t = np.asarray(t)
    if t.ndim == 1: t = t[:, None]
    return a * (1 - t) + b * t


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
