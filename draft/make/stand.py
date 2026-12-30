"""The runner standing: a still for the character sheet."""
import pickle, sys
import numpy as np
from scipy.spatial.transform import Rotation as Ro
from mocap import unit, frame
import bake


def about(axis, deg): return Ro.from_rotvec(np.radians(deg) * unit(np.asarray(axis, float))).as_matrix()


def legs(H, R, feet, drop, shift):
    """puts the feet where they are wanted: two-bone reach from the hips. feet: side -> (x, z, turned out)"""
    ix = {a: i for i, a in enumerate(H['names'])}; J = lambda a: H['head'][ix[a]]
    root = np.array([shift[0], -drop, shift[1]]); pel = J('pelvis')
    for a, (x, z, out) in feet.items():
        s = 1 if a == 'l' else -1; T = np.array([x * s, J('foot_' + a)[1], z]); B = pel + root + R[ix['pelvis']] @ (J('thigh_' + a) - pel)
        l1, l2 = np.linalg.norm(J('calf_' + a) - J('thigh_' + a)), np.linalg.norm(J('foot_' + a) - J('calf_' + a)); d = T - B; D = min(np.linalg.norm(d), (l1 + l2) * .9995); d = unit(d)
        al = np.arccos(np.clip((l1 ** 2 + D ** 2 - l2 ** 2) / (2 * l1 * D), -1, 1)); f0 = np.array([np.sin(np.radians(out * s * .8)), 0, np.cos(np.radians(out * s * .8))]); ax = unit(np.cross(f0, d)) * -1; ax = ax * np.sign(ax[0]); fw = np.cross(d, ax); fw = fw * np.sign(fw @ f0)
        td = d * np.cos(al) + fw * np.sin(al); K = B + td * l1; cd = unit(B + d * D - K); X = np.array([1., 0, 0])
        R[ix['thigh_' + a]] = frame(td, ax) @ frame(J('calf_' + a) - J('thigh_' + a), X).T; R[ix['calf_' + a]] = frame(cd, ax) @ frame(J('foot_' + a) - J('calf_' + a), X).T
        R[ix['foot_' + a]] = R[ix['ball_' + a]] = about([0, 1, 0], out * s)
    return root


def hero(H):
    """weight on the back leg, chest turned, one arm ready"""
    ix = {a: i for i, a in enumerate(H['names'])}
    R = stand(H, turn=16., up_l=(.40, -.88, .10), fo_l=(.10, -.62, .78), up_r=(.44, -.86, -.26), fo_r=(.26, -.94, .22), look=-14.)
    R[ix['pelvis']] = about([0, 1., 0], -10) @ about([0, 0, 1], -2.5)
    for n, i in ix.items():
        if n.startswith(('sash', 'cloth')): R[i] = about([0, 1., 0], -10)
    return R, legs(H, R, dict(l=(.175, .235, 14), r=(.225, -.150, 34)), .028, (-.012, .010))


def stand(H, turn=0., fist=1.0, up_l=(.47, -.86, -.13), fo_l=(.23, -.90, .33), up_r=(.47, -.86, -.13), fo_r=(.23, -.90, .33), look=None):
    names, par, head, tail = H['names'], H['par'], H['head'], H['tail']; ix = {a: i for i, a in enumerate(names)}
    J = lambda a: head[ix[a]]
    R = np.tile(np.eye(3), (len(names), 1, 1))
    Y = np.array([0, 1., 0])
    chest = about(Y, turn) @ about([1, 0, 0], -3)
    for b, u in (('spine_01', .3), ('spine_02', .6), ('spine_03', 1.)): R[ix[b]] = about(Y, turn * u) @ about([1, 0, 0], -3 * u)
    R[ix['neck_01']] = about(Y, turn * .6) @ about([1, 0, 0], 1); R[ix['head']] = about(Y, turn * .2 if look is None else look) @ about([1, 0, 0], 3)
    for a in 'lr':
        s = 1 if a == 'l' else -1
        R[ix['clavicle_' + a]] = chest @ about([0, 0, 1], 3 * s)
        ur, fr = J('lowerarm_' + a) - J('upperarm_' + a), J('hand_' + a) - J('lowerarm_' + a); hinge = unit(np.cross(ur, fr))
        u_, f_ = (up_l, fo_l) if a == 'l' else (up_r, fo_r); up, fo = unit(np.array(u_) * [s, 1, 1]), unit(np.array(f_) * [s, 1, 1]); h2 = unit(np.cross(up, fo))
        R[ix['upperarm_' + a]] = chest @ frame(up, h2) @ frame(ur, hinge).T
        F = chest @ frame(fo, h2) @ frame(fr, hinge).T @ about(fr, -18 * s); R[ix['lowerarm_' + a]] = F
        d1 = lambda f: unit(J(f'{f}_02_{a}') - J(f'{f}_01_{a}')); tipd = lambda f: unit(tail[ix[f'{f}_03_{a}']] - J(f'{f}_02_{a}'))
        fold = unit(sum(np.cross(d1(f), tipd(f)) for f in ('index', 'middle', 'ring', 'pinky')))
        R[ix['hand_' + a]] = F @ about(fold, 6)
        for fi, cs in dict(index=(46, 62, 36), middle=(54, 68, 40), ring=(58, 70, 40), pinky=(60, 70, 40), thumb=(12, 30, 32)).items():
            G = R[ix['hand_' + a]]; axf = fold if fi != 'thumb' else unit(np.cross(d1('thumb'), tipd('thumb')))
            for i, c_ in enumerate(cs):
                G = G @ about(axf, c_ * fist); R[ix[f'{fi}_0{i + 1}_{a}']] = G
    # what hangs from a bone goes with it
    for i, n in enumerate(names):
        if n.startswith('hair'): R[i] = R[ix['head']] if n == 'hair_1' else about([1, 0, 0], -4 * int(n[-1])) @ R[ix['head']]
    return R


if __name__ == '__main__':
    H = pickle.load(open('/home/user/film/models/human.pkl', 'rb'))
    R = stand(H); t = np.array([0., 1.]); R2, r2 = hero(H)
    bake.write(sys.argv[1] if len(sys.argv) > 1 else '/home/user/film/models/stand.glb', H['prims'], H['names'], H['par'], H['head'], [('stand', t, np.stack([R, R]), np.zeros((2, 3))), ('hero', t, np.stack([R2, R2]), np.stack([r2, r2]))])
    print('height', H['high'], 'head', H['unit'])
