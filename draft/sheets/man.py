"""the man under the helmet, from human.py with MAN=1, as a model that can be photographed"""
import sys, pickle, numpy as np
sys.path.insert(0, '/home/user/Game-and-Game/draft/make'); import bake
h = pickle.load(open('/home/user/film/models/man.pkl', 'rb')); R = np.tile(np.eye(3), (len(h['names']), 1, 1)); print(h['head'][h['names'].index('head')], max(p['v'][:, 1].max() for p in h['prims']))
bake.write('/home/user/film/models/man.glb', h['prims'], h['names'], h['par'], h['head'], [('pose', np.array([0., 1.]), np.array([R, R]), np.zeros((2, 3)))])
