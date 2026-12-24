"""Metriorhynchus head, three times life size like the body. Frame as in quad.Head (mm at that size): u back from the snout tip, v up from the line of the mouth. A skull of about 0.6 m: long narrow snout, one nostril opening on top of its very tip, eye at the side tucked under a jutting brow, a broad low back of the skull over big jaw muscles."""
import numpy as np
from quad import Head, mm
from body import X, Z

GAPE = 2.4
PITCH = -3.
UP = [[-10, 40, -18, 26, 5], [12, 74, -14, 48, 11], [60, 98, -9, 66, 15], [135, 108, -7, 77, 17], [210, 110, -6, 81, 18], [330, 120, -4, 84, 19], [480, 129, -2, 92, 21], [720, 143, 0, 110, 24], [840, 152, 0, 128, 27], [960, 169, 0, 154, 30], [1080, 201, -2, 186, 34], [1200, 230, -6, 222, 38], [1320, 250, -12, 252, 40], [1440, 272, -18, 282, 40], [1560, 290, -18, 298, 36], [1680, 296, 0, 288, 28], [1830, 278, 40, 256, 20], [1980, 226, 90, 196, 12], [2120, 150, 90, 120, 8]]
SHAPE = {-10: [(.50, .93), (.85, .70), (1.0, .40), (.98, .10)], 200: [(.50, .95), (.84, .77), (.98, .42), (1.0, .10)], 840: [(.44, .96), (.76, .80), (.95, .44), (1.0, .12)], 1240: [(.44, .955), (.74, .79), (.93, .48), (1.0, .16)], 1500: [(.36, .95), (.66, .79), (.89, .50), (1.0, .18)], 2120: [(.33, .945), (.63, .78), (.88, .48), (.97, .18)]}
HINGE = (1.700, .020)
LO = [[1692, -16, -58, 24, 6], [1672, -18, -96, 44, 12], [1620, -20, -120, 59, 16], [1540, -20, -128, 67, 18], [1385, -20, -124, 71, 20], [1100, -20, -130, 82, 22], [860, -20, -144, 106, 25], [620, -22, -168, 160, 30], [380, -30, -204, 220, 34], [260, -38, -222, 246, 34], [140, -44, -234, 260, 34], [0, -46, -238, 262, 26], [-110, -52, -222, 236, 18], [-230, -72, -190, 170, 10]]
EYE = (1236, 112)
NOS = (92, 26)      # along, and out from the middle line: a pair of openings side by side in one pit on top of the tip
ER = .068
H_ = Head((float(X(0)), float(Z(22))), PITCH, HINGE, 0., UP, SHAPE, LO, EYE, ER)
sk2w, jw2w, skull_uv = H_.sk2w, H_.jw2w, H_.uv
SKULLISH = ('skull', 'jaw', 'cheek')


def lids(m):
    """A fleshy rim close against the ball, thick enough to survive in the light game mesh."""
    e = np.array([EYE[0] * mm, m.eye[1], EYE[1] * mm])
    for up, tilt, r in ((1, .80, .24), (-1, .78, .24)):
        L = []
        for t in np.linspace(0, np.pi, 13): a, q = np.cos(t) * 1.02, np.sin(t) * tilt * up; o = np.sqrt(max(1.12 ** 2 - a * a - q * q, .02)); w = r * (.66 + .34 * np.sin(t)); L.append((e[0] - a * ER, e[1] + (o - .15) * ER, e[2] + q * ER, w * ER, w * ER))
        m.tube('lids', H_.sk2w(L), .10 * ER, n=60)


def add_head(m, gape=GAPE, h=.006):
    W, J, F, U = H_.W, lambda *p: H_.J(gape, *p), (H_.c, 0, -H_.s), (H_.s, 0, H_.c); m.group('skull', .09); m.vol('skull', H_.upper(h, 2.), rot=H_.SK); T = lambda pts, k, w=U, n=50: m.tube('skull', W(*pts), k, wide=w, n=n)
    T([(1010, 128, 160, 16, 12), (1100, 172, 184, 28, 24), (1200, 206, 196, 36, 32), (1310, 222, 192, 30, 24), (1430, 222, 170, 16, 12)], .10); T([(900, 0, 138, 12, 34), (1080, 0, 184, 26, 66), (1260, 0, 226, 30, 80), (1420, 0, 254, 28, 74), (1600, 0, 266, 22, 60), (1800, 0, 240, 16, 46), (1980, 0, 196, 10, 28)], .14)      # the prefrontal bone juts over the eye like a cap; roof of the skull
    T([(980, 132, 26, 18, 14), (1120, 178, 22, 24, 18), (1260, 218, 20, 28, 20), (1400, 244, 34, 40, 24)], .08)                                                                       # cheek bone under the eye
    T([(1470, 214, 150, 70, 34), (1580, 236, 90, 120, 52), (1660, 246, 20, 120, 50), (1780, 196, -20, 60, 24), (1920, 130, -20, 30, 12)], .16, F); T([(1580, 0, 24, 256, 280), (1800, 0, 22, 268, 290), (2060, 0, 12, 268, 278), (2300, 0, 0, 236, 236), (2500, 0, 0, 170, 160)], .30)      # jaw muscle; back of the skull into the neck
    m.group('jaw', 0); m.vol('jaw', H_.lower(h, 2.), rot=H_.jaw_rot(gape) @ np.vstack([H_.SK, [0, 0, 1]]))
    m.group('cheek', .060); m.tube('cheek', np.vstack([W((1520, 262, -20, 64, 32)), np.array([H_.mid(gape, 1410, -36, 240, 290, -46, 230, 44, 24)]), J((400, 196, -62, 40, 24)), J((520, 160, -80, 24, 16))]), 0, wide=F)      # corner of the mouth
    m.tube('cheek', np.vstack([W((1690, 0, 10, 190, 262)), J((-110, 0, -60, 200, 268)), J((-260, 0, -70, 220, 276)), J((-480, 0, -60, 190, 236)), J((-720, 0, -40, 120, 150))]), .22, wide=F); m.tube('cheek', J((-1000, 0, 0, 120, 120), (-760, 0, -30, 196, 214), (-500, 0, -60, 256, 280), (-300, 0, -78, 226, 280), (-80, 0, -100, 150, 250), (160, 0, -120, 104, 216), (420, 0, -120, 68, 160), (700, 0, -104, 38, 94), (900, 0, -92, 22, 56)), .14, wide=U)      # throat
    m.tube('cheek', H_.ring(m, *EYE, 84, 74, .04, 15, 10, -7, 5), .040, wide=F, n=140)
    H_.eyes(m, .60, .74, .66); lids(m); m.group('nostril', .010, 1)
    for u0, u1, y0, r in ((56, 128, NOS[1], 9),):
        top = lambda u, y: (lambda v, f: v[np.where(f < 0)[0].max()])(np.arange(20, 200, .5), m.at(H_.sk2w(np.c_[np.full(360, u), np.full(360, y), np.arange(20, 200, .5)] * mm)))
        m.tube('nostril', W(*[(u, y0 + q, top(u, y0) - d_, a_, a_ * 1.0) for u, q, d_, a_ in ((u0, -5, 0, 5), (u0 + 18, -1, 9, r), (u0 + 42, 1, 12, r + 2), (u0 + 66, 0, 9, r - 1), (u1, -2, 0, 5))]), 0, wide=(0, 1, 0))


def add_teeth(m):
    """Slender curved cones, closely spaced, three larger ones at the tip; the upper row bites outside the lower. Gums hide their roots."""
    m.teeth = []; r = np.random.default_rng(14); UPA, LOA = H_.UP, H_.LO
    for u in np.r_[24, 64, 108, np.linspace(176, 1160, 24)]:
        lip, w = np.interp(u, UPA[:, 0], UPA[:, 2]), np.interp(u, UPA[:, 0], UPA[:, 3]); L = np.interp(u, [0, 60, 110, 180, 700, 1160], [40, 52, 56, 46, 46, 28]) * r.uniform(.88, 1.08); y = w * (.62 if u < 40 else .88) - 4; m.teeth.append((H_.W((u, y, lip + 14))[0], H_.W((u + L * .22, y + L * .04, lip - L))[0], H_.W((u - 12, y + 4, lip))[0] - H_.W((u, y, lip))[0], .0100 * L / 44, 1))
    for u in np.r_[42, 86, np.linspace(142, 1138, 24)]:
        s_ = HINGE[0] * 1e3 - u; top, w = np.interp(s_, LOA[::-1, 0], LOA[::-1, 1]), np.interp(s_, LOA[::-1, 0], LOA[::-1, 3]); L = np.interp(u, [0, 60, 180, 700, 1140], [44, 50, 42, 42, 26]) * r.uniform(.88, 1.08); y = w * .80 - 4; m.teeth.append((H_.J(GAPE, (s_, y, top - 14))[0], H_.J(GAPE, (s_ - L * .16, y + L * .02, top + L))[0], H_.J(GAPE, (s_ + 12, y + 4, top))[0] - H_.J(GAPE, (s_, y, top))[0], .0095 * L / 44, 0))


tongue = lambda: H_.tongue(GAPE, ((520, 4, 62, 28), (740, 8, 50, 26), (980, 8, 40, 22), (1160, 2, 28, 14), (1290, 0, 16, 9), (1330, -4, 6, 5)))
def mouth_lining(P, N):
    u, v = skull_uv(P); return H_.lining(P, N, GAPE, 40, 1330, .5) * ~((v < -100) & (u < 300) & (N[:, 2] < 0))      # not the underside of the chin
