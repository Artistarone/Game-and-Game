"""Writes a rigged, animated .glb by hand.

Every joint rests without rotation, so an animated joint's local rotation is
simply  inverse(global of the parent) * global of the joint,  where "global"
is the turn away from the rest pose.  Colours are stored as sRGB bytes; the
game's painted shader turns them back into light.
"""
import json, struct
import numpy as np

FLOAT, U8, U16, U32 = 5126, 5121, 5123, 5125


class Glb:
    def __init__(self):
        self.bin = bytearray()
        self.views, self.acc = [], []
        self.meshes, self.nodes, self.skins, self.anims, self.mats = [], [], [], [], []
        self.roots = []

    def _view(self, a, target=None):
        while len(self.bin) % 4:
            self.bin.append(0)
        v = {'buffer': 0, 'byteOffset': len(self.bin), 'byteLength': a.nbytes}
        if target:
            v['target'] = target
        self.bin += a.tobytes()
        self.views.append(v)
        return len(self.views) - 1

    def accessor(self, a, kind, comp, target=None, norm=False, bounds=False):
        d = {'bufferView': self._view(a, target), 'componentType': comp, 'count': len(a), 'type': kind}
        if norm:
            d['normalized'] = True
        if bounds:
            b = a.reshape(len(a), -1)
            d['min'] = [float(x) for x in b.min(0)]
            d['max'] = [float(x) for x in b.max(0)]
        self.acc.append(d)
        return len(self.acc) - 1

    def material(self, name):
        self.mats.append({'name': name, 'pbrMetallicRoughness': {'metallicFactor': 0.0, 'roughnessFactor': 0.9}})
        return len(self.mats) - 1

    def prim(self, m):
        at = {'POSITION': self.accessor(m['v'].astype('<f4'), 'VEC3', FLOAT, 34962, bounds=True),
              'NORMAL': self.accessor(m['n'].astype('<f4'), 'VEC3', FLOAT, 34962)}
        c = m.get('c')
        if c is not None:
            if c.shape[1] == 3:
                c = np.c_[c, np.ones(len(c))]
            at['COLOR_0'] = self.accessor((np.clip(c, 0, 1) * 255 + .5).astype('u1'), 'VEC4', U8, 34962, norm=True)
        for k in ('uv', 'uv2'):
            if m.get(k) is not None:
                at['TEXCOORD_0' if k == 'uv' else 'TEXCOORD_1'] = self.accessor(m[k].astype('<f4'), 'VEC2', FLOAT, 34962)
        if m.get('j') is not None:
            w = m['w'] / m['w'].sum(1, keepdims=True)
            at['JOINTS_0'] = self.accessor(m['j'].astype('<u2'), 'VEC4', U16, 34962)
            at['WEIGHTS_0'] = self.accessor(w.astype('<f4'), 'VEC4', FLOAT, 34962)
        return {'attributes': at, 'indices': self.accessor(m['f'].astype('<u4').reshape(-1), 'SCALAR', U32, 34963),
                'material': m['mat']}

    def mesh(self, name, prims):
        self.meshes.append({'name': name, 'primitives': [self.prim(m) for m in prims]})
        return len(self.meshes) - 1

    def node(self, **k):
        self.nodes.append(k)
        return len(self.nodes) - 1

    def skeleton(self, names, parents, heads):
        """heads: rest position of every joint in the model's space"""
        ids = []
        for i, n in enumerate(names):
            p = parents[i]
            t = heads[i] - (heads[p] if p >= 0 else 0)
            ids.append(self.node(name=n, translation=[float(x) for x in t]))
        for i, p in enumerate(parents):
            if p >= 0:
                self.nodes[ids[p]].setdefault('children', []).append(ids[i])
            else:
                self.roots.append(ids[i])
        m = np.tile(np.eye(4), (len(names), 1, 1))
        m[:, 3, :3] = -np.asarray(heads)          # column major
        self.skins.append({'joints': ids, 'inverseBindMatrices': self.accessor(m.astype('<f4').reshape(-1, 16), 'MAT4', FLOAT)})
        return ids, len(self.skins) - 1

    def animation(self, name, times, tracks):
        """tracks: list of (node, 'rotation'|'translation'|'scale', values)"""
        t = self.accessor(np.asarray(times, '<f4'), 'SCALAR', FLOAT, bounds=True)
        s, c = [], []
        for node, path, val in tracks:
            s.append({'input': t, 'output': self.accessor(np.asarray(val, '<f4'), 'VEC4' if path == 'rotation' else 'VEC3', FLOAT), 'interpolation': 'LINEAR'})
            c.append({'sampler': len(s) - 1, 'target': {'node': node, 'path': path}})
        self.anims.append({'name': name, 'samplers': s, 'channels': c})

    def save(self, path):
        d = {'asset': {'version': '2.0', 'generator': 'draft/make/gltf.py'}, 'scene': 0,
             'scenes': [{'nodes': self.roots}], 'nodes': self.nodes, 'meshes': self.meshes,
             'materials': self.mats, 'accessors': self.acc, 'bufferViews': self.views,
             'buffers': [{'byteLength': len(self.bin)}]}
        if self.skins: d['skins'] = self.skins
        if self.anims: d['animations'] = self.anims
        j = json.dumps(d, separators=(',', ':')).encode()
        j += b' ' * (-len(j) % 4)
        b = bytes(self.bin) + b'\0' * (-len(self.bin) % 4)
        with open(path, 'wb') as f:
            f.write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(j) + 8 + len(b)))
            f.write(struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(b), b'BIN\0') + b)


def mat_to_quat(R):
    """rotation matrices (...,3,3) -> quaternions (...,4) as x,y,z,w, neighbours on the same side"""
    from scipy.spatial.transform import Rotation
    q = Rotation.from_matrix(R.reshape(-1, 3, 3)).as_quat().reshape(R.shape[:-2] + (4,))
    if q.ndim == 2:
        for i in range(1, len(q)):
            if (q[i] * q[i - 1]).sum() < 0:
                q[i] = -q[i]
    return q
