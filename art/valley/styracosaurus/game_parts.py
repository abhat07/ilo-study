"""Helper steps for the game version, run by game.sh.
python game_parts.py parts DIR HIGHDIR | labels DIR | unfold DIR | pose IN.npy OUT.npy"""
import sys, numpy as np
import quad
from head import *
from build import model
from charts import tidy


def parts(D, H): quad.parts(D, H, model(), ER, tongue)


def unfold(D): quad.unfold(D)


def labels(D):
    from sculpt import zones
    V, F, P, n, A, NA = quad.faces(D); m = model(); G = dict(zip(m.gn, m.groups_at(P).T)); x, y, z = A.T; u, v = skull_uv(A); Z = zones(A, NA, G); low = lambda k: np.minimum.reduce([G[q] for q in G if q.startswith(k)]); sg = P[:, 1] >= 0
    L = np.zeros(len(F), int); L[x < -1.35] = 14
    quad.leg_labels(L, A, NA, np.minimum(G['hind'], low('htoe')), 1.16, x < .95, [.09, .33, .57, .85, 1.12, 1.26], [.354, .349, .353, .365, .374, .368], 1, 4, .085); quad.leg_labels(L, A, NA, np.minimum(G['fore'], low('fin')), .88, x >= .95, [.08, .285, .49, .71, .91], [.389, .394, .426, .457, .446], 5, 15, .085)
    fc = np.minimum.reduce([G[k] for k in SKULLISH]); hd = (fc < .016) & (u < 1090); ln = mouth_lining(A, NA) > .5; jaw = G['jaw'] < G['skull']; L[hd] = np.where(jaw[hd] & (u[hd] < 760), 9, 8)
    f = (Z['frill'] > .5) & ((Z['q'] > .2) | (Z['front'] < .5)); L[f] = np.where(Z['front'][f] > .5, 16, 17); L[ln & hd] = np.where(jaw[ln & hd], 11, 12)
    up = NA[:, 0] * SK[1, 0] + NA[:, 2] * SK[1, 1]; s = (Z['sk'] < 3) & (G['spike'] < .010) & (Z['sa'] > .24); L[s] = 20 + 2 * Z['sk'][s].astype(int) + (NA[s, 0] * SK[0, 0] + NA[s, 2] * SK[0, 1] > .15)       # long spikes: seams down the edges
    k = (G['nose'] < .012) & (Z['na'] > .16); L[k] = 26                                                                                                                                                                   # nose horn: a left and a right half
    lab, cc, nc = tidy(V, F, L * 2 + sg, 40)
    for l in (32, 33, 34, 35):                                                         # a frill side can come in two pieces: the smaller gets its own name, so each is packed by itself
        c = np.unique(cc[lab == l])
        if len(c) > 1: big = max(c, key=lambda i: (cc == i).sum()); lab[(lab == l) & (cc != big)] = l + 24
    np.savez(f'{D}/labels.npz', lab=lab, chart=cc, reach=(.012, .036), head=np.isin(lab // 2, (8, 9, 11, 12, 16, 17, 20, 21, 22, 23, 24, 25, 26, 28, 29)), shelf=[(8, 1.5), (9, 1.1), (16, .85), (28, .85), (17, .45), (29, .45), (20, .75), (21, .75), (22, .7), (23, .7), (24, .7), (25, .7), (26, .85), (11, .35), (12, .35)])
    print('charts', nc, [(int(l) // 2, int(l) % 2, int((lab == l).sum())) for l in np.unique(lab)])


def pose_pts(a, b):
    from pose import pose, weights
    P = np.load(a).astype(float); m = model(); w = weights(P, dict(zip(m.gn, m.groups_at(P).T))); lo = P[:, 2] < .25; w = np.where(lo & (P[:, 0] < .95), 1, w[0]), np.where(lo & (P[:, 0] >= .95), 1, w[1]), w[2]; np.save(b, pose(P, w).astype('f4'))


if __name__ == '__main__': {'parts': parts, 'labels': labels, 'unfold': unfold, 'pose': pose_pts}[sys.argv[1]](*sys.argv[2:])
