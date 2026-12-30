"""Puts parts, skeleton and motion together into one .glb"""
import numpy as np
from gltf import Glb, mat_to_quat
import meshes as M


def write(path, prims, names, par, head, clips=()):
    """clips: (name, times, R (t,bones,3,3) turns away from rest in model space, root (t,3) move of the first bone)"""
    g = Glb(); by = {}
    for p in prims: by.setdefault(p['name'], []).append(p)
    ids, skin = g.skeleton(names, par, head)
    for name, ps in by.items():
        m = g.material(name); out = []
        for p in ps:
            j, w = M.top4(p['W']); q = dict(v=p['v'], f=p['f'], n=p['n'], c=p['c'], j=j, w=w, mat=m)
            if 'uv' in p: q['uv'] = p['uv']
            k = len(p['v']); q['uv2'] = np.c_[np.broadcast_to(p.get('id', 0), k) / 127., np.broadcast_to(p.get('kind', 0), k)].astype(float)
            out.append(q)
        if len(out) > 1:
            base = 0; z = {k: np.concatenate([o[k] for o in out]) for k in ('v', 'n', 'c', 'j', 'w', 'uv2')}; fs = []
            for o in out: fs.append(o['f'] + base); base += len(o['v'])
            z['f'] = np.vstack(fs); z['mat'] = m; out = [z]
        g.roots.append(g.node(name=name, mesh=g.mesh(name, out), skin=skin))
    for name, times, R, root in clips:
        tr = []
        for i in range(len(names)):
            L = R[:, i] if par[i] < 0 else np.einsum('tji,tjk->tik', R[:, par[i]], R[:, i])
            tr.append((ids[i], 'rotation', mat_to_quat(L)))
        tr.append((ids[0], 'translation', head[0] + root))
        g.animation(name, times, tr)
    g.save(path)


def still(path, prims):
    """things that do not move: one mesh per material, no skeleton"""
    g = Glb(); by = {}
    for p in prims: by.setdefault(p['name'], []).append(p)
    for name, ps in by.items():
        base = 0; z = {k: [] for k in ('v', 'n', 'c', 'uv2')}; fs = []
        for p in ps:
            k = len(p['v']); z['v'].append(p['v']); z['n'].append(p['n']); z['c'].append(p['c'] if p['c'].shape[1] == 4 else np.c_[p['c'], np.ones(k)]); z['uv2'].append(np.c_[np.broadcast_to(p.get('id', 0), k) / 127., np.broadcast_to(p.get('kind', 0), k)].astype(float)); fs.append(p['f'] + base); base += k
        m = {k: np.concatenate(a) for k, a in z.items()}; m['f'] = np.vstack(fs); m['mat'] = g.material(name); g.roots.append(g.node(name=name, mesh=g.mesh(name, [m])))
    g.save(path)
