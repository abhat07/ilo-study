"""Therizinosaurus head, life size. No skull is known: proportions follow Erlikosaurus (Clark and others 1994; 25 cm long) scaled to 66 cm: long and low, a toothless horny beak in front, small leaf teeth hidden behind cheeks. Frame as in quad.Head (mm): u back from the beak tip, v up."""
import numpy as np
from quad import Head, mm

GAPE = 3.
PITCH = 14.
UP = [[-6, 18, -26, 10, 3], [14, 46, -44, 28, 7], [50, 70, -34, 42, 12], [110, 88, -26, 52, 18], [190, 104, -26, 62, 24], [280, 126, -30, 76, 28], [360, 152, -34, 92, 32], [440, 176, -34, 108, 32], [520, 184, -22, 114, 30], [590, 176, 0, 110, 26], [650, 158, 26, 102, 20], [700, 134, 52, 86, 12]]
SHAPE = {-6: [(.52, .92), (.86, .70), (1.0, .40), (.98, .10)], 110: [(.44, .95), (.74, .78), (.94, .44), (1.0, .10)], 280: [(.44, .955), (.72, .80), (.92, .46), (1.0, .12)], 440: [(.52, .955), (.86, .82), (.96, .50), (1.0, .14)], 590: [(.54, .955), (.92, .82), (1.0, .50), (.96, .16)], 700: [(.50, .94), (.86, .76), (1.0, .48), (.86, .18)]}
HINGE = (.600, -.030)
LO = [[590, -8, -28, 12, 4], [572, -4, -42, 25, 8], [530, -1, -54, 38, 14], [470, 0, -62, 47, 18], [400, 1, -72, 56, 20], [320, 0, -86, 68, 22], [230, 2, -104, 84, 22], [140, 10, -110, 96, 20], [50, 20, -94, 96, 14], [-30, 16, -64, 80, 8], [-80, 2, -38, 40, 4]]
EYE = (446, 106)
NOS = (76, 34, .34)
ER = .036
H_ = Head((4.115, 4.425), PITCH, HINGE, 0., UP, SHAPE, LO, EYE, ER)
sk2w, jw2w, skull_uv = H_.sk2w, H_.jw2w, H_.uv
SKULLISH = ('skull', 'jaw', 'cheek')


def add_head(m, gape=GAPE, h=.004):
    W, J, F, U = H_.W, lambda *p: H_.J(gape, *p), (H_.c, 0, -H_.s), (H_.s, 0, H_.c); m.group('skull', .05); m.vol('skull', H_.upper(h, .6), rot=H_.SK); T = lambda pts, k, w=U, n=50: m.tube('skull', W(*pts), k, wide=w, n=n)
    T([(310, 58, 104, 14, 5), (380, 80, 136, 20, 8), (446, 97, 150, 24, 10), (520, 100, 149, 22, 9), (590, 90, 134, 14, 5)], .07)                      # ridge over the eye
    T([(230, 60, 4, 16, 5), (330, 80, 4, 26, 7), (430, 100, 14, 30, 8), (520, 106, 26, 26, 7), (590, 100, 42, 14, 4)], .08)                              # cheek bone
    T([(550, 98, 120, 34, 12), (580, 104, 56, 42, 16), (570, 100, -20, 38, 14)], .06, F); T([(560, 34, 140, 56, 44), (660, 30, 116, 84, 66), (770, 20, 78, 106, 86), (880, 0, 40, 130, 108)], .09)      # jaw muscle; back of the skull into the neck
    m.group('jaw', 0); m.vol('jaw', H_.lower(h, .6), rot=H_.jaw_rot(gape) @ np.vstack([H_.SK, [0, 0, 1]]))
    m.group('cheek', .035); m.tube('cheek', np.vstack([W((250, 62, -24, 14, 9)), H_.mid(gape, 330, -44, 78, 270, -8, 72, 22, 12), H_.mid(gape, 430, -40, 94, 170, -4, 88, 34, 16), J((90, 92, -44, 42, 24))]), .055, wide=F)      # the cheek, closing the back half of the mouth
    m.tube('cheek', np.vstack([W((590, 0, 60, 66, 92)), J((-50, 0, -34, 66, 90)), J((-120, 0, -70, 60, 70))]), .08, wide=F); m.tube('cheek', J((-500, 0, -120, 66, 66), (-330, 0, -112, 58, 62), (-170, 0, -108, 62, 64), (-50, 0, -92, 60, 76), (60, 0, -92, 36, 62), (170, 0, -92, 14, 38)), .07, wide=U)
    m.tube('cheek', H_.ring(m, *EYE, 50, 42, .05, 11, 8, -3, 4), .026, wide=F, n=140)
    H_.eyes(m, .66, .74, .62); m.group('nostril', .006, 1); y = lambda u, v: H_.surf_y(m, u, v) / mm; c_, s_ = np.cos(NOS[2]), np.sin(NOS[2])
    m.tube('nostril', W(*[(NOS[0] + q * c_, y(NOS[0] + q * c_, NOS[1] + q * s_) - d_, NOS[1] + q * s_, a_, 9) for q, d_, a_ in ((-34, 0, 4), (-14, 5, 9), (8, 7, 11), (24, 5, 9), (38, 0, 4))]), 0, wide=U)


tongue = lambda: H_.tongue(GAPE, ((150, -2, 34, 11), (260, 0, 32, 11), (360, 0, 27, 9), (450, 0, 20, 7), (505, 0, 12, 5), (522, -1, 4, 3)))


def mouth_lining(P, N):
    u, v = skull_uv(P); return H_.lining(P, N, GAPE, 24, 330, .6) * ~((v < -50) & (u < 140) & (N[:, 2] < 0))
