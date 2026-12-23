"""Temporary review stance, applied to every piece after the neutral build. Nothing here changes the master.
python pose.py INDIR OUTDIR [yaw=..] [pitch=..] [lift=0..1]"""
import numpy as np
from skin import smoothstep as S
from bits import bend
from body import NECKLINE
from quad import leg_pose, neck_pose, pose_files

HIND = dict(top=(0, 2.86), mid=(.17, 1.50), low=(-.12, .40), out=1., soft=1.2)       # hip, knee, ankle; the knee points forwards
FORE = dict(top=(2.50, 2.20), mid=(2.34, 1.27), low=(2.49, .43), out=-1., soft=1.1)  # shoulder, elbow, wrist; the elbow points backwards
NECK = np.vstack([[(3.05, 3.68)], NECKLINE[:-4], [(8.12, 4.86)]])
RAISE = [(0, 0), (.3, 3), (.8, 8), (1.35, 16), (1.95, 31), (2.55, 42), (3.15, 47), (3.75, 48), (4.25, 43), (4.65, 27), (5.0, 8), (6, 8)]       # degrees above the modelled neck, measured from the drawing; the last half metre bends the head back down
TAIL = np.array([(-.5, 2.84), (-1.4, 2.77), (-2.6, 2.59), (-4.2, 2.22), (-6, 1.95), (-8.4, 1.64), (-10.8, 1.525), (-13.2, 1.505), (-15.5, 1.20)])
HEAD = ('skull', 'jaw', 'cheek')


def weights(P, G):
    x, z = P[:, 0], P[:, 2]; low = lambda k: np.minimum.reduce([G[n] for n in G if n.startswith(k)])
    h = S(.25, -.03, np.minimum(G['hind'], low('htoe'))) * S(-1.1, -.4, x) * (x < 1.3) * S(3.4, 3.0, z); f = S(.24, -.03, np.minimum(G['fore'], low('fin'))) * S(1.3, 1.7, x)
    return h, f, S(.06, .0, np.minimum.reduce([G[k] for k in HEAD])) * S(8.05, 8.25, x)


def pose(P, w, yaw=16, pitch=0, roll=-3, tail=-30, step=1., lift=1.):
    wh, wf, hd = w; P0 = P
    P = leg_pose(P, wh, 1, -.24 * step, HIND); P = leg_pose(P, wh, -1, .30 * step, HIND); P = leg_pose(P, wf, 1, .24 * step, FORE); P = leg_pose(P, wf, -1, -.24 * step, FORE)
    tw = S(-.3, -.8, P0[:, 0])[:, None]; q = neck_pose(P, P0, NECK, hd, yaw, pitch, roll, up=np.array(RAISE) * [1, lift]); return q * (1 - tw) + bend(q, TAIL, tail, 4, up=[(0, 0), (4, 2), (9, 0), (15, -10)]) * tw


if __name__ == '__main__': pose_files(pose, weights, 1.3)
