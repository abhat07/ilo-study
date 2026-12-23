"""Temporary review stance, applied to every piece after the neutral build: the neck swung a little to one side, the tail to the other. Nothing here changes the master.
python pose.py INDIR OUTDIR [yaw=..] [pitch=..]"""
import numpy as np
from skin import smoothstep as S
from bits import bend
from quad import neck_pose, pose_files
from body import NECKLINE

NECK = np.vstack([NECKLINE, [(9.40, 2.52)]])
TAIL = np.array([(-.60, 1.10), (-1.6, .98), (-2.6, .69), (-3.6, .46), (-4.7, .28), (-5.85, .18)])


def weights(P, G): return 0 * P[:, 0], 0 * P[:, 0], S(9.05, 9.35, P[:, 0])


def pose(P, w, yaw=30, pitch=-3, roll=-6, tail=-24):
    P0 = P; tw = S(-.4, -.9, P0[:, 0])[:, None]; q = neck_pose(P, P0, NECK, w[2], yaw, pitch, roll); return q * (1 - tw) + bend(q, TAIL, tail, 3) * tw


if __name__ == '__main__': pose_files(pose, weights, .72)
