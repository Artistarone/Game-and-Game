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


BLADE = unit(V(-62., -127, 128))                                                 # where the one-handed sword points on the resting figure


def path(keys):
    """a smooth way through values given at some moments: [(t, value), ...]"""
    from scipy.interpolate import PchipInterpolator
    t = [k[0] for k in keys]; return PchipInterpolator(t, np.array([np.atleast_1d(np.asarray(k[1], float)) for k in keys]))


def fighting(m):
    """on both feet with the sword, and on the wall that the flank of a big animal is.  Zero is the ground, or the skin, under him"""
    out = []; p = m.J('pelvis'); ix = m.ix; an = m.J('foot_l')[1]
    def sword(R, D, face): T = frame(unit(D), face) @ frame(BLADE, V(0, 0, 1.)).T; R[ix['sword_r']] = T; return T
    def body(hips, chest, head, feet, hr, blade, face, hl, hips_at, out_r=(-.8, -.5, -.4), out_l=(.8, -.5, -.4)):
        R = m.rest(); m.trunk(R, hips, chest, head); root = V(*hips_at) - p
        for sd, s in (('l', 1), ('r', -1)): f = feet[sd]; m.leg(R, root, sd, V(*f[0]), about(Y, f[1]) @ about(X, f[2]), (s * .45, .1, 1.) if len(f) < 4 else f[3])
        m.arm(R, root, 'l', V(*hl), out_l, fist=.35); m.arm(R, root, 'r', V(*hr), out_r, fist=1.); T = sword(R, V(*blade), V(*face))
        F = R[ix['lowerarm_r']]; H = T @ about(BLADE, 0)                                  # the hand goes with the hilt as far as a wrist can
        from scipy.spatial.transform import Rotation as Ro
        d = Ro.from_matrix(F.T @ H).as_rotvec(); a = np.linalg.norm(d); W = F @ Ro.from_rotvec(d * min(1., np.radians(62) / max(a, 1e-6))).as_matrix(); old = R[ix['hand_r']].copy(); R[ix['hand_r']] = W
        for n, i in ix.items():
            if n.endswith('_r') and n[:-5] in ('index', 'middle', 'ring', 'pinky', 'thumb'): R[i] = W @ old.T @ R[i]
        return R, root
    wide = dict(l=((.23, an, .36), 10, 0), r=((-.27, an + .03, -.34), -34, 8))
    # ready, breathing
    n = 24; Rs, rt = [], []
    for t in range(n + 1):
        b = np.sin(TAU * t / n); R, r = body(about(Y, -22) @ about(X, 6), about(Y, -14) @ about(X, 15 + b), about(Y, 4) @ about(X, 4), wide, (-.44, 1.02 + .012 * b, .34), (.25, .42, .87), (1, 0, -.2), (.36, 1.16 + .010 * b, .42), (0, .80 - .008 * b, .02)); Rs.append(R); rt.append(r)
    out.append(('ready', np.arange(n + 1) / n * 1.8, np.stack(Rs), np.stack(rt)))
    def swing(name, T, hips, chest, head, hr, blade, hl, at, n=30, out_r=(-.8, -.5, -.4)):
        hips, chest, head, hr, blade, hl, at = map(path, (hips, chest, head, hr, blade, hl, at)); Rs, rt = [], []; ts = np.linspace(0, 1, n + 1); tip = np.array([hr(t) + unit(blade(t)) * .8 for t in ts]); v = np.gradient(tip, axis=0); fa = None
        for i, t in enumerate(ts):
            E = lambda q: about(Y, q[0]) @ about(X, q[1]) @ about(Z, q[2]); d = unit(blade(t)); f = np.cross(d, v[i]); f = f / max(np.linalg.norm(f), 1e-6)
            if fa is not None: f = f * np.sign(f @ fa + 1e-9); f = unit(fa * .55 + f * .45 * min(1., np.linalg.norm(v[i]) * 14))
            fa = unit(f - (f @ d) * d); R, r = body(E(hips(t)), E(chest(t)), E(head(t)), wide, hr(t), d, np.cross(d, fa), hl(t), at(t), out_r=out_r); Rs.append(R); rt.append(r)
        out.append((name, ts * T, np.stack(Rs), np.stack(rt)))
    # from the right above to the left below; back again; and down with all his weight
    swing('slash_1', .56, [(0, (-30, 6, 0)), (.18, (-46, 4, 0)), (.42, (24, 10, 0)), (.62, (34, 10, 0)), (1, (0, 7, 0))], [(0, (-40, 8, 0)), (.18, (-72, -4, -6)), (.42, (44, 22, 6)), (.62, (62, 26, 8)), (1, (6, 15, 0))], [(0, (0, 4, 0)), (.42, (6, 6, 0)), (1, (4, 4, 0))],
          [(0, (-.56, 1.30, .02)), (.18, (-.56, 1.62, -.34)), (.32, (-.44, 1.42, .52)), (.42, (.02, 1.18, .80)), (.55, (.46, .98, .52)), (.70, (.54, .96, .20)), (1, (-.10, 1.02, .44))], [(0, (-.3, .7, .5)), (.18, (-.15, .62, -.76)), (.28, (-.86, .40, .25)), (.36, (-.45, .06, .90)), (.44, (.55, -.22, .80)), (.56, (.95, -.30, .02)), (.70, (.62, -.12, -.76)), (1, (.55, .30, .75))],
          [(0, (.42, 1.20, .40)), (.18, (.36, 1.28, .58)), (.42, (.60, 1.06, -.20)), (.7, (.52, .98, -.34)), (1, (.40, 1.12, .30))], [(0, (0, .80, 0)), (.18, (-.02, .82, -.08)), (.42, (.02, .72, .14)), (.7, (.02, .74, .14)), (1, (0, .80, .02))])
    swing('slash_2', .56, [(0, (30, 8, 0)), (.16, (38, 8, 0)), (.40, (-22, 6, 0)), (.62, (-34, 4, 0)), (1, (-20, 6, 0))], [(0, (54, 20, 4)), (.16, (70, 22, 6)), (.40, (-28, 6, -6)), (.62, (-54, -2, -8)), (1, (-16, 14, 0))], [(0, (6, 6, 0)), (.4, (0, 2, 0)), (1, (4, 4, 0))],
          [(0, (.46, .98, .34)), (.16, (.56, 1.00, .10)), (.30, (.34, 1.12, .66)), (.40, (-.10, 1.34, .80)), (.54, (-.62, 1.60, .42)), (.70, (-.72, 1.66, .08)), (1, (-.46, 1.06, .32))], [(0, (.80, -.1, -.4)), (.16, (.55, -.20, -.80)), (.27, (.95, -.12, .25)), (.36, (.45, .10, .90)), (.45, (-.55, .28, .80)), (.56, (-.92, .42, .08)), (.70, (-.55, .62, -.52)), (1, (.15, .45, .85))],
          [(0, (.50, 1.0, -.30)), (.16, (.42, 1.02, -.40)), (.42, (.50, 1.20, .34)), (.7, (.36, 1.24, .50)), (1, (.36, 1.16, .42))], [(0, (0, .75, .12)), (.16, (.02, .74, .04)), (.42, (0, .74, .14)), (.7, (-.01, .78, .10)), (1, (0, .80, .02))])
    swing('slash_3', .70, [(0, (-20, 6, 0)), (.24, (-14, -8, 0)), (.44, (-2, 24, 0)), (.66, (2, 26, 0)), (1, (-20, 6, 0))], [(0, (-20, 10, 0)), (.24, (-26, -20, 0)), (.44, (4, 44, 0)), (.66, (8, 50, 0)), (1, (-14, 15, 0))], [(0, (2, 4, 0)), (.24, (0, -8, 0)), (.44, (2, 16, 0)), (1, (4, 4, 0))],
          [(0, (-.42, 1.24, .22)), (.24, (-.24, 2.02, -.14)), (.34, (-.16, 1.90, .48)), (.44, (-.04, 1.20, .90)), (.54, (.0, .82, .80)), (.70, (.02, .80, .72)), (1, (-.40, 1.02, .36))], [(0, (-.1, .75, .6)), (.24, (.10, .42, -.90)), (.32, (0, .97, .20)), (.39, (0, .50, .86)), (.46, (.02, -.25, .97)), (.56, (.05, -.62, .78)), (.72, (.05, -.55, .82)), (1, (.2, .42, .87))],
          [(0, (.38, 1.18, .40)), (.24, (.20, 1.86, .10)), (.44, (.50, 1.0, .10)), (.7, (.56, .92, -.16)), (1, (.36, 1.16, .42))], [(0, (0, .80, 0)), (.24, (0, .88, -.10)), (.44, (0, .62, .22)), (.7, (0, .60, .22)), (1, (0, .80, .02))])
    def still(name, R, root): out.append((name, V(0, 1.), np.stack([R, R]), np.stack([root, root])))
    # on one knee on a broad back, a hand in the hair; the same low and tight against the wind
    R = m.rest(); m.trunk(R, about(Y, -8) @ about(X, 8), about(Y, -4) @ about(X, 12), about(X, 2)); root = V(0, .56, .02) - p
    m.leg(R, root, 'l', V(.24, an, .40), about(Y, 14), (.35, .2, 1.)); m.leg(R, root, 'r', V(-.20, .15, -.44), about(X, 58), (-.15, -.5, 1.)); m.arm(R, root, 'l', V(.31, .70, .40), (.8, 0, -.5), fist=.5); m.arm(R, root, 'r', V(-.30, .36, .50), (-.9, -.2, -.4), fist=.9, palm=(0, -1, .2)); still('top_sit', R, root)
    R = m.rest(); m.trunk(R, about(X, 34), about(X, 56), about(X, 2)); root = V(0, .50, -.16) - p
    m.leg(R, root, 'l', V(.25, an, .22), about(Y, 12) @ about(X, 6), (.55, .3, 1.)); m.leg(R, root, 'r', V(-.23, .15, -.56), about(X, 58), (-.25, -.4, 1.)); m.arm(R, root, 'l', V(.27, .14, .74), (.9, .1, -.3), fist=.95, palm=(-.3, -.9, .2)); m.arm(R, root, 'r', V(-.27, .14, .70), (-.9, .1, -.3), fist=.95, palm=(.3, -.9, .2)); still('top_low', R, root)
    # on the wall: the figure looks into it (+z), up is up along it; zero is the skin at his hips
    n = 24; Rs, rt = [], []
    for t in range(n + 1):
        w = TAU * t / n; R = m.rest(); s_ = np.sin(w); m.trunk(R, about(Z, 5 * s_) @ about(X, 6), about(Z, -7 * s_) @ about(X, -2), about(Z, -2 * s_) @ about(X, -14)); root = V(.03 * s_, .0, -.40) - p
        for sd, s in (('l', 1), ('r', -1)):
            c = s * np.cos(w); up = .15 * s * np.sin(w); lift = max(0., c) ** 1.5; m.arm(R, root, sd, V(s * .27, .86 + up, -.12 - .09 * lift), (s * .9, -.6, -.35), fist=1. - .7 * lift, palm=(-s * .25, -.2, 1.))
            c2 = -c; up2 = -up; lift = max(0., c2) ** 1.5; m.leg(R, root, sd, V(s * .27, -.58 + up2, -.25 - .07 * lift), about(Y, 24 * s) @ about(X, 34), (s * .9, .5, .55))
        Rs.append(R); rt.append(root)
    out.append(('climb', np.arange(n + 1) / n, np.stack(Rs), np.stack(rt)))
    # thrown about, hanging by the hands
    R = m.rest(); m.trunk(R, about(X, -20), about(X, -10), about(X, -20)); root = V(0, -.10, -.56) - p
    for sd, s in (('l', 1), ('r', -1)): m.arm(R, root, sd, V(s * .24, .82, -.12), (s * .9, -.6, -.2), fist=1., palm=(-s * .25, -.2, 1.)); m.leg(R, root, sd, V(s * .22, -.86, -.74 - .08 * s), about(X, 62), (s * .4, .2, 1.))
    still('dangle', R, root); return out


if __name__ == '__main__':
    H = pickle.load(open('/home/user/film/models/knight.pkl', 'rb')); c, m = moving(H); c += riding(m) + fighting(m)
    for q in H['prims']:                                                          # what can be put on and off is its own object
        if q.get('tag') in ('back', 'one') and not q['name'].startswith(q['tag']): q['name'] = q['tag'] + '_' + q['name']
    pr = [q for q in H['prims'] if q.get('tag') in ('body', 'back', 'one')]; bake.write(f'{GAME}/knight.glb', pr, H['names'], H['par'], H['head'], c); print('faces', sum(len(q['f']) for q in pr), [a[0] for a in c])
