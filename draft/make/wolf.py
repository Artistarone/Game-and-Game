"""The hunters of the plain: wolves as high as a man's chest, with sabre teeth and a mane."""
import pickle, sys
import numpy as np
from clay import Clay
import shapes as S, gear as G, bake
from meshes import hexc, mix, step
from beast import Beast, V, unit

OUT = '/home/user/film/models'
RIG = dict(
    pelvis=(None, (0, 1.10, -.50), (0, 1.08, -.72), .17), spine=('pelvis', (0, 1.10, -.40), (0, 1.08, .02), .19), chest=('spine', (0, 1.08, .02), (0, 1.10, .42), .21),
    neck_1=('chest', (0, 1.16, .42), (0, 1.30, .60), .15), neck_2=('neck_1', (0, 1.30, .60), (0, 1.42, .74), .13), head=('neck_2', (0, 1.42, .74), (0, 1.36, 1.16), .11), jaw=('head', (0, 1.325, .86), (0, 1.265, 1.12), .042),
    tail_1=('pelvis', (0, 1.12, -.74), (0, 1.00, -.98), .06), tail_2=('tail_1', (0, 1.00, -.98), (0, .80, -1.14), .06), tail_3=('tail_2', (0, .80, -1.14), (0, .58, -1.20), .05),
    ear=('head', (.080, 1.515, .79), (.135, 1.70, .71), .03),
    scapula=('chest', (.10, 1.24, .30), (.15, .96, .48), .11), humerus=('scapula', (.15, .96, .48), (.155, .72, .30), .085), radius=('humerus', (.155, .72, .30), (.140, .28, .36), .055),
    cannon_f=('radius', (.140, .28, .36), (.140, .115, .385), .040), pastern_f=('cannon_f', (.140, .115, .385), (.140, .055, .43), .040), hoof_f=('pastern_f', (.140, .055, .43), (.140, .01, .50), .05),
    femur=('pelvis', (.10, 1.06, -.52), (.155, .76, -.34), .13), tibia=('femur', (.155, .76, -.34), (.140, .42, -.66), .068), cannon_h=('tibia', (.140, .42, -.66), (.140, .12, -.60), .040),
    pastern_h=('cannon_h', (.140, .12, -.60), (.140, .055, -.555), .040), hoof_h=('pastern_h', (.140, .055, -.555), (.140, .01, -.49), .05))
SIDES = ('ear', 'scapula', 'humerus', 'radius', 'cannon_f', 'pastern_f', 'hoof_f', 'femur', 'tibia', 'cannon_h', 'pastern_h', 'hoof_h')
COAT, LIGHT, DARK, PALE = (hexc(x) for x in ('#595864', '#8b8992', '#2c2935', '#d6ccb8'))


def clay():
    c = Clay([-.42, -.06, -1.0], [.42, 1.72, 1.32], .0092)
    c.trunk([-.78, -.68, -.50, -.30, -.05, .15, .32, .47, .60], [1.14, 1.225, 1.265, 1.245, 1.24, 1.30, 1.37, 1.36, 1.26], [.98, .90, .82, .78, .70, .63, .61, .70, .88], [.05, .140, .182, .180, .200, .225, .228, .200, .135], [0, .04, .06, -.02, -.08, -.08, -.10, -.06, 0], .05)
    c.limb([(0, 1.12, .36), (0, 1.27, .56), (0, 1.41, .73)], [.190, .170, .140], [.260, .225, .165], .07, both=False)
    c.ball((0, 1.455, .820), (.125, .112, .130), .05, both=False); c.limb([(0, 1.430, .89), (0, 1.385, 1.03), (0, 1.352, 1.165)], [.094, .070, .058], [.082, .062, .050], .04, both=False); c.ball((.080, 1.385, .860), (.058, .075, .088), .04)
    c.limb([(0, 1.318, .85), (0, 1.268, 1.00), (0, 1.252, 1.120)], [.070, .050, .038], [.038, .028, .023], .018, both=False); c.ball((0, 1.378, 1.195), (.034, .026, .026), .016, both=False)
    c.limb([(.034, 1.512, .885), (.074, 1.508, .920), (.106, 1.474, .915)], [.022, .026, .017], [.022, .023, .016], .02); c.ball((.081, 1.458, .952), (.015, .019, .021), .012, cut=True)
    c.limb([(.056, 1.318, .92), (.046, 1.306, 1.02), (0, 1.310, 1.165)], .0060, .0065, .009, cut=True)
    # shoulder, foreleg, paw
    c.limb([(.095, 1.24, .29), (.150, 1.10, .39), (.165, .96, .47)], [.072, .096, .084], [.120, .150, .110], .06); c.limb([(.160, .96, .465), (.172, .84, .37), (.162, .72, .305)], [.080, .085, .062], [.095, .110, .078], .045)
    c.limb([(.160, .74, .30), (.155, .60, .32), (.147, .42, .345), (.142, .29, .36)], [.063, .060, .047, .045], [.076, .068, .052, .051], .03); c.limb([(.142, .28, .36), (.142, .12, .385)], [.044, .046], [.047, .047], .018)
    c.limb([(.142, .115, .385), (.142, .062, .425), (.142, .044, .490)], [.048, .068, .064], [.046, .047, .038], .02); [c.ball((.142 + dx, .040, .528 - abs(dx) * .5), (.024, .034, .042), .010) for dx in (-.050, -.017, .017, .050)]
    # haunch, hind leg, paw
    c.limb([(.085, 1.12, -.52), (.145, .96, -.50), (.170, .80, -.385), (.162, .74, -.345)], [.100, .124, .092, .064], [.155, .190, .130, .080], .07); c.limb([(.166, .77, -.36), (.158, .64, -.46), (.146, .50, -.60), (.142, .42, -.665)], [.072, .068, .046, .040], [.092, .086, .056, .047], .035)
    c.limb([(.148, .56, -.60), (.143, .47, -.690), (.142, .425, -.708)], [.022, .020, .025], [.025, .022, .027], .022); c.limb([(.142, .42, -.665), (.142, .26, -.630), (.142, .12, -.600)], [.043, .039, .043], [.048, .042, .044], .018)
    c.limb([(.142, .115, -.600), (.142, .062, -.560), (.142, .044, -.500)], [.046, .064, .060], [.044, .046, .036], .02); [c.ball((.142 + dx, .039, -.462 - abs(dx) * .5), (.023, .033, .040), .010) for dx in (-.047, -.016, .016, .047)]
    c.close(.012); v, f = c.skin(); v[:, 1] = np.maximum(v[:, 1], 0); return v, f


BACK = lambda z: np.interp(z, [-.78, -.68, -.50, -.30, -.05, .15, .32, .47, .60, .75], [1.14, 1.225, 1.265, 1.245, 1.24, 1.30, 1.37, 1.39, 1.47, 1.55])


def paint(h):
    x, y, z, w = h.x, h.y, h.z, h.wob; col = np.tile(COAT, (len(x), 1)); body = h.head < .5; F = ~body; saw = lambda q: np.abs((q % 1) - .5) * 2; rag = saw(z * 9 + .3 * np.sin(z * 21)) * .10 + saw(z * 17 + .3) * .05 + w * .03
    col = mix(col, LIGHT, step(.0026, .0040, h.curv + w * .001) * .5); col = mix(col, hexc('#443f50'), step(-.0026, -.0040, h.curv + w * .001) * .6); d = BACK(z) - y
    col = mix(col, DARK, body * step(.30, .20, d + rag) * step(.85, 1.0, y) * .92); col = mix(col, hexc('#3d3748'), body * step(.42, .34, d + rag) * step(.85, 1.0, y) * .7)
    col = mix(col, PALE, body * step(-.35, -.62, h.n[:, 1] + w * .2) * step(.62, .72, y) * step(-.62, -.5, z) * .85); col = mix(col, PALE, body * step(.60, .82, h.n[:, 2] - h.n[:, 1] * .4 + w * .15) * step(.80, .90, y) * step(.2, .4, z) * .85)
    leg = step(.66, .50, y + w * .08); col = mix(col, hexc('#9b93a0'), leg * .75); col = mix(col, DARK, step(.20, .12, y + saw(z * 14) * .05 + w * .04) * .85); inner = (h.p[:, 0] * h.n[:, 0] < 0) & (y < .75); col = mix(col, PALE, inner * step(.20, .32, y) * .6)
    # mask: a pale muzzle and cheeks, dark from the brow to the nose
    top = np.interp(z, [.74, .83, .90, 1.03, 1.18], [1.55, 1.567, 1.525, 1.45, 1.405]) - y; col = mix(col, DARK, F * step(.062, .040, top + w * .02 + .25 * np.maximum(x - .045, 0)) * .92); col = mix(col, PALE, F * step(.075, .100, top + w * .015) * step(.82, .90, z) * .95); col = mix(col, hexc('#a59da8'), F * step(.85, .78, z + w * .02) * step(.08, .12, top) * .7)
    ed = np.sqrt((y - 1.458) ** 2 + ((z - .952) * .9) ** 2) + (x < .040) * 9; col = mix(col, hexc('#15111a'), F * step(.040, .033, ed + w * .003) * .97); col = mix(col, hexc('#17131a'), step(1.166, 1.178, z + w * .01) * step(1.348, 1.356, y) * .97)
    for a_ in ([(.90, 1.355), (.98, 1.318), (1.08, 1.316), (1.155, 1.326)], .0018, .0042), ([(.99, 1.455), (1.05, 1.425), (1.10, 1.400)], .0034, .0010), ([(.965, 1.485), (1.00, 1.470), (1.03, 1.452)], .0036, .0010), ([(1.06, 1.375), (1.11, 1.365), (1.15, 1.350)], .0026, .0008): h.pen(col, *a_, colour=hexc('#15111a'))
    rng = np.random.default_rng(4)
    for i in range(150):
        z0 = rng.uniform(-.70, .52); y0 = BACK(z0) - rng.uniform(.05, .42); L = rng.uniform(.07, .14)
        if y0 > .80: h.pen(col, [(z0, y0), (z0 - L * .55, y0 - L * .45), (z0 - L * 1.1, y0 - L * .72)], .0034, .0008, .7, hexc('#241f2c'), .2, .002)
    for zc, y0 in ((.44, .34), (.46, .36), (-.52, .33), (-.50, .35)): h.pen(col, [(zc - .02, .05), (zc + .02, .045), (zc + .06, .035)], .0022, .0010, .8, hexc('#15111a'), .1, .001)
    return col


def make():
    v, f = clay(); keep = lambda v: np.clip(step(.72, .45, v[:, 1]) * .75 + step(.72, .84, v[:, 2]) * .88, 0, .9)
    s = Beast('wolf', v, f, RIG, SIDES, paint, faces=12500, cut=280, size=.105, headcut=.055, keep=keep, high=(.45, .66, .98, 1.14), low=.80, SZ=1024, skip=('ear',), hdots=2.1); D = s.D; rng = s.rng = np.random.default_rng(5); ix = s.ix
    s.eye(1.458, .952, .0200, .0078, '#d8871f', '#ffd35a', '#120c0c', look=(.84, .02, .54), glint=(.75, .50, .42), lid=('#1d1822', (.35, .90, .25), .50, (.4, -.9, .2), .80))
    for m, sd in ((1, 'l'), (-1, 'r')):
        pts = S.curve([(.078 * m, 1.525, .800), (.104 * m, 1.580, .772), (.128 * m, 1.628, .740), (.142 * m, 1.668, .712)], 7); sect = np.array([(-1, 0), (-.6, -.55), (0, -.9), (.6, -.55), (1, 0), (.4, .10), (0, -.30), (-.4, .10)])
        z_ = S.sweep(pts, [.050, .060, .058, .049, .035, .018, .002], [.034, .036, .031, .024, .017, .009, .002], unit(V(.50 * m, .05, .86)), sect); al = np.tile(np.arange(8), 7); inner = np.r_[np.isin(al, (5, 6, 7)), [False, False]]; D.add('hide', z_[0], z_[1], np.where(inner[:, None], hexc('#8d7f86'), DARK * 1.15), s.one(len(z_[0]), **{f'ear_{sd}': 1.}), 45)
        s.horn([V(.042 * m, 1.345, 1.120), V(.052 * m, 1.275, 1.148), V(.052 * m, 1.185, 1.142), V(.044 * m, 1.090, 1.095)], (.0225, .0215, .016, .002), '#e2cfa0', '#fbf5e2', k=9, sides=6, i=100 if m > 0 else 101, flat=1.15)
        for dz, L_ in ((1.075, .036), (1.036, .032), (.998, .028)): s.horn([V(.050 * m, 1.328, dz), V(.053 * m, 1.328 - L_ * .6, dz + .003), V(.050 * m, 1.328 - L_, dz)], (.010, .009, .001), '#e2cfa0', '#fbf5e2', k=4, sides=4, i=100)
        for q_, zz in ((-.050, .545), (-.017, .562), (.017, .562), (.050, .545)):
            for part, dz in (('f', 0.), ('h', -.992)): s.horn([V((.142 + q_) * m, .044, zz + dz), V((.142 + q_) * m, .042, zz + dz + .030), V((.142 + q_) * m, .012, zz + dz + .056)], (.0110, .0090, .001), '#2b2428', '#5f5458', bone=f'hoof_{part}_{sd}', k=4, sides=4, i=102)
        # the coat: ragged, combed backwards; longer on the shoulders and under the belly
        spots = [(rng.uniform(-.70, .54), rng.uniform(0, 1)) for _ in range(36)]
        for zz, r_ in sorted(spots, key=lambda q: q[1]):
            yy = np.interp(r_, [0, 1], [.78 if zz > -.3 else .92, BACK(zz) - .07]); h0 = s.at(yy, zz, m); front = step(.0, .35, zz); L = rng.uniform(.15, .23) * (1 + .45 * front); lo = r_ < .30
            s.fur(h0, V(m, .15, 0), V(0, -.45 - .3 * lo, -1.), L, rng.uniform(.026, .038) * (1 + .2 * front), *(('#6b6974', '#83818a') if lo else ('#474652', '#5d5c69') if r_ < .70 else ('#33303d', '#474452')), rise=.022, thick=.012, cling=.8 if not lo else .5, fall=.6)
        # ruff: cheeks, throat, shoulders
        for i in range(24):
            zz = rng.uniform(.56, .86); yy = np.interp(zz, [.56, .86], [1.28, 1.41]) + rng.uniform(-.12, .10); h0 = s.at(yy, zz, m); s.fur(h0, V(m, .1, 0), V(m * .30, -.50, -1.), rng.uniform(.19, .31), rng.uniform(.026, .040), *(('#5d5a66', '#8f8c94') if i % 3 else ('#b9ae9f', '#ddd3c0')), rise=.040, thick=.014, cling=.45)
        for i in range(12): zz = rng.uniform(-.66, -.36); yy = rng.uniform(.72, 1.04); h0 = s.at(yy, zz, m); s.fur(h0, V(m, 0, -.3), V(0, -.9, -.8), rng.uniform(.15, .24), rng.uniform(.024, .036), '#4a4955', '#77747e', rise=.024, thick=.012, cling=.6)
        for i in range(6): h0 = s.body.ray(V(m * .16, .72 - .05 * i, .0 + .02 * i), V(0, 0, 1.), 1.); s.fur(h0, V(m * .2, 0, -1.), V(0, -.9, -.5), rng.uniform(.11, .17), .022, '#66646f', '#96939a', rise=.02, thick=.010, cling=0)
        for i in range(8): h0 = s.body.ray(V(m * .15, .86 - .05 * i, -1.2), V(0, 0, 1.), 1.); s.fur(h0, V(m * .2, 0, -1.), V(0, -.9, -.4), rng.uniform(.13, .22), .028, '#4a4955', '#8b8992', rise=.03, thick=.012, cling=0)
    for i in range(15): zz = rng.uniform(-.25, .30); h0 = s.body.ray(V(rng.uniform(-.09, .09), .2, zz), V(0, 1., 0), 2.); s.fur(h0, V(0, -1., 0), V(0, -.5, -1.), rng.uniform(.14, .22), .034, '#a59d98', '#d6ccb8', rise=.03, thick=.012, cling=.2, fall=.5)
    for i in range(52):                                                         # the mane, bristling along the neck and the shoulders, lower towards the tail
        t = i / 51; z0 = np.interp(t, [0, 1], [.80, -.66]); m = (1, -1, 0)[i % 3]; h0 = s.body.ray(V(m * rng.uniform(.012, .050), 2.2, z0), V(0, -1., 0), 2.); L = np.interp(t, [0, .3, .55, 1], [.18, .30, .22, .13]) * rng.uniform(.80, 1.20)
        s.fur(h0, V(m * .3, 1, 0), V(m * .28, np.interp(t, [0, .3, .6, 1], [.70, .62, .42, .22]), -1.), L, np.interp(t, [0, .3, 1], [.026, .036, .024]), '#24212c', '#4f4c59', rise=np.interp(t, [0, .3, .6, 1], [.050, .070, .040, .020]), thick=.016, cling=-1, fall=.30, bow=rng.uniform(-.2, .2))
    for i in range(20): x0 = rng.uniform(-.13, .13); yy = rng.uniform(.80, 1.14); h0, _ = s.body.near(V(x0, yy, .78)); s.fur(h0, V(x0, -.1, 1.), V(x0, -1, -.1), rng.uniform(.17, .27), rng.uniform(.028, .040), '#a59d98', '#d6ccb8', rise=.036, thick=.014, cling=.5)
    # tail: a brush
    T_ = S.curve([(0, 1.12, -.72), (0, 1.02, -.96), (0, .82, -1.13), (0, .60, -1.20)], 14); bn = [ix[f'tail_{k}'] for k in (1, 2, 3)]
    def tl(v_): d = np.stack([1 / (S.seg_dist(v_, s.head[b], s.tail[b])[0] + .02) ** 3 for b in bn], 1); w = np.zeros((len(v_), s.nb)); w[:, bn] = d / d.sum(1, keepdims=True); return w
    z_ = S.sweep(T_, np.interp(np.linspace(0, 1, 14), [0, .4, 1], [.040, .050, .010]), np.interp(np.linspace(0, 1, 14), [0, .4, 1], [.040, .050, .010]), V(1., 0, 0)); D.add('hide', z_[0], z_[1], DARK * 1.2, tl(z_[0]), 40)
    for i in range(34):
        t = i / 33; c0 = T_[int(t * 12)]; ax_ = unit(T_[int(t * 12) + 1] - c0); a = i * 2.39996; o = V(np.cos(a), 0, 0) + np.sin(a) * unit(np.cross(ax_, V(1., 0, 0))); s.fur(c0 + o * np.interp(t, [0, .4, 1], [.036, .046, .012]), o, ax_ + o * .28, rng.uniform(.18, .29), rng.uniform(.030, .042), *(('#3a3743', '#6a6872') if t < .72 else ('#1d1822', '#3a3443')), W=tl, rise=.022, thick=.012, cling=-1, fall=.35)
    seat = s.body.ray((0, 3., .06), (0, -1., 0), 3.); s.say('dressed', 'locks', s.n, 'seat', seat, 'width', s.at(1.05, .06)); d = dict(prims=D.prims, names=s.names, par=s.par, head=s.head, tail=s.tail, seat=seat, v=s.v, f=s.f, W=s.W); pickle.dump(d, open(f'{OUT}/wolf.pkl', 'wb')); print('faces', sum(len(q['f']) for q in D.prims)); return d


if __name__ == '__main__':
    d = make(); R = np.tile(np.eye(3), (len(d['names']), 1, 1)); t = np.array([0., 1.]); bake.write(f'{OUT}/wolf0.glb', d['prims'], d['names'], d['par'], d['head'], [('stand', t, np.stack([R, R]), np.zeros((2, 3)))])
