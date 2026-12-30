"""The name of the draft as it stands over the sunrise: letters as if filled and outlined with a pen.  Font: IBM Plex Sans KR (SIL Open Font License), only as a picture.
    python title.py <folder with Bold.ttf and SemiBold.ttf> <out png>"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates, zoom

W, H, S = 1500, 420, 2
rng = np.random.default_rng(5)
noise = lambda c: gaussian_filter(rng.normal(size=(H * S, W * S)), c * S) * c * S * 3.5


def ink(text, path, size, y, wide, gap=0):
    """letters with an uneven edge, and how far every dot lies from them"""
    im = Image.new('L', (W * S, H * S)); d = ImageDraw.Draw(im); f = ImageFont.truetype(path, size * S); x = [d.textlength(c, font=f) + gap * S for c in text]; at = (W * S - sum(x) + gap * S) / 2
    for c, l in zip(text, x): d.text((at, y * S), c, font=f, fill=255, anchor='ls'); at += l
    a = np.asarray(im, float) / 255; Y, X = np.mgrid[:H * S, :W * S].astype(float); a = map_coordinates(a, [Y + noise(9) * wide * .8, X + noise(8) * wide * .8], order=1)
    return distance_transform_edt(a < .5) - distance_transform_edt(a >= .5)


step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
over = lambda under, a, c: (np.where((a + under[..., 3] * (1 - a))[..., None] > 1e-6, (np.array(c) * a[..., None] + under[..., :3] * (under[..., 3] * (1 - a))[..., None]) / np.maximum(a + under[..., 3] * (1 - a), 1e-6)[..., None], 0.), a + under[..., 3] * (1 - a))
join = lambda t: np.concatenate([t[0], t[1][..., None]], -1)
folder, out = sys.argv[1:3]; pic = np.zeros((H * S, W * S, 4)); wob = noise(5)
for text, font, size, y, edge, gap in (('Game&Game', 'Bold', 216, 226, 11., 3), ('움직이는 것은 무엇이든 탄다', 'SemiBold', 50, 342, 5., 3)):
    d = ink(text, f'{folder}/{font}.ttf', size, y, S * .9 if size > 100 else S * .25, gap) / S
    pic = join(over(pic, step(edge + 1.0, edge - .6, d + wob * .9), (.165, .115, .115)))                              # the line round it, of changing width
    Yn = np.linspace(0, 1, H * S)[:, None] * np.ones((1, W * S)); wash = noise(16) * .02
    fill = np.stack([.985 + wash * .3, .945 - .13 * step(.30, .56, Yn + wash * 2) * (size > 100) + wash, .840 - .36 * step(.30, .56, Yn + wash * 2) * (size > 100) + wash], -1); m = step(.7, -.7, d)
    if size > 100: k = step(-4.4, -3.4, d) * step(1., .2, d) * step(.10, -.25, noise(4)); fill = fill * (1 - .22 * k[..., None])                    # a few strokes of shade along the edge
    pic = join(over(pic, m, fill))
im = Image.fromarray((np.clip(pic, 0, 1) * 255).astype(np.uint8), 'RGBA').resize((W, H), Image.LANCZOS); im.save(out, optimize=True); print(out, im.size)
