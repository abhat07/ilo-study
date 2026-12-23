"""Mosasaurus head, life size. Frame as in quad.Head (mm): u back from the snout tip, v up from the line of the mouth. Read off SaltieCroc's skeletal at 6.37 mm to a pixel: a skull of 1.43 m, wedge-shaped from the side and from above, eyes well back, nostrils on top of the snout well behind the tip, stout cone teeth."""
import numpy as np
from quad import Head, mm

GAPE = 2.3
PITCH = 1.
UP = [[-10, 40, -18, 26, 6], [8, 66, -20, 48, 16], [52, 104, -12, 76, 24], [180, 146, -4, 104, 32], [306, 178, 0, 119, 36], [434, 206, 6, 132, 40], [560, 232, 14, 158, 44], [690, 257, 20, 189, 50], [815, 278, 14, 227, 56], [945, 298, -8, 262, 60], [1070, 318, -30, 292, 60], [1200, 336, -40, 306, 56], [1330, 340, -40, 312, 44], [1460, 336, -20, 300, 26]]
SHAPE = {-10: [(.50, .93), (.85, .70), (1.0, .40), (.98, .10)], 180: [(.46, .945), (.80, .76), (.97, .42), (1.0, .10)], 560: [(.40, .955), (.70, .82), (.92, .46), (1.0, .12)], 945: [(.44, .965), (.76, .85), (.93, .50), (1.0, .14)], 1200: [(.42, .95), (.80, .78), (1.0, .46), (.97, .16)], 1460: [(.46, .94), (.84, .76), (1.0, .46), (.90, .16)]}
HINGE = (1.312, .032)
LO = [[1318, -56, -98, 36, 8], [1300, -50, -150, 60, 18], [1256, -44, -178, 82, 24], [1130, -37, -204, 102, 30], [930, -29, -216, 118, 34], [700, -15, -226, 152, 38], [500, -16, -234, 190, 42], [330, -44, -244, 232, 42], [180, -64, -240, 268, 38], [60, -60, -210, 276, 28], [-80, -56, -160, 230, 14]]
EYE = (943, 170)
NOS = (430, 150, .18)
ER = .052
_x, _z = 748 * .00637, 2 + 19 * .00637
H_ = Head((_x, _z), PITCH, HINGE, 0., UP, SHAPE, LO, EYE, ER)
sk2w, jw2w, skull_uv = H_.sk2w, H_.jw2w, H_.uv
SKULLISH = ('skull', 'jaw', 'cheek')


def lids(m):
    """A fleshy rim close against the ball, thick enough to survive in the light game mesh."""
    e = np.array([EYE[0] * mm, m.eye[1], EYE[1] * mm])
    for up, tilt, r in ((1, .84, .22), (-1, .72, .28)):
        L = []
        for t in np.linspace(0, np.pi, 13): a, q = np.cos(t) * 1.06, np.sin(t) * tilt * up; o = np.sqrt(max(1.14 ** 2 - a * a - q * q, .02)); w = r * (.62 + .38 * np.sin(t)); L.append((e[0] - a * ER, e[1] + (o - .16) * ER, e[2] + q * ER, w * ER, w * ER))
        m.tube('lids', H_.sk2w(L), .12 * ER, n=60)


def add_head(m, gape=GAPE, h=.006):
    W, J, F, U = H_.W, lambda *p: H_.J(gape, *p), (H_.c, 0, -H_.s), (H_.s, 0, H_.c); m.group('skull', .10); m.vol('skull', H_.upper(h, 2.), rot=H_.SK); T = lambda pts, k, w=U, n=50: m.tube('skull', W(*pts), k, wide=w, n=n)
    T([(700, 118, 200, 22, 12), (820, 156, 226, 32, 22), (935, 184, 240, 36, 28), (1060, 190, 246, 34, 24)], .16); T([(360, 0, 170, 18, 40), (520, 0, 206, 24, 70), (760, 0, 252, 30, 110), (980, 0, 286, 34, 140), (1200, 0, 306, 40, 150)], .14)      # brow; roof of the skull
    T([(640, 160, 50, 30, 14), (820, 208, 60, 40, 18), (980, 244, 62, 46, 22), (1140, 272, 70, 60, 26)], .10)                                                                       # cheek bone under the eye
    T([(1080, 214, 236, 90, 40), (1200, 236, 150, 130, 54), (1240, 244, 20, 110, 48)], .14, F); T([(1240, 0, 100, 236, 292), (1420, 0, 55, 318, 392), (1600, 0, -10, 340, 410), (1800, 0, -40, 230, 280)], .34)      # jaw muscle; back of the skull into the neck
    m.group('jaw', 0); m.vol('jaw', H_.lower(h, 2.), rot=H_.jaw_rot(gape) @ np.vstack([H_.SK, [0, 0, 1]]))
    m.group('cheek', .070); m.tube('cheek', np.vstack([W((1200, 256, -10, 64, 32)), np.array([H_.mid(gape, 1090, -60, 262, 236, -70, 244, 48, 24)]), J((320, 214, -76, 48, 26)), J((440, 180, -110, 30, 18))]), 0, wide=F)      # corner of the mouth
    m.tube('cheek', np.vstack([W((1340, 0, 40, 180, 300)), J((-130, 0, -40, 190, 310)), J((-260, 0, -60, 200, 330))]), .22, wide=F); m.tube('cheek', J((-560, 0, -60, 250, 420), (-330, 0, -110, 200, 360), (-80, 0, -140, 140, 280), (200, 0, -160, 90, 220), (480, 0, -168, 54, 150), (760, 0, -164, 30, 90)), .16, wide=U)      # throat
    m.tube('cheek', H_.ring(m, *EYE, 66, 56, .04, 15, 11, -6, 6), .045, wide=F, n=140)
    H_.eyes(m, .56, .70, .56); lids(m); m.group('nostril', .010, 1); y = lambda u, v: H_.surf_y(m, u, v) / mm; c_, s_ = np.cos(NOS[2]), np.sin(NOS[2])
    for u_ in (EYE[0] - 64, EYE[0] + 64): m.tube('lids', W(*[(u_, y(u_, EYE[1] + q) - d_, EYE[1] + q, r_, r_) for q, d_, r_ in ((-23, 10, 8), (-8, 8, 12), (8, 8, 12), (21, 10, 8))]), .016, wide=F)      # fleshy corners of the eye
    m.tube('nostril', W(*[(NOS[0] + q * c_, y(NOS[0] + q * c_, NOS[1] + q * s_) - d_, NOS[1] + q * s_, a_, 13) for q, d_, a_ in ((-46, 0, 6), (-20, 11, 13), (8, 14, 15), (32, 10, 11), (50, 0, 6))]), 0, wide=U)


def add_teeth(m):
    """Stout cones, slightly curved back, evenly spaced; the upper row bites outside the lower. Gums hide their roots."""
    m.teeth = []; r = np.random.default_rng(14); UPA, LOA = H_.UP, H_.LO
    for u in (20, 66, 122, 184, 246, 312, 384, 460, 536, 610, 682, 750, 812, 866):
        lip, w = np.interp(u, UPA[:, 0], UPA[:, 2]), np.interp(u, UPA[:, 0], UPA[:, 3]); L = np.interp(u, [0, 200, 550, 870], [56, 72, 76, 40]) * r.uniform(.86, 1.08); y = w * (.62 if u < 40 else .84) - 6; m.teeth.append((H_.W((u, y, lip + 24))[0], H_.W((u + L * .22, y - L * .04, lip - L))[0], H_.W((u - 12, y + 4, lip))[0] - H_.W((u, y, lip))[0], .0165 * L / 70, 1))
    for u in (44, 94, 152, 214, 280, 348, 422, 498, 572, 646, 716, 780, 838):
        s_ = 1312 - u; top, w = np.interp(s_, LOA[::-1, 0], LOA[::-1, 1]), np.interp(s_, LOA[::-1, 0], LOA[::-1, 3]); L = np.interp(u, [0, 200, 550, 870], [54, 68, 72, 38]) * r.uniform(.86, 1.08); y = w * .72 - 6; m.teeth.append((H_.J(GAPE, (s_, y, top - 24))[0], H_.J(GAPE, (s_ - L * .2, y - L * .03, top + L))[0], H_.J(GAPE, (s_ + 12, y + 4, top))[0] - H_.J(GAPE, (s_, y, top))[0], .0160 * L / 70, 0))


tongue = lambda: H_.tongue(GAPE, ((420, 6, 86, 34), (640, 14, 80, 34), (840, 14, 64, 28), (980, 2, 46, 18), (1070, 0, 26, 12), (1100, -4, 9, 6)))
def mouth_lining(P, N):
    u, v = skull_uv(P); return H_.lining(P, N, GAPE, 50, 1040, .5) * ~((v < -170) & (u < 300) & (N[:, 2] < 0))      # not the underside of the chin
