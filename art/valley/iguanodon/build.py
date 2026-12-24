"""Build the neutral Iguanodon. python build.py OUTDIR [cell size] [region] [--fine x] [--smooth] [--scales a] [--groups]"""
import numpy as np, quad
from sdf import Model
from body import *
from head import *

REG = dict(all=((-5.0, 0, -.04), (4.1, .72, 2.98)), head=((2.3, 0, 1.9), (4.1, .4, 2.98)), feet=((-.45, .05, -.04), (2.0, .68, .8)))


def model(h=.004, head=True):
    m = Model(); m.claws = []; add_trunk(m); add_hind(m); add_fore(m)
    if head: add_head(m, GAPE, h)
    return m


def want(P, m, f):
    g = dict(zip(m.gn, m.groups_at(P).T)); u, v = skull_uv(P); face = np.minimum.reduce([g[k] for k in SKULLISH]); w = np.full(len(P), f * 1.6); w = np.where((face < .04) & (u < 900), f * .85, w)
    w = np.where((face < .04) & (np.hypot(u - EYE[0], v - EYE[1]) < 72), f * .45, w); w = np.where((face < .04) & (u < 230) & (v < 240), f * .62, w); return np.where(np.minimum.reduce([g[k] for k in m.gn if k[:3] in ('hto', 'fin')]) < .04, np.minimum(w, f), w)


if __name__ == '__main__': quad.build(model, REG, want, ER, tongue)
