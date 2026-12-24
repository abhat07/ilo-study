"""Build the neutral Liopleurodon. python build.py OUTDIR [cell size] [region] [--fine x] [--smooth] [--scales a] [--groups]"""
import numpy as np, quad
from sdf import Model
from body import *
from head import *

REG = dict(all=((-2.86, 0, 1.18), (3.50, 1.62, 2.52)), head=((1.70, 0, 1.45), (3.50, .52, 2.42)))


def model(h=.005, head=True):
    m = Model(); m.claws = []; m.teeth = []; add_trunk(m); add_flippers(m)
    if head: add_head(m, GAPE, h); add_teeth(m)
    return m


def want(P, m, f):
    g = dict(zip(m.gn, m.groups_at(P).T)); u, v = skull_uv(P); face = np.minimum.reduce([g[k] for k in SKULLISH]); w = np.full(len(P), f * 1.5); w = np.where((face < .06) & (u < 1300), f * .72, w)
    w = np.where((face < .06) & (np.hypot(u - EYE[0], v - EYE[1]) < 115), f * .45, w); w = np.where((face < .06) & (u < 260), f * .6, w); return np.where((np.minimum(g['fore'], g['hind']) < .02) | (P[:, 0] < -1.9), np.minimum(w, f * 1.1), w)


if __name__ == '__main__':
    quad.settle = lambda V: V      # it never stands: pressing it to the ground would drop the skin 14 mm below its own eyes and teeth
    _s = quad.smooth; quad.smooth = lambda V, F, *a: ease(_s(V, F, *a), F, skull_uv(V)[0]) if a == (3,) else _s(V, F, *a)
    quad.build(model, REG, want, ER, tongue)
