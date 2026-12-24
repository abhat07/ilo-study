"""Temporary review stance, applied to every piece after the neutral build. Nothing here changes the master.
python pose.py INDIR OUTDIR [yaw=..] [pitch=..]"""
import numpy as np
from skin import smoothstep as S
from bits import bend
from quad import leg_pose, neck_pose, pose_files
from head import STIFF

HIND = dict(top=(0, 1.90), mid=(.437, 1.108), low=(.025, .400), out=1., soft=.88)       # hip, knee, ankle; the knee points forwards
FORE = dict(top=(1.667, 1.36), mid=(1.449, .790), low=(1.592, .285), out=-1., soft=.80)  # shoulder, elbow, wrist; the elbow points backwards
NECK = np.array([(1.50, 1.64), (1.86, 1.60), (2.20, 1.615), (2.60, 1.68)])
TAIL = np.array([(-.44, 1.62), (-.80, 1.52), (-1.12, 1.32), (-1.44, 1.08), (-1.76, .89), (-2.08, .80), (-2.40, .74), (-2.60, .678)])


def weights(P, G):
    x, z = P[:, 0], P[:, 2]; low = lambda k: np.minimum.reduce([G[n] for n in G if n.startswith(k)])
    h = S(.18, -.02, np.minimum(G['hind'], low('htoe'))) * S(-.80, -.30, x) * (x < .95); f = S(.17, -.02, np.minimum(G['fore'], low('fin'))) * S(.90, 1.18, x)
    return h, f, S(.08, .0, np.minimum.reduce([G[k] for k in STIFF])) * S(1.55, 1.75, x)


def pose(P, w, yaw=20, pitch=-6, roll=-4, tail=-24, step=1.):
    wh, wf, hd = w; P0 = P
    P = leg_pose(P, wh, 1, -.15 * step, HIND); P = leg_pose(P, wh, -1, .20 * step, HIND); P = leg_pose(P, wf, 1, .13 * step, FORE); P = leg_pose(P, wf, -1, -.14 * step, FORE)
    t = S(-.28, -.52, P0[:, 0])[:, None]; Q = neck_pose(P, P0, NECK, hd, yaw, pitch, roll); return Q * (1 - t) + bend(Q, TAIL, tail, 4) * t


if __name__ == '__main__': pose_files(pose, weights, .95)
