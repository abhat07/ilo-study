"""Helper steps for the game version, run by game.sh.
python game_parts.py parts DIR HIGHDIR | labels DIR | unfold DIR | pose IN.npy OUT.npy"""
import sys, numpy as np
import quad, head
from head import *
from build import model
from charts import tidy


def parts(D, H): quad.parts(D, H, model(), ER, tongue)


def unfold(D): quad.unfold(D)


def labels(D):
    V, F, P, n, A, NA = quad.faces(D); m = model(); G = dict(zip(m.gn, m.groups_at(P).T)); x, y, z = A.T; u, v = skull_uv(A); low = lambda k: np.minimum.reduce([G[q] for q in G if q.startswith(k)]); sg = P[:, 1] >= 0
    L = np.zeros(len(F), int); L[x > 2.15] = 13; L[x < -1.3] = 14
    quad.leg_labels(L, A, NA, np.minimum(G['hind'], low('htoe')), 1.16, x < .95, [.07, .4, .6, .9, 1.15], [.322, .318, .315, .32, .34], 1, 4); quad.leg_labels(L, A, NA, np.minimum(G['fore'], low('fin')), 1.02, x >= .95, [.07, .4, .7, 1.0], [.262, .275, .295, .32], 5, 15)
    t, d = crest_t(u, v); fc = np.minimum.reduce([G[k] for k in SKULLISH]); cr = (G['crest'] < .012) & (t > .30) & (z > 2.5); hd = (fc < .012) & (u < 800) & ~cr; ln = mouth_lining(A, NA) > .5; jaw = G['jaw'] < G['skull']
    L[hd] = np.where(jaw[hd] & (u[hd] < 480), 9, 8); L[ln & hd] = np.where(jaw[ln & hd], 11, 12); L[cr] = 18
    lab, cc, nc = tidy(V, F, L * 2 + sg); np.savez(f'{D}/labels.npz', lab=lab, chart=cc, reach=(.010, .030), head=np.isin(lab // 2, (8, 9, 11, 12, 18)), shelf=[(8, 2.2), (9, 2.0), (11, .7), (12, .7), (18, 1.4)])
    print('charts', nc, [(int(l) // 2, int(l) % 2, int((lab == l).sum())) for l in np.unique(lab)])


def pose_pts(a, b):
    from pose import pose, weights
    P = np.load(a).astype(float); m = model(); w = weights(P, dict(zip(m.gn, m.groups_at(P).T))); lo = P[:, 2] < .2; w = np.where(lo & (P[:, 0] < .95), 1, w[0]), np.where(lo & (P[:, 0] >= .95), 1, w[1]), w[2]; np.save(b, pose(P, w).astype('f4'))


if __name__ == '__main__': {'parts': parts, 'labels': labels, 'unfold': unfold, 'pose': pose_pts}[sys.argv[1]](*sys.argv[2:])
