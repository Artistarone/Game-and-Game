"""The wolves' movements, written into wolf.glb"""
import pickle, sys
import numpy as np
import bake
import gaits as G
from gaits import D, TAU, line, loop

GAME = '/home/user/Game-and-Game/draft/game/models'
WALK = dict(hl=0., fl=.25, hr=.5, fr=.75); TROT = dict(hl=0., fr=.02, hr=.5, fl=.52); RUN = dict(hl=0., hr=.10, fr=.42, fl=.53)


def clips(b, say=True):
    out = []; speed = {}; n = G.n; ph = np.arange(n) / n; c = lambda k, p: np.cos(TAU * k * (ph - p))
    def jaw(R, a): R[:, b.ix['jaw']] = R[:, b.ix['head']] @ G.turnx(D(np.broadcast_to(np.asarray(a, float), (len(R),))))
    def tail(R, a, side=0.):
        for i in range(3): R[:, b.ix[f'tail_{i + 1}']] = G.turny(D(np.broadcast_to(np.asarray(side, float), (len(R),)) * (i + 1) * .5)) @ G.turnx(D(np.broadcast_to(np.asarray(a[i], float), (len(R),))))
    def add(name, T, r, v=0.):
        R, root, w = r; speed[name] = (T, v); out.append((name, *G.closed(T, R, root)))
        if say: G.report(name, w)
    paw = dict(load=(10, 8), inward=1.) if 0 else dict(load=(10, 8))
    r = G.gait(b, 1.5, .92, .62, WALK, (.07, .07), drop=.10, bounce=[(.010, .12, 2)], pitch=[(1.0, .3, 2)], neck=(30, 24), nod=[(2.0, .33, 2)], headup=-6, fold=(52, 0), push=(34, 38), back=(58, 52), roll=[(2.4, .30, 1)], ears=30, **paw); jaw(r[0], 8 + 3 * c(1, 0)); tail(r[0], (-8, -14, -6), 12 * c(1, .1)); add('walk', .92, r, 1.5)
    r = G.gait(b, 4.2, .50, .40, TROT, (.14, .12), drop=.07, bounce=[(.030, .46, 2)], pitch=[(1.0, .2, 2)], neck=(18, 14), headup=-2, nod=[(1.4, .1, 2)], fold=(78, 0), push=(44, 48), back=(80, 72), ears=26, **paw); jaw(r[0], 10 + 4 * c(2, 0)); tail(r[0], (-24, -20, -8), 8 * c(1, .1)); add('trot', .50, r, 4.2)
    for name, v, T, du, k in (('gallop', 9.5, .42, .24, 1.), ('race', 14.5, .36, .185, 1.25)):
        r = G.gait(b, v, T, du, RUN, (.26, .24), drop=.075 * k, bounce=[(.050, .92, 1), (.022, .40, 2)], pitch=[(7.0 * k, .64, 1)], flex=[(17. * k, .95, 1)], surge=[(.03, .2, 1)], neck=(24, 20), nod=[(5., .62, 1)], headup=-3, ears=55, fold=(100, 0), push=(48, 54), back=(96, 88), reach=(.05, .04), **paw); jaw(r[0], 15 + 7 * c(1, .1)); tail(r[0], (-40 + 9 * c(1, .1), -34 + 13 * c(1, .2), -16 + 16 * c(1, .3)), 10 * c(1, .4)); add(name, T, r, v)
    # standing, growling: head low, weight ahead
    n = 72; t = np.arange(n) / n; w = lambda p, k: np.cos(TAU * k * (t - p)); toe = lambda q, dz=0.: np.full(n, G.cx(b.J(f'hoof_{q[0]}_{q[1]}')).real + b.toe[0] + dz + 0j)
    R = b.blank(n); b.trunk(R, -2 + .4 * w(0, 5), 1. + .5 * w(0, 5), 4 + .8 * w(0, 5), [38 + 2 * w(.1, 1) + w(0, 5), 32 + 2 * w(.12, 1)], -8 + 2 * w(.15, 1), ears=40); look = 14 * w(.3, 1)
    for k, u in (('neck_1', .3), ('neck_2', .7), ('head', 1.2)): R[:, b.ix[k]] = G.turny(D(look * u)) @ R[:, b.ix[k]]
    jaw(R, 9 + 5 * w(0, 5)); tail(R, (-6, -10, -4), 18 * w(0, 3)); root = np.stack([.006 * w(.2, 1), -.075 + .004 * w(0, 5), 0 * t], 1); miss = {q: b.leg(R, root, q[0], q[1], toe(q, dz), 0, 0, 0, inward=0).max() for q, dz in (('fl', .09), ('fr', -.05), ('hl', -.10), ('hr', .06))}; add('stand', 3.2, (R, root, miss))
    # with its claws in something that moves: flat, legs apart, scrabbling upwards
    r = G.gait(b, 1.1, .46, .55, TROT, (.09, .09), drop=.36, bounce=[(.018, .1, 2)], pitch=[(2.0, .2, 2)], neck=(26, 14), nod=[(6., .1, 2)], headup=-26, fold=(70, 0), push=(40, 44), back=(70, 60), ears=60, roll=[(5., .2, 1)], **paw); jaw(r[0], 24 + 12 * c(2, .3)); tail(r[0], (-30, -10, 10), 26 * c(1, .1)); add('cling', .46, r, 1.1)
    def free(T, n, trunk, up, legs, name, fwd=None, jw=0., tl=((0, 0, 0),), quiet=False):
        t = np.linspace(0, 1, n); R = b.blank(n); f = lambda k: line(t, k); b.trunk(R, *[[f(x) for x in q] if isinstance(q, list) and isinstance(q[0], list) else f(q) if isinstance(q, list) else q for q in trunk]); jaw(R, f(jw) if isinstance(jw, list) else jw); tail(R, [f(k) for k in tl])
        root = np.stack([0 * t, f(up), 0 * t if fwd is None else f(fwd)], 1); miss = {}
        for q, (z, y, h, p, fo) in legs.items(): miss[q] = b.leg(R, root, q[0], q[1], G.cx(b.J(f'hoof_{q[0]}_{q[1]}')).real + b.toe[0 if q[0] == 'f' else 1] + f(z) + 1j * f(y), f(h), f(p), f(fo)).max()
        speed[name] = (T, 0.); out.append((name, t * T, R, root)); G.report(name, miss) if say else None
    # the pounce: from the run, claws ahead, and into the run again
    fo = lambda s: ([(0, .28), (.12, .10), (.30, .42 + s), (.62, .52), (.80, .50), (.90, .36), (1, -.05)], [(0, 0), (.14, .32), (.34, .72 + s), (.60, .66), (.80, .30), (.90, .02), (1, 0)], [(0, 0), (.16, 60), (.38, 30), (.62, -20), (.80, 0), (.90, -4), (1, 8)], [(0, 0), (.16, 50), (.38, 20), (.62, -24), (.80, -4), (.90, -8), (1, -8)], [(0, 0), (.16, 80), (.38, 44), (.62, 14), (.80, 6), (.90, 0), (1, 0)])
    hi = lambda s: ([(0, .42), (.10, .24), (.26, -.50), (.42, -.74 - s), (.62, -.60), (.82, .08), (1, .42)], [(0, .08), (.08, 0), (.24, 0), (.42, .34), (.62, .50), (.82, .38), (1, .10)], [(0, 0), (.12, 0), (.26, 58), (.44, 112), (.64, 98), (.84, 38), (1, 0)], [(0, -8), (.12, -10), (.26, 40), (.44, 96), (.64, 84), (.84, 28), (1, -4)], [(0, 0), (1, 0)])
    free(.80, 36, ([(0, -4), (.16, -20), (.36, -12), (.62, 5), (.84, 12), (1, 3)], [(0, 0), (.16, -20), (.36, -12), (.62, 7), (.84, 12), (1, 2)], [(0, 2), (.16, -20), (.36, -12), (.62, 9), (.84, 12), (1, 3)], [[(0, 22), (.2, 2), (.5, 14), (.85, 20), (1, 24)], [(0, 18), (.2, 2), (.5, 10), (.85, 12), (1, 20)]], [(0, -3), (.3, -16), (.6, -12), (.85, -10), (1, -3)], (0, 0), 55.),
         [(0, -.08), (.16, -.02), (.35, .05), (.60, .05), (.84, .0), (1, -.08)], dict(fl=fo(.04), fr=fo(-.03), hl=hi(.04), hr=hi(0)), 'leap', jw=[(0, 14), (.25, 34), (.6, 38), (.75, 6), (1, 14)], tl=([(0, -40), (.3, -70), (.7, -20), (1, -40)], [(0, -34), (.3, -60), (.7, -10), (1, -34)], [(0, -16), (.3, -40), (.7, 10), (1, -16)]))
    # throwing somebody off
    fo = lambda s: ([(0, .02), (.16, -.04), (.46, -.02), (.62, .10), (.78, .16), (.92, .06), (1, .02)], [(0, 0), (.50, 0), (.64, .24 + s), (.78, .34 - s), (.92, .05), (1, 0)], [(0, 0), (.50, 14), (.62, 60), (.78, 66), (.93, 0), (1, 0)], [(0, -8), (.25, -12), (.50, 10), (.62, 52), (.78, 56), (.93, -4), (1, -8)], [(0, 0), (.50, 0), (.64, 74), (.78, 84), (.93, 6), (1, 0)])
    hi = lambda s: ([(0, .16), (.10, .08), (.24, -.38), (.34, -.72 - s), (.44, -.38), (.56, .12), (.70, .18), (1, .16)], [(0, 0), (.08, .02), (.22, .46), (.34, .74 + s), (.44, .44), (.56, .03), (.66, 0), (1, 0)], [(0, 0), (.08, 30), (.22, 92), (.34, 112), (.44, 80), (.56, 6), (1, 0)], [(0, -8), (.08, 20), (.22, 80), (.34, 98), (.44, 66), (.56, -4), (.72, -12), (1, -8)], [(0, 0), (1, 0)])
    free(.66, 34, ([(0, -4), (.12, -2), (.32, 25), (.52, 4), (.76, -18), (.92, -8), (1, -4)], [(0, -3), (.12, 2), (.32, 26), (.52, 5), (.76, -20), (.92, -8), (1, -3)], [(0, -2), (.12, 4), (.32, 24), (.52, 6), (.76, -22), (.92, -7), (1, -2)], [[(0, 20), (.32, 52), (.56, 26), (.78, -2), (1, 20)], [(0, 16), (.32, 50), (.56, 24), (.78, 0), (1, 16)]], [(0, -6), (.34, 20), (.60, -8), (.80, 6), (1, -6)], (0, 0), 55.),
         [(0, -.07), (.12, -.03), (.32, .28), (.44, .16), (.56, -.05), (.76, -.10), (1, -.07)], dict(fl=fo(.02), fr=fo(-.02), hl=hi(.04), hr=hi(-.03)), 'buck', jw=20., tl=([(0, -30), (1, -30)], [(0, -20), (1, -20)], [(0, 0), (1, 0)]))
    # rolled up, tumbling; and lying dazed on its side is the same thing put on the ground
    st = lambda z, y, h, p, k: tuple([(0, v), (1, v)] for v in (z, y, h, p, k))
    free(1., 2, ([(0, -22), (1, -22)], [(0, 6), (1, 6)], [(0, 34), (1, 34)], [[(0, 66), (1, 66)], [(0, 84), (1, 84)]], [(0, 70), (1, 70)], (0, 0), 50.), [(0, -.05), (1, -.05)], dict(fl=st(-.10, .42, 30, 40, 60), fr=st(-.02, .50, 40, 40, 70), hl=st(.34, .40, 40, 50, 0), hr=st(.26, .48, 30, 60, 0)), 'curl', jw=18., tl=([(0, 40), (1, 40)], [(0, 60), (1, 60)], [(0, 70), (1, 70)]))
    return out, speed


if __name__ == '__main__':
    d = pickle.load(open('/home/user/film/models/wolf.pkl', 'rb')); b = G.Body(d['names'], d['par'], d['head'], toe=(.07, .065)); c, speed = clips(b); bake.write(f'{GAME}/wolf.glb', d['prims'], d['names'], d['par'], d['head'], c); print(speed)
