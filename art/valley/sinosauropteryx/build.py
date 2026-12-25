"""Build the neutral Sinosauropteryx (about eight times life size). python build.py OUTDIR [cell size] [region] [--fine x] [--smooth] [--scales a] [--groups]"""
import sys, numpy as np, quad
from sdf import Model
from feather import blades
from body import *
from head import *

REG = dict(all=((-4.95, 0, -.04), (3.05, .60, 2.62)), head=((1.6, 0, 1.6), (3.05, .40, 2.62)), feet=((-.30, .02, -.04), (.62, .40, .85)), front=((.8, 0, .75), (1.9, .50, 2.2)))


def model(h=.0035, head=True):
    m = Model(); m.claws = []; m.teeth = []; add_trunk(m); add_hind(m); add_arm(m)
    if head: add_head(m, GAPE, h); add_teeth(m)
    return m


def want(P, m, f):
    g = dict(zip(m.gn, m.groups_at(P).T)); u, v = skull_uv(P); face = np.minimum.reduce([g[k] for k in SKULLISH]); w = np.full(len(P), f * 1.45); w = np.where((face < .04) & (u < 780), f * .75, w)
    w = np.where((face < .04) & (np.hypot(u - EYE[0], v - EYE[1]) < 100), f * .45, w); w = np.where((face < .04) & (u < 130), f * .55, w); return np.where(np.minimum.reduce([g[k] for k in m.gn if k[:3] in ('toe', 'fin')]) < .04, np.minimum(w, f * .7), w)


def settle(V, was=quad.settle):
    """The shared step lowers everything by 14 mm to press the soles flat; the eyes, tongue and loose locks are not lowered with it. Above the feet the skin goes back up."""
    from skin import smoothstep as S
    V = was(V); V[:, 2] += .014 * S(.10, .45, V[:, 2]); return V


if __name__ == '__main__':
    quad.settle = settle; quad.build(model, REG, want, ER, tongue); lo, hi = (np.array(b) for b in REG[sys.argv[3]]); Q = [q for q in vanes() if lo[0] < q['root'][0] < hi[0]]
    if Q: V, F, U, K = blades(Q, 40, 13, True); V[:, 2] = np.maximum(V[:, 2], .02); np.savez(f'{sys.argv[1]}/vane.npz', V=V.astype('f4'), F=F.astype('i4'), U=U.astype('f4'), K=K)
