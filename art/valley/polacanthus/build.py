"""Build the neutral Polacanthus. python build.py OUTDIR [cell size] [region] [--fine x] [--smooth] [--scales a] [--groups]"""
import numpy as np, quad
from sdf import Model
from body import *
from head import *

REG = dict(all=((-2.72 * K, 0, -.04), (2.56 * K, .84 * K, 1.60 * K)), head=((2.0 * K, 0, .30 * K), (2.56 * K, .3 * K, .95 * K)), feet=((-.2 * K, .1, -.04), (1.5 * K, .8, .5)))


def model(h=.003, head=True):
    m = Model(); m.claws = []; add_trunk(m); add_hind(m); add_fore(m); add_armour(m)
    if head: add_head(m, GAPE, h)
    return m


def want(P, m, f):
    g = dict(zip(m.gn, m.groups_at(P).T)); u, v = skull_uv(P); face = np.minimum.reduce([g[k] for k in SKULLISH]); w = np.full(len(P), f * 2.2); x = P[:, 0] / K
    w = np.where(g['spike'] < .02, f * 1.4, w); w = np.where((face < .03) & (u < 520), f * .9, w); w = np.where((face < .03) & (np.hypot(u - EYE[0], v - EYE[1]) < 50), f * .5, w)
    w = np.where((x < -1.2) | (x > 1.8), np.minimum(w, f * 1.6), w); w = np.where((x > -.36) & (x < .64) & (P[:, 2] > .8 * K), np.minimum(w, f * 1.7), w)
    return np.where(np.minimum.reduce([g[k] for k in m.gn if k[:3] in ('hto', 'fin')]) < .03, np.minimum(w, f * 1.3), w)


if __name__ == '__main__': quad.build(model, REG, want, ER, tongue)
