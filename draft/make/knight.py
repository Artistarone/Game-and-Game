"""The knight, after the character sheet Artistar gave: every measure is read off that sheet.
Places are written in the sheet's own dots: (to his left, up from the ground, forward); 210 dots are one metre."""
import pickle, sys, time
import numpy as np
import meshes as M, shapes as S, gear as G, bake
from meshes import hexc, mix, step
from human import Body
from horse import Dress

K = 1 / 210.
OUT = '/home/user/film/models'
unit = G.unit
V = lambda *a: np.array(a, float)
STEEL, STEEL2, NAVY, GOLD, RED, DRED, BELT, SILVER = (hexc(x) for x in ('#8ea8c8', '#768fb2', '#4f6f96', '#ddb376', '#d64a39', '#8a2d2a', '#8a5f42', '#c9ccd2'))
GLOVE, MAIL, ARMRED, TROUSER, BLACK, SCAB, BLUE = (hexc(x) for x in ('#6e4c37', '#4c4b44', '#c9776f', '#5d5142', '#17181f', '#936747', '#4d80b4'))

# joints, in dots
J = dict(pelvis=(0, 205, 8), spine_01=(0, 225, 10), spine_02=(0, 255, 12), spine_03=(0, 285, 12), neck_01=(0, 345, 12), head=(0, 358, 14),
         clavicle=(12, 335, 6), upperarm=(58, 331, -12), lowerarm=(90, 262, -20), hand=(108, 206, -6), thigh=(29, 200, 0), calf=(47, 104, 6), foot=(49, 28, -4), ball=(60, 8, 26),
         cape_1=(0, 330, -46), cape_2=(0, 250, -58), cape_3=(0, 170, -70), cape_4=(0, 100, -82), front_1=(0, 222, 62), front_2=(0, 165, 65), front_3=(0, 112, 68), sword=(97, 186, 0))
UP = dict(pelvis=None, spine_01='pelvis', spine_02='spine_01', spine_03='spine_02', neck_01='spine_03', head='neck_01', cape_1='spine_03', cape_2='cape_1', cape_3='cape_2', cape_4='cape_3', front_1='pelvis', front_2='front_1', front_3='front_2',
          clavicle='spine_03', upperarm='clavicle', lowerarm='upperarm', hand='lowerarm', sword='hand', thigh='pelvis', calf='thigh', foot='calf', ball='foot')
PAIRS = ('clavicle', 'upperarm', 'lowerarm', 'hand', 'sword', 'thigh', 'calf', 'foot', 'ball')


def rig(hand):
    names, par, head = [], [], []
    for sd, m in (('', 1), ('_l', 1), ('_r', -1)):
        for n, p in UP.items():
            if (n in PAIRS) != bool(sd): continue
            q = p + sd if p in PAIRS else p; names.append(n + sd); par.append(names.index(q) if q else -1); head.append(V(*J[n]) * [m, 1, 1] * K)
        if sd:
            for n, p, h in hand[sd[1]]['bones']: names.append(n); par.append(names.index(p)); head.append(h)
            head[names.index('sword' + sd)] = head[names.index('middle_01' + sd)] + V(-m * 9., 2, 0) * K
    return names, par, np.array(head)


def ears(p):
    """triangles of a flat outline that runs against the clock"""
    ix, out = list(range(len(p))), []; cr = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    while len(ix) > 3:
        for k in range(len(ix)):
            i, j, l = ix[k - 1], ix[k], ix[(k + 1) % len(ix)]
            if cr(p[i], p[j], p[l]) > 1e-9 and not any(min(cr(p[i], p[j], p[q]), cr(p[j], p[l], p[q]), cr(p[l], p[i], p[q])) >= -1e-9 for q in ix if q not in (i, j, l)): out.append((i, j, l)); ix.pop(k); break
        else: ix.pop(0)
    return np.array(out + [tuple(ix)])


def extrude(poly, th, bevel=.0, ridge=0.):
    """a flat piece: outline (n,2) turned into a slab with the front at +th; ridge lifts its middle line"""
    p = np.asarray(poly, float); b_ = np.roll(p, -1, 0); a = (p[:, 0] * b_[:, 1] - p[:, 1] * b_[:, 0]).sum(); p = p if a > 0 else p[::-1]; n = len(p)
    t = ears(p)
    if bevel:
        e = np.roll(p, -1, 0) - p; no = np.c_[e[:, 1], -e[:, 0]] / np.linalg.norm(e, axis=1, keepdims=True); m = no + np.roll(no, 1, 0); m /= np.maximum((m * no).sum(1, keepdims=True), .45); q = p - m * bevel
    else: q = p
    v = np.vstack([np.c_[q, np.full(n, th)], np.c_[p, np.full(n, th * .35 if bevel else 0)], np.c_[p, np.full(n, -th * .35 if bevel else -th)], np.c_[q, np.full(n, -th)]]); f = []
    for x, y, z in t: f += [[x, y, z], [x + 3 * n, z + 3 * n, y + 3 * n]]
    for r in range(3):
        for i in range(n): j = (i + 1) % n; a_, b_ = r * n + i, r * n + j; f += [[a_, a_ + n, b_ + n], [a_, b_ + n, b_]]
    return v, np.array(f)


def place(v, o, x, y, z): return np.asarray(o, float) + v[:, :1] * x + v[:, 1:2] * y + v[:, 2:3] * z


def make(view='all'):
    human = pickle.load(open(f'{OUT}/human.pkl', 'rb')); hand = hands(human); names, par, head = rig(hand); nb = len(names); ix = {n: i for i, n in enumerate(names)}
    ball = np.array([[0, -9., 0], [0, -9, .1], [.1, -9, 0]]); D = Dress((ball, np.array([[0, 1, 2]]))); groups = []
    def on(**b):
        def w(v_):
            r = np.zeros((len(v_), nb))
            for a, x in b.items(): r[:, ix[a]] = x
            return r
        return w
    def between(a, b, p, q):
        """bone a at place p, bone b at place q, soft in the middle"""
        p, q = V(*p) * K, V(*q) * K; d = q - p
        def w(v_):
            t = step(0, 1, ((v_ - p) @ d) / (d @ d)); r = np.zeros((len(v_), nb)); r[:, ix[a]] = 1 - t; r[:, ix[b]] += t; return r
        return w
    tag = ['body']
    part = ['trunk']; dice = np.random.default_rng(11)
    def put(v_, f_, colour, W, kind=1, crease=14, name='gear', jit=None, **k):
        v_, f_ = np.asarray(v_, float) * K, np.asarray(f_); jit = (.15 if colour is GOLD else .07 if kind == 1 and name == 'gear' and np.ndim(colour) == 1 and max(colour) > .3 else 0) if jit is None else jit; w_ = W(v_)
        if jit:                                                                                                    # every plane its own shade of the paint
            f_ = M.outward(v_, f_)
        n0 = len(D.prims)
        if jit: n = len(f_); t = 1 + np.repeat(dice.normal(0, jit, n // 2 + 1), 2)[:n] + dice.normal(0, jit * .35, n); colour = np.repeat(colour[None] * np.clip(t, .8, 1.2)[:, None], 3, 0); w_ = w_[f_].reshape(-1, nb); v_ = v_[f_].reshape(-1, 3); f_ = np.arange(3 * n).reshape(-1, 3)
        D.add(name, v_, f_, colour, w_, crease, kind=kind, **{'shade': .10 if kind == 1 else .04, **k})
        for q in D.prims[n0:]: q['tag'] = tag[0]; q['part'] = part[0]
    def plate(grid, core, colour, W, trim=None, th=2.0, edge=GOLD, thick=2.0, lift=.8, **k):
        v_, f_, r_, n_ = G.net(np.asarray(grid, float), np.asarray(core, float), thick); put(v_, f_, colour, W, **k)
        if trim: z_ = G.trim(r_ + n_ * lift, n_, trim, th); put(z_[0], z_[1], edge, W)
        return v_, f_
    def band(p, n, w, th, colour, W, closed=False, **k): z_ = G.trim(np.asarray(p, float), np.asarray(n, float), w, th, closed=closed); put(z_[0], z_[1], colour, W, **k)
    def pipe(a, b, ra, rb, colour, W, k=9, rows=2, bulge=0., front=(0, 0, 1.), phase=.0, caps=(True, True), flat=1., **kw):
        a, b = V(*a), V(*b); t = unit(b - a); f_ = unit(V(*front) - (V(*front) @ t) * t); s_ = np.cross(t, f_); an = np.linspace(0, 2 * np.pi, k + 1)[:-1] + phase; R = []
        for u in np.linspace(0, 1, rows): r = ra + (rb - ra) * u + bulge * np.sin(np.pi * u); R.append([a + (b - a) * u + (f_ * np.cos(q) * flat + s_ * np.sin(q)) * r for q in an])
        v_, f__ = G.tube(np.array(R), caps); put(v_, f__, colour, W, **kw)
    sym = lambda p, m: np.asarray(p, float) * [m, 1, 1]

    # ---------------------------------------------------------------- trunk
    lev = [345, 330, 310, 290, 268, 248, 238, 222, 205, 188]; A_ = [28, 47, 54, 55.5, 53, 46.5, 45, 47, 52, 50]; F_ = [28, 45, 53, 55, 56, 53, 50, 50, 50, 44]; B_ = [34, 44, 50, 50, 46, 42, 40, 42, 46, 42]
    def ring(v, k=20, grow=0., e=2.35):
        a, f_, b = (np.interp(v, lev[::-1], q[::-1]) + grow for q in (A_, F_, B_)); r = []
        for t in np.linspace(0, 2 * np.pi, k + 1)[:-1]:
            s, c = np.sin(t), np.cos(t); d = f_ if c > 0 else b; m = (abs(s / a) ** e + abs(c / d) ** e) ** (-1 / e); r.append((s * m, v, 11 + c * m))
        return np.array(r)
    def on_trunk(u, v, grow=0., e=2.35):
        a, f_ = (np.interp(v, lev[::-1], q[::-1]) + grow for q in (A_, F_)); return V(u, v, 11 + f_ * max(0, 1 - abs(u / a) ** e) ** (1 / e))
    spine = lambda v_: (lambda y: np.stack([np.interp(y, [215, 240, 270, 300], c) for c in ([1, .4, 0, 0], [0, .6, .3, 0], [0, 0, .7, .3], [0, 0, 0, .7])], 1))(v_[:, 1] / K)
    def trunkw(v_): r = np.zeros((len(v_), nb)); q = spine(v_); q /= q.sum(1, keepdims=True); r[:, [ix[a] for a in ('pelvis', 'spine_01', 'spine_02', 'spine_03')]] = q; return r
    v_, f_ = G.tube(np.array([ring(v, 14) for v in (345, 316, 284, 252, 236, 222, 188)])); put(v_, f_, mix(NAVY, STEEL2, .45), trunkw, jit=.09)
    v_, f_ = G.tube(np.array([ring(v, 14, -2) for v in (222, 200, 178)])); put(v_, f_, TROUSER * .7, on(pelvis=1.), kind=0)

    part[0] = 'tabard'
    # ---------------------------------------------------------------- the red cloth in front, chest and skirt in one piece
    us = np.linspace(-1, 1, 11); rows = np.linspace(338, 226, 9); wd = np.interp(rows, [226, 322, 338], [30, 38, 40]); P = np.array([[on_trunk(u * w, v, 3.2 + .8 * np.sin(u * 5 + v * .05)) for u in us] for v, w in zip(rows, wd)])
    low = lambda u: 74 + 28 * abs(u); ts = np.linspace(0, 1, 9); wl = np.interp(ts, [0, 1], [32.5, 38.5])
    Q = np.array([[V(u * w, 221 + (low(u) - 221) * t, 62.5 + 6 * t + (1.6 * np.cos(u * 9.4) + .8 * np.sin(u * 5)) * min(1, t * 3) - 3.2 * abs(u) ** 3) for u in us] for t, w in zip(ts, wl)])
    parts = []; base = 0
    for g_, wf in ((P, trunkw), (Q, None)):
        r, c = g_.shape[:2]; vv, ff, _, _ = G.net(g_, V(0, 200, -80), 1.2); parts.append((vv, ff, wf))
    vv = np.vstack([p[0] for p in parts]); ff = np.vstack([parts[0][1], parts[1][1] + len(parts[0][0])])
    def frontw(v_):
        y = v_[:, 1] / K; r = np.zeros((len(v_), nb)); r[:, [ix[a] for a in ('pelvis', 'front_1', 'front_2', 'front_3')]] = np.stack([np.interp(y, [100, 140, 195, 222], c) for c in ([0, 0, 0, 1], [0, 0, 1, 0], [0, 1, 0, 0], [1, 0, 0, 0])], 1); return r
    Wt = np.vstack([trunkw(parts[0][0] * K), frontw(parts[1][0] * K)]); x_, f2, n2, W2 = M.creased(vv * K, ff, 32, Wt)
    uv = np.c_[(x_[:, 0] / K + 45) / 90, 1 - (x_[:, 1] / K - 65) / 265]; op = np.where(x_[:, 1] / K > 224, .95, np.interp(x_[:, 1] / K, [205, 222], [1., .55])); tag[0] = 'body'
    D.prims.append(dict(name='tabard_skin', id=12, kind=0, v=x_, f=f2, n=n2, c=np.c_[np.ones((len(x_), 3)), op], W=W2, uv=uv, tag='body', part='tabard'))
    for m in (1, -1):
        p = [on_trunk(m * w, v, 4.6) for v, w in zip(np.linspace(338, 240, 8), np.interp(np.linspace(338, 240, 8), rows[::-1], wd[::-1]))]; band(p, [unit(q - V(0, q[1], -10)) for q in p], 3.7, 1.8, GOLD, trunkw)
    p = [V(-32.5, 220, 63), V(-34.5, 190, 63), V(-36.5, 145, 65), V(-38.5, 102.5, 68), V(0, 73.5, 73.5), V(38.5, 102.5, 68), V(36.5, 145, 65), V(34.5, 190, 63), V(32.5, 220, 63)]; band(p, np.tile(V(0, 0, 1.), (9, 1)), 4.1, 2.0, GOLD, frontw)

    part[0] = 'belt'
    # ---------------------------------------------------------------- belt, buckle, pouch, badge
    p = ring(231.5, 20, 3.2); band(p, p - V(0, 231.5, 11), 11.2, 2.6, BELT, trunkw, closed=True)
    belt = on(pelvis=.5, spine_01=.5); z0 = 67.5
    band([V(-13, 242, z0), V(13, 242, z0), V(13, 221, z0), V(-13, 221, z0)], np.tile(V(0, 0, 1.), (4, 1)), 2.4, 2.4, SILVER, belt, closed=True); band([V(-16, 231.5, z0 + 2.4), V(-2, 231.5, z0 + 2.4)], np.tile(V(0, 0, 1.), (2, 1)), 2.0, 1.8, SILVER, belt)
    for u in (-37, -25): o = on_trunk(u, 233, 6.1); n_ = unit(o - V(0, 233, 0)); x_ = unit(np.cross(V(0, 1, 0), n_)); an = np.linspace(0, 2 * np.pi, 9)[:-1]; v_, f_ = extrude(np.c_[np.cos(an), np.sin(an)] * 1.7, .5); put(place(v_, o, x_, V(0, 1, 0), n_), f_, BLACK, belt)
    v_, f_ = extrude([(-6, 9), (6, 9), (6.5, -7), (0, -13), (-6.5, -7)], 1.4, .8); put(place(v_, V(29, 212, 62.5), V(.97, .10, -.2), V(-.10, .99, 0), V(.2, 0, .98)), f_, BELT * .92, belt)
    o, z_, y_ = V(54, 206, 42), unit(V(.62, 0, .78)), V(0, 1., 0); x_ = np.cross(y_, z_)                                       # pouch
    pw = on(pelvis=1.); sec = lambda w, h0, h1, d: [(-w, h0), (w, h0), (w, h1), (-w, h1)]
    v_, f_ = extrude([(-13.5, -17), (-11, -20), (11, -20), (13.5, -17), (14.5, 17), (-14.5, 17)], 9, 2.4); put(place(v_, o, x_, y_, z_), f_, SCAB, pw)
    v_, f_ = extrude([(-15.5, 19), (15.5, 19), (15.5, 3), (9, -4), (0, -6.5), (-9, -4), (-15.5, 3)], 2.2, 1.2); put(place(v_, o + z_ * 9.6, x_, y_, z_), f_, SCAB * 1.06, pw); v_, f_ = extrude([(-15.5, 0), (15.5, 0), (15.5, 20), (-15.5, 20)], 2.0, 1.2); put(place(v_, o + V(0, 18, 0) - z_ * 10, x_, z_, y_), f_, SCAB * 1.1, pw)
    v_, f_ = extrude([(-3, 6), (3, 6), (3, -7), (0, -9.5), (-3, -7)], 1.4, .8); put(place(v_, o + z_ * 12.4 + V(0, -3, 0), x_, y_, z_), f_, GOLD * 1.05, pw); band([o + z_ * 13.6 + V(0, 1, 0) + x_ * -2, o + z_ * 13.6 + V(0, 1, 0) + x_ * 2], np.tile(z_, (2, 1)), 1.6, 1.0, SILVER, pw)
    o, z_ = V(39.5, 307, 66), unit(V(.34, .05, .94)); x_ = unit(np.cross(V(0, 1., 0), z_)); y_ = np.cross(z_, x_); bw = on(spine_03=1.)                  # the small shield on the breast
    he = [(-14, 18.5), (0, 19.5), (14, 18.5), (14.6, 2), (9.5, -11.5), (0, -20.5), (-9.5, -11.5), (-14.6, 2)]
    band(place(np.c_[np.array(he), np.zeros(8)], o + z_ * 1.6, x_, y_, z_), np.tile(z_, (8, 1)), 2.6, 2.2, GOLD, bw, closed=True); v_, f_ = extrude(he, 2.4); put(place(v_, o - z_ * 1.6, x_, y_, z_), f_, GOLD * .7, bw)
    cr = lambda *q: np.array(q, float)
    for q, col in ((cr((-12.5, 17), (0, 18), (0, .5), (-12.8, .5)), RED), (cr((0, 18), (12.5, 17), (12.8, .5), (0, .5)), hexc('#f3ece4')), (cr((-12.8, .5), (0, .5), (0, -18), (-8.4, -10.5)), hexc('#f3ece4')), (cr((0, .5), (12.8, .5), (8.4, -10.5), (0, -18)), RED)): v_, f_ = extrude(q, .8); put(place(v_, o + z_ * 1.5, x_, y_, z_), f_, col, bw, shade=.03)

    part[0] = 'collar'
    # ---------------------------------------------------------------- collar and throat
    an = np.radians(np.arange(0, 360, 30)); co = lambda f_, s_, b_: np.array([(np.interp(abs((np.degrees(t) + 180) % 360 - 180), [0, 30, 60, 90, 120, 150, 180], [0, s_[0] * .56, s_[0] * .92, s_[0], s_[0] * .88, s_[0] * .5, 0]) * (1 if np.sin(t) >= 0 else -1),
        np.interp(abs((np.degrees(t) + 180) % 360 - 180), [0, 30, 60, 90, 180], [f_[0], f_[0] + (s_[1] - f_[0]) * .42, f_[0] + (s_[1] - f_[0]) * .80, s_[1], b_[0]]), np.interp(abs((np.degrees(t) + 180) % 360 - 180), [0, 30, 60, 90, 120, 150, 180], [f_[1], f_[1] * .90 + s_[2] * .10, f_[1] * .60 + s_[2] * .40, s_[2], b_[1] * .5 + s_[2] * .5, b_[1] * .85 + s_[2] * .15, b_[1]])) for t in an])
    top, midr, bot = co((341, 64), (32, 364, 12), (364, -30)), co((321, 70), (37.5, 341, 10), (348, -46)), co((309.5, 76), (42, 334, 9), (331, -56)); inn = co((338, 57), (27.5, 361, 12), (361, -25)); deep = co((325, 40), (22, 350, 12), (350, -18))
    nk = on(spine_03=.75, neck_01=.25); v_, f_ = G.tube(np.array([deep, inn, top]), (False, False)); 
    put(*flip_in(np.array([deep, inn])), BLACK, nk); put(*flip_in(np.array([inn, top])), STEEL2 * .45, nk, jit=.02); v_, f_ = G.tube(np.array([top, midr]), (False, False)); put(v_, f_, STEEL2 * .86, nk); band(top, V(0, 1, 0) * .8 + unit(top - V(0, 350, 10)) * .6, 1.6, 1.8, STEEL * 1.16, nk, closed=True, crease=30); v_, f_ = G.tube(np.array([midr * [1.0, 1, 1] + V(0, 1.5, 0), bot]), (False, False)); put(v_, f_, STEEL * 1.08, bw)
    band(bot, bot - V(0, 330, 10), 1.5, 1.6, GOLD, bw, closed=True); pipe((0, 326, 10), (0, 362, 12), 19, 17, BLACK, on(neck_01=1.))

    part[0] = 'helmet'
    # ---------------------------------------------------------------- helmet
    hd = on(head=1.); hc = 17.
    prof = [(348, 20, 8, 25), (356, 19.6, 8, 24), (368, 20.6, 10, 24), (380, 21.4, 13, 24.5), (391, 21, 21, 23.6), (400, 17.6, 19.5, 19.6), (406.5, 11.6, 13, 12.6), (410.5, 4, 5, 4.5)]
    rg = [[(a * np.sin(t), v + (4 * max(0, -np.cos(t)) if i == 0 else 0), hc + (f_ if np.cos(t) > 0 else b_) * np.cos(t)) for t in np.linspace(0, 2 * np.pi, 15)[:-1] + np.pi / 14] for i, (v, a, f_, b_) in enumerate(prof)]; v_, f_ = G.tube(np.array(rg)); put(v_, f_, STEEL, hd)
    H5 = lambda r3: [(-r3[0][0], *r3[0][1:]), (-r3[1][0], *r3[1][1:]), r3[2], r3[1], r3[0]]
    vis = [H5([(23.2, 389.5, 19), (12.5, 395, 37.5), (0, 407, 41.5)]), H5([(23.8, 389, 20), (13.2, 390, 42.5), (0, 394, 49.5)]), H5([(23.2, 388.3, 21), (12.6, 384.2, 45.5), (0, 380.6, 53.5)])]; plate(vis, (0, 390, 10), STEEL * 1.08, hd)
    gd = [H5([(23.2, 385, 19), (12.8, 378, 43.5), (0, 372, 54.5)]), H5([(22.4, 375, 21), (12.6, 366, 41.5), (0, 360, 50.5)]), H5([(21, 365, 22.5), (11.6, 355, 38), (0, 346.5, 45.5)])]; plate(gd, (0, 365, 0), STEEL * .96, hd, jit=.02); gid = D.prims[-1]['id']
    slot = [H5([(22.8, 391, 17), (12, 389, 39), (0, 387, 47)]), H5([(22.4, 382, 17), (12, 374, 39), (0, 368, 48)])]; plate(slot, (0, 380, 0), BLACK * .6, hd, thick=.5)
    pn = lambda ps, c: [unit(q - V(*c)) for q in ps]
    p = np.array(H5([(24, 389, 17), (12.8, 396, 38), (0, 408.5, 42)])); band(p, pn(p, (0, 384, 0)), 1.45, 1.5, GOLD, hd); p = np.array(H5([(24.2, 387.6, 17.5), (13.2, 378.2, 44.5), (0, 371.8, 56)])); band(p, pn(p, (0, 372, 0)), 1.45, 1.5, GOLD, hd)
    p = np.array(H5([(21.4, 364.5, 21.5), (11.9, 354.5, 39), (0, 346, 46.5)])); band(p, pn(p, (0, 362, 0)), 1.35, 1.4, GOLD, hd)
    gq = np.array(gd)
    for m in (1, -1):
        for u, t0, t1 in ((5.0, .10, .72), (9.6, .12, .70), (14.6, .12, .66)):                                      # the slits, part of the plate itself
            def at(u_, t_):
                r_ = t_ * 2; i = min(int(r_), 1); a_ = gq[i] + (gq[i + 1] - gq[i]) * (r_ - i); c_ = a_[2:]; k_ = np.interp(u_, c_[:, 0], [0, 1, 2]); k_ = 2 - np.interp(u_, c_[::-1, 0], [0, 1, 2]) if c_[0, 0] > c_[-1, 0] else k_; j = min(int(k_), 1); return (c_[j] + (c_[j + 1] - c_[j]) * (k_ - j)) * [m, 1, 1]
            dx = .1; sl = np.linalg.norm(at(u + dx, .4) - at(u - dx, .4)) / (2 * dx); h_ = 1.15 / sl; pt = np.array([at(u, t0), at(u + h_, t0 + .08), at(u + h_, t1 - .08), at(u, t1), at(u - h_, t1 - .08), at(u - h_, t0 + .08)]); n_ = unit(np.cross(pt[2] - pt[5], pt[0] - pt[3])); n_ = n_ * np.sign(n_[2]); v_ = np.vstack([pt + n_ * .55, pt - n_ * .8]); f_ = [[0, i, i + 1] for i in range(1, 5)] + [[6, i + 7, i + 6] for i in range(1, 5)] + sum([[[i, i + 6, (i + 1) % 6], [i + 6, (i + 1) % 6 + 6, (i + 1) % 6]] for i in range(6)], [])
            put(v_, M.outward(v_, np.array(f_)), BLACK * .5, hd, shade=0., jit=0, ids=np.full(12, gid if np.ndim(gid) == 0 else gid[0]))
        e = np.linspace(0, 2 * np.pi, 11)[:-1]; ci = lambda r, x: np.array([(m * x, 387 + np.sin(t) * r, 16 + np.cos(t) * r) for t in e]); v_, f_ = G.tube(np.array([ci(5, 21), ci(5, 25), ci(3.6, 26.6)])); put(v_, f_, GOLD, hd); v_, f_ = G.tube(np.array([ci(2.2, 26), ci(1.8, 27.6)])); put(v_, f_, GOLD * .82, hd)
    p = np.array([(21.8 * np.sin(t), 361 + 5 * max(0, -np.cos(t)), hc + 25 * np.cos(t)) for t in np.radians(np.linspace(75, 285, 9))]); band(p, p - V(0, 362, hc), 2.0, 1.4, GOLD, hd)
    from scipy.spatial import ConvexHull
    v_ = np.array([(6.2, 404, 34), (-6.2, 404, 34), (0, 407.5, 39), (6.4, 407, 20), (-6.4, 407, 20), (6.0, 407, 7), (-6.0, 407, 7), (0, 418.5, 25), (3.6, 416.5, 20), (-3.6, 416.5, 20), (3.4, 415.5, 10), (-3.4, 415.5, 10)], float); f_ = ConvexHull(v_).simplices; c_ = v_.mean(0); f_ = np.array([t if np.cross(v_[t[1]] - v_[t[0]], v_[t[2]] - v_[t[0]]) @ (v_[t].mean(0) - c_) > 0 else t[::-1] for t in f_]); put(v_, f_, GOLD, hd)
    # plume: locks that rise and fall backwards
    rng = np.random.default_rng(3)
    for i, (pts, w, x1, up_) in enumerate((                                                                     # (up, forward) along the lock, half width, how far the tip leans aside, the flat side
            (((413, 17), (428, 19), (441, 12), (450, 0), (451, -12)), 7.6, 2, (0, .45, 1)), (((413, 16), (427, 15), (439, 5), (443, -9), (438, -22)), 7.0, -15, (-.55, .4, .75)), (((413, 16), (427, 15), (439, 5), (442, -9), (437, -21)), 7.0, 16, (.55, .4, .75)),
            (((412, 15), (421, 12), (428, 2), (430, -12), (427, -24)), 6.8, -19, (-.6, .5, .6)), (((412, 15), (421, 12), (428, 2), (430, -12), (426, -23)), 6.8, 20, (.6, .5, .6)), (((412, 14), (424, 8), (434, -5), (432, -20), (422, -33)), 7.4, 1, (.2, 1, .1)),
            (((411, 13), (419, 3), (422, -10), (411, -24), (394, -33)), 7.4, -7, (-.9, .4, 0)), (((411, 13), (419, 3), (422, -10), (411, -24), (393, -32)), 7.4, 8, (.9, .4, 0)), (((410, 12), (414, 2), (411, -9), (398, -18)), 6.0, -8, (-.9, .4, 0)), (((410, 12), (414, 2), (411, -9), (397, -18)), 6.0, 9, (.9, .4, 0)))):
        t = np.linspace(0, 1, len(pts)); n_ = 11; tt = np.linspace(0, 1, n_); c_ = S.curve([(x1 * a ** .85, y, z) for a, (y, z) in zip(t, pts)], n_); r_ = np.interp(tt, [0, .3, .62, .85, 1], [.34, .86, 1, .55, .02]) * w; z_ = S.sweep(c_, r_, np.interp(tt, [0, .4, 1], [.7, 1, .1]) * 3.4, V(*up_)); q_ = z_[2]
        put(z_[0], z_[1], mix(np.tile(hexc('#cf3a2b') if i < 6 else hexc('#a92a22'), (len(q_), 1)), hexc('#f0705a'), np.exp(-((q_ - .55) / .22) ** 2) * (.8 if i < 6 else .3)) * np.interp(q_, [0, .3], [.62, 1])[:, None], hd, kind=2, crease=40, name='hair', ids=np.full(len(z_[0]), 41 + i))

    # ---------------------------------------------------------------- both sides
    for sd, m in (('l', 1), ('r', -1)):
        s = lambda p: sym(p, m); B = lambda **b: on(**{a + '_' + sd: x for a, x in b.items()}); shw = B(clavicle=.85, upperarm=.15)
        part[0] = 'shoulder_' + sd                                                 # shoulder guard
        A3 = V(*[0, 0, 0]); a0 = [(60, 327, 33), (56, 348, 25), (58, 362, 12), (60, 370, -8), (58, 362, -30), (56, 350, -43), (60, 322, -51)]; a3 = [(62, 325, 34), (74, 323, 30), (86, 318, 22), (106, 332, -15), (88, 319, -48), (74, 322, -52), (62, 321, -53)]
        a1 = [(61, 326.5, 34), (63, 342, 33), (73, 354, 23), (79, 366, -10), (73, 354, -46), (63, 342, -52), (61, 322, -53)]; a2 = [(62, 326, 35), (71, 333, 36), (86, 339, 30), (98, 350, -13), (87, 339, -54), (71, 333, -57), (62, 321.5, -54)]
        dome = plate(s([a0, a1, a2, a3]), s((58, 330, -12)), STEEL, shw, thick=2.4)
        lp = [(52, 321, 41), (50, 349, 33), (50, 368, 19), (51, 381, -8), (47, 368, -36), (46, 349, -51), (50, 320, -58), (72, 314, -59), (89, 310, -54), (114, 327, -15), (88, 309, 28), (71, 316, 38)]
        ln = [(.35, -.1, .95), (.55, .1, .85), (.72, .55, .55), (.72, .75, 0), (.72, .55, -.55), (.55, .1, -.85), (.35, -.1, -.95), (.3, -.15, -.95), (.65, -.1, -.75), (1., .05, 0), (.65, -.1, .75), (.3, -.15, .95)]
        band(s(lp), s(ln), np.array([10.5, 11., 9., 6.5, 8., 9.5, 9.5, 8.4, 7.8, 7.2, 7.8, 8.6]), 3.8, GOLD, shw, closed=True)
        al = np.array(lp[:7], float); am_ = (al + np.array(a0, float)) / 2 - [2, 2, 0]; plate(s([al - [1, 3, 0], am_, np.array(a0, float) - [0, 2, 0]]), s((60, 300, -10)), STEEL2 * .62, shw, jit=.03)
        body = Body(dome[0], dome[1]); q = np.array([(1186, 334.5), (1175.8, 346), (1166.5, 346), (1174.4, 364), (1205.6, 361), (1207, 342.3), (1195.8, 347.5)], float); q = np.c_[(1175 - q[:, 0]), 700 - q[:, 1] + 1.]; t = np.array(ears(q if (np.cross(np.c_[q, q[:, 0] * 0], np.c_[np.roll(q, -1, 0), q[:, 0] * 0])[:, 2].sum() > 0) else q[::-1])); q = q if (np.cross(np.c_[q, q[:, 0] * 0], np.c_[np.roll(q, -1, 0), q[:, 0] * 0])[:, 2].sum() > 0) else q[::-1]
        vv, ff = [], []
        for a_, b_, c_ in t:                                                                                                          # finely cut, so that it bends with the plate
            n_ = 5; base_ = len(vv); id_ = {}
            for i in range(n_ + 1):
                for k_ in range(n_ + 1 - i): id_[i, k_] = base_ + len(id_); vv.append(q[a_] + (q[b_] - q[a_]) * i / n_ + (q[c_] - q[a_]) * k_ / n_)
            for i in range(n_):
                for k_ in range(n_ - i):
                    ff.append([id_[i, k_], id_[i + 1, k_], id_[i, k_ + 1]])
                    if i + k_ < n_ - 1: ff.append([id_[i + 1, k_], id_[i + 1, k_ + 1], id_[i, k_ + 1]])
        dn = V(m * 1., 0, 0); q3 = []
        for z, v in vv: h = body.ray(V(m * 85, v, z) + dn * 200, -dn, 400.); q3.append((V(m * 85, v, z) if h is None else h))
        dn = unit(V(m * .8, .6, 0)); q3 = np.array(q3); n = len(q3); up_ = q3 + dn * 2.6; v_ = np.vstack([up_, q3 - dn * 2]); ff = np.array(ff); e_ = {}
        _, on_, iv = np.unique(np.round(np.array(vv), 4), axis=0, return_index=True, return_inverse=True); iv = iv.reshape(-1); ff = on_[iv[ff]]
        for a_, b_, c_ in ff:
            for x, y in ((a_, b_), (b_, c_), (c_, a_)): e_[x, y] = 1
        ed = [(x, y) for x, y in e_ if (y, x) not in e_]; f_ = np.vstack([ff, ff[:, ::-1] + n, [[x, x + n, y] for x, y in ed], [[x + n, y + n, y] for x, y in ed]]); v_, f_ = M.compact(v_, f_)[:2] if hasattr(M, 'compact') else (v_, f_); put(v_, M.outward(v_, f_), GOLD * 1.06, shw, shade=.02, crease=26, jit=.025)
        # the plate under it
        plate(s([[(74, 316, 26), (92, 313, 18), (104, 320, -14), (92, 313, -46), (74, 316, -54)], [(76, 306, 28), (91, 303, 22), (108, 310, -14), (92, 303, -49), (76, 306, -56)], [(79, 299, 28), (90, 294, 23), (110, 303, -14), (92, 294, -50), (79, 299, -56)]]), s((72, 310, -14)), NAVY * 1.05, B(upperarm=.45, clavicle=.55), trim=4.4, th=2.2)
        part[0] = 'arm_' + sd
        SH, EL, WR = (s(V(*J[a])) for a in ('upperarm', 'lowerarm', 'hand')); at = lambda t: SH + (EL - SH) * t; fa = lambda t: EL + (WR - EL) * t; ua, la = B(upperarm=1.), B(lowerarm=1.)
        pipe(at(.0), at(.98), 16.5, 12.0, MAIL, between('upperarm_' + sd, 'lowerarm_' + sd, at(.8), fa(.15)), k=10, rows=4, kind=0); pipe(at(.50), at(.62), 18.6, 18.4, BELT * .9, ua, k=9)
        pipe(at(.62), at(.92), 18.4, 16.4, ARMRED, ua, k=8, rows=3, bulge=2.2, phase=.3); pipe(at(.90), fa(.16), 12.6, 12.6, MAIL * 1.1, between('upperarm_' + sd, 'lowerarm_' + sd, at(.8), fa(.15)), k=9); pipe(fa(.0), fa(.13), 15.0, 15.6, ARMRED * .86, la, k=9, phase=.35)
        d0 = s(unit(V(.66, .02, -.75))); up_ = unit(SH - EL) * .5 + V(0, .5, 0); up_ = unit(up_ - (up_ @ d0) * d0); sx = unit(np.cross(up_, d0)); g_ = []
        for v, r in ((26, 15), (11, 26), (-8, 27), (-24, 15)): g_.append([EL + d0 * (r * np.cos(np.radians(a)) + (7 if a == 0 and r > 20 else 0) - 1) + sx * np.sin(np.radians(a)) * (r + 1) + up_ * v for a in (-72, -38, 0, 38, 72)])
        plate(g_, EL - d0 * 10, STEEL * .98, between('upperarm_' + sd, 'lowerarm_' + sd, at(.7), fa(.3)), trim=3.3, th=2.0)
        ax_ = unit(WR - EL); la0 = s(V(1., 0, 0)); la0 = unit(la0 - (la0 @ ax_) * ax_); fr = unit(np.cross(la0, ax_)); fr = fr * np.sign(fr[2]); rad = lambda a: la0 * np.cos(np.radians(a)) + fr * np.sin(np.radians(a)); an = (78, 52, 26, 0, -28, -58, -90)
        part[0] = 'vambrace_' + sd
        for i, (t0, t1) in enumerate(((.13, .36), (.34, .57), (.55, .78), (.76, .98))): pipe(fa(t0), fa(t1), 17.4 - i * .5, 18.2 - i * .5, GLOVE * (1.02 - .04 * (i % 2)), la, k=9, phase=.35, crease=20)
        tops = (.30, .20, .12, .07, .10, .16, .24); P_ = [[fa(tp + (.93 - tp) * u) + rad(a) * (np.interp(u, [0, .12, .6, .9, 1], [21.5, 20.2, 19, 17.4, 18.6]) + (2.2 if a in (26, -28) else 0)) for a, tp in zip(an, tops)] for u in (0, .3, .65, 1)]
        plate(P_, fa(.5) - la0 * 4, STEEL, la, trim=4.4, th=2.4, thick=2.)
        kz = rad(-1); ky = unit(fa(0) - fa(1)); ky = unit(ky + kz * .055); kx = np.cross(ky, kz); kz = np.cross(kx, ky); ko = fa(.10) + rad(-1) * 24.0
        q = np.array([(0, 0, 3.4), (0, 9, .6), (10.5, 1, .4), (0, -27, .6), (-10.5, 1, .4), (0, 9, -4), (10.5, 1, -4), (0, -27, -4), (-10.5, 1, -4)]); v_ = ko + q[:, :1] * kx + q[:, 1:2] * ky + q[:, 2:] * kz; put(v_, M.outward(v_, np.array([[0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 1], [1, 5, 2], [5, 6, 2], [2, 6, 3], [6, 7, 3], [3, 7, 4], [7, 8, 4], [4, 8, 1], [8, 5, 1], [5, 7, 6], [5, 8, 7]])), GOLD, la, jit=.10)
        # glove, and the plate over the back of the hand
        h = hand[sd]; hv, hf = h['v'], h['f']; w = np.zeros((len(hv), nb))
        for a, q in h['W'].items(): w[:, ix[a]] = q
        w = w / w.sum(1, keepdims=True);
        D.add('hide', hv, hf, GLOVE, w, 34, kind=0, shade=.08, dark=.35); D.prims[-1]['tag'] = 'body'; D.prims[-1]['part'] = part[0]
        hx = s(V(12.5, 0, 0)); plate(np.array([[WR + s(V(12, 2, 18)), WR + s(V(17, 3, 2)), WR + s(V(12, 2, -15))], [WR + s(V(12.5, -9, 19)), WR + s(V(18.5, -9, 2)), WR + s(V(12.5, -9, -15))], [WR + s(V(11, -17, 17)), WR + s(V(16.5, -22, 2)), WR + s(V(11, -17, -13))]]), WR - s(V(6, 6, 0)), STEEL, B(hand=1.), trim=3.0, th=1.8)
        jb = {n: h_ for n, _, h_ in hand[sd]['bones']}
        # two steel shells on the thumb, as painted; the fingers stay leather
        tp_ = hand[sd]['tips']; j_ = lambda n: jb[f'{n}_{sd}'] / K; t2, t3, t4 = j_('thumb_02'), j_('thumb_03'), tp_[f'thumb_03_{sd}'] / K
        pipe(t2 - (t3 - t2) * .12, t2 + (t3 - t2) * .97, 5.5, 5.2, STEEL * .98, on(**{f'thumb_02_{sd}': 1.}), k=6, phase=.3); pipe(t3 + (t4 - t3) * .08, t3 + (t4 - t3) * .70, 5.0, 4.4, STEEL * .94, on(**{f'thumb_03_{sd}': 1.}), k=6, phase=.3)
        t_ = tag[0]
        tag[0] = t_; part[0] = 'skirt'                                       # skirt plates
        g_ = [[(28, 224, 60), (42, 225, 52), (53, 226, 30), (56, 226, 6), (52, 226, -20)], [(37, 200, 58), (51, 198, 52), (61, 198, 31), (66, 198, 6), (57, 199, -23)], [(44, 176, 54), (57, 173, 49), (67, 171, 30), (72, 170, 6), (61, 173, -26)], [(47, 158, 50), (57, 151, 44), (69, 143, 28), (76, 138, 9), (64, 152, -28)]]; hipw = lambda v_: (lambda t: (lambda r: r)(on(pelvis=1.)(v_) * (1 - t)[:, None] + on(**{'thigh_' + sd: 1.})(v_) * t[:, None]))(step(222, 165, v_[:, 1] / K) * .62)
        g_ = np.array(g_, float); plate(s(g_), s((10, 190, 5)), mix(NAVY, STEEL2, .38) * .98, hipw, jit=.10)
        ln = [g_[0, 0], g_[1, 0], g_[2, 0], g_[3, 0], g_[3, 1], g_[3, 2], g_[3, 3], g_[3, 4], g_[2, 4]]; band(s([unit(q - V(10, q[1], 5)) * 1.2 + q for q in ln]), s([unit(q - V(10, q[1], 5)) for q in ln]), 4.3, 2.2, GOLD, hipw)
        g_ = [[(53, 224, -18), (40, 226, -33), (20, 226, -38), (0, 226, -40)], [(58, 180, -26), (45, 180, -42), (22, 180, -48), (0, 180, -50)], [(60, 128, -36), (47, 122, -50), (24, 120, -57), (0, 120, -60)]]; plate(s(g_), s((0, 180, 0)), NAVY, on(pelvis=1.)); g_ = np.array(g_, float); ln = [g_[0, 0], g_[1, 0], g_[2, 0], g_[2, 1], g_[2, 2], g_[2, 3]]; band(s(ln), s([unit(q - V(0, q[1], 0)) for q in ln]), 3.6, 1.6, GOLD, on(pelvis=1.))
        part[0] = 'leg'
        TH, KN, AN = (s(V(*J[a])) for a in ('thigh', 'calf', 'foot')); th, cf = B(thigh=1.), B(calf=1.); kw = between('thigh_' + sd, 'calf_' + sd, KN + V(0, 16, 0), KN - V(0, 10, 0))
        pipe(TH + V(0, 8, 2), KN + V(0, 8, 0), 25, 19.5, TROUSER, between('pelvis', 'thigh_' + sd, TH + V(0, 12, 0), TH - V(0, 14, 0)), k=10, rows=5, bulge=2.5, kind=0, crease=30); pipe(KN + V(0, 20, -1), KN - V(0, 18, 2), 20.8, 20.4, TROUSER * .72, kw, k=11, rows=4, kind=0)
        kn = [[(30, 116, 14), (36, 120, 36), (48.5, 122, 45), (61, 120, 36), (67, 116, 14)], [(26, 103, 12), (33, 99, 38), (48.5, 98, 49), (64, 100, 38), (71, 104, 12)], [(30, 93, 9), (37, 84, 27), (48, 79, 34), (60, 85, 28), (67, 94, 9)]]; plate(s(kn), s((48, 100, 0)), STEEL, kw, thick=2.)
        band(s([(28, 118, 13), (35, 124, 37), (48.5, 131, 46.5), (62, 124, 37), (69, 118, 13)]), s([(-1, .1, .3), (-.6, .2, .8), (0, .2, 1), (.6, .2, .8), (1, .1, .3)]), 4.6, 2.4, GOLD, kw); band(s([(28, 92, 9), (35, 81, 29), (48, 72, 37), (62, 82, 30), (69, 93, 9)]), s([(-1, 0, .3), (-.6, 0, .8), (0, 0, 1), (.6, 0, .8), (1, 0, .3)]), 4.8, 2.4, GOLD, cf)
        an5 = np.linspace(0, 2 * np.pi, 7)[:-1]; v_, f_ = G.tube(np.array([[(65 + d, 106 + np.sin(t) * r, 2 + np.cos(t) * r) for t in an5] for d, r in ((0, 10.5), (4.5, 10), (6.5, 6))]) * [m, 1, 1]); put(v_, f_, STEEL, kw)
        for v in (112, 99): p = [(48 + 21.5 * np.sin(t), v, 5 + 21.6 * np.cos(t)) for t in np.radians((95, 130, 160, 200, 230, 265))]; band(s(p), s([(np.sin(t), 0, np.cos(t)) for t in np.radians((95, 130, 160, 200, 230, 265))]), 3.6, 2, BELT * .8, kw)
        gr = [(94, 44.5, -1, 21.5, 21), (79, 42.5, -2, 26, 23.4), (53, 46, -3, 18.4, 18.6), (28, 48.5, -1, 20, 20.6)]; aa = np.radians([0, 46, 96, 146, 214, 264, 314])
        v_, f_ = G.tube(np.array([[(c + a * np.sin(t), v, z + b * np.cos(t) + (4.5 if np.cos(t) > .99 else 0)) for t in aa] for v, c, z, a, b in gr]) * [m, 1, 1]); put(v_, f_, mix(STEEL2, STEEL, .35), cf, jit=.10)
        band(s([(30, 21, -2), (37, 32, 17), (49, 42, 24.5), (61, 34, 17), (68, 28, -1), (62, 27, -17), (48.5, 27, -23.5), (35, 23, -16)]), s([(-1, 0, 0), (-.6, 0, .8), (0, .1, 1), (.6, 0, .8), (1, 0, 0), (.6, 0, -.8), (0, 0, -1), (-.6, 0, -.8)]), 4.6, 2.4, GOLD, cf, closed=True)
        for v, c, a, b in ((75, 42.5, 24.6, 24.4),): tt = np.radians((82, 110, 145, 180, 215, 250, 278)); band(s([(c + a * np.sin(t), v, -2.5 + b * np.cos(t)) for t in tt]), s([(np.sin(t), 0, np.cos(t)) for t in tt]), 4.4, 1.6, BELT, cf)
        # boot of plates
        yaw = np.radians(20); fd, sd_ = V(np.sin(yaw), 0, np.cos(yaw)), V(np.cos(yaw), 0, -np.sin(yaw)); fo = V(48.5, 0, -4); sec = lambda a, w, h, z0=0.: [fo + fd * a + sd_ * (w * .91 * x) + V(0, max(0, h * y) + z0, 0) for x, y in ((-1, 0), (-1.04, .42), (-.55, .86), (0, 1.04), (.55, .86), (1.04, .42), (1, 0))]
        for (rr, bone, col) in ((((-22, 11, 20), (-18, 14.5, 29), (0, 16, 32), (14, 17, 29.5), (25, 17.4, 23)), 'foot', STEEL2 * .92), (((21, 18, 27), (28, 18.4, 23.5), (37, 18.4, 19.5)), 'foot', STEEL2), (((33, 19.2, 23), (43, 18.8, 19), (55, 14.6, 11.5), (66, 6.5, 5)), 'ball', STEEL)): v_, f_ = G.tube(np.array([sec(*r) for r in rr]) * [m, 1, 1]); put(v_, f_, col, B(**{bone: 1.}))

    part[0] = 'cape'
    # ---------------------------------------------------------------- cape
    nc, nr = 25, 10; uu = np.linspace(-1, 1, nc); vt = np.linspace(0, 1, nr); g_ = np.zeros((nr, nc, 3)); fold = np.array([.1, .5, .7, .1, -.6, -.9, -.2, .5, .4, -.1, -.5, -.2, .15, .35, 0, -.55, -.35, .3, .6, .1, -.7, -.8, 0, .6, .2])
    for i, t in enumerate(vt):
        w = np.interp(t, [0, .12, .35, .65, 1], [40, 53, 64, 75, 97]); y0 = np.interp(np.abs(uu), [0, .5, 1], [336, 338, 326]); yb = np.interp(uu, [-1, -.80, -.54, 0, .49, .74, 1], [53, 58, 68, 52, 68, 64, 53]); zc = np.interp(t, [0, .06, .14, .4, 1], [-38, -48, -54, -62, -94]); zs = np.interp(t, [0, .12, .4, 1], [-28, -34, -36, -50])
        g_[i, :, 0] = uu * w + fold * 1.2 * t; g_[i, :, 1] = y0 + (yb - y0) * t; g_[i, :, 2] = zc + (zs - zc) * np.abs(uu) ** 2.2 + fold * np.interp(t, [0, .25, 1], [.3, 1.8, 8.0])
    v_, f_, _, _ = G.net(g_, V(0, 200, 60), 1.4); half = nr * nc
    def capew(v_): y = v_[:, 1] / K; r = np.zeros((len(v_), nb)); r[:, [ix[a] for a in ('spine_03', 'cape_1', 'cape_2', 'cape_3', 'cape_4')]] = np.stack([np.interp(y, [70, 130, 210, 290, 330], c) for c in ([0, 0, 0, 0, 1], [0, 0, 0, 1, 0], [0, 0, 1, 0, 0], [0, 1, 0, 0, 0], [1, 0, 0, 0, 0])], 1); return r
    q = np.c_[np.tile(np.linspace(0, 1, nc), nr), np.repeat(vt, nc)]; uv = np.vstack([q * [.5, 1], q * [.5, 1] + [.5, 0]]); uv = uv * [.98, .98] + .01; x_, f2, n2, W2, uv2 = M.creased(v_ * K, f_, 14, capew(v_ * K), uv)
    D.prims.append(dict(name='cape_skin', id=14, kind=0, v=x_, f=f2, n=n2, c=np.ones((len(x_), 4)), W=W2, uv=uv2, tag='body', part='cape'))

    part[0] = 'arms'
    # ---------------------------------------------------------------- what he carries
    def sword(o, d, n, W, blade=True, scale=1., wide=1.):
        d = unit(V(*d)); n = V(*n); n = unit(n - (n @ d) * d); y = np.cross(n, d); L = lambda v_: place(np.asarray(v_, float) * scale, o, d, y, n)
        if blade:
            X = [(6, 15, 8), (27, 16.5, 9), (55, 15.5, 9), (66, 18.5, 9.2), (73, 24.5, 9.6), (80, 18.5, 9.2), (91, 15.5, 9), (138, 15.5, 9), (146, 18.5, 9), (151, 21.5, 9), (157, 17.5, 9), (166, 16.5, 9), (178, 23, 9)]
            X = [(x, a * wide, b * wide) for x, a, b in X]
            for fz in (1, -1):
                for sy in (1, -1):
                    ou = [(x, sy * a, 0) for x, a, b in X] + [(200, 0, 0)]; inn_ = [(x, sy * b, fz * 3.) for x, a, b in X] + [(187, 0, fz * 3.)]; ce = [(x, 0, fz * 3.6) for x, a, b in X] + [(187, 0, fz * 3.)]; n_ = len(ou); v_ = np.array(ou + inn_); f_ = sum([[[i, i + 1, i + n_], [i + 1, i + 1 + n_, i + n_]] for i in range(n_ - 1)], [])
                    look = lambda v3, f3: np.array([t if np.cross(v3[t[1]] - v3[t[0]], v3[t[2]] - v3[t[0]])[2] * fz > 0 else t[::-1] for t in f3]); put(L(v_), look(v_, f_) if np.linalg.det(np.array([d, y, n])) > 0 else look(v_, f_)[:, ::-1], hexc('#aeecfb') if sy * fz > 0 else hexc('#86d3ec'), W, name='glow', shade=.03, ids=np.full(len(v_), 60))
                    v_ = np.array(inn_ + ce); put(L(v_), look(v_, f_), mix(np.vstack([np.tile(hexc('#62bfe6'), (n_, 1)), np.tile(hexc('#3f9fda'), (n_, 1))]), hexc('#4a80cc'), np.tile(step(.72, 1., np.arange(n_) / n_), 2) * .7), W, name='glow', shade=.02, ids=np.full(len(v_), 60))
                    sm = np.array([(x, sy * (b - .1), fz * 4.0) for x, a, b in X] + [(187, 0, fz * 4.)] + [(185, 0, fz * 4.)] + [(x, sy * (b - 1.5), fz * 4.2) for x, a, b in X[::-1]]); n_ = len(X) + 1; f_ = sum([[[i, i + 1, 2 * n_ - 1 - i], [i + 1, 2 * n_ - 2 - i, 2 * n_ - 1 - i]] for i in range(n_ - 1)], []); put(L(sm), look(sm, f_), hexc('#2f7fc2'), W, name='glow', shade=0., ids=np.full(len(sm), 60))
                li = np.array([(14, .0), (60, 1.1), (73, 1.6), (90, 1.1), (150, .0)]); v_ = np.array([(x, a, fz * 4.4) for x, a in li] + [(x, -a, fz * 4.4) for x, a in li]); f_ = sum([[[i, i + 1, i + 5], [i + 1, i + 6, i + 5]] for i in range(4)], []); put(L(v_), look(v_, f_), hexc('#f4fdff'), W, name='glow', shade=0., ids=np.full(len(v_), 60))
                st = [(60, 0), (70, 2.2), (73, 9.5), (76, 2.2), (88, 0), (76, -2.2), (73, -9.5), (70, -2.2)]; v_ = np.array([(x, a, fz * 4.8) for x, a in st] + [(73, 0, fz * 5.2)]); put(L(v_), look(v_, [[i, (i + 1) % 8, 8] for i in range(8)]), hexc('#ffffff'), W, name='glow', shade=0., ids=np.full(len(v_), 60))
        hf_ = [(26, 0), (13, 6.5), (8, 12), (7, 20), (11, 28), (3, 35), (-6, 29), (-4, 19), (-7, 10), (-8, 0)]; v_, f_ = extrude(hf_ + [(x, -a) for x, a in hf_[-2:0:-1]], 5., 1.8); put(L(v_), f_, GOLD, W, shade=.05)
        for q, r, c_ in ((0, 7.4, GOLD * .72), (0, 5.4, hexc('#7fd3ee'))):
            v_, f_ = extrude([(q + r, 0), (q, r), (q - r, 0), (q, -r)], 6.0 if r > 6 else 6.6, 1.); put(L(v_), f_, c_, W, name='gear' if r > 6 else 'glow', shade=.0)
        for i in range(7): v_, f_ = G.tube(np.array([[(-9 - i * 6.6 - e, np.cos(t) * r, np.sin(t) * r) for t in np.linspace(0, 2 * np.pi, 9)[:-1]] for e, r in ((0, 5.2), (3.4, 5.7), (6.9, 5.1))])); put(L(v_), f_, hexc('#83372c') * (1.05 - .1 * (i % 2)), W, crease=24)
        v_, f_ = extrude([(-52, -8), (-52, 8), (-60, 12.5), (-73, 0), (-60, -12.5)], 6., 2.4); put(L(v_), f_, GOLD, W); v_, f_ = extrude([(-55.5, 0), (-61, 5), (-66, 0), (-61, -5)], 6.9, .8); put(L(v_), f_, hexc('#7fd3ee'), W, name='glow', shade=0.)
    def scabbard(a, b, n, w, W, straps=(.12, .22)):
        a, b = V(*a), V(*b); d = unit(b - a); n = V(*n); n = unit(n - (n @ d) * d); y = np.cross(n, d); L_ = np.linalg.norm(b - a); L = lambda v_: place(v_, a, d, y, n)
        v_, f_ = extrude([(0, -w), (L_ * .82, -w), (L_ * .82, w), (0, w)], 4.6, 2.2); put(L(v_), f_, SCAB, W); v_, f_ = extrude([(L_ * .74, -w * .9), (L_ * .78, -w * .1), (L_ * .72, w * .5), (L_ * .74, w * 1.25), (L_ * .90, w * 1.15), (L_, 0), (L_ * .90, -w * 1.15), (L_ * .74, -w * 1.25)], 5.8, 1.8); put(L(v_), f_, GOLD, W)
        for t in straps: v_, f_ = extrude([(L_ * t, -w * 1.14), (L_ * t + 11, -w * 1.14), (L_ * t + 11, w * 1.14), (L_ * t, w * 1.14)], 6.2, 1.2); put(L(v_), f_, SCAB * .92, W)
    bk = on(spine_03=1.); tag[0] = 'swords'
    Dr = unit(V(62., -127, 128)); PALM = {a: head[ix['sword_' + a]] / K for a in 'lr'}
    for sd, m in (('l', 1), ('r', -1)): sword(PALM[sd] + Dr * [m, 1, 1] * 10, Dr * [m, 1, 1], (0, 0, 1.), on(**{'sword_' + sd: 1.}), scale=.94, wide=.86)
    tag[0] = 'one'; sword(PALM['r'] + Dr * [-1, 1, 1] * 19, Dr * [-1, 1, 1], (0, 0, 1.), on(sword_r=1.), wide=1.12)
    tag[0] = 'back'; o = V(-34.5, 345, -88); d = unit(V(80, -132, 0)); sword(o, d, (0, 0, -1.), bk, blade=False); scabbard(o + d * 14, o + d * 172, (0, 0, -1.), 12.5, bk, (.10, .33))
    p = [V(54, 330, -50), V(38, 318, -60), V(10, 280, -72), V(-18, 252, -72), V(-44, 232, -64), V(-62, 216, -46)]; band(p, [unit(q - V(0, q[1], 0)) for q in p], 7.4, 2.0, SCAB * .96, trunkw, name='gear')
    for m in (1, -1): scabbard((m * 64, 224, -46), (m * 125, 76, -60), (0, 0, -1.), 9.5, on(pelvis=1.), (.03, .16))
    part[0] = tag[0] = 'hcollar'; tp, md, bt = co((350, 47), (24, 368, 14), (366, -16)), co((344, 45.5), (25.5, 360, 13), (359, -20)), co((333, 51), (34, 349, 10), (350, -32)); v_, f_ = G.tube(np.array([tp, md]), (False, False)); put(v_, f_, STEEL2 * .9, hd); v_, f_ = G.tube(np.array([md, bt]), (False, False)); put(v_, f_, STEEL * 1.02, hd); band(bt, bt - V(0, 356, 10), 1.8, 1.8, GOLD, hd, closed=True); band(md, md - V(0, 340, 10), 1.3, 1.5, GOLD, hd, closed=True); put(*flip_in(np.array([bt * [.98, 1, .98], tp * [.96, 1, .96]])), BLACK, hd)
    part[0] = tag[0] = 'shield'; import json, os; one_ = on(pelvis=1.); lv = 0.
    he = np.array([(0, 58), (20, 47.5), (45, 45), (44.5, 8), (37, -19), (20, -43), (0, -60)], float); he = np.vstack([he, he[-2:0:-1] * [-1, 1]]); inn = he * .80 + [0, -.4]
    dome_ = lambda p: 9 - 9 * (np.abs(p[:, 0]) / 46) ** 1.3 - 3 * (np.abs(p[:, 1]) / 60) ** 2
    for m in (1, -1):
        q = np.array([(0, 58), (20 * m, 47.5), (45 * m, 45), (44.5 * m, 8), (37 * m, -19), (20 * m, -43), (0, -60)], float) * .84; rows_ = [(y, np.interp(-y, -q[1:, 1][::1], q[1:, 0] * m) if y < q[1, 1] else np.interp(y, [q[1, 1], q[0, 1]], [q[1, 0] * m, .4])) for y in np.linspace(48, -49.6, 9)]
        g_ = np.array([[V(m * x_ * u, y, 0) for u in (0, .5, 1)] for y, x_ in rows_]); g_[..., 2] = dome_(g_.reshape(-1, 3)[:, :2]).reshape(g_.shape[:2]); plate(g_, (0, 0, -60), hexc('#7fa0c0') if m < 0 else hexc('#56799f'), one_, jit=.05)
    p = np.c_[he * .91, dome_(he * .91) + 1.0]; band(p, np.c_[he * .0035, np.ones(len(he))], 5.6, 3.6, GOLD, one_, closed=True)
    for x, y in ((0, 52.5), (38.5, 38.5), (-38.5, 38.5), (0, -53), (35.5, -11), (-35.5, -11)): an = np.linspace(0, 2 * np.pi, 9)[:-1]; v_, f_ = extrude(np.c_[np.cos(an), np.sin(an)] * 2.5, 1.6, 1.); put(v_ + V(x, y, dome_(np.array([[x, y]]))[0] + 5.2), f_, GOLD * 1.08, one_)
    for q in sorted(json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lion.json'))), key=len):
        q = np.array(q)[:-1]; q = q[np.r_[True, np.linalg.norm(np.diff(q, axis=0), axis=1) > .05]]; q = (q - [-1.5, 281.5]) * 1.36
        if len(q) > 12: v_, f_ = extrude(q, 1.0); v_[:, 2] += dome_(v_[:, :2]) + 2.6; put(v_, f_, hexc('#eec56a'), one_, jit=0, shade=.03, ids=np.full(len(v_), 90))
    # hollows between the pieces: how much sky every place sees, kept in the paint's fourth number
    import bpy
    P_ = [q for q in D.prims if q['tag'] in ('body',)]; at_ = np.cumsum([0] + [len(q['v']) for q in P_]); V_, N_, F__ = np.vstack([q['v'] for q in P_]), np.vstack([q['n'] for q in P_]), np.vstack([q['f'] + a for q, a in zip(P_, at_)]); N_ = np.nan_to_num(N_); l_ = np.linalg.norm(N_, axis=1, keepdims=True); N_ = np.where(l_ > .5, N_ / np.maximum(l_, 1e-9), [[0, 1., 0]]); ok_ = np.isfinite(V_).all(1) & (l_[:, 0] > .5); o_ = np.ones(len(V_)); o_[ok_] = np.nan_to_num(M.openness(V_[ok_], N_[ok_], F__, 14, .15, shell=(np.nan_to_num(V_), F__)), nan=1.)
    for q, a, b in zip(P_, at_[:-1], at_[1:]):
        if q['kind'] == 1: q['c'][:, 3] = np.clip(o_[a:b], 0, 1)
        elif q['kind'] == 0 and q['name'] != 'tabard_skin': q['c'][:, 3] = np.minimum(q['c'][:, 3], np.clip(o_[a:b] + .12, 0, 1))
    for q in D.prims:
        if q['tag'] != 'body' and q['kind'] == 1: q['c'][:, 3] = 1.
    print('pieces', len(D.prims), 'open', np.round(np.percentile(o_, [2, 10, 25, 50, 75, 95]), 2)); pickle.dump(dict(prims=D.prims, names=names, par=par, head=head, tail=head, hand=hand), open(f'{OUT}/knight.pkl', 'wb')); return D.prims, names, par, head


def about(axis, deg):
    a = unit(np.asarray(axis, float)); t = np.radians(deg); k = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]]); return np.eye(3) + np.sin(t) * k + (1 - np.cos(t)) * k @ k


def frame(d, u): d = unit(d); u = unit(u - (u @ d) * d); return np.stack([d, u, np.cross(d, u)], 1)


def places(par, head, R, root):
    x = np.zeros_like(head); x[0] = head[0] + root
    for i in range(1, len(head)): x[i] = x[par[i]] + R[par[i]] @ (head[i] - head[par[i]])
    return x


def curl(R, names, sd, cs, thumb=(10, 30, 30)):
    """closes the fingers of one hand. cs: turn of each joint, for the first finger to the last"""
    ix = {a: i for i, a in enumerate(names)}; m = 1 if sd == 'l' else -1; H = R[ix['hand_' + sd]]
    for k, f in enumerate(('index', 'middle', 'ring', 'pinky')):
        g = 0
        for i, c in enumerate(cs): g += c * (.92 + .05 * k); R[ix[f'{f}_0{i + 1}_{sd}']] = H @ about((0, 0, 1), -m * g)
    g = 0
    for i, c in enumerate(thumb): g += c; R[ix[f'thumb_0{i + 1}_{sd}']] = H @ about((0, -.35, 1), -m * g) @ about((1, 0, 0), 29 if sum(cs) > 150 else 46)


def hold(R, names, sd, D, face=(0, 0, 1.), back=22.):
    """the fist round a grip that runs along D; `face` is where the flat of the blade looks"""
    ix = {a: i for i, a in enumerate(names)}; m = 1 if sd == 'l' else -1; D = unit(V(*D)); fd = R[ix['lowerarm_' + sd]] @ unit(V(*J['hand']) * [m, 1, 1] - V(*J['lowerarm']) * [m, 1, 1]); n = unit(np.cross(fd, D)); d1 = about(n, -back) @ fd; s1 = about(n, 90) @ d1
    R[ix['hand_' + sd]] = frame(d1, s1) @ frame(V(0, -1., 0), V(0, 0, 1.)).T; curl(R, names, sd, (78, 88, 50), (-8, 6, 8)); R[ix['sword_' + sd]] = frame(D, V(*face)) @ frame(unit(V(62., -127, 128)) * [m, 1, 1], V(0, 0, 1.)).T


def reach(R, names, par, head, root, sd, T, out):
    """two bones to a place for the hand (dots); `out` is where the elbow points"""
    ix = {a: i for i, a in enumerate(names)}; Jt = lambda a: head[ix[a + '_' + sd]]; x = places(par, head, R, root); B = x[ix['upperarm_' + sd]]; T = V(*T) * K; ur, fr = Jt('lowerarm') - Jt('upperarm'), Jt('hand') - Jt('lowerarm'); l1, l2 = np.linalg.norm(ur), np.linalg.norm(fr); m = 1 if sd == 'l' else -1
    d = T - B; D = min(np.linalg.norm(d), (l1 + l2) * .998); d = unit(d); al = np.arccos(np.clip((l1 ** 2 + D ** 2 - l2 ** 2) / (2 * l1 * D), -1, 1)); ou = V(*out); ou = unit(ou - (ou @ d) * d); up = d * np.cos(al) + ou * np.sin(al); fo = unit(B + d * D - (B + up * l1)); sx = V(m * 1., 0, -.3)
    R[ix['upperarm_' + sd]] = frame(up, R[ix['spine_03']] @ sx) @ frame(ur, sx).T; R[ix['lowerarm_' + sd]] = frame(fo, R[ix['spine_03']] @ sx) @ frame(fr, sx).T


def poses(names, par, head):
    nb = len(names); ix = {a: i for i, a in enumerate(names)}; out = {}; rest = lambda: np.tile(np.eye(3), (nb, 1, 1)); zero = np.zeros(3)
    R = rest()
    for sd, m in (('l', 1), ('r', -1)): hold(R, names, sd, (m * 50, -124, 148), (0, .5, 1.))
    out['front'] = (R, zero); R = rest()
    for sd, m in (('l', 1), ('r', -1)): reach(R, names, par, head, zero, sd, (m * 108, 213, 10), (m * .15, 0, -1)); R[ix['hand_' + sd]] = R[ix['lowerarm_' + sd]] @ about((1, 0, 0), 14); curl(R, names, sd, (24, 34, 24), (4, 8, 8))
    out['calm'] = (R, zero); R = rest()
    for b, t in (('spine_01', 6), ('spine_02', 13), ('spine_03', 23), ('neck_01', 10), ('head', 0)): R[ix[b]] = about((0, 1, 0), t)
    for i, n in enumerate(names):
        if n.startswith('cape'): R[i] = about((0, 1, 0), {'1': 8, '2': 4, '3': 2, '4': 0}[n[-1]])
        if n.startswith('front'): R[i] = about((0, 1, 0), {'1': 9, '2': 15, '3': 18}[n[-1]])
    for sd, m in (('l', 1), ('r', -1)): R[ix['clavicle_' + sd]] = about((0, 1, 0), -2); reach(R, names, par, head, zero, sd, (m * 106 + 2, 213, 10 - m * 12), (m * .15, 0, -1)); R[ix['hand_' + sd]] = R[ix['lowerarm_' + sd]] @ about((1, 0, 0), 14); curl(R, names, sd, (24, 34, 24), (4, 8, 8))
    out['side'] = (R, zero); R = rest(); R[ix['sword_r']] = frame(V(1., 0, 0), V(0, 0, 1.)) @ frame(unit(V(-62., -127, 128)), V(0, 0, 1.)).T; out['flat'] = (R, zero)
    # the hero: seen from his right front; feet apart, blade across the knees, left fist closed
    from stand import legs
    H = dict(names=names, head=head); R = rest(); A = -22.; right = V(np.cos(np.radians(A)), 0, -np.sin(np.radians(A)))
    for b, t in (('pelvis', -3), ('spine_01', -1), ('spine_02', 1), ('spine_03', 3), ('neck_01', 4), ('head', 6)): R[ix[b]] = about((0, 1, 0), t) @ about((1, 0, 0), 1.5 if 'spine' in b else 0)
    for i, n in enumerate(names):
        if n.startswith('front'): R[i] = R[ix['pelvis']] @ about((1, 0, 0), {'front_1': 0, 'front_2': -2, 'front_3': -5}[n])
        if n.startswith('cape'): R[i] = about((0, 0, 1), {'1': -1, '2': -5, '3': -9, '4': -12}[n[-1]]) @ about((1, 0, 0), {'1': 0, '2': 2, '3': 4, '4': 6}[n[-1]])
    for sd in 'lr': R[ix['clavicle_' + sd]] = R[ix['spine_03']]
    for a, m in (('l', 1), ('r', -1)): R[ix['foot_' + a]] = R[ix['ball_' + a]] = np.eye(3)
    root = legs(H, R, dict(l=(54 * K, -20 * K, 14), r=(50 * K, 26 * K, 2)), 4 * K, (0, 4 * K))
    reach(R, names, par, head, root, 'r', (-116, 208, 34), (-.6, -.2, -1)); reach(R, names, par, head, root, 'l', (120, 214, 14), (.8, -.1, -1)); D = right * np.cos(np.radians(28)) + V(0, -np.sin(np.radians(28)), 0); hold(R, names, 'r', D, (np.sin(np.radians(A)), .12, np.cos(np.radians(A))), 40.)
    R[ix['hand_l']] = R[ix['lowerarm_l']]; curl(R, names, 'l', (76, 90, 60), (-8, 6, 8)); out['hero'] = (R, root); return out


def flip_in(r):
    """a ring band seen from inside"""
    v, f = G.tube(r, (False, False)); return v, f[:, ::-1]


def hands(H):
    """the runner's hands, larger, hanging down with the palm to the thigh"""
    names, head, tail, q = H['names'], H['head'], H['tail'], H['prims'][0]; out = {}
    for sd, m in (('l', 1), ('r', -1)):
        fin = [n for n in names if n.endswith('_' + sd) and n.split('_')[0] in ('hand', 'thumb', 'index', 'middle', 'ring', 'pinky')]; I = [names.index(n) for n in fin]; w = q['W'][:, I].sum(1); keep = w > .45; f = q['f'][keep[q['f']].all(1)]; u, inv = np.unique(f, return_inverse=True); f = inv.reshape(-1, 3); v = q['v'][u]; W = q['W'][u][:, I]
        _, a, b = np.unique(np.round(v, 5), axis=0, return_index=True, return_inverse=True); v, W, f = v[a], W[a], b[f]; f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
        h0 = head[names.index('hand_' + sd)]; J_ = lambda n: head[names.index(n + '_' + sd)]; d = unit(J_('middle_01') - h0); s = J_('index_01') - J_('pinky_01'); s = unit(s - (s @ d) * d); A = np.stack([d, s, np.cross(d, s)], 1)
        d1 = unit(V(m * -.04, -1., .06)); s1 = V(0, .06, 1.); s1 = unit(s1 - (s1 @ d1) * d1); B = np.stack([d1, s1, np.cross(d1, s1)], 1); R = B @ A.T; k = 1.34; o = V(*J['hand']) * [m, 1, 1] * K; go = lambda p: o + (p - h0) @ R.T * k
        bones = [(n, names[H['par'][names.index(n)]], go(head[names.index(n)])) for n in fin if n != 'hand_' + sd]
        out[sd] = dict(v=go(v), f=f, W={n: W[:, i] for i, n in enumerate(fin)}, bones=bones, tips={n: go(tail[names.index(n)]) for n in fin})
    return out


if __name__ == '__main__':
    t = time.time(); prims, names, par, head = make(); print(round(time.time() - t, 1), 's')
