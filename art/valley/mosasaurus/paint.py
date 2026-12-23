"""Colour by body region, computed from the shape, so it re-applies itself after any shape change.
Charcoal above, smoky sides with broken upright bars, off-white below. Dark pigment was found in the skin of a mosasaur (Lindgren and others 2014), which fits a dark back; the bars are a guess.
python paint.py BUILDDIR  -> writes colour + roughness ('C') into every piece in that folder."""
import sys, numpy as np
from skin import noise, smoothstep as S
from bits import mix
from quad import finish, fold_y, lin, paint_parts
from head import EYE, ER, NOS, skull_uv
from sculpt import height

PAL = dict(cream=lin(222, 216, 200), sand=lin(188, 182, 166), ash=lin(142, 142, 136), smoke=lin(100, 102, 100), coal=lin(64, 67, 69), deep=lin(40, 42, 45), dark=lin(22, 23, 26), pale=lin(158, 158, 148), rust=lin(120, 98, 76),
           hoof=lin(70, 60, 48), hoof2=lin(150, 134, 104), tooth=lin(226, 214, 184), mouth=lin(158, 102, 96), throat=lin(58, 32, 36), tongue=lin(164, 108, 102))


def skin(V, F, G, c):
    W, N = c['base'].astype(float), c['N'].astype(float); P, one = PAL, np.ones((len(V), 1)); A, NA = fold_y(W, N); x, y, z = A.T; u, v = skull_uv(A); Z = {k[2:]: c[k].astype(float) for k in c if k.startswith('z_')}; rnd, bd = c['rnd'], c['bd'].astype(float)
    n1, n2, n3 = noise(W, 1.5, 61, 3), noise(W, .42, 62, 3), noise(W, .12, 63, 2); hd = Z['hd']; tail = S(-4.6, -5.2, x); q = np.clip(height(x, z), -1.2, 1.2) * .7 + .35 * NA[:, 2]; q = q * (1 - tail) + tail * np.clip(.35 + .5 * (z - 1.95) / .5, -.6, .9)
    bar = np.cos(2 * np.pi * (x + .35 * q) / np.interp(x, [-6, -2, 3], [.62, .92, 1.1]) + 4.5 * n1 + 1.6 * n2); h = q + .24 * n1 + .13 * n2 + .10 * bar * S(-.5, .1, q) * S(.9, .4, q)
    C = mix(P['cream'] * one, P['sand'], .55 * S(-.60, -.25, h + .1 * n3)); C = mix(C, P['ash'], .9 * S(-.30, -.08, h + .05 * n3)); C = mix(C, P['smoke'], .95 * S(-.12, .10, h)); C = mix(C, P['coal'], .92 * S(.12, .42, h + .08 * n3)); C = mix(C, P['deep'], .85 * S(.50, .95, q + .25 * n2))
    C = mix(C, P['deep'], .62 * S(.15, .70, bar + .5 * n2) * S(-.22, .06, h) * S(.75, .35, q)); sp, s2 = noise(W, .20, 74, 2), noise(W, .085, 75, 2); C = mix(C, P['pale'], .36 * S(.30, .50, sp) * S(-.05, .25, h) * S(1.0, .5, q)); C = mix(C, P['deep'], .5 * S(.30, .46, s2) * S(-.42, -.10, h) * S(.40, .10, h)); C = mix(C, P['rust'], .20 * S(0, .5, n2) * S(-.35, -.10, h) * S(.25, 0, h))
    sc = noise(W * [.35, 1, 1], .055, 88, 2); C = mix(C, P['pale'], .28 * S(.50, .60, sc) * S(.0, .3, h) * S(-.1, .4, n1))                                                                       # a few old scratches
    # paddles: charcoal above, darker to the tip, pale below smudged with grey
    up = .5 + .5 * NA[:, 2] + .08 * n2; Cf = mix(P['coal'] * one, P['deep'], S(-.2, .6, n1 + .5 * n2 + .9 * (Z['t'] - .4))); Cf = mix(Cf, P['ash'], .45 * S(-.60, -.95, Z['c'] + .10 * n2) * S(.2, .4, Z['t'])); Cb = mix(P['sand'] * one, P['smoke'], np.clip(.8 * S(.30, .85, Z['t'] + .25 * n1) + .3 * S(.1, .5, n2), 0, 1)); Cf = mix(Cb, Cf, S(.32, .52, up)); C = mix(C, Cf, S(.05, -.006, np.minimum(G['fore'], G['hind'])) * S(.10, .28, Z['t'] + .06 * n2))
    C = mix(C, P['deep'], .65 * tail * S(-.3, .5, n2 + .9 * np.abs(z - 2.0) / .5))
    # head: dark roof, grey cheeks, pale jaws with dark smudges along the lips
    s = v - np.interp(u, [0, 400, 943, 1400], [10, 60, 96, 60]) + 22 * n3 + 46 * n2; Hc = mix(P['cream'] * one, P['sand'], .6 * S(-190, -90, s)); Hc = mix(Hc, P['ash'], .85 * S(-90, -30, s)); Hc = mix(Hc, P['smoke'], .95 * S(-34, 10, s)); Hc = mix(Hc, P['coal'], .9 * S(24, 90, s)); Hc = mix(Hc, P['deep'], .7 * S(100, 200, s + 40 * n1))
    Hc = mix(Hc, P['deep'], .55 * S(.05, .45, n2 + .4 * n3) * S(-170, -60, s) * S(1000, 700, u)); C = mix(C, Hc, hd * S(1500, 1150, u + 160 * n2)); r = Z['r']; e = (y > .06) * hd; C = mix(C, P['dark'], .75 * e * S(1.75, 1.3, r + .12 * n3)); C = mix(C, P['dark'], .55 * np.exp(-((v - EYE[1] + .12 * (u - EYE[0])) / 26) ** 2) * S(EYE[0] + 40, EYE[0] + 90, u) * S(1240, 1080, u) * hd)
    c = dict(c, rnd=.5 + (rnd - .5) * .5, bd=1 - (1 - bd) * .6); C, wash = finish(V, F, C, c, 0 * x, .10, 2.); line = c['line']; M = mix(P['mouth'] * one, P['throat'], S(640, 1040, u)); C = mix(C, M, line); C = mix(C, P['throat'] * .35, S(.004, -.006, G['nostril']) * hd)
    rough = .48 + .05 * n2 + .08 * wash; return np.c_[np.clip(C, 0, 1), np.clip(rough * (1 - line) + .28 * line, .2, .95)]


if __name__ == '__main__':
    D = sys.argv[1]; s, g, c = np.load(f'{D}/skin.npz'), np.load(f'{D}/groups.npz'), dict(np.load(f'{D}/cells.npz')); d = dict(s); d['C'] = skin(s['V'].astype(float), s['F'], dict(zip(g['names'], g['G'].T)), c).astype('f4'); np.savez(f'{D}/skin.npz', **d)
    paint_parts(D, PAL, ER, ((176, 132, 48), (92, 58, 24), (214, 178, 90)), pupil=(.34, .30))
