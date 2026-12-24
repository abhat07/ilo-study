"""Liopleurodon head, life size. Frame as in quad.Head (mm): u back from the snout tip, v up from the line of the mouth.
Side view measured on Eotyrannu5's skull drawing (CC BY-SA 4.0), top view on Woodward's plate in Andrews 1913: 1.44 m to the end of the jaw. A long low wedge: the snout waisted a quarter of the way back, a step up in the lip at the front, nostrils small and just in front of the eye, a high crest where the jaw muscles sit, and fangs in two groups, lower ones first, that lock outside the lips."""
import numpy as np
from quad import Head, mm
from body import X

GAPE = 3.0
PITCH = 2.
UP = [[-8, 62, 26, 32, 5], [12, 88, 30, 52, 12], [48, 104, 36, 66, 18], [96, 114, 37, 73, 22], [146, 119, 36, 74, 24], [196, 122, 28, 74, 26], [246, 127, 15, 80, 28], [320, 137, 3, 92, 32], [400, 148, -3, 112, 34], [500, 161, -2, 134, 38], [600, 174, 0, 162, 42], [690, 189, 3, 186, 46], [780, 208, 7, 206, 50], [864, 238, 9, 222, 52], [940, 268, 4, 238, 52], [1020, 291, -14, 252, 50], [1100, 300, -34, 262, 44], [1200, 298, -44, 266, 34], [1300, 280, -40, 256, 26], [1420, 240, -30, 226, 24], [1540, 170, -20, 160, 20]]
SHAPE = {-8: [(.50, .93), (.85, .70), (1.0, .40), (.98, .10)], 146: [(.48, .95), (.82, .77), (.98, .42), (1.0, .10)], 246: [(.46, .95), (.78, .79), (.96, .43), (1.0, .11)], 500: [(.42, .955), (.70, .83), (.92, .47), (1.0, .12)], 780: [(.40, .955), (.68, .84), (.91, .52), (1.0, .15)], 960: [(.34, .955), (.62, .82), (.91, .52), (1.0, .17)], 1100: [(.36, .95), (.68, .80), (.95, .50), (1.0, .17)], 1300: [(.46, .94), (.82, .77), (1.0, .46), (.92, .16)]}
HINGE = (1.300, -.085)
_L = [(4, 24, -10, 34, 8), (22, 26, -34, 54, 16), (60, 31, -62, 74, 24), (110, 32, -84, 84, 28), (160, 31, -100, 86, 30), (215, 20, -113, 80, 32), (275, 5, -123, 82, 34), (350, -5, -133, 96, 36), (450, -7, -143, 118, 38), (600, -4, -153, 152, 42), (760, 2, -165, 192, 44), (900, 4, -183, 224, 44), (1010, -14, -202, 246, 40), (1130, -38, -216, 262, 34), (1260, -44, -216, 262, 26), (1380, -46, -196, 232, 14)]      # u, top, bottom, half-width, floor: the closed jaw
LO = [[HINGE[0] * 1e3 - u, t - HINGE[1] * 1e3, b - HINGE[1] * 1e3, w, f] for u, t, b, w, f in _L]
EYE = (798, 112)
NOS = (634, 134, .16)
ER = .046
H_ = Head((float(X(0)), 2 - .100), PITCH, HINGE, 0., UP, SHAPE, LO, EYE, ER)
sk2w, jw2w, skull_uv = H_.sk2w, H_.jw2w, H_.uv
SKULLISH = ('skull', 'jaw', 'cheek')


def lids(m):
    """A fleshy rim close against the ball, thick enough to survive in the light game mesh."""
    e = np.array([EYE[0] * mm, m.eye[1], EYE[1] * mm])
    for up, tilt, r in ((1, .80, .24), (-1, .74, .26)):
        L = []
        for t in np.linspace(0, np.pi, 13): a, q = np.cos(t) * 1.06, np.sin(t) * tilt * up; o = np.sqrt(max(1.14 ** 2 - a * a - q * q, .02)); w = r * (.62 + .38 * np.sin(t)); L.append((e[0] - a * ER, e[1] + (o - .16) * ER, e[2] + q * ER, w * ER, w * ER))
        m.tube('lids', H_.sk2w(L), .12 * ER, n=60)


def add_head(m, gape=GAPE, h=.005):
    W, J, F, U = H_.W, lambda *p: H_.J(gape, *p), (H_.c, 0, -H_.s), (H_.s, 0, H_.c); m.group('skull', .075); m.vol('skull', H_.upper(h, 2.), rot=H_.SK); T = lambda pts, k, w=U, n=50: m.tube('skull', W(*pts), k, wide=w, n=n)
    T([(620, 104, 146, 14, 10), (700, 132, 164, 24, 18), (790, 152, 182, 30, 24), (880, 150, 200, 28, 22), (950, 136, 220, 20, 18)], .11); T([(150, 0, 96, 12, 30), (330, 0, 114, 16, 40), (520, 0, 138, 20, 54), (720, 0, 166, 24, 76), (900, 0, 222, 32, 74), (1040, 0, 250, 38, 72), (1200, 0, 236, 48, 90), (1380, 0, 190, 50, 100)], .13)      # brow; the crest along the roof
    T([(560, 128, 40, 24, 13), (690, 168, 44, 34, 17), (820, 196, 40, 40, 20), (950, 216, 44, 46, 24)], .09)                                                                                    # cheek bone under the eye
    T([(930, 180, 176, 66, 32), (1020, 202, 128, 96, 46), (1110, 214, 60, 104, 48), (1160, 218, -10, 80, 42)], .11, F); T([(1090, 0, 54, 190, 224), (1270, 0, 26, 212, 246), (1480, 0, 12, 210, 240), (1740, 0, 4, 180, 204), (1980, 0, 10, 110, 130)], .26)      # jaw muscle; back of the skull into the neck
    T([(40, 48, 62, 16, 9), (90, 60, 66, 24, 12), (136, 62, 68, 26, 12), (190, 56, 66, 20, 10), (240, 52, 62, 12, 7)], .05)                                                                                                                 # roots of the front fangs swell the snout
    T([(270, 60, 50, 12, 7), (340, 80, 50, 20, 10), (400, 98, 52, 24, 12), (470, 114, 52, 20, 10), (540, 128, 50, 12, 7)], .06)                                                                                                             # and those of the big upper three
    m.group('jaw', 0); m.vol('jaw', H_.lower(h, 2.), rot=H_.jaw_rot(gape) @ np.vstack([H_.SK, [0, 0, 1]]))
    c = lambda u, v, y, a, b: (HINGE[0] * 1e3 - u, y, v - HINGE[1] * 1e3, a, b)
    m.group('cheek', .055); m.tube('cheek', np.vstack([W((1130, 234, -14, 54, 28)), np.array([H_.mid(gape, 1010, -18, 238, HINGE[0] * 1e3 - 1010, -26 - HINGE[1] * 1e3, 230, 42, 22)]), J(c(925, -48, 212, 34, 18)), J(c(800, -74, 180, 18, 10))]), 0, wide=F)      # corner of the mouth
    m.tube('cheek', np.vstack([W((1210, 0, 6, 140, 232)), J(c(1400, -40, 0, 158, 236)), J(c(1600, -46, 0, 164, 232))]), .24, wide=F); m.tube('cheek', J(c(1760, -70, 0, 170, 230), c(1520, -96, 0, 140, 236), c(1240, -124, 0, 100, 220), c(960, -128, 0, 66, 170), c(700, -116, 0, 40, 112), c(480, -104, 0, 22, 66)), .13, wide=U)      # throat
    m.tube('cheek', H_.ring(m, *EYE, 60, 52, .06, 14, 10, -6, 5), .040, wide=F, n=140)
    H_.eyes(m, .56, .72, .60); lids(m); m.group('nostril', .009, 1); y = lambda u, v: H_.surf_y(m, u, v) / mm; c_, s_ = np.cos(NOS[2]), np.sin(NOS[2])
    m.tube('nostril', W(*[(NOS[0] + q * c_, y(NOS[0] + q * c_, NOS[1] + q * s_) - d_, NOS[1] + q * s_, a_, 11) for q, d_, a_ in ((-28, 0, 4), (-12, 8, 8), (5, 10, 9), (20, 7, 7), (31, 0, 4))]), 0, wide=U)


# place along the jaw, length past the gum: fangs in two groups with a gap between, small hooks behind (read off the drawing)
UPT = [(14, 34), (48, 40), (92, 52), (136, 74), (184, 50), (296, 32), (340, 88), (390, 106), (444, 88), (490, 56), (526, 38)] + [(u, 27 - .012 * (u - 560)) for u in np.linspace(562, 930, 13)]
LOT = [(30, 34), (68, 50), (112, 66), (160, 86), (206, 78), (244, 64), (290, 34), (322, 26)] + [(u, 25 - .012 * (u - 540)) for u in np.linspace(362, 900, 17)]


def add_teeth(m):
    """Stout, slightly curved cones. Gums hide their roots."""
    m.teeth = []; r = np.random.default_rng(14); UPA, LOA = H_.UP, H_.LO; hs = HINGE[0] * 1e3
    for u, L in UPT:
        L *= r.uniform(.92, 1.06); lip, w = np.interp(u, UPA[:, 0], UPA[:, 2]), np.interp(u, UPA[:, 0], UPA[:, 3]); f = np.interp(u, [0, 20, 60, 110], [.40, .66, .86, .93]); y = w * f - 4; big = min(L / 90, 1); go = np.interp(u, [0, 60, 200], [.34, .12, -.14])
        m.teeth.append((H_.W((u + 4, y - 6, lip + 22))[0], H_.W((u - L * go, y + L * .13, lip - L))[0], H_.W((u - 12 * big - 3, y + 7 * big, lip))[0] - H_.W((u, y, lip))[0], .0050 + .0118 * big, 1))
    for u, L in LOT:
        L *= r.uniform(.92, 1.06); s_ = hs - u; top, w = np.interp(s_, LOA[::-1, 0], LOA[::-1, 1]), np.interp(s_, LOA[::-1, 0], LOA[::-1, 3]); f = np.interp(u, [0, 30, 60, 100, 260, 330], [.30, .58, .86, .95, .95, .80]); y = w * f - 4; big = min(L / 90, 1); go = np.interp(u, [0, 60, 200], [.42, .16, -.10]); out = np.interp(u, [0, 60, 240, 330], [.12, .24, .24, .02])
        m.teeth.append((H_.J(GAPE, (s_ - 4, y - 6, top - 22))[0], H_.J(GAPE, (s_ + L * go, y + L * out, top + L))[0], H_.J(GAPE, (s_ + 12 * big + 3, y + 7 * big, top))[0] - H_.J(GAPE, (s_, y, top))[0], .0050 + .0112 * big, 0))


tongue = lambda: H_.tongue(GAPE, ((420, 6, 84, 30), (620, 12, 74, 30), (800, 12, 56, 25), (930, 6, 38, 17), (1010, 1, 22, 11), (1040, -3, 8, 6)))
def mouth_lining(P, N):
    u, v = skull_uv(P); return H_.lining(P, N, GAPE, 40, 965, .5) * ~((v < -90) & (u < 260) & (N[:, 2] < 0))      # not the underside of the chin
