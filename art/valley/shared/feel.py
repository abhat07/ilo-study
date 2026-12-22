"""What still pictures miss: sinking, legs passing through each other, sudden jumps, head steadiness.   python feel.py rigged.glb poses.json"""
import sys, json, numpy as np
from scipy.spatial import cKDTree
from itertools import combinations
from measure import Skin, qmat
from checks import LEGS, TRAVEL
k = Skin(sys.argv[1]); d = json.load(open(sys.argv[2])); fr = d['frames']; fps = d['fps']; n = d['names']; ix = {c: i for i, c in enumerate(n)}; nm = sys.argv[2].split('/')[-1][:-5]
leg = [np.where(f(k.P))[0] for f in LEGS]; st = max(1, len(fr) // 130); lo = []; gap = []
for f in fr[::st]:
    A = [k.pose(f, i) for i in leg]
    for j, (V, s) in enumerate(zip(A, leg)): m = V[:, 1].argmin(); lo.append((V[m, 1], f['t'], j, round(f['u'][j], 2), n[k.J[s[m], 0]], round(f['toe'][j] * 57)))
    for a, b in combinations(range(len(leg)), 2): q, i = cKDTree(A[b]).query(A[a][::3]); gap.append((q.min(), f['t'], (a, b), [round(u, 2) for u in f['u']], n[k.J[leg[a][::3][q.argmin()], 0]]))
lo.sort(); gap.sort(key=lambda g: g[0]); print(nm, '| sinking:', [(round(a * 1000), *r) for a, *r in lo[:4]]); print('   closest the legs come (mm):', [(round(g[0] * 1000), round(g[1], 2), *g[2:]) for g in gap[:3]])
Q = qmat(np.array([f['q'] for f in fr])); R = np.einsum('tnij,tnik->tnjk', Q[:-1], Q[1:]); w = np.stack([R[..., 2, 1] - R[..., 1, 2], R[..., 0, 2] - R[..., 2, 0], R[..., 1, 0] - R[..., 0, 1]], -1) / 2 * fps; acc = np.linalg.norm(np.diff(w, axis=0), axis=-1) * fps
o = np.argsort(-acc.max(0))[:6]; print('   sharpest jolts (rad/s2):', [(n[i], round(acc[:, i].max()), round(fr[acc[:, i].argmax() + 1]['t'], 2), [round(u, 2) for u in fr[acc[:, i].argmax() + 1]['u']]) for i in o])
P = np.array([f['p'] for f in fr]); h = len(fr) // 3; r = lambda c, a: round((P[h:, ix[c], a].max() - P[h:, ix[c], a].min()) * 1000); print('   travel up-down / side-side (mm):', ' | '.join(f'{a} {r(j, 1)} {r(j, 2)}' for a, j in TRAVEL.items()))
