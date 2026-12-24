"""Helper steps for the game version, run by game.sh.
python game_parts.py parts DIR HIGHDIR | labels DIR | unfold DIR | pose IN.npy OUT.npy"""
import sys, numpy as np
import quad
from body import ALL, DIR, K, KIND, ROOT
from head import *
from build import model
from charts import tidy


def parts(D, H): quad.parts(D, H, model(), ER, tongue)


def unfold(D): quad.unfold(D)


def labels(D):
    from sculpt import zones
    V, F, P, n, A, NA = quad.faces(D); m = model(); G = dict(zip(m.gn, m.groups_at(P).T)); x, y, z = A.T / K; u, v = skull_uv(A); Z = zones(P, n, G); low = lambda k: np.minimum.reduce([G[q] for q in G if q.startswith(k)]); sg = P[:, 1] >= 0
    L = np.zeros(len(F), int); L[x < -1.0] = 14; at = lambda *q: [w * K for w in q]
    quad.leg_labels(L, A, NA, np.minimum(G['hind'], low('htoe')), .42 * K, x < .62, at(.045, .16, .26, .35, .46), at(.373, .375, .377, .390, .395), 1, 4); quad.leg_labels(L, A, NA, np.minimum(G['fore'], low('fin')), .40 * K, x >= .62, at(.045, .155, .27, .36, .44), at(.382, .386, .403, .418, .418), 5, 15)
    fc = np.minimum.reduce([G[k] for k in SKULLISH]); hd = (fc < .010) & (u < 440); ln = mouth_lining(A, NA) > .5; jaw = G['jaw'] < G['skull']; L[hd] = np.where(jaw[hd] & (u[hd] < 300), 9, 8); L[ln & hd] = np.where(jaw[ln & hd], 11, 12); L[(Z['sd'] > 0) & (L == 0)] = 16
    lab = L * 2 + sg; i = Z['who'].astype(int); from_axis = np.einsum('ij,ij->i', A / K - ROOT[i], np.cross(DIR[i], [1., 0, 0])); p = (G['spike'] < .010) & (Z['up'] > .12) & (KIND[i] != 2) & (ALL[i, 2] > .07); lab[p] = 200 + i[p] * 4 + 2 * (from_axis[p] > 0) + sg[p]          # tall spikes: an outer and an inner face each
    lab, cc, nc = tidy(V, F, lab, lambda l: np.where(l >= 200, 6, 60))
    np.savez(f'{D}/labels.npz', lab=lab, chart=cc, least=3, reach=(.008, .022), head=np.isin(lab // 2, (8, 9, 11, 12)) | (lab >= 200), shelf=[(8, 2.4), (9, 2.0), (11, .8), (12, .8)] + [(100 + k, .9) for k in range(2 * len(ALL))])
    print('charts', nc, [(int(l) // 2, int(l) % 2, int((lab == l).sum())) for l in np.unique(lab)])


def pose_pts(a, b):
    from pose import pose, weights
    P = np.load(a).astype(float); m = model(); w = weights(P, dict(zip(m.gn, m.groups_at(P).T))); lo = P[:, 2] < .2; w = np.where(lo & (P[:, 0] < .87), 1, w[0]), np.where(lo & (P[:, 0] >= .87), 1, w[1]), w[2]; np.save(b, pose(P, w).astype('f4'))


if __name__ == '__main__': {'parts': parts, 'labels': labels, 'unfold': unfold, 'pose': pose_pts}[sys.argv[1]](*sys.argv[2:])
