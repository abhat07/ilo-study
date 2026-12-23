"""Tanystropheus head, at three times life size. Frame as in quad.Head (mm): u back from the snout tip, v up. Measured from the CT rebuild of the largest skull (Spiekman and others 2020, CC BY 4.0): low and broad, a rounded snout with long interlocking fangs for fish, big eyes high on the sides, nostrils on top of the snout."""
import numpy as np
from quad import Head, mm

GAPE = 2.5
PITCH = 9.
UP = [[-10, 20, -14, 22, 3], [8, 36, -26, 46, 6], [42, 50, -34, 66, 10], [105, 60, -38, 78, 14], [185, 70, -40, 86, 18], [265, 88, -42, 98, 22], [340, 122, -45, 116, 26], [420, 146, -46, 132, 28], [500, 144, -38, 136, 28], [570, 128, -18, 128, 26], [640, 112, 4, 112, 22], [710, 100, 26, 96, 16], [770, 84, 46, 62, 10]]
SHAPE = {-10: [(.58, .92), (.88, .70), (1.0, .40), (.98, .10)], 105: [(.52, .95), (.82, .78), (.96, .42), (1.0, .10)], 265: [(.52, .955), (.80, .82), (.95, .48), (1.0, .12)], 420: [(.66, .965), (.96, .84), (1.0, .50), (.99, .14)], 570: [(.56, .955), (.92, .82), (1.0, .50), (.96, .16)], 770: [(.50, .94), (.86, .76), (1.0, .48), (.86, .18)]}
HINGE = (.585, -.014)
LO = [[580, -4, -24, 22, 4], [562, -7, -38, 45, 8], [522, -11, -49, 63, 12], [450, -15, -55, 74, 15], [360, -18, -60, 83, 18], [260, -21, -70, 97, 20], [160, -20, -82, 114, 20], [60, -6, -84, 126, 18], [0, 6, -66, 114, 12], [-60, 4, -40, 60, 6]]
EYE = (392, 72)
NOS = (74, 44, .25)
ER = .039
H_ = Head((9.96, 2.425), PITCH, HINGE, 0., UP, SHAPE, LO, EYE, ER)
sk2w, jw2w, skull_uv = H_.sk2w, H_.jw2w, H_.uv
SKULLISH = ('skull', 'jaw', 'cheek')


def add_head(m, gape=GAPE, h=.004):
    W, J, F, U = H_.W, lambda *p: H_.J(gape, *p), (H_.c, 0, -H_.s), (H_.s, 0, H_.c); m.group('skull', .05); m.vol('skull', H_.upper(h, .6), rot=H_.SK); T = lambda pts, k, w=U, n=50: m.tube('skull', W(*pts), k, wide=w, n=n)
    T([(285, 66, 74, 10, 4), (345, 96, 106, 18, 9), (400, 114, 126, 24, 15), (470, 114, 126, 21, 12), (540, 96, 118, 12, 5)], .055)                                                              # brow
    T([(230, 74, 4, 12, 4), (320, 94, 8, 20, 7), (420, 116, 18, 24, 9), (510, 120, 26, 22, 8), (580, 108, 36, 10, 4)], .055)                                                                    # cheek bone under the eye
    T([(520, 112, 90, 30, 10), (548, 116, 40, 36, 13), (545, 110, -12, 32, 11)], .06, F); T([(560, 34, 66, 56, 60), (650, 24, 54, 64, 72), (760, 10, 38, 68, 82), (880, 0, 22, 74, 90)], .09)      # jaw muscle; back of the skull into the neck
    m.group('jaw', 0); m.vol('jaw', H_.lower(h, .6), rot=H_.jaw_rot(gape) @ np.vstack([H_.SK, [0, 0, 1]]))
    m.group('cheek', .035); m.tube('cheek', np.vstack([W((500, 112, 14, 30, 14)), np.array([H_.mid(gape, 468, -22, 108, 118, -8, 104, 28, 13)]), J((84, 104, -44, 32, 18)), J((150, 84, -62, 18, 10))]), 0, wide=F)      # corner of the mouth
    m.tube('cheek', np.vstack([W((590, 0, 50, 60, 96)), J((-50, 0, -20, 62, 92)), J((-110, 0, -40, 60, 84))]), .08, wide=F); m.tube('cheek', J((-330, 0, -14, 78, 90), (-190, 0, -44, 58, 84), (-60, 0, -60, 46, 86), (60, 0, -58, 30, 70), (170, 0, -52, 14, 44)), .07, wide=U)      # throat, running straight into the neck
    m.tube('cheek', H_.ring(m, *EYE, 48, 41, .04, 10, 7, -3, 4), .024, wide=F, n=140)
    for i, s_ in enumerate((577, 562, 537, 508)): t_, w_ = np.interp(s_, H_.LO[::-1, 0], H_.LO[::-1, 1]), np.interp(s_, H_.LO[::-1, 0], H_.LO[::-1, 3]); m.tube('jaw', J((s_, w_ * .84, t_ - 16, 9, 9), (s_ + 1, w_ * .90, t_ - 1, 7, 7)), .012, wide=F)      # gum round each lower fang
    H_.eyes(m, .66, .74, .60); m.group('nostril', .006, 1); y = lambda u, v: H_.surf_y(m, u, v) / mm; c_, s_ = np.cos(NOS[2]), np.sin(NOS[2])
    for u_ in (EYE[0] - 43, EYE[0] + 43): m.tube('lids', W(*[(u_, y(u_, EYE[1] + q) - d_, EYE[1] + q, r_, r_) for q, d_, r_ in ((-20, 5, 7), (-8, 3, 10), (6, 3, 10), (18, 5, 7))]), .010, wide=F)      # fleshy corners of the eye, where the two lids meet
    m.tube('nostril', W(*[(NOS[0] + q * c_, y(NOS[0] + q * c_, NOS[1] + q * s_) - d_, NOS[1] + q * s_, a_, 7) for q, d_, a_ in ((-17, 0, 3), (-7, 5, 7), (3, 7, 8), (12, 5, 6), (18, 0, 3))]), 0, wide=U)


def add_teeth(m):
    """Long curved fangs round the front of both jaws that cross each other when the mouth is shut, then a row of small ones."""
    m.teeth = []; r = np.random.default_rng(8); UPA, LOA = H_.UP, H_.LO
    up = [(-7, 34, .40, .0), (4, 50, .84, .30), (22, 40, .86, .34), (46, 66, .88, .30), (76, 48, .88, .26), (108, 34, .88, .12)] + [(u, 40 if abs(u - 235) < 14 else 20, .86, .0) for u in np.linspace(140, 345, 10)]
    for u, L, f, out in up:                                                                                                                              # how far out from the middle, and how much it splays
        lip, w = np.interp(u, UPA[:, 0], UPA[:, 2]), np.interp(u, UPA[:, 0], UPA[:, 3]); L *= r.uniform(.88, 1.08); y = w * f - 2; back = -.30 if u < 30 else -.05 if u < 120 else .25; m.teeth.append((H_.W((u, y, lip + 9))[0], H_.W((u + L * back, y + L * out, lip - L))[0], (H_.W((u - 6, y + (4 if out else 0), lip))[0] - H_.W((u, y, lip))[0]), .0068 * L / 50 + .0022, 1))
    for s_, L, out in [(577, 30, .34), (562, 48, .46), (537, 40, .56), (508, 54, .50)] + [(s_, 15, .0) for s_ in np.linspace(445, 235, 10)]:
        top, w = np.interp(s_, LOA[::-1, 0], LOA[::-1, 1]), np.interp(s_, LOA[::-1, 0], LOA[::-1, 3]); L *= r.uniform(.88, 1.08); f = out > 0; y = w * (.86 if f else .86) - 2; m.teeth.append((H_.J(GAPE, (s_, y, top - (15 if f else 9)))[0], H_.J(GAPE, (s_ + L * (.22 if f else -.2), y + L * out, top + L))[0], (H_.J(GAPE, (s_ + 5, y + 5, top))[0] - H_.J(GAPE, (s_, y, top))[0]) if f else np.zeros(3), .0068 * L / 50 + .0020, 0))


tongue = lambda: H_.tongue(GAPE, ((190, -2, 36, 11), (290, 0, 34, 11), (380, 0, 28, 9), (440, 0, 20, 7), (485, 0, 12, 5), (500, -1, 4, 3)))
def mouth_lining(P, N):
    u, v = skull_uv(P); return H_.lining(P, N, GAPE, 24, 460, .5) * ~((v < -46) & (u < 120) & (N[:, 2] < 0))      # not the underside of the chin
