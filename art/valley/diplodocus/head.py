"""Diplodocus head: long and low, square flat muzzle with the teeth only at its front, eyes high and far back. Frame as in quad.Head (mm).
Measured from the skull photos (side, front) and the muscle reconstruction of Button and others; the nostril sits low at the front as in Witmer 2001, not on the forehead."""
import numpy as np
from quad import Head, mm

GAPE = 1.0
PITCH = 52.
UP = [[-8, 44, 4, 44, 4], [4, 70, -5, 88, 8], [28, 90, -8, 110, 14], [70, 106, -6, 118, 18], [130, 126, -2, 113, 20], [200, 150, 5, 105, 22], [280, 180, 13, 104, 24], [360, 211, 22, 109, 24], [430, 236, 32, 115, 24], [490, 248, 44, 114, 22], [550, 242, 62, 100, 18], [600, 220, 84, 80, 14]]
SHAPE = {-8: [(.62, .94), (.95, .72), (1.0, .42), (.94, .14)], 70: [(.56, .955), (.88, .78), (1.0, .44), (.98, .16)], 200: [(.46, .960), (.72, .82), (.92, .50), (1.0, .20)], 430: [(.56, .960), (.84, .84), (.98, .54), (1.0, .22)], 600: [(.52, .950), (.86, .78), (1.0, .50), (.86, .20)]}
HINGE = (.490, .040)
LO = [[484, -43, -78, 58, 3], [472, -41, -102, 92, 8], [440, -42, -118, 113, 14], [390, -42, -116, 117, 16], [320, -36, -108, 109, 18], [240, -27, -106, 97, 18], [160, -17, -108, 97, 18], [80, -5, -114, 96, 16], [0, 3, -118, 90, 12], [-50, -2, -100, 74, 6]]
EYE = (438, 158)
NOS = (92, 84, .45)
ER = .039
H_ = Head((8.766, 4.392), PITCH, HINGE, 0., UP, SHAPE, LO, EYE, ER)
sk2w, jw2w, skull_uv = H_.sk2w, H_.jw2w, H_.uv
SKULLISH = ('skull', 'jaw', 'cheek')


def add_head(m, gape=GAPE, h=.004):
    W, J, F, U = H_.W, lambda *p: H_.J(gape, *p), (H_.c, 0, -H_.s), (H_.s, 0, H_.c)
    m.group('skull', .07); m.vol('skull', H_.upper(h, .6), rot=H_.SK); T = lambda pts, k, w=U, n=60: m.tube('skull', W(*pts), k, wide=w, n=n)
    T([(60, 58, 94, 24, 11), (130, 58, 116, 26, 12), (210, 54, 146, 24, 12), (290, 60, 174, 24, 14), (365, 80, 204, 28, 18), (430, 94, 224, 32, 20), (490, 92, 226, 30, 20), (540, 78, 214, 20, 14)], .05)                        # brow
    T([(330, 92, 62, 20, 12), (400, 104, 66, 32, 18), (470, 106, 74, 36, 20), (530, 92, 84, 26, 16)], .05)                                              # cheek bone under the eye
    T([(20, 70, 34, 24, 14), (60, 96, 36, 28, 16), (120, 98, 40, 26, 14), (190, 92, 46, 20, 10)], .05)      # soft muzzle over the front teeth
    T([(500, 45, 196, 48, 34), (570, 45, 176, 56, 40), (650, 34, 150, 54, 42)], .10)                                                                 # back of the skull into the neck
    m.group('jaw', .0); m.vol('jaw', H_.lower(h, .6), rot=H_.jaw_rot(gape) @ np.vstack([H_.SK, [0, 0, 1]]))
    m.group('cheek', .055); e = lambda u, v, y, dv, y2, a, b: H_.mid(gape, u, v, y, HINGE[0] * 1e3 - u, v - HINGE[1] * 1e3 + dv, y2, a, b)
    m.tube('cheek', [e(118, -4, 92, -4, 88, 9, 5), e(150, -2, 88, -5, 84, 14, 8), e(190, 0, 84, -6, 80, 22, 9), e(230, 2, 88, -8, 84, 40, 13), e(290, 8, 91, -10, 87, 58, 18), e(360, 16, 95, -12, 92, 66, 22), e(430, 26, 98, -14, 95, 62, 24)], 0, wide=U)
    m.tube('cheek', np.vstack([W((500, 88, 100, 50, 28)), J((-6, 90, -20, 60, 28)), J((40, 80, -80, 46, 24)), J((80, 66, -100, 24, 16))]), .06, wide=F); m.tube('cheek', np.vstack([W((550, 0, 100, 66, 92)), J((-20, 0, -44, 60, 84))]), .04, wide=F)
    m.tube('cheek', H_.ring(m, *EYE, 58, 50, .1, 15, 12, -5, 5), .04, wide=F, n=160); m.tube('cheek', H_.ring(m, NOS[0], NOS[1], 32, 19, NOS[2], 9, 7, -3, 2), .022, wide=F, n=120)
    m.group('mouth', .006, 1); a = lambda u, r1, r2: e(u, -6, 0, -4, 0, r1, r2); m.tube('mouth', [a(90, 60, 13), a(150, 74, 15), a(200, 70, 15), a(260, 56, 13), a(320, 34, 9)], 0, wide=(0, 1, 0))
    H_.eyes(m, .60, .80, .66); m.group('nostril', .006, 1); y = lambda u, v: H_.surf_y(m, u, v) / mm; c_, s_ = np.cos(NOS[2]), np.sin(NOS[2])
    m.tube('nostril', W(*[(NOS[0] + q * c_, y(NOS[0] + q * c_, NOS[1] + q * s_) - d_, NOS[1] + q * s_, a_, 10) for q, d_, a_ in ((-22, 1, 5), (-10, 8, 12), (3, 10, 14), (14, 7, 11), (22, 0, 5))]), 0, wide=U)



def add_teeth(m):
    """Slim pegs, only along the square front of each jaw. Last entry: 1 = upper row."""
    m.teeth = []
    for i, (u, y) in enumerate(((20, 7), (20, 21), (20, 35), (21, 49), (24, 62), (31, 74), (42, 82), (56, 86))):
        r = .0062 - .0002 * i; lip = np.interp(u, H_.UP[:, 0], H_.UP[:, 2]); m.teeth.append((H_.W((u + 4, y, lip + 14))[0], H_.W((u - 2, y, lip - 27))[0], H_.W((u - 5, y, lip))[0] - H_.W((u + 1, y, lip))[0], r, 1))
        s_ = 490 - u - 12; top = np.interp(s_, H_.LO[::-1, 0], H_.LO[::-1, 1]); m.teeth.append((H_.J(GAPE, (s_ - 3, y * .96, top - 18))[0], H_.J(GAPE, (s_ + 3, y * .96, top + 20))[0], np.zeros(3), r * .92, 0))


tongue = lambda: H_.tongue(GAPE, ((120, 0, 40, 14), (190, 2, 44, 14), (260, 3, 44, 13), (320, 2, 40, 11), (360, 0, 28, 8), (376, -2, 6, 4)))
mouth_lining = lambda P, N: H_.lining(P, N, GAPE, 22, 330, .7)
