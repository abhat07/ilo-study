"""Sinosauropteryx head, at about eight times life size (skull 97 mm in life). Outline from NIGP 127587 and 127586 as drawn in Smithwick and others 2017, figure 3 (CC BY 4.0): long, low, a straight snout tapering to a blunt tip, a very large eye, a slim lower jaw. Frame as in quad.Head (mm): u back from the snout tip, v up. The coat adds a little depth from in front of the eye backwards."""
import numpy as np
from quad import Head, mm

GAPE = 9.
PITCH = 10.
UP = [[-8, 16, -18, 12, 3], [6, 38, -24, 24, 6], [30, 60, -27, 34, 12], [66, 81, -27, 42, 18], [120, 106, -25, 50, 22], [180, 132, -22, 58, 25], [250, 162, -17, 68, 28], [320, 190, -14, 79, 28], [390, 208, -14, 94, 28], [450, 221, -17, 108, 28], [510, 228, -21, 119, 28], [570, 228, -25, 126, 28], [630, 219, -26, 128, 28], [690, 196, -20, 120, 24], [750, 168, 4, 108, 18], [820, 130, 30, 84, 12]]
SHAPE = {-8: [(.55, .92), (.90, .68), (1.0, .38), (.97, .12)], 90: [(.46, .955), (.78, .80), (.96, .46), (1.0, .14)], 300: [(.44, .965), (.74, .84), (.92, .50), (1.0, .15)], 480: [(.44, .962), (.76, .85), (.93, .54), (1.0, .17)], 630: [(.44, .960), (.78, .83), (.99, .54), (.98, .20)], 750: [(.48, .94), (.80, .78), (1.0, .50), (.94, .20)]}
HINGE = (.700, -.026)
LO = [[692, -4, -26, 12, 3], [682, 3, -42, 25, 6], [656, 6, -55, 35, 10], [610, 5, -62, 42, 14], [530, 5, -64, 50, 17], [440, 8, -62, 59, 20], [350, 14, -62, 71, 22], [260, 22, -68, 86, 24], [180, 20, -70, 98, 26], [100, 12, -68, 106, 24], [30, 2, -55, 104, 16], [-26, -6, -36, 88, 10]]
EYE = (478, 132)
NOS = (66, 48, .62)
ER = .056
H_ = Head((2.900, 2.100), PITCH, HINGE, 0., UP, SHAPE, LO, EYE, ER)
sk2w, jw2w, skull_uv = H_.sk2w, H_.jw2w, H_.uv
SKULLISH = ('skull', 'jaw', 'cheek')
near = lambda A: A[:, 0] > 1.9      # where the head frame means anything


def add_head(m, gape=GAPE, h=.0035):
    W, J, F, U = H_.W, lambda *p: H_.J(gape, *p), (H_.c, 0, -H_.s), (H_.s, 0, H_.c); m.group('skull', .07); m.vol('skull', H_.upper(h, .6), rot=H_.SK); T = lambda pts, k, w=U, n=60: m.tube('skull', W(*pts), k, wide=w, n=n)
    T([(330, 54, 160, 12, 3), (410, 80, 184, 18, 5), (480, 96, 196, 22, 7), (560, 100, 190, 20, 6), (640, 96, 172, 14, 4)], .07)                                     # brow over the eye
    T([(330, 60, 10, 10, 4), (420, 84, 12, 17, 7), (520, 108, 12, 20, 9), (610, 116, 14, 18, 8), (680, 110, 24, 10, 5)], .05)                                           # cheek bone
    T([(620, 108, 130, 42, 12), (640, 112, 60, 42, 14), (640, 106, 0, 34, 12)], .06, F); T([(620, 28, 150, 48, 46), (720, 28, 120, 72, 66), (810, 20, 70, 72, 64)], .08)      # jaw muscle; back of the skull into the neck
    m.group('jaw', 0); m.vol('jaw', H_.lower(h, .6), rot=H_.jaw_rot(gape) @ np.vstack([H_.SK, [0, 0, 1]]))
    m.group('cheek', .035); m.tube('cheek', np.vstack([W((640, 104, 36, 38, 18)), np.array([H_.mid(gape, 580, -22, 102, 150, -8, 92, 36, 16)]), J((100, 88, -40, 38, 20)), J((190, 74, -44, 26, 10)), J((270, 64, -40, 14, 4))]), .06, wide=F)      # muscle and skin at the corner of the mouth
    m.tube('cheek', np.vstack([W((700, 0, 60, 62, 88)), J((-42, 0, -34, 62, 84)), J((-100, 0, -66, 46, 64))]), .08, wide=F); m.tube('cheek', J((-250, 0, -190, 56, 66), (-120, 0, -124, 56, 70), (0, 0, -92, 44, 68), (100, 0, -84, 30, 56), (200, 0, -74, 18, 40), (310, 0, -62, 8, 22)), .10, wide=U)      # throat
    m.tube('cheek', H_.ring(m, *EYE, 66, 58, .04, 9, 6, -4, 3), .034, wide=F, n=140)
    H_.eyes(m, .72, .80, .68); m.group('nostril', .005, 1); y = lambda u, v: H_.surf_y(m, u, v) / mm; c_, s_ = np.cos(NOS[2]), np.sin(NOS[2])
    m.tube('nostril', W(*[(NOS[0] + q * c_, y(NOS[0] + q * c_, NOS[1] + q * s_) - d_, NOS[1] + q * s_, a_, 7) for q, d_, a_ in ((-22, 0, 4), (-9, 4, 8), (4, 5, 9), (16, 3, 7), (26, 0, 3))]), 0, wide=U)


def add_teeth(m):
    """Small and sharp: four slim ones in front, about ten curved blades behind, as many below, uneven."""
    m.teeth = []; r = np.random.default_rng(6); UPA, LOA = H_.UP, H_.LO
    for i, u in enumerate(np.r_[12, 26, 40, 55, np.linspace(78, 330, 11)]):
        lip, w = np.interp(u, UPA[:, 0], UPA[:, 2]), np.interp(u, UPA[:, 0], UPA[:, 3]); L = np.interp(u, [12, 60, 88, 170, 330], [17, 17, 23, 28, 14]) * r.uniform(.74, 1.08); y = w * np.interp(u, [12, 60, 88], [.42, .74, .85]) - 2
        m.teeth.append((H_.W((u, y, lip + 10))[0], H_.W((u + L * .32, y - 1, lip - L))[0], (H_.W((u - 4, y, lip))[0] - H_.W((u, y, lip))[0]), .0036 + .00010 * L, 1))
    for i, s_ in enumerate(np.linspace(680, 370, 16)):
        top, w = np.interp(s_, LOA[::-1, 0], LOA[::-1, 1]), np.interp(s_, LOA[::-1, 0], LOA[::-1, 3]); L = np.interp(s_, [370, 480, 600, 680], [10, 19, 19, 14]) * r.uniform(.66, 1.08); y = w * .80 - 2
        m.teeth.append((H_.J(GAPE, (s_, y, top - 9))[0], H_.J(GAPE, (s_ - L * .25, y, top + L))[0], np.zeros(3), .0034 + .00010 * L, 0))


tongue = lambda: H_.tongue(GAPE, ((150, -2, 36, 12), (250, 0, 34, 12), (350, 0, 28, 10), (440, 0, 21, 8), (520, 0, 13, 6), (545, -1, 4, 3)))
def mouth_lining(P, N):
    u, v = skull_uv(P); return H_.lining(P, N, GAPE, 20, 580, .6) * ~((v < -55) & (u < 125) & (N[:, 2] < 0))      # not the underside of the chin
