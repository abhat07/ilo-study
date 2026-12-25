"""Temporary review stance, applied to every piece after the neutral build. Nothing here changes the master.
python pose.py INDIR OUTDIR [yaw=..] [pitch=..]"""
import numpy as np
from skin import smoothstep as S
from bits import bend
from quad import leg_pose, neck_pose, pose_files
from body import NECKLINE

HIND = dict(top=(0, 1.80), mid=(.40, 1.225), low=(-.06, .58), out=1., soft=.9)      # hip, knee, ankle; the knee points forwards
NECK = np.vstack([NECKLINE, [(2.28, 2.26)]])
TAIL = np.array([(-.50, 1.72), (-1.1, 1.75), (-1.9, 1.76), (-2.9, 1.81), (-3.7, 1.85), (-4.75, 1.85)])


def weights(P, G):
    x, z = P[:, 0], P[:, 2]; low = np.minimum.reduce([G[n] for n in G if n[:3] == 'toe' or n == 'hind'])
    return S(.15, -.02, low) * S(-.68, -.25, x) * (x < .85) * S(2.05, 1.70, z), 0 * x, S(.05, .0, np.minimum.reduce([G[k] for k in ('skull', 'jaw', 'cheek')])) * S(2.10, 2.26, x)


def pose(P, w, yaw=22, pitch=-2, roll=-5, tail=-16, step=1.):
    P0 = P; P = leg_pose(P, w[0], 1, -.27 * step, HIND); P = leg_pose(P, w[0], -1, .30 * step, HIND)
    tw = S(-.25, -.55, P0[:, 0])[:, None]; q = neck_pose(P, P0, NECK, w[2], yaw, pitch, roll); return q * (1 - tw) + bend(q, TAIL, tail, 3) * tw


if __name__ == '__main__': pose_files(pose, weights, .75)
