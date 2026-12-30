"""The CC0 body of the MakeHuman project (as carried by the PyPI package `anny`):
mesh, shape controls, skeleton and skin weights.  Space: metres, Y up, Z forward, X to the figure's left."""
import gzip, json, os
import numpy as np

SRC = os.environ.get('MPFB2', '/home/user/film/mpfb2')


def base(uv=False):
    v, faces, g = [], {}, None
    vt, ft = [], {}
    for l in open(f'{SRC}/3dobjs/base.obj'):
        if l.startswith('v '):
            v.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('g '):
            g = l.split()[1]
        elif l.startswith('f '):
            faces.setdefault(g, []).append([int(x.split('/')[0]) - 1 for x in l.split()[1:]])
            ft.setdefault(g, []).append([int(x.split('/')[1]) - 1 for x in l.split()[1:]])
        elif l.startswith('vt '):
            vt.append([float(x) for x in l.split()[1:3]])
    return (np.array(v), faces, np.array(vt), ft) if uv else (np.array(v), faces)


def target(name):
    i, d = [], []
    p = f'{SRC}/targets/{name}.target.gz'
    for l in gzip.open(p, 'rt'):
        if l.strip() and l[0] != '#':
            a = l.split(); i.append(int(a[0])); d.append([float(x) for x in a[1:4]])
    return np.array(i, int), np.array(d, float).reshape(-1, 3)


def shape(v, controls):
    v = v.copy()
    for name, k in controls.items():
        i, d = target(name)
        v[i] += d * k
    return v


def groups():
    g = json.load(open(f'{SRC}/mesh_metadata/basemesh_vertex_groups.json'))
    return {k: np.concatenate([np.arange(a, b + 1) for a, b in r]) for k, r in g.items()}


def rig(v, which='game_engine'):
    r = json.load(open(f'{SRC}/rigs/standard/rig.{which}.json'))
    b = r.get('bones', r)
    g = groups()
    def at(e):
        if e['strategy'] == 'CUBE':
            return v[g[e['cube_name']]].mean(0)
        if e['strategy'] == 'VERTEX':
            return v[e['vertex_index']]
        if e['strategy'] == 'MEAN':
            return v[e['vertex_indices']].mean(0)
        d = e['default_position']
        return np.array([d[0], d[2], -d[1]]) * 10
    names = [n for n in b if n != 'Root']
    order = []
    def add(n):
        if n in order or n == 'Root' or not n: return
        add(b[n].get('parent')); order.append(n)
    for n in names: add(n)
    par = [order.index(b[n]['parent']) if b[n].get('parent') in order else -1 for n in order]
    return order, par, np.array([at(b[n]['head']) for n in order]), np.array([at(b[n]['tail']) for n in order])


def weights(names, count, which='game_engine'):
    w = json.load(open(f'{SRC}/rigs/standard/weights.{which}.json'))['weights']
    W = np.zeros((count, len(names)))
    for i, n in enumerate(names):
        for vi, x in w.get(n, []):
            W[int(vi), i] = x
    s = W.sum(1, keepdims=True); s[s == 0] = 1
    return W / s
