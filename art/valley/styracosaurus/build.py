"""Build the neutral Styracosaurus. python build.py OUTDIR [cell size] [region] [--fine x] [--smooth] [--scales a] [--groups]"""
import numpy as np, quad
from sdf import Model
from body import *
from head import *

REG = dict(all=((-2.72, 0, -.04), (4.02, .95, 3.45)), head=((1.95, 0, .60), (4.02, .95, 3.45)), hips=((-1.6, 0, -.04), (1.0, .8, 2.6)), feet=((-.3, .1, -.04), (2.2, .75, .45)))


def model(h=.0035, head=True):
    m = Model(); m.claws = []; add_trunk(m); add_hind(m); add_fore(m)
    if head: add_head(m, GAPE, h)
    return m


def want(P, m, f):
    g = dict(zip(m.gn, m.groups_at(P).T)); u, v = skull_uv(P); face = np.minimum.reduce([g[k] for k in SKULLISH]); w = np.full(len(P), f * 2.4)
    w = np.where(np.minimum(g['frill'], g['bones']) < .02, f * 1.6, w); w = np.where(np.minimum(g['spike'], g['nose']) < .02, f * 1.3, w); w = np.where((face < .03) & (u < 1050), f * 1.1, w); w = np.where((face < .03) & (np.hypot(u - EYE[0], v - EYE[1]) < 80), f * .7, w)
    w = np.where(P[:, 0] < -1.7, np.minimum(w, f * 1.7), w); return np.where(np.minimum.reduce([g[k] for k in m.gn if k[:3] in ('hto', 'fin')]) < .03, np.minimum(w, f * 1.5), w)


if __name__ == '__main__': quad.build(model, REG, want, ER, tongue)
