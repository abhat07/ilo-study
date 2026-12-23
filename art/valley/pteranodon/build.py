"""Build the neutral Pteranodon. python build.py OUTDIR [cell size] [region] [--fine x] [--smooth] [--scales a] [--groups]"""
import sys, numpy as np, quad
from sdf import Model
from body import *
from head import *

REG = dict(all=((-1.12, 0, .78), (1.92, 1.50, 1.92)), head=((.70, 0, 1.05), (1.92, .2, 1.92)), trunk=((-1.12, 0, .78), (.9, .62, 1.4)))


def model(h=.0022, head=True):
    m = Model(); m.claws = []; add_trunk(m); add_arm(m); add_leg(m)
    if head: add_head(m, GAPE, h)
    m.claws = [(c[0] + np.array([0, 0, .008]), *c[1:]) for c in m.claws]; return m      # the shared steps lower every claw by 8 mm


def want(P, m, f):
    g = dict(zip(m.gn, m.groups_at(P).T)); u, v = skull_uv(P); face = np.minimum.reduce([g[k] for k in SKULLISH]); w = np.full(len(P), f * 1.35); w = np.where((face < .02) & (P[:, 0] > .3), f * .9, w)
    w = np.where((face < .03) & (np.hypot(u - EYE[0], v - EYE[1]) < 56), f * .40, w); w = np.where((face < .02) & (u < 200), f * .5, w); fine = np.minimum.reduce([g[k] for k in m.gn if k[:3] in ('toe', 'fin', 'web')]); return np.where(fine < .01, f * .55, w)


if __name__ == '__main__':
    quad.settle = lambda V: V      # modelled in the air, so no soles to press flat
    quad.build(model, REG, want, ER, tongue); V, F, U, W = wing(3); n = len(V); np.savez(f'{sys.argv[1]}/vane.npz', V=np.vstack([V, V * [1, -1, 1]]).astype('f4'), F=np.vstack([F, F[:, ::-1] + n]).astype('i4'), U=np.vstack([U, U]).astype('f4'))
