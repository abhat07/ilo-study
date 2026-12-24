"""Gallimimus head, 1.6 times life size (skull 33 cm in life). Outline from a cast of the skull (Dinosauria exhibit, photo by Tylwyth Eldar, CC BY-SA 4.0): small, low, very large eye, long toothless beak that widens and flattens at the tip. Frame as in quad.Head (mm): u back from the beak tip, v up."""
import numpy as np
from quad import Head, mm

GAPE = 2.5
PITCH = 17.
UP = [[-12, 20, -6, 20, 2], [6, 35, -12, 38, 5], [36, 48, -13, 47, 9], [80, 65, -8, 43, 12], [120, 82, 0, 39, 14], [180, 104, 18, 44, 16], [240, 124, 36, 53, 16], [300, 146, 46, 65, 16], [350, 174, 47, 77, 16], [400, 194, 42, 85, 16], [450, 196, 34, 83, 14], [500, 178, 32, 72, 12], [540, 142, 36, 56, 8]]
SHAPE = {-12: [(.56, .90), (.88, .66), (1.0, .34), (.98, .10)], 80: [(.46, .95), (.76, .76), (.95, .40), (1.0, .10)], 240: [(.42, .955), (.68, .82), (.90, .48), (1.0, .12)], 350: [(.40, .965), (.76, .885), (.97, .55), (.97, .16)], 450: [(.42, .960), (.79, .89), (1.0, .53), (.92, .16)], 540: [(.50, .94), (.86, .76), (1.0, .48), (.86, .18)]}
HINGE = (.440, .012)
LO = [[424, -27, -40, 18, 3], [404, -23, -49, 36, 7], [370, -20, -51, 44, 11], [320, -12, -46, 38, 13], [260, 4, -41, 39, 15], [200, 20, -40, 46, 16], [140, 30, -42, 55, 16], [80, 27, -44, 62, 14], [20, 12, -42, 64, 10], [-30, 4, -34, 52, 6], [-56, -4, -24, 28, 3]]
EYE = (398, 122)
NOS = (84, 38, .42)
ER = .046
H_ = Head((4.190, 3.735), PITCH, HINGE, 0., UP, SHAPE, LO, EYE, ER)
sk2w, jw2w, skull_uv = H_.sk2w, H_.jw2w, H_.uv
SKULLISH = ('skull', 'jaw', 'cheek')
near = lambda A: (A[:, 0] > 3.36) & (A[:, 2] > 3.45)      # where the head frame means anything


def add_head(m, gape=GAPE, h=.003):
    W, J, F, U = H_.W, lambda *p: H_.J(gape, *p), (H_.c, 0, -H_.s), (H_.s, 0, H_.c); m.group('skull', .035); m.vol('skull', H_.upper(h, .5), rot=H_.SK); T = lambda pts, k, w=U, n=50: m.tube('skull', W(*pts), k, wide=w, n=n)
    T([(296, 50, 118, 8, 4), (346, 67, 132, 8, 6), (398, 73, 140, 8, 6), (446, 70, 135, 8, 6), (484, 64, 138, 7, 4)], .06)                        # rim over the eye
    T([(216, 47, 40, 9, 4), (290, 62, 46, 13, 6), (352, 76, 58, 15, 7), (420, 80, 66, 15, 6), (470, 74, 80, 9, 4)], .05)                              # cheek bone under the eye
    T([(452, 70, 122, 26, 10), (466, 72, 70, 30, 13), (456, 64, 20, 26, 14)], .05, F); T([(420, 18, 112, 40, 34), (476, 16, 92, 52, 44), (512, 10, 62, 50, 44)], .08); T([(476, 12, 70, 48, 42), (516, 8, 30, 54, 48), (536, 3, -40, 60, 50), (553, 0, -114, 64, 55), (592, 0, -215, 76, 64)], .09, F)      # jaw muscle; back of the skull bending into the neck
    m.group('jaw', 0); m.vol('jaw', H_.lower(h, .5), rot=H_.jaw_rot(gape) @ np.vstack([H_.SK, [0, 0, 1]]))
    m.group('cheek', .036); m.tube('cheek', np.vstack([W((262, 45, 36, 8, 6)), H_.mid(gape, 336, 40, 60, 100, 22, 50, 20, 9), H_.mid(gape, 392, 36, 68, 44, 14, 56, 25, 12), J((0, 58, -6, 28, 18))]), .04, wide=F)      # skin closing the back of the mouth
    m.tube('cheek', np.vstack([W((470, 0, 56, 50, 60)), J((-46, 0, -10, 46, 56)), J((-90, 0, -36, 44, 50))]), .06, wide=F); m.tube('cheek', J((-90, 0, -96, 50, 46), (-64, 0, -66, 48, 48), (-24, 0, -48, 44, 50), (46, 0, -38, 32, 46), (130, 0, -32, 18, 36), (206, 0, -30, 7, 24)), .05, wide=U)      # throat
    m.tube('cheek', H_.ring(m, *EYE, 60, 48, .05, 6, 5, -4, 0), .020, wide=F, n=140)
    H_.eyes(m, .60, .92, .78); m.group('nostril', .005, 1); y = lambda u, v: H_.surf_y(m, u, v) / mm; c_, s_ = np.cos(NOS[2]), np.sin(NOS[2])
    m.tube('nostril', W(*[(NOS[0] + q * c_, y(NOS[0] + q * c_, NOS[1] + q * s_) - d_, NOS[1] + q * s_, a_, 7) for q, d_, a_ in ((-26, 0, 3), (-10, 4, 7), (8, 6, 8), (22, 4, 7), (34, 0, 3))]), 0, wide=U)


tongue = lambda: H_.tongue(GAPE, ((90, -1, 24, 8), (170, 0, 24, 8), (240, 0, 21, 7), (300, 0, 17, 5), (345, 0, 11, 4), (358, -1, 4, 2)))


def mouth_lining(P, N):
    u, v = skull_uv(P); return H_.lining(P, N, GAPE, 18, 290, .45) * ~((v < -34) & (u < 110) & (N[:, 2] < 0))
