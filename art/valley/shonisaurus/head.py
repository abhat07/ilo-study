"""Shonisaurus head, two thirds of life size like the body. Frame as in quad.Head (mm at that size): u back from the snout tip, v up from the line of the mouth. A skull of about 2.9 m: long slim snout, an eye that is small for the skull, nostril just in front of it, and large pointed teeth set in sockets all along the jaws (Kelley and others 2022)."""
import numpy as np
from quad import Head, mm
from body import X, Z

GAPE = 2.0
PITCH = -3.
UP = [[-10, 30, -16, 24, 6], [14, 52, -17, 40, 12], [90, 60, -12, 50, 15], [300, 68, -6, 56, 18], [555, 94, -2, 66, 21], [833, 130, 0, 82, 25], [1111, 180, 2, 106, 32], [1389, 244, 2, 152, 40], [1540, 284, -2, 188, 46], [1667, 316, -6, 214, 48], [1790, 346, -14, 236, 50], [1910, 374, -24, 254, 50], [2020, 392, -24, 268, 44], [2120, 390, 0, 260, 34], [2220, 356, 40, 218, 24], [2310, 286, 90, 142, 14]]
SHAPE = {-10: [(.50, .93), (.85, .70), (1.0, .40), (.98, .10)], 300: [(.46, .95), (.80, .77), (.98, .42), (1.0, .10)], 1250: [(.40, .96), (.72, .80), (.94, .44), (1.0, .12)], 1650: [(.52, .97), (.84, .84), (.98, .54), (1.0, .18)], 2310: [(.42, .955), (.78, .82), (.98, .52), (.97, .18)]}
HINGE = (1.960, .010); HU = HINGE[0] * 1e3
LO = [[1967, -12, -40, 26, 8], [1942, -9, -57, 41, 13], [1870, -6, -64, 50, 15], [1660, -5, -64, 54, 16], [1400, -3, -70, 63, 17], [1130, -3, -86, 78, 20], [850, -5, -108, 102, 24], [570, -8, -136, 142, 28], [430, -12, -152, 172, 31], [280, -16, -170, 206, 32], [100, -30, -200, 238, 30], [-60, -44, -212, 246, 20], [-170, -60, -200, 204, 14], [-260, -84, -174, 136, 8]]
EYE = (1647, 160)
NOS = (1400, 112, .30)
ER = .070
H_ = Head((float(X(0)), float(Z(240))), PITCH, HINGE, 0., UP, SHAPE, LO, EYE, ER)
sk2w, jw2w, skull_uv = H_.sk2w, H_.jw2w, H_.uv
SKULLISH = ('skull', 'jaw', 'cheek')


def lids(m):
    """A fleshy rim close against the ball, thick enough to survive in the light game mesh."""
    e = np.array([EYE[0] * mm, m.eye[1], EYE[1] * mm])
    for up, tilt, r in ((1, .90, .19), (-1, .92, .19)):
        L = []
        for t in np.linspace(0, np.pi, 13): a, q = np.cos(t) * 1.02, np.sin(t) * tilt * up; o = np.sqrt(max(1.12 ** 2 - a * a - q * q, .02)); w = r * (.66 + .34 * np.sin(t)); L.append((e[0] - a * ER, e[1] + (o - .15) * ER, e[2] + q * ER, w * ER, w * ER))
        m.tube('lids', H_.sk2w(L), .10 * ER, n=60)


def add_head(m, gape=GAPE, h=.006):
    W, J, F, U = H_.W, lambda *p: H_.J(gape, *p), (H_.c, 0, -H_.s), (H_.s, 0, H_.c); m.group('skull', .09); m.vol('skull', H_.upper(h, 2.), rot=H_.SK); T = lambda pts, k, w=U, n=50: m.tube('skull', W(*pts), k, wide=w, n=n)
    T([(1440, 88, 190, 18, 14), (1545, 128, 246, 28, 22), (1650, 152, 266, 32, 28), (1770, 176, 262, 34, 28)], .12); T([(1180, 0, 146, 18, 34), (1440, 0, 200, 30, 80), (1640, 0, 270, 34, 110), (1890, 0, 318, 40, 150)], .14)      # brow; roof of the skull
    T([(1420, 110, 40, 18, 14), (1550, 146, 40, 24, 18), (1680, 176, 40, 28, 20), (1810, 214, 40, 40, 24)], .08)                                                                       # cheek bone under the eye
    T([(1815, 192, 230, 90, 50), (1905, 212, 130, 130, 60), (1975, 226, 20, 120, 54)], .16, F); T([(1975, 0, 90, 236, 248), (2155, 0, 96, 280, 272), (2420, 0, 96, 270, 262)], .30)      # jaw muscle; the skull runs straight on into the body, with no neck to see
    m.group('jaw', 0); m.vol('jaw', H_.lower(h, 2.), rot=H_.jaw_rot(gape) @ np.vstack([H_.SK, [0, 0, 1]]))
    m.group('cheek', .060); m.tube('cheek', np.vstack([W((1865, 234, -20, 64, 32)), np.array([H_.mid(gape, 1765, -34, 216, 190, -44, 210, 44, 24)]), J((290, 166, -58, 40, 24)), J((400, 130, -76, 24, 16))]), 0, wide=F)      # corner of the mouth
    m.tube('cheek', np.vstack([W((1975, 0, 30, 190, 262)), J((-130, 0, -46, 210, 272)), J((-280, 0, -56, 236, 290))]), .22, wide=F); m.tube('cheek', J((-560, 0, -60, 280, 350), (-320, 0, -88, 216, 300), (-80, 0, -98, 140, 254), (180, 0, -104, 84, 186), (460, 0, -92, 44, 110), (760, 0, -74, 24, 60)), .14, wide=U)      # throat
    m.tube('cheek', H_.ring(m, *EYE, 92, 82, .04, 18, 11, -9, 4), .045, wide=F, n=140)
    H_.eyes(m, .66, .84, .84); lids(m); m.group('nostril', .010, 1); y = lambda u, v: H_.surf_y(m, u, v) / mm; c_, s_ = np.cos(NOS[2]), np.sin(NOS[2])
    m.tube('nostril', W(*[(NOS[0] + q * c_, y(NOS[0] + q * c_, NOS[1] + q * s_) - d_, NOS[1] + q * s_, a_, 13) for q, d_, a_ in ((-44, 0, 5), (-20, 10, 11), (6, 13, 13), (28, 10, 9), (44, 0, 5))]), 0, wide=U)


def add_teeth(m):
    """Large pointed cones, curved a little back, to the front of the cheeks; the upper row bites outside the lower. Gums hide their roots."""
    m.teeth = []; r = np.random.default_rng(14); UPA, LOA = H_.UP, H_.LO; at_, big = [0, 200, 700, 1380], [34, 45, 43, 27]
    for u in np.r_[16, np.linspace(66, 1370, 23)]:
        lip, w = np.interp(u, UPA[:, 0], UPA[:, 2]), np.interp(u, UPA[:, 0], UPA[:, 3]); L = np.interp(u, at_, big) * r.uniform(.72, 1.10); y = w * (.62 if u < 40 else .86) - 4; m.teeth.append((H_.W((u, y, lip + 14))[0], H_.W((u + L * .22, y - L * .02, lip - L))[0], H_.W((u - 12, y + 4, lip))[0] - H_.W((u, y, lip))[0], .0125 * L / 42, 1))
    for u in np.linspace(38, 1340, 23):
        s_ = HU - u; top, w = np.interp(s_, LOA[::-1, 0], LOA[::-1, 1]), np.interp(s_, LOA[::-1, 0], LOA[::-1, 3]); L = np.interp(u, at_, [32, 41, 39, 25]) * r.uniform(.72, 1.10); y = w * .74 - 4; m.teeth.append((H_.J(GAPE, (s_, y, top - 14))[0], H_.J(GAPE, (s_ - L * .2, y - L * .03, top + L))[0], H_.J(GAPE, (s_ + 12, y + 4, top))[0] - H_.J(GAPE, (s_, y, top))[0], .0125 * L / 42, 0))


tongue = lambda: H_.tongue(GAPE, ((490, 4, 60, 28), (720, 8, 48, 26), (980, 8, 36, 21), (1200, 2, 27, 14), (1340, 0, 16, 9), (1385, -4, 7, 5)))
def mouth_lining(P, N):
    u, v = skull_uv(P); return H_.lining(P, N, GAPE, 40, 1790, .5) * ~((v < -110) & (u < 300) & (N[:, 2] < 0))      # not the underside of the chin
