"""Build the neutral Spinosaurus (two-thirds life size). python build.py OUTDIR [cell size] [region: all|head|hips|foot|hand|front]"""
import sys, os, time, numpy as np
from sdf import *
from body import *
from head import *

from sculpt import GAPE
REG = dict(all=((-4.50, 0, -.04), (4.07, .52, 2.88)), head=((2.45, 0, 1.2), (4.07, .3, 2.34)), hips=((-1.4, 0, -.04), (1.0, .5, 1.9)),
           foot=((-.2, .06, -.04), (.62, .40, .60)), hand=((1.4, 0, .3), (2.2, .5, 1.4)), front=((.6, 0, .3), (3.0, .52, 2.88)))


def model(h=.0025, head=True):
    m = Model()
    add_trunk(m)
    add_leg(m)
    add_arm(m)
    if head:
        add_head(m, GAPE, h)
    return m


def settle(V):
    """Press the soles softly onto the ground (height 0)."""
    z = V[:, 2] - .010; k = .030
    V[:, 2] = np.where(z < k, k * np.exp(np.clip((z - k) / k * 1.6, -20, 0)) * (z < k), z)
    lo = k * np.exp(-1.6 * 1.35)
    V[:, 2] -= lo * np.clip((k - z) / k, 0, 1.0)
    return V


def extras(m, out):
    P = dict(teeth=teeth(GAPE), eye=eyeball(m.eye), tongue=tongue(GAPE), claw=claws(m))
    for n, (v, f) in P.items():
        if n == 'claw': v = v.copy(); v[:, 2] = np.maximum(v[:, 2] - .010 * (v[:, 0] < .9), .001)
        np.savez(f'{out}/{n}.npz', V=v.astype('f4'), F=f.astype('i4'))


if __name__ == '__main__':
    out, h, reg = sys.argv[1], float(sys.argv[2]) if len(sys.argv) > 2 else .01, (sys.argv + ['', '', 'all'])[3] if len(sys.argv) > 3 else 'all'
    os.makedirs(out, exist_ok=True); t = time.time()
    m = model(); teeth(GAPE)
    V, F = m.mesh(*REG[reg], h)
    V, F, c = largest(V, F)
    V = smooth(V, F, 3)
    fine = float(sys.argv[sys.argv.index('--fine') + 1]) if '--fine' in sys.argv else 0
    if fine:
        def want(P):
            g = dict(zip(m.gn, m.groups_at(P).T))
            hd = np.minimum(np.minimum(g['skull'], g['jaw']), g['cheek'])
            t = np.full(len(P), fine * 2.1)
            t = np.where((hd < .03) & (P[:, 0] > HIP - 1.05), fine, t)
            t = np.where((g['sail'] < .02) & (P[:, 2] > np.interp(HIP - P[:, 0], SP[:, 0], SP[:, 1])), np.minimum(t, fine * 1.8), t)
            ex = np.minimum.reduce([g[k] for k in m.gn if k[:3] in ('toe', 'fin')])
            return np.where(ex < .04, np.minimum(t, fine * 1.5), t)
        V, F = refine(V, F, want, projector(m))
        V = smooth(V, F, 2)
    if '--smooth' not in sys.argv:
        import sculpt
        if reg in ('all', 'hips'):
            b = sculpt.Brush(V, F); sculpt.ribs(b); sculpt.folds(b, None)
            V = b.apply()
        if reg in ('all', 'head'):
            b = sculpt.Brush(V, F); sculpt.face(b, GAPE)
            V = b.apply()
        G = dict(zip(m.gn, m.groups_at(V).T))
        V = V + normals(V, F) * sculpt.fields(V, normals(V, F), G)[:, None]
        if '--scales' in sys.argv:
            N = normals(V, F)
            h, cell, bd, rnd, line = sculpt.scale_layer(V, N, G, float(sys.argv[sys.argv.index('--scales') + 1]))
            np.savez(f'{out}/cells.npz', cell=cell.astype('i4'), bd=bd.astype('f4'), rnd=rnd.astype('f4'), line=line.astype('f4'), base=V.astype('f4'), N=N.astype('f4'), h=h.astype('f4'))
            V = V + N * h[:, None]
    V = settle(smooth(V, F, 1))
    np.savez(f'{out}/skin.npz', V=V.astype('f4'), F=F.astype('i4'))
    extras(m, out)
    np.savez(f'{out}/groups.npz', G=m.groups_at(V).astype('f4'), names=np.array(m.gn)) if '--groups' in sys.argv else None
    print(reg, len(V), len(F), 'pieces', c, 'bounds', V.min(0).round(3), V.max(0).round(3), round(time.time() - t, 1), 's')
