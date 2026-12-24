"""Quetzalcoatlus head, life size. Frame as in quad.Head (mm): u back from the beak tip, v up from the line of the mouth. Outline read off LancianIdolatry's skeletal (docs/valley-refs/quetzalcoatlus, CC BY-SA 4.0), drawn in to a 2.06 m skull: Q. lawsoni's 95 cm times 2.17. No teeth. The crest is real but only its base is known."""
import numpy as np
from quad import Head, mm
from body import SKULL
from skin import smoothstep as S

GAPE = 3.
PITCH = 26.
UP = [[-6, 12, 0, 6, 1], [30, 17, 0, 10, 2], [150, 32, 0, 16, 4], [400, 66, 0, 27, 7], [700, 110, 0, 42, 9], [1000, 154, 0, 58, 11], [1300, 197, 0, 75, 13], [1550, 228, 0, 92, 14], [1700, 238, -6, 106, 14], [1830, 234, -22, 114, 12], [1940, 212, -36, 108, 10], [2030, 160, -26, 80, 6]]
SHAPE = {0: [(.34, .90), (.66, .62), (.88, .34), (1.0, .06)], 700: [(.20, .93), (.44, .72), (.74, .38), (1.0, .05)], 1300: [(.22, .94), (.48, .74), (.80, .40), (1.0, .07)], 1830: [(.42, .94), (.76, .76), (1.0, .46), (.94, .12)], 2030: [(.46, .93), (.80, .74), (1.0, .44), (.80, .14)]}
HINGE = (1.760, -.040)
LO = [[1762, 40, 28, 5, 1], [1730, 40, 22, 9, 2], [1600, 40, 8, 14, 4], [1350, 40, -14, 24, 8], [1000, 40, -42, 39, 14], [650, 40, -68, 56, 22], [350, 41, -92, 76, 28], [120, 34, -108, 94, 28], [0, 6, -98, 92, 18], [-70, -28, -76, 60, 6]]
EYE = (1772, 128)
NOS = (1060, 60, .16)
ER = .031
_c, _s = np.cos(np.radians(PITCH)), np.sin(np.radians(PITCH))
H_ = Head((SKULL[0] + _c * 2.00 - _s * .07, SKULL[1] - _s * 2.00 - _c * .07), PITCH, HINGE, 0., UP, SHAPE, LO, EYE, ER)
sk2w, jw2w, skull_uv = H_.sk2w, H_.jw2w, H_.uv
SKULLISH = ('skull', 'jaw', 'cheek', 'crest')
CREST = np.array([(1580, 250, 62, 11), (1612, 296, 96, 15), (1700, 300, 112, 18), (1830, 276, 112, 20), (1950, 226, 92, 18), (2050, 156, 46, 14)], float)      # u, v, half-depth, half-thickness


def add_head(m, gape=GAPE, h=.005):
    W, J, F, U = H_.W, lambda *p: H_.J(gape, *p), (H_.c, 0, -H_.s), (H_.s, 0, H_.c); m.group('skull', .05); m.vol('skull', H_.upper(h, 1), rot=H_.SK); T = lambda pts, k, w=U, n=80: m.tube('skull', W(*pts), k, wide=w, n=n)
    T([(1580, 56, 172, 16, 14), (1700, 80, 188, 22, 18), (1810, 84, 192, 24, 20), (1920, 64, 176, 18, 16)], .11); T([(1520, 68, 8, 16, 14), (1680, 84, 26, 20, 17), (1790, 88, 44, 26, 21), (1900, 70, 30, 28, 24)], .11)      # brow and cheek bones round the eye
    T([(1790, 66, -10, 44, 40), (1840, 60, -70, 40, 38), (1850, 48, -120, 28, 28)], .06, F); T([(1880, 0, 60, 96, 82), (1980, 0, 30, 96, 80), (2080, 0, -10, 90, 74)], .08)      # jaw muscle; back of the skull
    m.group('crest', .055); m.tube('crest', W(*[(u, 0, v, a, b) for u, v, a, b in CREST]), 0, wide=U, n=240)
    m.group('jaw', 0); m.vol('jaw', H_.lower(h, 1), rot=H_.jaw_rot(gape) @ np.vstack([H_.SK, [0, 0, 1]]))
    m.group('cheek', .035); m.tube('cheek', np.vstack([W((1730, 78, -4, 30, 16)), np.array([H_.mid(gape, 1650, -6, 74, 112, 40, 72, 22, 11)]), J((190, 62, 34, 18, 9))]), 0, wide=F)
    m.tube('cheek', J((-250, 0, -40, 84, 74), (-120, 0, -72, 84, 74), (20, 0, -78, 66, 66), (200, 0, -66, 36, 48), (420, 0, -52, 14, 28)), .09, wide=U)      # throat
    m.tube('cheek', H_.ring(m, *EYE, 45, 41, .1, 9.5, 7.5, -3.5, 4), .028, wide=F, n=140); H_.eyes(m, .62, .72, .58); e = np.array([EYE[0] * mm, m.eye[1], EYE[1] * mm])
    for up, tilt, r in ((1, .84, .22), (-1, .72, .28)):      # a fleshy rim close against the ball
        L = []
        for t in np.linspace(0, np.pi, 13): a, q = np.cos(t) * 1.06, np.sin(t) * tilt * up; o = np.sqrt(max(1.14 ** 2 - a * a - q * q, .02)); w = r * (.62 + .38 * np.sin(t)); L.append((e[0] - a * ER, e[1] + (o - .16) * ER, e[2] + q * ER, w * ER, w * ER))
        m.tube('lids', sk2w(L), .12 * ER, n=60)
    m.group('nostril', .006, 1); y = lambda u, v: H_.surf_y(m, u, v, .3) / mm; c_, s_ = np.cos(NOS[2]), np.sin(NOS[2])
    m.tube('nostril', W(*[(NOS[0] + q * c_, y(NOS[0] + q * c_, NOS[1] + q * s_) - d_, NOS[1] + q * s_, a_, 8) for q, d_, a_ in ((-48, 0, 3), (-20, 6, 6.4), (12, 6.8, 7.2), (36, 4, 5.2), (56, 0, 3))]), 0, wide=U)


tongue = lambda: H_.tongue(GAPE, ((110, 4, 44, 13), (300, 6, 40, 13), (520, 6, 28, 11), (760, 5, 17, 8), (900, 4, 7, 5)))
def mouth_lining(P, N):
    u, v = skull_uv(P); s_, h_ = H_.sh(u, v, GAPE); W = np.interp(s_, np.array(LO)[::-1, 0], np.array(LO)[::-1, 3]); up = N[:, 0] * H_.SK[1, 0] + N[:, 2] * H_.SK[1, 1]
    floor = S(.96, .86, P[:, 1] * 1e3 / W) * S(-.15, .25, up) * (h_ > -35) * (h_ < 41) * (u > 90) * (u < 1610)      # the floor of this jaw lies deeper than the shared rule looks
    return np.maximum(H_.lining(P, N, GAPE, 90, 1610, .18), floor) * (N[:, 1] < .6)
