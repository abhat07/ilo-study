"""Temporary review stance, applied to every piece after the neutral build. Nothing here changes the master.
python pose.py INDIR OUTDIR [yaw=..] [pitch=..]"""
import sys, os, numpy as np
from skin import smoothstep as S
from bits import rot, bend

HIND = dict(top=(.02, 1.98), mid=(.52, 1.16), low=(.03, .42), out=1.)       # hip, knee, ankle; the knee points forwards
FORE = dict(top=(1.98, 1.72), mid=(1.72, 1.00), low=(1.89, .36), out=-1.)   # shoulder, elbow, wrist; the elbow points backwards
NECK = np.array([(1.95, 2.00), (2.35, 2.05), (2.80, 2.11), (3.26, 2.15)])
TAIL = np.array([(-.55, 2.00), (-.90, 1.87), (-1.3, 1.59), (-1.7, 1.28), (-2.1, 1.08), (-2.5, .985), (-2.8, .92)])
HEAD = ('frill', 'bones', 'skull', 'nose', 'horn', 'jaw', 'cheek')


def weights(P, G):
    x, z = P[:, 0], P[:, 2]; low = lambda k: np.minimum.reduce([G[n] for n in G if n.startswith(k)])
    h = S(.22, -.02, np.minimum(G['hind'], low('htoe'))) * S(-.95, -.35, x) * (x < 1.25); f = S(.20, -.02, np.minimum(G['fore'], low('fin'))) * S(1.15, 1.45, x)
    return h, f, S(.10, .0, np.minimum.reduce([G[k] for k in HEAD])) * S(2.25, 2.45, x)


def leg(P, w0, side, dx, J, tip=30):
    """Slide one foot dx along the ground, still flat; a two-bone solve moves knee and hip (elbow and shoulder)."""
    H, K, A = (np.array(J[k], float) for k in ('top', 'mid', 'low')); A2 = A + [dx, .02 * abs(dx)]
    a, b = np.linalg.norm(K - H), np.linalg.norm(A - K); c = min(np.linalg.norm(A2 - H), a + b - .002); u = (A2 - H) / np.linalg.norm(A2 - H); g = (a * a - b * b + c * c) / (2 * c)
    K2 = H + u * g + J['out'] * np.array([-u[1], u[0]]) * np.sqrt(max(a * a - g * g, 0)); ang = lambda p, q: (np.arctan2(q[1], q[0]) - np.arctan2(p[1], p[0]) + np.pi) % (2 * np.pi) - np.pi
    th, sh = ang(K - H, K2 - H), ang(A - K, A2 - K2); q = P[:, [0, 2]]; z = q[:, 1]
    M = lambda t, c0, c1: np.stack([np.cos(t) * (q[:, 0] - c0[0]) - np.sin(t) * (q[:, 1] - c0[1]) + c1[0], np.sin(t) * (q[:, 0] - c0[0]) + np.cos(t) * (q[:, 1] - c0[1]) + c1[1]], 1)
    top = S(H[1] + .45, H[1] - .35, z); kn, an = S(.16, -.16, z - K[1]), S(.12, -.14, z - A[1])
    r = M(th * top, H, H); r = r * (1 - kn)[:, None] + M(sh, K, K2) * kn[:, None]; r = r * (1 - an)[:, None] + (q + [dx, 0]) * an[:, None]
    m = (w0 * (P[:, 1] * side > 0) * S(.0, .14, P[:, 1] * side))[:, None]; out = P.copy(); out[:, [0, 2]] = q * (1 - m) + r * m; return out


def pose(P, w, yaw=20, pitch=-9, roll=-4, tail=-24, step=1.):
    wh, wf, hd = w; P0 = P
    P = leg(P, wh, 1, -.15 * step, HIND); P = leg(P, wh, -1, .21 * step, HIND); P = leg(P, wf, 1, .15 * step, FORE); P = leg(P, wf, -1, -.15 * step, FORE)
    # neck bends along its length; everything that is skull or frill turns with its end as one piece
    e = np.r_[NECK[-1], 0]; pr = np.array([e[0], 0, e[1]]) + np.array([[.5, 0, .2], [1.0, 0, .2], [.5, .3, .2], [.5, 0, .7]]); q = bend(pr, NECK, yaw, pitch, roll)
    M = np.linalg.solve((pr[1:] - pr[0]), (q[1:] - q[0])); head = (P0 - pr[0]) @ M + q[0]
    P = bend(P, NECK, yaw, pitch, roll) * (1 - hd)[:, None] + head * hd[:, None]
    tw = S(-.35, -.62, P0[:, 0])[:, None]
    return P * (1 - tw) + bend(P, TAIL, tail, 5) * tw


if __name__ == '__main__':
    src, dst = sys.argv[1:3]; os.makedirs(dst, exist_ok=True); kw = {k: float(v) for k, v in (a.split('=') for a in sys.argv[3:])}
    g = np.load(f'{src}/groups.npz'); G = dict(zip(g['names'], g['G'].T))
    for n in ('skin', 'eye', 'tongue', 'claw'):
        d = dict(np.load(f'{src}/{n}.npz')); V = d['V'].astype(float); o = np.ones(len(V))
        w = weights(V, G) if n == 'skin' else ((V[:, 0] < 1.2) * o, (V[:, 0] > 1.2) * o, 0 * o) if n == 'claw' else (0 * o, 0 * o, o)
        d['V'] = pose(V, w, **kw).astype('f4'); np.savez(f'{dst}/{n}.npz', **d)
