"""Review stance, applied to every piece after the neutral build: head turned a little, flippers part way through a stroke. Nothing here changes the master.
python pose.py INDIR OUTDIR [yaw=..] [fore=..] [lift=..] [hind=..]"""
import numpy as np
from skin import smoothstep as S
from bits import rot
from quad import neck_pose, pose_files
from body import NECKLINE, SHO, HIP, FORE, HIND, blade

NECK = np.vstack([NECKLINE, [(1.95, .50)]])


def limb(P):
    """How far along the fore and the hind flipper each point is, 0 on the trunk and shell."""
    A = P * [1, 0, 1] + np.abs(P) * [0, 1, 0]; t1, t2 = blade(A, FORE)[0], blade(A, HIND)[0]; return t1 * (A[:, 0] > -.42), t2 * (A[:, 0] <= -.42)


def weights(P, G):
    off = S(.0, .02, G['shell']) * S(.10, .06, np.minimum(G['fore'], G['hind'])); t1, t2 = limb(P); return S(.05, .24, t2) * off, S(.04, .22, t1) * off, S(1.50, 1.74, P[:, 0])


def pose(P, w, yaw=16, pitch=6, roll=-3, fore=14, lift=0, hind=-10):
    P0 = P; q = neck_pose(P, P0, NECK, w[2], yaw, pitch, roll)
    for wt, J, ang, up in ((w[1], SHO, fore, lift), (w[0], HIP, hind, 0)):
        for s in (1, -1):
            c = J * [1, s, 1]; R = rot((1, 0, 0), up * s)[0] @ rot((0, 0, 1), -ang * s * (1 if s > 0 or up else .3))[0]; m = (wt * (P0[:, 1] * s > 0))[:, None]; q = q * (1 - m) + ((q - c) @ R.T + c) * m
    return q


if __name__ == '__main__': pose_files(pose, weights, .1)
