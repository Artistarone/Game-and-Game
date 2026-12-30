"""The run: a captured stride, cleaned, made longer and faster, planted on the ground and put on the runner."""
import pickle, sys
import numpy as np
from scipy.spatial.transform import Rotation as Ro, Slerp
import mocap as mc
from mocap import unit, frame
import bake
from strings import simulate
from meshes import step

n = 60
S = np.diag([-1., 1, 1])


def m_(q): return Ro.from_quat(q).as_matrix()


def average(clips):
    """several strides and their mirror images laid over one another"""
    acc = {}; tot = 0; info = []
    for k, w in clips:
        o, mv, sp, T, leg, err = mc.cycle(k, n)
        d = lambda a: m_(o['thigh_' + a])[:, 2, 1]
        x = d('l') - d('r'); ph = np.angle(np.fft.fft(x)[1]); sh = int(round(-ph / (2 * np.pi) * n))    # left thigh furthest forward at 0
        o = {a: np.roll(b, -sh, 0) for a, b in o.items()}; mv = np.roll(mv, -sh, 0)
        info.append((k, round(float(sp / leg), 2), round(float(T), 2)))
        for flip in (0, 1):
            for a, b in o.items():
                if flip:
                    src = a[:-1] + {'l': 'r', 'r': 'l'}[a[-1]] if a[-2:] in ('_l', '_r') else a
                    b = np.roll(o[src], n // 2, 0)
                    b = (S @ m_(b) @ S if b.shape[1] == 4 else b * [-1, 1, 1])
                else:
                    b = m_(b) if b.shape[1] == 4 else b
                acc[a] = acc.get(a, 0) + w * b
            mm = np.roll(mv, n // 2, 0) * [-1, 1, 1] if flip else mv
            acc['_'] = acc.get('_', 0) + w * mm / leg; tot += w
    out = {}
    for a, b in acc.items():
        b = b / tot
        if b.ndim == 3:
            u, _, vt = np.linalg.svd(b); b = u @ vt; b[np.linalg.det(b) < 0] *= 1
        out[a] = b
    print('strides', info); return out


def about(axis, deg):
    return Ro.from_rotvec(np.radians(np.atleast_1d(deg))[:, None] * np.asarray(axis, float)).as_matrix()


def stronger(R, k):
    """widens a swing around its own middle"""
    M = Ro.from_matrix(R).mean().as_matrix(); r = Ro.from_matrix(M.T @ R).as_rotvec()
    return M @ Ro.from_rotvec(r * k).as_matrix()


def sag(d): return np.degrees(np.arctan2(d[:, 2], -d[:, 1]))


def make(T=.48, reach=1.20, lift=20., lean=-5., stance=.265, bounce=1.55, H=None, narrow=.72, wide=0., fingers=None, swing=1.12, gaze=4.):
    H = H or pickle.load(open('/home/user/film/models/human.pkl', 'rb'))
    names, par, head, tail = H['names'], H['par'], H['head'], H['tail']; ix = {a: i for i, a in enumerate(names)}
    o = average([('CMU_127_07', 1.), ('CMU_127_08', 1.), ('CMU_127_06', .6), ('CMU_016_46', .45)])
    ph = np.arange(n) / n
    J = lambda a: head[ix[a]]
    X = np.array([1., 0, 0])
    R = np.tile(np.eye(3), (n, len(names), 1, 1))
    tilt = about(X, np.full(n, lean))
    pelvis, chest = tilt @ stronger(o['pelvis'], 1.1), tilt @ stronger(o['chest'], 1.15)
    def between(a, b, u): return np.array([Slerp([0, 1], Ro.from_matrix(np.stack([p, q])))(u).as_matrix() for p, q in zip(a, b)])
    hd = stronger(o['head'], .55); hd = about(X, np.full(n, gaze) - np.degrees(np.arctan2(hd[:, 2, 1], hd[:, 1, 1])).mean()) @ hd
    R[:, ix['pelvis']] = pelvis
    for b, u in (('spine_01', .34), ('spine_02', .68), ('spine_03', 1.)): R[:, ix[b]] = between(pelvis, chest, u)
    R[:, ix['neck_01']] = between(chest, hd, .55); R[:, ix['head']] = hd
    thigh_len, calf_len = np.linalg.norm(J('calf_l') - J('thigh_l')), np.linalg.norm(J('foot_l') - J('calf_l')); leg = thigh_len + calf_len
    hips = o['_'] * leg; hips[:, 1] = (hips[:, 1] - hips[:, 1].mean()) * bounce; hips[:, 2] *= .6
    footrest = {a: J('ball_' + a) - J('foot_' + a) for a in 'lr'}
    raw = {}
    for a in 'lr':
        sh = 0 if a == 'l' else .5; f = (ph + sh) % 1                         # 0 = this thigh furthest forward
        ft = frame(J('calf_' + a) - J('thigh_' + a), X); fc = frame(J('foot_' + a) - J('calf_' + a), X)
        th = stronger(tilt @ o['thigh_' + a], reach)
        axis = th[:, :, 0]
        # the knee folds deeper while the leg comes through
        bend = lift * np.exp(-(((f - .80 + .5) % 1 - .5) / .13) ** 2)
        ca = tilt @ stronger(o['calf_' + a], 1.06)
        ca = np.array([Ro.from_rotvec(ax * np.radians(b_)).as_matrix() @ m for ax, b_, m in zip(axis, bend, ca)])
        R[:, ix['thigh_' + a]] = th @ ft.T; R[:, ix['calf_' + a]] = ca @ fc.T
        raw[a] = dict(axis=axis, foot=o['foot_' + a])
    # ------------------------------------------------ feet
    dt = T / n; pel = J('pelvis')
    base = lambda a: pel + hips + np.einsum('tij,j->ti', pelvis, J('thigh_' + a) - pel)
    def ankle(a): return base(a) + np.einsum('tij,j->ti', R[:, ix['thigh_' + a]], J('calf_' + a) - J('thigh_' + a)) + np.einsum('tij,j->ti', R[:, ix['calf_' + a]], J('foot_' + a) - J('calf_' + a))
    # pitch of the sole: degrees the heel is higher than the ball, 0 = flat
    fr = o['foot_l']; pitch = np.degrees(np.arctan2(-fr[:, 1, 1], fr[:, 2, 1])); lo = np.percentile(pitch[(ph > .15) & (ph < .45)], 12)
    print('sole pitch raw', np.round(pitch[::6] - lo).tolist())
    contact, off = .175, .175 + stance
    keys = np.array([[contact - .10, 6], [contact - .03, 7], [contact, 9], [contact + .055, 2], [contact + .10, 1], [contact + .16, 14], [off - .03, 48], [off, 62], [off + .06, 78], [off + .16, 92], [off + .27, 74], [off + .38, 40], [1 + contact - .16, 12], [1 + contact - .10, 6]])
    from scipy.interpolate import PchipInterpolator, CubicSpline
    kp = np.vstack([keys[:-1] - [1, 0], keys[:-1], keys[:-1] + [1, 0]]); order = np.argsort(kp[:, 0]); kp = kp[order]; kp = kp[np.r_[True, np.diff(kp[:, 0]) > 1e-6]]
    sole = PchipInterpolator(kp[:, 0], kp[:, 1])
    res = {}
    speed = None
    for a in 'lr':
        sh = 0 if a == 'l' else .5; f = (ph + sh) % 1
        A = ankle(a); pit = sole(f)
        # turn of the foot: pitch about the hinge, a little toe-out from the captured foot
        yaw = np.degrees(np.arctan2(o['foot_' + a][:, 0, 1], o['foot_' + a][:, 2, 1] + .8)); yaw = np.clip(yaw - yaw.mean(), -6, 6) * .4 + (5 if a == 'l' else -5)
        Rf = np.einsum('tij,tjk->tik', about([0, 1., 0], yaw), about(X, pit)); ball = A + np.einsum('tij,j->ti', Rf, footrest[a])
        res[a] = [A, Rf, ball, f, pit]
    # speed at which the planted foot does not slide
    A, Rf, ball, f, pit = res['l']; on = (f >= contact) & (f <= off); vb = np.gradient(np.r_[ball[-2:], ball, ball[:2]][:, 2], dt)[2:-2]
    speed = -np.median(vb[on]) ; print('foot runs back at', round(speed, 2), 'm/s')
    ground = J('ball_l')[1]
    # height of the hips: lowest point of the ball during support meets the ground
    dy = ground - np.mean([res[a][2][(res[a][3] >= contact + .04) & (res[a][3] <= off - .05), 1].mean() for a in 'lr']); hips[:, 1] += dy
    for a in 'lr':
        A, Rf, ball, f, pit = res[a]; ball = ball + [0, dy, 0]
        travel = -speed * ((f - contact) * T); on = (f >= contact) & (f <= off)
        zl = (ball[on, 2] - travel[on]).mean(); xl = ball[on, 0].mean() * narrow                         # feet land closer to the middle line at speed
        want = np.c_[np.full(n, xl), np.full(n, ground), zl + travel]
        # correction is full while planted and eases out and in through the swing
        e = want - ball; fo = np.where(f < contact, f + 1, f); idx = np.argsort(fo); q = fo[idx]; en = e[idx]
        k = (q >= contact) & (q <= off)
        t0, t1 = q[k][0], q[k][-1]; s0 = (en[k][-1] - en[k][-3]) / (q[k][-1] - q[k][-3]); s1 = (en[k][2] - en[k][0]) / (q[k][2] - q[k][0])
        u = np.clip((q - t1) / (1 + t0 - t1), 0, 1)[:, None]; w = 1 + t0 - t1
        herm = (2 * u ** 3 - 3 * u ** 2 + 1) * en[k][-1] + (u ** 3 - 2 * u ** 2 + u) * w * s0 * .35 + (-2 * u ** 3 + 3 * u ** 2) * en[k][0] + (u ** 3 - u ** 2) * w * s1 * .35
        c = np.where(k[:, None], en, herm); cc = np.zeros_like(c); cc[idx] = c
        ball2 = ball + cc
        clear = ground + .012 + .05 * np.sin(np.pi * np.clip((fo - off) / (1 + contact - off), 0, 1)); sw = ~on
        ball2[sw, 1] = np.maximum(ball2[sw, 1], clear[sw])
        A2 = ball2 - np.einsum('tij,j->ti', Rf, footrest[a])
        # two-bone reach from hip to ankle; the hinge keeps the captured direction
        B = base(a); d = A2 - B; D = np.linalg.norm(d, axis=1); mx = leg * .9985; over = D > mx; D = np.minimum(D, mx); dn = unit(d); A2 = B + dn * D[:, None]
        cosk = (thigh_len ** 2 + D ** 2 - calf_len ** 2) / (2 * thigh_len * D); al = np.arccos(np.clip(cosk, -1, 1))
        ax = raw[a]['axis']; ax = unit(ax - (ax * dn).sum(1, keepdims=True) * dn); fw = np.cross(dn, ax)      # towards the knee
        fw = fw * np.sign(fw[:, 2:3] + 1e-9)
        td = dn * np.cos(al)[:, None] + fw * np.sin(al)[:, None]; K = B + td * thigh_len; cd = unit(A2 - K)
        R[:, ix['thigh_' + a]] = frame(td, ax) @ frame(J('calf_' + a) - J('thigh_' + a), X).T
        R[:, ix['calf_' + a]] = frame(cd, ax) @ frame(J('foot_' + a) - J('calf_' + a), X).T
        R[:, ix['foot_' + a]] = Rf
        toe = np.where(on | (f > off), np.minimum(pit, 0) + 0, pit)
        rel = step(off + .10, off, fo) ; toepitch = rel * np.minimum(pit, 4) + (1 - rel) * (pit - 14)
        R[:, ix['ball_' + a]] = about(X, toepitch)
        R[:, ix['ball_' + a]] = np.einsum('tij,tjk->tik', about([0, 1., 0], np.full(n, 5. if a == 'l' else -5.)), R[:, ix['ball_' + a]])
        print(a, 'plant fix max %.3f' % np.abs(en[k]).max(), 'stretched frames', int(over.sum()), 'thigh %.0f..%.0f' % (sag(td).min(), sag(td).max()), 'knee %.0f..%.0f' % ((sag(td) - sag(cd)).min(), (sag(td) - sag(cd)).max()))
    # ------------------------------------------------ arms
    for a in 'lr':
        s = 1 if a == 'l' else -1
        c0 = unit(J('upperarm_' + a) - J('clavicle_' + a)); cm = o['clav_' + a]; mean = unit(cm.mean(0))
        for t in range(n):
            q, _ = Ro.align_vectors(unit(mean + (cm[t] - mean) * 1.0)[None], mean[None]); R[t, ix['clavicle_' + a]] = chest[t] @ Ro.from_rotvec(q.as_rotvec() * .8).as_matrix()
        ur, fr_ = J('lowerarm_' + a) - J('upperarm_' + a), J('hand_' + a) - J('lowerarm_' + a); hinge = unit(np.cross(ur, fr_))
        up, lo_ = tilt @ stronger(o['upperarm_' + a], swing), tilt @ stronger(o['lowerarm_' + a], swing - .02)
        if wide: up, lo_ = about([0, 0, 1.], np.full(n, wide * s)) @ up, about([0, 0, 1.], np.full(n, wide * s * .45)) @ lo_                    # armour keeps the arms off the body
        R[:, ix['upperarm_' + a]] = up @ frame(ur, hinge).T; R[:, ix['lowerarm_' + a]] = lo_ @ frame(fr_, hinge).T
        # hands: half closed, loose in the wrist
        F = R[:, ix['lowerarm_' + a]]
        if fingers: fingers(R, F, a, sag(up[:, :, 1])); continue
        d1 = lambda f: unit(J(f'{f}_02_{a}') - J(f'{f}_01_{a}')); tipd = lambda f: unit(tail[ix[f'{f}_03_{a}']] - J(f'{f}_02_{a}'))
        fold = unit(sum(np.cross(d1(f), tipd(f)) for f in ('index', 'middle', 'ring', 'pinky')))          # the way the fingers already bend
        swing = np.gradient(sag(up[:, :, 1])); flop = 7 * np.roll(swing / np.abs(swing).max(), 4)
        W_ = Ro.from_rotvec(np.radians(-6 + flop)[:, None] * fold).as_matrix(); R[:, ix['hand_' + a]] = F @ W_
        for fi, cs in dict(index=(34, 48, 30), middle=(44, 56, 34), ring=(50, 60, 36), pinky=(52, 62, 36), thumb=(10, 22, 26)).items():
            G = R[:, ix['hand_' + a]]; axf = fold if fi != 'thumb' else unit(np.cross(d1('thumb'), tipd('thumb')))
            for i, c_ in enumerate(cs):
                G = G @ Ro.from_rotvec(np.radians(c_) * axf).as_matrix(); R[:, ix[f'{fi}_0{i + 1}_{a}']] = G
    root = hips.copy()
    if 'hair_1' not in ix: return H, R, root, T, speed
    # ------------------------------------------------ what trails behind
    def place(b):                                         # where a joint is, over the stride
        chain = []; i = ix[b]
        while i >= 0: chain.append(i); i = par[i]
        x = np.tile(head[chain[-1]], (n, 1)) + root
        for p_, q_ in zip(chain[::-1][:-1], chain[::-1][1:]): x = x + np.einsum('tij,j->ti', R[:, p_], head[q_] - head[p_])
        return x
    hc = place('head'); skull = hc + np.einsum('tij,j->ti', R[:, ix['head']], np.array([0, .085, .012]))
    sp = place('spine_03'); up3 = sp + np.einsum('tij,j->ti', R[:, ix['spine_03']], np.array([0, .16, -.005])); mid = sp + np.einsum('tij,j->ti', R[:, ix['spine_03']], np.array([0, -.02, .02]))
    def off_head(p, s):
        i = int(s) % n
        for c, r in ((skull[i], .112), (up3[i], .150), (hc[i] + [0, -.03, -.02], .078)):
            d = p - c; m = np.linalg.norm(d, axis=1); k = m < r; p = np.where(k[:, None], c + d / np.maximum(m, 1e-6)[:, None] * r, p)
        return p
    ch = np.vstack([head[ix[f'hair_{i}']] for i in range(1, 5)] + [tail[ix['hair_4']]])
    Rh, _ = simulate(ch, np.array([1., 0, 0]), R[:, ix['head']], hc, J('head'), T, speed, stiff=.085, drag=1.25, flutter=(1.8, .5), body=off_head, seed=4)
    for i in range(4): R[:, ix[f'hair_{i + 1}']] = Rh[:, i]
    pc = np.tile(pel, (n, 1)) + root
    tk = {a: (place('thigh_' + a), place('calf_' + a)) for a in 'lr'}
    def off_hip(p, s):
        i = int(s) % n
        c = pc[i] + R[i, ix['pelvis']] @ np.array([0, .02, .015]); d = p - c; e = d / [.185, .20, .155]; m = np.linalg.norm(e, axis=1); k = m < 1
        p = np.where(k[:, None], c + d / np.maximum(m, 1e-6)[:, None], p)
        for a in 'lr':
            A_, B_ = tk[a][0][i], tk[a][1][i]; u = np.clip(((p - A_) @ (B_ - A_)) / ((B_ - A_) @ (B_ - A_)), 0, 1)[:, None]; c = A_ + u * (B_ - A_); d = p - c; m = np.linalg.norm(d, axis=1); r = .122 - .035 * u[:, 0]
            k = m < r; p = np.where(k[:, None], c + d / np.maximum(m, 1e-6)[:, None] * r[:, None], p)
        return p
    for q, seed in (('a', 1), ('b', 2)):
        ch = np.vstack([head[ix[f'sash_{q}{i}']] for i in range(1, 6)] + [tail[ix[f'sash_{q}5']]]); ka = np.radians(148); side = np.array([np.cos(ka), 0, -np.sin(ka)])
        Rs, _ = simulate(ch, side, R[:, ix['pelvis']], pc, pel, T, speed, stiff=.02, drag=2.2, flutter=(3.6, 2.2), body=off_hip, seed=seed)
        for i in range(5): R[:, ix[f'sash_{q}{i + 1}']] = Rs[:, i]
    ch = np.vstack([head[ix[f'cloth_{i}']] for i in range(1, 5)] + [tail[ix['cloth_4']]])
    Rs, _ = simulate(ch, X, R[:, ix['pelvis']], pc, pel, T, speed, stiff=.05, drag=1.5, flutter=(.8, .6), body=off_hip, seed=6)
    for i in range(4): R[:, ix[f'cloth_{i + 1}']] = Rs[:, i]
    return H, R, root, T, speed


if __name__ == '__main__':
    H, R, root, T, speed = make()
    t = np.r_[np.arange(n) / n * T, T]; R2 = np.concatenate([R, R[:1]]); r2 = np.r_[root, root[:1]]
    out = sys.argv[1] if len(sys.argv) > 1 else '/home/user/Game-and-Game/draft/game/models/runner.glb'
    bake.write(out, H['prims'], H['names'], H['par'], H['head'], [('run', t, R2, r2)])
    print('stride', T, 's', 'speed', round(speed, 2), 'm/s', 'stride length', round(speed * T, 2))
