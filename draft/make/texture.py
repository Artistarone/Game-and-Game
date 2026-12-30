"""Paints straight onto the body: every dot of the texture knows its place on the figure."""
import numpy as np
from scipy import ndimage


def spread(uv, tri_uv, attrs, tri_v, size):
    """uv: texture places; tri_uv, tri_v: triangles in texture and in space; attrs: (n,k) values per vertex.
    returns (size,size,k) values and the mask of covered dots"""
    k = attrs.shape[1]
    out = np.zeros((size, size, k), np.float32); hit = np.zeros((size, size), bool); who = np.full((size, size), -1, np.int32)
    q = np.c_[uv[:, 0] * size, (1 - uv[:, 1]) * size] - .5
    for t in range(len(tri_uv)):
        a, b, c = q[tri_uv[t]]
        x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int) - 1
        x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + 2
        x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, size), min(y1, size)
        d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-9: continue
        X, Y = np.meshgrid(np.arange(x0, x1), np.arange(y0, y1))
        w1 = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / d
        w2 = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / d
        w0 = 1 - w1 - w2
        m = (w0 > -.02) & (w1 > -.02) & (w2 > -.02)
        if not m.any(): continue
        yy, xx = Y[m], X[m]
        A = attrs[tri_v[t]]
        out[yy, xx] = w0[m][:, None] * A[0] + w1[m][:, None] * A[1] + w2[m][:, None] * A[2]
        hit[yy, xx] = True; who[yy, xx] = t
    return out, hit, who


def bleed(img, hit, px=12):
    """carries the colour a little over the seams"""
    d, i = ndimage.distance_transform_edt(~hit, return_indices=True)
    r = img[i[0], i[1]]
    far = d > px
    r[far] = img[hit].mean(0)
    return r
