"""Archelon head. Frame as in quad.Head (mm): u back from the tip of the beak, v up. Long narrow skull with a strongly hooked, toothless beak, eyes well forward (Wieland 1896 and the skulls pictured in docs/valley-refs/archelon)."""
import numpy as np
from quad import Head, mm

GAPE = 1.6
PITCH = 6.
UP = [[-14, -10, -104, 10, 2], [2, 30, -122, 30, 4], [28, 74, -98, 52, 8], [70, 116, -58, 76, 14], [130, 146, -36, 100, 20], [210, 174, -28, 126, 24], [300, 202, -28, 152, 26], [400, 226, -36, 178, 26], [500, 240, -44, 198, 24], [600, 238, -38, 206, 20], [700, 222, -12, 198, 14], [800, 176, 28, 182, 10], [900, 90, 40, 150, 8]]
SHAPE = {-14: [(.52, .92), (.86, .70), (1.0, .40), (.96, .10)], 130: [(.50, .95), (.84, .78), (1.0, .42), (.98, .10)], 300: [(.60, .955), (.88, .80), (1.0, .44), (.97, .12)], 500: [(.58, .95), (.90, .78), (1.0, .46), (.96, .14)], 800: [(.52, .94), (.88, .76), (1.0, .48), (.88, .18)]}
HINGE = (.625, -.022)
LO = [[594, -40, -70, 16, 3], [578, -32, -88, 34, 8], [530, -22, -106, 60, 14], [450, -8, -116, 94, 18], [350, -8, -124, 120, 20], [250, -10, -134, 144, 20], [150, -14, -146, 164, 20], [50, -10, -150, 172, 16], [-60, 4, -120, 144, 8]]
EYE = (276, 92)
NOS = (72, 78, .55)
ER = .057
H_ = Head((2.37, .47), PITCH, HINGE, 0., UP, SHAPE, LO, EYE, ER)
sk2w, jw2w, skull_uv = H_.sk2w, H_.jw2w, H_.uv
SKULLISH = ('skull', 'jaw', 'cheek')


def add_head(m, gape=GAPE, h=.004):
    W, J, F, U = H_.W, lambda *p: H_.J(gape, *p), (H_.c, 0, -H_.s), (H_.s, 0, H_.c); m.group('skull', .06); m.vol('skull', H_.upper(h, .6), rot=H_.SK); T = lambda pts, k, w=U, n=50: m.tube('skull', W(*pts), k, wide=w, n=n)
    T([(140, 84, 118, 5, 3), (205, 106, 152, 20, 11), (285, 124, 168, 26, 14), (360, 136, 156, 18, 10)], .05)                                                       # brow over the eye
    T([(190, 108, 22, 18, 6), (270, 138, 14, 26, 9), (370, 164, 18, 30, 10), (480, 184, 30, 26, 8)], .06); T([(470, 150, 90, 60, 26), (590, 160, 80, 74, 30), (700, 146, 70, 66, 26)], .08)      # cheek; jaw muscle behind the eye
    T([(640, 0, 70, 180, 130), (780, 0, 44, 186, 138), (920, 0, 0, 190, 150)], .12, F)
    m.group('jaw', 0); m.vol('jaw', H_.lower(h, .6), rot=H_.jaw_rot(gape) @ np.vstack([H_.SK, [0, 0, 1]]))
    m.group('cheek', .035); m.tube('cheek', np.vstack([W((520, 158, 6, 40, 18)), np.array([H_.mid(gape, 486, -26, 158, 140, -10, 152, 36, 16)]), J((168, 138, -40, 38, 20)), J((230, 118, -62, 20, 12))]), 0, wide=F)      # corner of the mouth
    m.tube('cheek', np.vstack([W((640, 0, 40, 90, 150)), J((-60, 0, -30, 80, 150)), J((-160, 0, -40, 80, 140))]), .08, wide=F); m.tube('cheek', J((-240, 0, -60, 120, 80), (-80, 0, -90, 110, 66), (80, 0, -104, 86, 54), (240, 0, -96, 54, 38)), .07, wide=(0, 1, 0))      # throat
    H_.eyes(m, .66, .70, .58); y = lambda u, v: H_.surf_y(m, u, v) / mm; c_, s_ = np.cos(NOS[2]), np.sin(NOS[2])
    for u_ in (EYE[0] - 60, EYE[0] + 60): m.tube('lids', W(*[(u_, y(u_, EYE[1] + q) - d_, EYE[1] + q, r_, r_) for q, d_, r_ in ((-28, 8, 10), (-11, 4, 14), (9, 4, 14), (26, 8, 10))]), .014, wide=F)      # fleshy corners of the eye
    m.group('nostril', .006, 1); m.tube('nostril', W(*[(NOS[0] + q * c_, y(NOS[0] + q * c_, NOS[1] + q * s_) - d_, NOS[1] + q * s_, a_, 9) for q, d_, a_ in ((-20, 0, 4), (-8, 7, 9), (4, 9, 10), (14, 6, 8), (22, 0, 4))]), 0, wide=U)


tongue = lambda: H_.tongue(GAPE, ((160, -2, 60, 18), (260, 0, 58, 18), (350, 0, 48, 14), (430, 0, 44, 13), (490, -2, 34, 11), (530, -4, 20, 8), (548, -6, 6, 4)))
def mouth_lining(P, N):
    u, v = skull_uv(P); return H_.lining(P, N, GAPE, 34, 520, .8) * ~((v < -70) & (u < 120) & (N[:, 2] < 0))
