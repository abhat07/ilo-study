"""Helper steps for the game version, run by game.sh.
python game_parts.py parts DIR HIGHDIR | labels DIR | unfold DIR | pose IN.npy OUT.npy"""
import sys, numpy as np
import quad, head
from head import *
from body import HIP, KNEE, ANK, SHO, ELB, WRI, limb_side
from build import model
from charts import tidy


def parts(D, H): quad.parts(D, H, model(), ER, tongue)


def unfold(D): quad.unfold(D)


def labels(D):
    """The neck and tail are cut into short lengths at the neck-bone joints, so each length gets its own fair share of the picture."""
    V, F, P, n, A, NA = quad.faces(D); m = model(); G = dict(zip(m.gn, m.groups_at(P).T)); x, y, z = A.T; u, v = skull_uv(A); low = lambda k: np.minimum.reduce([G[q] for q in G if q.startswith(k)]); sg = P[:, 1] >= 0
    L = np.select([x > 7.36, x > 5.92, x > 4.40, x > 2.75, x < -2.7, x < -.75], [16, 15, 14, 13, 18, 17], 0)
    for g, b, toe, first in (('hind', (HIP, KNEE, ANK), 'htoe', 1), ('fore', (SHO, ELB, WRI), 'fin', 5)):
        t1, t2, side = limb_side(A, b); k = (np.minimum(G[g], low(toe)) < .025) & ((t1 > .42) | (t2 > .02)) & (y > .36) & ((x < 1.4) == (first == 1)); foot = z < b[2][2] + .02; L[k] = np.where((side[k] > 0) | foot[k], first, first + 1); L[k & foot & (NA[:, 2] < -.35)] = first + 2
    fc = np.minimum.reduce([G[k] for k in SKULLISH]); hd = (fc < .02) & (u < 690) & (x > 9); ln = mouth_lining(A, NA) > .5; jaw = G['jaw'] < G['skull']; L[hd] = np.where(jaw[hd] & (u[hd] < 500), 9, 8); L[ln & hd] = np.where(jaw[ln & hd], 11, 12)
    lab, cc, nc = tidy(V, F, L * 2 + sg); np.savez(f'{D}/labels.npz', lab=lab, chart=cc, reach=(.010, .030), head=np.isin(lab // 2, (8, 9, 11, 12)), shelf=[(8, 2.2), (9, 2.0), (11, .7), (12, .7)])
    print('charts', nc, [(int(l) // 2, int(l) % 2, int((lab == l).sum())) for l in np.unique(lab)])


def pose_pts(a, b):
    from pose import pose, weights
    P = np.load(a).astype(float); m = model(); np.save(b, pose(P, weights(P, dict(zip(m.gn, m.groups_at(P).T)))).astype('f4'))


if __name__ == '__main__': {'parts': parts, 'labels': labels, 'unfold': unfold, 'pose': pose_pts}[sys.argv[1]](*sys.argv[2:])
