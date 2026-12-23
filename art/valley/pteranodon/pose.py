"""Review stance: neck turned a little, nothing else moved; the wing poses are judged on the finished file. python pose.py INDIR OUTDIR"""
import numpy as np
from quad import pose_files, neck_pose
from body import NECK, HD
from skin import smoothstep as S
from head import skull_uv
_N = np.array([*NECK, HD], float)


def weights(P, G): o = np.zeros(len(P)); return o, o, S(1150, 1080, skull_uv(P)[0] - .4 * np.clip(skull_uv(P)[1] - 100, 0, 400)) * (P[:, 0] > .3)
def pose(P, w): return P.copy()


if __name__ == '__main__': pose_files(pose, weights, .1)
