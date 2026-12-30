"""The horse, in the runner's style: sculpted in clay, cut into planes, painted, dressed.
Space: metres, Y up, Z forward, X to the animal's left."""
import pickle, sys, time
import numpy as np
import bpy
from PIL import Image
from scipy.spatial import cKDTree
from clay import Clay
import meshes as M, planes as P, shapes as S, texture as T, gear as G, bake
from meshes import hexc, mix, step
from human import Body, weigh, GOLD, LEATHER, PLATE, SOLE, SLATE, RED, BONE

OUT = '/home/user/film/models'
GAME = '/home/user/Game-and-Game/draft/game/models'
COAT, MANE, DARK, HOOF = (hexc(x) for x in ('#b06c3e', '#f0e0ba', '#5c382c', '#5b4a44'))
unit = G.unit
V = lambda *a: np.array(a, float)


def clay():
    c = Clay([-.46, -.01, -1.12], [.46, 2.32, 1.56], .0112)
    z =    [-.98,  -.90,  -.74,  -.52,  -.27,   .00,   .18,   .34,   .50,   .64,   .74]
    top =  [1.400, 1.545, 1.665, 1.712, 1.665, 1.625, 1.660, 1.710, 1.660, 1.520, 1.360]
    low =  [1.230, 1.060, .985,  .965,  .905,  .840,  .820,  .840,  .880,  .980,  1.110]
    half = [.055,  .165,  .255,  .270,  .258,  .296,  .290,  .245,  .230,  .185,  .105]
    egg =  [0,     .05,   .08,   .04,  -.02,  -.06,  -.06,  -.12,  -.08,  -.05,   0]
    c.trunk(z, top, low, half, egg)
    # neck, arched
    c.limb([(0, 1.350, .470), (0, 1.560, .660), (0, 1.790, .815), (0, 1.985, .925), (0, 2.080, 1.010)], [.180, .145, .112, .094, .082], [.325, .270, .200, .152, .122], .08, both=False)
    c.limb([(0, 1.740, .360), (0, 1.930, .520), (0, 2.095, .700), (0, 2.170, .880), (0, 2.150, 1.000)], [.055, .050, .046, .044, .040], [.075, .080, .075, .065, .055], .07, both=False)      # crest
    # head
    c.limb([(0, 2.070, 1.060), (0, 1.985, 1.150), (0, 1.880, 1.235)], [.086, .098, .076], [.092, .104, .092], .04, both=False)
    c.limb([(0, 1.900, 1.225), (0, 1.780, 1.318), (0, 1.690, 1.385)], [.064, .050, .053], [.078, .062, .058], .035, both=False)
    c.ball((0, 1.652, 1.408), (.060, .060, .060), .03, both=False)
    c.ball((0, 1.603, 1.372), (.042, .034, .046), .025, both=False)
    c.ball((.050, 1.895, 1.088), (.034, .108, .098), .04)                                                                       # jowl
    c.limb([(0, 1.845, 1.120), (0, 1.730, 1.245), (0, 1.625, 1.345)], [.048, .036, .034], [.046, .034, .030], .035, both=False)
    c.limb([(.060, 2.055, 1.150), (.086, 2.012, 1.185), (.074, 1.955, 1.240)], [.022, .024, .014], [.020, .022, .013], .025)      # brow
    c.limb([(.066, 1.945, 1.225), (.054, 1.855, 1.300)], [.013, .008], [.016, .010], .022)                                      # cheek ridge
    c.ball((.0905, 1.985, 1.192), (.014, .021, .024), .012, cut=True)
    c.ball((.046, 1.672, 1.446), (.014, .022, .016), .012, cut=True)
    c.limb([(.056, 1.634, 1.330), (.044, 1.622, 1.400), (0, 1.622, 1.462)], .0038, .0038, .010, cut=True)
    # shoulder, foreleg
    c.limb([(.100, 1.590, .340), (.172, 1.400, .490), (.192, 1.225, .625)], [.070, .098, .092], [.130, .165, .120], .07)
    c.ball((.088, 1.205, .690), (.088, .115, .078), .05)                                                                       # breast
    c.limb([(.190, 1.225, .620), (.205, 1.110, .520), (.197, 1.020, .440)], [.088, .098, .074], [.100, .128, .098], .05)
    c.limb([(.150, 1.400, .300), (.188, 1.180, .345), (.190, 1.030, .385)], [.055, .082, .056], [.095, .115, .066], .05)
    c.limb([(.190, 1.040, .440), (.182, .890, .455), (.168, .710, .462), (.165, .600, .460)], [.080, .074, .053, .052], [.106, .084, .062, .058], .035)
    c.ball((.165, .592, .470), (.057, .070, .061), .02)
    c.limb([(.165, .585, .460), (.163, .420, .452), (.162, .240, .450)], [.052, .043, .048], [.058, .050, .054], .02)
    c.limb([(.162, .520, .424), (.162, .260, .410)], [.018, .021], [.020, .022], .018)
    c.ball((.162, .225, .444), (.049, .052, .058), .02)
    c.limb([(.162, .220, .452), (.162, .110, .505)], [.042, .049], [.044, .051], .02)
    # haunch, hind leg
    c.limb([(.120, 1.545, -.550), (.188, 1.320, -.555), (.215, 1.110, -.430), (.206, 1.030, -.375)], [.115, .142, .108, .074], [.200, .232, .165, .100], .10)
    c.limb([(.095, 1.460, -.840), (.148, 1.240, -.840), (.175, 1.020, -.765), (.172, .885, -.725)], [.075, .104, .080, .054], [.100, .130, .100, .064], .085)
    c.limb([(.205, 1.055, -.400), (.196, .925, -.520), (.180, .785, -.695), (.175, .675, -.800)], [.084, .087, .056, .047], [.112, .117, .073, .056], .04)
    c.limb([(.178, .920, -.720), (.176, .805, -.820), (.175, .735, -.884)], [.030, .022, .026], [.034, .024, .028], .028)
    c.limb([(.175, .738, -.880), (.175, .665, -.832)], [.036, .045], [.042, .055], .022)
    c.ball((.175, .650, -.815), (.053, .066, .062), .02)
    c.limb([(.175, .640, -.810), (.172, .440, -.805), (.170, .250, -.800)], [.054, .044, .049], [.064, .053, .056], .02)
    c.limb([(.172, .560, -.846), (.170, .270, -.838)], [.018, .021], [.020, .022], .018)
    c.ball((.170, .235, -.800), (.050, .053, .059), .02)
    c.limb([(.170, .230, -.795), (.170, .110, -.745)], [.043, .050], [.045, .052], .02)
    c.limb([(.170, 1.080, -.270), (.200, 1.000, -.330)], [.060, .045], [.085, .060], .10)                                       # fold of the flank
    c.limb([(0, 1.545, -.900), (0, 1.480, -1.010), (0, 1.360, -1.050)], [.050, .042, .030], [.045, .040, .028], .04, both=False)       # dock
    c.close(.034); return c.skin()


def thin(v, f, faces):
    me = bpy.data.meshes.new('t'); me.from_pydata(v.tolist(), [], f.tolist()); ob = bpy.data.objects.new('t', me); bpy.context.collection.objects.link(ob)
    md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = faces / len(f)
    dg = bpy.context.evaluated_depsgraph_get(); m2 = ob.evaluated_get(dg).to_mesh(); m2.calc_loop_triangles()
    nv = np.array([p.co[:] for p in m2.vertices]); nf = np.array([t.vertices[:] for t in m2.loop_triangles]); bpy.data.objects.remove(ob); return nv, nf


# name: (parent, where it turns, where it ends, how thick the flesh round it is)
RIG = dict(
    pelvis=(None, (0, 1.50, -.55), (0, 1.52, -.95), .24), spine=('pelvis', (0, 1.45, -.45), (0, 1.40, .05), .28), chest=('spine', (0, 1.42, .05), (0, 1.40, .50), .28),
    neck_1=('chest', (0, 1.45, .52), (0, 1.72, .75), .20), neck_2=('neck_1', (0, 1.72, .75), (0, 1.93, .90), .16), neck_3=('neck_2', (0, 1.93, .90), (0, 2.09, 1.02), .13),
    head=('neck_3', (0, 2.09, 1.02), (0, 1.64, 1.41), .11),
    tail_1=('pelvis', (0, 1.50, -.98), (0, 1.27, -1.11), .05), tail_2=('tail_1', (0, 1.27, -1.11), (0, .97, -1.15), .05), tail_3=('tail_2', (0, .97, -1.15), (0, .66, -1.13), .05), tail_4=('tail_3', (0, .66, -1.13), (0, .34, -1.08), .05),
    scapula=('chest', (.12, 1.58, .34), (.19, 1.22, .63), .15), humerus=('scapula', (.19, 1.22, .63), (.19, 1.03, .42), .12), radius=('humerus', (.19, 1.03, .42), (.165, .60, .46), .08),
    cannon_f=('radius', (.165, .60, .46), (.162, .235, .445), .05), pastern_f=('cannon_f', (.162, .235, .445), (.162, .11, .505), .05), hoof_f=('pastern_f', (.162, .11, .505), (.162, .02, .56), .06),
    femur=('pelvis', (.14, 1.46, -.55), (.205, 1.06, -.37), .19), tibia=('femur', (.205, 1.06, -.37), (.175, .66, -.82), .10), cannon_h=('tibia', (.175, .66, -.82), (.17, .245, -.80), .055),
    pastern_h=('cannon_h', (.17, .245, -.80), (.17, .11, -.745), .05), hoof_h=('pastern_h', (.17, .11, -.745), (.17, .02, -.69), .06),
)
LEGS = ('scapula', 'humerus', 'radius', 'cannon_f', 'pastern_f', 'hoof_f', 'femur', 'tibia', 'cannon_h', 'pastern_h', 'hoof_h')


def rig():
    names, par, head, tail, thick = [], [], [], [], []
    for sd, m in (('', 1), ('_l', 1), ('_r', -1)):
        for n, (p, a, b, r) in RIG.items():
            if (n in LEGS) != bool(sd): continue
            names.append(n + sd); q = p + sd if p in LEGS else p; par.append(names.index(q) if q else -1); head.append(V(*a) * [m, 1, 1]); tail.append(V(*b) * [m, 1, 1]); thick.append(r)
    return names, par, np.array(head), np.array(tail), np.array(thick)


def skin_weights(v, f, names, head, tail, thick):
    W = np.zeros((len(v), len(names)))
    for i, n in enumerate(names):
        d, _ = S.seg_dist(v, head[i], tail[i]); W[:, i] = 1 / np.maximum(d / thick[i], .12) ** 7
        if n.endswith('_l'): W[v[:, 0] < -.01, i] = 0
        if n.endswith('_r'): W[v[:, 0] > .01, i] = 0
    W /= W.sum(1, keepdims=True); A = P.adjacency(f, len(v)); d = np.maximum(np.asarray(A.sum(1)), 1)
    B = W                                                                     # joints high on the leg bend over a hand's breadth, low ones sharply
    for i in range(130):
        if i < 14: W = .4 * W + .6 * (A @ W) / d
        B = .4 * B + .6 * (A @ B) / d
    k = (step(.62, .90, v[:, 1]) * step(1.55, 1.35, v[:, 1]))[:, None]; W = W * (1 - k) + B * k
    return W / W.sum(1, keepdims=True)


class Dress:
    """collects painted pieces"""
    def __init__(self, shell):
        self.prims, self.count, self.shell = [], 0, shell

    def add(self, name, v, f, colour, W, crease=38, kind=0, ids=None, shade=.06, dark=.3, far=.2):
        colour = np.broadcast_to(colour, v.shape)
        if ids is None: self.count += 1; ids = np.full(len(v), 64 + self.count % 60 if kind == 1 else 10 + self.count % 30)
        vv, ff, nn, cc, ww, ii = M.creased(v, f, crease, np.asarray(colour, float), W, np.asarray(ids))
        o = np.ones(len(vv)) if kind or len(vv) < 9 else M.openness(vv, nn, ff, 16, far, shell=(np.vstack([self.shell[0], vv]), np.vstack([self.shell[1], ff + len(self.shell[0])])))
        fc = vv[ff].mean(1); r = S.noise(fc, .05, 21) * shade; t, k = np.zeros(len(vv)), np.zeros(len(vv))
        for q in range(3): np.add.at(t, ff[:, q], r); np.add.at(k, ff[:, q], 1)
        cc = cc * (1 + t / np.maximum(k, 1))[:, None]; cc = mix(cc, cc * [.62, .50, .60], (1 - o) * dark)
        self.prims.append(dict(name=name, v=vv, f=ff, n=nn, c=np.nan_to_num(np.c_[np.clip(cc, 0, 1), np.clip(o * .8 + .25, 0, 1)], nan=.8), W=ww, id=ii, kind=kind))


def coat(c, f, sn, W, names, curv, openb, tint, lab, nose):
    """the painted hide: every triangle is laid flat on the side it looks to; where two lie over each other the outer one is painted last"""
    q_ = c[f][:, :, 0].mean(1); o_ = np.lexsort((np.abs(q_), q_ > 0)); f, lab = f[o_], lab[o_]
    fn = np.cross(c[f[:, 1]] - c[f[:, 0]], c[f[:, 2]] - c[f[:, 0]]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12); m = c[f].mean(1)
    H = W[:, names.index('head')][f].mean(1) > .5; q = np.abs(fn) * [1, .72, .80]; ax = q.argmax(1); isl = np.where(H, 5, 0) + np.where(ax == 0, 0, np.where(ax == 1, np.where(fn[:, 1] > 0, 1, 2), np.where(fn[:, 2] > 0, 3, 4)))
    under = H & (((m - V(0, 1.64, 1.41)) @ V(0, .62, .79)) < .008); isl = np.where(under & (ax != 0), 9, isl)
    isl = np.where((isl == 0) & (fn[:, 0] * m[:, 0] < 0) & (m[:, 1] < 1.28), 10, isl)
    SZ = 3072; x0, y0, z0 = 0., -.02, -1.14
    # island: (left, top, dots per metre, which axis runs right, where it starts, which runs up, where it starts, height)
    lay = {0: (10, 10, 700, 2, z0, 1, y0, 2.32), 1: (10, 1660, 560, 2, z0, 0, x0, .46), 2: (10, 1940, 560, 2, z0, 0, x0, .46), 3: (1900, 10, 520, 0, x0, 1, y0, 2.32), 4: (2160, 10, 520, 0, x0, 1, y0, 2.32),
           5: (10, 2220, 1150, 2, .96, 1, 1.52, .72), 6: (720, 2220, 1000, 2, .96, 0, x0, .2), 7: (720, 2440, 1000, 2, .96, 0, x0, .2), 8: (1400, 2220, 1150, 0, x0, 1, 1.52, .72), 9: (1650, 2220, 1150, 0, x0, 1, 1.52, .72), 10: (2420, 900, 370, 2, -1.0, 1, y0, 1.32)}
    key = f.reshape(-1).astype(np.int64) * 16 + np.repeat(isl, 3); u, inv = np.unique(key, return_inverse=True); vi, si = u // 16, u % 16; nf = inv.reshape(-1, 3); uv = np.zeros((len(u), 2))
    for k, (l, t, d, a, a0, b, b0, h) in lay.items():
        s = si == k; g = c[vi[s]].copy(); g[:, 0] = np.abs(g[:, 0]); uv[s] = np.c_[(l + (g[:, a] - a0) * d) / SZ, 1 - (t + (h - (g[:, b] - b0)) * d) / SZ]
    A = np.c_[c, sn, openb, curv, W[:, names.index('head')]]
    img, hit, who = T.spread(uv, nf, A[vi], nf, SZ); p, nn = img[hit][:, :3].astype(float), img[hit][:, 3:6].astype(float); op, cu, hd = img[hit][:, 6:9].T.astype(float)
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]; wob = S.noise(p, .035, 41) * .5 + S.noise(p, .012, 42) * .3
    col = np.tile(COAT, (len(p), 1)); LINE = hexc('#3a1f1b')
    col = mix(col, hexc('#c98a55'), step(.0030, .0042, cu + wob * .0012) * .55); col = mix(col, hexc('#8a4f31'), step(-.0030, -.0044, cu + wob * .0012) * .60)
    col = mix(col, hexc('#cf9562'), step(1.02, .94, y + wob * .05) * step(.54, .36, np.abs(z + .1)) * step(.25, .0, nn[:, 1]) * step(.30, .24, x) * .55)                                         # paler belly
    leg = (y < 1.0) * np.maximum(step(.24, .18, np.abs(z - .46)), step(-.24, -.40, z)); col = mix(col, DARK, step(.80, .60, y + wob * .10) * leg * .92); col = mix(col, hexc('#ecdcba'), step(.40, .36, y + wob * .09) * leg * .96)
    # face: blaze, dark muzzle
    along = (V(0, 2.06, 1.08) - V(0, 1.64, 1.41)); L = np.linalg.norm(along); along /= L; t = 1 - ((p - V(0, 1.64, 1.41)) @ along) / L; face = hd > .5; ahead = ((p - V(0, 1.64, 1.41)) @ V(0, .62, .79)) > .010
    col = mix(col, hexc('#f1e6cf'), face * ahead * step(.004, -.002, x - np.interp(t, [0, .10, .25, .6, .9, 1.05], [.0, .034, .024, .020, .034, .02]) + wob * .004) * step(.2, .45, nn[:, 2] * .79 + nn[:, 1] * .62) * .96)
    col = mix(col, hexc('#6d4a43'), face * step(.80, .88, t + wob * .05) * step(.030, .040, x + (1 - t) * .05) * .85)
    def pen(pts, w0, w1, a=.9, near=None, colour=LINE):
        zs, ys = [q_[0] for q_ in pts], [q_[1] for q_ in pts]; k = np.where((np.abs(nn[:, 0]) > .22) & (z > min(zs) - .03) & (z < max(zs) + .03) & (y > min(ys) - .03) & (y < max(ys) + .03) & ((x > near) if near else True))[0]
        col[k] = mix(col[k], colour, step(.0016, -.0006, S.stroke(np.c_[z[k], y[k], np.zeros(len(k))], [(a_, b_, 0) for a_, b_ in pts], w0, w1) + wob[k] * .0020) * a)
    for a_ in ([(.34, 1.60), (.45, 1.42), (.57, 1.24)], .0016, .0050), ([(.60, 1.43), (.695, 1.29), (.665, 1.13)], .0014, .0050), ([(.20, 1.44), (.255, 1.24), (.345, 1.07)], .0012, .0046), ([(.295, 1.055), (.37, .995), (.45, .990)], .0050, .0012), \
              ([(-.29, 1.42), (-.262, 1.24), (-.315, 1.07)], .0012, .0048), ([(-.44, 1.55), (-.365, 1.32), (-.352, 1.10)], .0010, .0040), ([(-.72, 1.52), (-.775, 1.30), (-.735, 1.10), (-.660, .960)], .0012, .0050), ([(-.47, 1.03), (-.60, .885), (-.715, .775)], .0046, .0010), \
              ([(.93, 1.83), (.81, 1.62), (.69, 1.45)], .0046, .0014), ([(-.795, .735), (-.835, .650)], .0034, .0010), ([(.435, .655), (.505, .640)], .0010, .0030), ([(.440, .545), (.500, .540)], .0010, .0030), \
              ([(.02, 1.36), (-.015, 1.18), (-.03, 1.04)], .0006, .0024), ([(-.08, 1.36), (-.115, 1.18), (-.125, 1.05)], .0006, .0026), ([(-.18, 1.36), (-.205, 1.20), (-.215, 1.08)], .0006, .0024):
        pen(*a_)
    for a_ in ([(1.035, 1.985), (1.010, 1.880), (1.055, 1.795), (1.150, 1.782)], .0014, .0042), ([(1.215, 1.930), (1.300, 1.832)], .0030, .0008), ([(1.305, 1.655), (1.360, 1.636), (1.440, 1.628)], .0016, .0040), ([(1.405, 1.725), (1.432, 1.700)], .0008, .0022), \
              ([(1.130, 2.035), (1.190, 2.030), (1.235, 1.985)], .0012, .0040): pen(*a_)
    q3 = np.c_[x, y, z] - nose; no = np.sqrt((q3[:, 2] / .017) ** 2 + (q3[:, 1] / .025) ** 2 + (q3[:, 0] / .030) ** 2) - 1; col = mix(col, hexc('#8a5f54'), face * step(.75, .55, no) * .6); col = mix(col, hexc('#241516'), face * step(.12, -.06, no) * .97)
    ed = np.linalg.norm(np.c_[x, y, z] - EYE, axis=1); col = mix(col, hexc('#2a1614'), face * step(.0405, .0375, ed + wob * .002) * .96)
    col *= (1 + tint[lab[who[hit]]] * .028)[:, None]
    im = np.zeros((SZ, SZ, 3)); im[hit] = np.clip(col, 0, 1); im = T.bleed(im, hit); Image.fromarray((im * 255 + .5).astype('u1')).save(f'{GAME}/horse_skin.png')
    return vi, nf, np.c_[uv[:, 0], 1 - uv[:, 1]]


EYE = V(.0775, 1.985, 1.190)


def make(out=f'{OUT}/horse.pkl'):
    t0 = time.time(); say = lambda *a: print(round(time.time() - t0, 1), *a)
    v, f = clay(); soft = step(1.0, .70, v[:, 1]) * .75 + step(1.55, 1.70, v[:, 1]) * step(.95, 1.08, v[:, 2]) * .88; v = P.smooth(v, f, 16, .5, keep=np.clip(soft, 0, .9)); v, f = thin(v, f, 46000); names, par, head, tail, thick = rig(); nb = len(names); ix = {n: i for i, n in enumerate(names)}; W = skin_weights(v, f, names, head, tail, thick); say('clay', len(v))
    H = W[:, ix['head']]; leg = step(.95, .70, v[:, 1])
    curv = ((v - P.smooth(v, f, 8, .5)) * M.normals(v, f)).sum(1); curv -= P.smooth(curv[:, None], f, 30, .6)[:, 0] * .6
    size = .150 - .075 * np.maximum(H, leg); c, lab = P.carve(v, f, 330, .80 - .35 * H - .20 * leg, size=size[f].mean(1), spread=1.1, soften=1); say('carved')
    fn = np.cross(c[f[:, 1]] - c[f[:, 0]], c[f[:, 2]] - c[f[:, 0]]); k = lab.max() + 1; pn = np.zeros((k, 3)); np.add.at(pn, lab, fn); pn /= np.maximum(np.linalg.norm(pn, axis=1, keepdims=True), 1e-12); vn = np.zeros_like(c)
    for q in range(3): np.add.at(vn, f[:, q], pn[lab])
    vn /= np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-9); sn = M.normals(c, f); a = (.55 * (1 - .5 * H))[:, None]; n = unit(sn * (1 - a) + vn * a)
    tint = np.random.default_rng(5).normal(size=k); body = Body(c, f); tree = cKDTree(c); openb = np.nan_to_num(M.openness(c, sn, f, 24, .5), nan=.8); say('openness')
    nose = body.ray((.4, 1.676, 1.428), (-1., 0, 0), .5); say('nose', nose)
    vi, nf, uv = coat(c, f, sn, W, names, curv, openb, tint, lab, nose); say('coat painted')
    D = Dress((c, f)); D.prims.append(dict(name='horse_skin', id=1, kind=0, v=c[vi], f=nf, n=n[vi], c=np.c_[np.ones((len(vi), 3)), np.clip(openb[vi] * .85 + .2, 0, 1)], W=W[vi], uv=uv))
    def one(m, **b):
        w = np.zeros((m, nb))
        for a_, x_ in b.items(): w[:, ix[a_]] = x_
        return w
    near = lambda v_: weigh(tree, W, v_)
    side = lambda y, z, m=1: (lambda h: h if h is not None else None)(body.ray((m * .8, y, z), (-m, 0, 0), .8))
    # ------------------------------------------------ eyes, ears
    for m in (1, -1):
        u, w = np.meshgrid(np.linspace(0, np.pi, 16), np.linspace(0, 2 * np.pi, 25)[:-1], indexing='ij'); d = np.stack([np.sin(u) * np.cos(w), np.sin(u) * np.sin(w), np.cos(u)], -1).reshape(-1, 3)
        ff = np.array([t for i in range(15) for j in range(24) for t in ([i * 24 + j, i * 24 + j + 24, i * 24 + (j + 1) % 24], [i * 24 + (j + 1) % 24, i * 24 + j + 24, i * 24 + (j + 1) % 24 + 24])])
        cc = np.tile(hexc('#3a1f18'), (len(d), 1)); cc = mix(cc, hexc('#7d4524'), step(-.05, -.5, d[:, 1])); cc = mix(cc, hexc('#170c0e'), step(.80, .84, d @ unit(V(m * .9, 0, .42))))
        cc = mix(cc, np.ones(3), step(.955, .970, d @ unit(V(m * .80, .52, .30)))); D.prims.append(dict(name='eye', id=1, kind=0, v=EYE * [m, 1, 1] + d * .0275, f=ff, n=d, c=np.c_[cc, np.full(len(d), .9)], W=one(len(d), head=1.)))
        pts = S.curve([(.046 * m, 2.120, 1.010), (.064 * m, 2.215, 1.000), (.078 * m, 2.305, 1.015), (.074 * m, 2.372, 1.050)], 7); sect = np.array([(-1, 0), (-.72, -.62), (0, -1.), (.72, -.62), (1, 0), (.45, .10), (0, -.35), (-.45, .10)])
        z_ = S.sweep(pts, [.026, .036, .043, .042, .034, .020, .003], [.024, .028, .028, .025, .020, .012, .002], unit(V(.45 * m, .15, 1.)), sect); al = np.tile(np.arange(8), 7); inner = np.r_[np.isin(al, (5, 6, 7)), [False, False]]
        D.add('hide', z_[0], z_[1], np.where(inner[:, None], hexc('#6d3f31'), COAT), one(len(z_[0]), head=1.), 45)
    # ------------------------------------------------ hooves and the long hair over them
    rng = np.random.default_rng(8)
    for sd, m in (('l', 1), ('r', -1)):
        for part, cx, zt, zb, zc in (('f', .162, .497, .527, .452), ('h', .170, -.753, -.722, -.800)):
            an = np.linspace(0, 2 * np.pi, 11)[:-1] + .314; ring = lambda y, a_, b_, z_: np.array([(m * cx + a_ * np.sin(t), y, z_ + b_ * np.cos(t) * (1.08 if np.cos(t) > 0 else .92)) for t in an])
            z_ = G.tube(np.array([ring(0, .086, .100, zb), ring(.035, .083, .095, zb - .004), ring(.125, .060, .066, zt)])); D.add('gear', *z_, HOOF, one(len(z_[0]), **{f'hoof_{part}_{sd}': 1.}), 14, kind=1, shade=.14)
            for layer, (cnt, lo, wd) in enumerate(((8, .022, .046), (5, .085, .040))):
                for i in range(cnt):
                    t = np.radians(28 + (360 - 56) * (i + .5 * layer) / (cnt - 1 + .5 * layer)); t += rng.uniform(-.06, .06); o = np.array([np.sin(t), 0, np.cos(t)]); front = max(0, np.cos(t)); yl = lo + .075 * front + rng.uniform(-.010, .012)
                    c0 = V(m * cx, 0, zc); c1 = V(m * cx, 0, (zt + zb) / 2); top = .385 - .04 * layer + rng.uniform(-.02, .02) + (.05 if np.cos(t) < 0 else 0)
                    pts = S.curve([c0 + o * .050 + [0, top, 0], c0 + o * (.066 + .008 * layer) + [0, .285, 0], c0 * .5 + c1 * .5 + o * (.094 + .010 * layer) + [0, .175, 0], c1 + o * (.112 + .010 * layer) + [0, yl + .045, 0], c1 + o * .122 + [rng.uniform(-.010, .010), yl, 0]], 8)
                    z_ = S.sweep(pts, np.interp(np.linspace(0, 1, 8), [0, .35, .7, 1], [.35, 1, .85, .04]) * wd, np.interp(np.linspace(0, 1, 8), [0, .4, 1], [.4, 1, .1]) * .012, o)
                    w = one(len(z_[0]), **{f'cannon_{part}_{sd}': 1.}); q = step(.20, .10, z_[0][:, 1])[:, None]; w = w * (1 - q) + one(len(w), **{f'pastern_{part}_{sd}': 1.}) * q
                    D.add('hair', z_[0], z_[1], MANE * (1 - .05 * layer + rng.uniform(-.04, .02)), w, 40, kind=2, ids=np.full(len(z_[0]), 40 + (i * 5 + layer * 11) % 23), dark=.15)
    # ------------------------------------------------ mane, forelock, tail
    crest = lambda z: body.ray((0, 3., z), (0, -1., 0), 3.)
    def lock(pts, w, t, up, i, tone=1., Wf=near, k=10, sh=(.30, 1, .90, .03)):
        q = np.linspace(0, 1, k); z_ = S.sweep(S.curve(pts, k), np.interp(q, [0, .30, .70, 1], sh) * w, np.interp(q, [0, .4, 1], [.5, 1, .08]) * t, up)
        q_ = z_[2]; tn = np.clip(MANE * tone, 0, 1) * [1, .985 if i % 2 else 1, .94 if i % 2 else 1]; band = np.exp(-((q_ - .36) / .13) ** 2); D.add('hair', z_[0], z_[1], mix(mix(np.tile(tn, (len(q_), 1)), tn * [.90, .80, .66], step(.22, .0, q_) * .8 + step(.72, 1., q_) * .55), hexc('#fff6df'), band * .8), Wf(z_[0]), 40, kind=2, ids=np.full(len(z_[0]), 40 + i % 23), dark=.22)
    n_ = 0
    for layer, (m, le, wd, far_, cnt) in enumerate(((1, .60, .078, .016, 11), (1, .42, .070, .036, 8), (-1, .17, .064, .012, 10))):
        for i, z in enumerate(np.linspace(1.005 + (.012 if layer == 1 else 0), .385 + (.05 if layer == 1 else 0), cnt)):
            c0 = crest(z); L_ = le * (1 - .34 * (i / (cnt - 1)) ** 2) * (.72 if i == 0 else 1) * rng.uniform(.86, 1.10); pts = [c0 + [-.012 * m, -.010, 0]] if m < 0 else [c0 + [-.046, -.036, 0], c0 + [-.012, .010 + far_ * .4, 0]]; x_ = 0.
            for h_, dz in ((.10, -.012), (.35, -.045), (.62, -.085), (.84, -.090), (1., -.045)):
                y_, zz = c0[1] - h_ * L_ - .010, z + dz * (1.4 if layer else 1) + rng.uniform(-.010, .010); s_ = side(y_, zz, m); x_ = max(abs(s_[0]) if s_ is not None else x_ * .97, x_ * .93); pts.append((m * (x_ + far_ + .016 * np.sin(h_ * 7 + i) + .036 * step(.47, .39, zz)), y_, zz))
            pts[-5] = pts[-5] + V(0, .022 + far_ * .3, 0); lock(pts, wd * rng.uniform(.95, 1.15), .013, V(m, .35, -.42 * m * m), n_ * 7, 1 - .035 * (layer == 0) + rng.uniform(-.025, .015)); n_ += 1
    p0 = crest(1.030); hw = lambda v_: one(len(v_), head=1.)
    for i, (sx, L_, o_) in enumerate(((.066, .40, .012), (-.066, .38, .012), (.018, .44, .026), (-.030, .36, .032))):
        fr = lambda t, x_: (lambda h: h if h is not None else V(x_, 2, 1.3))(body.ray(V(x_, 2.06, 1.08) + unit(V(0, -.42, .33)) * t * .34 + unit(V(0, .62, .79)) * .4, -unit(V(0, .62, .79)), .5)); up = unit(V(0, .62, .79))
        lock([p0 + [sx * .15, .006, -.030], p0 + [sx * .35, .034 + o_, .035], fr(.18 * L_, sx * .7) + up * (o_ + .012), fr(.55 * L_, sx) + up * (o_ + .006), fr(L_, sx * 1.15) + up * o_ * .7], .036, .014, up, 3 + i * 5, 1 - .02 * i, hw, 9)
    dock = V(0, 1.500, -1.000); tb = [ix[f'tail_{i}'] for i in range(1, 5)]
    def tw(v_):
        d = np.stack([S.seg_dist(v_, head[b], tail[b])[0] for b in tb], 1); w = 1 / (d + .03) ** 4; w /= w.sum(1, keepdims=True); r = np.zeros((len(v_), nb)); r[:, tb] = w; return r
    for i in range(17):
        a = 2 * np.pi * i / 11 if i < 11 else 2 * np.pi * (i - 11) / 6 + .4; fan = 1. if i < 11 else .42; o = V(np.sin(a), 0, np.cos(a)); L_ = rng.uniform(.84, 1.02) if i < 11 else rng.uniform(.95, 1.10)
        base = [dock + [0, .010, 0] + o * .018, dock + [0, -.045, -.105] + o * .040 * fan, V(0, 1.19, -1.185) + o * [.092, 0, .072] * fan, V(0, .80, -1.185) + o * [.118, 0, .098] * fan, V(0, .46, -1.13) + o * [.085, 0, .075] * fan, V(0, .24, -1.055) + o * [.03, 0, .03] * fan]
        cv = S.curve(base, 40)[:int(40 * min(1, L_ * .96))]; tl = np.cross(V(0, 1., 0), o); lock(cv[np.linspace(0, len(cv) - 1, 7).astype(int)], .056 if i < 11 else .050, .013, unit(o + tl * .55 + [0, .05, 0]), i * 5, 1 - .05 * (i >= 11) + rng.uniform(-.03, .015), tw, 13, (.35, 1, .95, .03)); n_ += 1
    say('hair', n_)
    # ------------------------------------------------ blanket, saddle, straps
    sheets, irons, bits = [], [], []
    hard = lambda v_, f_, colour, W_, **k: D.add('gear', v_, f_, colour, W_, 14, kind=1, **{'shade': .13, **k})
    def rim(P_, C_, colour, Wf, w=.0150, th=.009, edge=GOLD, thick_=.008):
        v_, f_, r_, n_ = G.net(P_, C_, thick_); sheets.append((v_, f_)); hard(v_, f_, colour, Wf(v_)); z_ = G.trim(r_ + n_ * .002, n_, w, th); hard(z_[0], z_[1], edge, Wf(z_[0]), shade=.10)
    A, B = V(0, 1.27, .36), V(0, 1.27, -.70); Lt = G.Limb(body, A, B, (0, 1., 0), .8)
    an = np.linspace(-116, 116, 15); e = np.abs(np.linspace(-1, 1, 15))
    rim(*Lt.net(an, list(.075 + .05 * e ** 4), list(.90 + .035 * e ** 2 - .04 * (e > .99)), 7, lambda u, w: .032 + .006 * abs(w) ** 3 + .006 * np.sin(u * 9 + w * 11), dent=.005), RED, near, w=.0190, th=.011)
    an = np.linspace(-66, 66, 9); hump = lambda u, w: .040 + np.cos(w * np.pi / 2) ** 1.5 * (.075 * np.exp(-((u - .04) / .13) ** 2) + .090 * np.exp(-((u - .98) / .15) ** 2)) + .012 * (1 - w * w)
    rim(*Lt.net(an, [.24, .20, .17, .15, .145, .15, .17, .20, .24], [.51, .555, .585, .60, .61, .60, .585, .555, .51], 7, hump, dent=.003), LEATHER * .80, near, w=.0120, th=.010)
    for m in (1, -1):                                                         # flap, stirrup, the mark
        rim(*Lt.net([m * a_ for a_ in (62, 76, 90, 104)], [.255, .24, .255, .30], [.49, .505, .49, .445], 3, lambda u, w: .060 - .004 * w), LEATHER * .72, near, w=.0095, th=.008)
        s0 = Lt.at(m * 70, .35, .078); s1 = V(s0[0] + m * .040, 1.010, s0[2] + .030); irons.append(s1); z_ = S.sweep(S.curve([s0, (s0 + s1) / 2 + [m * .022, 0, 0], s1], 6), .0150, .007, V(m, .1, 0), S.STRAP); hard(z_[0], z_[1], LEATHER * .74, one(len(z_[0]), spine=.5, chest=.5))
        lp = np.array([s1 + [0, y_, z_] for y_, z_ in ((.012, 0), (-.020, .034), (-.085, .058), (-.112, .050), (-.112, -.050), (-.085, -.058), (-.020, -.034))]); z_ = G.trim(lp, np.tile(V(m, 0, 0), (7, 1)), .0085, .016); hard(z_[0], z_[1], GOLD, one(len(z_[0]), spine=.5, chest=.5))
        o = Lt.at(m * 80, .71, .046); nn = unit(V(m * .97, .20, -.04)); rt = unit(np.cross(V(0, 1., 0), nn)); upv = np.cross(nn, rt); MARK(hard, o + upv * -.060, rt, upv, nn, .070, near, on=Body(*sheets[0]))
    lp = lambda z, lift: np.array([Lt.at(q, (A[2] - z) / (A[2] - B[2]), lift) for q in np.arange(0, 360, 15)])
    q = lp(.105, .014); z_ = G.trim(q, q - q.mean(0), .030, .011); hard(z_[0], z_[1], LEATHER * .80, near(z_[0]))
    ph = np.radians(np.linspace(-96, 96, 17)); pts = []                        # round the breast
    for a in ph:
        y_ = 1.435 - .175 * np.cos(a) ** 2; d = V(np.sin(a), 0, np.cos(a)); o = V(0, y_, .30); h = body.ray(o + d * .9, -d, .9); pts.append(h + d * .014)
    pts = np.array(pts); r = pts - V(0, 0, .30); r[:, 1] = 0; z_ = G.trim(pts, r, .026, .011, closed=False); hard(z_[0], z_[1], LEATHER, near(z_[0]))
    o = pts[8] + [0, 0, .016]; ci = np.array([o + [np.cos(t) * .056, np.sin(t) * .056, 0] for t in np.linspace(0, 2 * np.pi, 13)[:-1]]); z_ = G.tube(np.array([ci - [0, 0, .014], ci, o + (ci - o) * .82 + [0, 0, .010]])); hard(z_[0], z_[1], PLATE, near(z_[0]))
    z_ = G.trim(o + (ci - o) * .92 + [0, 0, .008], np.tile(V(0, 0, 1.), (12, 1)), .0105, .008); hard(z_[0], z_[1], GOLD, near(z_[0])); c1 = np.array([o + [np.cos(t) * .029, np.sin(t) * .029, .010] for t in np.linspace(0, 2 * np.pi, 11)[:-1]]); v_ = np.vstack([c1, o + [0, 0, .026]]); hard(v_, np.array([[i, (i + 1) % 10, 10] for i in range(10)]), GOLD, near(v_))
    # ------------------------------------------------ bridle and the plate on the forehead
    HA, HB = V(0, 2.075, 1.068), V(0, 1.640, 1.410); Lh = G.Limb(body, HA, HB, (0, .62, .79), .3); hd1 = lambda v_: one(len(v_), head=1.)
    for t_, tilt, w in ((.60, .0, .0125), (.10, .10, .0125)):
        q = np.array([Lh.at(a, t_ + tilt * -np.cos(np.radians(a)), .007) for a in np.arange(0, 360, 20)]); z_ = G.trim(q, q - q.mean(0), w, .008); hard(z_[0], z_[1], LEATHER * .78, hd1(z_[0]))
    for m in (1, -1):
        q = np.array([Lh.at(m * a, t_, .007) for a, t_ in ((104, .10), (102, .24), (98, .40), (94, .56), (88, .72), (90, .82))]); r = q - np.array([Lh.mid(t_) for t_ in (.10, .24, .40, .56, .72, .82)]); z_ = G.trim(q, r, .0115, .008, closed=False); hard(z_[0], z_[1], LEATHER * .78, hd1(z_[0]))
        bit = q[-1] + [m * .010, 0, 0]; ci = np.array([bit + [0, np.sin(t) * .024, np.cos(t) * .024] for t in np.linspace(0, 2 * np.pi, 11)[:-1]]); z_ = G.trim(ci, np.tile(V(m, 0, 0), (10, 1)), .0060, .010); hard(z_[0], z_[1], GOLD, hd1(z_[0]))
        bits.append(bit + [m * .008, 0, 0])
    rim(*Lh.net([-36, -19, 0, 19, 36], [.27, .20, .15, .20, .27], [.36, .46, .56, .46, .36], 5, lambda u, w: .010 + .020 * (1 - abs(w)), dent=.004), PLATE, hd1, w=.0085, th=.007)
    o = Lh.at(0, .31, .036); nn = unit(V(0, .70, .72)); rt = V(1., 0, 0); upv = np.cross(nn, rt); MARK(hard, o, rt, upv, nn, .024, hd1, small=True)
    say('dressed', len(D.prims))
    seat = Body(*sheets[1]).ray((0, 3., -.075), (0, -1., 0), 3.); pickle.dump(dict(prims=D.prims, names=names, par=par, head=head, tail=tail, bits=bits, irons=irons, seat=seat), open(out, 'wb')); print('points', sum(len(q['v']) for q in D.prims), 'faces', sum(len(q['f']) for q in D.prims)); return D, names, par, head, tail


def MARK(hard, o, r_, u_, n_, s_, Wf, colour=GOLD, th=.007, no=125, small=False, on=None):
    """horns around a rising sun"""
    P3 = lambda x_, y_, z_=0.: o + r_ * x_ * s_ + u_ * y_ * s_ + n_ * z_
    def go(v_, f_):
        if on is not None:
            h = (v_ - o) @ n_; b = v_ - h[:, None] * n_; q = [on.ray(p_ + n_ * .4, -n_, .8) for p_ in b]; v_ = np.array([(q_ if q_ is not None else b_) + n_ * (h_ + .004) for q_, b_, h_ in zip(q, b, h)])
        hard(v_, f_, colour, Wf(v_), shade=.03, ids=np.full(len(v_), no))
    cir = lambda q_, k_=14: np.array([P3(np.cos(t_) * q_, np.sin(t_) * q_) for t_ in np.linspace(0, 2 * np.pi, k_ + 1)[:-1]])
    if not small:
        for m in (1, -1):
            for pts, w0 in ((((.50, .66), (.92, .98), (1.16, 1.60), (.96, 2.50)), .26), (((1.02, 1.18), (1.38, 1.28), (1.62, 1.86)), .18), (((.86, 1.04), (.66, 1.40), (.40, 1.72)), .15)):
                cv = S.curve([P3(m * x_, y_, .0005) for x_, y_ in pts], 9); z_ = S.sweep(cv, np.linspace(w0, .02, 9) * s_, np.full(9, th), n_, S.STRAP); go(z_[0], z_[1])
        for q_ in range(5):
            t_ = np.radians(-90 + (q_ - 2) * 30); z_ = S.sweep(np.array([P3(np.cos(t_) * 1.02, np.sin(t_) * 1.02), P3(np.cos(t_) * (1.42 + .12 * (q_ == 2)), np.sin(t_) * (1.42 + .12 * (q_ == 2)))]), np.array([.15, .05]) * s_, np.full(2, th), n_, S.STRAP); go(z_[0], z_[1])
    z_ = G.trim(cir(.68), np.tile(n_, (14, 1)), .15 * s_, th * 1.3); go(z_[0], z_[1])
    c1 = cir(.50, 10); v_ = np.vstack([c1, P3(0, 0, th * 1.2 + .10 * s_)]); f_ = np.array([[i_, (i_ + 1) % 10, 10] for i_ in range(10)])
    nn = np.cross(v_[f_[0, 1]] - v_[f_[0, 0]], v_[f_[0, 2]] - v_[f_[0, 0]]); go(v_, f_ if nn @ n_ > 0 else f_[:, ::-1])


def pose(names, turn=1., lift=1.):
    """standing, alive: the neck turned to its left, the left foreleg lifted"""
    from stand import about
    ix = {n: i for i, n in enumerate(names)}; R = np.tile(np.eye(3), (len(names), 1, 1)); X, Y, Z = np.eye(3)
    for n, y, x in (('neck_1', 5, 2), ('neck_2', 12, 5), ('neck_3', 20, 9), ('head', 27, 13)): R[ix[n]] = about(Y, y * turn) @ about(X, x)
    for n, a in (('scapula_l', -6), ('humerus_l', -24), ('radius_l', -58), ('cannon_f_l', 30), ('pastern_f_l', 64), ('hoof_f_l', 78)): R[ix[n]] = about(X, a * lift)
    for n, a in (('scapula_r', 1.5), ('humerus_r', 2), ('radius_r', 3), ('cannon_f_r', 3)): R[ix[n]] = about(X, a * lift)
    for n, a in (('femur_r', 5), ('tibia_r', 7), ('cannon_h_r', 8), ('pastern_h_r', 0)): R[ix[n]] = about(X, a * lift)
    for i, (x, z) in enumerate(((10, 6), (14, 12), (8, 18), (-6, 20))): R[ix[f'tail_{i + 1}']] = about(X, x) @ about(Z, z * .5)
    return R


if __name__ == '__main__':
    D, names, par, head, tail = make()
    R = pose(names); t = np.array([0., 1.])
    bake.write(f'{OUT}/h0.glb', D.prims, names, par, head, [('stand', t, np.stack([R, R]), np.zeros((2, 3)))])
