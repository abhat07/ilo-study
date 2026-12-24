"""Yutyrannus head, life size (skull about 90 cm). Outline from SirBlameson's drawing of the three skulls (CC BY 4.0, 1 m bar): a tall snout that slopes down to the front, a bumpy crest along its midline, a big blunt horn just in front of and above the eye. The back of the largest skull is missing, so it follows the two smaller ones. Frame as in quad.Head (mm): u back from the snout tip, v up."""
import numpy as np
from quad import Head, mm

GAPE = 9.
PITCH = 9.
UP = [[-10, 48, -46, 20, 4], [6, 92, -52, 42, 8], [34, 134, -54, 56, 20], [76, 174, -52, 66, 30], [130, 212, -47, 73, 38], [190, 243, -40, 79, 44], [260, 275, -32, 85, 48], [330, 304, -26, 91, 50], [400, 329, -22, 99, 50], [470, 346, -22, 110, 50], [540, 354, -26, 124, 50], [600, 352, -32, 138, 50],
      [660, 350, -38, 150, 50], [730, 350, -44, 157, 50], [800, 338, -42, 156, 48], [860, 304, -30, 146, 42], [920, 246, -8, 126, 32]]
SHAPE = {-10: [(.55, .92), (.90, .68), (1.0, .38), (.97, .12)], 100: [(.42, .955), (.74, .80), (.95, .46), (1.0, .14)], 330: [(.36, .968), (.66, .84), (.88, .50), (1.0, .15)], 500: [(.44, .972), (.70, .86), (.86, .52), (1.0, .16)], 650: [(.50, .975), (.76, .87), (.88, .56), (1.0, .18)], 800: [(.46, .96), (.76, .83), (.94, .54), (1.0, .20)], 920: [(.44, .94), (.76, .78), (.96, .50), (1.0, .22)]}
HINGE = (.860, -.030)
LO = [[850, -4, -36, 16, 3], [838, 5, -62, 34, 8], [810, 9, -84, 50, 14], [760, 7, -96, 60, 20], [670, 5, -106, 66, 24], [560, 10, -103, 72, 28], [450, 22, -102, 82, 34], [340, 32, -114, 98, 40], [230, 30, -134, 114, 44], [130, 18, -138, 124, 40], [40, 2, -116, 124, 28], [-30, -8, -72, 106, 16]]
EYE = (640, 246)
NOS = (92, 92, .80)
ER = .031
H_ = Head((3.030, 2.115), PITCH, HINGE, 0., UP, SHAPE, LO, EYE, ER)
sk2w, jw2w, skull_uv = H_.sk2w, H_.jw2w, H_.uv
SKULLISH = ('skull', 'jaw', 'cheek')
near = lambda A: A[:, 0] > 2.0      # where the head frame means anything


def add_head(m, gape=GAPE, h=.0035):
    W, J, F, U = H_.W, lambda *p: H_.J(gape, *p), (H_.c, 0, -H_.s), (H_.s, 0, H_.c); m.group('skull', .09); m.vol('skull', H_.upper(h, .8), rot=H_.SK); T = lambda pts, k, w=U, n=60: m.tube('skull', W(*pts), k, wide=w, n=n)
    T([(60, 38, -14, 12, 6), (150, 52, -4, 30, 12), (260, 60, 4, 38, 14), (370, 72, 4, 32, 13), (470, 86, 0, 16, 9)], .06)                                           # bone above the teeth
    T([(480, 92, 0, 8, 6), (560, 108, 0, 16, 10), (650, 130, -8, 21, 13), (740, 144, -20, 27, 15), (810, 142, -10, 22, 12)], .05)                                       # cheek bone
    T([(552, 78, 330, 16, 10), (560, 92, 240, 20, 11), (566, 104, 140, 21, 11), (574, 112, 50, 20, 10)], .05, F); T([(712, 112, 300, 16, 12), (716, 134, 215, 24, 14), (704, 142, 120, 24, 13), (706, 144, 30, 20, 11)], .05, F)      # bars in front of and behind the eye
    T([(600, 108, 192, 7, 5), (630, 118, 184, 16, 10), (664, 124, 184, 16, 10), (694, 124, 194, 6, 5)], .03)                                                           # soft pad under the eye
    T([(730, 122, 210, 44, 14), (760, 128, 130, 56, 18), (770, 128, 40, 50, 16)], .06, F); T([(720, 34, 270, 56, 60), (850, 34, 220, 90, 84), (960, 22, 160, 90, 80)], .08)      # jaw muscle; back of the skull into the neck
    crest = [(u, 0, np.interp(u, [r_[0] for r_ in UP], [r_[1] for r_ in UP]) - 2 + (4 * np.sin(u / 19.) + 5 * np.sin(u / 31. + 1)) * np.exp(-((u - 330) / 190) ** 2), 13 + 3 * np.sin(u / 27. + .6), 13 + 3 * np.sin(u / 23.)) for u in range(96, 541, 14)]
    m.tube('skull', W(*crest), .016, wide=U, n=200)                                                                                                                     # bumpy midline crest
    side = [(u, np.interp(u, [210, 420, 560], [30, 44, 70]), np.interp(u, [r_[0] for r_ in UP], [r_[1] for r_ in UP]) - np.interp(u, [210, 560], [20, 16]) + 3 * np.sin(u / 17.) + 3 * np.sin(u / 29.), 9 + 2.5 * np.sin(u / 23. + 1), 9) for u in range(216, 560, 12)]
    m.tube('skull', W(*side), .018, wide=U, n=160)                                                                                                                      # a lower wavy one on each side
    T([(530, 74, 312, 26, 16), (556, 84, 342, 32, 20), (580, 92, 366, 30, 18), (596, 97, 388, 17, 13)], .028, F); T([(572, 90, 352, 30, 18), (606, 100, 344, 32, 19), (644, 108, 322, 30, 18), (690, 116, 300, 22, 14), (730, 118, 284, 10, 9)], .030)      # the horn, and the brow running back from it
    y = lambda u, v: H_.surf_y(m, u, v) / mm
    for pts, dep, k in (([(306, 92, 22, .2), (366, 112, 34, .8), (430, 130, 42, 1), (500, 146, 44, .9), (536, 154, 34, .3)], 12, .04), ([(790, 210, 30, .1), (796, 130, 36, 1), (790, 50, 30, .1)], 4, .08)): m.tube('skull', W(*[(u, y(u, v) + 10 - dep * q, v, r_, 10) for u, v, r_, q in pts]), k, 1, wide=U)      # openings in the skull, read faintly through skin
    m.group('jaw', 0); m.vol('jaw', H_.lower(h, .8), rot=H_.jaw_rot(gape) @ np.vstack([H_.SK, [0, 0, 1]]))
    m.tube('jaw', J((520, 62, -40, 8, 6), (420, 74, -44, 20, 11), (300, 94, -56, 30, 14), (180, 114, -66, 32, 14)), .05, wide=U)
    m.group('cheek', .05); m.tube('cheek', np.vstack([W((770, 122, 60, 50, 26)), np.array([H_.mid(gape, 690, -14, 118, 180, -6, 110, 46, 22)]), J((118, 108, -56, 52, 28)), J((205, 88, -84, 30, 16))]), 0, wide=F)      # muscle and skin at the corner of the mouth
    m.tube('cheek', np.vstack([W((850, 0, 90, 80, 112)), J((-46, 0, -34, 80, 106)), J((-110, 0, -70, 60, 84))]), .10, wide=F); m.tube('cheek', J((-420, 0, -300, 90, 90), (-260, 0, -210, 88, 92), (-120, 0, -140, 78, 92), (0, 0, -112, 62, 88), (110, 0, -112, 40, 70), (230, 0, -112, 14, 40)), .10, wide=U)      # throat
    eyes(m); m.group('nostril', .007, 1); c_, s_ = np.cos(NOS[2]), np.sin(NOS[2])
    m.tube('nostril', W(*[(NOS[0] + q * c_, y(NOS[0] + q * c_, NOS[1] + q * s_) - d_, NOS[1] + q * s_, a_, 9) for q, d_, a_ in ((-30, 0, 5), (-12, 5, 11), (6, 6, 12), (22, 3, 9), (36, 0, 4))]), 0, wide=U)


def eyes(m, sink=.66):
    """As quad.Head.eyes, with heavier lids: on a head this size the shared ones are thinner than the first mesh can hold, and come out in tatters."""
    yc = H_.surf_y(m, *EYE) - sink * ER; e = np.array([EYE[0] * mm, yc, EYE[1] * mm]); m.eye = sk2w(e)[0]
    m.group('socket', .006, 1); m.tube('socket', sk2w([[e[0], yc - .006, e[2], ER * .94, ER * .72], [e[0], yc + .05, e[2], ER * .98, ER * .78]]), 0, wide=(1, 0, 0)); m.group('lids', .009)
    for up, tilt in ((1, .84), (-1, .62)):
        for k, (r_, off) in enumerate(((.0074, 0), (.0100, .55))):
            L = []
            for t in np.linspace(0, np.pi, 13):
                a, q = np.cos(t) * (1.06 + .20 * k), np.sin(t) * (tilt + .34 * k) * up - .08 * np.cos(t); R = 1.10 - .04 * k; o = max(np.sqrt(max(R ** 2 - min(a * a + q * q, R ** 2 * .93), 0)), (0, .55)[k]); L.append([e[0] - a * ER, yc + o * ER - .002 * k, e[2] + q * ER, r_ * ((.80 + .20 * np.sin(t)) if k == 0 else (.35 + .65 * np.sin(t)))])
            m.tube('lids', sk2w(L), .005, n=40)


def add_teeth(m):
    """Blades as in the skulls: four small ones in front, twelve larger above, fifteen below, uneven."""
    m.teeth = []; r = np.random.default_rng(6); UPA, LOA = H_.UP, H_.LO
    for i, u in enumerate(np.r_[12, 27, 43, 60, np.linspace(88, 440, 12)]):
        lip, w = np.interp(u, UPA[:, 0], UPA[:, 2]), np.interp(u, UPA[:, 0], UPA[:, 3]); L = np.interp(u, [12, 60, 88, 190, 300, 440], [24, 26, 44, 56, 46, 24]) * r.uniform(.74, 1.08); y = w * np.interp(u, [12, 60, 88], [.42, .74, .85]) - 2; f = np.interp(u, [12, 88], [.05, .30])
        m.teeth.append((H_.W((u, y, lip + 14))[0], H_.W((u + L * f, y - 1, lip - L))[0], (H_.W((u - 5, y, lip))[0] - H_.W((u, y, lip))[0]), .0050 + .00018 * L, 1))
    for i, s_ in enumerate(np.linspace(836, 420, 15)):
        top, w = np.interp(s_, LOA[::-1, 0], LOA[::-1, 1]), np.interp(s_, LOA[::-1, 0], LOA[::-1, 3]); L = np.interp(s_, [420, 560, 740, 836], [16, 32, 38, 26]) * r.uniform(.66, 1.08); y = w * .80 - 2
        m.teeth.append((H_.J(GAPE, (s_, y, top - 12))[0], H_.J(GAPE, (s_ - L * .25, y, top + L))[0], np.zeros(3), .0046 + .00018 * L, 0))


tongue = lambda: H_.tongue(GAPE, ((180, -2, 46, 17), (300, 0, 44, 17), (430, 0, 36, 14), (540, 0, 28, 11), (630, 0, 18, 8), (660, -1, 5, 4)))
def mouth_lining(P, N):
    u, v = skull_uv(P); return H_.lining(P, N, GAPE, 24, 720, .8) * ~((v < -70) & (u < 150) & (N[:, 2] < 0))      # not the underside of the chin
