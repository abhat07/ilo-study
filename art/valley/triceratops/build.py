"""Build the neutral Triceratops. python build.py OUTDIR [cell size] [region: all|head|frill|hips|chest|feet] [--fine x] [--smooth] [--scales a] [--groups]"""
import sys, os, time, numpy as np
from sdf import *
from body import *
from head import *
from bits import eyeball

GAPE = 1.5
REG = dict(all=((-2.92, 0, -.04), (5.26, .92, 3.36)), head=((2.40, 0, .85), (5.26, .92, 3.36)), hips=((-1.8, 0, -.04), (1.1, .92, 3.1)), face=((3.2, 0, 1.1), (4.5, .62, 2.6)), chest=((1.1, 0, -.04), (3.2, .92, 3.1)), feet=((-.3, .1, -.04), (2.5, .85, .5)))


def model(h=.0035, head=True):
    m = Model(); m.claws = []
    add_trunk(m); add_hind(m); add_fore(m)
    if head: add_head(m, GAPE, h)
    return m


def settle(V):
    """Press the soles softly onto the ground (height 0)."""
    z = V[:, 2] - .014; k = .040
    V[:, 2] = np.where(z < k, k * np.exp(np.clip((z - k) / k * 1.6, -20, 0)) * (z < k), z)
    V[:, 2] -= k * np.exp(-1.6 * 1.35) * np.clip((k - z) / k, 0, 1.0)
    return V


def extras(m, out):
    for n, (v, f) in dict(eye=eyeball(m.eye, ER), tongue=tongue(GAPE), claw=claws(m)).items():
        if n == 'claw': v = v.copy(); v[:, 2] = np.maximum(v[:, 2] - .008, .001)
        np.savez(f'{out}/{n}.npz', V=v.astype('f4'), F=f.astype('i4'))


if __name__ == '__main__':
    A = sys.argv; out, h, reg = A[1], float(A[2]), A[3]; opt = lambda n, d=0: float(A[A.index(n) + 1]) if n in A else d
    os.makedirs(out, exist_ok=True); t = time.time(); m = model()
    V, F = m.mesh(*REG[reg], h); V, F, c = largest(V, F); V = smooth(V, F, 3); fine = opt('--fine')
    if fine:
        def want(P):
            g = dict(zip(m.gn, m.groups_at(P).T))
            u, v = skull_uv(P)
            face = np.minimum.reduce([g[k] for k in ('skull', 'jaw', 'cheek', 'nose')])
            w = np.full(len(P), fine * 2.6)
            w = np.where(np.minimum(g['frill'], g['bones']) < .02, fine * 1.7, w); w = np.where((g['horn'] < .02), fine * 1.4, w)
            w = np.where((face < .03) & (u < 1400), fine * 1.2, w); w = np.where((face < .03) & (np.hypot(u - EYE[0], v - EYE[1]) < 95), fine * .8, w)
            return np.where(np.minimum.reduce([g[k] for k in m.gn if k[:3] in ('hto', 'fin')]) < .04, np.minimum(w, fine * 1.6), w)
        V, F = refine(V, F, want, projector(m)); V = smooth(V, F, 2)
    if '--smooth' not in A:
        import sculpt
        V = sculpt.sculpt(V, F, m, out, opt('--scales'))
    V = settle(smooth(V, F, 1))
    np.savez(f'{out}/skin.npz', V=V.astype('f4'), F=F.astype('i4')); extras(m, out)
    if '--groups' in A: np.savez(f'{out}/groups.npz', G=m.groups_at(V).astype('f4'), names=np.array(m.gn))
    vol = np.einsum('ij,ij->', V[F[:, 0]], np.cross(V[F[:, 1]], V[F[:, 2]])) / 6
    print(reg, len(V), len(F), 'pieces', c, 'bounds', V.min(0).round(3), V.max(0).round(3), 'volume', round(float(vol), 2), 'm3', round(time.time() - t, 1), 's')
