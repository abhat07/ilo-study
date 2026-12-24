"""Build the neutral Psittacosaurus. python build.py OUTDIR [cell size] [region] [--fine x] [--smooth] [--scales a] [--groups]"""
import sys, numpy as np, quad
from sdf import Model
from feather import blades
from body import *
from head import *

REG = dict(all=((-3.98, 0, -.04), (3.14, .95, 2.52)), head=((2.05, 0, 1.55), (3.14, .60, 2.52)), feet=((-.35, .10, -.04), (.90, .65, .9)), front=((1.0, 0, .3), (2.4, .85, 2.2)), hips=((-1.6, 0, -.04), (1.0, .8, 2.4)))


def model(h=.003, head=True):
    m = Model(); m.claws = []; add_trunk(m); add_hind(m); add_arm(m)
    if head: add_head(m, GAPE, h)
    return m


def want(P, m, f):
    g = dict(zip(m.gn, m.groups_at(P).T)); u, v = skull_uv(P); face = np.minimum.reduce([g[k] for k in SKULLISH]); w = np.full(len(P), f * 1.45); w = np.where((face < .04) & (u < 760) & near(P), f * .75, w)
    w = np.where((face < .04) & near(P) & (np.hypot(u - EYE[0], v - EYE[1]) < 100), f * .42, w); w = np.where((face < .04) & near(P) & (u < 200), f * .55, w); return np.where(np.minimum.reduce([g[k] for k in m.gn if k[:3] in ('toe', 'fin')]) < .05, np.minimum(w, f * .9), w)


def settle(V, was=quad.settle):
    """The shared step lowers everything by 14 mm to press the soles flat; the eyes, tongue and bristles are not lowered with it. Above the feet the skin goes back up."""
    from skin import smoothstep as S
    V = was(V); V[:, 2] += .014 * S(.10, .45, V[:, 2]); return V


if __name__ == '__main__':
    quad.settle = settle; quad.build(model, REG, want, ER, tongue); lo, hi = (np.array(b) for b in REG[sys.argv[3]]); Q = [q for q in vanes() if lo[0] < q['root'][0] < hi[0]]
    if Q: V, F, U, K = blades(Q, 24, 5, True); np.savez(f'{sys.argv[1]}/vane.npz', V=V.astype('f4'), F=F.astype('i4'), U=U.astype('f4'), K=K)
