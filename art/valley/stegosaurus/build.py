"""Build the neutral Stegosaurus. python build.py OUTDIR [cell size] [region] [--fine x] [--smooth] [--scales a] [--groups]"""
import numpy as np, quad
from plates import Plated, dist
from body import *
from head import *

REG = dict(all=((-3.75, 0, -.04), (3.32, .70, 3.02)), head=((2.45, 0, .95), (3.32, .5, 1.8)), feet=((-.3, .1, -.04), (1.6, .7, .5)))


def model(h=.003, head=True):
    m = Plated(); m.claws = []; add_trunk(m); add_hind(m); add_fore(m); add_spikes(m)
    if head: add_head(m, GAPE, h)
    m.seal(); return m


def want(P, m, f):
    g = dict(zip(m.gn, m.groups_at(P).T)); u, v = skull_uv(P); face = np.minimum.reduce([g[k] for k in SKULLISH]); w = np.full(len(P), f * 2.4)
    w = np.where(g['plate'] < .02, f * 1.7, w); w = np.where(g['spike'] < .02, f * 1.4, w); w = np.where((face < .03) & (u < 520), f * .9, w); w = np.where((face < .03) & (np.hypot(u - EYE[0], v - EYE[1]) < 50), f * .5, w)
    w = np.where((P[:, 0] < -2.3) | (P[:, 0] > 2.2), np.minimum(w, f * 1.6), w)
    return np.where(np.minimum.reduce([g[k] for k in m.gn if k[:3] in ('hto', 'fin')]) < .03, np.minimum(w, f * 1.3), w)


if __name__ == '__main__': quad.build(model, REG, want, ER, tongue)
