"""The mountain that gets up: body, head, and for front and hind each a thigh, a shin and a foot, as rigid pieces of rock.
Its own space: metres, Y up, it looks towards -Z, y = 0 is the plain it lies on.  Everything is sculpted at 1 : 100, so that the tools made for animals fit.
Writes land/hill_*.glb (UV = distance to the nearest edges, see hill.gdshader), land/hill.f32 (its heights, 1 m apart), land/legs.json (the skin of the legs, for climbing), land/hill.json (what grows on it).
    python mountain.py [body head front hind heights]"""
import json, sys, time
import numpy as np
import planes as P, meshes as M
from clay import Clay, thin
from gltf import Glb
from meshes import step, mix
from land import noise2
OUT = '/home/user/Game-and-Game/draft/game/land'
K = 100.
THIGH, SHIN, ANKLE = 58., 56., 14.                                                    # hip to knee, knee to ankle, ankle to sole
HIP = {'front': (92., -6., -80.), 'hind': (92., -6., 98.)}
LIES = {'front': (114., 14., -92.), 'hind': (114., 14., 110.)}
PATHS = [[(98, 26, -80), (88, 28, -83), (76, 33, -88), (64, 43, -96), (52, 51, -105), (38, 54, -114), (16, 56, -128)], [(98, 26, 98), (91, 28, 94), (84, 42, 62), (72, 55, 28), (62, 58, 4), (58, 57, -40), (46, 54, -92), (20, 56, -122)]]          # ways up from the four shoulders to the neck, both sides alike
BOWL = (0., 61., -170.)                                                              # the crown: a small meadow between the two ridges of its head
X0, X1, Z0, Z1 = -150, 150, -240, 180
t0 = time.time(); say = lambda *a: print(round(time.time() - t0, 1), *a, flush=True)


def crag(x, z, cx, cz, H, n, s0, s1, seed):
    """a peak with straight edges: as many flat sides as n, each with its own slope"""
    r = np.random.default_rng(seed); a = (np.arange(n) + r.uniform(-.30, .30, n)) * 2 * np.pi / n; k = r.uniform(s0, s1, n); return H - np.max([k[i] * (np.sin(a[i]) * (x - cx) + np.cos(a[i]) * (z - cz)) for i in range(n)], 0)


SIDES = [(a + d, k) for a, d, k in zip(np.linspace(0, 2 * np.pi, 17)[:-1], np.random.default_rng(12).uniform(-.10, .10, 16), np.random.default_rng(13).uniform(.90, 1.06, 16))]


def oval(x, z):
    """1 at the rim of its body, which has straight sides"""
    z = z - 8; return np.max([(np.sin(a) * x / 118 + np.cos(a) * z / 150) / k for a, k in SIDES], 0)


def along(x, z, pts, half, soft):
    """a made path: its height, and how much it counts at a place"""
    best = np.full(np.shape(x), 1e9); h = np.zeros(np.shape(x)); X = np.abs(x)
    for a, b in zip(pts[:-1], pts[1:]):
        a, b = np.array(a, float), np.array(b, float); d = b - a; L = d[0] ** 2 + d[2] ** 2; t = np.clip(((X - a[0]) * d[0] + (z - a[2]) * d[2]) / L, 0, 1); q = np.hypot(X - a[0] - t * d[0], z - a[2] - t * d[2]); k = q < best; best = np.where(k, q, best); h = np.where(k, a[1] + t * d[1], h)
    return h, step(half + soft, half, best)


def rough(x, z): return 7 * noise2(x, z, 46, 51) + 4 * noise2(x, z, 21, 52) - np.abs(noise2(x, z, 62, 53)) * 14 + 4


def top_body(x, z):
    r = oval(x, z); flat = 58 + 3.2 * noise2(x, z, 34, 54) + 1.2 * noise2(x, z, 13, 55); cliff = step(1.0, .82, r + .05 * noise2(x, z, 30, 57) + .07 * (np.abs(noise2(x, z, 19, 66)) - .25)); y = 10 + 6 * noise2(x, z, 26, 56) + (flat - 10) * cliff
    y = y + 9 * np.abs(noise2(x, z, 30, 65)) * cliff * (1 - cliff) * 4                                              # buttresses in the cliffs
    peaks = np.maximum.reduce([crag(x, z, -6, 40, 180, 7, 1.75, 2.9, 1), crag(x, z, -30, 66, 146, 6, 2.0, 3.2, 2), crag(x, z, 22, 14, 140, 6, 2.0, 3.0, 3), crag(x, z, 28, -24, 122, 6, 1.9, 3.1, 4), crag(x, z, -44, 100, 112, 6, 1.7, 2.9, 5), crag(x, z, 38, 88, 104, 6, 1.7, 2.6, 6), crag(x, z, -40, -14, 98, 5, 1.7, 2.8, 7), crag(x, z, 58, 40, 84, 5, 1.6, 2.6, 8), crag(x, z, -66, 50, 88, 5, 1.7, 2.7, 9)]); peaks = peaks + rough(x, z) * step(60, 80, peaks)
    y = np.maximum(y, peaks); neck = 55 * step(50, 28, np.abs(x)) * step(-172, -140, z) * step(-60, -96, z); y = np.maximum(y, neck)
    for p in PATHS: h, w = along(x, z, p, 9., 11.); y = y * (1 - w) + h * w
    return y - 60 * step(1.0, 1.10, r) * step(47, 60, np.abs(x) + 200 * step(-100, -60, z))


def low_body(x, z):
    r = oval(x, z); neck = step(46, 30, np.abs(x)) * step(-96, -130, z); y = -7 - 26 * np.clip(1 - r * r, 0, 1) ** .8 + 7 * noise2(x, z, 34, 58) - np.abs(noise2(x, z, 52, 59)) * 16; return y * (1 - neck)


def slab(lo, hi, top, low, st):
    """clay between two sheets"""
    c = Clay(np.array(lo) / K, np.array(hi) / K, st / K); ax = [c.lo[i] + c.step * np.arange(c.n[i]) for i in range(3)]; x, z = np.meshgrid(ax[0] * K, ax[2] * K, indexing='ij'); T, L = top(x, z), low(x, z); e = 1.5
    st_ = lambda f, y: 1 / np.sqrt(1 + ((f(x + e, z) - f(x - e, z)) / 2 / e) ** 2 + ((f(x, z + e) - f(x, z - e)) / 2 / e) ** 2)
    kt, kl = np.maximum(st_(top, T), .25), np.maximum(st_(low, L), .25); Y = ax[1][None, :, None] * K; c.d = (np.maximum((Y - T[:, None]) * kt[:, None], (L[:, None] - Y) * kl[:, None]) / K).astype(np.float32); return c


def finish(name, v, f, count, size, faces, strength=.95, seed=3, edge=9., ao=.30, flat=.8):
    """clay turned into cut rock.  strength, size: number or a function of the place (metres)"""
    pick = lambda q: q(v * K) if callable(q) else np.full(len(v), float(q))
    from scipy.spatial import cKDTree
    c, lab = P.carve(v, f, count, pick(strength), size=(pick(size) / K)[f].mean(1), spread=1.15, soften=0, seed=seed); fn = np.cross(c[f[:, 1]] - c[f[:, 0]], c[f[:, 2]] - c[f[:, 0]]); m0 = c[f].mean(1); ln = np.zeros((lab.max() + 1, 3)); np.add.at(ln, lab, fn); ln /= np.maximum(np.linalg.norm(ln, axis=1, keepdims=True), 1e-12); u0 = fn / np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
    v, f = thin(c, f, faces); fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); u1 = fn / np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
    _, i = cKDTree(np.c_[m0, u0 * .06]).query(np.c_[v[f].mean(1), u1 * .06], k=9); near = lab[i]; own = np.array([np.bincount(r).argmax() for r in near])          # to which plane every triangle belongs
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); ar = np.linalg.norm(fn, axis=1); k = ar > 1e-10; f, fn, ar, own = f[k], fn[k], ar[k], own[k]; un = fn / ar[:, None]; pn = ln[own]
    # which edges are sharp
    e = np.sort(np.stack([f[:, [1, 2]], f[:, [2, 0]], f[:, [0, 1]]], 1).reshape(-1, 2), 1); u, inv, cnt = np.unique(e, axis=0, return_inverse=True, return_counts=True); inv = inv.reshape(-1); o = np.argsort(inv, kind='stable'); first = np.r_[0, np.cumsum(cnt)[:-1]]; two = cnt == 2
    a_, b_ = o[first] // 3, o[np.minimum(first + 1, len(o) - 1)] // 3; bend = np.where(two & (own[a_] != own[b_]), np.degrees(np.arccos(np.clip((pn[a_] * pn[b_]).sum(1), -1, 1))), 0.); sharp = step(edge, edge + 24, bend)[inv].reshape(-1, 3)
    p = v[f] * K; hgt = np.stack([2 * .5 * ar * K * K / np.maximum(np.linalg.norm(p[:, (i + 2) % 3] - p[:, (i + 1) % 3], axis=1), 1e-6) for i in range(3)], 1)          # height of every corner over the edge across from it
    D = np.full((len(f), 3, 3), 0.)
    for i in range(3): D[:, i, i] = hgt[:, i]
    D += np.where(sharp > .001, (1 - sharp) * .9, 60.)[:, None, :]                                                     # soft edges begin to be drawn only when they are thick, flat ones never
    # inside a plane the light hardly changes
    n = np.zeros((len(f), 3, 3)); acc = {}
    for i, t in enumerate(f):
        for q in range(3): acc[(t[q], own[i])] = acc.get((t[q], own[i]), 0) + fn[i]
    for i, t in enumerate(f):
        for q in range(3): w = acc[(t[q], own[i])]; w = w / max(np.linalg.norm(w), 1e-12) * (1 - flat) + pn[i] * flat; n[i, q] = w / max(np.linalg.norm(w), 1e-12)
    sn = M.normals(v, f); op = np.nan_to_num(M.openness(v, sn, f, 24, ao), nan=.8); rng = np.random.default_rng(seed)
    tone = rng.uniform(0, 1, lab.max() + 1)[own]
    say(name, 'corners', len(v), 'faces', len(f), 'planes', len(np.unique(own)))
    return dict(v=p.reshape(-1, 3), f=np.arange(len(f) * 3).reshape(-1, 3), n=n.reshape(-1, 3), c=np.c_[np.repeat(tone, 3), np.zeros(len(f) * 3), np.zeros(len(f) * 3), np.clip(op[f].reshape(-1), 0, 1)], uv=D[:, :, :2].reshape(-1, 2), uv2=np.c_[D[:, :, 2].reshape(-1), np.repeat(tone, 3)])


def save(name, m):
    b = Glb(); m['mat'] = b.material('rock'); b.roots.append(b.node(name=name, mesh=b.mesh(name, [m]))); b.save(f'{OUT}/hill_{name}.glb')


def body():
    c = slab((-136, -46, -176), (136, 186, 172), top_body, low_body, 2.2); rng = np.random.default_rng(4)
    for _ in range(46):                                                                 # slabs that hang from its belly and out of its flanks
        a = rng.uniform(0, 2 * np.pi); r = rng.uniform(.55, 1.0); x, z = 116 * r * np.cos(a), 8 + 146 * r * np.sin(a); y = low_body(x, z); c.ball(np.array([x, y + 2, z]) / K, np.array([rng.uniform(9, 20), rng.uniform(5, 13), rng.uniform(9, 20)]) / K, .05, both=False)
    v, f = c.skin(); say('body clay', len(v)); onpath = lambda p: np.maximum.reduce([along(p[:, 0], p[:, 2], q, 10., 12.)[1] for q in PATHS]) * step(-5, 12, p[:, 1])
    m = finish('body', v, f, 800, lambda p: 27 - 11 * step(46, 62, p[:, 1]) * step(80, 64, p[:, 1]), 24000, lambda p: .96 - .50 * onpath(p), 3); save('body', m); return m


def head():
    """an old blunt head with a heavy brow and two horns of rock, one of them broken; the crown between them is a meadow"""
    c = Clay(np.array([-78, -24, -250]) / K, np.array([78, 128, -84]) / K, 1.4 / K); q = lambda *a: np.array(a, float) / K; one = dict(both=False); rng = np.random.default_rng(8)
    c.ball(q(0, 32, -160), q(47, 31, 52), .06, **one); c.limb([q(0, 28, -165), q(0, 26, -124), q(0, 24, -92)], [.40, .43, .46], [.29, .30, .31], .08, **one)                        # skull and neck
    c.limb([q(0, 27, -186), q(0, 23, -214), q(0, 20, -231)], [.33, .285, .235], [.21, .175, .135], .06, side=(1, 0, 0), **one)                                              # muzzle
    c.limb([q(0, 5, -160), q(0, 4, -200), q(0, 5, -224)], [.34, .28, .20], [.12, .105, .08], .035, **one)                                                                      # lower jaw
    c.ball(q(29, 47, -199), q(21, 8.5, 14), .035, turn=turned(.10, .35, -.20)); c.ball(q(38, 20, -182), q(14, 17, 24), .05); c.limb([q(0, 50, -184), q(0, 41, -212), q(0, 31, -231)], [.13, .11, .10], [.07, .06, .05], .04, **one)          # brows, cheeks, the bridge of its nose
    for m in (1, -1): c.ball(q(m * 30.5, 34.5, -210.5), q(11, 10, 9.5), .02, cut=True, **one); c.limb([q(m * 9, 30, -238), q(m * 15.5, 25, -233), q(m * 19, 19.5, -228)], [.010, .020, .008], [.030, .035, .03], .008, side=(0, 1, 0), cut=True, **one)              # hollows for the eyes, slits of its nose
    xs = np.linspace(-1, 1, 23); lip = [q(34 * np.sin(t * 1.45), 13.5 - 6.0 * t * t, -197 - 34 * np.cos(t * 1.45)) for t in xs]; c.limb(lip, .055, .008, .008, side=(0, 0, 1), cut=True, **one)          # its mouth
    n = plane_cuts(c, [((0, .94, -.34), (0, 44, -222)), ((.62, .30, -.72), (30, 26, -226)), ((-.62, .30, -.72), (-30, 26, -226)), ((.93, .28, -.22), (50, 34, -176)), ((-.93, .28, -.22), (-50, 34, -176)), ((0, .10, -1), (0, 20, -231)), ((.40, .20, -.86), (14, 22, -232)), ((-.36, .24, -.88), (-14, 22, -232)), ((.86, -.42, -.28), (36, 0, -200)), ((-.86, -.42, -.28), (-36, 0, -200)), ((0, -1, -.10), (0, -6.5, -200))]); say('head cuts', n)
    # horns like needles of rock, straight-sided; the right one has broken off long ago
    for m, pts, rr in ((1, [(33, 46, -160), (49, 70, -154), (62, 96, -138), (64, 122, -112)], [.175, .150, .112, .030]), (-1, [(-33, 46, -160), (-49, 69, -154), (-58, 86, -145)], [.175, .152, .128])):
        h = Clay(c.lo, c.lo + c.step * (c.n - 1), c.step); h.limb([q(*p_) for p_ in pts], rr, np.array(rr) * 1.12, .04, **one); r_ = np.random.default_rng(3 + m); a_ = np.array(pts[-1], float) - pts[0]; a_ /= np.linalg.norm(a_); e1 = np.cross(a_, [0, 0, 1.]); e1 /= np.linalg.norm(e1); e2 = np.cross(a_, e1); mid = (np.array(pts[0], float) + pts[-1]) / 2
        plane_cuts(h, [((e1 * np.cos(t) + e2 * np.sin(t)) + a_ * r_.uniform(.10, .16), mid + (e1 * np.cos(t) + e2 * np.sin(t)) * 100 * (rr[1] + rr[2]) / 2 * r_.uniform(.90, 1.06)) for t in np.arange(6) * np.pi / 3 + r_.uniform(-.2, .2, 6)] + ([((-.30, .80, .35), (-55, 81, -148))] if m < 0 else [])); n_ = min(len(h.d), len(c.d)); s_ = .03; k_ = np.clip(.5 + .5 * (c.d - h.d) / s_, 0, 1); c.d = (c.d * (1 - k_) + h.d * k_ - s_ * k_ * (1 - k_)).astype(np.float32)
    ax = [c.lo[i] + c.step * np.arange(c.n[i]) for i in range(3)]; X, Y, Z = np.meshgrid(*[a * K for a in ax], indexing='ij'); d = np.hypot(X, (Z - BOWL[2]) * .82); w = step(27, 15, d); H = BOWL[1] + 1.0 * noise2(X, Z, 9, 60); c.d = np.where((w > 0) & (Y > 30), c.d * (1 - w) + (Y - H) / K * w, c.d).astype(np.float32)          # the bowl
    h, w = along(X, Z, [(16, 56, -112), (4, 58, -140), (0, 61, -160)], 9., 9.); c.d = np.where((w > 0) & (Y > 30), c.d * (1 - w) + (Y - h) / K * w, c.d).astype(np.float32)
    for _ in range(22): a = rng.uniform(-2.2, 2.2); x, z = 35 * np.sin(a), -186 - 30 * np.cos(a); c.ball(q(x, rng.uniform(-6, -1), z), q(rng.uniform(5, 10), rng.uniform(4, 9), rng.uniform(5, 10)), .03, **one)          # a beard of stones
    v, f = c.skin(); say('head clay', len(v)); m = finish('head', v, f, 360, lambda p: 15 - 6 * step(-190, -205, p[:, 2]), 11000, lambda p: .94 - .45 * step(26, 14, np.hypot(p[:, 0], p[:, 2] - BOWL[2])) * step(40, 52, p[:, 1]), 5); save('head', m); return m


def turned(x, y, z):
    a, b, c = np.array([[1, 0, 0], [0, np.cos(x), -np.sin(x)], [0, np.sin(x), np.cos(x)]]), np.array([[np.cos(y), 0, np.sin(y)], [0, 1, 0], [-np.sin(y), 0, np.cos(y)]]), np.array([[np.cos(z), -np.sin(z), 0], [np.sin(z), np.cos(z), 0], [0, 0, 1]]); return b @ a @ c


def plane_cuts(c, cuts):
    """straight strokes of the chisel: everything beyond a plane goes"""
    ax = [c.lo[i] + c.step * np.arange(c.n[i]) for i in range(3)]; was = (c.d < 0).sum()
    for n, p in cuts: n = np.array(n, float); n /= np.linalg.norm(n); o = n @ (np.array(p, float) / K); c.d = np.maximum(c.d, (n[0] * ax[0][:, None, None] + n[1] * ax[1][None, :, None] + n[2] * ax[2][None, None, :] - o).astype(np.float32))
    return was - (c.d < 0).sum()


def leg(kind):
    rng = np.random.default_rng(11 if kind == 'front' else 23); out = {}; fr = kind == 'front'
    def knobs(c, n, y0, y1, rad, r0, r1):
        for _ in range(n): a = rng.uniform(0, 2 * np.pi); y = rng.uniform(y0, y1); q = rad(y) - 1.5; c.ball(np.array([q * np.sin(a), y, q * np.cos(a)]) / K, np.array([rng.uniform(r0, r1), rng.uniform(r0, r1) * 1.25, rng.uniform(r0, r1)]) / K, .022, both=False)
    def hew(c, r, y0, y1, n, z0=0.):
        plane_cuts(c, [((np.sin(t) * np.cos(p_), np.sin(p_), np.cos(t) * np.cos(p_)), (np.sin(t) * r * k_, y_, z0 + np.cos(t) * r * k_)) for t, p_, k_, y_ in zip(np.arange(n) * 2.399 + rng.uniform(-.2, .2, n), rng.uniform(-.20, .20, n), rng.uniform(.80, .97, n), rng.uniform(y0, y1, n))])
    s = 1.5; c = Clay(np.array([-46, -90, -48]) / K, np.array([46, 44, 48]) / K, s / K); c.limb([(0, .12, .0), (0, -.08, -.01), (0, -.30, -.02), (0, -THIGH / K, -.02)], [.29, .285, .245, .215], [.33, .315, .255, .225], .06, both=False)
    c.ball((0, .02, 0), (.31, .30, .35), .10, both=False); c.ball((0, -THIGH / K + .02, -.085 if fr else -.06), (.215, .20, .175), .05, both=False); hew(c, 29, -30, 10, 15, -1); knobs(c, 9, -42, 4, lambda y: 25 - .05 * (y + 46), 5, 9)
    v, f = c.skin(); out['thigh'] = finish(kind + ' thigh', v, f, 74, 20., 4600, .97, 7)
    c = Clay(np.array([-36, -84, -36]) / K, np.array([36, 26, 36]) / K, 1.3 / K); c.limb([(0, .06, 0), (0, -.14, .01), (0, -.34, .015), (0, -SHIN / K, 0), (0, -SHIN / K - .06, 0)], [.185, .180, .172, .205, .20], [.19, .185, .182, .215, .21], .05, both=False); hew(c, 20.5, -48, -8, 13); knobs(c, 10, -50, -8, lambda y: 18.0, 4, 7)
    v, f = c.skin(); out['shin'] = finish(kind + ' shin', v, f, 66, 16., 3800, .97, 8)
    c = Clay(np.array([-46, -24, -52]) / K, np.array([46, 22, 46]) / K, 1.25 / K); c.limb([(0, .03, 0), (0, -.05, -.02), (0, -.18, -.03)], [.21, .25, .285], [.215, .26, .305], .06, both=False)
    for a in (-.95, -.33, .33, .95): c.ball((.27 * np.sin(a), -.085, -.03 - .29 * np.cos(a)), (.105, .085, .125), .03, both=False)          # toes
    for a in (1.75, 2.6, -2.6, -1.75): c.ball((.27 * np.sin(a), -.10, -.02 - .28 * np.cos(a)), (.10, .07, .10), .03, both=False)
    ax = c.lo[1] + c.step * np.arange(c.n[1]); c.d = np.maximum(c.d, (-ANKLE / K - ax)[None, :, None]).astype(np.float32); v, f = c.skin(); out['foot'] = finish(kind + ' foot', v, f, 70, 14., 3200, .97, 9)
    for k, m in out.items(): save(f'{kind}_{k}', m)
    return out


def sheet(ms, x0, x1, z0, z1):
    """the highest place over every metre"""
    H = np.full((z1 - z0 + 1, x1 - x0 + 1), -60.)
    for m in ms:
        for a, b, c in m['v'].reshape(-1, 3, 3):
            if -150 < a[2] < -100 and abs(a[0]) > 38 and a[1] > 70: continue                   # one can walk below its horns
            d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2])
            if abs(d) < 1e-9: continue
            i0, i1 = int(np.ceil(min(a[0], b[0], c[0]))), int(np.floor(max(a[0], b[0], c[0]))); j0, j1 = int(np.ceil(min(a[2], b[2], c[2]))), int(np.floor(max(a[2], b[2], c[2]))); i0, i1, j0, j1 = max(i0, x0), min(i1, x1), max(j0, z0), min(j1, z1)
            if i1 < i0 or j1 < j0: continue
            X, Z = np.meshgrid(np.arange(i0, i1 + 1), np.arange(j0, j1 + 1)); u = ((b[2] - c[2]) * (X - c[0]) + (c[0] - b[0]) * (Z - c[2])) / d; w = ((c[2] - a[2]) * (X - c[0]) + (a[0] - c[0]) * (Z - c[2])) / d; q = (u > -.001) & (w > -.001) & (u + w < 1.001); y = np.where(q, u * a[1] + w * b[1] + (1 - u - w) * c[1], -60.); s = (slice(j0 - z0, j1 - z0 + 1), slice(i0 - x0, i1 - x0 + 1)); H[s] = np.maximum(H[s], y)
    return H


def skin_of(m, y0, y1, dy=1., na=48):
    """how far out the rock reaches from the middle line, by height and by direction (0 = +z, a quarter = +x)"""
    import bpy; from mathutils.bvhtree import BVHTree; from mathutils import Vector
    v = m['v']; t = BVHTree.FromPolygons([Vector(p) for p in v], [tuple(int(i) for i in q) for q in m['f']]); R = []
    for y in np.arange(y0, y1 + .01, dy):
        r = []
        for k in range(na): a = 2 * np.pi * k / na; d = (np.sin(a), 0, np.cos(a)); h = t.ray_cast(Vector((d[0] * 80, y, d[2] * 80)), Vector((-d[0], 0, -d[2])), 80.); r.append(0. if h[0] is None else 80 - h[3])
        R.append(r)
    return dict(y0=y0, dy=dy, na=na, r=np.round(np.array(R), 2).reshape(-1).tolist(), n=len(R))


def limbs(got):
    """thigh and shin together, as one climbs them: how far out the rock reaches, for nine bends of the knee (0 to 120 degrees), every 1.5 m from the sole up to 150, in 48 directions; the same middle line as in giant.gd"""
    import bpy; from mathutils.bvhtree import BVHTree; from mathutils import Vector; from scipy.ndimage import gaussian_filter
    out = []; rot = lambda a: np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
    for kind in ('front', 'hind'):
        sh, th = got[kind]['shin'], got[kind]['thigh']
        for bend in np.radians(np.arange(9) * 15.):
            B = rot(bend); v = np.vstack([sh['v'], (th['v'] + [0, THIGH, 0]) @ B.T]); f = np.vstack([sh['f'], th['f'] + len(sh['v'])]); t = BVHTree.FromPolygons([Vector(p) for p in v], [tuple(int(i) for i in q) for q in f]); R = np.zeros((101, 48))
            for i in range(101):
                u = i * 1.5; A = np.array([0, u - 70, 0.]); A = B @ A if u > 70 else A; Q = rot(bend * step(52, 88, u))
                for k in range(48): a = 2 * np.pi * k / 48; d = Q @ np.array([np.sin(a), 0, np.cos(a)]); h = t.ray_cast(Vector(A + d * 48), Vector(-d), 48.); R[i, k] = np.nan if h[0] is None else 48 - h[3]
            m = np.isnan(R); R[m] = np.nanmean(R) if not m.all() else 20.; out.append(gaussian_filter(R, (1.1, .8), mode=('nearest', 'wrap')))
    A = np.array(out, '<f4'); A.tofile(f'{OUT}/legs.f32'); say('limbs', A.shape, A.min(), A.max())


def folded(got):
    """the legs as they lie while it sleeps; the same bending as in giant.gd"""
    out = []; unit = lambda a: a / np.linalg.norm(a)
    for kind in ('front', 'hind'):
        for s in (1, -1):
            m = np.array([s, 1, 1.]); hip, ank = np.array(HIP[kind]) * m, np.array(LIES[kind]) * m; d = ank - hip; D = np.linalg.norm(d); d /= D; pole = unit(np.array([s * .80, .62, -.10])); o = unit(pole - d * (pole @ d)); ca = (THIGH ** 2 + D * D - SHIN ** 2) / (2 * THIGH * D); knee = hip + (d * ca + o * np.sqrt(1 - ca * ca)) * THIGH; x = unit(np.cross(d, o))
            for n, a, b in (('thigh', hip, knee), ('shin', knee, ank), ('foot', ank, None)):
                v = got[kind][n]['v'] * m
                if b is None: w = v + a
                else: y = unit(a - b); w = v @ np.stack([x, y, np.cross(x, y)]) + a
                out.append(dict(v=w))
    return out


def grows(H):
    """trees, bushes, stones and flowers of the meadow up there"""
    rng = np.random.default_rng(6); from scipy.ndimage import map_coordinates, gaussian_filter
    at = lambda x, z, G=H: map_coordinates(G, [np.atleast_1d(z) - Z0, np.atleast_1d(x) - X0], order=1, mode='nearest')[0]; S = np.hypot(*np.gradient(gaussian_filter(H, 1.2)))
    free = lambda x, z: np.maximum.reduce([along(x, z, q, 7., 5.)[1] for q in PATHS + [[(16, 56, -118), (4, 58, -140), (0, 61, -160)]]]); out = {}; used = []
    def put(kind, n, ok, lo, hi, space):
        got = []
        for _ in range(60000):
            if len(got) >= n: break
            x, z = rng.uniform(X0 + 14, X1 - 14), rng.uniform(Z0 + 10, Z1 - 14); h = float(at(x, z))
            if not ok(x, z, h, float(at(x, z, S))) or any((x - a) ** 2 + (z - b) ** 2 < max(space, c) ** 2 for a, b, c in used): continue
            got.append([x, z, rng.uniform(lo, hi), rng.uniform(0, 6.283)]); used.append((x, z, space))
        out[kind] = np.round(got, 2).tolist(); print(kind, len(got))
    bowl = lambda x, z: np.hypot(x, z - BOWL[2]); out['oak'] = [[5.5, -178.5, 1.35, .6]]; used.append((5.5, -178.5, 9.))
    wood = lambda x, z: noise2(np.array([x]), np.array([z]), 44, 71)[0]
    put('pine', 620, lambda x, z, h, s: 12 < h < 104 and s < .95 and free(np.array([x]), np.array([z]))[0] < .1 and wood(x, z) > -.12 and bowl(x, z) > 26 and not (z < -172 and abs(x) < 20), .75, 1.55, 3.9)
    put('bush', 90, lambda x, z, h, s: 14 < h < 80 and s < .7 and free(np.array([x]), np.array([z]))[0] < .5 and bowl(x, z) > 12 and not (z < -180 and abs(x) < 7), .7, 1.3, 3.0)
    put('rock', 110, lambda x, z, h, s: 14 < h < 120 and s < .9 and free(np.array([x]), np.array([z]))[0] < .3 and bowl(x, z) > 13 and not (z < -180 and abs(x) < 9), .5, 2.0, 2.6)
    json.dump(out, open(f'{OUT}/hill.json', 'w'))


if __name__ == '__main__':
    do = sys.argv[1:] or ['body', 'head', 'front', 'hind', 'heights']; import pickle; keep = '/tmp/k/hill.pkl'
    try: got = pickle.load(open(keep, 'rb'))
    except Exception: got = {}
    if 'body' in do: got['body'] = body()
    if 'head' in do: got['head'] = head()
    if 'front' in do: got['front'] = leg('front')
    if 'hind' in do: got['hind'] = leg('hind')
    pickle.dump(got, open(keep, 'wb'))
    if 'heights' in do:
        H = sheet([got['body'], got['head']], X0, X1, Z0, Z1); H.astype('<f4').tofile(f'{OUT}/hill.f32'); say('heights', H.shape, H.max()); grows(H); A = sheet([got['body'], got['head']] + folded(got), -214, 214, -240, 200)[::2, ::2]; A.astype('<f4').tofile(f'{OUT}/asleep.f32'); say('asleep', A.shape)
        limbs(got); json.dump({k: skin_of(got[k]['foot'], -ANKLE, 23) for k in ('front', 'hind')}, open(f'{OUT}/legs.json', 'w')); say('legs')
