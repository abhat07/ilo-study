"""Review stance, applied to every piece after the neutral build: the neck in a slow curve, flippers part way through a stroke. Nothing here changes the master.
python pose.py INDIR OUTDIR [yaw=..] [fore=..] [hind=..]"""
import numpy as np
from skin import smoothstep as S
from bits import rot
from quad import neck_pose, pose_files
from body import NECKLINE, SHO, HIP, FORE, HIND, blade

NECK = np.vstack([NECKLINE, [(6.15, 2.06)]])


def weights(P, G):
    A = P * [1, 0, 1] + np.abs(P) * [0, 1, 0]; lim = np.minimum(G['fore'], G['hind']); near = S(.10, .05, lim); return S(.06, .24, blade(A, HIND)[0]) * near * (P[:, 0] < -.1), S(.06, .22, blade(A, FORE)[0]) * near * (P[:, 0] > -.1), S(1.4, 5.3, P[:, 0])


def pose(P, w, yaw=20, pitch=-3, roll=0, fore=22, hind=-16):
    P0 = P; q = neck_pose(P, P0, NECK, w[2], yaw, pitch, roll)
    for wt, J, up in ((w[1], SHO, fore), (w[0], HIP, hind)):
        for s in (1, -1): c = J * [1, s, 1]; R = rot((1, 0, 0), up * s)[0]; m = (wt * (P0[:, 1] * s > 0))[:, None]; q = q * (1 - m) + ((q - c) @ R.T + c) * m
    return q


if __name__ == '__main__': pose_files(pose, weights, .1)
