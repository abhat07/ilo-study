"""How near the claws, fingers and forearms come to the legs, the belly and the ground in every movement, measured on the skin itself.
python claws.py r.glb case.json ...      (metres; loose locks are left out)"""
import sys, json, numpy as np
from scipy.spatial import cKDTree
from measure import Skin
k = Skin(sys.argv[1]); W = np.zeros((len(k.P), len(k.names)), 'f4')
for i in range(4): np.add.at(W, (np.arange(len(k.P)), k.J[:, i]), k.W[:, i])
g = lambda *n: W[:, [i for i, m in enumerate(k.names) if any(m.startswith(q) for q in n)]].sum(1)
hand, fore = g('fin', 'hand') > .9, (g('fore') > .9) & (np.arange(len(k.P)) % 3 == 0); leg = (g('thigh', 'shin', 'knee', 'foot', 'ankle', 'toe', 'hip') > .6); trunk = (g('pelvis', 'spine', 'ribs', 'belly') > .9) & (k.P[:, 1] < 2.1)
for f in sys.argv[2:]:
    fr = json.load(open(f))['frames']; m = np.full(4, 9.)
    for i in range(0, len(fr), 6):
        V = k.pose(fr[i]); V = V[0] if isinstance(V, tuple) else V; L, T = cKDTree(V[leg]), cKDTree(V[trunk]); m = np.minimum(m, [L.query(V[hand])[0].min(), T.query(V[hand])[0].min(), L.query(V[fore])[0].min(), V[hand][:, 1].min()])
    print(f.split('/')[-1][:-5], 'hand to leg %.2f, hand to belly %.2f, forearm to leg %.2f, claws above ground %.2f' % tuple(m))
