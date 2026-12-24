"""Build the neutral Rhamphorhynchus. python build.py OUTDIR [cell size] [region] [--fine x] [--smooth] [--scales a] [--groups]"""
import sys, numpy as np, quad
from sdf import Model
from body import *
from head import *

REG = dict(all=((-2.08, 0, .82), (1.24, .86, 1.30)), head=((.52, 0, .92), (1.24, .16, 1.30)), trunk=((-.92, 0, .82), (.7, .86, 1.3)))


def model(h=.0022, head=True):
    m = Model(); m.claws = []; m.teeth = []; add_trunk(m); add_arm(m); add_leg(m)
    if head: add_head(m, GAPE, h); add_teeth(m)
    m.claws = [(c[0] + np.array([0, 0, .008]), *c[1:]) for c in m.claws]; return m      # the shared steps lower every claw by 8 mm


def want(P, m, f):
    g = dict(zip(m.gn, m.groups_at(P).T)); u, v = skull_uv(P); face = np.minimum.reduce([g[k] for k in SKULLISH]); w = np.full(len(P), f * 1.35); w = np.where((face < .02) & (P[:, 0] > .55), f * .9, w)
    w = np.where((face < .03) & (np.hypot(u - EYE[0], v - EYE[1]) < 70), f * .40, w); w = np.where((face < .02) & (u < 420), f * .5, w); fine = np.minimum.reduce([g[k] for k in m.gn if k[:3] in ('toe', 'fin', 'web')]); w = np.where((g['tail'] < .01) & (P[:, 0] < -.7), f * .8, w); return np.where(fine < .01, f * .55, w)


if __name__ == '__main__':
    quad.settle = lambda V: V      # modelled in the air, so no soles to press flat
    quad.build(model, REG, want, ER, tongue); V, F, U, W = wing(3); n = len(V); v, f, u = vane(3); np.savez(f'{sys.argv[1]}/vane.npz', V=np.vstack([V, V * [1, -1, 1], v]).astype('f4'), F=np.vstack([F, F[:, ::-1] + n, f + 2 * n]).astype('i4'), U=np.vstack([U, U, u]).astype('f4'))
