"""What still pictures miss: sinking, legs passing through each other, sudden jumps, head steadiness.   python feel.py rigged.glb poses.json"""
import sys, json, numpy as np
from scipy.spatial import cKDTree
from measure import Skin, qmat
k = Skin(sys.argv[1]); d = json.load(open(sys.argv[2])); fr = d['frames']; fps = d['fps']; n = d['names']; ix = {c: i for i, c in enumerate(n)}; nm = sys.argv[2].split('/')[-1][:-5]
leg = [np.where((k.P[:, 1] < .95) & (k.P[:, 0] < .9) & (k.P[:, 2] * g > .02))[0] for g in (-1, 1)]; st = max(1, len(fr) // 130); lo = []; gap = []
for f in fr[::st]:
    A, B = (k.pose(f, i) for i in leg)
    for j, (V, s) in enumerate(((A, leg[0]), (B, leg[1]))): m = V[:, 1].argmin(); lo.append((V[m, 1], f['t'], 'LR'[j], round(f['u'][j], 2), n[k.J[s[m], 0]], round(f['toe'][j] * 57)))
    D = A[::3, None] - 0; q, i = cKDTree(B).query(A[::3]); gap.append((q.min(), f['t'], [round(u, 2) for u in f['u']], n[k.J[leg[0][::3][q.argmin()], 0]]))
lo.sort(); gap.sort(key=lambda g: g[0]); print(nm, '| sinking:', [(round(a * 1000), *r) for a, *r in lo[:4]]); print('   closest the legs come (mm):', [(round(g[0] * 1000), round(g[1], 2), *g[2:]) for g in gap[:3]])
Q = qmat(np.array([f['q'] for f in fr])); R = np.einsum('tnij,tnik->tnjk', Q[:-1], Q[1:]); w = np.stack([R[..., 2, 1] - R[..., 1, 2], R[..., 0, 2] - R[..., 2, 0], R[..., 1, 0] - R[..., 0, 1]], -1) / 2 * fps; acc = np.linalg.norm(np.diff(w, axis=0), axis=-1) * fps
o = np.argsort(-acc.max(0))[:6]; print('   sharpest jolts (rad/s2):', [(n[i], round(acc[:, i].max()), round(fr[acc[:, i].argmax() + 1]['t'], 2), [round(u, 2) for u in fr[acc[:, i].argmax() + 1]['u']]) for i in o])
P = np.array([f['p'] for f in fr]); h = len(fr) // 3; r = lambda c, a: round((P[h:, ix[c], a].max() - P[h:, ix[c], a].min()) * 1000); print('   travel up-down / side-side (mm): hips', r('pelvis', 1), r('pelvis', 2), '| chest', r('spine3', 1), r('spine3', 2), '| head', r('head', 1), r('head', 2), '| tail tip', r('tail10', 1), r('tail10', 2))
