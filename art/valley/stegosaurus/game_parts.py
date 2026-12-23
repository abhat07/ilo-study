"""Helper steps for the game version, run by game.sh.
python game_parts.py parts DIR HIGHDIR | labels DIR | unfold DIR | pose IN.npy OUT.npy"""
import sys, numpy as np
import quad, head, plates
from head import *
from build import model
from charts import tidy


def parts(D, H): quad.parts(D, H, model(), ER, tongue)


def unfold(D): quad.unfold(D)


def labels(D):
    from sculpt import zones
    V, F, P, n, A, NA = quad.faces(D); m = model(); G = dict(zip(m.gn, m.groups_at(P).T)); x, y, z = A.T; u, v = skull_uv(A); Z = zones(P, n, G); low = lambda k: np.minimum.reduce([G[q] for q in G if q.startswith(k)]); sg = P[:, 1] >= 0
    L = np.zeros(len(F), int); L[x < -1.35] = 14
    quad.leg_labels(L, A, NA, np.minimum(G['hind'], low('htoe')), .82, x < .75, [.07, .4, .6, .78, .9], [.313, .322, .33, .337, .333], 1, 4); quad.leg_labels(L, A, NA, np.minimum(G['fore'], low('fin')), .74, x >= .75, [.07, .24, .42, .6, .76], [.334, .336, .35, .362, .355], 5, 15)
    fc = np.minimum.reduce([G[k] for k in SKULLISH]); hd = (fc < .010) & (u < 450); ln = mouth_lining(A, NA) > .5; jaw = G['jaw'] < G['skull']; L[hd] = np.where(jaw[hd] & (u[hd] < 300), 9, 8); L[ln & hd] = np.where(jaw[ln & hd], 11, 12)
    s = (G['spike'] < .012) & (Z['sa'] > .06) & (x < -2.95); L[s] = np.where(NA[s, 2] > -.2, 18, 19) + 10 * Z['sk'][s].astype(int)
    lab = L * 2 + sg; p = (G['plate'] < .012) & (Z['pt'] > .03); i = Z['pid'].astype(int); mid = np.array([plates.middle(a, b) for a, b in zip(np.maximum(i, 0), P[:, 2])]); lab[p] = 200 + i[p] * 2 + (P[p, 1] > mid[p])   # both faces of every plate are charts of their own
    lab, cc, nc = tidy(V, F, lab, lambda l: np.where(l >= 200, 4, 60))
    np.savez(f'{D}/labels.npz', lab=lab, chart=cc, least=3, reach=(.008, .022), head=np.isin(lab // 2, (8, 9, 11, 12, 18, 19, 28, 29)) | (lab >= 200), shelf=[(8, 2.6), (9, 2.2), (11, .8), (12, .8), (18, 1.), (19, .8), (28, 1.), (29, .8)] + [(100 + i, 1.) for i in range(plates.N)])
    print('charts', nc, [(int(l) // 2, int(l) % 2, int((lab == l).sum())) for l in np.unique(lab)])


def pose_pts(a, b):
    from pose import pose, weights
    P = np.load(a).astype(float); m = model(); w = weights(P, dict(zip(m.gn, m.groups_at(P).T))); lo = P[:, 2] < .2; w = np.where(lo & (P[:, 0] < .75), 1, w[0]), np.where(lo & (P[:, 0] >= .75), 1, w[1]), w[2]; np.save(b, pose(P, w).astype('f4'))


if __name__ == '__main__': {'parts': parts, 'labels': labels, 'unfold': unfold, 'pose': pose_pts}[sys.argv[1]](*sys.argv[2:])
