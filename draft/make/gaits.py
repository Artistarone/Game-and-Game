"""How four-legged animals move: walk, trot, gallop, leap, buck, graze.

Hooves are planted first: on the ground a hoof goes back exactly as fast as the animal goes forward, in the air it is
carried forward in an arc.  The joints above follow from where the hoof is.  Turns are about X; + tips the upper end forward."""
import numpy as np

n = 48
TAU = 2 * np.pi


def cx(p): return p[..., 2] + 1j * p[..., 1]                     # side view: z to the right, y up
def rot(v, a): return v * np.exp(-1j * a)
def ang(a, b): return -np.angle(a / b)                            # turn that brings b onto a


def turnx(a):
    a = np.asarray(a, float); c, s = np.cos(a), np.sin(a); o, l = np.zeros_like(a), np.ones_like(a)
    return np.stack([np.stack([l, o, o], -1), np.stack([o, c, -s], -1), np.stack([o, s, c], -1)], -2)


def turnz(a):
    a = np.asarray(a, float); c, s = np.cos(a), np.sin(a); o, l = np.zeros_like(a), np.ones_like(a)
    return np.stack([np.stack([c, -s, o], -1), np.stack([s, c, o], -1), np.stack([o, o, l], -1)], -2)


def turny(a):
    a = np.asarray(a, float); c, s = np.cos(a), np.sin(a); o, l = np.zeros_like(a), np.ones_like(a)
    return np.stack([np.stack([c, o, s], -1), np.stack([o, l, o], -1), np.stack([-s, o, c], -1)], -2)


def loop(ph, keys):
    """a smooth endless curve through (phase, value)"""
    from scipy.interpolate import PchipInterpolator
    k = np.array(sorted(keys), float); x = np.r_[k[:, 0] - 1, k[:, 0], k[:, 0] + 1]; y = np.r_[k[:, 1], k[:, 1], k[:, 1]]
    return PchipInterpolator(x, y)(np.asarray(ph) % 1)


def line(t, keys):
    from scipy.interpolate import PchipInterpolator
    k = np.array(keys, float); return PchipInterpolator(k[:, 0], k[:, 1])(np.clip(t, k[0, 0], k[-1, 0]))


D = np.radians


class Body:
    """the skeleton in rest, with four legs"""
    def __init__(s, names, par, head, toe=(.045, .045)):
        s.names, s.par, s.head = names, par, head; s.ix = {a: i for i, a in enumerate(names)}; s.nb = len(names); s.toe = toe
        s.J = lambda a: head[s.ix[a]]

    def blank(s, t): return np.tile(np.eye(3), (t, s.nb, 1, 1))

    def place(s, R, root, bone):
        c = []; i = s.ix[bone]
        while i >= 0: c.append(i); i = s.par[i]
        x = s.head[c[-1]] + root
        for p, q in zip(c[::-1][:-1], c[::-1][1:]): x = x + np.einsum('tij,j->ti', R[:, p], s.head[q] - s.head[p])
        return x

    def trunk(s, R, pelvis, spine, chest, necks, head, tails=(0, 0), ears=0., roll=0., sway=0.):
        """turns of the trunk in degrees; necks: three values"""
        t = len(R); f = lambda a: np.broadcast_to(np.asarray(a, float), (t,))
        side = turny(D(f(sway))) @ turnz(D(f(roll))); k = lambda n, a: R.__setitem__((slice(None), s.ix[n]), side @ turnx(D(f(a))))
        k('pelvis', pelvis); k('spine', spine); k('chest', chest)
        for i, a in enumerate(necks): k(f'neck_{i + 1}', a)
        k('head', head)
        for i, a in enumerate(tails): k(f'tail_{i + 1}', a)
        for sd, m in (('l', 1), ('r', -1)):
            if 'ear_' + sd in s.ix: R[:, s.ix['ear_' + sd]] = R[:, s.ix['head']] @ turny(D(f(ears) * m)) @ turnx(D(-.35 * np.abs(f(ears))))

    def leg(s, R, root, part, sd, toe, hoof, past, fold, blade=.34, inward=1.5, ks=1.0):
        """toe: where the tip of the hoof is (complex z + iy); hoof, past, fold: turns in degrees (fold: how far the knee of the foreleg is bent).
        returns how much the leg was too short (m)"""
        m = 1 if sd == 'l' else -1; t = len(R); hoof, past, fold = (D(np.broadcast_to(np.asarray(a, float), (t,))) for a in (hoof, past, fold)); P = lambda a: cx(s.J(a)); q = '_' + sd
        h_, p_, c_ = f'hoof_{part}{q}', f'pastern_{part}{q}', f'cannon_{part}{q}'; k = 0 if part == 'f' else 1
        tip = P(h_).real + s.toe[k] + 0j; cor = toe - rot(tip - P(h_), hoof); fet = cor - rot(P(h_) - P(p_), past)
        if part == 'f':
            sc = R[:, s.ix['chest']]; B = s.place(R, root, 'scapula' + q); up = cx(np.einsum('tij,j->ti', sc, s.J('humerus' + q) - s.J('scapula' + q))); base = cx(B)
            a0 = np.arctan2(sc[:, 2, 1], sc[:, 1, 1])
            lean = -np.arctan2((fet - base).real - (P(c_) - P('scapula' + q)).real, -(fet - base).imag); sh = a0 + (lean - a0) * blade; up = rot(P('humerus' + q) - P('scapula' + q), sh); S0 = base + up
            u, w = P('radius' + q) - P('humerus' + q), (P(c_) - P('radius' + q)); low = w + rot(P(p_) - P(c_), fold); d = fet - S0; L = np.abs(d); l1, l2 = np.abs(u), np.abs(low); far = np.maximum(L - (l1 + l2) * .9995, 0); L = np.clip(L, np.abs(l1 - l2) * 1.02, (l1 + l2) * .9995)
            al = np.arccos(np.clip((l1 ** 2 + L ** 2 - l2 ** 2) / (2 * l1 * L), -1, 1)); e = d / np.abs(d) * np.exp(-1j * al); ah = ang(e, u); E = S0 + e * l1; F = S0 + d / np.abs(d) * L; ar = ang(F - E, low); turns = dict(scapula=sh, humerus=ah, radius=ar)
            turns[c_[:-2]] = ar + fold; miss = far
        else:
            B = s.place(R, root, 'femur' + q); H = cx(B); kf, ti, ca = P('tibia' + q) - P('femur' + q), P(c_) - P('tibia' + q), P(p_) - P(c_)
            g = D(np.linspace(-34, 105, 400)); V_ = kf + rot(ti, g) + rot(ca, g * (1 - ks)); r = np.abs(V_); top = int(np.argmax(r)); g, V_, r = g[top:], V_[top:], r[top:]
            d = fet - H; L = np.abs(d); miss = np.maximum(L - r[0], 0); L = np.clip(L, r[-1], r[0]); f_ = np.interp(-L, -r, g); v = np.interp(-L, -r, V_.real) + 1j * np.interp(-L, -r, V_.imag); af = ang(d, v); turns = dict(femur=af, tibia=af + f_); turns[c_[:-2]] = af + f_ * (1 - ks)
        turns[p_[:-2]] = past; turns[h_[:-2]] = hoof; Z = turnz(np.full(t, D(-inward * m)))
        for b, a in turns.items(): R[:, s.ix[b + q]] = Z @ turnx(a)
        return miss


def gait(b, v, T, duty, touch, lift, reach=(0, 0), drop=0., bounce=(), pitch=(), flex=(), surge=(), neck=(0, 0, 0), nod=(), headup=0., tail=(0, 0), ears=0., fold=(88, 0), load=(16, 16), roll=(), n=n, push=(52, 58), back=(100, 92), early=(.80, .70), flat=0.):
    """one endless stride.  touch: leg -> phase at which it lands; lift: how high the hoof is carried (front, hind)
    bounce, pitch, flex, nod: lists of (size, phase of the peak, how often a stride)"""
    ph = np.arange(n) / n; wave = lambda w: sum((a * np.cos(TAU * k * (ph - p)) for a, p, k in w), np.zeros(n)); R = b.blank(n); pit, fl = wave(pitch), wave(flex); nd = wave(nod)
    root = np.stack([np.zeros(n), -drop + wave(bounce), wave(surge)], 1); ro = wave(roll)
    b.trunk(R, pit - fl, pit - fl * .35, pit + fl * .25, [pit * .5 + a + nd * k for a, k in zip(neck, (1., .8, .5))], headup + nd * .25, (tail[0] + fl * .6, tail[1] + fl), ears, roll=ro)
    worst = {}
    for q, td in touch.items():
        part, sd = q[0], q[1]; k = 0 if part == 'f' else 1; f = (ph - td) % 1; du = duty[k] if np.ndim(duty) else duty; half = v * T * du / 2; zc = cx(b.J(f'hoof_{part}_{sd}')).real + b.toe[k] + reach[k]; s_ = np.clip((f - du) / (1 - du), 0, 1)
        ton = zc + half - v * T * f                                                                           # on the ground
        w = (1 - du) * T; h00, h10, h01, h11 = 2 * s_ ** 3 - 3 * s_ ** 2 + 1, s_ ** 3 - 2 * s_ ** 2 + s_, -2 * s_ ** 3 + 3 * s_ ** 2, s_ ** 3 - s_ ** 2
        swing = h00 * (zc - half) + h10 * w * -v * .55 + h01 * (zc + half) + h11 * w * -v * .85
        y = lift[k] * np.sin(np.pi * s_ ** early[k]) ** 1.25; on = f <= du; z = np.where(on, ton, swing)
        r0, r1 = push[k], back[k]; hf = loop(f, [(0, -4), (du * .18, 0), (du * .62, 0), (du * .86, r0 * .32), (du, r0), (du + (1 - du) * .22, r1), (du + (1 - du) * .48, r1 * .78), (du + (1 - du) * .80, 4), (.985, -5)])
        lo = load[k]; pa = loop(f, [(0, -4), (du * .45, -lo), (du * .72, -lo * .3), (du, r0 * .75), (du + (1 - du) * .22, r1 * .92), (du + (1 - du) * .48, r1 * .72), (du + (1 - du) * .80, 0), (.985, -5)])
        fo = loop(f, [(0, 0), (du * .5, -3), (du * .95, 2), (du + (1 - du) * .20, fold[k] * .72), (du + (1 - du) * .38, fold[k]), (du + (1 - du) * .62, fold[k] * .55), (du + (1 - du) * .86, 3), (.985, 0)])
        miss = b.leg(R, root, part, sd, z + 1j * (y * ~on), hf, pa, fo); worst[q] = miss.max()
    return R, root, worst


def report(name, worst): print(f'  {name:8s} too short by', ' '.join(f'{k} {v:.3f}' for k, v in worst.items()))


def closed(T, R, root): t = np.arange(len(R) + 1) / len(R) * T; return t, np.concatenate([R, R[:1]]), np.concatenate([root, root[:1]])
