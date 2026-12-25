"""Temporary review stance, applied to every piece after the neutral build: the head swung a little to one side, the tail to the other. Nothing here changes the master.
python pose.py INDIR OUTDIR [yaw=..] [pitch=..]"""
import numpy as np
from skin import smoothstep as S
from bits import bend
from quad import neck_pose, pose_files
from body import K, SP

NECK = np.array([(2.30, .86), (2.55, .88), (2.80, .90), (3.05, .92)]) * K
_x = np.array([-.4, -1.0, -1.7, -2.4, -3.1, -3.8, -4.4, -4.9]); TAIL = np.c_[_x, [np.interp(q, SP[::-1, 0], (SP[::-1, 1] + SP[::-1, 2]) / 2) for q in _x]] * K


def weights(P, G): return 0 * P[:, 0], 0 * P[:, 0], S(2.80 * K, 3.05 * K, P[:, 0])


def pose(P, w, yaw=13, pitch=-1, roll=-2, tail=-34):
    P0 = P; tw = S(-.4 * K, -.9 * K, P0[:, 0])[:, None]; q = neck_pose(P, P0, NECK, w[2], yaw, pitch, roll); return q * (1 - tw) + bend(q, TAIL, tail, 1) * tw


if __name__ == '__main__': pose_files(pose, weights, 1.3 * K)
