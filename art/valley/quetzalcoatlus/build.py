"""Build the neutral Quetzalcoatlus. python build.py OUTDIR [cell size] [region] [--fine x] [--smooth] [--scales a] [--groups]"""
import sys, numpy as np, quad
from sdf import Model
from body import *
from head import *

REG = dict(all=((-.50, 0, -.04), (4.75, .70, 4.80)), head=((2.45, 0, 3.4), (4.75, .30, 4.80)), feet=((-.15, .05, -.04), (1.45, .70, .5)))


def model(h=.005, head=True):
    m = Model(); m.claws = []; add_trunk(m); add_hind(m); add_fore(m)
    if head: add_head(m, GAPE, h)
    return m


def want(P, m, f):
    g = dict(zip(m.gn, m.groups_at(P).T)); u, v = skull_uv(P); face = np.minimum.reduce([g[k] for k in SKULLISH]); w = np.full(len(P), f * 1.9); w = np.where((face < .03) & (P[:, 0] > 2.4), f * 1.15, w)
    w = np.where((face < .04) & (np.hypot(u - EYE[0], v - EYE[1]) < 80), f * .55, w); w = np.where((face < .03) & (u < 220) & (P[:, 0] > 2.4), f * .8, w); return np.where(np.minimum.reduce([g[k] for k in m.gn if k[:3] in ('hto', 'fin')]) < .02, np.minimum(w, f * .9), w)


def sides(k): V, F, U = thin(k); n = len(V); return np.vstack([V, V * [1, -1, 1]]), np.vstack([F, F[:, ::-1] + n]), np.vstack([U, U])


def settle(V, was=quad.settle):
    """The shared step lowers everything by 14 mm to press the soles flat; the eyes, tongue and wings are not lowered with it. Above the feet the skin goes back up."""
    from skin import smoothstep as S
    V = was(V); V[:, 2] += .014 * S(.10, .45, V[:, 2]); return V


if __name__ == '__main__': quad.settle = settle; quad.build(model, REG, want, ER, tongue); V, F, U = sides(6); np.savez(f'{sys.argv[1]}/vane.npz', V=V.astype('f4'), F=F.astype('i4'), U=U.astype('f4'))
