"""Dimetrodon grandis head, at two and a half times life size. Frame as in quad.Head (mm): u back from the snout tip, v up from the tooth line. From photos of skull casts (CC BY-SA 2.0/3.0, public domain) and Gilmore's palate drawing:
a deep narrow snout, a step in the upper tooth row, two great stabbing teeth behind it, eyes high and far back, and a jaw that is deepest at the chin and again below the eye."""
import numpy as np
from quad import Head, mm

GAPE = 2.0
PITCH = 13.
UP = [[-26, 112, 66, 14, 2], [-16, 138, 34, 48, 4], [6, 176, 4, 78, 9], [48, 226, -10, 101, 16], [110, 268, -8, 113, 20], [165, 296, 10, 114, 22], [205, 316, 14, 116, 24], [255, 339, 0, 124, 26], [330, 368, -28, 139, 28], [430, 400, -44, 156, 30], [540, 428, -44, 172, 30],
      [650, 450, -32, 190, 30], [760, 466, -12, 211, 30], [860, 468, 10, 236, 28], [950, 452, 28, 256, 24], [1035, 418, 48, 258, 18], [1110, 372, 90, 226, 8]]
SHAPE = {-26: [(.56, .92), (.88, .72), (1.0, .42), (.92, .12)], 48: [(.50, .945), (.84, .78), (1.0, .46), (.97, .13)], 205: [(.40, .955), (.72, .80), (.95, .46), (1.0, .14)], 430: [(.40, .960), (.70, .82), (.93, .48), (1.0, .16)], 760: [(.56, .965), (.76, .84), (.93, .50), (1.0, .18)], 950: [(.50, .955), (.78, .82), (.98, .50), (1.0, .18)], 1110: [(.50, .94), (.86, .76), (1.0, .48), (.86, .18)]}
HINGE = (1.005, -.050)
_l = np.array(UP); _top = lambda s: float(np.interp(HINGE[0] * 1e3 - s, _l[:, 0], _l[:, 2]) - HINGE[1] * 1e3 - 7)          # the lower lip follows the upper one
LO = [[s + (10 if s > 900 else 0), _top(s) + e, b, w, f] for s, e, b, w, f in ((994, -40, -58, 12, 2), (984, -20, -76, 42, 5), (964, -4, -96, 70, 10), (915, 0, -104, 90, 16), (870, 0, -104, 96, 18), (840, 9, -102, 98, 18), (800, 15, -99, 100, 19), (750, 8, -96, 104, 20), (675, 0, -98, 116, 21), (640, 0, -104, 122, 22), (520, 0, -124, 142, 24), (400, 0, -152, 164, 24), (280, 0, -170, 190, 22), (165, 0, -160, 216, 18), (65, 0, -128, 236, 14), (0, 0, -96, 238, 10), (-62, -30, -66, 208, 6))]
EYE = (792, 356)
NOS = (70, 160, .55)
ER = .046
H_ = Head((4.10, .96), PITCH, HINGE, 0., UP, SHAPE, LO, EYE, ER)
sk2w, jw2w, skull_uv = H_.sk2w, H_.jw2w, H_.uv
SKULLISH = ('skull', 'jaw', 'cheek')


def add_head(m, gape=GAPE, h=.004):
    W, J, F, U = H_.W, lambda *p: H_.J(gape, *p), (H_.c, 0, -H_.s), (H_.s, 0, H_.c); m.group('skull', .06); m.vol('skull', H_.upper(h, .7), rot=H_.SK); T = lambda pts, k, w=U, n=50: m.tube('skull', W(*pts), k, wide=w, n=n)
    T([(600, 96, 398, 8, 3), (690, 128, 418, 22, 11), (780, 156, 428, 30, 19), (865, 166, 416, 28, 17), (960, 150, 384, 10, 5)], .10)                                                            # brow
    T([(600, 150, 246, 8, 3), (710, 176, 232, 26, 10), (830, 206, 220, 36, 16), (930, 232, 208, 34, 14), (1010, 232, 196, 12, 5)], .11)                                                                                     # cheek bone under the eye
    T([(210, 92, 70, 12, 4), (300, 112, 52, 40, 14), (370, 126, 56, 46, 15), (470, 138, 76, 34, 10), (600, 146, 110, 10, 3)], .11)                                                                                          # swelling over the roots of the great teeth
    T([(900, 206, 330, 70, 20), (955, 222, 190, 84, 28), (985, 226, 60, 74, 26)], .08, F); T([(1010, 90, 300, 110, 130), (1120, 60, 262, 130, 180), (1260, 20, 230, 150, 200)], .12)                 # jaw muscle; back of the skull into the neck
    m.group('jaw', 0); m.vol('jaw', H_.lower(h, .7), rot=H_.jaw_rot(gape) @ np.vstack([H_.SK, [0, 0, 1]]))
    m.group('cheek', .045); m.tube('cheek', np.vstack([W((720, 176, 70, 16, 6)), W((800, 196, 66, 38, 18)), np.array([H_.mid(gape, 775, -14, 198, 215, 34, 196, 42, 20)]), J((200, 186, -34, 40, 18)), J((300, 158, -78, 24, 9)), J((400, 134, -100, 8, 3))]), 0, wide=F); m.tube('cheek', [H_.mid(gape, u_, v_, y_, HINGE[0] * 1e3 - u_, h2, y_, r1, r2) for u_, v_, h2, y_, r1, r2 in ((800, 0, 40, 200, 34, 20), (870, 14, 34, 214, 52, 24), (950, 30, 16, 228, 64, 28), (1040, 40, 0, 220, 70, 34))], .06, wide=U)      # corner of the mouth
    m.tube('cheek', np.vstack([W((985, 0, 150, 120, 200)), J((-40, 0, 0, 110, 190)), J((-140, 0, -40, 110, 160))]), .10, wide=F); m.tube('cheek', J((-330, 0, 10, 130, 150), (-190, 0, -50, 110, 150), (-40, 0, -90, 90, 150), (120, 0, -108, 60, 130), (270, 0, -110, 30, 90)), .09, wide=U)      # throat, running into the neck
    m.tube('cheek', H_.ring(m, *EYE, 62, 52, .10, 13, 10, -4, 5), .032, wide=F, n=140); m.tube('cheek', H_.ring(m, NOS[0], NOS[1], 28, 20, NOS[2], 8, 6, -3, 1), .018, wide=F, n=110)
    H_.eyes(m, .50, .72, .58); m.group('nostril', .007, 1); y = lambda u, v: H_.surf_y(m, u, v) / mm; c_, s_ = np.cos(NOS[2]), np.sin(NOS[2])
    m.tube('nostril', W(*[(NOS[0] + q * c_, y(NOS[0] + q * c_, NOS[1] + q * s_) - d_, NOS[1] + q * s_, a_, 9) for q, d_, a_ in ((-19, 1, 5), (-8, 7, 12), (4, 8, 14), (14, 5, 11), (21, 0, 4))]), 0, wide=U)


def add_teeth(m):
    """Dimetrodon means two sizes of teeth: long front ones, a gap, a pair of great stabbing teeth, then a row of small ones. The first lower teeth are long too and close into the gap."""
    m.teeth = []; r = np.random.default_rng(5); UPA, LOA = H_.UP, H_.LO
    up = [(-6, 42, .40, .0), (12, 56, .74, .02), (44, 66, .87, .03), (82, 52, .91, .02), (118, 34, .91, .0), (232, 34, .92, .0), (290, 128, .955, .03), (342, 112, .955, .02)] + [(u, L, .945, .0) for u, L in zip(np.linspace(392, 720, 11), np.linspace(58, 30, 11))]
    for u, L, f, out in up:
        lip, w = np.interp(u, UPA[:, 0], UPA[:, 2]), np.interp(u, UPA[:, 0], UPA[:, 3]); L *= r.uniform(.92, 1.06); y = w * f - 9; back = .10 if u < 130 else .24; m.teeth.append((H_.W((u, y, lip + 14))[0], H_.W((u + L * back, y + L * out, lip - L))[0], H_.W((u - 8, y + 2, lip))[0] - H_.W((u, y, lip))[0], .0055 + .000155 * L, 1))
    for s_, L in [(968, 34), (944, 46), (908, 58), (870, 52), (830, 36)] + list(zip(np.linspace(775, 330, 14), np.linspace(34, 24, 14))):
        top, w = np.interp(s_, LOA[::-1, 0], LOA[::-1, 1]), np.interp(s_, LOA[::-1, 0], LOA[::-1, 3]); L *= r.uniform(.92, 1.06); y = w * .74; m.teeth.append((H_.J(GAPE, (s_, y, top - 14))[0], H_.J(GAPE, (s_ - L * .14, y, top + L))[0], np.zeros(3), .0052 + .00015 * L, 0))


tongue = lambda: H_.tongue(GAPE, ((230, 0, 64, 18), (400, 2, 62, 18), (560, 2, 52, 16), (690, 2, 40, 13), (770, 2, 24, 9), (800, 0, 8, 5)))
def mouth_lining(P, N): return H_.lining(P, N, GAPE, 34, 800, .7)
