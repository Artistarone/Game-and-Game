"""The mammoth: four metres at the hump, hair down to its knees, tusks one could sit in."""
import json, pickle, sys
import numpy as np
from clay import Clay
import shapes as S, gear as G, bake
from meshes import hexc, mix, step
from beast import Beast, V, unit, GAME

OUT = '/home/user/film/models'
RIG = dict(
    pelvis=(None, (0, 2.75, -1.15), (0, 2.70, -1.85), .62), spine=('pelvis', (0, 2.85, -.85), (0, 2.85, .15), .70), chest=('spine', (0, 2.85, .15), (0, 2.95, 1.05), .72),
    neck_1=('chest', (0, 3.15, 1.05), (0, 3.45, 1.50), .50), neck_2=('neck_1', (0, 3.45, 1.50), (0, 3.65, 1.80), .44), head=('neck_2', (0, 3.65, 1.80), (0, 3.55, 2.55), .46),
    trunk_1=('head', (0, 3.25, 2.62), (0, 2.75, 2.84), .26), trunk_2=('trunk_1', (0, 2.75, 2.84), (0, 2.25, 2.90), .21), trunk_3=('trunk_2', (0, 2.25, 2.90), (0, 1.75, 2.87), .17),
    trunk_4=('trunk_3', (0, 1.75, 2.87), (0, 1.30, 2.82), .14), trunk_5=('trunk_4', (0, 1.30, 2.82), (0, .92, 2.90), .12), trunk_6=('trunk_5', (0, .92, 2.90), (0, .74, 3.10), .10),
    tail_1=('pelvis', (0, 2.72, -2.02), (0, 2.18, -2.24), .10), tail_2=('tail_1', (0, 2.18, -2.24), (0, 1.55, -2.28), .08),
    ear=('head', (.47, 4.02, 1.72), (.78, 3.42, 1.60), .06),
    hair_1=('chest', (1.00, 2.25, .85), (1.10, 1.15, .85), .1), hair_2=('spine', (1.06, 2.20, -.15), (1.16, 1.05, -.15), .1), hair_3=('pelvis', (1.00, 2.25, -1.15), (1.08, 1.15, -1.15), .1),
    scapula=('chest', (.45, 3.55, .80), (.64, 2.55, 1.10), .40), humerus=('scapula', (.64, 2.55, 1.10), (.63, 1.85, .82), .32), radius=('humerus', (.63, 1.85, .82), (.58, .92, .96), .23),
    cannon_f=('radius', (.58, .92, .96), (.58, .40, .94), .19), pastern_f=('cannon_f', (.58, .40, .94), (.58, .20, 1.00), .19), hoof_f=('pastern_f', (.58, .20, 1.00), (.58, .02, 1.10), .20),
    femur=('pelvis', (.42, 2.70, -1.15), (.57, 1.70, -.85), .42), tibia=('femur', (.57, 1.70, -.85), (.53, .85, -1.15), .24), cannon_h=('tibia', (.53, .85, -1.15), (.53, .40, -1.12), .18),
    pastern_h=('cannon_h', (.53, .40, -1.12), (.53, .20, -1.05), .18), hoof_h=('pastern_h', (.53, .20, -1.05), (.53, .02, -.95), .19))
SIDES = ('ear', 'hair_1', 'hair_2', 'hair_3', 'scapula', 'humerus', 'radius', 'cannon_f', 'pastern_f', 'hoof_f', 'femur', 'tibia', 'cannon_h', 'pastern_h', 'hoof_h')
COAT, LIGHT, DARK, SKIN, NAIL = (hexc(x) for x in ('#7f4d30', '#ad7442', '#442820', '#86705f', '#d9c7a0'))
BACK = ([-2.00, -1.80, -1.45, -1.0, -.5, 0, .45, .85, 1.25, 1.60, 1.90], [2.60, 2.96, 3.22, 3.38, 3.52, 3.72, 3.95, 4.08, 3.98, 3.80, 3.72])
TOP = lambda z: np.interp(z, *BACK)


def clay():
    c = Clay([-1.35, -.14, -2.45], [1.35, 5.0, 3.45], .0262)
    c.trunk(BACK[0], BACK[1], [2.15, 1.80, 1.62, 1.55, 1.50, 1.46, 1.48, 1.62, 1.95, 2.45, 2.90], [.25, .66, .90, 1.00, 1.06, 1.08, 1.04, .98, .84, .66, .50], [0, .05, .08, .04, -.04, -.10, -.10, -.14, -.10, -.05, 0], .08)
    # head: a high dome, a steep brow, the root of the trunk, sockets of the tusks
    c.ball((0, 3.80, 2.02), (.50, .62, .52), .18, both=False); c.ball((0, 4.36, 1.90), (.385, .40, .37), .20, both=False)
    c.limb([(0, 4.05, 2.20), (0, 3.70, 2.42), (0, 3.28, 2.62)], [.36, .37, .29], [.24, .28, .26], .16, both=False)
    c.ball((.30, 3.38, 2.16), (.22, .38, .34), .14); c.limb([(0, 3.10, 2.00), (0, 2.86, 2.30), (0, 2.74, 2.52)], [.27, .19, .10], [.24, .16, .09], .12, both=False)
    c.limb([(.20, 3.40, 2.44), (.27, 3.10, 2.66), (.34, 2.86, 2.84)], [.175, .160, .135], [.175, .160, .135], .10)
    c.limb([(0, 3.36, 2.58), (0, 2.95, 2.79), (0, 2.45, 2.89), (0, 1.95, 2.885), (0, 1.45, 2.83), (0, 1.08, 2.85), (0, .84, 2.98), (0, .77, 3.12)], [.300, .245, .205, .172, .145, .122, .104, .080], [.290, .245, .205, .172, .145, .122, .100, .070], .09, both=False)
    c.ball((.405, 3.62, 2.31), (.075, .105, .115), .06); c.ball((.445, 3.58, 2.36), (.050, .060, .066), .035, cut=True)
    # shoulder and foreleg, a column
    c.limb([(.42, 3.45, .80), (.58, 2.95, .98), (.65, 2.45, 1.03)], [.30, .36, .31], [.48, .50, .40], .22)
    c.limb([(.65, 2.50, 1.00), (.645, 1.92, .87), (.61, 1.42, .91), (.585, .98, .96)], [.31, .275, .235, .195], [.37, .33, .265, .215], .14)
    c.limb([(.585, 1.00, .96), (.58, .62, .94), (.58, .34, .97), (.58, .14, 1.00)], [.195, .180, .215, .262], [.215, .195, .235, .290], .06)
    # haunch and hind leg
    c.limb([(.36, 2.98, -1.25), (.50, 2.50, -1.16), (.57, 2.02, -.97), (.565, 1.66, -.88)], [.42, .46, .38, .27], [.58, .60, .46, .32], .22)
    c.limb([(.565, 1.72, -.87), (.55, 1.26, -1.02), (.53, .88, -1.14)], [.28, .225, .185], [.32, .26, .215], .12)
    c.limb([(.53, .90, -1.14), (.53, .56, -1.12), (.53, .32, -1.07), (.53, .14, -1.03)], [.185, .175, .205, .250], [.210, .195, .230, .285], .06)
    v, f = c.skin(); v[:, 1] = np.maximum(v[:, 1], 0); return v, f


def paint(h):
    x, y, z, w = h.x, h.y, h.z, h.wob; col = np.tile(COAT, (len(x), 1)); body = h.head < .5; top = TOP(z); hx = h.p[:, 0]
    trunk = step(2.46, 2.60, z + np.clip(3.35 - y, 0, .4) * .4 + w * .05) * step(3.62, 3.34, y + w * .10); face = np.sqrt(((y - 3.50) / .30) ** 2 + ((z - 2.40) / .22) ** 2) + w * .12
    col = mix(col, LIGHT, step(.0070, .0105, h.curv + w * .003) * .55); col = mix(col, hexc('#6a3d28'), step(-.0070, -.0105, h.curv + w * .003) * .60)
    # sun-bleached back, dark towards the belly, in ragged tongues that hang down
    saw = lambda q: np.abs((q % 1) - .5) * 2; rag = saw(z * 2.3 + .2 * np.sin(z * 5)) * .30 + saw(z * 5.1 + .3) * .14 + w * .10
    col = mix(col, LIGHT, body * step(.95, .78, top - y + rag) * .85); col = mix(col, hexc('#c4925b'), body * step(.36, .22, top - y + rag * .7) * step(.10, .5, h.n[:, 1]) * .75)
    col = mix(col, hexc('#6b3e29'), body * step(1.42, 1.62, top - y + rag) * step(.9, 1.2, y) * .85); col = mix(col, DARK, body * step(1.98, 2.20, top - y + rag) * step(.95, 1.25, y) * .85)
    # head: the dome dark, the brow lighter
    H = h.head > .5; col = mix(col, hexc('#74452c'), H * step(4.02, 4.26, y + w * .16) * .9); col = mix(col, LIGHT, H * step(.26, .16, x + w * .06) * step(3.45, 3.60, y) * step(4.30, 4.05, y) * step(2.2, 2.35, z) * .8)
    # bare skin: trunk, round the eyes, feet
    col = mix(col, SKIN, trunk * .95); col = mix(col, SKIN * .92, H * step(1.0, .86, face) * step(.20, .28, x) * .9); feet = step(.62, .50, y + saw(np.arctan2(z - np.where(z > 0, .97, -1.07), x - .56) * 2.2) * .16 + w * .06); col = mix(col, hexc('#7d6557'), feet * .95)
    col = mix(col, hexc('#a58a78'), trunk * step(.0060, .0095, h.curv + w * .003) * .6); col = mix(col, hexc('#5e483f'), trunk * step(.10, -.35, h.n[:, 1] * .3 + h.n[:, 2]) * .45)
    ed = np.sqrt((y - 3.575) ** 2 + (z - 2.372) ** 2) + (x < .30) * 9; col = mix(col, hexc('#5d463a'), H * step(.120, .100, ed + w * .012) * .55); col = mix(col, hexc('#2c1a16'), H * step(.082, .070, ed + w * .006) * .95)
    # wrinkles across the trunk
    c_ = S.curve([(3.36, 2.60), (2.95, 2.79), (2.45, 2.89), (1.95, 2.885), (1.45, 2.83), (1.08, 2.85), (.86, 2.97)], 26)
    for i, (yc, zc) in enumerate(c_[2:]): r = np.interp(yc, [.8, 2.0, 3.3], [.11, .185, .29]); q = (.95, .6, .8)[i % 3]; h.pen(col, [(zc + r * q, yc + .02), (zc + r * .2, yc - .035), (zc - r * q, yc + .01)], .0050, .0024, .8, hexc('#4a342c'), .12, .006)
    # hair as the pen draws it: long strokes that fall, in groups
    rng = np.random.default_rng(12)
    for z0 in np.arange(-1.85, 1.35, .115):
        for r_ in range(4):
            y0 = TOP(z0) - .22 - .47 * r_ + rng.uniform(-.13, .13); L = rng.uniform(.26, .46); d = rng.uniform(-.06, .03) - .05
            if y0 < 1.75: continue
            zz = z0 + rng.uniform(-.045, .045); h.pen(col, [(zz, y0), (zz + d * .3, y0 - L * .55), (zz + d, y0 - L)], .0100, .0020, .75, hexc('#432419'), .2, .006)
    for i in range(34):                                                         # brow and cheeks
        x0 = rng.uniform(.02, .38); y0 = rng.uniform(3.54, 4.28); L = rng.uniform(.16, .30); h.front(col, [(x0, y0), (x0 + .012, y0 - L * .5), (x0 * .93, y0 - L)], .0085, .0018, .7, hexc('#54301f'), .005)
    for i in range(12): x0 = rng.uniform(.02, .26); y0 = rng.uniform(3.38, 3.62); h.front(col, [(x0, y0), (x0 * .95, y0 - .12)], .0065, .0015, .6, hexc('#5a4034'), .005)
    for i in range(230):                                                        # the back seen from above, combed backwards and outwards
        z0 = rng.uniform(-1.9, 1.55); x0 = rng.uniform(-.78, .78); L = rng.uniform(.18, .36); h.over(col, [(z0, x0), (z0 - L * .5, x0 + x0 * L * .32), (z0 - L, x0 + x0 * L * .85)], .0095, .0018, .62, hexc('#6a3c26'), .006)
    for zc, x0 in ((.97, 0), (-1.03, 0)):
        for a_ in np.linspace(-.24, .24, 6): y0 = rng.uniform(1.45, 1.75); h.pen(col, [(zc + a_ * 1.2, y0), (zc + a_ * 1.05 - .02, y0 - .30), (zc + a_ - .03, y0 - .58)], .0095, .0020, .75, hexc('#3b2018'), .25, .006)
        for a_ in np.linspace(-.13, .13, 4): h.pen(col, [(zc + a_ - .10, .56 + a_ * .2), (zc + a_, .50), (zc + a_ + .10, .55 - a_ * .2)], .0045, .0020, .7, hexc('#4a342c'), .2, .004)
    for pts in ([(1.95, 4.62), (2.12, 4.40), (2.20, 4.12)], [(1.72, 4.55), (1.80, 4.25), (1.84, 3.95)], [(2.16, 3.95), (2.10, 3.72), (2.02, 3.50)], [(2.30, 3.28), (2.18, 3.14), (2.02, 3.06)], [(2.30, 3.90), (2.40, 3.80), (2.50, 3.74)], [(2.50, 3.44), (2.40, 3.36), (2.28, 3.34)]): h.pen(col, pts, .0120, .0025, .8, hexc('#3b2018'), .15, .006)
    return col


def make():
    v, f = clay(); keep = lambda v: np.clip(step(1.6, 1.0, v[:, 1]) * .55 + step(2.35, 2.55, v[:, 2]) * .70, 0, .9)
    s = Beast('mammoth', v, f, RIG, SIDES, paint, faces=20000, cut=300, size=.40, headcut=.20, keep=keep, high=(1.6, 2.3, 3.2, 3.9), low=2.0, skip=('ear', 'hair'), hdots=1.25, strength=.86, heads=[f'trunk_{i}' for i in range(1, 7)]); D = s.D; rng = np.random.default_rng(9); ix = s.ix
    s.eye(3.575, 2.372, .056, .024, '#2a1912', '#7a4d26', '#100809', look=(.88, -.02, .48), lid=('#92796a', (.45, .88, .10), .42, (.35, -.93, .10), .74)); s.rng = rng
    fur = s.fur
    for m, sd in ((1, 'l'), (-1, 'r')):
        # the skirt: long locks along the flanks, the lowest first
        for row, (y0, L0, w0, c0, c1) in enumerate(((2.30, 1.26, .125, '#4c2b20', '#64392a'), (2.62, 1.18, .125, '#643828', '#865335'), (2.95, 1.02, .118, '#7c4a2f', '#a56d40'))):
            for z0 in np.arange(-1.80 + .06 * row, 1.46, .178):
                z0 = z0 + rng.uniform(-.055, .055); yy = y0 + rng.uniform(-.13, .13) * (1 + .7 * row) + .12 * z0 * (row - .5); h0 = s.at(yy, z0, m, 4.)
                if h0 is None: continue
                g_ = np.maximum(0, 1 - np.abs(np.array([.85, -.15, -1.15]) - z0) / 1.0); g_ /= max(g_.sum(), 1e-6)
                fur(h0, V(m, .05, 0), V(m * .02, -1, rng.uniform(-.16, .02)), L0 * rng.uniform(.74, 1.18), w0 * rng.uniform(.75, 1.25), c0, c1, [(f'hair_{k + 1}_{sd}', g_[k]) for k in range(3)], rise=.17 - .03 * row, cling=.30, bow=rng.uniform(-.10, .06))
        for i in range(17):                                                     # here and there on the flank
            z0, y0 = -1.60 + 2.85 * ((i * .618) % 1), 3.02 + .42 * ((i * .382) % 1); y0 = min(y0, TOP(z0) - .30); h0 = s.at(y0, z0, m, 4.)
            if h0 is not None: fur(h0, V(m, .4, 0), V(m * .10, -1, -.22), rng.uniform(.38, .62), rng.uniform(.06, .09), '#8a5533', '#b87f4c', rise=.045, thick=.03, cling=1.)
        # round the upper legs
        for part, cz, b in (('f', .95, 'radius'), ('h', -1.02, 'tibia')):
            for a in np.radians(np.arange(-160, 181, 34)):
                o = V(np.sin(a) * m, 0, np.cos(a)); h0 = s.body.ray(V(m * (.61 if part == 'f' else .555), rng.uniform(1.40, 1.62), cz - .06) + o * .9, -o, 1.2)
                if h0 is not None and h0[0] * m > (.42 if part == 'f' else .36): fur(h0, o, V(0, -1, -.06), rng.uniform(.62, .98), rng.uniform(.080, .115), '#4f2d21', '#6d412c', W=lambda v_, b_=f'{b}_{sd}': s.one(len(v_), **{b_: 1.}), rise=.075, cling=.6)
        # cheeks and behind the jaw
        for yy, zz, L in ((3.40, 2.10, .74), (3.26, 2.24, .60), (3.55, 1.94, .86), (3.72, 1.78, .98), (3.86, 1.66, 1.0), (3.20, 2.06, .80)):
            h0 = s.at(yy, zz, m); fur(h0, V(m, 0, .15), V(0, -1, -.10), L * rng.uniform(.9, 1.1), rng.uniform(.085, .115), '#66392a', '#93603c', rise=.09, cling=.3)
        # ears
        pts = S.curve([(.440 * m, 4.03, 1.76), (.60 * m, 3.98, 1.66), (.73 * m, 3.74, 1.60), (.75 * m, 3.46, 1.60)], 8); sect = np.array([(-1, 0), (-.5, .55), (.4, .60), (1, 0), (.4, -.25), (-.5, -.25)])
        z_ = S.sweep(pts, [.10, .18, .22, .23, .22, .18, .12, .03], [.040, .045, .045, .042, .036, .030, .022, .008], unit(V(.75 * m, .55, .1)), sect); D.add('hide', z_[0], z_[1], hexc('#6b3f2b'), s.one(len(z_[0]), **{f'ear_{sd}': 1.}), 40)
        for k in range(7): a = V(m * (.50 + .045 * k), 4.03 - .075 * k, 1.78 - .035 * k); fur(a, V(m * .8, .5, .25), V(m * .30, -1, -.12), rng.uniform(.50, .74), .070, '#5d3524', '#87553a', W=lambda v_: s.one(len(v_), **{f'ear_{sd}': 1.}), rise=.10, thick=.03, cling=-1)
        # tusks: down, out, forward, and round again
        T = S.curve([(.275 * m, 3.10, 2.62), (.36 * m, 2.66, 2.96), (.56 * m, 2.18, 3.42), (.76 * m, 1.98, 4.02), (.84 * m, 2.14, 4.66), (.70 * m, 2.58, 5.10), (.42 * m, 3.04, 5.18)], 18)
        s.horn(list(T), (.134, .136, .128, .116, .100, .080, .052, .006), '#c9ab78', '#f6ecd2', k=18, sides=8, i=100 if m > 0 else 101, flat=1.)
        # nails
        for part, cx, cz, R_ in (('f', .58, 1.00, (.262, .290)), ('h', .53, -1.03, (.250, .285))):
            for a in np.radians((-52, -18, 16, 50)):
                o = V(np.sin(a), 0, np.cos(a)); c0 = V(m * cx + o[0] * R_[0] * .97, .085, cz + o[2] * R_[1] * .97); t_ = V(o[2], 0, -o[0]); q = [c0 + t_ * dx + V(0, dy, 0) + o * dz for dx, dy, dz in ((-.060, -.085, .02), (.060, -.085, .02), (.052, .045, -.004), (0, .075, -.010), (-.052, .045, -.004))]; q2 = [p - o * .06 for p in q]
                z_ = G.tube(np.array([q2, q])); D.add('gear', *z_, NAIL, s.one(len(z_[0]), **{f'hoof_{part}_{sd}': 1.}), 20, kind=1, shade=.10)
    # throat and chest
    for x0, yy, L in ((.18, 2.95, .9), (-.18, 2.95, .9), (0, 2.88, 1.1), (.36, 3.05, .9), (-.36, 3.05, .9), (.50, 2.75, 1.0), (-.50, 2.75, 1.0), (.26, 2.62, 1.05), (-.26, 2.62, 1.05), (.06, 2.42, 1.0), (-.12, 2.36, .9), (.42, 2.35, .95), (-.42, 2.35, .95)):
        h0, n0 = s.body.near(V(x0, yy, 1.95)); o = unit(V(x0 * .5, 0, 1.)); fur(h0, o, V(0, -1, .02), L * rng.uniform(.85, 1.1), rng.uniform(.11, .15), '#54301f', '#75452d', rise=.13, cling=.3)
    # mane: over the hump, combed to both sides and back
    for i in range(54):
        z0 = 1.62 - 2.75 * ((i + .5) / 54) + rng.uniform(-.05, .05); m = 1 if i % 2 else -1; x0 = m * (.04 + .42 * ((i * .618) % 1)); h0 = s.body.ray(V(x0, 5.5, z0), V(0, -1., 0), 3.); L = np.interp(z0, [-1.1, .3, 1.5], [.40, .82, .92]) * rng.uniform(.75, 1.2)
        fur(h0, s.body.near(h0)[1], V(m * rng.uniform(.5, 1.1), -.2, -rng.uniform(.45, 1.0)), L, np.interp(z0, [-1.1, .3, 1.5], [.055, .090, .105]) * rng.uniform(.8, 1.25), '#8f5b37', '#c4915a', rise=.060, thick=.035, cling=1.)
    for i in range(16):
        z0 = -1.05 - .85 * ((i + .5) / 16); m = 1 if i % 2 else -1; h0 = s.body.ray(V(m * rng.uniform(.02, .45), 5.5, z0), V(0, -1., 0), 4.); fur(h0, s.body.near(h0)[1], V(m * rng.uniform(.2, .8), -.2, -1), rng.uniform(.42, .70), rng.uniform(.055, .085), '#8f5b37', '#c4915a', rise=.055, thick=.03, cling=1.)
    # the crown of the head, combed down all round, a forelock over the brow
    for i in range(50):
        a = i * 2.39996 if i < 46 else i * 1.5708; r_ = 0. if i >= 46 else .03 + .27 * np.sqrt((i % 23) / 23); o = V(np.sin(a), 0, np.cos(a)); q = s.body.ray(V(0, 5.6, 1.90) + o * r_, V(0, -1., 0), 3.); back = max(0, -o[2]); fw = max(0, o[2])
        fur(q, s.body.near(q)[1], o + V(rng.uniform(-.35, .35), -.2, -.15), rng.uniform(.55, .95) * (1 + .30 * back + .10 * fw), rng.uniform(.070, .110), '#5f3626', '#8d5939', rise=.085 if i % 3 else .13, thick=.045, cling=.80 if i % 4 else .55, bow=rng.uniform(-.25, .25))
    # rump and tail
    for i in range(18):
        x0 = np.interp((i * .618) % 1, [0, 1], [-.74, .74]); yy = 2.98 - .72 * ((i * .382) % 1); h0 = s.body.ray(V(x0, yy, -3.4), V(0, 0, 1.), 3.)
        if h0 is not None: fur(h0, V(x0 * .7, .1, -1.), V(0, -1, -.04), rng.uniform(.72, 1.15), rng.uniform(.095, .135), '#643829' if yy < 2.6 else '#7c4a2f', '#8a5637' if yy < 2.6 else '#a56d40', rise=.11, cling=.4)
    tl = lambda v_: (lambda k: np.stack([(1 - k) if i == ix['tail_1'] else k if i == ix['tail_2'] else 0 * k for i in range(s.nb)], 1))(step(2.45, 1.95, v_[:, 1]))
    z_ = S.sweep(S.curve([(0, 2.74, -1.98), (0, 2.45, -2.20), (0, 2.00, -2.30), (0, 1.70, -2.30)], 8), [.075, .070, .060, .055, .05, .045, .04, .03], [.075, .070, .060, .055, .05, .045, .04, .03], V(1., 0, 0)); D.add('hide', z_[0], z_[1], COAT * .8, tl(z_[0]), 40)
    for i in range(12): a = i * 2.4; o = V(np.sin(a), .1, -abs(np.cos(a))); c_ = S.curve([(0, 2.74, -1.98), (0, 2.45, -2.20), (0, 2.00, -2.30)], 12)[i]; fur(c_ + o * .03, o, V(0, -1, 0) + o * .15, rng.uniform(.36, .55), .060, '#6b3f2b', '#8d5939', W=tl, rise=.06, thick=.03, cling=-1)
    for a in np.radians(np.arange(0, 360, 45)): o = V(np.sin(a), 0, np.cos(a)); fur(V(0, 1.96, -2.30) + o * .03, o, V(0, -1, 0) + o * .05, rng.uniform(.6, .9), .062, '#42261d', '#5b3526', W=tl, rise=.05, thick=.03, cling=-1)
    # where the skin is, seen from the middle line of the body: z, turn round the line (0 up, + to its left), how far out; for those who climb on it
    zs, turns, line, out = np.round(np.arange(-1.9, 1.61, .175), 3), np.arange(-180, 181, 12), [], []
    for z0 in zs:
        yc = (TOP(z0) + np.interp(z0, BACK[0], [2.15, 1.80, 1.62, 1.55, 1.50, 1.46, 1.48, 1.62, 1.95, 2.45, 2.90])) / 2; line.append(yc); row = []
        for a in np.radians(turns): o = V(np.sin(a), np.cos(a), 0); h0 = s.body.ray(V(0, yc, z0) + o * 2.6, -o, 2.6); row.append(.3 if h0 is None else float((h0 - V(0, yc, z0)) @ o))
        out.append(row)
    out = np.array(out); hairy = np.interp(np.abs(turns), [0, 40, 70, 110, 150, 180], [.07, .10, .12, .14, .05, 0]); out = out + hairy; json.dump(dict(z0=float(zs[0]), dz=.175, line=np.round(line, 3).tolist(), turns=len(turns), out=np.round(out, 3).tolist()), open(f'{GAME}/mammoth.json', 'w'))
    seat = s.body.ray((0, 5.5, 1.12), (0, -1., 0), 5.); s.say('dressed', len(D.prims), 'seat', seat, 'width there', s.at(3.7, 1.12)); d = dict(prims=D.prims, names=s.names, par=s.par, head=s.head, tail=s.tail, seat=seat, v=s.v, f=s.f, W=s.W); pickle.dump(d, open(f'{OUT}/mammoth.pkl', 'wb')); print('locks', s.n, 'faces', sum(len(q['f']) for q in D.prims)); return d


if __name__ == '__main__':
    d = make(); R = np.tile(np.eye(3), (len(d['names']), 1, 1)); t = np.array([0., 1.]); bake.write(f'{OUT}/mammoth0.glb', d['prims'], d['names'], d['par'], d['head'], [('stand', t, np.stack([R, R]), np.zeros((2, 3)))])
