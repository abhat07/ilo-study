"""How close the crest comes to the neck and back.   python crest.py rigged.glb poses.json ..."""
import sys, json, numpy as np
from scipy.spatial import cKDTree
from measure import Skin
k = Skin(sys.argv[1]); P = k.P; hd = k.W[np.arange(len(P)), k.W.argmax(1)] * (k.J[np.arange(len(P)), k.W.argmax(1)] == k.names.index('head'))
tip = np.where((hd > .99) & (P[:, 0] < 2.95) & (P[:, 1] > 2.6))[0]; back = np.where((hd < .5) & (P[:, 0] < 3.1) & (P[:, 0] > .8) & (P[:, 1] > 1.8))[0]; torn = np.where((P[:, 1] > 2.65) & (P[:, 0] > 2.2) & (P[:, 0] < 3.2) & (hd < .99) & (hd > 0))[0]
for f in sys.argv[2:]:
    best = min(((lambda d: (d.min(), fr['t']))(cKDTree(k.pose(fr, back)).query(k.pose(fr, tip))[0]) for fr in json.load(open(f))['frames'][::15])); print(f.split('/')[-1], 'crest clears the back by at least %.0f cm (at %.1f s)' % (best[0] * 100, best[1]))
print('crest points', len(tip), 'at rest', round(float(cKDTree(P[back]).query(P[tip])[0].min()) * 100), 'cm; points of the crest not wholly with the head', len(torn))
