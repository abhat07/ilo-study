"""Temporary review pose, applied to every piece after the neutral build. Nothing here changes the master.
python pose.py INDIR OUTDIR"""
import sys, os, numpy as np
from skin import smoothstep
from bits import rot, bend
from sculpt import NECK
from body import HIP
from scipy.interpolate import CubicSpline
from scipy.spatial import cKDTree


JL = dict(hip=(0, 1.78), knee=(.46, 1.10), ankle=(-.03, .52), ball=(.10, .10))


def leg_pose(P, side, dx, w0):
    """Move one foot by dx along the ground, keeping it flat; two-bone solve for hip, knee, ankle."""
    H, K, A, B = (np.array(JL[k], float) for k in ('hip', 'knee', 'ankle', 'ball'))
    A2 = A + [dx, .012 * abs(dx) / .1]
    ft = -dx * 38                                       # the long foot tips a little as the leg swings
    r = lambda v, a: np.array([v[0] * np.cos(a) - v[1] * np.sin(a), v[0] * np.sin(a) + v[1] * np.cos(a)])
    A2 = B + [dx, 0] + r(A - B, np.radians(ft))
    a, b = np.linalg.norm(K - H), np.linalg.norm(A - K); c = np.linalg.norm(A2 - H); c = min(c, a + b - .001)
    u = (A2 - H) / c; h = (a * a - b * b + c * c) / (2 * c); K2 = H + u * h + np.array([-u[1], u[0]]) * np.sqrt(max(a * a - h * h, 0))
    ang = lambda p, q: np.arctan2(q[1], q[0]) - np.arctan2(p[1], p[0])
    th, sh = ang(K - H, K2 - H), ang(A - K, A2 - K2)
    q = P[:, [0, 2]]; z = q[:, 1]
    hipw = smoothstep(2.05, 1.25, z)
    kn = smoothstep(.10, -.10, (q - K) @ (np.array([.35, .94]))); an = smoothstep(.10, -.10, z - A[1]); ba = smoothstep(.05, -.03, z - .16)
    M = lambda ang_, c0, c1: np.stack([np.cos(ang_) * (q[:, 0] - c0[0]) - np.sin(ang_) * (q[:, 1] - c0[1]) + c1[0], np.sin(ang_) * (q[:, 0] - c0[0]) + np.cos(ang_) * (q[:, 1] - c0[1]) + c1[1]], 1)
    thigh = M(th * hipw, H, H); shin = M(np.full(len(P), sh), K, K2); foot = M(np.full(len(P), np.radians(ft)), A, A2); toes = q + [dx, 0]
    r_ = thigh * (1 - kn)[:, None] + shin * kn[:, None]
    r_ = r_ * (1 - an)[:, None] + foot * an[:, None]
    r_ = r_ * (1 - ba)[:, None] + toes * ba[:, None]
    m = w0 * (P[:, 1] * side > 0) * smoothstep(-.0, .10, P[:, 1] * side)
    out = P.copy(); out[:, [0, 2]] = q * (1 - m)[:, None] + r_ * m[:, None]
    return out


def arm_pose(P, side, sw, el, w0):
    S, E = np.array([1.60, 1.60]), np.array([1.335, 1.31]); y0, ye = .25, .352
    m = w0 * (P[:, 1] * side > 0)
    for c, a, w in ((E, el, m * smoothstep(-.05, .05, (P[:, [0, 2]] - E) @ np.array([.35, -.94]))), (S, sw, m * smoothstep(1.72, 1.45, P[:, 2]))):
        R = rot((0, 1, 0), -a * w); o = np.array([c[0], 0, c[1]])
        P = np.einsum('nij,nj->ni', R, P - o) + o
    return P


def pose(P, wl, wa, yaw=26, pitch=-5, tail=-24):
    P = leg_pose(P, 1, -.13, wl); P = leg_pose(P, -1, .26, wl)
    P = arm_pose(P, 1, 7, -8, wa); P = arm_pose(P, -1, -5, 6, wa)
    C = NECK[::-1]; C = C[2:]                                   # from the chest forwards to the back of the skull
    P = bend(P, np.array(C), yaw, pitch, roll=-5, rigid=.10)
    d = np.array([4.0, 4.4, 5, 5.6, 6.2, 6.8, 7.4, 8.0, 8.7]); zc = np.array([1.74, 1.73, 1.72, 1.70, 1.72, 1.755, 1.69, 1.54, 1.25])
    return bend(P, np.c_[HIP - d, zc], tail, -3)


if __name__ == '__main__':
    src, dst = sys.argv[1:3]; os.makedirs(dst, exist_ok=True)
    kw = dict(a.split('=') for a in sys.argv[3:]); kw = {k: float(v) for k, v in kw.items()}
    g = np.load(f'{src}/groups.npz'); G = dict(zip(g['names'], g['G'].T))
    for n in ('skin', 'teeth', 'eye', 'tongue', 'claw'):
        d = dict(np.load(f'{src}/{n}.npz')); V = d['V'].astype(float)
        if n == 'skin':
            limb = np.minimum.reduce([G[k] for k in ('leg', 'toe1', 'toe2', 'toe3', 'toe4')])
            wl = smoothstep(.24, -.02, limb) * smoothstep(-.85, -.30, V[:, 0]) * (V[:, 0] < .9)
            arm = np.minimum.reduce([G[k] for k in ('arm', 'fin1', 'fin2', 'fin3')])
            wa = smoothstep(.05, -.01, arm)
        elif n == 'claw': wl, wa = (V[:, 0] < .9) * 1., (V[:, 0] > .9) * 1.
        else: wl = wa = np.zeros(len(V))
        d['V'] = pose(V, wl, wa, **kw).astype('f4')
        np.savez(f'{dst}/{n}.npz', **d)
