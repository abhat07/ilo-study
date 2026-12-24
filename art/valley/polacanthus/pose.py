"""Temporary review stance, applied to every piece after the neutral build. Nothing here changes the master.
python pose.py INDIR OUTDIR [yaw=..] [pitch=..]"""
import numpy as np
from skin import smoothstep as S
from bits import bend
from body import K, ALL, ROOT, DIR, KIND, on_piece
from quad import leg_pose, neck_pose, pose_files

at = lambda *p: tuple(v * K for v in p)
HIND = dict(top=at(0, .88), mid=at(.165, .455), low=at(.018, .155), out=1., soft=.55)          # hip, knee, ankle; the knee points forwards
FORE = dict(top=at(1.37, .655), mid=at(1.115, .375), low=at(1.215, .130), out=-1., soft=.5)   # shoulder, elbow, wrist; the elbow points backwards
NECK = np.array([(1.35, .74), (1.60, .70), (1.85, .68), (2.05, .665), (2.18, .655)]) * K
TAIL = np.array([(-.36, .81), (-.65, .75), (-1.0, .70), (-1.4, .645), (-1.8, .60), (-2.2, .56), (-2.56, .53)]) * K
HEAD = ('skull', 'jaw', 'cheek', 'horn')


def weights(P, G):
    x, z = P[:, 0] / K, P[:, 2] / K; low = lambda k: np.minimum.reduce([G[n] for n in G if n.startswith(k)])
    h = S(.12, -.02, np.minimum(G['hind'], low('htoe'))) * S(-.45, -.16, x) * (x < .62) * S(1.0, .84, z); f = S(.12, -.02, np.minimum(G['fore'], low('fin'))) * S(.60, .86, x) * S(1.0, .82, z)
    return h, f, S(.06, .0, np.minimum.reduce([G[k] for k in HEAD])) * S(1.98, 2.10, x)


def pose(P, w, yaw=20, pitch=-8, roll=-4, tail=-24, step=1.):
    wh, wf, hd = w; P0 = P
    P = leg_pose(P, wh, 1, -.075 * K * step, HIND); P = leg_pose(P, wh, -1, .10 * K * step, HIND); P = leg_pose(P, wf, 1, .075 * K * step, FORE); P = leg_pose(P, wf, -1, -.075 * K * step, FORE)
    tw = lambda x: S(-.34, -.50, x / K)[:, None]; body = lambda A, A0, h: (lambda q: q * (1 - tw(A0[:, 0])) + bend(q, TAIL, tail, 4) * tw(A0[:, 0]))(neck_pose(A, A0, NECK, h, yaw, pitch, roll)); return body(P, P0, hd)


if __name__ == '__main__': pose_files(pose, weights, .62 * K)
