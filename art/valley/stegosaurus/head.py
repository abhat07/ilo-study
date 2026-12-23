"""Stegosaurus head: long, low and narrow, a horny beak in front, fleshy cheeks behind it. Frame as in quad.Head (mm).
Side outline measured from Hartman's NHMUK PV R36730; widths from the front photos of the same skull."""
import numpy as np
from quad import Head, mm

GAPE = 1.0
PITCH = 34.
# u: top, lip, half-width, palate height above the lip
UP = [[-4, 26, -4, 6, 2], [4, 46, -9, 15, 5], [18, 62, -9, 24, 10], [40, 72, -4, 32, 14], [75, 80, 2, 39, 16], [120, 85, 4, 47, 17], [170, 90, 3, 56, 18], [220, 97, 2, 66, 18], [270, 107, 1, 78, 18], [315, 115, 2, 87, 18],
      [360, 118, 4, 92, 18], [410, 116, 6, 94, 18], [455, 108, 14, 88, 18], [490, 94, 28, 70, 14]]
SHAPE = {-4: [(.50, .93), (.85, .72), (1.0, .45), (.90, .15)], 40: [(.42, .965), (.76, .82), (.96, .52), (1.0, .20)], 170: [(.50, .965), (.76, .84), (.92, .52), (1.0, .20)],
         315: [(.58, .965), (.84, .86), (.97, .55), (1.0, .22)], 490: [(.52, .950), (.86, .78), (1.0, .50), (.86, .20)]}
HINGE = (.372, -.012)
# s forward of the hinge: top edge, lower edge, half-width, depth of the mouth floor
LO = [[362, 6, -20, 7, 2], [352, 11, -36, 17, 6], [334, 11, -50, 24, 10], [300, 12, -62, 31, 13], [250, 15, -71, 39, 15], [200, 17, -80, 48, 16], [150, 19, -92, 58, 16], [100, 18, -108, 70, 16], [50, 18, -122, 80, 14], [0, 14, -128, 84, 10], [-45, 4, -116, 76, 6]]
EYE = (322, 66)
NOS = (74, 50, .35)
ER = .0265
H_ = Head((3.232, 1.104), PITCH, HINGE, 0., UP, SHAPE, LO, EYE, ER)
sk2w, jw2w, skull_uv = H_.sk2w, H_.jw2w, H_.uv
SKULLISH = ('skull', 'jaw', 'cheek')


def add_head(m, gape=GAPE, h=.003):
    W, J, F, U = H_.W, lambda *p: H_.J(gape, *p), (H_.c, 0, -H_.s), (H_.s, 0, H_.c)
    m.group('skull', .045); m.vol('skull', H_.upper(h, .4), rot=H_.SK); T = lambda pts, k, w=U, n=60: m.tube('skull', W(*pts), k, wide=w, n=n)
    T([(225, 52, 74, 14, 10), (268, 64, 90, 20, 12), (315, 72, 101, 24, 14), (362, 78, 96, 24, 14), (410, 72, 88, 16, 10)], .035)                             # brow
    T([(250, 60, 26, 14, 8), (305, 76, 26, 24, 13), (360, 84, 24, 28, 15), (410, 84, 20, 22, 12)], .035)                                                   # cheek bone under the eye
    T([(45, 20, 60, 14, 8), (90, 28, 66, 17, 10), (150, 38, 74, 17, 10), (215, 50, 82, 14, 8)], .035)                                                      # edge of the snout above the nostril
    T([(400, 40, 92, 36, 24), (450, 40, 84, 38, 26), (500, 30, 70, 34, 26)], .06)                                                                          # back of the skull into the neck
    m.group('jaw', .0); m.vol('jaw', H_.lower(h, .4), rot=H_.jaw_rot(gape) @ np.vstack([H_.SK, [0, 0, 1]]))
    m.group('cheek', .040); e = lambda u, v, y, hh, y2, a, b: H_.mid(gape, u, v, y, HINGE[0] * 1e3 - u, hh, y2, a, b)
    m.tube('cheek', [e(98, -2, 33, 10, 30, 10, 5), e(135, -2, 41, 8, 38, 30, 9), e(185, -4, 51, 6, 48, 42, 13), e(240, -6, 62, 4, 59, 46, 16), e(295, -6, 72, 2, 70, 46, 18), e(345, -2, 78, 0, 78, 42, 18)], 0, wide=U)      # soft cheek over the tooth rows
    m.tube('cheek', np.vstack([W((372, 72, 40, 34, 18)), J((8, 76, -18, 42, 20)), J((40, 66, -66, 34, 18)), J((70, 54, -92, 18, 12))]), .04, wide=F)         # jaw muscle
    m.tube('cheek', np.vstack([W((420, 0, 40, 46, 74)), J((-10, 0, -40, 40, 66))]), .02, wide=F)
    m.tube('cheek', H_.ring(m, *EYE, 48, 38, .1, 12, 9, -4, 4), .03, wide=F, n=160); m.tube('cheek', H_.ring(m, NOS[0], NOS[1], 20, 14, NOS[2], 6, 5, -2, 1), .014, wide=F, n=120)
    m.group('mouth', .006, 1); a = lambda u, r1, r2: e(u, -14, 0, -10, 0, r1, r2)
    m.tube('mouth', [a(100, 16, 11), a(150, 27, 13), a(210, 36, 13), a(280, 42, 12), a(330, 26, 7)], 0, wide=(0, 1, 0))
    H_.eyes(m, .66, .84, .62); m.group('nostril', .005, 1); y = lambda u, v: H_.surf_y(m, u, v) / mm; c_, s_ = np.cos(NOS[2]), np.sin(NOS[2])
    m.tube('nostril', W(*[(NOS[0] + q * c_, y(NOS[0] + q * c_, NOS[1] + q * s_) - d_, NOS[1] + q * s_, a_, 7) for q, d_, a_ in ((-13, 1, 4), (-6, 5, 9), (2, 6, 11), (9, 4, 9), (14, 0, 4))]), 0, wide=U)


tongue = lambda: H_.tongue(GAPE, ((90, -2, 26, 9), (140, -1, 23, 9), (185, 0, 18, 8), (215, 0, 12, 6), (235, 0, 6, 4), (243, 0, 2, 2)))
mouth_lining = lambda P, N: H_.lining(P, N, GAPE, 14, 330, .4)
