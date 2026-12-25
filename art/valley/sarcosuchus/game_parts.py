"""Helper steps for the game version, run by game.sh.
python game_parts.py parts DIR HIGHDIR | labels DIR | unfold DIR | pose IN.npy OUT.npy"""
import sys, numpy as np
import quad, head
from head import *
from body import ANK, ELB, HIP, K, KNEE, SHO, WRI, limb_side
from build import model
from charts import tidy


def parts(D, H): quad.parts(D, H, model(), ER, tongue)


def unfold(D): quad.unfold(D)


def labels(D):
    """The top of each foot has two charts of its own, inner and outer toes: with the leg on one chart, the unwrapping tore."""
    V, F, P, n, A, NA = quad.faces(D); m = model(); G = {k: q / K for k, q in zip(m.gn, m.groups_at(P).T)}; x, y, z = (A / K).T; u, v = (q / K for q in skull_uv(A)); low = lambda k: np.minimum.reduce([G[q] for q in G if q.startswith(k)]); sg = P[:, 1] >= 0
    L = np.select([x > 2.55, x > 1.0, x < -3.0, x < -1.75, x < -.45], [13, 14, 19, 18, 17], 0)
    for g, b, toe, first in (('hind', (HIP, KNEE, ANK), 'htoe', 1), ('fore', (SHO, ELB, WRI), 'fin', 5)):
        t1, t2, side = limb_side(A / K, b); k = (np.minimum(G[g], low(toe)) < .025) & ((t1 > .42) | (t2 > .02)) & (y > .42) & ((x < 1.3) == (first == 1)); foot = z < b[2][2] + .02; L[k] = np.where((side[k] > 0) | foot[k], first, first + 1); q = k & (z < b[2][2] + .06); L[q] = np.where(y[q] - b[2][1] > .21 * (x[q] - b[2][0]), 22, 20) + (first == 5); L[k & foot & (NA[:, 2] < -.10) & (z < .10)] = first + 2
    fc = np.minimum.reduce([G[k] for k in SKULLISH]); hd = (fc < .02) & (u < 1650); ln = mouth_lining(A, NA) > .5; jaw = G['jaw'] < G['skull']; L[hd] = np.where(jaw[hd] & (u[hd] < 1360), 9, 8); L[hd & ~jaw & (u < 260)] = 10; L[ln & hd] = np.where(jaw[ln & hd], 11, 12)
    lab, cc, nc = tidy(V, F, L * 2 + sg); np.savez(f'{D}/labels.npz', lab=lab, chart=cc, reach=(.017, .040), least=3, head=np.isin(lab // 2, (8, 9, 10, 11, 12)), shelf=[(8, 2.2), (10, 2.2), (9, 2.0), (11, .7), (12, .7)])
    print('charts', nc, [(int(l) // 2, int(l) % 2, int((lab == l).sum())) for l in np.unique(lab)])


def pose_pts(a, b):
    from pose import pose, weights
    P = np.load(a).astype(float); m = model(); np.save(b, pose(P, weights(P, dict(zip(m.gn, m.groups_at(P).T)))).astype('f4'))


if __name__ == '__main__': {'parts': parts, 'labels': labels, 'unfold': unfold, 'pose': pose_pts}[sys.argv[1]](*sys.argv[2:])
