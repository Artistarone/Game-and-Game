"""Paint of the knight's red cloth: 90 dots wide (u -45..45), 265 high (v 330..65), DOT dots of paint to each."""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter as blur, distance_transform_edt as far
from meshes import hexc, mix
DOT, HERE = 12, os.path.dirname(os.path.abspath(__file__))
P = lambda u, v: ((u + 45) * DOT, (330 - v) * DOT)
PEN = hexc('#5a1712')


def faded(c):
    """the red of old cloth: where red rules, a little green and blue come up, as measured in the picture"""
    r = np.clip((c[..., 0] - np.maximum(c[..., 1], c[..., 2])) * 2.2, 0, 1)[..., None]
    return np.concatenate([c[..., :3] * (1 + r * np.array([-.02, .20, .26])), c[..., 3:]], -1)


def trace(photo):
    """once: the lion's outline from the sheet, kept in lion.json as (u, v) dots"""
    from skimage.measure import find_contours, label
    c = Image.open(photo).convert('RGB').crop((312, 256, 372, 322)); k = 16; a = np.asarray(c.resize((c.width * k, c.height * k), Image.LANCZOS)).astype(float); m = (blur(a[..., 1], 5) > 126) & (blur(a[..., 0], 5) > 168)
    yy, xx = np.mgrid[:m.shape[0], :m.shape[1]]; m &= ~((xx > 860) | (yy < 140) | ((xx < 400) & (yy < 200) & (xx > 260)) | ((xx > 230) & (xx < 345) & (yy < 335) & (yy > 150) & (xx + yy * .0 < 345)) & (yy < 330) & (xx > 235) & (xx < 340) & (yy < 180 + (xx - 235) * 1.4)); l = label(m); keep = []
    for i in range(1, l.max() + 1):
        q = l == i; n = q.sum(); y, x = np.nonzero(q)
        if n > 5000 or (n > 1500 and y.mean() > 170 and not (x.mean() < 345 and y.mean() < 345)): keep.append(i)
    out = []
    for i in keep:
        for q in find_contours(blur((l == i).astype(float), 3), .5):
            if len(q) > 60: q = q[::max(len(q) // 160, 1)]; out.append([[round(312 + x / k - 342.5, 2), round(571 - 256 - y / k, 2)] for y, x in q])
    json.dump(out, open(HERE + '/lion.json', 'w')); return out


def paint(path):
    w, h = 90 * DOT, 265 * DOT; rng = np.random.default_rng(5); yy, xx = np.mgrid[:h, :w]; u, v = xx / DOT - 45, 330 - yy / DOT
    def mask(*polys, soft=.8, holes=()):
        im = Image.new('L', (w, h)); d = ImageDraw.Draw(im)
        for p in polys: d.polygon([P(*q) for q in p], fill=255)
        for p in holes: d.polygon([P(*q) for q in p], fill=0)
        return blur(np.asarray(im) / 255., soft)
    c = np.tile(hexc('#d5402f'), (h, w, 1)); lay = lambda m, col, a=1.: c.__setitem__(slice(None), c * (1 - m[..., None] * a) + hexc(col) * m[..., None] * a)
    # broad planes of the cloth: light from the upper left, as painted
    lay(mask([(-40, 330), (12, 330), (22, 300), (6, 262), (-24, 268), (-40, 290)]), '#e65c49', .75); lay(mask([(-40, 330), (-8, 330), (-2, 312), (-22, 296), (-40, 306)]), '#ef7560', .7)
    lay(mask([(40, 306), (24, 292), (17, 262), (30, 240), (40, 240)]), '#b22f25', .75); lay(mask([(-40, 262), (-20, 256), (4, 252), (28, 262), (40, 254), (40, 236), (-40, 236)]), '#bb3327', .55); lay(mask([(-40, 252), (0, 244), (40, 250), (40, 222), (-40, 222)]), '#8f221b', .8)
    lay(mask([(-40, 224), (40, 224), (40, 205), (12, 200), (-14, 207), (-40, 203)]), '#8d221b', .8)                              # the belt's shadow
    lay(mask([(-34, 204), (-12, 208), (-8, 172), (-15, 120), (-32, 100)]), '#e35745', .8); lay(mask([(4, 200), (15, 200), (24, 150), (22, 100), (10, 92), (12, 150)]), '#dc4e3d', .7)
    lay(mask([(26, 206), (33, 206), (36, 100), (27, 96), (30, 150)]), '#a62a21', .85); lay(mask([(-13, 206), (-6, 204), (-3, 176), (-8, 176)]), '#a62a21', .8); lay(mask([(-20, 98), (-13, 98), (0, 84), (13, 98), (26, 98), (0, 70)]), '#b22f25', .5)
    lay(mask([(-27, 222), (29, 222), (13, 196), (3, 168), (-6, 198)]), '#a32a20', .72); lay(mask([(-30, 212), (-22, 206), (-13, 150), (-19, 104), (-31, 104)]), '#f07c67', .62); lay(mask([(12, 196), (22, 204), (29, 150), (24, 112), (17, 110)]), '#e8604d', .6); lay(mask([(-38, 322), (-14, 322), (-26, 292), (-34, 270)]), '#f38a75', .6); lay(mask([(38, 300), (28, 282), (22, 250), (38, 246)]), '#9c261d', .5)
    # threads and pen strokes
    n = blur(rng.standard_normal((h, w)), (9, 2)); n /= n.std(); n2 = blur(rng.standard_normal((h, w)), 38); n2 /= n2.std(); c *= (1 + .016 * n + .030 * np.round(n2 * 1.6) / 1.6)[..., None]
    def pen(pts, w0, a=.9, col=PEN):
        im = Image.new('L', (w, h)); d = ImageDraw.Draw(im); q = np.array(pts, float); t = np.linspace(0, len(q) - 1, 70); q = np.c_[np.interp(t, np.arange(len(q)), q[:, 0]), np.interp(t, np.arange(len(q)), q[:, 1])]; ker = np.ones(9) / 9; z = np.vstack([np.repeat(q[:1], 4, 0), q, np.repeat(q[-1:], 4, 0)]); q = np.c_[np.convolve(z[:, 0], ker, 'valid'), np.convolve(z[:, 1], ker, 'valid')]
        for i, (x, y) in enumerate(q): r = w0 * DOT / 2 * np.sin(np.pi * (i + 6) / (len(q) + 12)) ** .8; X, Y = P(x, y); d.ellipse([X - r, Y - r, X + r, Y + r], fill=255)
        for i in range(len(q) - 1): d.line([P(*q[i]), P(*q[i + 1])], fill=255, width=max(1, int(w0 * DOT * np.sin(np.pi * (i + 6) / (len(q) + 12)) ** .8)))
        m = blur(np.asarray(im) / 255., .8)[..., None] * a; c[:] = c * (1 - m) + col * m
    for p in (((-30, 300), (-24, 290), (-20, 276)), ((-31, 262), (-20, 256), (-10, 253)), ((30, 268), (22, 258), (10, 253)), ((31, 286), (25, 276), (22, 264)), ((-28, 246), (-14, 244), (-4, 246)), ((28, 247), (16, 243), (6, 245)), ((-9, 206), (-8, 190), (-11, 176)), ((13, 208), (16, 194), (15, 178)), ((25, 210), (27, 180), (25, 150)), ((-24, 208), (-26, 190), (-24, 172)), ((-27, 150), (-29, 130), (-27, 112)), ((30, 140), (31, 122), (28, 106)), ((3, 210), (2, 198), (4, 186))): pen(p, 1.0, .8)
    # the lion, outlined like everything else
    L = json.load(open(HERE + '/lion.json')); big = sorted(L, key=lambda p: -len(p)); lion = mask(*big, soft=1.); d_ = far(lion < .5) / DOT; lay(blur((d_ < 1.35).astype(float), 1.2), '#5a1712')
    k_ = (blur(((u - 1.2) * .9 + (v - 285) * -.35 > 2.2 + 1.2 * np.sin(v * .4)).astype(float), 5) * .85)[..., None]; g = hexc('#f3d27e') * (1 - k_) + hexc('#d69c48') * k_; c[:] = c * (1 - lion[..., None]) + g * lion[..., None]
    for p in (((-15.5, 306.5), (-12, 305.0), (-9, 305.6)), ((-7.4, 303.0), (-5.6, 302.4), (-4.4, 303.0)), ((-3, 297), (1, 292), (3, 285)), ((0, 303), (3, 298), (5.4, 292)), ((-9, 290), (-5, 286), (-3, 280)), ((2, 278), (4.5, 272), (6, 266)), ((-27.5, 281), (-26.0, 280.4), (-24.6, 280.6))): pen(p, .55, .7, hexc('#8a5a22'))
    # blue wedge
    tri = [(0, 168), (17, 86), (0, 70), (-17, 86)]; m = mask(tri); d_ = far(m < .5) / DOT; lay(blur((d_ < .8).astype(float), .9), '#5a1712')
    lay(m, '#7898c6'); lay(mask([(0, 168), (0, 70), (17, 86)]), '#587db2', .95); lay(mask([(0, 168), (-4, 124), (-11, 98), (-17, 86)]), '#94b1d8', .9); pen(((0, 164), (0, 120), (0, 80)), .7, .75, hexc('#26425f'))
    Image.fromarray((np.clip(faded(c), 0, 1) * 255).astype(np.uint8)).save(path); return c


def cape(path):
    """left half: the outside, seen from behind (x runs from his right to his left); right half: the lining"""
    w, h, r = 1100, 1700, np.random.default_rng(8); out = []
    for inside in (0, 1):
        c = np.tile(hexc('#8a2f2b' if inside else '#dd5241'), (h, w, 1)); n = blur(r.standard_normal((h, w)), (16, 3)); n /= n.std(); n2 = blur(r.standard_normal((h, w)), 55); n2 /= n2.std()
        def mask(p, soft=1.5): im = Image.new('L', (w, h)); ImageDraw.Draw(im).polygon([(x * w, y * h) for x, y in p], fill=255); return blur(np.asarray(im) / 255., soft)
        lay = lambda m, col, a=1.: c.__setitem__(slice(None), c * (1 - m[..., None] * a) + hexc(col) * m[..., None] * a)
        lay(np.clip(np.linspace(1.15, -2.2, h), 0, 1)[:, None] * np.ones((1, w)), '#5f1a1a' if inside else '#a12a20', .55)
        for x0, x1, wd, k in ((.14, .10, .05, 1), (.30, .24, .07, 1), (.42, .40, .05, .8), (.56, .58, .05, .8), (.68, .74, .07, 1), (.85, .90, .05, 1)):
            lay(mask([(x0, .06), (x1 - wd * .2, 1), (x1 + wd, 1), (x0 + .012, .3)], 2), '#5e1b1b' if inside else '#a82c22', .8 * k); lay(mask([(x0 - .01, .36), (x1 - wd * 1.5, 1), (x1 - wd * .2, 1)], 2), '#a03a33' if inside else '#ea6752', .85 * k); lay(mask([(x0 - .01, .62), (x1 - wd * 1.1, 1), (x1 - wd * .5, 1)], 2), '#b0463c' if inside else '#f3897a', .8 * k)
        if not inside:
            lay(mask([(.34, .60), (.44, .74), (.40, .92), (.30, .80)], 2), '#e65f4b', .6); lay(mask([(.60, .55), (.68, .70), (.62, .86), (.52, .74)], 2), '#e65f4b', .6); lay(mask([(.0, .82), (.12, .74), (.2, 1), (0, 1)], 2), '#c23a2c', .6)
        c *= (1 + .018 * n + .035 * np.round(n2 * 1.6) / 1.6)[..., None]; im = Image.new('L', (w, h)); d = ImageDraw.Draw(im)
        for x0, x1, y0, y1, th in ((.14, .10, .30, .97, 7), (.155, .125, .52, .86, 4), (.30, .24, .14, .98, 8), (.315, .275, .40, .80, 4), (.42, .40, .34, .96, 6), (.56, .58, .30, .97, 6), (.575, .60, .55, .85, 4), (.68, .74, .12, .98, 8), (.70, .755, .45, .82, 4), (.85, .90, .32, .97, 7), (.50, .49, .62, .95, 4), (.835, .87, .55, .80, 4), (.21, .17, .60, .92, 4), (.79, .82, .58, .93, 4)):
            for i in range(90): q = i / 89; y = y0 + (y1 - y0) * q; x = x0 + (x1 - x0) * y + .004 * np.sin(q * 5 + x0 * 40); e = th * np.sin(np.pi * min(1, q * .92 + .06)) ** .8; d.ellipse([x * w - e / 2, y * h - e * 3, x * w + e / 2, y * h + e * 3], fill=255)
        m = blur(np.asarray(im) / 255., 1.1)[..., None] * .85; c[:] = c * (1 - m) + hexc('#3a0f10' if inside else '#5a1712') * m; out.append(c)
    Image.fromarray((np.clip(faded(np.hstack(out)), 0, 1) * 255).astype(np.uint8)).save(path)


if __name__ == '__main__':
    if len(sys.argv) > 1: trace(sys.argv[1])
    where = HERE + '/../game/models/'; paint(where + 'tabard_skin.png'); cape(where + 'cape_skin.png')
