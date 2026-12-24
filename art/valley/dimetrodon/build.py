"""Build the neutral Dimetrodon (two and a half times life size). python build.py OUTDIR [cell size] [region] [--fine x] [--smooth] [--scales a] [--groups]"""
import sys, numpy as np, quad
from sdf import Model
from body import *
from head import *

REG = dict(all=((-3.35, 0, -.04), (4.25, 1.20, 3.80)), head=((2.7, 0, .5), (4.25, .5, 1.75)), feet=((-.3, 0, -.04), (2.7, 1.2, .9)))


def model(h=.004, head=True):
    m = Model(); m.claws = []; m.teeth = []; add_trunk(m); add_sail(m); add_hind(m); add_fore(m)
    if head: add_head(m, GAPE, h); add_teeth(m)
    return m


def want(P, m, f):
    g = dict(zip(m.gn, m.groups_at(P).T)); u, v = skull_uv(P); face = np.minimum.reduce([g[k] for k in SKULLISH]); w = np.full(len(P), f * 1.5); w = np.where((face < .04) & (u < 1000), f * .85, w)
    w = np.where((face < .04) & (np.hypot(u - EYE[0], v - EYE[1]) < 110), f * .5, w); w = np.where((face < .04) & (u < 180), f * .7, w); return np.where(np.minimum.reduce([g[k] for k in m.gn if k[:3] in ('hto', 'fin')]) < .04, np.minimum(w, f), w)


if __name__ == '__main__':
    quad.build(model, REG, want, ER, tongue)
