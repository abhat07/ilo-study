"""Build the neutral Metriorhynchus. python build.py OUTDIR [cell size] [region] [--fine x] [--smooth] [--scales a] [--groups]"""
import numpy as np, quad
from sdf import Model
from body import *
from head import *

REG = dict(all=((-5.5, 0, .9), (3.85, 1.2, 2.85)), head=((1.7, 0, 1.2), (3.85, .8, 2.65)))


def model(h=.006, head=True):
    m = Model(); m.claws = []; m.teeth = []; add_trunk(m); add_flippers(m)
    if head: add_head(m, GAPE, h); add_teeth(m)
    return m


def want(P, m, f):
    g = dict(zip(m.gn, m.groups_at(P).T)); u, v = skull_uv(P); face = np.minimum.reduce([g[k] for k in SKULLISH]); w = np.full(len(P), f * 1.5); w = np.where((face < .08) & (u < 1760), f * .72, w)
    w = np.where((face < .08) & (np.hypot(u - EYE[0], v - EYE[1]) < 150), f * .42, w); w = np.where((face < .08) & (u < 250), f * .6, w); return np.where((np.minimum(g['fore'], g['hind']) < .03) | (P[:, 0] < -4.1), np.minimum(w, f * 1.1), w)


if __name__ == '__main__':
    quad.settle = lambda V: V      # it never stands: pressing it to the ground would drop the skin 14 mm below its own eyes and teeth
    quad.build(model, REG, want, ER, tongue)
