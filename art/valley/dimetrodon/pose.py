"""Temporary review stance, applied to every piece after the neutral build: the neck swung a little to one side, the tail to the other. Nothing here changes the master.
python pose.py INDIR OUTDIR [yaw=..] [pitch=..]"""
import numpy as np
from skin import smoothstep as S
from bits import bend
from quad import neck_pose, pose_files
from body import NECKLINE

NECK = np.vstack([NECKLINE, [(3.12, 1.16)]])
TAIL = np.array([(-.40, 1.00), (-1.0, .92), (-1.6, .79), (-2.2, .66), (-2.7, .57), (-3.18, .51)])


def weights(P, G): return 0 * P[:, 0], 0 * P[:, 0], S(2.95, 3.12, P[:, 0]) * S(1.75, 1.62, P[:, 2])


def pose(P, w, yaw=16, pitch=-2, roll=-3, tail=-24):
    P0 = P; tw = S(-.4, -.9, P0[:, 0])[:, None]; q = neck_pose(P, P0, NECK, w[2], yaw, pitch, roll); return q * (1 - tw) + bend(q, TAIL, tail, 3) * tw


if __name__ == '__main__': pose_files(pose, weights, .72)
