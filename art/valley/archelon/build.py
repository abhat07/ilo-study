"""Build the neutral Archelon. python build.py OUTDIR [cell size] [region] [--fine x] [--smooth] [--scales a] [--groups]"""
import numpy as np, quad
from sdf import Model
from body import *
from head import *

REG = dict(all=((-2.05, 0, -.04), (2.5, 2.3, 1.1)), head=((1.2, 0, .1), (2.5, .5, .95)))


def model(h=.004, head=True):
    m = Model(); m.claws = []; add_trunk(m); add_flippers(m); add_shell(m)
    if head: add_head(m, GAPE, h)
    return m


def want(P, m, f):
    g = dict(zip(m.gn, m.groups_at(P).T)); u, v = skull_uv(P); face = np.minimum.reduce([g[k] for k in SKULLISH]); w = np.full(len(P), f * 1.4); w = np.where((face < .04) & (u < 760), f * .85, w)
    w = np.where((face < .04) & (np.hypot(u - EYE[0], v - EYE[1]) < 100), f * .5, w); return np.where(np.minimum(g['fore'], g['hind']) < .02, np.minimum(w, f), w)


if __name__ == '__main__': quad.build(model, REG, want, ER, tongue)
