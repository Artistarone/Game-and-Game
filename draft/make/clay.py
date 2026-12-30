"""Clay for sculpting: soft bodies added to one another on a grid, then turned into a skin."""
import numpy as np
from skimage.measure import marching_cubes


class Clay:
    def __init__(self, lo, hi, step):
        self.lo, self.step = np.array(lo, float), step
        self.n = np.ceil((np.array(hi) - lo) / step).astype(int) + 1
        self.d = np.full(self.n, 1.0, np.float32)

    def box(self, lo, hi, pad):
        a = np.clip(np.floor((np.asarray(lo) - pad - self.lo) / self.step).astype(int), 0, self.n - 1)
        b = np.clip(np.ceil((np.asarray(hi) + pad - self.lo) / self.step).astype(int) + 1, 1, self.n)
        ax = [self.lo[i] + self.step * np.arange(a[i], b[i]) for i in range(3)]
        G = np.stack(np.meshgrid(*ax, indexing='ij'), -1)
        return tuple(slice(p, q) for p, q in zip(a, b)), G

    def blend(self, sl, d, k, cut=False):
        a = self.d[sl]
        if cut:
            h = np.clip(.5 - .5 * (d + a) / k, 0, 1); self.d[sl] = a * (1 - h) + (-d) * h + k * h * (1 - h)
        else:
            h = np.clip(.5 + .5 * (a - d) / k, 0, 1); self.d[sl] = a * (1 - h) + d * h - k * h * (1 - h)

    def limb(self, pts, rx, ry, k=.03, side=(1, 0, 0), cut=False, both=True, flat=None):
        """a tapering limb along a line of points; rx: half width along `side`, ry: half depth in the other direction"""
        pts = np.asarray(pts, float); rx = np.broadcast_to(rx, len(pts)).astype(float); ry = np.broadcast_to(ry, len(pts)).astype(float)
        for m in ((1, -1) if both else (1,)):
            p = pts * [m, 1, 1]; s = np.asarray(side, float) * [m, 1, 1]
            R = np.maximum(rx, ry).max(); sl, G = self.box(p.min(0) - R, p.max(0) + R, k * 1.5); best = np.full(G.shape[:3], 9., np.float32)
            for i in range(len(p) - 1):
                a, b = p[i], p[i + 1]; ab = b - a; L = np.linalg.norm(ab); t = ab / L
                u = ((G - a) @ t); w = np.clip(u / L, 0, 1); over = u - w * L
                if i > 0: over = np.maximum(over, 0) * (u > 0) + np.minimum(over, 0) * .6
                c = a + w[..., None] * ab; d = G - c
                sd = s - (s @ t) * t; sd /= np.linalg.norm(sd); nn = np.cross(t, sd)
                w2 = w * w * (3 - 2 * w) * .5 + w * .5
                X, Y = rx[i] + (rx[i + 1] - rx[i]) * w2, ry[i] + (ry[i + 1] - ry[i]) * w2; r = np.minimum(X, Y)
                q = np.sqrt((d @ sd / X) ** 2 + (d @ nn / Y) ** 2 + (over / r) ** 2)
                g = np.sqrt((d @ sd / X ** 2) ** 2 + (d @ nn / Y ** 2) ** 2 + (over / r ** 2) ** 2)
                dist = np.where(q < .3, (q - 1) * r, q * (q - 1) / np.maximum(g, 1e-6))
                best = np.minimum(best, dist)
            self.blend(sl, best, k, cut)

    def ball(self, c, r, k=.03, turn=None, both=True, cut=False):
        """an ellipsoid; r: three half sizes; turn: rotation matrix"""
        for m in ((1, -1) if both else (1,)):
            c_ = np.asarray(c, float) * [m, 1, 1]; r = np.asarray(r, float); sl, G = self.box(c_ - r.max(), c_ + r.max(), k * 1.5); d = G - c_
            if turn is not None:
                T = np.diag([m, 1, 1]) @ turn @ np.diag([m, 1, 1]); d = d @ T
            q = np.linalg.norm(d / r, axis=-1); g = np.linalg.norm(d / r ** 2, axis=-1)
            self.blend(sl, np.where(q < .3, (q - 1) * r.min(), q * (q - 1) / np.maximum(g, 1e-6)), k, cut)

    def trunk(self, z, top, low, half, egg, k=.03):
        """a body along z: heights of back and belly, half width, and how much wider it is above than below"""
        zz = np.asarray(z, float); sl, G = self.box([-max(half), min(low), zz.min()], [max(half), max(top), zz.max()], .05)
        from scipy.interpolate import PchipInterpolator as Pc
        q = np.clip(G[..., 2], zz.min(), zz.max()); o = np.argsort(zz)
        f = lambda a: Pc(zz[o], np.asarray(a, float)[o])(q)
        T, L, W, E = f(top), f(low), f(half), f(egg); c, a = (T + L) / 2, (T - L) / 2
        h = (G[..., 1] - c) / a; w = W * (1 + E * np.clip(h, -1, 1)); over = G[..., 2] - q
        r = np.minimum(a, w)
        e = 2.25; rho = (np.abs(G[..., 0] / w) ** e + np.abs(h) ** e) ** (1 / e); rho = np.sqrt(rho ** 2 + (over / r) ** 2)
        gx = np.sqrt((G[..., 0] / w ** 2) ** 2 + (h / a) ** 2 + (over / r ** 2) ** 2)
        self.blend(sl, np.where(rho < .3, (rho - 1) * r, rho * (rho - 1) / np.maximum(gx, 1e-6)), k)

    def close(self, r):
        """fills holes and slits narrower than 2 r, softly"""
        from scipy.ndimage import distance_transform_edt as edt, binary_fill_holes, gaussian_filter
        away = edt(self.d > 0) * self.step; back = edt(away <= r) * self.step                     # grown by r, then taken back by r
        full = r - back; solid = binary_fill_holes(full < 0); full[solid & (full > -self.step)] = -self.step
        full = gaussian_filter(full.astype(np.float32), 1.2); h = np.clip(.5 + .5 * (self.d - full) / .012, 0, 1); self.d = (self.d * (1 - h) + full * h - .012 * h * (1 - h) * 0).astype(np.float32)

    def skin(self):
        from meshes import outward
        v, f, _, _ = marching_cubes(self.d, 0.0); v = v * self.step + self.lo
        return v, outward(v, f)


def thin(v, f, faces, keep=None):
    """fewer triangles, more of them where `keep` (0..1 per point) asks"""
    import bpy
    me = bpy.data.meshes.new('t'); me.from_pydata(v.tolist(), [], f.tolist()); ob = bpy.data.objects.new('t', me); bpy.context.collection.objects.link(ob)
    md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = faces / len(f); md.use_symmetry = True; md.symmetry_axis = 'X'
    if keep is not None:
        g = ob.vertex_groups.new(name='k')
        for i, w in enumerate(keep): g.add([i], float(w), 'REPLACE')
        md.vertex_group = 'k'; md.invert_vertex_group = True; md.vertex_group_factor = 1.0
    dg = bpy.context.evaluated_depsgraph_get(); m2 = ob.evaluated_get(dg).to_mesh(); m2.calc_loop_triangles()
    nv = np.array([p.co[:] for p in m2.vertices]); nf = np.array([t.vertices[:] for t in m2.loop_triangles])
    bpy.data.objects.remove(ob); return nv, nf
