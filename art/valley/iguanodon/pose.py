"""Temporary review stance, applied to every piece after the neutral build. Nothing here changes the master.
python pose.py INDIR OUTDIR [yaw=..] [pitch=..]"""
import numpy as np
from skin import smoothstep as S
from bits import bend
from quad import leg_pose, neck_pose, pose_files
from body import NECKLINE

HIND = dict(top=(0, 2.06), mid=(.38, 1.22), low=(-.17, .46), out=1., soft=.8)      # hip, knee, ankle; the knee points forwards
FORE = dict(top=(1.62, 1.50), mid=(1.36, .99), low=(1.42, .40), out=-1., soft=.8)  # shoulder, elbow, wrist; the elbow points backwards
NECK = np.vstack([NECKLINE, [(3.20, 2.64)]])
TAIL = np.array([(-.40, 2.02), (-1.0, 2.04), (-1.75, 2.07), (-2.8, 2.02), (-3.8, 2.00), (-4.82, 1.97)])
HEAD = ('skull', 'jaw', 'cheek')


def weights(P, G):
    x, z = P[:, 0], P[:, 2]; low = lambda k: np.minimum.reduce([G[n] for n in G if n.startswith(k)])
    h = S(.18, -.02, np.minimum(G['hind'], low('htoe'))) * S(-.70, -.28, x) * (x < .95) * S(2.45, 2.2, z); f = S(.16, -.02, np.minimum(G['fore'], low('fin'))) * S(.88, 1.12, x)
    return h, f, S(.06, .0, np.minimum.reduce([G[k] for k in HEAD])) * S(2.80, 2.98, x)


def pose(P, w, yaw=20, pitch=-6, roll=-4, tail=-22, step=1.):
    wh, wf, hd = w; P0 = P
    P = leg_pose(P, wh, 1, -.16 * step, HIND); P = leg_pose(P, wh, -1, .20 * step, HIND); P = leg_pose(P, wf, 1, .15 * step, FORE); P = leg_pose(P, wf, -1, -.15 * step, FORE)
    tw = S(-.25, -.55, P0[:, 0])[:, None]; q = neck_pose(P, P0, NECK, hd, yaw, pitch, roll); return q * (1 - tw) + bend(q, TAIL, tail, 4) * tw


if __name__ == '__main__': pose_files(pose, weights, .95)
