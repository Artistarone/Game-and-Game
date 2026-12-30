"""The knight's sheet, laid out like the one Artistar gave."""
import sys, os, numpy as np, math
sys.path.insert(0, '/home/user/film')
from compose import *
from scipy.ndimage import gaussian_filter as blur
W, H, F_ = 3200, 1800, 3200 / 1344.; P = lambda *a: tuple(int(round(v * F_)) for v in a); s = paper(W, H, 7); s = np.clip(s * np.array([1.030, 1.036, 1.055]), 0, 255); BASE_ = 1; rng = np.random.default_rng(4)
lines = Image.new('RGB', (W, H), 'white'); d = ImageDraw.Draw(lines); LINE = (120, 98, 82); DARK = (52, 38, 34)
def box(x0, y0, x1, y1, gap=6, col=LINE):
    for o, w in ((0, 4), (gap + 4, 2)):
        a, b, c, e = P(x0)[0] + o, P(y0)[0] + o, P(x1)[0] - o, P(y1)[0] - o
        for p, q in (((a, b), (c, b)), ((c, b), (c, e)), ((c, e), (a, e)), ((a, e), (a, b))): pencil(d, p, q, w, col, rng)
box(12, 12, 1332, 744, 8)
for x, y, sx, sy in ((12, 12, 1, 1), (1332, 12, -1, 1), (12, 744, 1, -1), (1332, 744, -1, -1)):                    # corner ornaments
    X, Y = P(x, y); d.line([(X + sx * 60, Y + sy * 14), (X + sx * 60, Y + sy * 60), (X + sx * 14, Y + sy * 60)], fill=LINE, width=4); d.line([(X + sx * 40, Y + sy * 14), (X + sx * 40, Y + sy * 40), (X + sx * 14, Y + sy * 40)], fill=LINE, width=3)
# heads: nine marks and dashed lines
y0, y1 = 153.5, 569.5
for i in range(10):
    y = y0 + (y1 - y0) * i / 9; a, b = P(60, y), P(1040, y); d.line([P(118, y), P(158, y)], fill=DARK, width=5)
    if i in (0, 9): pencil(d, P(158, y), P(1040, y), 3, (150, 128, 108), rng)
    else: pencil(d, P(166, y), P(1040, y), 3, (178, 158, 136), rng, dash=(3, 2)); d.text(P(100, y - 23.1), str(i), font=font(40, 'Bold'), fill=DARK, anchor='mm')
d.text(P(100, y1 - 23.1), '9', font=font(40, 'Bold'), fill=DARK, anchor='mm'); d.line([P(138, y0), P(138, y1)], fill=DARK, width=5)
X = P(1296)[0]; Y0, Y1 = P(283.5, 700); pencil(d, (X, Y0), (X, Y1), 4, LINE, rng); [d.polygon([(X, Y), (X - 13, Y + q * 30), (X + 13, Y + q * 30)], fill=LINE) for Y, q in ((Y0, 1), (Y1, -1))]; pencil(d, P(1060, 700), P(1312, 700), 3, (150, 128, 108), rng); pencil(d, P(1225, 283.5), P(1312, 283.5), 3, (150, 128, 108), rng)
# pencil shade under the feet
def ground(cx, y, half, n=70, lean=.0):
    for i in range(n):
        t = rng.normal(0, .42); l = (.25 + .55 * rng.random()) * half * max(.2, 1 - abs(t)); yy = y + rng.normal(-1, 3.2) - abs(t) * 1.5; x = cx + t * half; g_ = int(rng.integers(120, 176)); d.line([P(x - l / 2, yy + 1.2), P(x + l / 2, yy - 1.2 + lean)], fill=(g_, g_ - 16, g_ - 30), width=int(rng.integers(2, 5)))
for cx, y, h in ((342.5, 571, 118), (655, 570, 112), (910, 571, 112), (1180, 700, 84)): ground(cx, y - 1, h)
def tag_(x0, y0, w, h, text, size): a, b, c, e = P(x0, y0, x0 + w, y0 + h); d.polygon([(a, b), (c, b), (c - 28, e), (a, e)], fill=(226, 205, 172), outline=LINE); d.line([(a, b), (c, b), (c - 28, e), (a, e), (a, b)], fill=LINE, width=4); d.text((a + 26, (b + e) / 2), text, font=font(size, 'Bold'), fill=DARK, anchor='lm')
box(50, 618, 792, 728, 5); box(1053, 47, 1292, 228, 5); tag_(50, 618, 176, 26, 'WEAPONS & GEAR', 42); tag_(1053, 47, 212, 24, 'HEAD & HELMET DETAILS', 38)
lay(s, lines, 0, 0)
def halo(img, x, y, r=16, k=.75):
    """the light round the crystal, laid on the paper before the picture"""
    a = np.asarray(img).astype(float) / 255; m = ((a[..., 2] - a[..., 0] > .22) & (a[..., 1] - a[..., 0] > .13) & (a[..., 2] > .62) & (a[..., 1] > .55)).astype(float); m = (blur(m, 1.5) > .75).astype(float); lay_ = np.zeros((H, W)); h, w = m.shape; ys, xs = max(0, y), max(0, x); ye, xe = min(H, y + h), min(W, x + w); lay_[ys:ye, xs:xe] = m[ys - y:ye - y, xs - x:xe - x]
    lay_[blur(lay_, 6) < .5] = 0; return lay_
def shine(m, r, k): g = np.clip(blur(m, r) * 1.7, 0, 1)[..., None] * k; s[:] = s * (1 - g) + np.array([150, 224, 250.]) * g
def trim_(n, grow=8): im = Image.open(SH + n + '.png').convert('RGB'); a = np.asarray(im).min(2) < 225; a = blur(a.astype(float), 2) > .4; r, c = np.nonzero(a.any(1))[0], np.nonzero(a.any(0))[0]; return im.crop((max(c[0] - grow, 0), max(r[0] - grow, 0), c[-1] + grow, r[-1] + grow))
Z = []
for n, cx, gy, w, h, mid in (('b_back', 910, 571, 330, 480, 222), ('b_side', 1180, 700, 300, 480, 222), ('b_front', 342.5, 571, 400, 480, 222), ('b_hero', 652, 571, 360, 480, 222)):
    im = Image.open(SH + n + '.png').convert('RGB').resize((round(w * F_), round(h * F_)), Image.LANCZOS); x, y = round(cx * F_ - im.width / 2), round((gy - mid) * F_ - im.height / 2); Z.append((n, im, x, y))
G_ = []
for n, cx, cy, h in (('g_sword', 219, 680, 58), ('g_shield', 446, 672, 104), ('g_belt', 588, 676, 72), ('g_arm', 704, 674, 92), ('g_helmet', 1112, 150, 148)):
    im = trim_(n); k = h * F_ / im.height; im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS); G_.append((n, im, round(cx * F_ - im.width / 2), round(cy * F_ - im.height / 2)))
if os.path.exists(SH + 'g_man.png'):                                                       # head and shoulders, running out into the paper
    im = Image.open(SH + 'g_man.png').convert('RGB'); a = np.asarray(im).astype(float); h, w = a.shape[:2]; yy, xx = np.mgrid[:h, :w]; q = np.hypot((xx / w - .5) / .47, (yy / h - .40) / .56); m = np.clip((1.0 - q) / .05, 0, 1); m[: int(h * .55)] = 1; m = np.minimum(m, np.clip(np.minimum(xx, w - xx) / 12., 0, 1))[..., None]; a = a * m + 244 * (1 - m); im = Image.fromarray(a.astype(np.uint8)); r = np.nonzero((np.asarray(im).min(2) < 225).sum(1) > 6)[0]; im = im.crop((0, max(r[0] - 8, 0), w, min(r[-1] + 8, h))); k = 128 * F_ / im.height; im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS); G_.append(('g_man', im, round(1226 * F_ - im.width / 2), round(154 * F_ - im.height / 2)))
def fade(im, lo): return im
for n, im, x, y in Z + G_:
    # the figure covers what is behind it: paper first, then the paint
    a = np.asarray(im).astype(float).min(2) < 236; from scipy.ndimage import binary_fill_holes, binary_opening, label
    lab, k_ = label(~a); edge = np.unique(np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1]]); solid = ~np.isin(lab, edge[edge > 0]); solid = blur(binary_opening(solid, iterations=1).astype(float), .8)[..., None]
    h, w = solid.shape[:2]; ys, xs = max(0, y), max(0, x); ye, xe = min(H, y + h), min(W, x + w); m = solid[ys - y:ye - y, xs - x:xe - x]; s[ys:ye, xs:xe] = s[ys:ye, xs:xe] * (1 - m) + np.array([250, 243, 228.]) * m
    hal = halo(im, x, y) if n in ('b_front', 'b_hero', 'g_sword') else None
    if hal is not None: shine(hal, 26, .62)
    lay(s, im, x, y)
    if hal is not None: shine(hal, 9, .30); core = blur(hal, 1.0)[..., None]; s[:] = np.clip(s * (1 + core * .10) + core * np.array([4, 10, 12.]), 0, 255)
out = Image.fromarray(np.clip(s, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(out)
def spark(pts, w=4):
    q = [P(*p) for p in pts]; d.line(q, fill=(120, 205, 240), width=w + 4, joint='curve'); d.line(q, fill=(214, 246, 255), width=w - 1, joint='curve')
for k in (((494, 424), (500, 431), (497, 436), (503, 444), (499, 450)), ((499, 435), (505, 433), (507, 426)), ((176, 420), (170, 429), (174, 434), (166, 444)), ((172, 431), (165, 428), (163, 421)), ((292, 640), (301, 643), (306, 637), (316, 641), (321, 635)), ((305, 639), (309, 646), (315, 648))): spark(k)
d.text(P(40, 48), 'MALE PROTAGONIST - KNIGHT ADVENTURER', font=font(74, 'Bold'), fill=DARK, anchor='lm'); d.text(P(40, 82), '9-HEADS PROPORTION SHEET (9등신 영웅 비율 콘셉트)', font=font(50, 'Medium'), fill=DARK, anchor='lm'); d.line([P(40, 104), P(520, 104)], fill=LINE, width=4)
for x, y, t in ((342.5, 593, 'FRONT VIEW (9 HEADS)'), (655, 593, '3/4 HERO VIEW'), (910, 593, 'BACK VIEW'), (1180, 721, 'SIDE VIEW')): d.text(P(x, y), t, font=font(44, 'Bold'), fill=DARK, anchor='mm')
for x, y, t, a in ((219, 715, 'Runic Crystal Sword', 'mm'), (484, 706, 'Lion Crest\nShield', 'lm'), (640, 650, 'Leather\nPouch', 'lm'), (728, 702, 'Armored\nGauntlet', 'lm')): d.multiline_text(P(x, y), t, font=font(32, 'Medium'), fill=DARK, anchor=a, spacing=2)
out.save(sys.argv[1] if len(sys.argv) > 1 else 'knight.png'); print(out.size)
