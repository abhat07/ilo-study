"""Psittacosaurus head: short, broad and very deep, with a toothless rounded beak like a parrot's, nostrils high at the front, a horn standing straight out of each cheek and a keel under the lower jaw. No frill, nose horn or brow horn.
Skull frame as in quad.Head (mm at four times life): u back from the front of the beak, v up, y out. Side view and widths from the skeletal in Vinther and others 2016, shrunk to a grown animal's 20 cm skull (.93 of the thigh bone); cheek horns checked against a P. lujiatunensis skull."""
import numpy as np
from quad import Head, mm

GAPE = 4.                                    # degrees open as modelled, so the lips stay apart; gaits.ts closes it
PITCH = 9.
# u: top, lip, half-width, palate height above the lip
UP = [[0, 70, -18, 30, 4], [14, 134, -16, 62, 8], [36, 200, -8, 86, 14], [70, 274, 6, 106, 22], [120, 328, 24, 122, 32], [180, 350, 42, 137, 40], [260, 364, 52, 154, 46], [340, 374, 54, 182, 48], [420, 372, 56, 208, 48],
      [510, 360, 56, 228, 46], [600, 348, 48, 236, 44], [690, 332, 30, 230, 40], [770, 296, 10, 206, 34], [840, 226, 10, 160, 24]]
SHAPE = {0: [(.50, .93), (.85, .72), (1.0, .45), (.90, .15)], 120: [(.42, .965), (.78, .82), (.97, .52), (1.0, .20)], 340: [(.40, .972), (.72, .86), (.92, .57), (1.0, .20)], 600: [(.42, .968), (.74, .85), (.94, .56), (1.0, .20)], 840: [(.52, .95), (.86, .76), (1.0, .48), (.82, .20)]}
HINGE = (.745, -.010)
# s forward of the hinge: top edge, lower edge, half-width, depth of the mouth floor
LO = [[706, 0, -30, 20, 2], [694, 4, -62, 44, 6], [670, 14, -98, 66, 12], [630, 28, -130, 86, 20], [575, 48, -152, 104, 28], [505, 56, -170, 118, 34], [430, 58, -184, 142, 36], [350, 58, -194, 166, 36], [285, 57, -190, 184, 34], [200, 46, -162, 194, 30], [110, 28, -134, 192, 24],
      [30, 2, -112, 180, 14], [-40, -22, -90, 152, 10]]
EYE = (398, 246)
NOS = (152, 262, .72)
ER = .052
HORN = np.array([(480, 150, 124, 118, 84), (498, 226, 118, 112, 78), (518, 292, 108, 88, 60), (536, 350, 96, 60, 42), (549, 398, 86, 36, 28), (557, 432, 80, 17, 15)], float)      # cheek horn: root to blunt tip, half-widths fore-aft and up-down
H_ = Head((3.030, 1.985), PITCH, HINGE, 0., UP, SHAPE, LO, EYE, ER)
sk2w, jw2w, skull_uv, SK, SKi = H_.sk2w, H_.jw2w, H_.uv, H_.SK, H_.SKi
SKULLISH = ('skull', 'jaw', 'cheek', 'horn')
near = lambda P: P[:, 0] > 2.15


def add_head(m, gape=GAPE, h=.003):
    W, J, F, U, O = H_.W, lambda *p: H_.J(gape, *p), (H_.c, 0, -H_.s), (H_.s, 0, H_.c), (0, 1, 0)
    m.group('skull', .058); m.vol('skull', H_.upper(h, .68), rot=SK); T = lambda pts, k, w=U, n=60: m.tube('skull', W(*pts), k, wide=w, n=n)
    T([(286, 138, 306, 24, 22), (340, 168, 326, 32, 32), (400, 188, 334, 34, 36), (460, 196, 326, 30, 32), (520, 196, 308, 22, 22)], .06)                                 # rim over the eye, a low boss in front and behind it
    T([(300, 146, 170, 40, 24), (390, 186, 148, 52, 34), (480, 214, 140, 64, 40), (570, 222, 146, 70, 38), (660, 214, 150, 62, 30)], .08)                                 # cheek bone
    T([(520, 176, 300, 44, 30), (610, 196, 270, 62, 36), (700, 196, 230, 66, 36), (780, 176, 180, 54, 30)], .10)                                                          # back of the skull and the jaw muscle in it
    T([(40, 24, 110, 40, 24), (80, 52, 196, 60, 34), (130, 84, 238, 70, 38), (200, 108, 236, 66, 36), (270, 128, 226, 44, 26)], .07)                                       # full, high snout
    T([(16, 0, -4, 11, 10), (19, 22, -4, 11, 10), (30, 50, 2, 11, 10), (54, 74, 12, 11, 10), (100, 98, 30, 11, 10), (180, 122, 54, 10, 9)], .008)                                 # solid cutting edge of the beak
    m.group('horn', .075); m.tube('horn', W(*HORN), 0, wide=F, n=150)
    # --- jaw and cheeks
    m.group('jaw', .0); m.vol('jaw', H_.lower(h, .72), rot=H_.jaw_rot(gape) @ np.vstack([SK, [0, 0, 1]]))
    m.tube('jaw', J((684, 0, -2, 22, 9), (660, 0, 10, 26, 11), (620, 0, 32, 30, 13), (570, 0, 46, 34, 15), (515, 0, 44, 34, 15), (470, 0, 34, 30, 13)), .008, wide=O)      # a ridge inside the lips: no daylight through the shut beak
    m.tube('jaw', J((440, 70, -160, 34, 22), (350, 90, -178, 52, 26), (270, 104, -172, 48, 26), (180, 116, -142, 34, 20)), .09, wide=F)                                      # keel under the jaw
    m.group('cheek', .050); e = lambda u, v, y, hh, y2, a, b: H_.mid(gape, u, v, y, HINGE[0] * 1e3 - u, hh, y2, a, b)
    m.tube('cheek', [e(212, 50, 116, 58, 102, 14, 9), e(280, 52, 134, 58, 120, 50, 20), e(360, 56, 162, 54, 146, 74, 28), e(450, 54, 190, 48, 170, 84, 36), e(540, 44, 204, 40, 186, 86, 40), e(620, 30, 206, 28, 190, 78, 40)], 0, wide=U)       # soft wall over the tooth rows
    m.tube('cheek', np.vstack([W((640, 196, 100, 78, 40)), J((92, 186, 6, 90, 46)), J((140, 168, -70, 78, 40)), J((205, 130, -108, 40, 28))]), .09, wide=F)                 # jaw muscle
    m.tube('cheek', np.vstack([W((752, 0, 90, 150, 110)), J((-20, 0, -30, 130, 86))]), .05, wide=O)
    m.tube('cheek', H_.ring(m, *EYE, 82, 66, .0, 18, 13, -7, 5), .045, wide=F, n=160); m.tube('cheek', H_.ring(m, NOS[0], NOS[1], 38, 27, NOS[2], 10, 8, -5, 3), .024, wide=F, n=120)
    m.group('mouth', .011, 1); a = lambda u, r1, r2: e(u, 28, 0, 32, 0, r1, r2)
    m.tube('mouth', [a(170, 42, 24), a(230, 62, 32), a(320, 78, 34), a(420, 86, 32), a(510, 80, 27), a(570, 44, 16)], 0, wide=O)
    H_.eyes(m, .48, .94, .84); t = np.linspace(0, 2 * np.pi, 40); a_, b_ = .97 * np.cos(t), .78 * np.sin(t) + .02
    m.tube('lids', sk2w(np.c_[EYE[0] * mm + a_ * ER, m.eye[1] + ER * np.sqrt(1.17 ** 2 - a_ ** 2 - b_ ** 2), EYE[1] * mm + b_ * ER, 0 * t + .0085]), .008, n=120)              # one unbroken rim: a heavy brow tears two separate lids
    m.group('nostril', .010, 1); y = lambda u, v: H_.surf_y(m, u, v) / mm; c_, s_ = np.cos(NOS[2]), np.sin(NOS[2])
    m.tube('nostril', W(*[(NOS[0] + q * c_, y(NOS[0] + q * c_, NOS[1] + q * s_) - d_, NOS[1] + q * s_, a_, 14) for q, d_, a_ in ((-28, 3, 8), (-13, 9, 18), (3, 12, 23), (18, 9, 18), (29, 2, 8))]), 0, wide=U)


tongue = lambda: H_.tongue(GAPE, ((130, 6, 50, 22), (210, 12, 56, 24), (300, 16, 54, 23), (390, 17, 46, 19), (460, 20, 34, 14), (510, 22, 20, 9), (535, 24, 7, 4)))
mouth_lining = lambda P, N: H_.lining(P, N, GAPE, 60, 610, .7)
