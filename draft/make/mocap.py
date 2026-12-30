"""Turns a captured run (CMU Graphics Lab Motion Capture Database, in the form published with dm_control)
into one clean, endless stride.  Space: X left, Y up, Z where the runner is heading."""
import os
import h5py
import numpy as np
from scipy.spatial.transform import Rotation as Ro

FILE = os.environ.get('CMU', '/home/user/film/mocap/cmu.h5')
# the published rows: a joint's place, and the turn of the bone that starts there
N = ['pelvis', 'lfemur', 'ltibia', 'lfoot', 'ltoes', 'rhip', 'rfemur', 'rtibia', 'rfoot', 'rtoes', 'lowerback', 'upperback', 'thorax',
     'lowerneck', 'upperneck', 'head', 'crown', 'lclavicle', 'lhumerus', 'lradius', 'lwrist', 'lhand', 'lfingers', 'lthumb', 'rclavicle', 'rhumerus', 'rradius', 'rwrist', 'rhand', 'rfingers', 'rthumb']
I = {n: i for i, n in enumerate(N)}
_f = h5py.File(FILE, 'r')


def unit(a):
    return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-12)


def frame(d, a):
    """rotation whose first column is the hinge axis a (made square to d) and second runs along d"""
    d = unit(d); a = unit(a - (a * d).sum(-1, keepdims=True) * d)
    return np.stack([a, d, np.cross(a, d)], -1)


def clip(k):
    w = _f[k]['walkers/walker_0']; dt = float(_f[k].attrs['dt'])
    p = w['body_positions'][:].reshape(31, 3, -1).transpose(2, 0, 1).astype(float)
    q = w['body_quaternions'][:].reshape(31, 4, -1).transpose(2, 0, 1).astype(float)
    R = Ro.from_quat(q[..., [1, 2, 3, 0]].reshape(-1, 4)).as_matrix().reshape(-1, 31, 3, 3)
    v = p[-1, 0] - p[0, 0]; v[2] = 0; F = v / np.linalg.norm(v); U = np.array([0, 0, 1.]); L = np.cross(U, F)
    C = np.stack([L, U, F])
    return p @ C.T, np.einsum('ij,tbjk->tbik', C, R), dt


_cal = {}


def calibrate():
    """the capture has no neutral pose: a calm walk tells which way pelvis, chest and head face"""
    if _cal: return _cal
    acc = {k: [[], []] for k in ('pelvis', 'thorax', 'head')}
    for k in ('CMU_035_01', 'CMU_035_02', 'CMU_035_03', 'CMU_016_15', 'CMU_016_16'):
        if k not in _f: continue
        p, R, dt = clip(k)
        for b in acc:
            acc[b][0].append(np.einsum('tji,j->ti', R[:, I[b]], [0, 1., 0]).mean(0)); acc[b][1].append(np.einsum('tji,j->ti', R[:, I[b]], [0, 0, 1.]).mean(0))
    for b, (u, f) in acc.items():
        u, f = unit(np.mean(u, 0)), unit(np.mean(f, 0)); f = unit(f - (f @ u) * u)
        _cal[b] = np.stack([np.cross(u, f), u, f], -1)          # local axes that are left, up, forward
    return _cal


def segments(k):
    """turns of every part of the body over time, as frames that can be compared with the figure's rest"""
    p, R, dt = clip(k); c = calibrate(); s = {}
    for b, n in (('pelvis', 'pelvis'), ('chest', 'thorax'), ('head', 'head')):
        s[b] = R[:, I[n]] @ c[n]
    for a in 'lr':
        hip, knee, ank, toe = (p[:, I[a + x]] for x in ('femur', 'tibia', 'foot', 'toes'))
        ax = R[:, I[a + 'tibia']][:, :, 0]; ax = ax * np.sign(ax[:, :1])
        s['thigh_' + a], s['calf_' + a] = frame(knee - hip, ax), frame(ank - knee, ax)
        fx = R[:, I[a + 'foot']][:, :, 0]; fx = fx * np.sign(fx[:, :1])
        s['foot_' + a] = frame(toe - ank, fx)
        sh, el, wr = (p[:, I[a + x]] for x in ('humerus', 'radius', 'wrist'))
        ax = unit(np.cross(el - sh, wr - el))
        s['upperarm_' + a], s['lowerarm_' + a] = frame(el - sh, ax), frame(wr - el, ax)
        s['clav_' + a] = np.einsum('tji,tj->ti', s['chest'], unit(sh - p[:, I['lclavicle']]))
    leg = np.linalg.norm(p[:, I['lfemur']] - p[:, I['ltibia']], axis=1).mean() + np.linalg.norm(p[:, I['ltibia']] - p[:, I['lfoot']], axis=1).mean()
    hips = (p[:, I['lfemur']] + p[:, I['rfemur']]) / 2
    return s, hips, p, dt, leg


def design(t, T, H, trend=True):
    w = 2 * np.pi * t[:, None] / T * np.arange(1, H + 1)
    A = [np.ones((len(t), 1)), np.cos(w), np.sin(w)]
    if trend: A.append((t - t.mean())[:, None])
    return np.concatenate(A, 1)


def period(series, dt, lo=.5, hi=.95):
    t = np.arange(len(series)) * dt; best = None
    for T in np.linspace(lo, hi, 91):
        A = design(t, T, 3); x, *_ = np.linalg.lstsq(A, series, rcond=None); e = ((A @ x - series) ** 2).sum()
        if best is None or e < best[0]: best = (e, T)
    return best[1]


def cycle(k, n=64, H=5, a=0, b=None):
    """one stride of clip k as n even steps: quaternions per part, hips' height and sway, speed, period"""
    s, hips, p, dt, leg = segments(k); sl = slice(a, b)
    q = {}
    for name, M_ in s.items():
        if M_.ndim == 3:
            x = Ro.from_matrix(M_[sl]).as_quat()
            for i in range(1, len(x)):
                if x[i] @ x[i - 1] < 0: x[i] = -x[i]
            q[name] = x
        else:
            q[name] = M_[sl]
    T = period(np.concatenate([q['thigh_l'], q['thigh_r'], q['calf_l'], q['calf_r'], q['upperarm_l'], q['upperarm_r']], 1), dt)
    t = np.arange(len(q['pelvis'])) * dt; h = min(H, (len(t) - 3) // 2); A = design(t, T, h)
    # start of the stride: the left thigh is furthest forward
    tt = np.arange(n) / n * T; B = design(tt, T, h, False)
    out = {}
    err = 0
    for name, x in q.items():
        c, *_ = np.linalg.lstsq(A, x, rcond=None); err = max(err, np.abs(A @ c - x).max()); y = B @ c[:-1]
        out[name] = unit(y)
    hp = hips[sl]; c, *_ = np.linalg.lstsq(A, hp[:, :2], rcond=None); move = B @ c[:-1]
    speed = np.polyfit(t, hp[:, 2], 1)[0]
    # forward surge around the even speed
    z = hp[:, 2] - np.polyval(np.polyfit(t, hp[:, 2], 2), t); c, *_ = np.linalg.lstsq(A, z, rcond=None); surge = B @ c[:-1]
    return out, np.c_[move[:, 0], move[:, 1], surge], speed, T, leg, err
