"""Ichthyosaurus head, three times life size like the body. Frame as in quad.Head (mm at that size): u back from the snout tip, v up from the line of the mouth. An adult skull of 0.5 m: long thin snout, very large eye, nostril just in front of it, many fine needle teeth."""
import numpy as np
from quad import Head, mm
from body import X, Z

GAPE = 2.4
PITCH = 3.
UP = [[-10, 20, -14, 15, 5], [12, 36, -14, 29, 11], [70, 47, -10, 37, 13], [200, 60, -6, 45, 16], [380, 76, -2, 54, 19], [560, 96, 0, 63, 22], [720, 128, 2, 79, 27], [840, 174, 4, 116, 34], [950, 238, 2, 172, 42], [1060, 294, -6, 208, 48], [1170, 332, -16, 230, 50], [1290, 364, -26, 252, 50], [1400, 386, -24, 266, 44], [1500, 384, 0, 256, 34], [1600, 350, 40, 214, 24], [1690, 280, 90, 140, 14]]
SHAPE = {-10: [(.50, .93), (.85, .70), (1.0, .40), (.98, .10)], 200: [(.46, .95), (.80, .77), (.98, .42), (1.0, .10)], 720: [(.40, .96), (.72, .80), (.94, .44), (1.0, .12)], 1060: [(.52, .97), (.86, .85), (.985, .56), (1.0, .18)], 1690: [(.42, .955), (.78, .82), (.98, .52), (.97, .18)]}
HINGE = (1.385, .010)
LO = [[1392, -10, -32, 17, 5], [1370, -8, -46, 28, 9], [1310, -6, -54, 34, 11], [1150, -5, -62, 40, 13], [960, -3, -70, 47, 15], [780, -3, -82, 56, 18], [620, -5, -102, 74, 22], [480, -8, -128, 104, 26], [350, -14, -158, 144, 30], [210, -22, -190, 188, 32], [80, -32, -220, 224, 30], [-60, -44, -226, 236, 20], [-170, -60, -206, 196, 14], [-260, -84, -174, 130, 8]]
EYE = (1072, 146)
NOS = (880, 96, .30)
ER = .104
H_ = Head((float(X(0)), float(Z(-52))), PITCH, HINGE, 0., UP, SHAPE, LO, EYE, ER)
sk2w, jw2w, skull_uv = H_.sk2w, H_.jw2w, H_.uv
SKULLISH = ('skull', 'jaw', 'cheek')


def lids(m):
    """A fleshy rim close against the ball, thick enough to survive in the light game mesh."""
    e = np.array([EYE[0] * mm, m.eye[1], EYE[1] * mm])
    for up, tilt, r in ((1, .98, .15), (-1, .94, .16)):
        L = []
        for t in np.linspace(0, np.pi, 13): a, q = np.cos(t) * 1.02, np.sin(t) * tilt * up; o = np.sqrt(max(1.12 ** 2 - a * a - q * q, .02)); w = r * (.66 + .34 * np.sin(t)); L.append((e[0] - a * ER, e[1] + (o - .15) * ER, e[2] + q * ER, w * ER, w * ER))
        m.tube('lids', H_.sk2w(L), .10 * ER, n=60)


def add_head(m, gape=GAPE, h=.006):
    W, J, F, U = H_.W, lambda *p: H_.J(gape, *p), (H_.c, 0, -H_.s), (H_.s, 0, H_.c); m.group('skull', .09); m.vol('skull', H_.upper(h, 2.), rot=H_.SK); T = lambda pts, k, w=U, n=50: m.tube('skull', W(*pts), k, wide=w, n=n)
    T([(890, 84, 172, 18, 14), (985, 130, 238, 28, 22), (1080, 158, 272, 32, 28), (1190, 180, 268, 34, 28)], .12); T([(780, 0, 118, 24, 40), (930, 0, 192, 30, 76), (1080, 0, 258, 34, 110), (1300, 0, 308, 40, 150)], .14)      # brow; roof of the skull
    T([(860, 92, 24, 18, 14), (980, 142, 18, 24, 18), (1100, 188, 16, 28, 20), (1230, 222, 30, 40, 24)], .08)                                                                       # cheek bone under the eye
    T([(1240, 196, 230, 90, 50), (1330, 214, 130, 130, 60), (1400, 224, 20, 120, 54)], .16, F); T([(1400, 0, 84, 240, 252), (1580, 0, 80, 300, 282), (1800, 0, 60, 330, 300)], .30)      # jaw muscle; the skull runs straight on into the body, with no neck to see
    m.group('jaw', 0); m.vol('jaw', H_.lower(h, 2.), rot=H_.jaw_rot(gape) @ np.vstack([H_.SK, [0, 0, 1]]))
    m.group('cheek', .060); m.tube('cheek', np.vstack([W((1290, 232, -20, 64, 32)), np.array([H_.mid(gape, 1190, -34, 212, 190, -44, 206, 44, 24)]), J((290, 164, -58, 40, 24)), J((400, 122, -76, 24, 16))]), 0, wide=F)      # corner of the mouth
    m.tube('cheek', np.vstack([W((1400, 0, 30, 190, 262)), J((-130, 0, -50, 210, 268)), J((-280, 0, -60, 230, 280))]), .22, wide=F); m.tube('cheek', J((-540, 0, -90, 280, 330), (-320, 0, -110, 216, 290), (-80, 0, -110, 140, 250), (180, 0, -110, 84, 180), (420, 0, -88, 44, 104), (640, 0, -70, 24, 56)), .14, wide=U)      # throat
    m.tube('cheek', H_.ring(m, *EYE, 124, 112, .04, 20, 12, -10, 4), .045, wide=F, n=140)
    H_.eyes(m, .64, .92, .86); lids(m); m.group('nostril', .010, 1); y = lambda u, v: H_.surf_y(m, u, v) / mm; c_, s_ = np.cos(NOS[2]), np.sin(NOS[2])
    m.tube('nostril', W(*[(NOS[0] + q * c_, y(NOS[0] + q * c_, NOS[1] + q * s_) - d_, NOS[1] + q * s_, a_, 13) for q, d_, a_ in ((-44, 0, 5), (-20, 10, 11), (6, 13, 13), (28, 10, 9), (44, 0, 5))]), 0, wide=U)


def add_teeth(m):
    """Fine cones, slightly curved back, closely spaced; the upper row bites outside the lower. Gums hide their roots."""
    m.teeth = []; r = np.random.default_rng(14); UPA, LOA = H_.UP, H_.LO
    for u in np.r_[18, np.linspace(52, 830, 22)]:
        lip, w = np.interp(u, UPA[:, 0], UPA[:, 2]), np.interp(u, UPA[:, 0], UPA[:, 3]); L = np.interp(u, [0, 200, 600, 830], [34, 42, 38, 24]) * r.uniform(.86, 1.08); y = w * (.62 if u < 40 else .86) - 4; m.teeth.append((H_.W((u, y, lip + 14))[0], H_.W((u + L * .24, y - L * .02, lip - L))[0], H_.W((u - 12, y + 4, lip))[0] - H_.W((u, y, lip))[0], .0085 * L / 40, 1))
    for u in np.linspace(34, 812, 22):
        s_ = 1385 - u; top, w = np.interp(s_, LOA[::-1, 0], LOA[::-1, 1]), np.interp(s_, LOA[::-1, 0], LOA[::-1, 3]); L = np.interp(u, [0, 200, 600, 830], [32, 38, 34, 22]) * r.uniform(.86, 1.08); y = w * .74 - 4; m.teeth.append((H_.J(GAPE, (s_, y, top - 14))[0], H_.J(GAPE, (s_ - L * .2, y - L * .03, top + L))[0], H_.J(GAPE, (s_ + 12, y + 4, top))[0] - H_.J(GAPE, (s_, y, top))[0], .0085 * L / 40, 0))


tongue = lambda: H_.tongue(GAPE, ((470, 4, 48, 26), (640, 8, 40, 24), (820, 8, 32, 20), (960, 2, 24, 13), (1060, 0, 14, 9), (1090, -4, 6, 5)))
def mouth_lining(P, N):
    u, v = skull_uv(P); return H_.lining(P, N, GAPE, 40, 1080, .5) * ~((v < -100) & (u < 300) & (N[:, 2] < 0))      # not the underside of the chin
