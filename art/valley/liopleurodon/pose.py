"""Review stance, applied to every piece after the neutral build: the head turned a little, flippers part way through a stroke. Nothing here changes the master.
python pose.py INDIR OUTDIR [yaw=..] [fore=..] [hind=..]"""
import numpy as np
from skin import smoothstep as S
from bits import rot
from quad import neck_pose, pose_files
from body import SHO, HIP, FORE, HIND, blade

NECK = np.array([(.9, 1.99), (1.3, 1.985), (1.7, 1.98), (2.1, 1.99), (2.5, 2.0), (3.5, 1.97)])


def weights(P, G):
    A = P * [1, 0, 1] + np.abs(P) * [0, 1, 0]; lim = np.minimum(G['fore'], G['hind']); near = S(.09, .03, lim); return S(.06, .24, blade(A, HIND)[0]) * near * (P[:, 0] < 0), S(.06, .22, blade(A, FORE)[0]) * near * (P[:, 0] > 0), S(.9, 2.2, P[:, 0])


def pose(P, w, yaw=14, pitch=-2, roll=0, fore=20, hind=-14):
    P0 = P; q = neck_pose(P, P0, NECK, w[2], yaw, pitch, roll)
    for wt, J, up in ((w[1], SHO, fore), (w[0], HIP, hind)):
        for s in (1, -1): c = J * [1, s, 1]; R = rot((1, 0, 0), up * s)[0]; m = (wt * (P0[:, 1] * s > 0))[:, None]; q = q * (1 - m) + ((q - c) @ R.T + c) * m
    return q


if __name__ == '__main__': pose_files(pose, weights, .1)
