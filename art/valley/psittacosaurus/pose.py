"""Temporary review stance, applied to every piece after the neutral build. Nothing here changes the master.
python pose.py INDIR OUTDIR [yaw=..] [pitch=..]"""
import numpy as np
from skin import smoothstep as S
from bits import bend
from quad import leg_pose, neck_pose, pose_files
from body import NECKLINE

HIND = dict(top=(0, 1.92), mid=(.477, 1.263), low=(.047, .454), out=1., soft=.7)      # hip, knee, ankle; the knee points forwards
NECK = np.vstack([NECKLINE, [(2.56, 2.18)]])
TAIL = np.array([(-.60, 1.68), (-1.2, 1.69), (-1.9, 1.67), (-2.7, 1.66), (-3.3, 1.69), (-3.85, 1.75)])


def weights(P, G):
    x, z = P[:, 0], P[:, 2]; low = np.minimum.reduce([G[n] for n in G if n[:3] == 'toe' or n == 'hind']); far = np.minimum.reduce([G[k] for k in ('arm', 'fin1', 'fin2', 'fin3', 'fin4')])
    return S(.12, -.03, low) * S(-.55, -.30, x) * (x < .95) * S(2.0, 1.6, z) * (low < far), 0 * x, S(.04, .0, np.minimum.reduce([G[k] for k in ('skull', 'jaw', 'cheek', 'horn')])) * S(2.20, 2.34, x)


def pose(P, w, yaw=20, pitch=-2, roll=-3, tail=-10, step=1.):
    P0 = P; P = leg_pose(P, w[0], 1, -.24 * step, HIND); P = leg_pose(P, w[0], -1, .28 * step, HIND)
    tw = S(-.35, -.85, P0[:, 0])[:, None]; q = neck_pose(P, P0, NECK, w[2], yaw, pitch, roll); return q * (1 - tw) + bend(q, TAIL, tail, 3) * tw


if __name__ == '__main__': pose_files(pose, weights, 1.0)
