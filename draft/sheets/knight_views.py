"""the knight in his four postures, his gear one by one, and the whole of him for the game"""
import sys, pickle, json, numpy as np
sys.path.insert(0, '/home/user/Game-and-Game/draft/make')
import knight as N, bake
prims, names, par, head = N.make(); G = '/home/user/film/models'; P = N.poses(names, par, head)
def write(path, pick, *pose):
    sel = [{k: v for k, v in p.items() if k not in ('tag', 'part')} for p in prims if pick(p)]; bake.write(path, sel, names, par, head, [(n if len(pose) > 1 else 'pose', np.array([0., 1.]), np.array([P[n][0]] * 2), np.array([P[n][1]] * 2)) for n in pose])
T = lambda *t: (lambda p: p['tag'] in t)
write(f'{G}/knight_front.glb', T('body', 'swords'), 'front'); write(f'{G}/knight_side.glb', T('body'), 'side'); write(f'{G}/knight_back.glb', T('body', 'back'), 'calm'); write(f'{G}/knight_hero.glb', T('body', 'one'), 'hero')
write(f'{G}/kg_helmet.glb', lambda p: p.get('part') in ('helmet', 'hcollar'), 'calm'); write(f'{G}/kg_belt.glb', lambda p: p.get('part') == 'belt' and p['v'][:, 1].max() < 1.25, 'calm'); write(f'{G}/kg_shield.glb', T('shield'), 'calm'); write(f'{G}/kg_arm.glb', lambda p: p.get('part') == 'vambrace_l' and p['tag'] == 'body', 'side'); write(f'{G}/kg_sword.glb', T('one'), 'flat')
write('/home/user/Game-and-Game/draft/game/models/knight.glb', T('body', 'one'), 'calm', 'hero', 'side')
