"""Temporary review stance, applied to every piece after the neutral build. Nothing here changes the master.
python pose.py INDIR OUTDIR [yaw=..] [pitch=..]"""
import numpy as np, plates
from skin import smoothstep as S
from bits import bend
from quad import leg_pose, neck_pose, pose_files

HIND = dict(top=(0, 1.60), mid=(.26, .77), low=(.02, .24), out=1., soft=.7)        # hip, knee, ankle; the knee points forwards
FORE = dict(top=(1.47, 1.12), mid=(1.17, .63), low=(1.265, .21), out=-1., soft=.7)  # shoulder, elbow, wrist; the elbow points backwards
NECK = np.array([(1.55, 1.30), (1.85, 1.27), (2.25, 1.285), (2.60, 1.33), (2.88, 1.32)])
TAIL = np.array([(-.35, 1.62), (-.80, 1.58), (-1.3, 1.53), (-1.9, 1.45), (-2.4, 1.385), (-2.8, 1.24), (-3.05, 1.01), (-3.24, .79)])
HEAD = ('skull', 'jaw', 'cheek')


def weights(P, G):
    x, z = P[:, 0], P[:, 2]; low = lambda k: np.minimum.reduce([G[n] for n in G if n.startswith(k)])
    h = S(.15, -.02, np.minimum(G['hind'], low('htoe'))) * S(-.65, -.22, x) * (x < .75) * S(1.95, 1.75, z); f = S(.14, -.02, np.minimum(G['fore'], low('fin'))) * S(.72, .95, x)
    return h, f, S(.06, .0, np.minimum.reduce([G[k] for k in HEAD])) * S(2.62, 2.80, x)


def pose(P, w, yaw=22, pitch=-10, roll=-4, tail=-26, step=1.):
    wh, wf, hd = w; P0 = P
    P = leg_pose(P, wh, 1, -.11 * step, HIND); P = leg_pose(P, wh, -1, .15 * step, HIND); P = leg_pose(P, wf, 1, .11 * step, FORE); P = leg_pose(P, wf, -1, -.11 * step, FORE)
    tw = lambda x: S(-.20, -.42, x)[:, None]; body = lambda A, A0, h: (lambda q: q * (1 - tw(A0[:, 0])) + bend(q, TAIL, tail, 4) * tw(A0[:, 0]))(neck_pose(A, A0, NECK, h, yaw, pitch, roll)); out = body(P, P0, hd)
    d, who = plates.dist(P0)                                                         # each plate turns as one stiff piece with the skin it grows from
    for i in range(plates.N):
        k = np.where((who == i) & (d < .012))[0]
        if not len(k): continue
        o = np.array([plates.ROOT[i, 0], plates.middle(i, plates.ROOT[i, 1]), plates.ROOT[i, 1] - .02]); a = o + .04 * np.vstack([[0, 0, 0], np.eye(3) * [1, 1, -1]]); b = body(a, a, np.zeros(4)); U, _, Vt = np.linalg.svd((a[1:] - a[0]).T @ (b[1:] - b[0]))
        R = U @ np.diag([1, 1, np.sign(np.linalg.det(U @ Vt))]) @ Vt; f = S(.0, .05, P0[k, 2] - plates.ROOT[i, 1] + .01)[:, None]; out[k] = out[k] * (1 - f) + ((P0[k] - o) @ R + b[0]) * f
    return out


if __name__ == '__main__': pose_files(pose, weights, .75)
