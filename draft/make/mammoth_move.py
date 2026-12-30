"""The mammoth's movements, written into mammoth.glb"""
import pickle, sys
import numpy as np
import bake
import gaits as G
from gaits import D, TAU, line, loop
from meshes import step

GAME = '/home/user/Game-and-Game/draft/game/models'
WALK = dict(hl=0., fl=.22, hr=.5, fr=.72); RUN = dict(hl=0., fl=.17, hr=.5, fr=.67)
N = 6


class Big(G.Body):
    """legs like columns: the shoulder blade swings with them more than a deer's does"""
    def leg(s, *a, **k): k.setdefault('blade', .62); return super().leg(*a, **k)


def nose(b, R, turns, side=0.):
    """the trunk: turns of its six pieces in degrees, seen from the side (- lifts the tip forward) and to the left"""
    t = len(R)
    for i in range(N): R[:, b.ix[f'trunk_{i + 1}']] = G.turnz(D(np.broadcast_to(np.asarray(side[i] if np.ndim(side) else side, float), (t,)))) @ G.turnx(D(np.broadcast_to(np.asarray(turns[i], float), (t,))))


def coat(b, R, back, out=0., wave=None):
    """the long hair at the sides: swept back by the wind, swinging"""
    t = len(R); w = np.zeros(t) if wave is None else wave
    for k in (1, 2, 3):
        for s, m in (('l', 1), ('r', -1)): R[:, b.ix[f'hair_{k}_{s}']] = G.turnz(D(m * (out + 5 * np.roll(w, k) * m + 2 * np.abs(w)))) @ G.turnx(D(back + 5 * np.roll(w, 2 * k)))


def ears(b, R, a):
    for s, m in (('l', 1), ('r', -1)): R[:, b.ix['ear_' + s]] = R[:, b.ix['head']] @ G.turny(D(np.broadcast_to(np.asarray(a, float), (len(R),)) * m))


def clips(b, say=True):
    out = []; speed = {}; n = G.n; ph = np.arange(n) / n; c = lambda k, p: np.cos(TAU * k * (ph - p))
    def add(name, T, r, v=0.):
        R, root, w = r; speed[name] = (T, v); out.append((name, *G.closed(T, R, root)))
        if say: G.report(name, w)
    foot = dict(fold=(46, 0), load=(3, 3), push=(26, 30), back=(44, 40), inward=1.2) if 0 else dict(fold=(46, 0), load=(3, 3), push=(26, 30), back=(44, 40))
    r = G.gait(b, 2.0, 1.45, .64, WALK, (.17, .16), drop=.075, bounce=[(.022, .10, 2)], pitch=[(.8, .3, 2)], neck=(2, 1), nod=[(2.2, .36, 2)], headup=0, roll=[(2.0, .30, 1)], **foot)
    nose(b, r[0], [3 * c(2, .4 + .05 * i) * (i + 1) / N * 2.2 for i in range(N)], [5 * c(1, .1 + .07 * i) * (i + 1) / N for i in range(N)]); coat(b, r[0], 4, 0, c(2, .2)); ears(b, r[0], 6 + 9 * c(1, .3)); add('walk', 1.45, r, 2.0)
    r = G.gait(b, 5.2, .84, .43, RUN, (.27, .22), drop=.13, bounce=[(.055, .12, 2)], pitch=[(1.4, .32, 2)], neck=(1, 0), nod=[(3.0, .38, 2)], headup=-3, roll=[(3.2, .30, 1)], tail=(-14, -20), **dict(foot, fold=(62, 0), push=(34, 38), back=(58, 52)))
    nose(b, r[0], [-4 - 3 * i + 5 * c(2, .4 + .06 * i) * (i + 1) / N * 2 for i in range(N)], [8 * c(1, .1 + .08 * i) * (i + 1) / N for i in range(N)]); coat(b, r[0], 12, 1, 1.5 * c(2, .2)); ears(b, r[0], 16 + 12 * c(1, .3)); add('trot', .84, r, 5.2)
    for name, v, T, du, k in (('gallop', 10.5, .60, .30, 1.), ('race', 16., .475, .25, 1.2)):
        r = G.gait(b, v, T, du, RUN, (.42, .34), drop=.20 * k, bounce=[(.095, .13, 2)], pitch=[(2.6 * k, .32, 2)], flex=[(2.5 * k, .1, 2)], neck=(6 * k, 4 * k), nod=[(4.0, .36, 2)], headup=2, roll=[(4.2, .30, 1)], tail=(-34, -48), ears=0, **dict(foot, fold=(80, 0), push=(40, 44), back=(72, 62), load=(6, 6)))
        nose(b, r[0], [a + 6 * c(2, .4 + .06 * i) * (i + 1) / N * 1.6 for i, a in enumerate((-16, -8, 12, 38, 66, 92))], [9 * c(1, .1 + .08 * i) * (i + 1) / N for i in range(N)]); coat(b, r[0], 24 * k, 3, 2.2 * c(2, .2)); ears(b, r[0], 34 + 10 * c(2, .3)); add(name, T, r, v)
    # standing: breath, ears, the trunk swings to and fro
    n = 96; t = np.arange(n) / n; w = lambda p, k: np.cos(TAU * k * (t - p)); T0 = 7.; toe = lambda q, dz=0.: np.full(n, G.cx(b.J(f'hoof_{q[0]}_{q[1]}')).real + b.toe[0 if q[0] == 'f' else 1] + dz + 0j)
    R = b.blank(n); b.trunk(R, .2 * w(0, 2), .3 * w(0, 2), .5 * w(.02, 2), [1.0 * w(.1, 1), .8 * w(.12, 1)], 1.4 * w(.15, 1), (4 * w(0, 2), 6 * w(.05, 2)), roll=.8 * w(.2, 1)); look = 9 * w(.3, 1) + 4 * w(.1, 2)
    for k, u in (('neck_1', .4), ('neck_2', .8), ('head', 1.2)): R[:, b.ix[k]] = G.turny(D(look * u)) @ R[:, b.ix[k]]
    nose(b, R, [5 * w(.1 + .03 * i, 2) * (i + 1) / N - 3 * i * (.5 + .5 * w(.4, 1)) for i in range(N)], [9 * w(.05 * i, 1) * (i + 1) / N for i in range(N)]); coat(b, R, 1, 0, .5 * w(0, 2)); ears(b, R, 10 + 22 * np.exp(-((t - .3) / .04) ** 2) + 22 * np.exp(-((t - .42) / .04) ** 2) + 18 * np.exp(-((t - .8) / .04) ** 2))
    root = np.stack([.018 * w(.2, 1), -.012 + .006 * w(0, 2), 0 * t], 1); miss = {q: b.leg(R, root, q[0], q[1], toe(q), 0, 0, 0, inward=0).max() for q in ('fl', 'fr', 'hl', 'hr')}; add('stand', T0, (R, root, miss))
    # feeding: the trunk gathers grass and carries it to the mouth
    R = b.blank(n); up = loop(t, [(0, 0), (.10, 0), (.24, 1), (.36, 1), (.50, 0), (.60, 0), (.74, 1), (.86, 1), (.97, 0)]); b.trunk(R, .6, 1.2, 2.5 + .3 * w(0, 2), [7 - 3 * up, 9 - 4 * up], 14 - 12 * up, (4 * w(0, 2), 6 * w(.05, 2))); down = (-14, -20, -16, -6, 18, 40); mouth = (-26, -34, 4, 74, 138, 176); nose(b, R, [a + (q - a) * up + 3 * w(.1 * i, 6) for i, (a, q) in enumerate(zip(down, mouth))], [6 * w(.05 * i, 1) * (i + 1) / N * (1 - up) for i in range(N)]); coat(b, R, 1, 0, .4 * w(0, 2)); ears(b, R, 8 + 12 * w(.2, 2))
    root = np.stack([0 * t, -.05 + .005 * w(0, 2), .02 * np.ones(n)], 1); miss = {q: b.leg(R, root, q[0], q[1], toe(q, dz), 0, 0, 0, inward=0).max() for q, dz in (('fl', .35), ('fr', -.15), ('hl', -.12), ('hr', .15))}; add('graze', 8., (R, root, miss))
    # shaking itself to be rid of somebody: the whole body swings about its long axis, the forefeet stamp in turn
    n = 48; t = np.arange(n) / n; w = lambda p, k: np.cos(TAU * k * (t - p)); R = b.blank(n); b.trunk(R, 1.5 * w(.1, 2), -2 + 2 * w(.1, 2), -4 + 3 * w(.1, 2), [-4 + 5 * w(.16, 2), -5 + 6 * w(.18, 2)], -6 + 8 * w(.2, 2), (-20 + 20 * w(.1, 2), -30 + 26 * w(.2, 2)), roll=11 * w(0, 1), sway=8 * w(.12, 1))
    for k, u in (('neck_1', 6), ('neck_2', 12), ('head', 20)): R[:, b.ix[k]] = G.turny(D(u * w(.20, 1))) @ R[:, b.ix[k]]
    nose(b, R, [-20 - 10 * i + 14 * w(.1 + .05 * i, 2) for i in range(N)], [34 * w(.24 + .06 * i, 1) * (i + 2) / N for i in range(N)]); coat(b, R, 2, 8, 4.5 * w(.12, 1)); ears(b, R, 34 + 26 * w(.2, 2)); lift = lambda p: .30 * np.maximum(0, w(p, 1)) ** 1.5
    root = np.stack([.10 * w(.02, 1), -.10 + .05 * w(.1, 2), 0 * t], 1); miss = {}
    for q, p in (('fl', .75), ('fr', .25), ('hl', None), ('hr', None)): y = lift(p) if p is not None else 0 * t; miss[q] = b.leg(R, root, q[0], q[1], np.full(n, G.cx(b.J(f'hoof_{q[0]}_{q[1]}')).real + b.toe[0]) + 1j * y, 18 * y / .3, 20 * y / .3, 46 * y / .3, inward=0).max()
    add('buck', 1.15, (R, root, miss))
    # one-off movements
    def free(T, n, trunk, up, legs, name, fwd=None, tr=None, ear=None, hair=None):
        t = np.linspace(0, 1, n); R = b.blank(n); f = lambda k: line(t, k); b.trunk(R, *[[f(x) for x in q] if isinstance(q, list) and isinstance(q[0], list) else f(q) if isinstance(q, list) else q for q in trunk]); nose(b, R, [f(k) for k in tr]); ears(b, R, f(ear)); coat(b, R, f(hair[0]), f(hair[1]))
        root = np.stack([0 * t, f(up), 0 * t if fwd is None else f(fwd)], 1); miss = {}
        for q, (z, y, h, p, fo) in legs.items(): miss[q] = b.leg(R, root, q[0], q[1], G.cx(b.J(f'hoof_{q[0]}_{q[1]}')).real + b.toe[0 if q[0] == 'f' else 1] + f(z) + 1j * f(y), f(h), f(p), f(fo)).max()
        speed[name] = (T, 0.); out.append((name, t * T, R, root)); G.report(name, miss) if say else None
    # up on the hind legs and down with all its weight; the forefeet strike at .66 of the time
    fo = lambda s: ([(0, 0), (.16, 0), (.34, .30 + s), (.50, .42), (.66, .18), (.80, .16), (1, 0)], [(0, 0), (.13, 0), (.34, 1.35 + s), (.48, 1.62 - s), (.58, .95), (.66, 0), (1, 0)], [(0, 0), (.13, 10), (.34, 52), (.50, 44), (.66, 0), (1, 0)], [(0, 0), (.13, 8), (.34, 48), (.50, 40), (.66, 0), (1, 0)], [(0, 0), (.13, 6), (.34, 74), (.50, 66), (.62, 10), (.66, 0), (1, 0)])
    hi = ([(0, 0), (.3, .10), (1, 0)], [(0, 0), (1, 0)], [(0, 0), (1, 0)], [(0, 0), (1, 0)], [(0, 0), (1, 0)])
    free(1.5, 48, ([(0, 0), (.12, 3), (.36, -25), (.50, -28), (.66, 5), (.74, 6), (1, 0)], [(0, 0), (.12, 4), (.36, -27), (.50, -30), (.66, 6), (.74, 7), (1, 0)], [(0, 0), (.12, 6), (.36, -30), (.50, -33), (.66, 9), (.74, 9), (1, 0)], [[(0, 0), (.12, 8), (.36, -34), (.50, -36), (.68, 20), (.78, 14), (1, 0)], [(0, 0), (.12, 9), (.36, -36), (.50, -38), (.68, 26), (.78, 17), (1, 0)]], [(0, 0), (.12, 10), (.36, -32), (.50, -34), (.69, 32), (.80, 18), (1, 0)], [[(0, 0), (.4, -40), (1, 0)], [(0, 0), (.4, -60), (1, 0)]]),
         [(0, 0), (.12, -.10), (.36, -.12), (.50, -.10), (.66, -.16), (.74, -.20), (1, 0)], dict(fl=fo(.05), fr=fo(-.05), hl=hi, hr=hi), 'rear', fwd=[(0, 0), (.36, -.12), (.66, .05), (1, 0)], tr=[[(0, 0), (.14, 10), (.36, a), (.52, a), (.68, 14 + 4 * i), (.8, -6), (1, 0)] for i, a in enumerate((-62, -96, -122, -134, -126, -104))], ear=[(0, 8), (.3, 60), (.6, 60), (1, 8)], hair=([(0, 0), (.36, -18), (.52, -20), (.72, 26), (.86, -8), (1, 0)], [(0, 0), (.4, 6), (.72, 14), (1, 0)]))
    # the call: head and trunk go up
    st = lambda z: ([(0, z), (1, z)], [(0, 0), (1, 0)], [(0, 0), (1, 0)], [(0, 0), (1, 0)], [(0, 0), (1, 0)])
    free(2.2, 56, ([(0, 0), (.3, -1), (.7, -1), (1, 0)], [(0, 0), (.3, -1), (.7, -1), (1, 0)], [(0, 0), (.14, 3), (.3, -2), (.7, -2), (1, 0)], [[(0, 0), (.14, 6), (.3, -16), (.7, -17), (1, 0)], [(0, 0), (.14, 8), (.3, -20), (.7, -22), (1, 0)]], [(0, 0), (.14, 10), (.3, -24), (.5, -22), (.7, -25), (1, 0)], [[(0, 0), (.4, -30), (1, 0)], [(0, 0), (.4, -40), (1, 0)]]),
         [(0, 0), (.14, -.06), (.3, -.03), (.7, -.03), (1, 0)], dict(fl=st(0), fr=st(0), hl=st(0), hr=st(0)), 'call', tr=[[(0, 0), (.14, 12), (.32, a), (.45, a + 7), (.55, a - 5), (.68, a), (1, 0)] for i, a in enumerate((-58, -92, -118, -126, -112, -84))], ear=[(0, 8), (.25, 58), (.7, 60), (1, 8)], hair=([(0, 0), (.3, -6), (1, 0)], [(0, 0), (.3, 4), (1, 0)]))
    return out, speed


if __name__ == '__main__':
    d = pickle.load(open('/home/user/film/models/mammoth.pkl', 'rb')); b = Big(d['names'], d['par'], d['head'], toe=(.16, .16)); c, speed = clips(b); bake.write(f'{GAME}/mammoth.glb', d['prims'], d['names'], d['par'], d['head'], c); print(speed)
