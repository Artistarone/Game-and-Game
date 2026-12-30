"""Carves a smooth body into broad planes, the way a figure is cut from wood."""
import numpy as np
from scipy.sparse import coo_matrix
from scipy.spatial import cKDTree


def adjacency(f, n):
    i = np.r_[f[:, 0], f[:, 1], f[:, 2], f[:, 1], f[:, 2], f[:, 0]]
    j = np.r_[f[:, 1], f[:, 2], f[:, 0], f[:, 0], f[:, 1], f[:, 2]]
    A = coo_matrix((np.ones(len(i)), (i, j)), (n, n)).tocsr()
    A.data[:] = 1
    return A


def smooth(v, f, it=2, k=0.5, keep=None):
    A = adjacency(f, len(v)); d = np.asarray(A.sum(1)).ravel(); d[d == 0] = 1
    for _ in range(it):
        m = A @ v / d[:, None]
        s = k if keep is None else (k * (1 - keep))[:, None]
        v = v + (m - v) * s
    return v


def regions(v, f, count, spread=1.0, rounds=14, seed=3, size=None, mirror=True):
    """groups the triangles into `count` patches that are as flat as possible.
    size: wished patch size (metres) per triangle, None = everywhere the same"""
    c = v[f].mean(1)
    n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    a = np.linalg.norm(n, axis=1); n /= np.maximum(a[:, None], 1e-12)
    side = np.ones(len(f), bool)
    cc, nn = c.copy(), n.copy()
    if mirror:                                    # both halves are cut alike
        flip = c[:, 0] < 0
        cc[flip, 0] *= -1; nn[flip, 0] *= -1
    sz = np.full(len(f), 0.1) if size is None else size
    key = np.c_[nn * spread, cc / sz[:, None] * 0.55]
    rng = np.random.default_rng(seed)
    p = a / (sz ** 2); p /= p.sum()
    cen = key[rng.choice(len(f), count, replace=False, p=p)]
    for _ in range(rounds):
        lab = cKDTree(cen).query(key)[1]
        for q in range(count):
            m = lab == q
            if m.any():
                cen[q] = np.average(key[m], axis=0, weights=a[m] + 1e-9)
    if mirror:
        lab = np.where(c[:, 0] < 0, lab + count, lab)
    return lab, c, n, a


def carve(v, f, count, strength, size=None, spread=1.0, soften=2, seed=3):
    """strength: per vertex, 0 leaves the round form and 1 cuts it flat"""
    lab, c, n, a = regions(v, f, count, spread, seed=seed, size=size)
    k = lab.max() + 1
    pn, pc, pa = np.zeros((k, 3)), np.zeros((k, 3)), np.zeros(k)
    np.add.at(pn, lab, n * a[:, None]); np.add.at(pc, lab, c * a[:, None]); np.add.at(pa, lab, a)
    pc /= np.maximum(pa[:, None], 1e-12); pn /= np.maximum(np.linalg.norm(pn, axis=1, keepdims=True), 1e-12)
    out, w = np.zeros_like(v), np.zeros(len(v))
    for q in range(3):
        vi = f[:, q]; d = ((v[vi] - pc[lab]) * pn[lab]).sum(1, keepdims=True)
        np.add.at(out, vi, (v[vi] - d * pn[lab]) * a[:, None]); np.add.at(w, vi, a)
    out /= np.maximum(w[:, None], 1e-12)
    r = v + (out - v) * np.asarray(strength)[:, None]
    return smooth(r, f, soften, 0.35), lab
