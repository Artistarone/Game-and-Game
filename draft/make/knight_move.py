"""The knight's movements, written into knight.glb: standing, running, leaping, holding on, riding."""
import pickle, sys
import numpy as np
import bake, run
import knight as K_
from knight import about, places, curl, K
from mocap import unit, frame
from gaits import line, loop, TAU

GAME = '/home/user/Game-and-Game/draft/game/models'; V = lambda *a: np.array(a, float); X, Y, Z = np.eye(3)


class Man:
    def __init__(s, H):
        s.H, s.names, s.par, s.head = H, H['names'], H['par'], H['head']; s.ix = {a: i for i, a in enumerate(s.names)}; s.J = lambda a: s.head[s.ix[a]]

    def rest(s): return np.tile(np.eye(3), (len(s.names), 1, 1))

    def trunk(s, R, pelvis, chest, head, neck=None):
        """turns of hips, chest and head; what lies between shares them"""
        from scipy.spatial.transform import Rotation as Ro, Slerp
        mid = Slerp([0, 1], Ro.from_matrix(np.stack([pelvis, chest]))); ix = s.ix; R[ix['pelvis']] = pelvis
        for b, u in (('spine_01', .33), ('spine_02', .67), ('spine_03', 1.)): R[ix[b]] = mid(u).as_matrix()
        nk = Slerp([0, 1], Ro.from_matrix(np.stack([chest, head]))); R[ix['neck_01']] = nk(.5).as_matrix(); R[ix['head']] = head
        for sd in 'lr': R[ix['clavicle_' + sd]] = chest
        for n, i in ix.items():
            if n.startswith('cape'): R[i] = chest
            if n.startswith('front'): R[i] = pelvis

    def at(s, R, root, b): return places(s.par, s.head, R, root)[s.ix[b]]

    def leg(s, R, root, sd, foot, sole, knee):
        """hip to ankle in two bones; `foot` place of the ankle, `sole` turn of the foot, `knee` where it points"""
        ix, J = s.ix, s.J; q = '_' + sd; B = s.at(R, root, 'thigh' + q); u, w = J('calf' + q) - J('thigh' + q), J('foot' + q) - J('calf' + q); l1, l2 = np.linalg.norm(u), np.linalg.norm(w)
        d = V(*foot) - B; D = np.clip(np.linalg.norm(d), abs(l1 - l2) * 1.05, (l1 + l2) * .9985); d = unit(d); al = np.arccos(np.clip((l1 ** 2 + D ** 2 - l2 ** 2) / (2 * l1 * D), -1, 1)); k = V(*knee); k = unit(k - (k @ d) * d); td = d * np.cos(al) + k * np.sin(al); kn = B + td * l1; cd = unit(B + d * D - kn)
        ax = unit(np.cross(k, d)); m = 1 if sd == 'l' else -1; ax = ax * np.sign(ax @ X + 1e-9); a0 = X
        R[ix['thigh' + q]] = frame(td, ax) @ frame(u, a0).T; R[ix['calf' + q]] = frame(cd, ax) @ frame(w, a0).T; R[ix['foot' + q]] = sole; R[ix['ball' + q]] = sole

    def arm(s, R, root, sd, hand, out, wrist=0., fist=0., palm=None):
        """shoulder to wrist in two bones; `out` where the elbow points; `palm`: where the inside of the hand looks"""
        ix = s.ix; m = 1 if sd == 'l' else -1; K_.reach(R, s.names, s.par, s.head, root, sd, V(*hand) / K, out); F = R[ix['lowerarm_' + sd]]; R[ix['hand_' + sd]] = F @ about(X, 14 + wrist)
        if palm is not None:                                                       # turn the forearm and the hand round the forearm's own line
            d = unit(F @ (s.J('hand_' + sd) - s.J('lowerarm_' + sd))); now = R[ix['hand_' + sd]] @ V(-m, 0, 0); now = unit(now - (now @ d) * d); w = V(*palm); w = unit(w - (w @ d) * d); a = np.degrees(np.arctan2(np.cross(now, w) @ d, now @ w)); T = about(d, a); R[ix['hand_' + sd]] = T @ R[ix['hand_' + sd]]; R[ix['lowerarm_' + sd]] = about(d, a * .5) @ F
        f = lambda a, b: tuple(x + (y - x) * fist for x, y in zip(a, b)); curl(R, s.names, sd, f((24, 34, 24), (74, 86, 52)), f((4, 8, 8), (-6, 8, 8))); R[ix['sword_' + sd]] = R[ix['hand_' + sd]]


def fingers_run(names):
    def f(R, F, a, swing):
        s_ = np.gradient(swing); flop = 6 * np.roll(s_ / np.abs(s_).max(), 4)
        for t in range(len(R)): R[t, names.index('hand_' + a)] = F[t] @ about(X, 8 + flop[t]); curl(R[t], names, a, (52, 66, 40), (0, 14, 14)); R[t, names.index('sword_' + a)] = R[t, names.index('hand_' + a)]
    return f


def moving(H):
    out = []; m = Man(H); names = H['names']; ix = m.ix
    # the run
    for name, kw in (('run', dict(T=.52, reach=1.22, lift=18., lean=-12., bounce=1.4, stance=.29, wide=16., swing=1.25, gaze=-3.)), ('sprint', dict(T=.46, reach=1.52, lift=30., lean=-4., bounce=1.75, stance=.25, wide=20., swing=1.42, gaze=-5.))):
        _, R, root, T, v = run.make(H=H, narrow=.62, fingers=fingers_run(names), **kw)
        for t in range(len(R)):
            for n, i in ix.items():
                if n.startswith('cape'): R[t, i] = R[t, ix['spine_03']]
                if n.startswith('front'): R[t, i] = R[t, ix['pelvis']]
        q = np.r_[np.arange(run.n), 0]; out.append((name, np.arange(run.n + 1) / run.n * T, R[q], root[q])); print(name, 'speed', round(v, 2), 'T', T)
    # standing, breathing
    n = 32; Rs, rt = [], []
    for t in range(n + 1):
        b = np.sin(TAU * t / n); R = m.rest(); m.trunk(R, about(Y, 4), about(Y, -3) @ about(X, -1.2 + b * .9), about(Y, 5 + 2 * np.sin(TAU * t / n + 1)) @ about(X, 1 - b * .5)); root = V(.012, -.020 - .003 * b, 0)
        m.leg(R, root, 'l', m.J('foot_l') + V(.03, 0, .07), about(Y, 8), (.25, 0, 1.)); m.leg(R, root, 'r', m.J('foot_r') + V(-.03, 0, -.07), about(Y, -16), (-.35, 0, 1.))
        for sd, s in (('l', 1), ('r', -1)): m.arm(R, root, sd, V(s * .54, .985 + .006 * b, .06), (s * .4, 0, -1.), fist=.25)
        Rs.append(R); rt.append(root)
    out.append(('stand', np.arange(n + 1) / n * 3.4, np.stack(Rs), np.stack(rt)))
    # single postures, joined up while playing
    def still(name, R, root): out.append((name, V(0, 1.), np.stack([R, R]), np.stack([root, root])))
    R = m.rest(); m.trunk(R, about(X, 34), about(X, 46), about(X, 12)); root = V(0, 0, 0); p = m.J('pelvis')                                   # in the air, both hands ahead
    m.leg(R, root, 'l', p + V(.18, -.44, -.52), about(Y, 6) @ about(X, 74), (.25, -.3, 1.)); m.leg(R, root, 'r', p + V(-.18, -.44, .22), about(Y, -6) @ about(X, 30), (-.3, .3, 1.))
    m.arm(R, root, 'l', p + V(.30, .52, .98), (.9, -.5, -.2), fist=.12, palm=(-.3, -1, .1)); m.arm(R, root, 'r', p + V(-.26, .64, .96), (-.9, -.5, -.2), fist=.12, palm=(.3, -1, .1)); still('leap', R, root)
    R = m.rest(); m.trunk(R, about(X, -6), about(X, 4), about(X, 10)); root = V(0, 0, 0)                                                         # falling
    m.leg(R, root, 'l', p + V(.22, -.62, .16), about(X, 14), (.3, 0, 1.)); m.leg(R, root, 'r', p + V(-.22, -.58, -.14), about(X, 34), (-.3, 0, 1.))
    m.arm(R, root, 'l', p + V(.72, .52, .12), (.3, -.6, -.7), fist=.1); m.arm(R, root, 'r', p + V(-.72, .56, .08), (-.3, -.6, -.7), fist=.1); still('fall', R, root)
    R = m.rest(); m.trunk(R, about(X, 52), about(X, 98), about(X, 128)); root = V(0, -.46, 0)                                                   # rolled up like a ball
    m.leg(R, root, 'l', p + root + V(.15, -.40, .20), about(X, 40), (.3, .8, 1.)); m.leg(R, root, 'r', p + root + V(-.15, -.40, .14), about(X, 40), (-.3, .8, 1.))
    m.arm(R, root, 'l', p + root + V(.24, -.10, .52), (.9, 0, .2), fist=.7); m.arm(R, root, 'r', p + root + V(-.24, -.10, .48), (-.9, 0, .2), fist=.7); still('ball', R, root)
    R = m.rest(); m.trunk(R, about(X, 12), about(X, 34), about(X, 14)); root = V(0, .56 - p[1], 0)                                               # on one knee, a hand on the ground
    m.leg(R, root, 'l', V(.19, m.J('foot_l')[1], .36), about(Y, 8), (.3, .2, 1.)); m.leg(R, root, 'r', V(-.17, .15, -.44), about(X, 58), (-.1, -.5, 1.))
    m.arm(R, root, 'l', V(.25, .72, .42), (.8, 0, -.4), fist=.3); m.arm(R, root, 'r', V(-.36, .13, .52), (-.8, 0, -.5), fist=.35); still('kneel', R, root)
    R = m.rest(); T = about(X, -90); m.trunk(R, T, T @ about(X, 3), T @ about(X, 10)); root = V(0, .21 - p[1], 0)                                  # on his back in the grass
    m.leg(R, root, 'l', V(.21, .14, .86), about(X, -56) @ about(Y, 14), (.5, 1., .2)); m.leg(R, root, 'r', V(-.26, .15, .72), about(X, -50) @ about(Y, -20), (-.5, 1., .2))
    m.arm(R, root, 'l', V(.78, .12, -.40), (.4, -.6, -.4), fist=.15, palm=(0, 1, 0)); m.arm(R, root, 'r', V(-.62, .12, -.86), (-.5, -.6, .4), fist=.2, palm=(0, 1, 0)); still('lie', R, root)
    return out, m


def riding(m, seat=V(0, 1.606, .02), half=.225, neck=V(0, 1.80, .62), name=''):
    """postures on a back: places are measured from the animal's own zero, the first bone is put at the seat"""
    out = []; p = m.J('pelvis'); hip = seat + V(0, .115, -.02)
    def still(n_, R, root): out.append((name + n_, V(0, 1.), np.stack([R, R]), np.stack([root, root])))
    def sit(n_, up, chest, head, hands, dy=0., dz=0., fist=(.9, .9), heel=-6, calf=0.):
        R = m.rest(); root = hip + V(0, dy, dz) - p; m.trunk(R, about(X, up), about(X, chest), about(X, head))
        for sd, s in (('l', 1), ('r', -1)):
            m.leg(R, root, sd, seat + V(s * (half + .115), -.62 + calf, .10 + dz * .3 - calf * .6), about(Y, 16 * s) @ about(X, heel), (s * .62, .30, 1.)); h, o, pl, w = hands[sd]; m.arm(R, root, sd, h, o, fist=fist[0 if sd == 'l' else 1], palm=pl, wrist=w)
        still(n_, R, root)
    on = lambda s, x=.10, y=0., z=0.: (neck + V(s * x, y, z), (s * .9, -.25, -.5), (-s * .5, -.8, .2), 0)
    sit('sit', 0, 4, 2, dict(l=on(1, .11, -.02, -.10), r=on(-1, .11, -.02, -.10)))
    sit('low', 14, 40, -4, dict(l=on(1, .12, .04, .06), r=on(-1, .12, .04, .06)), dy=.06, dz=-.04, heel=10, calf=.05)
    sit('back', -12, -20, 6, dict(l=on(1, .11, -.04, -.12), r=on(-1, .11, -.04, -.12)), heel=-14)
    sit('left', 2, 6, 2, dict(l=on(1, .11, -.02, -.10), r=((-.74, 2.42, .10), (-.5, -.6, -.5), None, 0)), fist=(.9, .1))
    # on the belly over the back, legs trailing: just caught hold
    R = m.rest(); root = seat + V(0, .20, -.42) - p; m.trunk(R, about(X, 62), about(X, 68), about(X, 20))
    m.leg(R, root, 'l', seat + V(.36, -.10, -1.10), about(X, 78), (.6, -.6, .2)); m.leg(R, root, 'r', seat + V(-.34, .10, -1.16), about(X, 86), (-.6, -.5, .2)); m.arm(R, root, 'l', neck + V(.13, .03, -.02), (.9, -.3, -.3), fist=.95, palm=(-.5, -.8, .2)); m.arm(R, root, 'r', neck + V(-.13, .05, -.02), (-.9, -.3, -.3), fist=.95, palm=(.5, -.8, .2)); still('caught', R, root)
    # hanging at the left flank by both arms
    R = m.rest(); root = seat + V(.46, -.34, -.22) - p; m.trunk(R, about(Z, -14) @ about(X, 16), about(Z, -8) @ about(X, 14), about(Y, -20) @ about(X, -8))
    m.leg(R, root, 'l', seat + V(.60, -1.10, -.52), about(X, 50), (.3, 0, 1.)); m.leg(R, root, 'r', seat + V(.44, -1.00, -.30), about(X, 30), (0, 0, 1.)); m.arm(R, root, 'l', neck + V(.14, .02, -.06), (.9, -.3, -.2), fist=.95, palm=(-.8, -.5, 0)); m.arm(R, root, 'r', seat + V(.02, .06, .12), (.2, .7, -.6), fist=.8, palm=(0, -1, 0)); still('hang', R, root)
    return out


if __name__ == '__main__':
    H = pickle.load(open('/home/user/film/models/knight.pkl', 'rb')); c, m = moving(H); c += riding(m)
    for q in H['prims']:                                                          # what can be put on and off is its own object
        if q.get('tag') in ('back', 'one') and not q['name'].startswith(q['tag']): q['name'] = q['tag'] + '_' + q['name']
    pr = [q for q in H['prims'] if q.get('tag') in ('body', 'back', 'one')]; bake.write(f'{GAME}/knight.glb', pr, H['names'], H['par'], H['head'], c); print('faces', sum(len(q['f']) for q in pr), [a[0] for a in c])
