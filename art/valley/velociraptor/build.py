"""Build the neutral Velociraptor (four times life size). python build.py OUTDIR [cell size] [region] [--fine x] [--smooth] [--scales a] [--groups]"""
import sys, numpy as np, quad
from sdf import Model
from feather import blades
from body import *
from head import *

REG = dict(all=((-4.5, 0, -.04), (3.15, .75, 2.75)), head=((1.7, 0, 1.75), (3.15, .4, 2.75)), feet=((-.3, .1, -.04), (.75, .5, .75)), front=((-.2, 0, .3), (2.6, .75, 2.7)))


def model(h=.004, head=True):
    m = Model(); m.claws = []; m.teeth = []; add_trunk(m); add_hind(m); add_arm(m)
    if head: add_head(m, GAPE, h); add_teeth(m)
    return m


def want(P, m, f):
    g = dict(zip(m.gn, m.groups_at(P).T)); u, v = skull_uv(P); face = np.minimum.reduce([g[k] for k in SKULLISH]); w = np.full(len(P), f * 1.5); w = np.where((face < .04) & (u < 900), f * .85, w)
    w = np.where((face < .04) & (np.hypot(u - EYE[0], v - EYE[1]) < 92), f * .5, w); w = np.where((face < .04) & (u < 160), f * .65, w); return np.where(np.minimum.reduce([g[k] for k in m.gn if k[:3] in ('toe', 'fin')]) < .04, np.minimum(w, f), w)


if __name__ == '__main__':
    quad.build(model, REG, want, ER, tongue); lo, hi = (np.array(b) for b in REG[sys.argv[3]]); Q = [q for q in vanes() if lo[0] < q['root'][0] < hi[0]]; V, F, U, K = blades(Q, 60, 25, True); V[:, 2] = np.maximum(V[:, 2], .02); np.savez(f'{sys.argv[1]}/vane.npz', V=V.astype('f4'), F=F.astype('i4'), U=U.astype('f4'), K=K)
