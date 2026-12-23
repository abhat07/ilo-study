"""Temporary review stance, applied to every piece after the neutral build. Nothing here changes the master.
python pose.py INDIR OUTDIR [yaw=..] [pitch=..]"""
import numpy as np
from skin import smoothstep as S
from bits import bend
from quad import leg_pose, neck_pose, pose_files
from body import NECKLINE

HIND = dict(top=(0, 2.35), mid=(.62, 1.42), low=(.17, .60), out=1., soft=1.)      # hip, knee, ankle; the knee points forwards
NECK = np.vstack([NECKLINE, [(3.46, 4.63)]])
TAIL = np.array([(-.60, 2.12), (-1.2, 2.02), (-1.87, 1.78), (-2.55, 1.70), (-3.4, 1.60), (-4.2, 1.16)])


def weights(P, G):
    x, z = P[:, 0], P[:, 2]; low = np.minimum.reduce([G[n] for n in G if n[:3] == 'toe' or n == 'hind'])
    return S(.22, -.04, low) * S(-.80, -.30, x) * (x < 1.25) * S(2.7, 2.2, z), 0 * x, S(.05, .0, np.minimum.reduce([G[k] for k in ('skull', 'jaw', 'cheek')])) * S(3.30, 3.50, x) * (z > 3.8)


def pose(P, w, yaw=26, pitch=-2, roll=-4, tail=-14, step=1.):
    P0 = P; P = leg_pose(P, w[0], 1, -.42 * step, HIND); P = leg_pose(P, w[0], -1, .46 * step, HIND)
    tw = S(-.35, -.85, P0[:, 0])[:, None]; q = neck_pose(P, P0, NECK, w[2], yaw, pitch, roll); return q * (1 - tw) + bend(q, TAIL, tail, 3) * tw


if __name__ == '__main__': pose_files(pose, weights, 1.25)
