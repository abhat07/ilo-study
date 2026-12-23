"""Temporary review stance, applied to every piece after the neutral build. Nothing here changes the master.
python pose.py INDIR OUTDIR [yaw=..] [pitch=..]"""
import numpy as np
from skin import smoothstep as S
from bits import bend
from quad import leg_pose, neck_pose, pose_files
from body import NECKLINE

HIND = dict(top=(0, 1.95), mid=(.41, 1.32), low=(-.04, .52), out=1., soft=.7)      # hip, knee, ankle; the knee points forwards
NECK = np.vstack([NECKLINE, [(2.36, 2.40)]])
TAIL = np.array([(-.40, 1.98), (-1.0, 1.98), (-1.75, 2.06), (-2.8, 2.20), (-3.6, 2.30), (-4.36, 2.335)])


def weights(P, G):
    x, z = P[:, 0], P[:, 2]; low = np.minimum.reduce([G[n] for n in G if n[:3] == 'toe' or n == 'hind'])
    return S(.14, -.02, low) * S(-.62, -.22, x) * (x < .9) * S(2.2, 1.9, z), 0 * x, S(.05, .0, np.minimum.reduce([G[k] for k in ('skull', 'jaw', 'cheek')])) * S(2.12, 2.28, x)


def pose(P, w, yaw=24, pitch=-4, roll=-5, tail=-16, step=1.):
    P0 = P; P = leg_pose(P, w[0], 1, -.24 * step, HIND); P = leg_pose(P, w[0], -1, .26 * step, HIND)
    tw = S(-.25, -.55, P0[:, 0])[:, None]; q = neck_pose(P, P0, NECK, w[2], yaw, pitch, roll); return q * (1 - tw) + bend(q, TAIL, tail, 3) * tw


if __name__ == '__main__': pose_files(pose, weights, .72)
