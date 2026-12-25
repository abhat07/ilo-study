"""Build the neutral Sarcosuchus. python build.py OUTDIR [cell size] [region] [--fine x] [--smooth] [--scales a] [--groups]"""
import numpy as np, quad
from sdf import Model
from body import *
from head import *

REG = dict(all=((-5.06 * K, 0, -.04), (4.84 * K, 1.12 * K, 1.36 * K)), head=((2.7 * K, 0, .5 * K), (4.84 * K, .62 * K, 1.34 * K)), feet=((-.3 * K, .3 * K, -.04), (2.8 * K, 1.12 * K, .7 * K)))


def model(h=.004, head=True):
    m = Model(); m.claws = []; m.teeth = []; add_trunk(m); add_hind(m); add_fore(m); add_crest(m)
    if head: add_head(m, GAPE, h); add_teeth(m)
    return m


def want(P, m, f):
    g = dict(zip(m.gn, m.groups_at(P).T)); u, v = (q / K for q in skull_uv(P)); face = np.minimum.reduce([g[k] for k in SKULLISH]); w = np.full(len(P), f * 1.7); x = P[:, 0] / K
    w = np.where((face < .04) & (u < 1700), f * 1.05, w); w = np.where((face < .04) & (np.hypot(u - 1222, v - 196) < 100), f * .55, w); w = np.where((face < .04) & (u < 230), f * .9, w); w = np.where(g['crest'] < .02, f * 1.2, w)
    w = np.where((face < .04) & (np.hypot(u - 116, P[:, 1] / K * 1e3 - 30) < 50) & (v > 180), f * .5, w)
    return np.where(np.minimum.reduce([g[k] for k in m.gn if k[:3] in ('hto', 'fin')]) < .03, np.minimum(w, f * 1.1), w)


if __name__ == '__main__': quad.build(model, REG, want, ER, tongue)
