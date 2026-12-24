"""Build the neutral Ichthyosaurus. python build.py OUTDIR [cell size] [region] [--fine x] [--smooth] [--scales a] [--groups]"""
import numpy as np, quad
from sdf import Model
from body import *
from head import *

REG = dict(all=((-4.75, 0, .6), (3.3, 1.2, 3.45)), head=((1.4, 0, 1.2), (3.3, .8, 2.75)))


def model(h=.006, head=True):
    m = Model(); m.claws = []; m.teeth = []; add_trunk(m); add_flippers(m)
    if head: add_head(m, GAPE, h); add_teeth(m)
    return m


def want(P, m, f):
    g = dict(zip(m.gn, m.groups_at(P).T)); u, v = skull_uv(P); face = np.minimum.reduce([g[k] for k in SKULLISH]); w = np.full(len(P), f * 1.5); w = np.where((face < .08) & (u < 1480), f * .72, w)
    w = np.where((face < .08) & (np.hypot(u - EYE[0], v - EYE[1]) < 190), f * .5, w); w = np.where((face < .08) & (u < 250), f * .6, w); return np.where((np.minimum(g['fore'], g['hind']) < .03) | (P[:, 0] < -3.4), np.minimum(w, f * 1.1), w)


if __name__ == '__main__':
    quad.settle = lambda V: V      # it never stands: pressing it to the ground would drop the skin 14 mm below its own eyes and teeth
    quad.build(model, REG, want, ER, tongue)
