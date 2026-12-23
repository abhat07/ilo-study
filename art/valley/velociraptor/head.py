"""Velociraptor head, at four times life size. Frame as in quad.Head (mm): u back from the snout tip, v up. Measured from the skull MPC-D 100/25 (Barsbold and Osmolska 1999, CC BY 4.0): 23 cm long in life, low, with a dished snout that turns up at the tip, and narrow from above."""
import numpy as np
from quad import Head, mm

GAPE = 9.
PITCH = 9.
UP = [[-10, 28, -14, 14, 3], [8, 54, -32, 27, 7], [42, 72, -44, 38, 14], [100, 77, -47, 45, 20], [180, 72, -47, 51, 24], [270, 78, -51, 57, 28], [370, 98, -59, 68, 32], [460, 138, -64, 90, 34], [550, 174, -60, 110, 34], [640, 190, -46, 118, 32], [730, 172, -16, 112, 28], [810, 142, 26, 96, 20], [860, 100, 56, 72, 12]]
SHAPE = {-10: [(.52, .92), (.86, .70), (1.0, .40), (.98, .10)], 100: [(.46, .95), (.76, .76), (.94, .42), (1.0, .10)], 270: [(.44, .955), (.70, .80), (.90, .46), (1.0, .12)], 460: [(.52, .955), (.86, .82), (.96, .50), (1.0, .14)], 640: [(.54, .955), (.92, .82), (1.0, .50), (.96, .16)], 860: [(.50, .94), (.86, .76), (1.0, .48), (.86, .18)]}
HINGE = (.800, -.030)
LO = [[800, -2, -26, 13, 4], [782, -5, -44, 25, 8], [735, -12, -60, 36, 14], [660, -16, -70, 42, 18], [560, -20, -78, 48, 20], [450, -26, -92, 55, 22], [340, -31, -110, 66, 22], [240, -26, -122, 82, 22], [140, -8, -114, 94, 20], [50, 8, -92, 96, 14], [-30, 6, -62, 80, 8], [-80, -6, -38, 40, 4]]
EYE = (566, 98)
NOS = (60, 38, .30)
ER = .046
H_ = Head((2.985, 2.330), PITCH, HINGE, 0., UP, SHAPE, LO, EYE, ER)
sk2w, jw2w, skull_uv = H_.sk2w, H_.jw2w, H_.uv
SKULLISH = ('skull', 'jaw', 'cheek')


def add_head(m, gape=GAPE, h=.004):
    W, J, F, U = H_.W, lambda *p: H_.J(gape, *p), (H_.c, 0, -H_.s), (H_.s, 0, H_.c); m.group('skull', .04); m.vol('skull', H_.upper(h, .55), rot=H_.SK); T = lambda pts, k, w=U, n=50: m.tube('skull', W(*pts), k, wide=w, n=n)
    T([(390, 48, 84, 14, 5), (470, 76, 118, 20, 10), (560, 99, 144, 24, 14), (650, 103, 144, 22, 12), (740, 90, 130, 14, 6)], .055)                       # ridge over the eye
    T([(300, 48, 0, 12, 4), (420, 72, 2, 20, 7), (540, 98, 14, 24, 10), (650, 110, 20, 22, 9), (740, 104, 34, 10, 5)], .05)                               # cheek bone
    T([(680, 98, 110, 34, 10), (710, 104, 50, 40, 14), (700, 100, -20, 36, 12)], .06, F); T([(690, 30, 150, 50, 40), (800, 30, 120, 66, 50), (900, 20, 60, 60, 44)], .08)      # jaw muscle; back of the skull into the neck
    m.group('jaw', 0); m.vol('jaw', H_.lower(h, .55), rot=H_.jaw_rot(gape) @ np.vstack([H_.SK, [0, 0, 1]]))
    m.group('cheek', .035); m.tube('cheek', np.vstack([W((690, 96, 30, 36, 18)), H_.mid(gape, 640, -30, 92, 160, -10, 86, 38, 15)[None] if False else np.array([H_.mid(gape, 640, -30, 92, 160, -10, 86, 38, 15)]), J((110, 84, -50, 40, 24)), J((190, 66, -74, 24, 14))]), 0, wide=F)          # muscle and skin at the corner of the mouth
    m.tube('cheek', np.vstack([W((780, 0, 60, 60, 84)), J((-50, 0, -34, 60, 80)), J((-110, 0, -70, 44, 56))]), .08, wide=F); m.tube('cheek', J((-150, 0, -120, 50, 56), (-50, 0, -92, 54, 70), (60, 0, -92, 34, 58), (170, 0, -92, 14, 36)), .07, wide=U)
    m.tube('cheek', H_.ring(m, *EYE, 56, 47, .05, 11, 8, -3, 4), .026, wide=F, n=140)
    H_.eyes(m, .66, .74, .62); m.group('nostril', .006, 1); y = lambda u, v: H_.surf_y(m, u, v) / mm; c_, s_ = np.cos(NOS[2]), np.sin(NOS[2])
    m.tube('nostril', W(*[(NOS[0] + q * c_, y(NOS[0] + q * c_, NOS[1] + q * s_) - d_, NOS[1] + q * s_, a_, 8) for q, d_, a_ in ((-22, 0, 4), (-9, 5, 9), (4, 7, 11), (15, 5, 8), (24, 0, 4))]), 0, wide=U)


def add_teeth(m):
    """Curved blades: about 11 above and 14 below on each side, uneven, as in the skull."""
    m.teeth = []; r = np.random.default_rng(6); UPA, LOA = H_.UP, H_.LO
    for i, u in enumerate(np.linspace(14, 420, 14)):
        lip, w = np.interp(u, UPA[:, 0], UPA[:, 2]), np.interp(u, UPA[:, 0], UPA[:, 3]); L = np.interp(u, [0, 90, 240, 430], [26, 24, 38, 20]) * r.uniform(.72, 1.1); y = w * .84 - 2; m.teeth.append((H_.W((u, y, lip + 9))[0], H_.W((u + L * .42, y - 2, lip - L))[0], (H_.W((u - 4, y, lip))[0] - H_.W((u, y, lip))[0]), .0072 * L / 30, 1))
    for i, s_ in enumerate(np.linspace(778, 380, 16)):
        top, w = np.interp(s_, LOA[::-1, 0], LOA[::-1, 1]), np.interp(s_, LOA[::-1, 0], LOA[::-1, 3]); L = np.interp(s_, [380, 560, 700, 780], [11, 18, 18, 14]) * r.uniform(.55, 1.15); y = w * .80 - 2; m.teeth.append((H_.J(GAPE, (s_ + r.uniform(-4, 4), y, top - 9))[0], H_.J(GAPE, (s_ - L * .75, y - 1, top + L))[0], np.zeros(3), .0066 * L / 26, 0))


tongue = lambda: H_.tongue(GAPE, ((240, -2, 34, 11), (360, 0, 32, 11), (470, 0, 27, 9), (560, 0, 20, 7), (620, 0, 12, 5), (640, -1, 4, 3)))
def mouth_lining(P, N):
    u, v = skull_uv(P); return H_.lining(P, N, GAPE, 24, 640, .5) * ~((v < -50) & (u < 140) & (N[:, 2] < 0))      # not the underside of the chin
