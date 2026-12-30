"""Four-legged animals of the draft, all made in the same way: clay, planes, paint, hair, horns.
Space: metres, Y up, Z forward, X to the animal's left."""
import time
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree
import meshes as M, planes as P, shapes as S, texture as T, gear as G
from meshes import hexc, mix, step
from human import Body, weigh
from horse import thin, Dress

GAME = '/home/user/Game-and-Game/draft/game/models'
unit = G.unit
V = lambda *a: np.array(a, float)


def rig(R, sides):
    """R: name -> (parent, where it turns, where it ends, how thick the flesh round it is); sides: names that exist left and right"""
    names, par, head, tail, thick = [], [], [], [], []
    for sd, m in (('', 1), ('_l', 1), ('_r', -1)):
        for n, (p, a, b, r) in R.items():
            if (n in sides) != bool(sd): continue
            names.append(n + sd); q = p + sd if p in sides else p; par.append(names.index(q) if q else -1); head.append(V(*a) * [m, 1, 1]); tail.append(V(*b) * [m, 1, 1]); thick.append(r)
    return names, par, np.array(head), np.array(tail), np.array(thick)


def weights(v, f, names, head, tail, thick, high=(.62, .90, 1.35, 1.55), skip=()):
    W = np.zeros((len(v), len(names)))
    for i, n in enumerate(names):
        if n.startswith(tuple(skip) or ('\0',)): continue
        d, _ = S.seg_dist(v, head[i], tail[i]); W[:, i] = 1 / np.maximum(d / thick[i], .12) ** 7
        if n.endswith('_l'): W[v[:, 0] < -.01, i] = 0
        if n.endswith('_r'): W[v[:, 0] > .01, i] = 0
    W /= W.sum(1, keepdims=True); A = P.adjacency(f, len(v)); d = np.maximum(np.asarray(A.sum(1)), 1); B = W
    for i in range(110):
        if i < 12: W = .4 * W + .6 * (A @ W) / d
        B = .4 * B + .6 * (A @ B) / d
    k = (step(high[0], high[1], v[:, 1]) * step(high[3], high[2], v[:, 1]))[:, None]; W = W * (1 - k) + B * k
    return W / W.sum(1, keepdims=True)


class Hide:
    """what the painter sees: places on the body with everything known about them"""
    def __init__(s, p, n, op, cu, hd):
        s.p, s.n, s.open, s.curv, s.head = p, n, op, cu, hd; s.x, s.y, s.z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
        s.wob = S.noise(p, .035, 41) * .5 + S.noise(p, .012, 42) * .3; s.big = S.noise(p, .16, 43)

    def pen(s, col, pts, w0, w1, a=.9, colour=hexc('#3a1f1b'), side=.22, wob=.0020):
        """a line drawn on the flank; pts (z, y)"""
        zs, ys = [q[0] for q in pts], [q[1] for q in pts]
        k = np.where((np.abs(s.n[:, 0]) > side) & (s.z > min(zs) - .04) & (s.z < max(zs) + .04) & (s.y > min(ys) - .04) & (s.y < max(ys) + .04))[0]
        col[k] = mix(col[k], colour, step(.0016, -.0006, S.stroke(np.c_[s.z[k], s.y[k], np.zeros(len(k))], [(a_, b_, 0) for a_, b_ in pts], w0, w1) + s.wob[k] * wob) * a)


def coat(name, c, f, sn, W, names, curv, openb, tint, lab, paint, low, SZ=2048, heads=('head',), hdots=1.7):
    """every triangle is laid flat on the side it looks to, left and right on the same paper; the outer one is painted last"""
    q_ = c[f][:, :, 0].mean(1); o_ = np.lexsort((np.abs(q_), q_ > 0)); f, lab = f[o_], lab[o_]
    fn = np.cross(c[f[:, 1]] - c[f[:, 0]], c[f[:, 2]] - c[f[:, 0]]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12); m = c[f].mean(1)
    hw = W[:, [names.index(h) for h in heads]].sum(1); H = hw[f].mean(1) > .5; ax = (np.abs(fn) * [1, .72, .80]).argmax(1)
    isl = np.where(H, 5, 0) + np.where(ax == 0, 0, np.where(ax == 1, np.where(fn[:, 1] > 0, 1, 2), np.where(fn[:, 2] > 0, 3, 4)))
    isl = np.where((isl == 0) & (fn[:, 0] * m[:, 0] < 0) & (m[:, 1] < low), 10, isl)
    axes = {0: (2, 1), 1: (2, 0), 2: (2, 0), 3: (0, 1), 4: (0, 1), 10: (2, 1)}; dots = {0: 1., 1: .8, 2: .7, 3: .8, 4: .8, 10: .55}
    key = f.reshape(-1).astype(np.int64) * 16 + np.repeat(isl, 3); u, inv = np.unique(key, return_inverse=True); vi, si = u // 16, u % 16; nf = inv.reshape(-1, 3); uv = np.zeros((len(u), 2)); box = {}
    for k in np.unique(si):
        a, b = axes[k - 5 if 5 <= k < 10 else k]; g = np.abs(c[vi[si == k]]) if 0 else c[vi[si == k]].copy(); g[:, 0] = np.abs(g[:, 0]); lo, hi = g.min(0), g.max(0)
        box[k] = (a, b, lo[a], lo[b], hi[a] - lo[a], hi[b] - lo[b], (hdots if 5 <= k < 10 else 1.) * dots[k - 5 if 5 <= k < 10 else k])
    def pack(d, pad=8):
        """rows of pages, highest first"""
        out, x, y, h = {}, pad, pad, 0
        for k in sorted(box, key=lambda k_: -box[k_][5] * box[k_][6]):
            w_, h_ = box[k][4] * box[k][6] * d + pad, box[k][5] * box[k][6] * d + pad
            if x + w_ > SZ: x, y, h = pad, y + h, 0
            out[k] = (x, y); x += w_; h = max(h, h_)
            if x > SZ or y + h_ > SZ: return None
        return out
    d = 2000.
    while pack(d) is None: d *= .985
    at = pack(d)
    for k, (a, b, a0, b0, w_, h_, q) in box.items():
        s = si == k; g = c[vi[s]].copy(); g[:, 0] = np.abs(g[:, 0]); uv[s] = np.c_[(at[k][0] + (g[:, a] - a0) * d * q) / SZ, 1 - (at[k][1] + (h_ - (g[:, b] - b0)) * d * q) / SZ]
    img, hit, who = T.spread(uv, nf, np.c_[c, sn, openb, curv, hw][vi], nf, SZ); q = img[hit].astype(float); h = Hide(q[:, :3], q[:, 3:6], q[:, 6], q[:, 7], q[:, 8])
    col = paint(h); col *= (1 + tint[lab[who[hit]]] * .028)[:, None]
    im = np.zeros((SZ, SZ, 3)); im[hit] = np.clip(col, 0, 1); im = T.bleed(im, hit, 6); Image.fromarray((im * 255 + .5).astype('u1')).save(f'{GAME}/{name}_skin.png'); print('paper used at', round(d), 'dots a metre')
    return vi, nf, np.c_[uv[:, 0], 1 - uv[:, 1]]


class Beast:
    """clay (v, f) turned into the carved, painted, weighted body"""
    def __init__(s, name, v, f, R, sides, paint, faces=24000, cut=330, size=.150, keep=None, high=(.62, .90, 1.35, 1.55), low=1.1, headcut=.075, SZ=2048, bone='head', skip=('ear',), soften=1, hdots=1.7, strength=.80):
        t0 = time.time(); s.say = lambda *a: print(name, round(time.time() - t0, 1), *a); s.name = name
        v = P.smooth(v, f, 14, .5, keep=keep(v) if keep else None); v, f = thin(v, f, faces)
        s.names, s.par, s.head, s.tail, thick = rig(R, sides); s.ix = {n: i for i, n in enumerate(s.names)}; s.nb = len(s.names)
        W = weights(v, f, s.names, s.head, s.tail, thick, high, skip); H = W[:, s.ix[bone]]; leg = step(high[1] * 1.05, high[1] * .78, v[:, 1]); s.say('clay', len(v))
        curv = ((v - P.smooth(v, f, 8, .5)) * M.normals(v, f)).sum(1); curv -= P.smooth(curv[:, None], f, 30, .6)[:, 0] * .6
        sz = size - headcut * np.maximum(H, leg); c, lab = P.carve(v, f, cut, strength - .35 * H - .20 * leg, size=sz[f].mean(1), spread=1.1, soften=soften)
        fn = np.cross(c[f[:, 1]] - c[f[:, 0]], c[f[:, 2]] - c[f[:, 0]]); k = lab.max() + 1; pn = np.zeros((k, 3)); np.add.at(pn, lab, fn); pn /= np.maximum(np.linalg.norm(pn, axis=1, keepdims=True), 1e-12); vn = np.zeros_like(c)
        for q in range(3): np.add.at(vn, f[:, q], pn[lab])
        vn /= np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-9); sn = M.normals(c, f); a = (.55 * (1 - .5 * H))[:, None]; n = unit(sn * (1 - a) + vn * a)
        s.body, s.tree, s.W, s.v, s.f = Body(c, f), cKDTree(c), W, c, f; openb = np.nan_to_num(M.openness(c, sn, f, 20, .5), nan=.8); s.say('carved')
        vi, nf, uv = coat(name, c, f, sn, W, s.names, curv, openb, np.random.default_rng(5).normal(size=k), lab, paint, low, SZ, (bone,), hdots); s.say('painted')
        s.D = Dress((c, f)); s.D.prims.append(dict(name=name + '_skin', id=1, kind=0, v=c[vi], f=nf, n=n[vi], c=np.c_[np.ones((len(vi), 3)), np.clip(openb[vi] * .85 + .2, 0, 1)], W=W[vi], uv=uv))

    def one(s, m, **b):
        w = np.zeros((m, s.nb))
        for a, x in b.items(): w[:, s.ix[a]] = x
        return w

    def near(s, v): return weigh(s.tree, s.W, v)

    def at(s, y, z, m=1, far=3.):
        """the skin seen from the side"""
        return s.body.ray((m * far * .5, y, z), (-m, 0, 0), far)

    def eye(s, y, z, r, deep, iris, iris2, pupil, bone='head', look=(.9, 0, .42), glint=(.80, .52, .30), slit=None):
        for m in (1, -1):
            h = s.at(y, z, m); o = h - V(m * deep, 0, 0)
            u, w = np.meshgrid(np.linspace(0, np.pi, 14), np.linspace(0, 2 * np.pi, 21)[:-1], indexing='ij'); d = np.stack([np.sin(u) * np.cos(w), np.sin(u) * np.sin(w), np.cos(u)], -1).reshape(-1, 3)
            ff = np.array([t for i in range(13) for j in range(20) for t in ([i * 20 + j, i * 20 + j + 20, i * 20 + (j + 1) % 20], [i * 20 + (j + 1) % 20, i * 20 + j + 20, i * 20 + (j + 1) % 20 + 20])])
            cc = np.tile(hexc(iris), (len(d), 1)); cc = mix(cc, hexc(iris2), step(-.05, -.5, d[:, 1])); q = d @ unit(V(m * look[0], look[1], look[2])); cc = mix(cc, hexc(pupil), step(.80, .84, q))
            cc = mix(cc, np.ones(3), step(.955, .970, d @ unit(V(m * glint[0], glint[1], glint[2]))))
            s.D.prims.append(dict(name='eye', id=1, kind=0, v=o + d * r, f=ff, n=d, c=np.c_[cc, np.full(len(d), .9)], W=s.one(len(d), **{bone: 1.})))

    def lock(s, pts, w, t, up, i, tone, W, k=8, sh=(.30, 1, .90, .03), light=None, root=(.90, .80, .66)):
        """a lock of hair along the points"""
        q = np.linspace(0, 1, k); z = S.sweep(S.curve(pts, k), np.interp(q, [0, .30, .70, 1], sh) * w, np.interp(q, [0, .4, 1], [.5, 1, .08]) * t, up); q_ = z[2]; tn = np.clip(tone, 0, 1)
        c = mix(np.tile(tn, (len(q_), 1)), tn * np.array(root), step(.22, .0, q_) * .8 + step(.72, 1., q_) * .55)
        if light is not None: c = mix(c, light, np.exp(-((q_ - .36) / .13) ** 2) * .8)
        s.D.add('hair', z[0], z[1], c, W(z[0]) if callable(W) else W, 40, kind=2, ids=np.full(len(z[0]), 40 + i % 23), dark=.22)

    def horn(s, pts, w, colour, tip, bone='head', k=10, sides=6, i=None, flat=.85, ring=0., W=None):
        """a horn, tine or tusk: cut in planes along a line"""
        q = np.linspace(0, 1, k); a = np.linspace(0, 2 * np.pi, sides + 1)[:-1]; wd = np.interp(q, np.linspace(0, 1, len(w)), w) * (1 + ring * np.where(np.arange(k) % 2, 1, -1)); cv = S.curve(pts, k); t = unit(cv[-1] - cv[0]); up = V(0, 0, 1.) if abs(t[2]) < .8 else V(0, 1., 0)
        z = S.sweep(cv, wd, wd * flat, up, np.c_[np.cos(a), np.sin(a)]); c = mix(np.tile(hexc(colour), (len(z[2]), 1)), hexc(tip), z[2] ** 1.3)
        s.D.add('gear', z[0], z[1], c, W if W is not None else s.one(len(z[0]), **{bone: 1.}), 16, kind=1, shade=.10, **({} if i is None else dict(ids=np.full(len(z[0]), i))))
