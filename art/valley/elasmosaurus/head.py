"""Elasmosaurus head, life size. Frame as in quad.Head (mm): u back from the snout tip, v up. Its own skull is a few pieces, so the shape is its close relative Styxosaurus snowii (diagram by fishboy86164577, CC BY 4.0, 1 px = 1 mm): small, low snout, eyes well forward and high, tall at the back where the jaw muscles sit, long fangs that cross outside the lips."""
import numpy as np
from quad import Head, mm

GAPE = 1.2
PITCH = 4.
UP = [[-9, -8, -24, 18, 3], [6, 6, -33, 29, 6], [50, 22, -46, 39, 10], [100, 37, -42, 45, 12], [145, 47, -36, 51, 14], [195, 66, -33, 66, 18], [240, 84, -33, 76, 22], [295, 98, -35, 84, 26], [355, 104, -38, 96, 28], [405, 100, -38, 101, 26], [450, 92, -26, 101, 22], [500, 84, -8, 98, 16], [555, 80, 6, 92, 10]]
SHAPE = {-9: [(.56, .92), (.88, .70), (1.0, .40), (.98, .10)], 100: [(.50, .95), (.82, .78), (.97, .42), (1.0, .10)], 195: [(.52, .955), (.82, .82), (.96, .48), (1.0, .12)], 295: [(.42, .93), (.80, .78), (1.0, .48), (.99, .14)], 405: [(.38, .93), (.78, .78), (1.0, .50), (.95, .16)], 555: [(.50, .94), (.86, .76), (1.0, .48), (.86, .18)]}
HINGE = (.462, -.050)
LO = [[458, 26, 4, 16, 3], [444, 20, -18, 30, 7], [410, 13, -38, 40, 11], [355, 9, -46, 46, 14], [280, 15, -42, 58, 16], [190, 16, -42, 76, 18], [110, 12, -46, 92, 18], [40, 10, -48, 100, 16], [0, 10, -42, 92, 12], [-50, 10, -28, 58, 6]]
EYE = (214, 24)
NOS = (150, 20, .35)
ER = .0245
H_ = Head((7.5, 2.055), PITCH, HINGE, 0., UP, SHAPE, LO, EYE, ER)
sk2w, jw2w, skull_uv = H_.sk2w, H_.jw2w, H_.uv
SKULLISH = ('skull', 'jaw', 'cheek')


def lids(m):
    """A fleshy rim close against the ball, thick enough to survive in the light game mesh."""
    e = np.array([EYE[0] * mm, m.eye[1], EYE[1] * mm])
    for up, tilt, r in ((1, .84, .22), (-1, .72, .28)):
        L = []
        for t in np.linspace(0, np.pi, 13): a, q = np.cos(t) * 1.06, np.sin(t) * tilt * up; o = np.sqrt(max(1.14 ** 2 - a * a - q * q, .02)); w = r * (.62 + .38 * np.sin(t)); L.append((e[0] - a * ER, e[1] + (o - .16) * ER, e[2] + q * ER, w * ER, w * ER))
        m.tube('lids', H_.sk2w(L), .12 * ER, n=60)


def add_head(m, gape=GAPE, h=.003):
    W, J, F, U = H_.W, lambda *p: H_.J(gape, *p), (H_.c, 0, -H_.s), (H_.s, 0, H_.c); m.group('skull', .05); m.vol('skull', H_.upper(h, .6), rot=H_.SK); T = lambda pts, k, w=U, n=50: m.tube('skull', W(*pts), k, wide=w, n=n)
    T([(140, 40, 42, 7, 3), (180, 50, 58, 13, 7), (218, 58, 68, 17, 10), (250, 56, 70, 12, 6)], .05); T([(225, 0, 66, 9, 8), (280, 0, 90, 15, 12), (345, 0, 104, 17, 14), (410, 0, 98, 15, 12), (470, 0, 80, 10, 8)], .055)                       # brow
    T([(130, 48, -6, 8, 3), (190, 60, -8, 14, 5), (260, 76, -2, 18, 7), (330, 90, 4, 18, 6), (400, 92, 6, 10, 4)], .045)                          # cheek bone under the eye
    T([(330, 78, 66, 26, 9), (390, 86, 34, 40, 13), (400, 84, -8, 34, 11)], .06, F); T([(470, 0, 32, 88, 94), (550, 0, 24, 86, 92), (640, 0, 18, 56, 60)], .09)      # jaw muscle; back of the skull into the neck
    m.group('jaw', 0); m.vol('jaw', H_.lower(h, .6), rot=H_.jaw_rot(gape) @ np.vstack([H_.SK, [0, 0, 1]]))
    m.group('cheek', .030); m.tube('cheek', np.vstack([W((398, 88, -10, 24, 12)), np.array([H_.mid(gape, 368, -36, 86, 94, 12, 82, 22, 11)]), J((66, 82, -14, 26, 15)), J((118, 66, -34, 15, 9))]), 0, wide=F)      # corner of the mouth
    m.tube('cheek', np.vstack([W((470, 0, 26, 50, 92)), J((-40, 0, 4, 52, 90)), J((-90, 0, -10, 52, 84))]), .08, wide=F); m.tube('cheek', J((-260, 0, 10, 72, 86), (-150, 0, -12, 50, 82), (-50, 0, -24, 38, 80), (50, 0, -28, 26, 64), (140, 0, -28, 12, 40)), .07, wide=U)      # throat
    m.tube('cheek', H_.ring(m, *EYE, 30, 26, .04, 7, 5, -3, 3), .020, wide=F, n=140)
    for u in (12, 34, 62, 90, 156): l_, w_ = np.interp(u, H_.UP[:, 0], H_.UP[:, 2]), np.interp(u, H_.UP[:, 0], H_.UP[:, 3]); m.tube('skull', W((u, w_ * .84, l_ + 14, 9, 9), (u - 1, w_ * .92, l_ - 1, 7, 7)), .012, wide=F)      # gum round each upper fang
    for s_ in (446, 428, 404, 374, 342): t_, w_ = np.interp(s_, H_.LO[::-1, 0], H_.LO[::-1, 1]), np.interp(s_, H_.LO[::-1, 0], H_.LO[::-1, 3]); m.tube('jaw', J((s_, w_ * .84, t_ - 13, 8, 8), (s_ + 1, w_ * .90, t_ - 2, 6, 6)), .010, wide=F)      # gum round each lower fang
    H_.eyes(m, .56, .72, .58); lids(m); m.group('nostril', .005, 1); y = lambda u, v: H_.surf_y(m, u, v) / mm; c_, s_ = np.cos(NOS[2]), np.sin(NOS[2])
    for u_ in (EYE[0] - 31, EYE[0] + 31): m.tube('lids', W(*[(u_, y(u_, EYE[1] + q) - d_, EYE[1] + q, r_, r_) for q, d_, r_ in ((-11, 5, 4), (-4, 4, 6), (4, 4, 6), (10, 5, 4))]), .008, wide=F)      # fleshy corners of the eye
    m.tube('nostril', W(*[(NOS[0] + q * c_, y(NOS[0] + q * c_, NOS[1] + q * s_) - d_, NOS[1] + q * s_, a_, 5) for q, d_, a_ in ((-12, 0, 2.5), (-5, 4, 5), (2, 5, 6), (8, 4, 4.5), (13, 0, 2.5))]), 0, wide=U)


def add_teeth(m):
    """Long slim fangs round the front of both jaws, leaning forward and crossing outside the lips, one big one below the nostril, then small ones."""
    m.teeth = []; r = np.random.default_rng(12); UPA, LOA = H_.UP, H_.LO
    up = [(-3, 22, .45, .10), (12, 34, .84, .30), (34, 44, .88, .34), (62, 46, .88, .30), (90, 36, .88, .24), (116, 20, .88, .08), (156, 48, .88, .22), (180, 26, .88, .10)] + [(u, 15, .88, .0) for u in np.linspace(204, 330, 7)]
    for u, L, f, out in up:
        lip, w = np.interp(u, UPA[:, 0], UPA[:, 2]), np.interp(u, UPA[:, 0], UPA[:, 3]); L *= r.uniform(.88, 1.08); y = w * f - 2; back = -.42 if u < 30 else -.16 if u < 120 else .10; m.teeth.append((H_.W((u, y - 7, lip + 13))[0], H_.W((u + L * back, y + L * out, lip - L))[0], (H_.W((u - 6, y + (4 if out else 0), lip))[0] - H_.W((u, y, lip))[0]), .0058 * L / 50 + .0019, 1))
    for s_, L, out in [(446, 32, .36), (428, 44, .46), (404, 52, .56), (374, 52, .56), (342, 47, .54)] + [(s_, 14, .0) for s_ in np.linspace(290, 160, 8)]:
        top, w = np.interp(s_, LOA[::-1, 0], LOA[::-1, 1]), np.interp(s_, LOA[::-1, 0], LOA[::-1, 3]); L *= r.uniform(.88, 1.08); f = out > 0; y = w * .86 - 2; m.teeth.append((H_.J(GAPE, (s_, y - (7 if f else 0), top - (15 if f else 8)))[0], H_.J(GAPE, (s_ + L * (.36 if f else -.1), y + L * out, top + L))[0], (H_.J(GAPE, (s_ + 5, y + 5, top))[0] - H_.J(GAPE, (s_, y, top))[0]) if f else np.zeros(3), .0058 * L / 50 + .0017, 0))


tongue = lambda: H_.tongue(GAPE, ((150, 0, 28, 9), (230, 2, 27, 9), (300, 2, 22, 7), (348, 2, 16, 6), (382, 2, 9, 4), (394, 1, 3, 2)))
def mouth_lining(P, N):
    u, v = skull_uv(P); return H_.lining(P, N, GAPE, 20, 365, .5) * ~((v < -56) & (u < 100) & (N[:, 2] < 0))      # not the underside of the chin
