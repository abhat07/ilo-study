"""Rhamphorhynchus head, three times life size like the body. Frame as in quad.Head (mm at that size): u back from the beak tip, v up from the line of the mouth. The outline is read off the oldest, largest skull (NHMUK PV OR 37002, 201 mm) in S. McDavid's drawing (docs/valley-refs/rhamphorhynchus, CC BY 4.0). No crest: the one once reported was a trick of the rock."""
import numpy as np
from quad import Head, mm

GAPE = 3.
PITCH = 4.
UP = [[-6, 17, 11, 2.5, 1], [10, 21, 8, 6, 2], [40, 27, 3, 11, 3], [100, 37, 6, 17, 4], [156, 47, 9, 21, 5], [215, 60, 5, 26, 6], [270, 73, 0, 31, 7], [330, 87, -6, 39, 8], [390, 100, -18, 50, 9], [440, 110, -34, 61, 10], [490, 115, -46, 67, 8], [535, 107, -38, 62, 6], [574, 80, -18, 47, 4]]
SHAPE = {0: [(.36, .92), (.68, .68), (.90, .36), (1.0, .06)], 215: [(.30, .93), (.60, .72), (.86, .38), (1.0, .06)], 390: [(.34, .94), (.66, .78), (.92, .46), (1.0, .10)], 490: [(.40, .95), (.74, .80), (.98, .50), (1.0, .14)], 574: [(.46, .93), (.80, .74), (1.0, .46), (.86, .14)]}
HINGE = (.481, -.067)
LO = [[462, 71, 65, 2.5, .6], [448, 64, 49, 6, 1.2], [420, 58, 38, 10, 2.5], [385, 60, 36, 14, 4], [336, 67, 40, 18, 5], [290, 69, 38, 23, 6], [244, 68, 32, 28, 7], [180, 62, 21, 37, 8], [117, 53, 9, 47, 9], [60, 39, -9, 56, 9], [20, 21, -21, 59, 7], [-16, 3, -25, 46, 4]]
EYE = (437, 57)
NOS = (243, 43, .20)
ER = .0350
H_ = Head((1.196, 1.098), PITCH, HINGE, 0., UP, SHAPE, LO, EYE, ER)
sk2w, jw2w, skull_uv = H_.sk2w, H_.jw2w, H_.uv
SKULLISH = ('skull', 'jaw', 'cheek')
# teeth, front to back: place along the jaw, length. Ten above and seven below on each side, needle-like, thrown forward and out; the fourth above is the longest (20 mm in life)
TOP = [(40, 44), (76, 38), (114, 53), (154, 60), (202, 44), (246, 26), (282, 18), (312, 16), (338, 14), (361, 12)]
LOW = [(58, 46), (94, 52), (134, 56), (178, 46), (224, 38), (268, 28), (318, 20)]


def add_head(m, gape=GAPE, h=.0022):
    W, J, F, U = H_.W, lambda *p: H_.J(gape, *p), (H_.c, 0, -H_.s), (H_.s, 0, H_.c); m.group('skull', .025); m.vol('skull', H_.upper(h, .5), rot=H_.SK); T = lambda pts, k, w=U, n=60: m.tube('skull', W(*pts), k, wide=w, n=n)
    T([(352, 30, 70, 5, 5), (392, 43, 84, 9, 8), (438, 53, 93, 11, 9), (484, 53, 90, 10, 9), (522, 46, 78, 6, 7)], .045); T([(345, 38, -2, 9, 8), (400, 52, 2, 12, 10), (450, 63, 4, 14, 12), (500, 62, 12, 16, 14)], .03)      # brow and cheek bones round the big eye
    T([(478, 48, 40, 34, 20), (490, 50, -4, 32, 22), (488, 46, -44, 22, 20)], .04, F); T([(470, 0, 78, 40, 40), (520, 0, 60, 52, 50), (570, 0, 42, 50, 46), (615, 0, 24, 40, 38)], .05)      # jaw muscle; back of the skull into the neck
    m.group('jaw', 0); m.vol('jaw', H_.lower(h, .5), rot=H_.jaw_rot(gape) @ np.vstack([H_.SK, [0, 0, 1]]))
    m.group('cheek', .022); m.tube('cheek', np.vstack([W((455, 52, -36, 24, 12)), np.array([H_.mid(gape, 408, -26, 49, 72, 42, 47, 14, 8)]), J((112, 43, 48, 10, 6))]), 0, wide=F)
    m.tube('cheek', J((-300, 0, -8, 22, 24), (-240, 0, 14, 32, 32), (-170, 0, 18, 40, 39), (-90, 0, 4, 43, 42), (-30, 0, -2, 44, 45), (40, 0, 4, 28, 42), (110, 0, 20, 15, 30), (190, 0, 36, 7, 16), (270, 0, 48, 2, 5)), .06, wide=U)      # throat
    m.tube('cheek', H_.ring(m, *EYE, 45, 42, .1, 8, 6, -3, 3), .024, wide=F, n=140); H_.eyes(m, .60, .74, .62); e = np.array([EYE[0] * mm, m.eye[1], EYE[1] * mm])
    for up, tilt, r in ((1, .84, .22), (-1, .74, .25)):      # a fleshy rim close against the ball
        L = []
        for t in np.linspace(0, np.pi, 13): a, q = np.cos(t) * 1.04, np.sin(t) * tilt * up; o = np.sqrt(max(1.13 ** 2 - a * a - q * q, .02)); w = r * (.64 + .36 * np.sin(t)); L.append((e[0] - a * ER, e[1] + (o - .16) * ER, e[2] + q * ER, w * ER, w * ER))
        m.tube('lids', sk2w(L), .11 * ER, n=60)
    m.group('nostril', .003, 1); y = lambda u, v: H_.surf_y(m, u, v, .2) / mm; c_, s_ = np.cos(NOS[2]), np.sin(NOS[2])
    m.tube('nostril', W(*[(NOS[0] + q * c_, y(NOS[0] + q * c_, NOS[1] + q * s_) - d_, NOS[1] + q * s_, a_, 4) for q, d_, a_ in ((-27, 0, 1.4), (-12, 3, 3.4), (6, 3.6, 3.9), (20, 2, 2.8), (31, 0, 1.4))]), 0, wide=U)


def add_teeth(m):
    m.teeth = []; UPA, LOA = H_.UP, H_.LO
    for i, (u, L) in enumerate(TOP):
        lip, w = np.interp(u, UPA[:, 0], UPA[:, 2]), np.interp(u, UPA[:, 0], UPA[:, 3]); k = np.interp(u, [40, 160, 250, 361], [1, .85, .45, .15]); y = w * .86; d = np.array([-.62 * k, .16 + .46 * k, -.78]); d /= np.linalg.norm(d)
        a = np.array([u, y, lip + 7.]); m.teeth.append((H_.W(a)[0], H_.W(a + d * (L + 7))[0], (H_.W((u - 4 * k, y + 5 * k, lip))[0] - H_.W((u, y, lip))[0]) * L / 40, .0024 + .0052 * L / 60, 1))
    for i, (u, L) in enumerate(LOW):
        s_ = HINGE[0] * 1e3 - u; top, w = np.interp(s_, LOA[::-1, 0], LOA[::-1, 1]), np.interp(s_, LOA[::-1, 0], LOA[::-1, 3]); k = np.interp(u, [58, 180, 270, 320], [1, .85, .5, .25]); y = w * .88; d = np.array([.62 * k, .20 + .50 * k, .74]); d /= np.linalg.norm(d)
        a = np.array([s_, y, top - 7.]); m.teeth.append((H_.J(GAPE, a)[0], H_.J(GAPE, a + d * (L + 7))[0], (H_.J(GAPE, (s_ + 4 * k, y + 5 * k, top))[0] - H_.J(GAPE, (s_, y, top))[0]) * L / 40, .0024 + .0050 * L / 60, 0))


tongue = lambda: H_.tongue(GAPE, ((30, 2, 20, 8), (80, 3, 19, 8), (150, 3, 15, 7), (220, 3, 10, 5), (265, 2, 4, 3)))
def mouth_lining(P, N):
    u, v = skull_uv(P); return H_.lining(P, N, GAPE, 30, 425, .10) * (N[:, 1] < .6)
