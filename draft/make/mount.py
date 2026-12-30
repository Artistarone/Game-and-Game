"""Horse and rider together: a still.  Writes horse.glb (with reins) and rider.glb."""
import pickle
import numpy as np
from mocap import unit, frame
from stand import about, legs, stand
import bake, shapes as S, meshes as M
from horse import pose, rig, LEATHER, V
from human import Body
OUT = '/home/user/film/models'


def places(par, head, R, root):
    x = np.zeros_like(head); x[0] = head[0] + root
    for i in range(1, len(head)): x[i] = x[par[i]] + R[par[i]] @ (head[i] - head[par[i]])
    return x


def carry(p, bone, names, head, R, x): i = names.index(bone); return x[i] + R[i] @ (p - head[i])


def posed(prims, head, R, x):
    v, f, k = [], [], 0
    for q in prims: v.append(np.einsum('ij,ijk->ik', q['W'], np.einsum('jab,ijb->ija', R, q['v'][:, None] - head[None]) + x[None])); f.append(q['f'] + k); k += len(q['v'])
    return np.vstack(v), np.vstack(f)


def rein(a, b, m, body, sag=.045, n=26):
    """from the bit to the fist, along the outside of the neck"""
    t = np.linspace(0, 1, n)[:, None]; p = a + (b - a) * t - [0, 1, 0] * (sag * 4 * t * (1 - t))
    for it in range(8):
        for i in range(1, n - 1):
            h = body.ray((m * 1.2, p[i, 1], p[i, 2]), (-m, 0, 0), 1.6); q = m * h[0] + .016 - m * p[i, 0] if h is not None else -1.
            if q <= 0: continue
            u = body.ray((p[i, 0], 3., p[i, 2]), (0, -1., 0), 2.); g = u[1] + .014 - p[i, 1] if u is not None else 9.
            if 0 < g < q: p[i, 1] += g
            else: p[i, 0] += m * q
        if it < 7: p[1:-1] = p[1:-1] * .4 + (p[:-2] + p[2:]) * .3
    return p


def rider(H, seat, irons, hands, look=24.):
    """sits: hips on the seat, feet in the irons, hands where they are wanted"""
    ix = {a: i for i, a in enumerate(H['names'])}; J = lambda a: H['head'][ix[a]]; names = H['names']
    R = stand(H, turn=8., look=look)
    root = seat + V(0, .115, -.020) - J('pelvis')
    legs(H, R, dict(l=(irons[0][0], 0, 12), r=(-irons[1][0], 0, 12)), 0, (0, 0))
    X, Y, Z = np.eye(3)
    for a, m in (('l', 1), ('r', -1)):                                       # two-bone reach to the irons, knees forward and out
        T = irons[0 if m > 0 else 1] + V(-m * .012, -.112 + J('foot_' + a)[1] + .012, -.035); B = J('thigh_' + a) + root; l1, l2 = np.linalg.norm(J('calf_' + a) - J('thigh_' + a)), np.linalg.norm(J('foot_' + a) - J('calf_' + a))
        d = T - B; D = min(np.linalg.norm(d), (l1 + l2) * .999); d = unit(d); al = np.arccos(np.clip((l1 ** 2 + D ** 2 - l2 ** 2) / (2 * l1 * D), -1, 1)); want = unit(V(m * .62, .10, 1.)); fw = unit(want - (want @ d) * d); ax = unit(np.cross(fw, d)); ax = ax * np.sign(ax[0])
        td = d * np.cos(al) + fw * np.sin(al); K = B + td * l1; cd = unit(B + d * D - K)
        R[ix['thigh_' + a]] = frame(td, ax) @ frame(J('calf_' + a) - J('thigh_' + a), X).T; R[ix['calf_' + a]] = frame(cd, ax) @ frame(J('foot_' + a) - J('calf_' + a), X).T
        R[ix['foot_' + a]] = R[ix['ball_' + a]] = about(Y, 14 * m) @ about(X, -8)
    par, head = H['par'], H['head']
    for a, m in (('l', 1), ('r', -1)):
        ch = R[ix['spine_03']]; x = places(par, head, R, root); B = x[ix['upperarm_' + a]]; T = np.asarray(hands[a], float); ur, fr = J('lowerarm_' + a) - J('upperarm_' + a), J('hand_' + a) - J('lowerarm_' + a); l1, l2 = np.linalg.norm(ur), np.linalg.norm(fr); hinge = unit(np.cross(ur, fr))
        d = T - B; D = min(np.linalg.norm(d), (l1 + l2) * .995); d = unit(d); al = np.arccos(np.clip((l1 ** 2 + D ** 2 - l2 ** 2) / (2 * l1 * D), -1, 1)); want = unit(V(m * .75, -.55, -.60)); ou = unit(want - (want @ d) * d); up = d * np.cos(al) + ou * np.sin(al); fo = unit(B + d * D - (B + up * l1)); h2 = unit(np.cross(up, fo))
        old = R[ix['lowerarm_' + a]].copy(); R[ix['upperarm_' + a]] = frame(up, h2) @ frame(ur, hinge).T; R[ix['lowerarm_' + a]] = frame(fo, h2) @ frame(fr, hinge).T @ about(fr, (-35 if a == 'l' else -20) * m)
        Q = R[ix['lowerarm_' + a]] @ old.T
        for n in ('hand', *[f'{f}_0{i}' for f in ('index', 'middle', 'ring', 'pinky', 'thumb') for i in (1, 2, 3)]): R[ix[f'{n}_{a}']] = Q @ R[ix[f'{n}_{a}']]
    for i, (d, n) in enumerate(((V(.30, -.10, 1.), V(0, 1., .1)), (V(.95, -.18, .42), V(.2, 1., 0)), (V(.80, -.62, .10), V(.6, .8, .0)), (V(.30, -.95, .0), V(.95, .3, .0)))):
        d = unit(d); n = unit(n - (n @ d) * d); R[ix[f'cloth_{i + 1}']] = np.stack([np.cross(-d, n), -d, n], -1)
    for q, z in (('a', 4), ('b', 12)):
        for i, a in enumerate((58, 62, 30, 14, 6)): R[ix[f'sash_{q}{i + 1}']] = about(Z, z) @ about(X, a)
    return R, root


if __name__ == '__main__':
    h = pickle.load(open(f'{OUT}/horse.pkl', 'rb')); H = pickle.load(open(f'{OUT}/human.pkl', 'rb'))
    R = pose(h['names']); x = places(h['par'], h['head'], R, 0.); bits = [carry(b, 'head', h['names'], h['head'], R, x) for b in h['bits']]
    hands = dict(l=V(.075, h['seat'][1] + .355, .300), r=V(-.315, h['seat'][1] + .050, .225))
    Rr, root = rider(H, h['seat'], h['irons'], hands); hx = places(H['par'], H['head'], Rr, root); names = H['names']
    grip = hx[names.index('middle_01_l')] + V(0, -.020, .015); prims = list(h['prims']); nb = len(h['names'])
    pv, pf = posed(h['prims'], h['head'], R, x); hull = Body(pv, pf)
    free = list(prims); top = hull.ray((0, 3., .225), (0, -1., 0), 2.)
    for to, end, tail_ in ((prims, lambda m: grip, .045), (free, lambda m: top + V(m * .012, .010, 0), .10)):                 # reins in the fist, or left over the saddle
        for b, m in zip(bits, (1, -1)):
            cv = rein(b, end(m), m, hull, tail_); z_ = S.sweep(cv, .0095, .0060, V(m, .55, 0), S.STRAP); vv, ff, nn = M.creased(z_[0], z_[1], 14); w = np.zeros((len(vv), nb)); w[:, 0] = 1
            to.append(dict(name='gear', v=vv, f=ff, n=nn, c=np.c_[np.tile(LEATHER * .70, (len(vv), 1)), np.ones(len(vv))], W=w, id=66 + (m > 0), kind=1))
    from scipy.spatial import cKDTree                                         # the strips at the hips ride up over the thigh
    P = H['prims'] = [dict(q) for q in H['prims']]
    for i, q in enumerate(P):
        cm = q['c'][:, :3].mean(0)
        if q['name'] == 'gear' and .40 < cm[2] < .62 and cm[0] < .37 and .88 < q['v'][:, 1].mean() < 1.0:
            w = P[i + 1]; j = cKDTree(q['v']).query(w['v'])[1]; w['v'] = w['v'] + q['n'][j] * .014; q['v'] = q['v'] + q['n'] * .014
    # the cloth in front comes to lie over the shoulder of the horse
    kc = [names.index(f'cloth_{i}') for i in (1, 2, 3, 4)]; pid = names.index('pelvis'); idx = [i for i, q in enumerate(P) if q['W'][:, kc].sum(1).mean() > .4]; vs, _ = posed([P[i] for i in idx], H['head'], Rr, hx); up = unit(V(.72, .69, 0)); need = np.zeros(len(vs))
    for i, p in enumerate(vs):
        if p[0] < .02 and p[1] > 1.9: continue
        a = hull.ray(p + up * .5, -up, .9); need[i] = max(0., (a - p) @ up + .014) if a is not None else 0.
    tr = cKDTree(vs); need = np.array([need[j].max() for j in tr.query_ball_point(vs, .035)]); need = np.array([need[j].mean() for j in tr.query_ball_point(vs, .045)]); k0 = 0; print('cloth lifted by up to', need.max().round(3))
    for i in idx:
        q = P[i]; m_ = len(q['v']); pv_ = vs[k0:k0 + m_] + need[k0:k0 + m_, None] * up; pn = np.einsum('ij,jab,ib->ia', q['W'], Rr, q['n']); k0 += m_
        q['v'] = (pv_ - hx[pid]) @ Rr[pid] + H['head'][pid]; q['n'] = unit(pn @ Rr[pid]); W_ = np.zeros_like(q['W']); W_[:, pid] = 1; q['W'] = W_
    t = np.array([0., 1.]); two = lambda a: np.stack([a, a])
    bake.write(f'{OUT}/horse.glb', prims, h['names'], h['par'], h['head'], [('stand', t, two(R), np.zeros((2, 3)))])
    bake.write(f'{OUT}/horse_free.glb', free, h['names'], h['par'], h['head'], [('stand', t, two(R), np.zeros((2, 3)))])
    bake.write(f'{OUT}/rider.glb', H['prims'], names, H['par'], H['head'], [('ride', t, two(Rr), two(root))])
    print('seat', h['seat'], 'irons', np.round(h['irons'], 3).tolist())
