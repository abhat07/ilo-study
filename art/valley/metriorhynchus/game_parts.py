"""Helper steps for the game version, run by game.sh.
python game_parts.py parts DIR HIGHDIR | labels DIR | unfold DIR | pose IN.npy OUT.npy"""
import sys, numpy as np
import quad
from head import *
from body import FORE, HIND, blade
from build import model
from charts import tidy


def parts(D, H): quad.parts(D, H, model(), ER, tongue)


def unfold(D): quad.unfold(D)


def labels(D):
    """Trunk in two lengths, tail in two, the fluke, and the upper and under side of each paddle."""
    V, F, P, n, A, NA = quad.faces(D); m = model(); G = dict(zip(m.gn, m.groups_at(P).T)); x, y, z = A.T; u, v = skull_uv(A); sg = P[:, 1] >= 0
    L = np.select([x > .95, x < -4.25, x < -1.35], [13, 14, 6], 0)
    for g, B, first in (('fore', FORE, 2), ('hind', HIND, 4)): t = blade(A, B)[0]; k = (G[g] < .04) & (t > .18); L[k] = np.where(NA[k, 2] > 0, first, first + 1)
    fc = np.minimum.reduce([G[k] for k in SKULLISH]); hd = (fc < .04) & (u < 1740) & (x > 1.75); ln = mouth_lining(A, NA) > .5; jaw = G['jaw'] < G['skull']; L[hd] = np.where(jaw[hd] & (u[hd] < 1480), 9, 8); L[ln & hd] = np.where(jaw[ln & hd], 11, 12)
    lab, cc, nc = tidy(V, F, L * 2 + sg); np.savez(f'{D}/labels.npz', lab=lab, chart=cc, reach=(.018, .045), head=np.isin(lab // 2, (8, 9, 11, 12)), shelf=[(8, 2.0), (9, 1.8), (11, .7), (12, .7)])
    print('charts', nc, [(int(l) // 2, int(l) % 2, int((lab == l).sum())) for l in np.unique(lab)])


def pose_pts(a, b):
    from pose import pose, weights
    P = np.load(a).astype(float); m = model(); np.save(b, pose(P, weights(P, dict(zip(m.gn, m.groups_at(P).T)))).astype('f4'))


if __name__ == '__main__': {'parts': parts, 'labels': labels, 'unfold': unfold, 'pose': pose_pts}[sys.argv[1]](*sys.argv[2:])
