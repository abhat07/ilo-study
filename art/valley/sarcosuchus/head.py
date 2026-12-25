"""Sarcosuchus head. Frame as in quad.Head: u back from the snout tip, v up from the tooth line. Tables are in mm of the skull drawings by LiterallyMiguel (CC BY 4.0, from a scan of MNHN GDF 662), sculpted K times that size like the body.
A flat gutter of a snout, three quarters of the skull, that widens to a round bulb hanging over the lower jaw; big hooked front teeth, a gap behind them where the first lower fangs stand; eyes tipped up on raised rims; a broad low back of the skull."""
import numpy as np
from quad import Head, mm
from body import K

GAPE = 2.6
PITCH = 1.5
_U = [[-14, 118, 92, 34, 2], [-6, 142, 78, 72, 3], [8, 168, 58, 114, 5], [28, 194, 32, 156, 8], [54, 216, 12, 188, 10], [90, 236, 2, 207, 12], [130, 250, 0, 217, 14], [165, 260, 10, 220, 14], [200, 266, 44, 216, 14], [240, 268, 66, 207, 14], [290, 262, 66, 194, 14], [350, 248, 52, 178, 14], [430, 218, 30, 164, 14], [520, 176, 8, 154, 14], [610, 150, -8, 149, 14], [750, 134, -20, 148, 14], [900, 136, -16, 156, 15],
      [1020, 150, -8, 182, 16], [1100, 172, -2, 220, 18], [1180, 202, 6, 266, 20], [1260, 226, 14, 308, 20], [1350, 240, 22, 348, 20], [1450, 242, 26, 384, 18], [1550, 236, 26, 410, 16], [1640, 230, 26, 416, 12], [1760, 224, 40, 402, 8], [1900, 206, 60, 372, 6], [2060, 160, 80, 300, 4]]
SHAPE = {-14: [(.52, .93), (.86, .74), (1., .46), (.94, .14)], 150: [(.46, .955), (.80, .80), (1., .47), (.95, .14)], 430: [(.50, .95), (.84, .78), (1., .42), (.98, .12)], 900: [(.52, .945), (.84, .76), (1., .40), (.99, .12)], 1200: [(.46, .955), (.68, .80), (.92, .42), (1., .14)], 1450: [(.48, .965), (.62, .80), (.90, .44), (1., .18)], 2060: [(.46, .95), (.68, .80), (.92, .46), (1., .18)]}
_H = (1670, 22)
_l = np.array(_U); _top = lambda s: float(np.interp(_H[0] - s, _l[:, 0], _l[:, 2]) - _H[1] - 6)          # the lower lip follows the upper one, but not up into the gap behind the bulb
_t = lambda s: min(_top(s), -14 - .02 * max(0, 1240 - s)) if s > 1100 else _top(s)
_L = [[s, _t(s) + e, b, w, f] for s, e, b, w, f in ((1484, -26, -62, 36, 2), (1474, -14, -76, 68, 4), (1450, -5, -90, 100, 8), (1415, 0, -100, 114, 12), (1370, 0, -108, 112, 14), (1300, 0, -116, 98, 15), (1220, 0, -124, 90, 16), (1100, 0, -138, 86, 17), (960, 0, -154, 88, 18), (840, 0, -170, 98, 20), (740, 0, -182, 122, 22), (620, 0, -196, 172, 24), (500, 0, -208, 232, 26), (380, -4, -220, 294, 26), (250, -6, -232, 352, 24), (100, -8, -240, 398, 20), (-30, -10, -236, 414, 14), (-150, -20, -214, 402, 10), (-250, -50, -170, 366, 6))]
UP = [[r * K for r in q] for q in _U]; LO = [[r * K for r in q] for q in _L]; SHAPE = {k * K: v for k, v in SHAPE.items()}
HINGE = (_H[0] * K * mm, _H[1] * K * mm)
EYE = (1222 * K, 186 * K)
NOS = (112, 30)      # along, and out from the middle: two slits side by side on a low mound on top of the bulb
ER = .042 * K
H_ = Head((4.74 * K, .905 * K), PITCH, HINGE, 0., UP, SHAPE, LO, EYE, ER)
sk2w, jw2w, skull_uv = H_.sk2w, H_.jw2w, H_.uv
SKULLISH = ('skull', 'jaw', 'cheek')
q_ = lambda P: np.array(P, float) * K


def lids(m):
    """A fleshy rim close against the ball, thick enough to survive in the light game mesh."""
    e = np.array([EYE[0] * mm, m.eye[1], EYE[1] * mm])
    for up, tilt, r in ((1, .74, .25), (-1, .70, .25)):
        L = []
        for t in np.linspace(0, np.pi, 13): a, q = np.cos(t) * 1.02, np.sin(t) * tilt * up; o = np.sqrt(max(1.12 ** 2 - a * a - q * q, .02)); w = r * (.66 + .34 * np.sin(t)); L.append((e[0] - a * ER, e[1] + (o - .13) * ER, e[2] + q * ER, w * ER, w * ER))
        m.tube('lids', H_.sk2w(L), .10 * ER, n=60)


def add_head(m, gape=GAPE, h=.004):
    W, J, F, U = (lambda *p: H_.W(*q_(p))), (lambda *p: H_.J(gape, *q_(p))), (H_.c, 0, -H_.s), (H_.s, 0, H_.c); mid = lambda u, v, y, s, hh, y2, a, b: H_.mid(gape, *q_((u, v, y, s, hh, y2, a, b)))
    m.group('skull', .06 * K); m.vol('skull', H_.upper(h, .8), rot=H_.SK); T = lambda pts, k, w=U, n=50: m.tube('skull', W(*pts), k * K, wide=w, n=n)
    T([(1040, 90, 124, 22, 10), (1130, 122, 160, 34, 26), (1222, 152, 204, 66, 58), (1300, 164, 192, 46, 34), (1420, 176, 186, 36, 20), (1600, 180, 176, 26, 10)], .06)                                                       # raised rim that carries the eye
    T([(1060, 150, 60, 26, 14), (1180, 214, 78, 40, 20), (1320, 296, 92, 52, 26), (1460, 344, 104, 50, 24), (1620, 356, 100, 46, 18), (1800, 330, 90, 40, 10)], .08)                                                             # cheek bone
    T([(66, 0, 196, 60, 14), (112, 0, 222, 78, 26), (160, 0, 240, 74, 24), (210, 0, 250, 50, 14)], .05, (0, 1, 0))                                                                                      # mound round the nostrils
    m.group('jaw', 0); m.vol('jaw', H_.lower(h, .8), rot=H_.jaw_rot(gape) @ np.vstack([H_.SK, [0, 0, 1]]))
    m.group('cheek', .045 * K); m.tube('cheek', [mid(1290, 6, 290, 380, -18, 262, 18, 10), mid(1360, 10, 326, 310, -20, 300, 44, 22), mid(1440, 16, 356, 230, -16, 336, 70, 32), mid(1540, 20, 380, 130, -20, 368, 92, 38), mid(1660, 20, 384, 10, -40, 380, 104, 42)], 0, wide=U)                       # corner of the mouth
    m.tube('cheek', np.vstack([W((1560, 0, 100, 300, 90)), W((1700, 0, 80, 330, 120)), W((1850, 0, 60, 340, 140)), W((2000, 0, 40, 300, 130))]), .14 * K, wide=(0, 1, 0))                              # back of the skull into the neck
    m.tube('cheek', np.vstack([J((640, 0, -140, 60, 30)), J((460, 0, -160, 150, 50)), J((260, 0, -176, 250, 70)), J((60, 0, -180, 310, 90)), J((-140, 0, -176, 330, 110)), J((-320, 0, -170, 310, 120))]), .10 * K, wide=(0, 1, 0))      # throat
    m.tube('cheek', np.vstack([J((520, 150, -110, 30, 20)), J((400, 230, -120, 56, 34)), J((250, 300, -130, 84, 50)), J((80, 334, -130, 104, 70)), J((-120, 326, -130, 110, 76)), J((-330, 290, -130, 100, 66)), J((-560, 240, -120, 70, 40))]), .12 * K, wide=U)      # the big closing muscle that bulges behind the jaw
    m.tube('cheek', H_.ring(m, *EYE, 58 * K, 38 * K, .06, 12 * K, 9 * K, -6 * K, 5 * K), .030 * K, wide=F, n=140)
    H_.eyes(m, .92, .72, .64); lids(m); m.group('nostril', .008 * K, 1); g = np.arange(100, 330, .5) * K
    top = lambda u, y: g[np.where(m.at(H_.sk2w(np.c_[np.full(len(g), u * K), np.full(len(g), y * K), g] * mm)) < 0)[0].max()] / K
    m.tube('nostril', W(*[(u, y, top(u, y) - d, a, a * 1.3) for u, y, d, a in ((78, 20, 0, 5), (94, 30, 9, 10), (114, 36, 13, 13), (136, 34, 11, 12), (154, 24, 0, 6))]), 0, wide=(0, 1, 0))


def add_teeth(m):
    """Five a side in the bulb, the third and fourth the largest, then thirty in a straight row; below, four at the tip with two big fangs, a gap, and a row that closes inside the upper one. Thick, round and barely curved."""
    m.teeth = []; r = np.random.default_rng(6); UPA, LOA = H_.UP / K, H_.LO / K
    up = [(98, 44, 44, .02), (104, 82, 54, .04), (118, 124, 88, .08), (140, 164, 84, .10), (168, 184, 50, .08)] + [(u, None, L, .05) for u, L in zip(np.linspace(300, 1130, 28), np.interp(np.linspace(0, 1, 28), [0, .1, .3, .6, 1], [46, 58, 72, 62, 28]))]
    for u, y, L, out in up:
        lip, w = np.interp(u, UPA[:, 0], UPA[:, 2]), np.interp(u, UPA[:, 0], UPA[:, 3]); y = y or w * .90 - 4; L *= r.uniform(.88, 1.08); rt = ((8 + .13 * L) if u < 200 else (4 + .115 * L)) * K * mm
        m.teeth.append((H_.W(q_((u, y, lip + 16)))[0], H_.W(q_((u + L * .16, y + L * out, lip - L)))[0], H_.W(q_((u - 10, y + 3, lip)))[0] - H_.W(q_((u, y, lip)))[0], rt, 1))
    lo = [(1470, 18, 34), (1462, 50, 46), (1440, 82, 86), (1404, 100, 92)] + [(s, None, L) for s, L in zip(np.linspace(1300, 560, 26), np.linspace(34, 20, 26))]
    for s, y, L in lo:
        top, w = np.interp(s, LOA[::-1, 0], LOA[::-1, 1]), np.interp(s, LOA[::-1, 0], LOA[::-1, 3]); y = y or w * .78 - 3; L *= r.uniform(.88, 1.08); m.teeth.append((H_.J(GAPE, q_((s, y, top - 16)))[0], H_.J(GAPE, q_((s + (L * .10 if s > 1390 else -L * .12), y + L * .06, top + L)))[0], H_.J(GAPE, q_((s + 10, y + 3, top)))[0] - H_.J(GAPE, q_((s, y, top)))[0], ((7 + .13 * L) if s > 1390 else (4 + .12 * L)) * K * mm, 0))


tongue = lambda: H_.tongue(GAPE, [tuple(np.array(r) * K) for r in ((420, 4, 130, 22), (640, 6, 84, 22), (860, 6, 60, 20), (1040, 4, 52, 16), (1150, 2, 34, 10), (1190, 0, 10, 5))])
def mouth_lining(P, N):
    u, v = skull_uv(P); return H_.lining(P, N, GAPE, 60 * K, 1400 * K, .7) * ~((v < -70 * K) & (N[:, 2] < 0))
