"""Build the neutral Diplodocus. python build.py OUTDIR [cell size] [region] [--fine x] [--smooth] [--scales a] [--groups]"""
import numpy as np, quad
from sdf import Model
from body import *
from head import *

REG = dict(all=((-15.75, 0, -.04), (9.05, .86, 5.35)), head=((7.7, 0, 4.1), (9.05, .5, 5.4)), feet=((-.6, .1, -.04), (3.1, .9, 1.0)))


def model(h=.004, head=True):
    m = Model(); m.claws = []; add_trunk(m); add_hind(m); add_fore(m); add_spines(m)
    if head: add_head(m, GAPE, h); add_teeth(m)
    return m


def want(P, m, f):
    g = dict(zip(m.gn, m.groups_at(P).T)); u, v = skull_uv(P); face = np.minimum.reduce([g[k] for k in SKULLISH]); w = np.full(len(P), f * 3.2); w = np.where((P[:, 0] > 6.6) | (P[:, 0] < -5) | (P[:, 2] < 1.1), f * 2.2, w); w = np.where(g['spine'] < .02, f * 1.8, w)
    w = np.where((face < .04) & (u < 640), f * 1.1, w); w = np.where((face < .04) & (np.hypot(u - EYE[0], v - EYE[1]) < 75), f * .42, w); return np.where(np.minimum.reduce([g[k] for k in m.gn if k[:3] in ('hto', 'fin')]) < .04, np.minimum(w, f * 1.5), w)


if __name__ == '__main__': quad.build(model, REG, want, ER, tongue)
