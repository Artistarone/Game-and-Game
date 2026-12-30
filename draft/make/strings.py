"""Hair tails and cloth tails: chains of points that hang, drag in the wind and follow."""
import numpy as np
from mocap import unit, frame


def simulate(rest, side, Rp, xp, joint, T, v, stiff=.10, drag=2.2, grav=9.8, flutter=(0, 0), laps=9, sub=10, body=None, seed=0):
    """rest: (k+1,3) points in rest; side: a direction across the strip; Rp, xp: turn and place of the parent joint over one stride (n steps),
    joint: rest place of that joint. v: running speed.  body: function(points, step) pushing them out of the body.
    returns R (n,k,3,3) and points (n,k+1,3)"""
    n, k = len(Rp), len(rest) - 1; L = np.linalg.norm(np.diff(rest, axis=0), axis=1)
    dt = T / n / sub
    def goal(s):
        i = int(s) % n; u = s - int(s); j = (i + 1) % n
        R = Rp[i] * (1 - u) + Rp[j] * u; x = xp[i] * (1 - u) + xp[j] * u
        return R, x
    R0, x0 = goal(0); p = (rest - joint) @ R0.T + x0; q = p.copy(); out = np.zeros((n, k + 1, 3)); prev = None
    rng = np.random.default_rng(seed); ph = rng.uniform(0, 6.28, 4)
    for lap in range(laps):
        for s in range(n * sub):
            R, x = goal(s / sub); target = (rest - joint) @ R.T + x
            vel = (p - q) / dt
            wind = np.array([0, 0, -v])
            tt = s / (n * sub) * 2 * np.pi
            wave = np.arange(k + 1) / k
            gust = np.zeros((k + 1, 3))
            gust[:, 0] = flutter[0] * wave * (np.sin(2 * tt - 5 * wave + ph[0]) + .5 * np.sin(3 * tt - 8 * wave + ph[1]))
            gust[:, 1] = flutter[1] * wave * (np.sin(3 * tt - 7 * wave + ph[2]) + .5 * np.sin(5 * tt - 10 * wave + ph[3]))
            a = drag * (wind + gust - vel); a[:, 1] -= grav
            nq = p.copy(); p = p + (p - q) * .995 + a * dt * dt; q = nq
            p[0] = target[0]; p[1] = p[1] + (target[1] - p[1]) * min(1, stiff * 3)
            for i in range(2, k + 1):                    # leans a little towards its cut shape
                want = p[i - 1] + unit(p[i - 1] - p[i - 2]) * L[i - 1]; p[i] += (want - p[i]) * stiff
            for _ in range(6):
                p[0] = target[0]
                for i in range(k):
                    d = p[i + 1] - p[i]; m = np.linalg.norm(d); c = d / max(m, 1e-9) * (m - L[i])
                    if i == 0: p[1] -= c
                    else: p[i] += c * .5; p[i + 1] -= c * .5
                if body is not None: p[1:] = body(p[1:], s / sub)
            if s % sub == 0 and lap == laps - 1: out[s // sub] = p
        if lap == laps - 2: prev = p.copy()
    gap = p - out[0]                                     # what does not close after one stride is spread over it
    out = out - (np.arange(n) / n)[:, None, None] * gap * 1.0 if np.abs(gap).max() < .2 else out
    Rs = np.zeros((n, k, 3, 3)); rs = [frame(rest[i + 1] - rest[i], side) for i in range(k)]
    for t in range(n):
        s = Rp[t] @ side
        for i in range(k):
            d = unit(out[t, i + 1] - out[t, i]); s = unit(s - (s @ d) * d)
            Rs[t, i] = frame(d, s) @ rs[i].T
    return Rs, out
