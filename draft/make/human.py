"""Makes the runner: body, face, hair, clothes, skeleton.  Leaves models/human.pkl; run.py adds the motion and writes the .glb."""
import pickle, sys
import numpy as np
from PIL import Image
import bpy  # brings mathutils
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from scipy.spatial import cKDTree
import mh, meshes as M, planes as P, shapes as S, texture as T, gear as G
from meshes import hexc, mix, step

OUT = '/home/user/film/models'
GAME = '/home/user/Game-and-Game/draft/game/models'
SHAPE = {
    'macrodetails/universal-male-young-maxmuscle-averageweight': .62,
    'macrodetails/universal-male-young-averagemuscle-averageweight': .10,
    'macrodetails/universal-male-young-maxmuscle-minweight': .28,
    'macrodetails/asian-male-young': .50, 'macrodetails/african-male-young': .20, 'macrodetails/caucasian-male-young': .30,
    # the face, cut stronger than life
    'eyebrows/eyebrows-trans-forward': .55, 'eyebrows/eyebrows-angle-down': .30, 'eyebrows/eyebrows-trans-down': .30,
    'chin/chin-width-incr': .15, 'chin/chin-prominent-incr': .40, 'chin/chin-bones-incr': .60, 'chin/chin-height-decr': .45,
    'cheek/l-cheek-bones-incr': .55, 'cheek/r-cheek-bones-incr': .55, 'cheek/l-cheek-volume-decr': .3, 'cheek/r-cheek-volume-decr': .3,
    'nose/nose-scale-depth-incr': .35, 'nose/nose-hump-incr': .15, 'nose/nose-width3-decr': .35, 'nose/nose-base-down': .30, 'nose/nose-point-width-decr': .2,
    'eyes/l-eye-scale-incr': .60, 'eyes/r-eye-scale-incr': .60, 'eyes/l-eye-height2-decr': .75, 'eyes/r-eye-height2-decr': .75, 'eyes/l-eye-height1-decr': .3, 'eyes/r-eye-height1-decr': .3,
    'mouth/mouth-trans-up': .55, 'mouth/mouth-scale-horiz-decr': .25, 'mouth/mouth-upperlip-volume-incr': .3,
    'head/head-age-decr': .45, 'neck/neck-scale-horiz-incr': .45, 'neck/neck-scale-depth-incr': .35,
}
# bone: (longer, thicker)
BUILD = {
    'thigh': (1.075, 1.09), 'calf': (1.085, 1.11), 'foot': (1.10, 1.16), 'ball': (1.10, 1.15),
    'clavicle': (1.15, 1.10), 'upperarm': (1.03, 1.20), 'lowerarm': (1.03, 1.24), 'hand': (1.18, 1.22),
    'spine_01': (0.98, 0.97), 'spine_02': (1.0, 1.02), 'spine_03': (1.03, 1.12), 'neck_01': (0.94, 1.14), 'head': (.98, .98),
    'pelvis': (1.0, 1.0), 'thumb': (1.13, 1.20), 'index': (1.1, 1.22), 'middle': (1.1, 1.22), 'ring': (1.1, 1.22), 'pinky': (1.1, 1.22),
}
SKIN, HAIR, HIDE, BONE, RED, LINEN = (hexc(x) for x in ('#d79868', '#6b4534', '#5a5560', '#e6d3a6', '#d0402f', '#dcc9a0'))
MAN = bool(__import__('os').environ.get('MAN'))        # only head and shoulders, as the man under the helmet: fair, short brown hair, blue eyes, stubble
if MAN: SKIN, HAIR = hexc('#f3c59c'), hexc('#7a5236')
GOLD, LEATHER, PLATE, SOLE, SLATE = (hexc(x) for x in ('#e0ae52', '#8f5a35', '#8ea6c0', '#4b332b', '#54708f'))
# second pass over the dressed figure: nine heads tall, broad, small head.  bone: (longer, thicker)
NINE = {
    'thigh': (1.075, 1.04), 'calf': (1.085, 1.07), 'foot': (1.0, 1.06), 'ball': (1.0, 1.06),
    'clavicle': (1.16, 1.12), 'upperarm': (1.03, 1.12), 'lowerarm': (1.04, 1.12), 'hand': (1.04, 1.10),
    'thumb': (1.04, 1.12), 'index': (1.02, 1.12), 'middle': (1.02, 1.12), 'ring': (1.02, 1.12), 'pinky': (1.02, 1.12),
    'spine_01': (1.05, .98), 'spine_02': (1.07, 1.02), 'spine_03': (1.08, 1.13), 'neck_01': (.92, 1.04), 'pelvis': (1.02, 1.02),
}


def rebuild(v, names, par, head, tail, W):
    """longer legs, broader shoulders, bigger hands: scales every bone and lets the skin follow"""
    nh, L = head.copy(), {}
    out = np.zeros_like(v)
    for i, n in enumerate(names):
        key = next((k for k in sorted(BUILD, key=len, reverse=True) if n.startswith(k)), None)
        a, b = BUILD.get(key, (1, 1))
        ax = tail[i] - head[i]; ax /= np.linalg.norm(ax)
        s = b * np.eye(3) + (a - b) * np.outer(ax, ax)
        L[i] = s
        if par[i] >= 0:
            nh[i] = nh[par[i]] + L[par[i]] @ (head[i] - head[par[i]])
        out += W[:, i:i + 1] * (nh[i] + (v - head[i]) @ s.T)
    nt = np.array([nh[i] + L[i] @ (tail[i] - head[i]) for i in range(len(names))])
    return out, nh, nt


def make():
    v, faces, vt, ft = mh.base(True)
    v = mh.shape(v, SHAPE) * .1
    names, par, head, tail = mh.rig(v)
    W = mh.weights(names, len(v))
    bare = np.where(W.sum(1) < .5)[0]             # eyes and joint marks carry no weights: they take the nearest skin's
    W[bare] = W[cKDTree(v[:13380]).query(v[bare])[1]]
    v, head, tail = rebuild(v, names, par, head, tail, W)
    low = v[:13380, 1].min(); v[:, 1] -= low; head[:, 1] -= low; tail[:, 1] -= low
    return v, faces, vt, ft, names, par, head, tail, W


class Body:
    """the carved body, to shoot rays at"""
    def __init__(self, v, f):
        self.v, self.f = v, f
        self.t = BVHTree.FromPolygons([Vector(p) for p in v], [tuple(int(i) for i in q) for q in f])

    def ray(self, o, d, far=3.):
        h = self.t.ray_cast(Vector(o), Vector(d), far)
        return None if h[0] is None else np.array(h[0])

    def near(self, p):
        h = self.t.find_nearest(Vector(p)); return np.array(h[0]), np.array(h[1])


def weigh(tree, W, v, k=4):
    d, i = tree.query(v, k=k); w = 1 / (d + .004) ** 2; w /= w.sum(1, keepdims=True)
    return (W[i] * w[..., None]).sum(1)


def main():
    v, faces, vt, ft, names, par, head, tail, W = make()
    g = mh.groups(); ix = {n: i for i, n in enumerate(names)}
    b, f = v[:13380].copy(), M.tri(faces['body']); fuv = M.tri(ft['body'])
    WB = W[:13380]
    part = lambda *ks: WB[:, [i for i, n in enumerate(names) if any(n.startswith(k) for k in ks)]].sum(1)
    H, ext = part('head'), part('hand', 'thumb', 'index', 'middle', 'ring', 'pinky', 'foot', 'ball')
    # muscles stand out more than life: what is left after smoothing is added again
    soft = P.smooth(b, f, 14, .5)
    b += (b - soft) * (.75 * (1 - np.maximum(H, ext)) + .18 * H)[:, None]
    curv = ((b - P.smooth(b, f, 6, .5)) * M.normals(b, f)).sum(1)
    size = .080 - .050 * np.maximum(H, ext)
    ec0 = v[g['helper-l-eye']].mean(0)
    fine = H * step(.070, .030, np.hypot(b[:, 0] * .8, b[:, 1] - (ec0[1] - .035))) * (b[:, 2] > .10)      # around nose, mouth and eyes the cut is lighter
    c, lab = P.carve(b, f, 560, .85 - .42 * H - .35 * ext - .22 * fine, size=size[f].mean(1), spread=1.2, soften=1)
    c = P.smooth(c, f, 2, .4, keep=1 - .75 * H)
    # normals lean towards the plane a place belongs to: flat faces with soft edges
    fn = np.cross(c[f[:, 1]] - c[f[:, 0]], c[f[:, 2]] - c[f[:, 0]])
    k = lab.max() + 1; pn = np.zeros((k, 3)); np.add.at(pn, lab, fn); pn /= np.maximum(np.linalg.norm(pn, axis=1, keepdims=True), 1e-12)
    vn = np.zeros_like(c); vc = np.zeros(len(c)); rng = np.random.default_rng(5); tint = rng.normal(size=k)
    vt_ = np.zeros(len(c))
    for q in range(3):
        np.add.at(vn, f[:, q], pn[lab]); np.add.at(vc, f[:, q], 1); np.add.at(vt_, f[:, q], tint[lab])
    flatn = vn / np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-9)
    sn = M.normals(c, f); n = sn * (1 - .55 * (1 - .5 * H))[:, None] + flatn * (.55 * (1 - .5 * H))[:, None]; n /= np.linalg.norm(n, axis=1, keepdims=True)
    body = Body(c, f)
    openb = M.openness(c, sn, f, 40, .35)
    tree = cKDTree(c)
    ec = v[g['helper-l-eye']].mean(0); er = (v[g['helper-l-eye']][:, 0].max() - v[g['helper-l-eye']][:, 0].min()) / 2
    print('eye', ec, er)

    # ---------------------------------------------------------------- skin
    size_t = 2048
    A = np.c_[c, sn, openb, curv, H, ext, part('foot', 'ball'), part('hand', 'thumb', 'index', 'middle', 'ring', 'pinky')]
    img, hit, who = T.spread(vt, fuv, A, f, size_t)
    p, nn = img[hit][:, :3].astype(float), img[hit][:, 3:6].astype(float)
    op, cu, hd, ex, ft_, hn = img[hit][:, 6:12].T.astype(float)
    col = np.tile(SKIN, (len(p), 1))
    LINE = hexc('#4a2622')
    wob = S.noise(p, .020, 41) * .5 + S.noise(p, .007, 42) * .3
    col = mix(col, hexc('#fad9b6' if MAN else '#e6ae80'), step(.0016, .0022, cu + wob * .0005) * (1 - hd) * .45)          # ridges, one flat tone lighter
    col = mix(col, hexc('#dba27a' if MAN else '#c07a54'), step(-.0024, -.0031, cu + wob * .0006) * (1 - .6 * hd) * .55)   # hollows, one flat tone darker
    sx = np.c_[np.abs(p[:, 0]), p[:, 1], np.zeros(len(p))]
    def scratch(where, strokes, a_=.90):
        """muscles, drawn the way a pen would: few strokes, thick where the form is deepest"""
        nonlocal col
        for pts, w0, w1 in strokes:
            xs_, ys_ = [q_[0] for q_ in pts], [q_[1] for q_ in pts]; k_ = np.where(where & (sx[:, 0] > min(xs_) - .02) & (sx[:, 0] < max(xs_) + .02) & (sx[:, 1] > min(ys_) - .02) & (sx[:, 1] < max(ys_) + .02))[0]
            col[k_] = mix(col[k_], LINE, step(.0008, -.0004, S.stroke(sx[k_], [(x_, y_, 0) for x_, y_ in pts], w0, w1) + wob[k_] * .0010) * a_)
    trunk = (hd < .25) & (ex < .1) & (np.abs(p[:, 0]) < .20)
    scratch(trunk & (nn[:, 2] > .05), [
        ([(0, 1.428), (.001, 1.37), (.0005, 1.318)], .0014, .0026), ([(.012, 1.312), (.050, 1.300), (.100, 1.288), (.150, 1.302), (.178, 1.338)], .0012, .0034),      # breastbone, breast
        ([(.012, 1.459), (.060, 1.463), (.118, 1.478)], .0030, .0008), ([(.014, 1.474), (.030, 1.510), (.050, 1.552)], .0026, .0006),                                  # collarbone, neck
        ([(.150, 1.450), (.160, 1.410), (.172, 1.365)], .0008, .0024), ([(0, 1.285), (0, 1.20), (0, 1.128)], .0008, .0022), ([(.0005, 1.112), (.0008, 1.098)], .0036, .0020),
        ([(.012, 1.232), (.040, 1.226), (.066, 1.232)], .0018, .0005), ([(.012, 1.182), (.040, 1.176), (.068, 1.184)], .0020, .0005), ([(.014, 1.133), (.044, 1.128)], .0014, .0004),
        ([(.080, 1.262), (.086, 1.200), (.078, 1.130)], .0010, .0020), ([(.166, 1.292), (.146, 1.272), (.140, 1.262)], .0022, .0004), ([(.158, 1.262), (.138, 1.244), (.132, 1.232)], .0020, .0004),
        ([(.146, 1.232), (.128, 1.216), (.122, 1.206)], .0018, .0004), ([(.142, 1.120), (.112, 1.088), (.088, 1.062)], .0008, .0026)])
    scratch(trunk & (nn[:, 2] < -.05), [
        ([(0, 1.505), (.0008, 1.36), (.0005, 1.22), (0, 1.10)], .0016, .0030), ([(.052, 1.432), (.066, 1.372), (.104, 1.338), (.150, 1.352)], .0008, .0030),              # spine, shoulder blade
        ([(.166, 1.300), (.128, 1.232), (.078, 1.165), (.040, 1.120)], .0026, .0006), ([(.024, 1.300), (.036, 1.360), (.040, 1.420)], .0006, .0020), ([(.046, 1.098), (.062, 1.086)], .0024, .0004)])
    for sd in 'lr':                                                                                # upper arm: between the two muscles; forearm
        a_, e = head[ix['upperarm_' + sd]], tail[ix['upperarm_' + sd]]; ax_ = (e - a_) / np.linalg.norm(e - a_); q_ = p - a_; u_ = q_ @ ax_; zf = np.array([0, 0, 1.]) - ax_[2] * ax_; zf /= np.linalg.norm(zf); of = np.cross(ax_, zf) * (1 if sd == 'l' else -1)
        ph_ = np.arctan2(q_ @ of, q_ @ zf); on = (part_arm := (np.linalg.norm(q_ - u_[:, None] * ax_, axis=1) < .095) & (hd < .2) & (u_ > .0) & (u_ < .27) & (np.abs(p[:, 0]) > .17)); qa_ = np.c_[u_, ph_ * .050, np.zeros(len(p))]
        for pts, w0, w1 in ((((.120, .055), (.170, .046), (.225, .052)), .0006, .0026), (((.110, -.060), (.165, -.052), (.215, -.060)), .0006, .0026), (((.228, -.010), (.236, .012)), .0022, .0006)):
            k_ = np.where(on)[0]; col[k_] = mix(col[k_], LINE, step(.0008, -.0004, S.stroke(qa_[k_], [(x_, y_, 0) for x_, y_ in pts], w0, w1) + wob[k_] * .0010) * .88)
    for j, r, a in (('lowerarm_l', .055, .5), ('lowerarm_r', .055, .5), ('calf_l', .075, .45), ('calf_r', .075, .45)):
        col = mix(col, hexc('#c06a4c'), step(r, r * .5, np.linalg.norm(p - head[ix[j]], axis=1) - .02) * a * .7)
    col = mix(col, hexc('#bd6a4e'), hn * .20 + ft_ * .28)
    col *= (1 + S.noise(p * [1, .5, 1], .045, 1) * .020 + tint[lab[who[hit]]] * .030 * (1 - .6 * hd))[:, None]
    # face
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    face = (hd > .6) & (z > .06) & (nn[:, 2] > .12)
    ey = ec[1]
    def put(mask, colour, a):
        nonlocal col
        col = mix(col, hexc(colour) if isinstance(colour, str) else colour, np.where(face, mask, 0) * a)
    q2 = np.c_[x, y, np.zeros(len(x))]
    put(step(.030, .026, np.hypot((x - .047) * .8, (y - (ey - .034))) + wob * .004), '#cd7551', .38)          # cheeks
    put(step(.017, .014, np.hypot(x, y - (ey - .043)) + wob * .003), '#c96f4e', .40)                            # nose tip
    put(step(.0235, .0205, np.hypot((x - .030) * .72, (y - ey - .004)) + wob * .003), '#a8603f', .62)           # eye hollows, one flat tone
    tu, tl = v[g['helper-upper-teeth']], v[g['helper-lower-teeth']]; mouth = (tu[:, 1].min() + tl[:, 1].max()) / 2; print('mouth', mouth, 'eye', ey)
    at = lambda *pts: [(a_, ey + b_, 0) for a_, b_ in pts]
    fk = np.where(face)[0]
    def on_face(pts, w0, w1): r_ = np.ones(len(x)); r_[fk] = S.stroke(q2[fk], at(*pts), w0, w1); return r_
    ahead = step(.36, .46, nn[:, 2])
    def pen(pts, w0, w1, a_=.92, colour=LINE): put(ahead * step(.0007, -.0004, on_face(pts, w0, w1) + wob * .0006), colour, a_)
    jaw = step(-.058, -.064, y - ey - np.clip(x - .02, 0, 1) * .55 + wob * .006) * step(.0022, .0034, np.abs(y - mouth) - .0025 + np.clip(x - .020, 0, 1))
    put(jaw * step(.082, .070, x), '#c99b7c' if MAN else '#a9704f', .50 if MAN else .42)
    if MAN: put(jaw * step(.082, .070, x) * (S.noise(p * [1, .55, 1], .0015, 3) > .36), '#6b4a3a', .38)                                                              # shade of a beard, flat
    lip = np.hypot(x / .0235, (y - mouth) / np.where(y > mouth, .0062, .0088)) - 1
    put(step(.10, -.06, lip), '#c98a70' if MAN else '#b65a43', .55 if MAN else .72)
    my = mouth - ey
    pen([(0, my + .0004), (.010, my - .0002), (.019, my + .0004), (.0258, my - .0006)], .0012, .0014, .96, '#3a1c1c')
    pen([(0, my - .0150), (.0105, my - .0140)], .0016, .0003, .75)
    pen([(.0040, -.0525), (.0098, -.0508)], .0021, .0013, .95); pen([(.0140, -.0490), (.0172, -.0435), (.0150, -.0380)], .0004, .0010, .85)      # nostril and wing of the nose
    pen([(.0205, -.0400), (.0275, -.0510)], .0008, .0002, .40)                                                   # fold beside the mouth
    pen([(.0085, .0100), (.0070, -.0060)], .0009, .0002, .60)                                                    # root of the nose
    brow = on_face([(.0128, .0115), (.026, .0172), (.045, .0255), (.0635, .0180)], .0068, .0020) if MAN else on_face([(.0100, .0140), (.024, .0200), (.044, .0275), (.0630, .0195)], .0062, .0016)
    put(ahead * step(.0009, -.0005, brow + S.noise(p * [1, 3, 1], .006, 4) * .0008), '#3a231d', .98)
    eye = np.linalg.norm(np.c_[x, y, z] - ec, axis=1) - er
    put(step(.0062, .0052, eye) * step(-.0035, -.0015, y - ey - (x - .029) * .10), '#2a1716', .97)               # the upper lid, thick as a brush
    put(step(.0034, .0026, eye) * step(.0015, -.0015, y - ey), '#5e2e29', .85)
    pen([(.0410, .0012), (.0500, .0028)], .0021, .0004, .95, '#2a1716')                                          # its outer corner
    # shaved shade under the hair
    ctr = np.array([0, ey + .028, .055]); d = p - ctr; az = np.degrees(np.arctan2(np.abs(d[:, 0]), d[:, 2]))
    line = np.interp(az, [0, 25, 48, 62, 78, 92, 112, 135, 180], [.070, .073, .062, .035, .030, .030, -.012, -.058, -.082]) + ey
    scalp = step(-.004, .004, y - line) * (hd > .5) * step(.6, .8, hd)
    scalp = np.where(np.abs(p[:, 0]) > .083, 0, scalp)
    col = mix(col, HAIR * 1.25, scalp * .97)
    # the mark on the back: horns around a rising sun, in white clay; bands on the arms, a stripe on the face
    clay = hexc('#efe3cc')
    back = (nn[:, 2] < -.05) & (hd < .3) & (ex < .2)
    yc = 1.325; bk = np.where(back)[0]; pb, yb = p[bk], y[bk]; qb = np.c_[pb[:, 0], pb[:, 1], np.zeros(len(pb))]
    marks = [np.abs(np.hypot(pb[:, 0], yb - yc) - .050) - .0085, np.hypot(pb[:, 0], yb - yc) - .020]
    qa = np.c_[np.abs(pb[:, 0]), pb[:, 1], np.zeros(len(pb))]
    marks += [S.stroke(qa, [(.030, yc + .068, 0), (.072, yc + .090, 0), (.108, yc + .128, 0), (.118, yc + .176, 0)], .0085, .003),
              S.stroke(qa, [(.068, yc + .088, 0), (.066, yc + .118, 0), (.052, yc + .150, 0)], .006, .002),
              S.stroke(qa, [(.098, yc + .114, 0), (.128, yc + .118, 0), (.156, yc + .140, 0)], .006, .002)]
    for i in range(5):
        a = np.radians(-90 + (i - 2) * 24); marks.append(S.stroke(qb, [(np.cos(a) * .070, yc + np.sin(a) * .070, 0), (np.cos(a) * (.098 + .012 * (i == 2)), yc + np.sin(a) * (.098 + .012 * (i == 2)), 0)], .0055, .003, 6))
    m = np.min(marks, 0) + S.noise(pb * [1, 2.2, 1], .010, 7) * .0022
    col[bk] = mix(col[bk], clay, step(.0006, -.0006, m) * .92)
    for s in 'lr':
        a, e = head[ix['upperarm_' + s]], tail[ix['upperarm_' + s]]
        dd, t = S.seg_dist(p, a, e)
        armw = (dd < .085) & (hd < .2)
        for t0, w in ((.50, .030), (.585, .017), (.65, .010)):
            band = np.abs(t - t0) - w / 2 + S.noise(p, .012, 11) * .006
            col = np.where(armw[:, None], mix(col, clay, step(.004, -.004, band) * .9), col)
    st = np.abs(y - (ey - .0225 - x * .12)) - .0046 + S.noise(p, .008, 12) * .0012
    if not MAN: put(step(.0005, -.0005, st) * step(.060, .057, x), clay, .95)
    # nails
    im = np.zeros((size_t, size_t, 3)); im[hit] = np.clip(col, 0, 1); im = T.bleed(im, hit)
    Image.fromarray((im * 255 + .5).astype('u1')).save(f'{GAME}/{"man" if MAN else "runner"}_skin.png')

    prims = []                  # each: name, v, f, n, c, W, uv
    # the texture has seams: corners with another place in the texture become their own points
    key = f.reshape(-1).astype(np.int64) * 100000 + fuv.reshape(-1)
    uq, inv = np.unique(key, return_inverse=True); vi, ti = uq // 100000, uq % 100000
    bf = inv.reshape(-1, 3)
    bodyprim = dict(name='man_skin' if MAN else 'runner_skin', id=1, kind=0, v=c[vi], f=bf, n=n[vi], c=np.c_[np.ones((len(vi), 3)), np.clip(openb[vi] * (.45 if MAN else .85) + (.62 if MAN else .2), 0, 1)], W=WB[vi], uv=np.c_[vt[ti][:, 0], 1 - vt[ti][:, 1]])

    count = [2]
    def solid(name, v_, f_, colour, W_, crease=38, spots=None, dark=.30, op_far=.12, shade=.05, kind=0, ids=None):
        """a cut piece with vertex paint.  ids: numbers of its own for every lock or plate in it, otherwise it gets one number"""
        colour = np.broadcast_to(colour, v_.shape) if spots is None else spots
        w4 = W_
        if ids is None:
            count[0] += 1; ids = np.full(len(v_), 64 + count[0] % 60 if kind == 1 else 10 + count[0] % 30)
        vv, ff, nn_, cc, ww, ii = M.creased(v_, f_, crease, np.asarray(colour, float), w4, np.asarray(ids))
        o = np.ones(len(vv)) if kind == 1 else M.openness(vv, nn_, ff, 16, op_far, shell=(np.vstack([c, vv]), np.vstack([f, ff + len(c)])))
        fc = vv[ff].mean(1); r = S.noise(fc, .03, 21) * shade
        t = np.zeros(len(vv)); kk = np.zeros(len(vv))
        for q in range(3): np.add.at(t, ff[:, q], r); np.add.at(kk, ff[:, q], 1)
        cc = cc * (1 + t / np.maximum(kk, 1))[:, None]
        cc = mix(cc, cc * [.62, .50, .60], (1 - o) * dark / .3 * .8)
        cc = mix(cc, np.minimum(cc * 1.18 + .02, 1), np.clip(nn_[:, 1], 0, 1) * .35)
        prims.append(dict(name=name, v=vv, f=ff, n=nn_, c=np.c_[np.clip(cc, 0, 1), np.clip(o * .8 + .25, 0, 1)], W=ww, id=ii, kind=kind))

    nb = len(names)
    extra, epar, ehead = [], [], []
    def bone(name, parent, at):
        extra.append(name); epar.append(names.index(parent) if parent in names else nb + extra.index(parent)); ehead.append(np.asarray(at, float))
        return nb + len(extra) - 1
    pad = lambda w: np.c_[w, np.zeros((len(w), 40))]        # room for the extra bones

    # ---------------------------------------------------------------- eyes
    for s in (1, -1):
        e = ec * [s, 1, 1]; u, w = np.meshgrid(np.linspace(0, np.pi, 26), np.linspace(0, 2 * np.pi, 37)[:-1], indexing='ij')
        d = np.stack([np.sin(u) * np.cos(w), np.sin(u) * np.sin(w), np.cos(u)], -1).reshape(-1, 3)
        r, cnum = 26, 36; ff = []
        for i in range(r - 1):
            for j in range(cnum):
                a, b_ = i * cnum + j, i * cnum + (j + 1) % cnum; ff += [[a, a + cnum, b_], [b_, a + cnum, b_ + cnum]]
        a = np.degrees(np.arccos(np.clip(d[:, 2], -1, 1)))
        cc = np.tile(hexc('#e9dfd6'), (len(d), 1)); cc = mix(cc, hexc('#a98d92'), step(.15, .75, d[:, 1]) * .8)
        cc = mix(cc, hexc('#2c1a1c'), step(43, 41, a)); cc = mix(cc, hexc('#41698a' if MAN else '#8a5227'), step(37, 35, a)); cc = mix(cc, hexc('#86b4d2' if MAN else '#c98a3e'), step(36, 30, a) * step(.05, -.5, d[:, 1]) * .9)
        cc = mix(cc, hexc('#1a1013'), step(21, 19, a))
        gl = np.degrees(np.arccos(np.clip(d @ (np.array([-.24, .26, 1]) / np.linalg.norm([-.24, .26, 1])), -1, 1))); cc = mix(cc, np.ones(3), step(10, 8.5, gl))
        ww = np.zeros((len(d), nb)); ww[:, ix['head']] = 1
        prims.append(dict(name='eye', id=1, kind=0, v=e + d * er * .985, f=np.array(ff), n=d, c=np.c_[cc, np.full(len(d), .85)], W=pad(ww)))

    # ---------------------------------------------------------------- hair
    centre = ctr
    def skull(d, lift=0.):
        d = np.asarray(d, float); d = d / np.linalg.norm(d)
        h = body.ray(centre + d * .4, -d, .42)
        return (centre + d * .08 if h is None else h) + d * lift
    hw = np.zeros((1, nb)); hw[0, ix['head']] = 1
    unit_ = lambda a_: a_ / np.linalg.norm(a_)
    knot = skull((0, .42, -1), .012)
    def slerp(a, b_, t):
        a, b_ = a / np.linalg.norm(a), b_ / np.linalg.norm(b_); o = np.arccos(np.clip(a @ b_, -1, 1))
        return (np.sin((1 - t) * o) * a + np.sin(t * o) * b_) / max(np.sin(o), 1e-6)
    # a cap follows the skull under the locks
    capf = []
    dv = c - centre; caz = np.degrees(np.arctan2(np.abs(dv[:, 0]), dv[:, 2]))
    cl = np.interp(caz, [0, 25, 48, 62, 78, 92, 112, 135, 180], [.070, .073, .062, .035, .030, .030, -.012, -.058, -.082]) + ey
    inside = c[:, 1] - cl; sel = (inside[f] > -.004).all(1) & (H[f] > .5).all(1) & (np.abs(c[f][:, :, 0]) < .088).all(1)
    cv, cf, cw, ci, _ = M.compact(c, f[sel], WB, inside)
    cv = cv + M.normals(cv, cf) * (step(-.004, .020, ci) * .0085 + .0008)[:, None]
    solid('hair', cv, cf, HAIR, pad(cw), 30, dark=.2, kind=2)
    if MAN:                                                                    # short and unruly: rows of locks from the nape up to the crown, tips standing off
        rr, locks = np.random.default_rng(5), []; cr = unit_(np.array([.16, 1., -.40])); e1 = unit_(np.array([0, 0, 1.]) - cr[2] * cr); e2 = np.cross(cr, e1)
        at = lambda th, a: np.cos(th) * cr + np.sin(th) * (np.cos(a) * e1 + np.sin(a) * e2); low = lambda q_: np.interp(np.degrees(np.arctan2(abs(q_[0] - centre[0]), q_[2] - centre[2])), [0, 25, 48, 62, 78, 92, 112, 135, 180], [.070, .073, .062, .035, .010, .004, -.012, -.050, -.070]) + ey
        near_ = lambda d, l: centre + (lambda e: e * min(np.linalg.norm(e), .112) / np.linalg.norm(e))(skull(d) - centre) + d / np.linalg.norm(d) * l
        ends = lambda q_: np.interp(np.degrees(np.arctan2(abs(q_[0] - centre[0]), q_[2] - centre[2])), [0, 40, 58, 76, 92, 112, 135, 180], [.036, .034, .020, .012, .006, .000, -.030, -.046]) + ey
        for row, (th, n_, le, wd_, LI) in enumerate(((104, 24, .030, .0105, .003), (90, 24, .040, .0115, .005), (74, 23, .052, .0125, .008), (58, 21, .066, .0135, .0115), (42, 17, .080, .0145, .015), (26, 12, .088, .0150, .018), (10, 7, .078, .0155, .020))):
            for k_ in range(n_):
                a = 2 * np.pi * (k_ + .5 * (row % 2) + rr.uniform(-.3, .3)) / n_; t0 = np.radians(th + rr.uniform(-6, 6)); d0 = at(t0, a); li = LI * (1 - .55 * abs(np.sin(a)) ** 2); p0 = near_(d0, li * .6); fr_ = max(0, np.cos(a)); low_ = ends(p0) + rr.uniform(-.018, .013)
                if p0[1] < low_ + .006: continue
                L_ = le * rr.uniform(.85, 1.3) * (1 + .30 * fr_ ** 3) / .098; tw = rr.uniform(-.30, .30) + .42 * fr_; sp = rr.uniform(.000, .021) * (1 - .35 * fr_) * (1.2 if row > 3 else .35) * (1 - .4 * abs(np.sin(a)))
                while L_ > .12 and near_(at(t0 + L_, a + tw), li * .8)[1] < low_: L_ *= .88
                pts = S.curve([p0, near_(at(t0 + L_ * .35, a + tw * .2), li * 1.15), near_(at(t0 + L_ * .70, a + tw * .55), li * 1.12 + sp * .2), near_(at(t0 + L_, a + tw), li * .92 + sp)], 9); u = pts - centre; u /= np.linalg.norm(u, axis=1, keepdims=True); x_ = np.linspace(0, 1, 9)
                q = S.sweep(pts, np.interp(x_, [0, .3, .65, .88, 1], [.55, 1.0, .82, .36, .01]) * wd_ * rr.uniform(.8, 1.25), np.interp(x_, [0, .4, 1], [.6, 1, .1]) * .0060, u); locks.append(dict(v=q[0], f=q[1], t=q[2] * rr.uniform(.8, 1.15), i=np.full(len(q[0]), 41 + (row > 4))))
        L = S.join(locks); solid('hair', L['v'], L['f'], None, pad(np.repeat(hw, len(L['v']), 0)), 40, spots=mix(mix(np.tile(HAIR, (len(L['v']), 1)), hexc('#ae825a'), np.exp(-((L['t'] - .50) / .15) ** 2) * .70), hexc('#4e321f'), np.maximum(step(.25, .0, L['t']) * .60, step(.84, 1.06, L['t']) * .30)), dark=.24, kind=2, ids=L['i'])
        prims.insert(0, bodyprim); P_ = [{**q_, 'W': q_['W'][:, :nb]} for q_ in prims]; pickle.dump(dict(prims=P_, names=names, par=list(par), head=head, tail=tail), open(f'{OUT}/man.pkl', 'wb')); print('man', centre, ey, len(locks)); return
    locks = []
    rr = np.random.default_rng(12)
    kn = (knot - centre) / np.linalg.norm(knot - centre); k1 = np.array([0, 0, 1.]) - kn[2] * kn; k1 /= np.linalg.norm(k1); k2 = np.cross(kn, k1)
    edge_at = lambda q_: np.interp(np.degrees(np.arctan2(abs(q_[0] - centre[0]), q_[2] - centre[2])), [0, 25, 48, 62, 78, 92, 112, 135, 180], [.070, .073, .062, .035, .030, .030, -.012, -.058, -.082]) + ey
    def comb(a):
        """from the knot over the skull to the hairline: 12 places"""
        th_, rr_, ok = np.linspace(.17, 2.9, 90), [], 0
        for t_ in th_:
            d_ = np.cos(t_) * kn + np.sin(t_) * (np.cos(a) * k1 + np.sin(a) * k2); q_ = skull(d_); r_ = np.linalg.norm(q_ - centre)
            rr_.append(min(r_, rr_[-1] + .0035) if rr_ else r_)
            if centre[1] + d_[1] * rr_[-1] < edge_at(centre + d_ * rr_[-1]): break
        t_ = np.linspace(th_[0], th_[len(rr_) - 1], 12); return np.array([(np.cos(x_) * kn + np.sin(x_) * (np.cos(a) * k1 + np.sin(a) * k2)) for x_ in t_]), np.interp(t_, th_[:len(rr_)], rr_)
    ks = 15; cuts = np.linspace(0, 2 * np.pi, ks + 1)[:-1] + .17 + rr.uniform(-.10, .10, ks); cuts = np.r_[cuts, cuts[0] + 2 * np.pi]; ts = np.linspace(0, 1, 12)
    base_ = np.interp(ts, [0, .14, .45, .78, .93, 1], [.011, .015, .0175, .0205, .0175, -.002])
    for k_ in range(ks):
        a0, a1 = cuts[k_], cuts[k_ + 1]; fr_ = max(0, np.cos((a0 + a1) / 2)); am = rr.uniform(.92, 1.12); G_ = np.zeros((12, 7, 3))
        for j, x_ in enumerate(np.linspace(-1, 1, 7)):
            D_, r_ = comb(a0 + (a1 - a0) * (x_ + 1) / 2 + .10 * np.sin(k_ * 2.1) * 0); sl = x_ * (1 if k_ % 2 else -1); li = base_ * ((1 - .26 * x_ * x_ + .22 * sl * (1 - abs(x_))) if abs(x_) < 1 else .66) * am + fr_ * .016 * np.sin(np.pi * np.clip(ts * .92 + .04, 0, 1)) ** .6 * (1 - .10 * x_ * x_)
            li[-1] = -.002; G_[:, j] = centre + D_ * (r_ + li)[:, None]
        ff = []
        for i in range(11):
            for j in range(6): q0, q1 = i * 7 + j, i * 7 + j + 1; ff += [[q0, q1, q1 + 7], [q0, q1 + 7, q0 + 7]]
        v_, f_ = G.outward(G_.reshape(-1, 3), np.array(ff), np.tile(centre, (84, 1))); locks.append(dict(v=v_, f=f_, t=np.repeat(ts, 7) * .95, i=np.full(84, 40 + k_)))
    for a, le, sw, wd_ in ((13, .098, .036, 1.15), (24, .066, .032, .9), (-22, .060, -.026, .85), (74, .112, .010, 1.0), (-76, .108, -.010, 1.0)):      # loose ones
        r = np.radians(a); h0 = np.array([np.sin(r) * .092, (.049 if abs(a) < 40 else .033), np.cos(r) * .092]); p0 = skull(h0, .006); d0 = unit_(p0 - centre)
        q_ = [skull(h0 + [0, .030, -.012], .010), p0 + d0 * .013, p0 + d0 * .017 + [sw * .55, -le * .45, .004], p0 + d0 * (.008 if abs(a) < 40 else .010) + [sw, -le, 0]]
        pts = S.curve(q_, 8); u = pts - centre; u /= np.linalg.norm(u, axis=1, keepdims=True)
        w = np.interp(np.linspace(0, 1, 8), [0, .3, .7, 1], [.6, 1.0, .75, .04]) * .0125 * wd_; q = S.sweep(pts, w, np.interp(np.linspace(0, 1, 8), [0, .4, 1], [.5, 1, .1]) * .0065, u)
        locks.append(dict(v=q[0], f=q[1], t=q[2] * .8, i=np.full(len(q[0]), 40 + len(locks) % 23)))
    L = S.join(locks); shine = np.exp(-((L['t'] - .66) / .13) ** 2)
    solid('hair', L['v'], L['f'], None, pad(np.repeat(hw, len(L['v']), 0)), 40, spots=mix(np.tile(HAIR, (len(L['v']), 1)), hexc('#97674a'), shine * .75), dark=.24, kind=2, ids=L['i'])
    # cord and tail
    kd = (knot - centre) / np.linalg.norm(knot - centre)
    ring = []
    for q in range(3):
        an = np.linspace(0, 2 * np.pi, 13); s1 = np.cross(kd, [1, 0, 0]); s1 /= np.linalg.norm(s1); s0 = np.array([1., 0, 0])
        o = knot + kd * (.004 + q * .0085); pt = o + (np.cos(an)[:, None] * s0 + np.sin(an)[:, None] * s1) * (.0195 - .0012 * abs(q - 1))
        z_ = S.sweep(pt, .0050, .0052, (pt - o)); ring.append(dict(v=z_[0], f=z_[1]))
    R_ = S.join(ring); solid('cloth', R_['v'], R_['f'], RED, pad(np.repeat(hw, len(R_['v']), 0)), 40)
    root = knot + kd * .026
    chain = [root, root + [0, -.035, -.075], root + [0, -.130, -.105], root + [0, -.235, -.100], root + [0, -.330, -.080]]
    hb = [bone('hair_1', 'head', chain[0])]
    for i in range(1, 4): hb.append(bone(f'hair_{i + 1}', f'hair_{i}', chain[i]))
    tails = []
    for i, (ox, oz, le, wd) in enumerate([(0, 0, 1., 1.15), (.018, .004, .93, 1.), (-.018, .004, .96, 1.), (.010, .016, .80, .9), (-.010, .017, .84, .9), (.026, .012, .72, .75), (-.027, .012, .69, .75), (0, -.012, .88, .95)]):
        base = S.curve(chain, 40); m_ = int(39 * le); t = np.linspace(0, 1, 9)
        pt = np.array([base[int(k_ * m_)] for k_ in t]); fan = np.sin(np.pi * np.clip(t * .75, 0, 1)) ** .8
        pt = pt + np.c_[ox * fan * 1.35, np.zeros(9), oz * fan * 1.3]
        w = np.interp(t, [0, .15, .5, .85, 1], [.45, .85, 1., .55, .03]) * .021 * wd; th = np.interp(t, [0, .3, .8, 1], [.7, 1, .7, .05]) * .0125 * wd
        q = S.sweep(pt, w, th, np.array([ox * 14, .25, -1. if oz < .01 else -.6])); tails.append(dict(v=q[0], f=q[1], t=q[2] * le, i=np.full(len(q[0]), 41 + i * 2)))
    L = S.join(tails); tw = np.zeros((len(L['v']), nb + 40)); s_ = L['t'] * 4
    for i in range(4): tw[:, hb[i]] = np.clip(1 - np.abs(s_ - i - .35), 0, 1)
    tw[s_ < .35] = 0; tw[s_ < .35, hb[0]] = 1; tw[s_ > 3.35] = 0; tw[s_ > 3.35, hb[3]] = 1
    solid('hair', L['v'], L['f'], None, tw, 40, spots=mix(np.tile(HAIR, (len(L['v']), 1)), hexc('#8a5c42'), np.exp(-((L['t'] - .33) / .12) ** 2) * .6), dark=.24, kind=2, ids=L['i'])

    # ---------------------------------------------------------------- short trousers of hide
    leg = part('thigh', 'pelvis', 'spine_01', 'calf')
    ring_y = 1.062
    hem = .365
    sel = (c[f][:, :, 1] < ring_y + .02).all(1) & (c[f][:, :, 1] > hem).all(1) & (leg[f] > .55).all(1)
    pv, pf, pw, pn_, src = M.compact(c, f[sel], WB, sn)
    inner = np.clip(-np.sign(pv[:, 0]) * pn_[:, 0], 0, 1) * step(.90, .80, pv[:, 1])
    low_ = step(.95, hem, pv[:, 1])
    fold = S.noise(np.c_[np.arctan2(pv[:, 2], pv[:, 0] - np.sign(pv[:, 0]) * .14) * .10, pv[:, 1] * .28, pv[:, 0] * .3], .055, 31)
    bag = step(1.0, .60, pv[:, 1]) * step(hem + .03, .55, pv[:, 1])
    off = (.011 + .030 * bag) * (1 - .60 * inner) + fold * .009 * bag * (1 - .5 * inner)
    pv = P.smooth(pv, pf, 6, .5) + P.smooth(pn_, pf, 4, .5) * off[:, None] + pn_ * .002
    pv, plab = P.carve(pv, pf, 110, np.full(len(pv), .85), size=np.full(len(pf), .078), soften=1, seed=9)
    def halve(v_, f_, *more):
        e = np.sort(np.concatenate([f_[:, [0, 1]], f_[:, [1, 2]], f_[:, [2, 0]]]), 1); u, inv = np.unique(e, axis=0, return_inverse=True); inv = inv.reshape(-1); k_, m_ = len(v_), len(f_)
        ab, bc, ca = k_ + inv[:m_], k_ + inv[m_:2 * m_], k_ + inv[2 * m_:]; up_ = lambda z_: np.concatenate([z_, (z_[u[:, 0]] + z_[u[:, 1]]) / 2])
        return (up_(v_), np.concatenate([np.c_[f_[:, 0], ab, ca], np.c_[f_[:, 1], bc, ab], np.c_[f_[:, 2], ca, bc], np.c_[ab, bc, ca]])) + tuple(up_(z_) for z_ in more)
    pv, pf, pw, pn_, inner = halve(pv, pf, pw, pn_, inner); pn_ = M.normals(pv, pf)
    tri_ = lambda u: 2 * np.abs(u - np.floor(u) - .5)
    ax_, yy = np.abs(pv[:, 0]), pv[:, 1]; bn_ = S.noise(pv, .07, 51) * .5; fr = np.where(pn_[:, 2] > 0, 0., .37)
    th_ = np.arctan2(.955 - yy, ax_ - .010); d0 = np.hypot(ax_, yy - .955)
    F_ = tri_(th_ * 1.9 + bn_ * .35 + fr) * step(.02, .07, d0) * step(.34, .16, d0) * 1.0                                 # from the crotch over the thigh
    ka_ = np.arctan2(pv[:, 2] - .03, (ax_ - .152)); F_ = F_ + tri_((yy + .030 * np.abs(((ka_ + 1.2) / 1.3) % 2 - 1)) * 15 + bn_ * .4) * step(.405, .46, yy) * step(.665, .60, yy) * .95     # knee and the top of the boot
    pv = pv + pn_ * ((F_ - .45) * .0165 * (1 - .55 * inner) * step(1.03, .98, yy))[:, None]
    # wide creases: from the crotch over the thigh, and hanging folds above the hem
    ang = np.arctan2(pv[:, 0] - np.sign(pv[:, 0]) * .13, pv[:, 2] - .02)
    cr = np.sin(ang * 5 + pv[:, 1] * 14 * np.sign(pv[:, 0])) * step(.92, .64, pv[:, 1]) * (1 - .8 * inner)
    pull = np.sin((np.abs(pv[:, 0]) * .9 - (pv[:, 1] - .84)) * 95) * np.exp(-((pv[:, 1] - .86) / .055) ** 2) * step(.02, .09, np.abs(pv[:, 0]))
    pv = pv + pn_ * (cr * .0035)[:, None]
    # close the legs below, with a hem of bone colour
    def loops(ff):
        e = {}
        for t in ff:
            for a, b_ in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])): e[(a, b_)] = 1
        nx = {a: b_ for (a, b_) in e if (b_, a) not in e}; out = []
        while nx:
            s0 = next(iter(nx)); lp = [s0]; x_ = nx.pop(s0)
            while x_ != s0 and x_ in nx: lp.append(x_); x_ = nx.pop(x_)
            out.append(np.array(lp))
        return out
    lps = loops(pf)
    for lp in lps:                                # an even edge
        m_ = pv[lp][:, 1].mean()
        if m_ < .8 and len(lp) > 12:
            tilt = pv[lp][:, 2]; pv[lp, 1] = hem + .012 - .10 * (tilt - tilt.mean())
    solid('cloth', pv, pf, HIDE, pad(pw), 26, dark=.3, shade=.10)

    # ---------------------------------------------------------------- red sash
    def around(y0, tilt, lift, k=40):
        an = np.linspace(0, 2 * np.pi, k + 1); pt = []
        for a in an:
            y_ = y0 + tilt * np.cos(a - .6); o = np.array([np.sin(a) * .5, y_, .02 + np.cos(a) * .5]); d = np.array([-np.sin(a), 0, -np.cos(a)])
            h = body.ray(o, d, .6); pt.append(h - d * lift)
        pt = np.array(pt)
        for _ in range(3): m_ = (np.roll(pt[:-1], 1, 0) + np.roll(pt[:-1], -1, 0)) / 2; pt[:-1] = pt[:-1] * .4 + m_ * .6; pt[-1] = pt[0]
        return pt, an
    for y0, tilt, lift, wd, colr in ((1.072, .006, .015, .023, RED * .96), (1.060, .013, .025, .011, RED * 1.05), (.996, .006, .030, .021, RED * .90)):
        pt, an = around(y0, tilt, lift, 48); out_ = pt - [0, 0, .02]; out_[:, 1] = 0
        pt = pt + out_ / np.linalg.norm(out_, axis=1, keepdims=True) * (np.sin(an * 7 + y0 * 90) * .0016 + np.sin(an * 3 + y0 * 50) * .002)[:, None] + np.c_[an * 0, np.sin(an * 4 + y0 * 70) * .0030, an * 0]; pt[-1] = pt[0]
        z_ = S.sweep(pt, wd, .010, out_, S.LENS, close=False); solid('cloth', z_[0], z_[1], colr, pad(weigh(tree, WB, z_[0])), 40, dark=.25)
    ka = np.radians(148); d_ = np.array([np.sin(ka), 0, np.cos(ka)]); kp = body.ray(np.array([0, 1.045, .02]) + d_ * .5, -d_, .6) + d_ * .036
    kq = []
    for a in (0, 70, 140):
        r = np.radians(a); ax = np.array([np.cos(r) * d_[2], np.sin(r), -np.cos(r) * d_[0]])
        z_ = S.sweep(S.curve([kp - ax * .034 - d_ * .012, kp + d_ * .004, kp + ax * .034 - d_ * .012], 7), np.interp(np.linspace(0, 1, 7), [0, .5, 1], [.013, .021, .013]), .013, d_); kq.append(dict(v=z_[0], f=z_[1]))
    K_ = S.join(kq); solid('cloth', K_['v'], K_['f'], RED * .97, pad(weigh(tree, WB, K_['v'] * 0 + kp - d_ * .036)), 45)
    side = np.array([d_[2], 0, -d_[0]])
    sash = {}
    for nm, le, wd, sp in (('a', .62, .050, .022), ('b', .47, .044, -.024)):
        start = kp + side * sp - d_ * .004; ch = [start + np.array([0, -le * t, 0]) + d_ * (.030 * np.sin(t * 2.2) + .02 * t) + side * sp * t * 1.6 for t in np.linspace(0, 1, 6)]
        ids = [bone(f'sash_{nm}1', 'pelvis', ch[0])]
        for i in range(1, 5): ids.append(bone(f'sash_{nm}{i + 1}', f'sash_{nm}{i}', ch[i]))
        cur = S.curve(ch, 16); t = np.linspace(0, 1, 16); w = np.interp(t, [0, .12, .5, 1], [.42, .75, .95, 1.06]) * wd
        _, s_, u_ = S.frames(cur, d_)
        for lo, hi, colr, th in ((-.86, .86, RED, .0045), (-1, -.84, BONE, .0062), (.84, 1, BONE, .0062)):
            mid = cur + s_ * ((lo + hi) / 2 * w)[:, None]; z_ = S.sweep(mid, w * (hi - lo) / 2, th, u_, S.STRAP)
            vv, ff, al = z_
            cutx = ((vv - np.repeat(cur, 5, 0)[:len(vv)] if len(vv) == 80 else np.vstack([vv[:80] - np.repeat(cur, 5, 0), vv[80:] - cur[[0, -1]]])) * np.vstack([np.repeat(s_, 5, 0), s_[[0, -1]]])[:len(vv)]).sum(1) / wd
            tip = al > .99; vv = vv.copy(); vv[tip, 1] += (.055 * (1 - np.abs(cutx[tip])))            # swallow tail
            tw = np.zeros((len(vv), nb + 40)); q_ = al * 5
            for i in range(5): tw[:, ids[i]] = np.clip(1 - np.abs(q_ - i - .4), 0, 1)
            tw[q_ < .4] = 0; tw[q_ < .4, ids[0]] = 1; tw[q_ > 4.4] = 0; tw[q_ > 4.4, ids[4]] = 1
            solid('ribbon', vv, ff, colr, tw, 50, dark=.12, op_far=.05)
        sash[nm] = ch

    # ---------------------------------------------------------------- linen wound around forearms and shins
    def wound(bn, t0, t1, turns, slant, lift, k=30, rows=26):
        a, e = head[ix[bn]], tail[ix[bn]]; ax = (e - a) / np.linalg.norm(e - a); s0 = np.cross(ax, [0, 0, 1.]); s0 /= np.linalg.norm(s0); s1 = np.cross(ax, s0)
        vv = []; r = .04
        for i in range(rows + 1):
            for j in range(k):
                t = t0 + (t1 - t0) * i / rows; ph = 2 * np.pi * j / k; d = np.cos(ph) * s0 + np.sin(ph) * s1; o = a + (e - a) * (t + slant * np.sin(ph + .8))
                h = body.ray(o, d, .14); r = np.linalg.norm(h - o) if h is not None else r
                fr = (i / rows * turns + 0.0) % 1; edge = min(i, rows - i) / rows
                vv.append(o + d * (r + (lift + .0050 * (1 - fr)) * min(1, .25 + edge * 14)))
        ff = []
        for i in range(rows):
            for j in range(k):
                p0, p1 = i * k + j, i * k + (j + 1) % k; ff += [[p0, p1, p1 + k], [p0, p1 + k, p0 + k]]
        vv, ff = np.array(vv), np.array(ff)
        mid = vv.reshape(rows + 1, k, 3).mean(1); q_ = ff[rows * k]; r_ = vv[q_].mean(0) - mid[rows // 2]
        if np.cross(vv[q_[1]] - vv[q_[0]], vv[q_[2]] - vv[q_[0]]) @ r_ < 0: ff = ff[:, ::-1]
        fr = np.repeat((np.arange(rows + 1) / rows * turns) % 1, k)
        solid('cloth', vv, ff, None, pad(weigh(tree, WB, vv)), 24, spots=mix(np.tile(LINEN, (len(vv), 1)), LINEN * [.70, .60, .62], step(.55, 1, fr) * .8), dark=.25)
    for s in 'lr':
        wound('lowerarm_' + s, .16, .97, 8, .030, .0030, rows=32)

    # ---------------------------------------------------------------- cut pieces: boots, plates, belt, cloth with the mark
    hard = lambda v_, f_, colour, W_, **k: solid('gear', v_, f_, colour, W_, 14, dark=.12, shade=k.pop('shade', .15), kind=k.pop('kind', 1), **k)
    def one(n_, **bones):
        w = np.zeros((n_, nb + 40))
        for k_, x_ in bones.items(): w[:, (names + extra).index(k_)] = x_
        return w
    mir = lambda v_, m: v_ * [m, 1, 1]
    def rim(P_, C_, colour, W, w=.0105, th=.0075, thick=.005, edge=GOLD):
        """a plate and its edge of even width"""
        v_, f_, r_, n_ = G.net(P_, C_, thick); hard(v_, f_, colour, W(v_))
        z_ = G.trim(r_ + n_ * .001, n_, w, th); hard(z_[0], z_[1], edge, W(z_[0]), shade=.11)
    oct_ = np.array([(1, 0), (1.12, .26), (.86, .72), (.30, 1), (-.30, 1), (-.86, .72), (-1.12, .26), (-1, 0)])
    for sd, m in (('l', 1), ('r', -1)):
        ank = head[ix['foot_l']]
        stn = [(-.092, .024, .060), (-.074, .043, .120), (-.034, .053, .175), (.030, .057, .165), (.085, .062, .124), (.142, .069, .094), (.192, .063, .072), (.230, .043, .050), (.254, .014, .028)]
        rings = np.array([[(ank[0] + w * ox + .06 * max(z_, 0) * .2, .014 + h * oy, ank[2] + z_) for ox, oy in oct_] for z_, w, h in stn])
        def wf(v_):
            t = step(.10, .17, v_[:, 2]); w = np.zeros((len(v_), nb + 40)); w[:, ix['foot_' + sd]] = 1 - t; w[:, ix['ball_' + sd]] = t; return w
        v_, f_ = G.tube(rings); v_ = mir(v_, m); f_ = f_ if m > 0 else f_[:, ::-1]; hard(v_, f_, LEATHER, wf(v_))
        so = np.array([[(ank[0] + w * 1.13 * ox + .012 * max(z_, 0), y_, ank[2] + z_ * 1.03) for ox, y_ in ((1, 0), (1.03, .020), (-1.03, .020), (-1, 0))] for z_, w, h in stn])
        v_, f_ = G.tube(so); v_ = mir(v_, m); f_ = f_ if m > 0 else f_[:, ::-1]; hard(v_, f_, SOLE, wf(v_))
        # cap over the toes
        cap = [(.128, .0725, .108)] + [(z_, w + .0045, h + .006) for z_, w, h in stn if z_ > .13] + [(.262, .010, .024)]
        R_ = np.array([[(ank[0] + w * ox + .06 * z_ * .2, .013 + h * oy, ank[2] + z_) for ox, oy in oct_] for z_, w, h in cap])
        v_, f_ = G.tube(R_); v_ = mir(v_, m); f_ = f_ if m > 0 else f_[:, ::-1]; hard(v_, f_, PLATE, wf(v_))
        e_ = R_[0]; z_ = G.trim(mir(e_, m), mir(e_ - e_.mean(0) * [1, .3, 1], m), .0085, .0065, closed=False); hard(z_[0], z_[1], GOLD, wf(z_[0]), shade=.11)
        # shaft
        a_, e = head[ix['calf_' + sd]], tail[ix['calf_' + sd]]; W1 = lambda v_: one(len(v_), **{'calf_' + sd: 1.})
        L_ = G.Limb(body, a_, e, (.10 * m, 0, 1.))
        an = np.arange(12) * 30. + 15; ts = [(1.00, .024, .054), (.90, .020, .050), (.74, .017, 0), (.58, .017, 0), (.42, .018, 0), (.285, .025, 0)]
        rg = np.array([[L_.at(q_, t_ - (.035 * np.cos(np.radians(q_)) if t_ < .3 else 0), li, fl) for q_ in an] for t_, li, fl in ts]); rg = .5 * rg + .25 * (np.roll(rg, 1, 1) + np.roll(rg, -1, 1))
        v_, f_ = G.tube(rg); wsh = lambda v_: one(len(v_), **{'calf_' + sd: 1.}) * step(.045, .13, v_[:, 1])[:, None] + one(len(v_), **{'foot_' + sd: 1.}) * (1 - step(.045, .13, v_[:, 1]))[:, None]
        hard(v_, f_, LEATHER * .92, wsh(v_))
        e_ = rg[-1]; z_ = G.trim(e_, e_ - e_.mean(0), .0125, .008); hard(z_[0], z_[1], BONE, W1(z_[0]), shade=.05)
        for t_ in (.50, .80):                                                         # straps round the shaft
            e_ = np.array([L_.at(q_, t_, .026, .056) for q_ in an]); e_ = .5 * e_ + .25 * (np.roll(e_, 1, 0) + np.roll(e_, -1, 0)); z_ = G.trim(e_, e_ - e_.mean(0), .0095, .005); hard(z_[0], z_[1], SOLE * 1.15, W1(z_[0]))
        aa = [-62, -34, 0, 34, 62]                                                    # plate over the shin
        P_, C_ = L_.net(aa, [.24, .13, .01, .13, .24], [.80, .85, .93, .85, .80], 4, lambda u, w: .030 + .026 * (1 - abs(w)) + .012 * max(0, 1 - u * 3))
        rim(P_, C_, PLATE, W1)
        # plate over the forearm
        a_, e = head[ix['lowerarm_' + sd]], tail[ix['lowerarm_' + sd]]; W2 = lambda v_: one(len(v_), **{'lowerarm_' + sd: 1.})
        L_ = G.Limb(body, a_, e, (.80 * m, .60, 0.))
        for t_ in (.38, .72):
            e_ = np.array([L_.at(q_, t_, .013) for q_ in an]); e_ = .5 * e_ + .25 * (np.roll(e_, 1, 0) + np.roll(e_, -1, 0)); z_ = G.trim(e_, e_ - e_.mean(0), .0105, .006); hard(z_[0], z_[1], LEATHER, W2(z_[0]))
        P_, C_ = L_.net([-72, -38, 0, 38, 72], [.18, .10, -.02, .10, .18], [.84, .88, .95, .88, .84], 4, lambda u, w: .016 + .020 * (1 - abs(w)) + .014 * max(0, 1 - u * 2.5))
        rim(P_, C_, PLATE, W2, w=.0095, th=.0065)
    # shoulder: three lames on the left, one of leather on the right
    aa = [-108, -72, -36, 0, 36, 72, 108]
    for sd, m in (('l', 1), ('r', -1)):
        L_ = G.Limb(body, np.array([.128 * m, 1.478, .015]), head[ix['lowerarm_' + sd]], (.72 * m, .70, 0.))
        mixw = lambda k_: (lambda v_: one(len(v_), **{'clavicle_' + sd: 1 - k_, 'upperarm_' + sd: k_}))
        if m > 0:
            low3 = L_.net(aa, [.50, .54, .58, .60, .58, .54, .50], [.60, .68, .73, .76, .73, .68, .60], 2, lambda u, w: .016 + .014 * u); rim(*low3, PLATE * .90, mixw(.95))
            low2 = L_.net(aa, [.36, .40, .44, .46, .44, .40, .36], [.48, .56, .61, .64, .61, .56, .48], 2, lambda u, w: .026 + .018 * u); rim(*low2, PLATE * .95, mixw(.80))
            top_ = L_.net(aa, [.06, .00, -.06, -.09, -.06, .00, .06], [.36, .44, .49, .52, .49, .44, .36], 5, lambda u, w: .034 + .040 * np.sin(np.pi * min(1, .18 + u * .75)) * (1 - .35 * abs(w)) + .020 * max(0, u - .7) / .3 + .030 * max(0, .25 - u) / .25); rim(*top_, PLATE, mixw(.55), w=.0130, th=.009)
        else:
            top_ = L_.net(aa, [.14, .08, .03, .00, .03, .08, .14], [.36, .42, .47, .50, .47, .42, .36], 4, lambda u, w: .018 + .022 * np.sin(np.pi * min(1, .2 + u * .7)) + .010 * u); rim(*top_, LEATHER, mixw(.55), w=.0105, th=.0075)
    # strap across the chest
    P1, P2 = np.array([.105, 1.500, .0]), np.array([-.150, 1.085, .0]); cc_ = (P1 + P2) / 2; e1 = (P1 - P2) / np.linalg.norm(P1 - P2); lp = []
    for q_ in np.linspace(0, 2 * np.pi, 37)[:-1]:
        d_ = np.cos(q_) * e1 + np.sin(q_) * np.array([0, 0, 1.]); h = body.ray(cc_ + d_ * .62, -d_, .62); lp.append(h if h is not None else cc_ + d_ * .2)
    lp = np.array(lp); r_ = np.linalg.norm(lp - cc_, axis=1); r_ = np.maximum(r_, (np.roll(r_, 1) + np.roll(r_, -1)) / 2); r_ = .5 * r_ + .25 * (np.roll(r_, 1) + np.roll(r_, -1)); lp = cc_ + (lp - cc_) / np.linalg.norm(lp - cc_, axis=1)[:, None] * (r_ + .007)[:, None]
    z_ = G.trim(lp, lp - cc_, .021, .0075); hard(z_[0], z_[1], LEATHER, pad(weigh(tree, WB, z_[0])))
    # belt over the sash, with a sun for a buckle
    pt, an = around(1.030, .003, .038, 24); z_ = G.trim(pt[:-1], (pt[:-1] - [0, 0, .02]) * [1, 0, 1], .0265, .009); hard(z_[0], z_[1], LEATHER, pad(weigh(tree, WB, z_[0])))
    front = body.ray(np.array([0, 1.030, .6]), np.array([0, 0, -1.]), .6) + [0, 0, .052]
    def emblem(o, r_, u_, n_, s_, W, colour=GOLD, th=.004, inner=None, rays=True, no=125):
        """the mark: horns around a rising sun"""
        P3 = lambda x_, y_, z_=0.: o + r_ * x_ * s_ + u_ * y_ * s_ + n_ * z_
        cir = lambda q_, k_=14: np.array([P3(np.cos(t_) * q_, np.sin(t_) * q_) for t_ in np.linspace(0, 2 * np.pi, k_ + 1)[:-1]])
        for m in (1, -1):
            for pts, w0 in ((((.50, .66), (.92, .98), (1.16, 1.60), (.96, 2.50)), .26), (((1.02, 1.18), (1.38, 1.28), (1.62, 1.86)), .18), (((.86, 1.04), (.66, 1.40), (.40, 1.72)), .15)):
                cv = S.curve([P3(m * x_, y_, .0005) for x_, y_ in pts], 9); z_ = S.sweep(cv, np.linspace(w0, .02, 9) * s_, np.full(9, th), n_, S.STRAP); hard(z_[0], z_[1], colour, W(z_[0]), shade=.03, ids=np.full(len(z_[0]), no))
        if rays:
            for q_ in range(5):
                t_ = np.radians(-90 + (q_ - 2) * 30); z_ = S.sweep(np.array([P3(np.cos(t_) * 1.02, np.sin(t_) * 1.02), P3(np.cos(t_) * (1.42 + .12 * (q_ == 2)), np.sin(t_) * (1.42 + .12 * (q_ == 2)))]), np.array([.15, .05]) * s_, np.full(2, th), n_, S.STRAP); hard(z_[0], z_[1], colour, W(z_[0]), shade=.03, ids=np.full(len(z_[0]), no))
        z_ = G.trim(cir(.68), np.tile(n_, (14, 1)), .15 * s_, th * 1.3); hard(z_[0], z_[1], colour, W(z_[0]), shade=.03, ids=np.full(len(z_[0]), no))
        c1 = cir(.50, 10); v_ = np.vstack([c1, P3(0, 0, th * 2.2 + .10 * s_)]); f_ = np.array([[i_, (i_ + 1) % 10, 10] for i_ in range(10)])
        nn = np.cross(v_[f_[0, 1]] - v_[f_[0, 0]], v_[f_[0, 2]] - v_[f_[0, 0]]); f_ = f_ if nn @ n_ > 0 else f_[:, ::-1]; hard(v_, f_, colour if inner is None else inner, W(v_), shade=.03, ids=np.full(len(v_), no))
    X3, Y3, Z3 = np.eye(3); wp = lambda v_: one(len(v_), pelvis=.75, spine_01=.25)
    ci = np.array([front + [np.cos(t_) * .044, np.sin(t_) * .044, 0] for t_ in np.linspace(0, 2 * np.pi, 15)[:-1]]); z_ = G.tube(np.array([ci - [0, 0, .012], ci, front + (ci - front) * .86 + [0, 0, .008]])); hard(z_[0], z_[1], PLATE, wp(z_[0]))
    z_ = G.trim(front + (ci - front) * .92 + [0, 0, .007], np.tile(Z3, (14, 1)), .0085, .006); hard(z_[0], z_[1], GOLD, wp(z_[0]), shade=.03)
    c1 = np.array([front + [np.cos(t_) * .024, np.sin(t_) * .024, .008] for t_ in np.linspace(0, 2 * np.pi, 11)[:-1]]); v_ = np.vstack([c1, front + [0, 0, .020]]); hard(v_, np.array([[i_, (i_ + 1) % 10, 10] for i_ in range(10)]), GOLD, wp(v_), shade=.03)
    # cloth in front, with the mark
    cb = [bone('cloth_1', 'pelvis', front + [0, -.020, -.016])]
    for i in range(1, 4): cb.append(bone(f'cloth_{i + 1}', f'cloth_{i}', front + [0, -.020 - .115 * i, -.016]))
    ys = np.array([1.016, .920, .810, .690, .575]); xs = np.array([-1, -.52, 0, .52, 1.]); P_ = np.zeros((5, 5, 3))
    for i, y_ in enumerate(ys):
        hw_ = .066 + (.094 - .066) * i / 4
        for j, x_ in enumerate(xs):
            h = [body.ray(np.array([q_, max(y_, .60), .6]), np.array([0, 0, -1.]), .7) for q_ in (x_ * hw_, .085, -.085)]; z0 = max(q_[2] for q_ in h if q_ is not None)
            P_[i, j] = (x_ * hw_, y_ - (.060 * (1 - abs(x_)) if i == 4 else .012 * (1 - abs(x_)) * i / 4), max(front[2] - .024 - .004 * i, z0 + .046) + (.010 * (1 - abs(x_)) - .012 * (abs(x_) == .52)) * (i / 4) ** .5)
    def wc(v_):
        q_ = np.clip((front[1] - .020 - v_[:, 1]) / .115, 0, 3.999); w = np.zeros((len(v_), nb + 40))
        for i in range(4): w[:, cb[i]] = np.clip(1 - np.abs(q_ - i - .4), 0, 1)
        w[q_ < .4] = 0; w[q_ < .4, cb[0]] = 1; w[q_ > 3.4] = 0; w[q_ > 3.4, cb[3]] = 1; return w
    v_, f_, r_, n_ = G.net(P_, P_.reshape(-1, 3) - [0, 0, .2], .004); solid('gear', v_, f_, RED, wc(v_), 12, dark=.1, shade=.09, kind=1)
    z_ = G.trim(r_ + n_ * .001, n_, .0105, .006); hard(z_[0], z_[1], GOLD, wc(z_[0]), shade=.11)
    eo = (P_[2, 2] + P_[3, 2]) / 2 + [0, .030, .0035]; un = unit_(P_[2, 2] - P_[3, 2]); emblem(eo, X3, un, unit_(np.cross(X3, un)), .0440, wc, th=.0040)
    for sd, m in (('l', 1), ('r', -1)):
        for q_, az_ in enumerate((40, 66, 92, 118, 144)):
            r_ = np.radians(az_ * m); d_ = np.array([np.sin(r_), 0, np.cos(r_)]); t_ = np.array([d_[2], 0, -d_[0]]); P_ = np.zeros((4, 3, 3)); le_ = (.225, .270, .285, .270, .245)[q_]
            for i in range(4):
                y_ = 1.012 - le_ * i / 3
                for j, x_ in enumerate((-1, 0, 1)):
                    o_ = np.array([0, y_, .02]) + t_ * x_ * (.036 + .006 * i / 3); h = body.ray(o_ + d_ * .5, -d_, .6); r0 = ((h if h is not None else o_) - o_) @ d_
                    P_[i, j] = o_ + d_ * (max(r0 + .034 + .010 * (i > 0), (P_[i - 1, j] - o_) @ d_ if i else 0) + .009 * (1 - abs(x_)) + .004 * (q_ % 2)) - [0, .030 * (1 - abs(x_)) if i == 3 else 0, 0]
            th_w = (.86, .78, .62, .56, .60)[q_]; wq = lambda v_: one(len(v_), pelvis=1 - th_w, **{'thigh_' + sd: th_w}); rim(P_, np.array([0, .9, .02]), SLATE * (1 - .10 * (q_ % 2)), wq, w=.0075, th=.005, thick=.004)
    # a pouch on the right hip
    ka2 = np.radians(-62); d_ = np.array([np.sin(ka2), 0, np.cos(ka2)]); hp = body.ray(np.array([0, 1.000, .02]) + d_ * .5, -d_, .6); t_ = np.array([d_[2], 0, -d_[0]]); o = hp + d_ * .058 + [0, -.014, 0]
    bx = lambda w_, y0, y1, d0, d1: np.array([[o + t_ * x_ * w_ + [0, y_, 0] + d_ * z_ for x_, z_ in ((-1, d0), (-.8, d1), (.8, d1), (1, d0))] for y_ in (y0, y1)])
    pw_ = lambda v_: one(len(v_), pelvis=.8, **{'thigh_r': .2})
    r_ = np.concatenate([bx(.036, -.060, -.045, 0, .030), bx(.044, .004, .032, 0, .044)]); z_ = G.tube(r_); hard(z_[0], z_[1], LEATHER * 1.08, pw_(z_[0]))
    r_ = np.concatenate([bx(.030, -.026, -.018, .030, .047), bx(.047, .010, .038, .0, .050)]); z_ = G.tube(r_); hard(z_[0], z_[1], LEATHER * .84, pw_(z_[0]))
    st_ = o + d_ * .049 + [0, -.014, 0]; ci = np.array([st_ + (t_ * np.cos(q_) + Y3 * np.sin(q_)) * .0085 for q_ in np.linspace(0, 2 * np.pi, 9)[:-1]]); z_ = G.tube(np.array([ci - d_ * .004, ci + d_ * .004, st_ + (ci - st_) * .5 + d_ * .008])); hard(z_[0], z_[1], GOLD, pw_(z_[0]), shade=.02)

    # what the clothes cover is not drawn
    hide = np.zeros(len(c), bool)
    hide[(c[:, 1] < ring_y - .03) & (leg + part('foot', 'ball') > .75)] = True
    keep = ~hide[f].all(1); bodyprim['f'] = bf[keep]; bodyprim['W'] = pad(bodyprim['W'])
    prims.insert(0, bodyprim)
    allnames = names + extra; allpar = list(par) + epar; allhead = np.vstack([head, ehead])
    alltail = np.vstack([tail, [chain[i + 1] for i in range(4)], sash['a'][1:], sash['b'][1:], [front + [0, -.020 - .115 * (i + 1), -.016] for i in range(4)]])
    for p_ in prims: p_['W'] = p_['W'][:, :len(allnames)]
    # ---------------------------------------------------------------- nine heads: the whole dressed figure is drawn out again
    def measure(P_):
        hairs = max(p_[:, 1].max() for p_, q_ in zip(P_, prims) if q_['name'] == 'hair' and p_[:, 1].max() > 1.5); low = min(p_[:, 1].min() for p_ in P_)
        k_ = (prims[0]['W'][:, ix['head']] > .9); chin = P_[0][k_][:, 1].min(); return hairs - low, hairs - chin, low
    def nine(hs):
        L, nh = {}, allhead.copy()
        for i, n_ in enumerate(allnames):
            key = next((k for k in sorted(NINE, key=len, reverse=True) if n_.startswith(k)), None); a_, b_ = NINE.get(key, (1, 1)) if n_ != 'head' else (hs, hs)
            if key is None and n_ != 'head': L[i] = L[allpar[i]] if n_.startswith('hair') else np.eye(3)
            else:
                ax = alltail[i] - allhead[i]; ax /= np.linalg.norm(ax); L[i] = b_ * np.eye(3) + (a_ - b_) * np.outer(ax, ax)
            if allpar[i] >= 0: nh[i] = nh[allpar[i]] + L[allpar[i]] @ (allhead[i] - allhead[allpar[i]])
        S_ = np.array([L[i] for i in range(len(allnames))]); P_ = []
        for p_ in prims:
            j, w = M.top4(p_['W']); P_.append(((nh[j] + np.einsum('vkab,vkb->vka', S_[j], p_['v'][:, None] - allhead[j])) * w[..., None]).sum(1))
        return P_, nh, np.array([nh[i] + S_[i] @ (alltail[i] - allhead[i]) for i in range(len(allnames))]), S_
    a_, b_ = .68, .95
    for _ in range(12):
        hs = (a_ + b_) / 2; q_ = nine(hs); H_, h_, low = measure(q_[0]); a_, b_ = (hs, b_) if H_ / h_ > 9 else (a_, hs)
    P_, allhead, alltail, S_ = q_; print('height %.3f, head %.4f, heads tall %.2f, head scaled %.3f' % (H_, h_, H_ / h_, hs))
    for p_, v_ in zip(prims, P_):
        j, w = M.top4(p_['W']); A_ = np.linalg.inv((S_[j] * w[..., None, None]).sum(1)); n_ = np.einsum('vba,vb->va', A_, p_['n']); p_['n'] = n_ / np.maximum(np.linalg.norm(n_, axis=1, keepdims=True), 1e-9); p_['v'] = v_ - [0, low, 0]
    allhead = allhead - [0, low, 0]; alltail = alltail - [0, low, 0]
    pickle.dump(dict(prims=prims, names=allnames, par=allpar, head=allhead, tail=alltail, high=H_, unit=h_), open(f'{OUT}/human.pkl', 'wb'))
    print('bones', len(allnames), 'points', sum(len(p_['v']) for p_ in prims), 'faces', sum(len(p_['f']) for p_ in prims))


if __name__ == '__main__':
    main()
