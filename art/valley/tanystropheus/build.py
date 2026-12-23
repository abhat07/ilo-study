"""Build the neutral Tanystropheus (three times life size). python build.py OUTDIR [cell size] [region] [--fine x] [--smooth] [--scales a] [--groups]"""
import sys, numpy as np, quad
from sdf import Model
from body import *
from head import *

REG = dict(all=((-6.0, 0, -.04), (10.1, 1.75, 2.95)), head=((8.6, 0, 2.0), (10.1, .4, 2.95)), feet=((-.3, .6, -.04), (2.9, 1.75, .9)), front=((1.4, 0, -.04), (4.4, 1.2, 1.7)))


def model(h=.004, head=True):
    m = Model(); m.claws = []; m.teeth = []; add_trunk(m); add_hind(m); add_fore(m)
    if head: add_head(m, GAPE, h); add_teeth(m)
    return m


def want(P, m, f):
    g = dict(zip(m.gn, m.groups_at(P).T)); u, v = skull_uv(P); face = np.minimum.reduce([g[k] for k in SKULLISH]); w = np.full(len(P), f * 1.5); w = np.where((face < .04) & (u < 700), f * .85, w)
    w = np.where((face < .04) & (np.hypot(u - EYE[0], v - EYE[1]) < 92), f * .5, w); w = np.where((face < .04) & (u < 160), f * .65, w); return np.where(np.minimum.reduce([g[k] for k in m.gn if k[:3] in ('hto', 'fin')]) < .04, np.minimum(w, f), w)


if __name__ == '__main__':
    quad.build(model, REG, want, ER, tongue)
