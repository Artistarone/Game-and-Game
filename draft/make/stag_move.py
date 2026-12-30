"""The deer's movements, written into stag.glb and doe.glb"""
import pickle, sys
import numpy as np
import bake
import gaits as G
from gaits import D, TAU, line, loop

GAME = '/home/user/Game-and-Game/draft/game/models'
WALK = dict(hl=0., fl=.25, hr=.5, fr=.75); TROT = dict(hl=0., fr=.02, hr=.5, fl=.52); RUN = dict(hl=0., hr=.10, fr=.43, fl=.54)


def clips(b, say=True):
    out = []; speed = {}
    def add(name, T, r, v=0.):
        R, root, w = r; speed[name] = (T, v); out.append((name, *G.closed(T, R, root)))
        if say: G.report(name, w)
    add('walk', 1.12, G.gait(b, 1.7, 1.12, .62, WALK, (.10, .11), drop=.015, bounce=[(.012, .12, 2)], pitch=[(1.0, .3, 2)], neck=(6, 4, 2), nod=[(2.5, .33, 2)], headup=2, fold=(58, 0), load=(8, 8), push=(38, 42), back=(66, 62), roll=[(1.6, .30, 1)]), 1.7)
    add('trot', .62, G.gait(b, 4.6, .62, .40, TROT, (.24, .20), drop=.035, bounce=[(.040, .46, 2)], pitch=[(.8, .2, 2)], neck=(2, 0, -2), headup=-3, nod=[(1.2, .1, 2)], fold=(86, 0), load=(16, 16), push=(48, 54), back=(92, 84)), 4.6)
    add('gallop', .50, G.gait(b, 9., .50, (.27, .27), RUN, (.40, .30), drop=.075, bounce=[(.050, .92, 1), (.022, .40, 2)], pitch=[(5.0, .64, 1)], flex=[(9., .95, 1)], surge=[(.03, .2, 1)], neck=(8, 5, 1), nod=[(4., .62, 1)], headup=-9, tail=(-20, -26), ears=34, fold=(104, 0), load=(24, 20), reach=(.04, .02)), 9.)
    add('race', .44, G.gait(b, 14., .44, (.215, .215), RUN, (.46, .36), drop=.115, bounce=[(.060, .92, 1), (.030, .39, 2)], pitch=[(6.0, .64, 1)], flex=[(13., .95, 1)], surge=[(.04, .2, 1)], neck=(15, 10, 4), nod=[(5., .62, 1)], headup=-10, tail=(-34, -46), ears=44, fold=(112, 0), load=(28, 22), reach=(.06, .03)), 14.)
    # standing: breath, a look round, an ear
    n = 96; t = np.arange(n) / n; R = b.blank(n); w = lambda p, k: np.cos(TAU * k * (t - p)); T0 = 6.
    b.trunk(R, .3 * w(0, 3), .2 * w(0, 3), .5 * w(.02, 3), [1.5 * w(.1, 1) + .6 * w(0, 3), 1.2 * w(.12, 1), 1 * w(.14, 1)], 1.5 * w(.15, 1), (3 * w(0, 2), 4 * w(.05, 2)), 8 * np.exp(-((t - .4) / .03) ** 2) + 10 * np.exp(-((t - .7) / .02) ** 2))
    look = line(t, [(0, 0), (.15, 0), (.24, 1), (.46, 1), (.56, -.6), (.80, -.6), (.92, 0), (1, 0)]) * 20
    for k, u in (('neck_1', .25), ('neck_2', .55), ('neck_3', .8), ('head', 1.2), ('ear_l', 1.2), ('ear_r', 1.2)): R[:, b.ix[k]] = G.turny(D(look * u)) @ R[:, b.ix[k]]
    root = np.stack([.006 * w(.2, 1), -.004 + .003 * w(0, 3), 0 * t], 1); miss = {}
    for q in ('fl', 'fr', 'hl', 'hr'): miss[q] = b.leg(R, root, q[0], q[1], np.full(n, G.cx(b.J(f'hoof_{q[0]}_{q[1]}')).real + b.toe[0 if q[0] == 'f' else 1] + 0j), 0, 0, 0, inward=0).max()
    add('stand', T0, (R, root, miss))
    # grazing: the head goes to the grass, one foreleg stands ahead
    R = b.blank(n); nip = 3 * w(0, 5); b.trunk(R, 1.5, 3., 7. + .4 * w(0, 3), [66 + nip * .5, 82 + nip * .7, 88 + nip], 34 + nip * 1.4, (4 * w(0, 3), 8 * w(.03, 3)), 10 + 6 * w(.2, 7)); root = np.stack([0 * t, -.030 + .002 * w(0, 3), .02 * np.ones(n)], 1); miss = {}
    for q, dz in (('fl', .26), ('fr', -.12), ('hl', -.10), ('hr', .08)): miss[q] = b.leg(R, root, q[0], q[1], np.full(n, G.cx(b.J(f'hoof_{q[0]}_{q[1]}')).real + b.toe[0 if q[0] == 'f' else 1] + dz + 0j), 12 if dz < -.05 else 0, 6 if dz < -.05 else 0, 0, inward=0).max()
    add('graze', 7., (R, root, miss))
    # one-off movements: every leg's hoof is given against the body
    def free(T, n, trunk, up, legs, name, fwd=None):
        t = np.linspace(0, 1, n); R = b.blank(n); f = lambda k: line(t, k); b.trunk(R, *[[f(x) for x in q] if isinstance(q, list) and isinstance(q[0], list) else f(q) if isinstance(q, list) else q for q in trunk])
        root = np.stack([0 * t, f(up), 0 * t if fwd is None else f(fwd)], 1); miss = {}
        for q, (z, y, h, p, fo) in legs.items(): miss[q] = b.leg(R, root, q[0], q[1], G.cx(b.J(f'hoof_{q[0]}_{q[1]}')).real + b.toe[0 if q[0] == 'f' else 1] + f(z) + 1j * f(y), f(h), f(p), f(fo)).max()
        speed[name] = (T, 0.); out.append((name, t * T, R, root)); G.report(name, miss) if say else None
    # a high leap over something, from the gallop to the gallop
    fo = lambda s: ([(0, .35), (.12, .10), (.30, .22), (.62, .30), (.80, .62), (.90, .45), (1, -.10)], [(0, 0), (.14, .42), (.34, .74), (.60, .66), (.80, .34), (.90, .02), (1, 0)], [(0, 0), (.16, 80), (.38, 96), (.62, 70), (.80, 8), (.90, -4), (1, 10)], [(0, 0), (.16, 70), (.38, 90), (.62, 60), (.80, 2), (.90, -8), (1, -10)], [(0, 0), (.16, 70), (.38, 118), (.62, 104), (.80, 14), (.90, 0), (1, 0)])
    hi = lambda s: ([(0, .55), (.10, .30), (.26, -.62), (.42, -.90), (.62, -.62), (.82, .10), (1, .55)], [(0, .10), (.08, 0), (.24, 0), (.42, .40), (.62, .66), (.82, .52), (1, .12)], [(0, 0), (.12, 0), (.26, 62), (.44, 116), (.64, 100), (.84, 40), (1, 0)], [(0, -10), (.12, -14), (.26, 44), (.44, 100), (.64, 88), (.84, 30), (1, -4)], [(0, 0), (1, 0)])
    free(.95, 40, ([(0, -6), (.16, -20), (.36, -12), (.62, 6), (.84, 14), (1, 4)], [(0, -2), (.16, -18), (.36, -10), (.62, 7), (.84, 12), (1, 3)], [(0, 0), (.16, -17), (.36, -8), (.62, 9), (.84, 12), (1, 4)], [[(0, 6), (.2, -8), (.5, 8), (.85, 6), (1, 8)], [(0, 4), (.2, -8), (.5, 6), (.85, 0), (1, 5)], [(0, 1), (.2, -8), (.5, 4), (.85, -5), (1, 1)]], [(0, -8), (.3, -8), (.6, 4), (.85, -8), (1, -8)], [[(0, -20), (.4, -44), (1, -24)], [(0, -26), (.4, -60), (1, -30)]], 40),
         [(0, -.10), (.16, -.02), (.35, .06), (.60, .06), (.84, .0), (1, -.09)], dict(fl=fo(0), fr=fo(1), hl=hi(0), hr=hi(1)), 'leap')
    # bucking, over and over: croup up and hind legs out, then the forehand up
    fo = lambda s: ([(0, .02), (.16, -.04), (.46, -.02), (.62, .12), (.78, .20), (.92, .08), (1, .02)], [(0, 0), (.50, 0), (.64, .30 + s), (.78, .44 - s), (.92, .06), (1, 0)], [(0, 0), (.50, 14), (.62, 70), (.78, 78), (.93, 0), (1, 0)], [(0, -8), (.25, -14), (.50, 10), (.62, 60), (.78, 66), (.93, -4), (1, -8)], [(0, 0), (.50, 0), (.64, 84), (.78, 96), (.93, 6), (1, 0)])
    hi = lambda s: ([(0, .22), (.10, .10), (.24, -.55), (.34, -1.02 - s), (.44, -.55), (.56, .16), (.70, .24), (1, .22)], [(0, 0), (.08, .02), (.22, .62), (.34, .98 + s), (.44, .60), (.56, .03), (.66, 0), (1, 0)], [(0, 0), (.08, 30), (.22, 96), (.34, 118), (.44, 84), (.56, 6), (1, 0)], [(0, -8), (.08, 20), (.22, 84), (.34, 104), (.44, 70), (.56, -4), (.72, -14), (1, -8)], [(0, 0), (1, 0)])
    free(.80, 40, ([(0, -4), (.12, -2), (.32, 27), (.52, 4), (.76, -17), (.92, -8), (1, -4)], [(0, -3), (.12, 2), (.32, 25), (.52, 5), (.76, -19), (.92, -8), (1, -3)], [(0, -2), (.12, 4), (.32, 22), (.52, 6), (.76, -20), (.92, -7), (1, -2)], [[(0, 4), (.32, 44), (.56, 14), (.78, -14), (1, 4)], [(0, 2), (.32, 50), (.56, 16), (.78, -8), (1, 2)], [(0, 0), (.32, 48), (.56, 14), (.78, -2), (1, 0)]], [(0, -4), (.34, 24), (.60, -6), (.80, 8), (1, -4)], (30, 40), 30.),
         [(0, -.09), (.12, -.04), (.32, .40), (.44, .22), (.56, -.06), (.76, -.13), (1, -.09)], dict(fl=fo(.03), fr=fo(-.03), hl=hi(.05), hr=hi(-.04)), 'buck')
    return out, speed


if __name__ == '__main__':
    d = pickle.load(open('/home/user/film/models/stag.pkl', 'rb')); b = G.Body(d['names'], d['par'], d['head']); c, speed = clips(b)
    bake.write(f'{GAME}/stag.glb', d['prims'], d['names'], d['par'], d['head'], c); bake.write(f'{GAME}/doe.glb', d['doe'], d['names'], d['par'], d['head'], c); print(speed)
