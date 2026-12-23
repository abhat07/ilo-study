"""Pteranodon head, life size. Frame as in quad.Head (mm): u back from the beak tip, v up from the line of the mouth. The outline is read off YPM 2437, a grown male with the long narrow crest, in M. Martyniuk's drawing (docs/valley-refs/pteranodon/bennett.png, CC BY 3.0) at 4.5 mm to a pixel: beak tip to eye 1.0 m. No teeth: the name means 'winged and toothless'."""
import numpy as np
from quad import Head, mm

GAPE = .6
PITCH = 7.
K = 4.5
pu, pv = lambda px: (877 - px) * K, lambda py: (300 - py) * K
UP = [[-4, 107, 101, 2.5, 1], [12, 107, 98, 5, 2], [77, 95, 77, 9.5, 3], [167, 77, 50, 13, 4], [257, 65, 27, 16, 5], [392, 58, 9, 21, 6], [527, 55, 1, 26, 8], [662, 67, -1, 32, 9], [797, 89, -2, 41, 10], [887, 112, -5, 51, 10], [977, 136, -18, 58, 10], [1040, 132, -30, 55, 8], [1090, 96, -26, 40, 6]]
SHAPE = {0: [(.30, .90), (.62, .62), (.86, .34), (1.0, .06)], 392: [(.20, .93), (.44, .70), (.74, .36), (1.0, .05)], 797: [(.22, .94), (.50, .74), (.82, .40), (1.0, .08)], 977: [(.36, .95), (.70, .78), (.98, .46), (1.0, .14)], 1090: [(.44, .93), (.80, .74), (1.0, .44), (.86, .14)]}
HINGE = (1.057, -.100)
LO = [[841, 134, 129, 2, 1], [822, 134, 120, 5, 2], [755, 117, 94, 9, 3], [665, 104, 66, 13, 5], [530, 97, 38, 18, 8], [395, 95, 19, 24, 10], [260, 97, 7, 31, 11], [170, 93, -7, 38, 12], [80, 74, -26, 45, 12], [14, 34, -54, 38, 8], [-26, -4, -64, 22, 4]]
EYE = (992, 60)
NOS = (770, 46, .12)
ER = .0225
H_ = Head((1.868, 1.178), PITCH, HINGE, 0., UP, SHAPE, LO, EYE, ER)
sk2w, jw2w, skull_uv = H_.sk2w, H_.jw2w, H_.uv
SKULLISH = ('skull', 'jaw', 'cheek', 'crest')
CREST = np.array([(1000, 74, 64, 24), (1052, 112, 56, 18), (1102, 153, 44, 13.5), (1192, 225, 33, 10.5), (1291, 297, 30, 9), (1399, 382, 27, 8), (1480, 445, 20, 6.5), (1525, 481, 11, 4.5), (1543, 495, 4, 2.4)], float)      # u, v, half-depth, half-thickness


def add_head(m, gape=GAPE, h=.0022):
    W, J, F, U = H_.W, lambda *p: H_.J(gape, *p), (H_.c, 0, -H_.s), (H_.s, 0, H_.c); m.group('skull', .025); m.vol('skull', H_.upper(h, .5), rot=H_.SK); T = lambda pts, k, w=U, n=60: m.tube('skull', W(*pts), k, wide=w, n=n)
    T([(900, 34, 92, 8, 7), (955, 44, 104, 11, 9), (1005, 46, 106, 12, 10), (1050, 38, 98, 10, 9)], .03); T([(870, 42, -4, 9, 8), (940, 50, 6, 11, 9), (1010, 52, 16, 13, 11), (1062, 44, 10, 16, 14)], .03)      # brow and cheek bones round the eye
    T([(1006, 34, -20, 26, 28), (1040, 30, -62, 24, 24), (1056, 24, -96, 16, 16)], .04, F); T([(1030, 0, 20, 62, 44), (1080, 0, 0, 52, 44), (1130, 0, -26, 36, 32)], .05)      # jaw muscle; back of the skull
    m.group('crest', .040); d = np.gradient(CREST[:, :2], axis=0); d /= np.linalg.norm(d, axis=1)[:, None]; m.tube('crest', W(*[(u, 0, v, a, b) for u, v, a, b in CREST]), 0, wide=tuple(np.array(F) * .65 + np.array(U) * .76), n=200)
    m.group('jaw', 0); m.vol('jaw', H_.lower(h, .5), rot=H_.jaw_rot(gape) @ np.vstack([H_.SK, [0, 0, 1]]))
    m.group('cheek', .022); m.tube('cheek', np.vstack([W((1000, 38, -10, 22, 10)), np.array([H_.mid(gape, 925, -12, 36, 126, 80, 35, 15, 7)]), J((180, 29, 76, 12, 5))]), 0, wide=F)
    m.tube('cheek', J((-110, 0, 0, 40, 40), (-20, 0, -18, 40, 40), (80, 0, -14, 32, 34), (180, 0, 0, 18, 24), (300, 0, 14, 7, 14)), .06, wide=U)      # throat
    m.tube('cheek', H_.ring(m, *EYE, 31, 28, .1, 6.5, 5, -2.5, 3), .020, wide=F, n=140); H_.eyes(m, .60, .72, .58); e = np.array([EYE[0] * mm, m.eye[1], EYE[1] * mm])
    for up, tilt, r in ((1, .84, .22), (-1, .72, .28)):      # a fleshy rim close against the ball
        L = []
        for t in np.linspace(0, np.pi, 13): a, q = np.cos(t) * 1.06, np.sin(t) * tilt * up; o = np.sqrt(max(1.14 ** 2 - a * a - q * q, .02)); w = r * (.62 + .38 * np.sin(t)); L.append((e[0] - a * ER, e[1] + (o - .16) * ER, e[2] + q * ER, w * ER, w * ER))
        m.tube('lids', sk2w(L), .12 * ER, n=60)
    m.group('nostril', .003, 1); y = lambda u, v: H_.surf_y(m, u, v, .2) / mm; c_, s_ = np.cos(NOS[2]), np.sin(NOS[2])
    m.tube('nostril', W(*[(NOS[0] + q * c_, y(NOS[0] + q * c_, NOS[1] + q * s_) - d_, NOS[1] + q * s_, a_, 4) for q, d_, a_ in ((-24, 0, 1.4), (-10, 3, 3.2), (6, 3.4, 3.6), (18, 2, 2.6), (28, 0, 1.4))]), 0, wide=U)


tongue = lambda: H_.tongue(GAPE, ((60, 2, 22, 7), (130, 3, 21, 7), (230, 3, 16, 6), (330, 3, 10, 5), (400, 2, 4, 3)))
def mouth_lining(P, N):
    u, v = skull_uv(P); return H_.lining(P, N, GAPE, 60, 930, .10) * (N[:, 1] < .6)
