"""Temporary review stance, applied to every piece after the neutral build. Nothing here changes the master.
python pose.py INDIR OUTDIR [yaw=..] [pitch=..]"""
import numpy as np
from skin import smoothstep as S
from bits import bend
from quad import leg_pose, neck_pose, pose_files
from body import NECKLINE

HIND = dict(top=(0, 2.65), mid=(.68, 1.84), low=(-.03, .90), out=1., soft=.8)      # hip, knee, ankle; the knee points forwards
NECK = np.vstack([NECKLINE, [(3.62, 3.93)]])
TAIL = np.array([(-.60, 2.46), (-1.2, 2.46), (-1.9, 2.43), (-2.7, 2.42), (-3.7, 2.51), (-5.1, 2.35)])


def weights(P, G):
    x, z = P[:, 0], P[:, 2]; low = np.minimum.reduce([G[n] for n in G if n[:3] == 'toe' or n == 'hind']); far = np.minimum.reduce([G[k] for k in ('arm', 'fin1', 'fin2', 'fin3')])
    return S(.12, -.03, low) * S(-.62, -.35, x) * (x < 1.0) * S(2.75, 2.35, z) * (low < far), 0 * x, S(.04, .0, np.minimum.reduce([G[k] for k in ('skull', 'jaw', 'cheek')])) * S(3.52, 3.64, x) * (z > 3.55)


def pose(P, w, yaw=26, pitch=-2, roll=-4, tail=-12, step=1.):
    P0 = P; P = leg_pose(P, w[0], 1, -.40 * step, HIND); P = leg_pose(P, w[0], -1, .42 * step, HIND)
    tw = S(-.35, -.85, P0[:, 0])[:, None]; q = neck_pose(P, P0, NECK, w[2], yaw, pitch, roll); return q * (1 - tw) + bend(q, TAIL, tail, 3) * tw


if __name__ == '__main__': pose_files(pose, weights, 1.0)
