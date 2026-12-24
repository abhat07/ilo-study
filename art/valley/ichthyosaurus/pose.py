"""Review stance, applied to every piece after the neutral build: the body part way through a tail beat, paddles held out to steer. Nothing here changes the master.
python pose.py INDIR OUTDIR [bend=..]"""
import numpy as np
from skin import smoothstep as S
from bits import rot
from quad import pose_files
from body import SHO, HIP, FORE, HIND, blade


def weights(P, G):
    A = P * [1, 0, 1] + np.abs(P) * [0, 1, 0]; near = S(.14, .05, np.minimum(G['fore'], G['hind'])); return S(.06, .26, blade(A, HIND)[0]) * near * (P[:, 0] < -.5), S(.06, .24, blade(A, FORE)[0]) * near * (P[:, 0] > -.5), P[:, 0]


def pose(P, w, bend=1., fore=12, hind=-8):
    q = P.copy()
    for wt, J, up in ((w[1], SHO, fore), (w[0], HIP, hind)):
        for s in (1, -1): c = J * [1, s, 1]; R = rot((1, 0, 0), up * s)[0]; m = (wt * (P[:, 1] * s > 0))[:, None]; q = q * (1 - m) + ((q - c) @ R.T + c) * m
    # the backbone follows a wave that grows towards the tail
    s = np.linspace(-4.7, 3.3, 800); a = bend * np.interp(s, [-4.7, -3.6, -2.4, -1.2, 0, 3.3], [.52, .48, .30, .10, .03, .05]) * np.sin((s + .9) * .80); d = s[1] - s[0]; X, Y = np.cumsum(np.cos(a)) * d, np.cumsum(np.sin(a)) * d; i = np.abs(s).argmin(); X -= X[i]; Y -= Y[i]
    f = lambda k: np.interp(P[:, 0], s, k); off = q[:, 0] - P[:, 0]; t = f(a); return np.c_[f(X) + off * np.cos(t) - q[:, 1] * np.sin(t), f(Y) + off * np.sin(t) + q[:, 1] * np.cos(t), q[:, 2]]


if __name__ == '__main__': pose_files(pose, weights, .1)
