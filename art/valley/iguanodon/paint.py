"""Colour by body region, computed from the shape, so it re-applies itself after any shape change.
Lichen grey with a slate back, broken by rows of soft pale dapples like light falling through leaves, and a warm buff throat and belly. No colour is known for this animal; all of it is a guess, chosen to sit apart from the fawn duck-bill in the same forest.
python paint.py BUILDDIR  -> writes colour + roughness ('C') into every piece in that folder."""
import sys, numpy as np
from skin import noise, smoothstep as S
from bits import mix
from quad import finish, fold_y, lin, paint_parts
from body import SP
from head import EYE, ER, NOS, SKULLISH, skull_uv

PAL = dict(buff=lin(196, 178, 144), lichen=lin(134, 134, 114), moss=lin(98, 102, 86), slate=lin(60, 66, 62), night=lin(42, 46, 45), dark=lin(34, 33, 32), ash=lin(178, 176, 154), rust=lin(142, 98, 66), char=lin(58, 56, 52), char2=lin(104, 98, 86),
           beak=lin(70, 64, 56), beak2=lin(148, 134, 108), horn=lin(172, 156, 124), horn2=lin(74, 64, 54), hoof=lin(80, 72, 62), hoof2=lin(160, 146, 120), mouth=lin(128, 80, 76), throat=lin(60, 34, 36), tongue=lin(148, 94, 92))


def skin(V, F, G, c):
    W, N = c['base'].astype(float), c['N'].astype(float); P, one = PAL, np.ones((len(V), 1)); A, NA = fold_y(W, N); x, y, z = A.T; u, v = skull_uv(A); Z = {k[2:]: c[k].astype(float) for k in c if k.startswith('z_')}; rnd = c['rnd']
    n1, n2, n3 = noise(W, .62, 61, 3), noise(W, .20, 62, 3), noise(W, .055, 63, 2); low = lambda k: np.minimum.reduce([G[n] for n in G if n.startswith(k)])
    top, bot = (np.interp(x, SP[::-1, 0], SP[::-1, k]) for k in (1, 2)); t = np.clip((z - bot) / (top - bot), 0, 1.1); limb = S(.14, -.04, np.minimum.reduce([G['hind'], G['fore'], low('htoe'), low('fin')]))
    ht = np.maximum(t, limb * (.32 + .16 * S(-.2, .5, NA[:, 1]))) + .07 * n1 + .06 * n2 + .03 * n3
    C = mix(P['buff'] * one, P['lichen'], .94 * S(.10, .32, ht + .20 * S(-.25, -.5, x) * S(-1.5, -1.0, x))); C = mix(C, P['moss'], .78 * S(.34, .62, ht + .06 * n1)); back = S(.60, .90, t + .10 * n1 + .08 * n2 + .04 * n3); C = mix(C, P['slate'], .84 * back); C = mix(C, P['night'], .6 * S(.88, 1.0, t + .05 * n2))
    C = mix(C, P['rust'], .12 * S(.05, .6, n1 + .4 * n2) * S(.22, .40, ht) * S(.72, .50, ht) * S(-3.4, -1.8, x))                                                      # a little warmth along the flank
    # dapples: soft pale spots in three uneven rows, smaller towards neck and tail
    for i, (h0, p, sd) in enumerate(((.80, .37, 0.), (.62, .43, .45), (.45, .40, .20))):
        ph = (x + .10 * n1 + .05 * n2) / p + sd; k = np.round(ph); j = lambda q: noise(np.c_[k * 3.7 + q, k * 0 + i * 9.1, k * 0], 1., 72, 1); dx = (ph - k) * p; dz = (t - h0 - .07 * j(0.) + .02 * n2) * (top - bot); R = np.interp(x, [-4.2, -2, 0, 1.4, 2.6], [.030, .070, .115, .110, .055]) * (1 + .35 * j(5.))
        m = S(1.15, .55, np.hypot(dx / 1.25, dz) / np.maximum(R, .01) + .35 * n3 + .25 * n2) * S(-4.2, -3.2, x) * S(2.85, 2.4, x); C = mix(C, P['ash'], (.52 - .08 * i) * m * (1 - .6 * limb * S(1.9, 1.5, z)))
    C = mix(C, P['ash'], .14 * S(.80, .95, rnd) * S(.35, .85, c['bd'] + .25 * n3) * S(.35, .6, ht)); C = mix(C, P['dark'], .40 * S(.11, .05, rnd) * S(.25, .5, ht)); C = mix(C, P['night'], .8 * S(-3.9, -4.5, x + .06 * n1))
    # legs darken to stone-coloured feet
    legs = limb * S(1.45, 1.05, z); zl = z + .10 * n1 + .06 * n2 + .04 * n3; C = mix(C, P['moss'], .55 * legs * S(-.2, .5, NA[:, 1] + .3 * n2)); ink = legs * S(.78, .26, zl); C = mix(C, mix(P['char'] * one, P['char2'], .55 * S(-.5, .7, n2 + .3 * n3)), .84 * ink); C = mix(C, P['ash'], .13 * ink * S(.35, .9, rnd + .4 * n3) * S(.2, .8, NA[:, 0])); C = mix(C, P['dark'], .38 * ink * S(.25, .03, z))
    # head: slate crown, lichen face, buff throat and cheek, a dark smudge through the eye
    fc = np.minimum.reduce([G[k] for k in SKULLISH]); hd = S(.06, .0, fc) * S(930, 780, u + 40 * n2); line_ = np.interp(u, [80, 400, 900], [150, 250, 300]); Hc = mix(P['lichen'] * one, P['slate'], .85 * S(-40, 40, v - line_ + 30 * n2 + 14 * n3)); lowr = S(110, 20, v - .06 * (u - 300) + 28 * n2); Hc = mix(Hc, P['buff'], .85 * lowr)
    st = S(1, .4, np.hypot((u - EYE[0] - 40) / 175, (v - EYE[1] + 16 + .10 * (u - EYE[0])) / 50) + .20 * n2); Hc = mix(Hc, P['night'], .72 * st); Hc = mix(Hc, P['rust'], .28 * S(1.1, .5, np.hypot((u - 420) / 170, (v - 130) / 60) + .3 * n2)); Hc = mix(Hc, P['dark'], .40 * S(.12, .05, rnd) * S(150, 260, u)); C = mix(C, Hc, hd)
    r = np.hypot((u - EYE[0]) / 1.2, v - EYE[1]) * 1e-3 / ER; e = y > .05; C = mix(C, P['dark'], .85 * e * S(2.1, 1.35, r + .25 * n2)); cr = np.hypot((u - EYE[0]) / 1.5, v - EYE[1] + 46) * 1e-3 / ER; C = mix(C, P['ash'], .50 * e * S(1.9, 1.55, cr + .2 * n2) * S(1.45, 1.8, r) * (v < EYE[1])); C = mix(C, P['ash'], .26 * e * S(1.50, 1.20, r + .16 * n3) * S(.98, 1.06, r))
    a, b = np.cos(NOS[2]), np.sin(NOS[2]); C = mix(C, P['dark'], .7 * S(40, 22, np.hypot(((u - NOS[0]) * a + (v - NOS[1]) * b) / 1.5, (v - NOS[1]) * a - (u - NOS[0]) * b) + 3 * n2) * (fc < .02))
    k = Z['bill']; Bk = mix(P['beak'] * one, P['beak2'], .7 * S(-.3, .6, noise(np.c_[A[:, 0], A[:, 1] * 2, A[:, 2] * .3], .03, 48, 2)) * S(60, -30, v)); C = mix(C, Bk, k); q = Z['horn']; gr = noise(np.c_[x * .2, y, z], .014, 50, 2); C = mix(C, mix(mix(P['horn2'] * one, P['horn'], S(1.50, 1.60, x + .02 * n3) * (.85 + .3 * gr)), P['horn2'], .45 * S(1.66, 1.72, x)), q)
    C, wash = finish(V, F, C, c, np.maximum(k, q), .15, 1.7); line = c['line']; M = mix(mix(P['mouth'] * one, P['throat'], S(240, 460, u)), P['dark'], .85 * S(140, 90, u)); C = mix(C, M, line); C = mix(C, P['throat'] * .35, S(.003, -.004, G['nostril']) * (u < 260))
    rough = .70 + .05 * n2 - .10 * S(.5, 1, c['bd']) + .10 * wash - .22 * k - .24 * q; return np.c_[np.clip(C, 0, 1), np.clip(rough * (1 - line) + .26 * line, .2, .95)]


if __name__ == '__main__':
    D = sys.argv[1]; s, g, c = np.load(f'{D}/skin.npz'), np.load(f'{D}/groups.npz'), dict(np.load(f'{D}/cells.npz')); d = dict(s); d['C'] = skin(s['V'].astype(float), s['F'], dict(zip(g['names'], g['G'].T)), c).astype('f4'); np.savez(f'{D}/skin.npz', **d)
    paint_parts(D, PAL, ER, ((150, 96, 40), (76, 46, 22), (196, 146, 78)), pupil=(.50, .42))
