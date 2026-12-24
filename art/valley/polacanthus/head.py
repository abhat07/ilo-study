"""Polacanthus head. No skull of it is known: this one follows its relatives Gastonia and Gargoyleosaurus: low, wedge-shaped from above, a square horny beak, a roof of knobbly tiles, and a short horn at each back corner and under each cheek. Frame as in quad.Head (mm, sculpted size)."""
import numpy as np
from quad import Head, mm
from body import K

GAPE = 4.                                    # degrees open as modelled, so the lips stay apart; gaits.ts closes it
PITCH = 24.
# u: top, lip, half-width, palate height above the lip
UP = [[-4, 30, -10, 14, 3], [6, 58, -19, 36, 8], [24, 84, -18, 50, 13], [55, 104, -6, 59, 17], [95, 118, 2, 67, 19], [140, 131, 5, 80, 20], [190, 146, 4, 97, 20], [240, 160, 3, 115, 20], [290, 169, 3, 132, 20], [340, 171, 5, 145, 20], [390, 166, 12, 149, 20], [440, 152, 28, 136, 18], [482, 130, 48, 108, 14]]
SHAPE = {-4: [(.55, .93), (.88, .72), (1.0, .45), (.90, .15)], 40: [(.52, .965), (.84, .82), (.98, .50), (1.0, .20)], 170: [(.58, .965), (.86, .82), (.98, .50), (1.0, .20)], 330: [(.62, .970), (.88, .85), (.99, .56), (1.0, .22)], 482: [(.56, .950), (.88, .78), (1.0, .50), (.86, .20)]}
HINGE = (.372, -.014)
# s forward of the hinge: top edge, lower edge, half-width, depth of the mouth floor
LO = [[362, 2, -24, 12, 2], [352, 8, -42, 30, 6], [332, 9, -54, 43, 10], [298, 11, -64, 53, 13], [250, 15, -70, 60, 15], [200, 17, -78, 70, 16], [150, 19, -88, 84, 16], [100, 18, -100, 100, 16], [50, 18, -110, 112, 14], [0, 14, -112, 116, 10], [-45, 4, -98, 102, 6]]
EYE = (262, 96)
NOS = (40, 58, .30)
ER = .0275
H_ = Head((2.44 * K, .470 * K), PITCH, HINGE, 0., UP, SHAPE, LO, EYE, ER)
sk2w, jw2w, skull_uv = H_.sk2w, H_.jw2w, H_.uv
SKULLISH = ('skull', 'jaw', 'cheek', 'horn')
# root, tip, half-length and half-thickness at the root
HORNS = (((408, 118, 132), (482, 214, 150), 46, 26), ((336, 122, 20), (372, 190, -52), 44, 22))


def add_head(m, gape=GAPE, h=.003):
    W, J, F, U = H_.W, lambda *p: H_.J(gape, *p), (H_.c, 0, -H_.s), (H_.s, 0, H_.c)
    m.group('skull', .045); m.vol('skull', H_.upper(h, .4), rot=H_.SK); T = lambda pts, k, w=U, n=60: m.tube('skull', W(*pts), k, wide=w, n=n)
    T([(196, 78, 122, 14, 12), (232, 96, 134, 20, 17), (272, 113, 139, 23, 20), (316, 126, 134, 22, 18), (360, 128, 126, 16, 12)], .030)                         # brow shelf
    T([(200, 82, 44, 14, 9), (250, 104, 42, 22, 14), (305, 122, 36, 28, 18), (360, 126, 30, 24, 14)], .035)                                                      # cheek bone under the eye
    T([(40, 40, 84, 14, 10), (90, 50, 92, 18, 12), (140, 62, 104, 16, 11), (190, 76, 116, 12, 8)], .035); T([(392, 60, 110, 40, 30), (440, 60, 100, 42, 34), (490, 45, 88, 38, 32)], .06)      # edge of the snout, back of the skull into the neck
    m.group('horn', .026)
    for a, b, r, q in HORNS:
        a, b = np.array(a, float), np.array(b, float); d = (b - a) / np.linalg.norm(b - a); t = np.linspace(0, 1, 9); m.tube('horn', W(*[(*(a - d * 26), r * .9, q * .9)] + [(*(a + (b - a) * i), r * (1 - .92 * i ** 1.4) ** .85, q * (1 - .90 * i ** 1.4) ** .85) for i in t]), 0, wide=F, n=50)
    m.group('jaw', .0); m.vol('jaw', H_.lower(h, .4), rot=H_.jaw_rot(gape) @ np.vstack([H_.SK, [0, 0, 1]]))
    m.group('cheek', .040); e = lambda u, v, y, hh, y2, a, b: H_.mid(gape, u, v, y, HINGE[0] * 1e3 - u, hh, y2, a, b)
    m.tube('cheek', [e(108, -2, 56, 8, 50, 8, 5), e(142, -2, 66, 6, 60, 26, 9), e(190, -4, 80, 5, 74, 40, 13), e(240, -6, 96, 4, 90, 46, 16), e(295, -6, 110, 2, 104, 46, 18), e(345, -2, 116, 0, 110, 42, 18)], 0, wide=U)      # soft cheek over the tooth rows
    m.tube('cheek', np.vstack([W((372, 104, 40, 36, 20)), J((8, 106, -18, 44, 22)), J((42, 92, -58, 34, 19)), J((74, 76, -80, 18, 12))]), .04, wide=F); m.tube('cheek', np.vstack([W((420, 0, 46, 50, 100)), J((-10, 0, -36, 40, 86))]), .02, wide=F)                  # jaw muscle, floor of the throat
    m.tube('cheek', H_.ring(m, *EYE, 46, 37, .1, 12, 9, -4, 4), .030, wide=F, n=160); m.tube('cheek', H_.ring(m, NOS[0], NOS[1], 21, 15, NOS[2], 7, 6, -2, 1), .014, wide=F, n=120)
    m.group('mouth', .006, 1); a = lambda u, r1, r2: e(u, -14, 0, -10, 0, r1, r2); m.tube('mouth', [a(100, 32, 11), a(150, 46, 13), a(210, 58, 13), a(280, 62, 12), a(330, 38, 7)], 0, wide=(0, 1, 0))
    H_.eyes(m, .62, .86, .66); m.group('nostril', .005, 1); y = lambda u, v: H_.surf_y(m, u, v) / mm; c_, s_ = np.cos(NOS[2]), np.sin(NOS[2])
    m.tube('nostril', W(*[(NOS[0] + q * c_, y(NOS[0] + q * c_, NOS[1] + q * s_) - d_, NOS[1] + q * s_, a_, 8) for q, d_, a_ in ((-14, 1, 5), (-6, 5, 10), (2, 7, 12), (9, 5, 10), (15, 0, 5))]), 0, wide=U)


tongue = lambda: H_.tongue(GAPE, ((90, -2, 44, 9), (140, -1, 40, 9), (185, 0, 32, 8), (215, 0, 22, 6), (235, 0, 11, 4), (243, 0, 3, 2)))
mouth_lining = lambda P, N: H_.lining(P, N, GAPE, 14, 330, .4)
