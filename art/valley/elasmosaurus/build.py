"""Build the neutral Elasmosaurus. python build.py OUTDIR [cell size] [region] [--fine x] [--smooth] [--scales a] [--groups]"""
import numpy as np, quad
from sdf import Model
from body import *
from head import *

REG = dict(all=((-2.95, 0, 1.1), (7.65, 2.1, 2.6)), head=((6.6, 0, 1.75), (7.65, .3, 2.35)))


def model(h=.003, head=True):
    m = Model(); m.claws = []; m.teeth = []; add_trunk(m); add_flippers(m)
    if head: add_head(m, GAPE, h); add_teeth(m)
    return m


def want(P, m, f):
    g = dict(zip(m.gn, m.groups_at(P).T)); u, v = skull_uv(P); face = np.minimum.reduce([g[k] for k in SKULLISH]); w = np.full(len(P), f * 1.5); w = np.where((face < .04) & (u < 500), f * .60, w)
    w = np.where((face < .04) & (np.hypot(u - EYE[0], v - EYE[1]) < 60), f * .38, w); w = np.where((face < .04) & (u < 120), f * .45, w); return np.where(np.minimum(g['fore'], g['hind']) < .02, np.minimum(w, f * 1.1), w)


if __name__ == '__main__':
    quad.settle = lambda V: V      # it never stands: pressing it to the ground would drop the skin 14 mm below its own eyes and teeth
    quad.build(model, REG, want, ER, tongue)
