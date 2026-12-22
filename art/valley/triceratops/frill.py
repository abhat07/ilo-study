"""Does the frill (or any stiff part of the head) cut into the neck and shoulders?  python frill.py rigged.glb poses.json ...
Signed gap in mm from each head point to the nearest moving skin: negative means inside the body."""
import sys, json, numpy as np
from scipy.spatial import cKDTree
from measure import Skin
k = Skin(sys.argv[1]); h = k.names.index('head'); wh = (k.W * (k.J == h)).sum(1); jw = (k.W * (k.J == k.names.index('jaw'))).sum(1); body = np.arange(len(k.P)) < k.body
hd = np.where(body & (wh > .99) & (k.P[:, 0] < 3.35))[0]; bd = np.where(body & (wh < .5) & (jw < .05) & (k.P[:, 0] > .9))[0]


def gaps(f):
    V, N = k.pose(f, normals=True) if f else (k.P, k.N); d, i = cKDTree(V[bd]).query(V[hd], k=4, distance_upper_bound=.40); ok = np.isfinite(d[:, 3]); s = np.full(len(hd), np.inf)
    s[ok] = np.median(((V[hd][ok][:, None] - V[bd][i[ok]]) * N[bd][i[ok]]).sum(-1), 1); return s


rest = gaps(None); free = rest > .025                                              # points that already touch the neck at rest are where the frill grows out of it
for p in sys.argv[2:]:
    fr = json.load(open(p))['frames']; r = []
    for q in range(0, len(fr), 6): s = np.where(free, gaps(fr[q]), np.inf); m = s.argmin(); r.append((s[m], (s < 0).sum(), fr[q]['t'], (k.P[hd[m]] * [1, 1, -1]).round(2).tolist(), q))
    r.sort(key=lambda a: a[0]); print(p.split('/')[-1], '| tightest gap (mm):', [(round(a * 1000), f'{n} points inside', round(t, 1), 'at x, up, left', w, 'frame', q) for a, n, t, w, q in r[:3]], '| frames with any inside:', sum(a[1] > 0 for a in r), 'of', len(r))
