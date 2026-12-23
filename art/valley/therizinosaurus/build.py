"""Build the neutral Therizinosaurus. python build.py OUTDIR [cell size] [region] [--fine x] [--smooth] [--scales a] [--groups]"""
import sys, numpy as np, quad
from sdf import Model
from feather import blades
from body import *
from head import *

REG = dict(all=((-4.36, 0, -.04), (4.22, 1.12, 4.95)), head=((2.9, 0, 3.9), (4.22, .4, 4.95)), feet=((-.35, .15, -.04), (1.1, .9, .9)), front=((.6, 0, .6), (2.3, 1.15, 3.2)))


def model(h=.004, head=True):
    m = Model(); m.claws = []; add_trunk(m); add_hind(m); add_arm(m)
    if head: add_head(m, GAPE, h)
    return m


def want(P, m, f):
    g = dict(zip(m.gn, m.groups_at(P).T)); u, v = skull_uv(P); face = np.minimum.reduce([g[k] for k in SKULLISH]); w = np.full(len(P), f * 1.45); w = np.where((face < .04) & (u < 740), f * .60, w)
    w = np.where((face < .04) & (np.hypot(u - EYE[0], v - EYE[1]) < 80), f * .34, w); w = np.where((face < .04) & (u < 130), f * .45, w); return np.where(np.minimum.reduce([g[k] for k in m.gn if k[:3] in ('toe', 'fin')]) < .05, np.minimum(w, f * .9), w)


if __name__ == '__main__':
    quad.build(model, REG, want, ER, tongue); lo, hi = (np.array(b) for b in REG[sys.argv[3]]); Q = [q for q in vanes() if lo[0] < q['root'][0] < hi[0]]; V, F, U, K = blades(Q, 40, 13, True); V[:, 2] = np.maximum(V[:, 2], .02); np.savez(f'{sys.argv[1]}/vane.npz', V=V.astype('f4'), F=F.astype('i4'), U=U.astype('f4'), K=K)
