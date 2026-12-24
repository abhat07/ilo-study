"""Plesiosaurus head, three times life size like the body. Frame as in quad.Head (mm at that size): u back from the snout tip, v up from the line of the mouth.
Measured on Storrs's drawings of the skull (1996, side and top; looked at on plesiosauria.com): 0.25 m long in life, blunt triangle from above, round eye half way along and turned a little upwards, nostril just in front of it, a peak at the back where the jaw muscles sit, and about 22 needle teeth a side that lean forward more and more towards the front."""
import numpy as np
from quad import Head, mm
from body import X

GAPE = 2.4
PITCH = 4.
UP = [[-12, 26, 2, 20, 4], [6, 46, -4, 37, 8], [40, 64, -6, 53, 12], [90, 86, -7, 75, 16], [150, 108, -9, 98, 20], [215, 131, -12, 121, 24], [280, 154, -14, 142, 28], [345, 170, -15, 158, 30], [420, 180, -16, 170, 32], [500, 188, -18, 177, 30], [560, 203, -14, 178, 28], [620, 212, 0, 175, 24], [690, 198, 20, 167, 18], [770, 176, 40, 156, 12], [850, 156, 60, 138, 8]]
SHAPE = {-12: [(.52, .92), (.86, .70), (1.0, .40), (.98, .10)], 150: [(.46, .95), (.78, .78), (.97, .42), (1.0, .10)], 280: [(.46, .96), (.78, .82), (.965, .46), (1.0, .11)], 420: [(.40, .955), (.74, .82), (.97, .50), (1.0, .14)], 620: [(.32, .93), (.70, .76), (.97, .46), (.98, .14)], 850: [(.48, .94), (.84, .76), (1.0, .48), (.90, .18)]}
HINGE = (.733, -.015)
LO = [[737, 8, -8, 16, 4], [722, 10, -28, 32, 9], [690, 10, -45, 47, 13], [640, 8, -58, 68, 17], [580, 5, -68, 90, 20], [515, 2, -78, 112, 24], [450, 0, -86, 133, 27], [385, 0, -92, 149, 30], [300, -2, -96, 161, 32], [200, -6, -94, 166, 30], [110, -10, -86, 162, 24], [30, -10, -74, 150, 16], [-50, -10, -58, 120, 10]]
EYE = (338, 90)
NOS = (212, 88, .55)
ER = .050
H_ = Head((float(X(0)), 2.003), PITCH, HINGE, 0., UP, SHAPE, LO, EYE, ER)
sk2w, jw2w, skull_uv = H_.sk2w, H_.jw2w, H_.uv
SKULLISH = ('skull', 'jaw', 'cheek')


def lids(m):
    """A fleshy rim close against the ball, thick enough to survive in the light game mesh."""
    e = np.array([EYE[0] * mm, m.eye[1], EYE[1] * mm])
    for up, tilt, r in ((1, .86, .20), (-1, .84, .20)):
        L = []
        for t in np.linspace(0, np.pi, 13): a, q = np.cos(t) * 1.04, np.sin(t) * tilt * up; o = np.sqrt(max(1.13 ** 2 - a * a - q * q, .02)); w = r * (.64 + .36 * np.sin(t)); L.append((e[0] - a * ER, e[1] + (o - .16) * ER, e[2] + q * ER, w * ER, w * ER))
        m.tube('lids', H_.sk2w(L), .11 * ER, n=60)


def add_head(m, gape=GAPE, h=.004):
    W, J, F, U = H_.W, lambda *p: H_.J(gape, *p), (H_.c, 0, -H_.s), (H_.s, 0, H_.c); m.group('skull', .07); m.vol('skull', H_.upper(h, 1.2), rot=H_.SK); T = lambda pts, k, w=U, n=50: m.tube('skull', W(*pts), k, wide=w, n=n)
    T([(235, 74, 122, 13, 10), (290, 98, 148, 20, 15), (345, 112, 160, 22, 18), (410, 116, 156, 18, 16)], .08); T([(300, 0, 146, 18, 30), (440, 0, 168, 22, 34), (560, 0, 192, 26, 28), (625, 0, 202, 28, 30), (720, 0, 178, 26, 40)], .10)      # brow; crest along the back of the skull
    T([(200, 104, 4, 14, 9), (300, 136, 4, 22, 13), (420, 158, 12, 28, 15), (560, 164, 14, 22, 12)], .07)                          # cheek bone under the eye
    T([(500, 134, 124, 46, 22), (590, 148, 84, 74, 28), (650, 150, 10, 70, 26)], .10, F); T([(760, 0, 62, 146, 152), (900, 0, 53, 150, 146), (1080, 0, 42, 110, 104)], .15)      # jaw muscle; back of the skull into the neck
    m.group('jaw', 0); m.vol('jaw', H_.lower(h, 1.2), rot=H_.jaw_rot(gape) @ np.vstack([H_.SK, [0, 0, 1]]))
    m.group('cheek', .045); m.tube('cheek', np.vstack([W((720, 140, 6, 46, 18), (660, 147, 0, 42, 17), (602, 157, -4, 38, 19)), np.array([H_.mid(gape, 552, -18, 160, 182, -6, 154, 27, 16)]), J((152, 152, -30, 40, 24)), J((226, 134, -58, 24, 15))]), 0, wide=F)      # corner of the mouth
    m.tube('cheek', np.vstack([W((740, 0, 48, 84, 158)), J((-70, 0, 0, 88, 154)), J((-150, 0, -14, 88, 146))]), .13, wide=F); m.tube('cheek', J((-430, 0, 12, 126, 142), (-250, 0, -18, 88, 138), (-80, 0, -40, 66, 134), (80, 0, -48, 44, 108), (230, 0, -48, 20, 66)), .11, wide=U)      # throat
    m.tube('cheek', H_.ring(m, *EYE, 62, 56, .10, 13, 9, -5, 4), .032, wide=F, n=140)
    H_.eyes(m, .58, .84, .74); lids(m); m.group('nostril', .008, 1); y = lambda u, v: H_.surf_y(m, u, v) / mm; c_, s_ = np.cos(NOS[2]), np.sin(NOS[2])
    m.tube('nostril', W(*[(NOS[0] + q * c_, y(NOS[0] + q * c_, NOS[1] + q * s_) - d_, NOS[1] + q * s_, a_, 9) for q, d_, a_ in ((-22, 0, 4), (-10, 7, 8), (4, 9, 9.5), (15, 5, 8.5), (25, -2, 5))]), 0, wide=U)


def add_teeth(m):
    """Slim needles in both jaws that interlock outside the lips: nearly upright at the back, leaning far forward at the front. No fangs."""
    m.teeth = []; r = np.random.default_rng(12); UPA, LOA = H_.UP, H_.LO
    for i, u in enumerate(np.r_[4, 24, 48, 76, np.linspace(104, 500, 18)]):
        lip, w = np.interp(u, UPA[:, 0], UPA[:, 2]), np.interp(u, UPA[:, 0], UPA[:, 3]); L = np.interp(u, [0, 60, 200, 340, 500], [38, 52, 50, 36, 17]) * r.uniform(.84, 1.12); f = np.interp(u, [0, 24, 60, 180, 400], [.34, .70, .86, .92, .92]); y = w * f - 3; go = np.interp(u, [0, 60, 200, 420], [.62, .42, .16, -.06]); out = np.interp(u, [0, 60, 200, 400, 500], [.12, .26, .24, .12, .04])
        m.teeth.append((H_.W((u + 6, y - 7, lip + 15))[0], H_.W((u - L * go, y + L * out, lip - L * .92))[0], H_.W((u - 8, y + 4, lip))[0] - H_.W((u, y, lip))[0], .0060 * L / 50 + .0022, 1))
    for u in np.r_[12, 36, 62, 90, np.linspace(116, 470, 17)]:
        s_ = 733 - u; top, w = np.interp(s_, LOA[::-1, 0], LOA[::-1, 1]), np.interp(s_, LOA[::-1, 0], LOA[::-1, 3]); L = np.interp(u, [0, 60, 170, 230, 340, 470], [40, 44, 40, 27, 22, 13]) * r.uniform(.84, 1.12); f = np.interp(u, [0, 34, 70, 180, 400], [.26, .80, .92, .95, .94]); y = w * f - 2; go = np.interp(u, [0, 60, 200, 420], [1.15, .72, .28, 0]); out = np.interp(u, [0, 34, 80, 200, 330, 420], [.18, .50, .60, .55, .40, .20])
        m.teeth.append((H_.J(GAPE, (s_ - 8, y - 6, top - 16))[0], H_.J(GAPE, (s_ + L * go, y + L * out, top + L * .90))[0], H_.J(GAPE, (s_ + 8, y + 4, top))[0] - H_.J(GAPE, (s_, y, top))[0], .0060 * L / 50 + .0021, 0))


tongue = lambda: H_.tongue(GAPE, ((190, 0, 62, 17), (320, 4, 58, 16), (430, 4, 46, 13), (520, 4, 34, 11), (585, 3, 18, 8), (604, 1, 6, 4)))
def mouth_lining(P, N):
    u, v = skull_uv(P); return H_.lining(P, N, GAPE, 34, 545, .5) * ~((v < -66) & (u < 180) & (N[:, 2] < 0))      # not the underside of the chin
