"""Parasaurolophus head and crest. Frame as in quad.Head (mm): u back from the front of the beak, v up. Measured from Hartman's skeletal of ROM 768 (times 1.15) and checked against holotype B in Gates and others 2021."""
import numpy as np
from quad import Head, mm

GAPE = 1.2
PITCH = 10.
UP = [[-6, 22, -20, 44, 2], [14, 56, -56, 70, 3], [50, 104, -72, 84, 4], [100, 170, -76, 85, 6], [160, 236, -58, 76, 10], [230, 300, -20, 67, 16], [310, 356, 14, 78, 22], [400, 398, 26, 98, 22], [500, 412, 32, 116, 22], [600, 398, 36, 126, 20], [700, 366, 44, 126, 18], [790, 318, 80, 104, 14], [840, 268, 120, 72, 10]]
SHAPE = {-6: [(.60, .90), (.92, .66), (1.0, .36), (.98, .08)], 50: [(.36, .90), (.66, .62), (.96, .30), (1.0, .07)], 160: [(.40, .92), (.70, .68), (.92, .38), (1.0, .14)], 400: [(.40, .94), (.72, .74), (.96, .44), (1.0, .16)], 700: [(.46, .95), (.82, .78), (1.0, .46), (.92, .16)], 840: [(.50, .94), (.84, .76), (1.0, .48), (.86, .18)]}
HINGE = (.685, .016)
LO = [[640, -88, -102, 40, 2], [618, -84, -118, 62, 4], [572, -79, -124, 72, 8], [520, -57, -120, 66, 16], [460, -27, -114, 63, 18], [385, -5, -106, 72, 18], [285, 8, -94, 90, 18], [185, 14, -88, 104, 18], [80, 18, -82, 110, 14], [0, 14, -66, 98, 10], [-60, 6, -48, 74, 6], [-125, -4, -34, 34, 4]]
EYE = (547, 286)
NOS = (118, 60, .95)
ER = .038
# crest: middle line u, v, half-depth and half-width: a tube that sweeps up and back from the snout and ends in a rounded knob
CREST = [(66, 34, 38, 28), (136, 122, 62, 40), (226, 218, 80, 48), (352, 336, 92, 54), (496, 448, 100, 58), (652, 536, 105, 60), (828, 611, 104, 59), (1005, 674, 99, 57), (1180, 720, 90, 55), (1345, 736, 84, 56), (1480, 712, 90, 62), (1580, 668, 88, 64), (1640, 632, 58, 46)]
H_ = Head((3.783, 2.019), PITCH, HINGE, 0., UP, SHAPE, LO, EYE, ER)
sk2w, jw2w, skull_uv = H_.sk2w, H_.jw2w, H_.uv
SKULLISH = ('skull', 'jaw', 'cheek', 'crest')


def crest_t(u, v):
    """0 at the snout to 1 at the tip of the crest, and distance from its middle line (mm)."""
    C = np.array(CREST, float)[:, :2]; L = np.r_[0, np.cumsum(np.hypot(*np.diff(C, axis=0).T))]; t = np.linspace(0, L[-1], 300); Q = np.c_[np.interp(t, L, C[:, 0]), np.interp(t, L, C[:, 1])]; best = np.full(len(u), 1e9); out = np.zeros(len(u))
    for i in range(300): d = np.hypot(u - Q[i, 0], v - Q[i, 1]); k = d < best; best[k] = d[k]; out[k] = t[i] / L[-1]
    return out, best


def add_head(m, gape=GAPE, h=.004):
    W, J, F, U = H_.W, lambda *p: H_.J(gape, *p), (H_.c, 0, -H_.s), (H_.s, 0, H_.c)
    m.group('skull', .05); m.vol('skull', H_.upper(h, .6), rot=H_.SK); T = lambda pts, k, w=U, n=60: m.tube('skull', W(*pts), k, wide=w, n=n)
    T([(400, 66, 300, 16, 6), (470, 84, 334, 24, 12), (550, 94, 350, 28, 17), (630, 92, 344, 26, 14), (720, 78, 312, 16, 6)], .06)                          # brow
    T([(260, 58, 110, 14, 5), (380, 82, 158, 26, 9), (480, 99, 180, 34, 13), (570, 108, 196, 34, 15), (660, 106, 214, 28, 12), (760, 84, 226, 14, 5)], .06)                      # cheek bone
    T([(650, 98, 270, 30, 8), (680, 107, 180, 46, 14), (672, 106, 80, 54, 14), (640, 98, -10, 40, 8)], .07, F); T([(690, 40, 300, 50, 40), (780, 38, 255, 62, 46), (870, 30, 210, 60, 46)], .08)      # jaw muscle, back of the skull into the neck
    m.group('crest', .055); m.tube('crest', W(*[(u, 0, v, a, b) for u, v, a, b in CREST]), 0, wide=(-.55 * F[0] - .83 * -U[0], 0, -.55 * F[2] + .83 * U[2]), n=160)
    m.group('jaw', .0); m.vol('jaw', H_.lower(h, .6), rot=H_.jaw_rot(gape) @ np.vstack([H_.SK, [0, 0, 1]]))
    m.group('cheek', .045); e = lambda u, v, y, dv, y2, a, b: H_.mid(gape, u, v, y, HINGE[0] * 1e3 - u, v - HINGE[1] * 1e3 + dv, y2, a, b)
    m.tube('cheek', [e(205, -14, 58, 2, 56, 14, 6), e(240, -4, 64, 0, 61, 34, 11), e(300, 10, 74, -4, 71, 52, 16), e(380, 18, 88, -8, 84, 60, 20), e(470, 24, 102, -10, 98, 60, 22), e(560, 30, 110, -12, 106, 56, 22)], 0, wide=U)      # soft cheek closes over the tooth rows
    m.tube('cheek', np.vstack([W((640, 98, 120, 50, 24)), J((10, 94, -10, 64, 32)), J((85, 80, -54, 54, 30)), J((180, 62, -66, 28, 15)), J((270, 52, -60, 10, 5))]), .08, wide=F); m.tube('cheek', np.vstack([W((760, 0, 130, 74, 96)), J((-60, 0, -30, 74, 84)), J((-110, 0, -90, 50, 60))]), .09, wide=F); m.tube('cheek', J((-170, 0, -170, 60, 60), (-60, 0, -108, 60, 74), (50, 0, -82, 34, 58), (150, 0, -72, 12, 34)), .08, wide=U)
    m.tube('cheek', H_.ring(m, *EYE, 58, 48, .1, 15, 11, -4, 4), .034, wide=F, n=160); m.tube('cheek', H_.ring(m, NOS[0], NOS[1], 34, 18, NOS[2], 9, 6, -3, 2), .020, wide=F, n=120)
    m.group('mouth', .006, 1); a = lambda u, r1, r2: e(u, -10, 0, -4, 0, r1, r2); m.tube('mouth', [a(110, 44, 10), a(160, 44, 11), a(220, 38, 11), a(290, 30, 10), a(350, 18, 7)], 0, wide=(0, 1, 0))
    H_.eyes(m, .60, .80, .66); m.group('nostril', .006, 1); y = lambda u, v: H_.surf_y(m, u, v) / mm; c_, s_ = np.cos(NOS[2]), np.sin(NOS[2])
    m.tube('nostril', W(*[(NOS[0] + q * c_, y(NOS[0] + q * c_, NOS[1] + q * s_) - d_, NOS[1] + q * s_, a_, 9) for q, d_, a_ in ((-23, 1, 4), (-10, 7, 10), (3, 9, 12), (14, 6, 9), (23, 0, 4))]), 0, wide=U)


tongue = lambda: H_.tongue(GAPE, ((190, -2, 40, 12), (290, 0, 38, 12), (380, 0, 30, 10), (440, 0, 22, 8), (480, 0, 12, 5), (492, -1, 4, 3)))
mouth_lining = lambda P, N: H_.lining(P, N, GAPE, 62, 380, .55)
