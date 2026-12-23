"""Colour by body region, computed from the shape, so it re-applies itself after any shape change.
Slate blue above, breaking down the sides in soft fingers, pale dapples, cream below: dark from above and pale from below, as most swimmers of open water are. No colour is known for this animal; all of it is a guess.
python paint.py BUILDDIR  -> writes colour + roughness ('C') into every piece in that folder."""
import sys, numpy as np
from skin import noise, smoothstep as S
from bits import mix
from quad import finish, fold_y, lin, paint_parts
from head import EYE, ER, NOS, skull_uv
from body import NECK, TAIL, TRUNK

PAL = dict(cream=lin(228, 220, 194), sand=lin(196, 188, 160), mist=lin(140, 152, 150), slate=lin(94, 112, 116), blue=lin(68, 88, 96), deep=lin(42, 55, 62), dark=lin(20, 25, 30), dapple=lin(168, 182, 176), ochre=lin(158, 138, 96),
           hoof=lin(70, 60, 48), hoof2=lin(150, 134, 104), tooth=lin(228, 218, 190), mouth=lin(150, 98, 92), throat=lin(56, 32, 36), tongue=lin(160, 106, 100))


def height(x, z):
    """Place up the side at each point: -1 belly .. 1 back."""
    t = np.array(TAIL); k = np.r_[t[1:][::-1, 0], TRUNK[2:-3][::-1, 0], NECK[2:, 0]]; c = np.r_[t[1:][::-1, 2], TRUNK[2:-3][::-1, 1:3].mean(1), NECK[2:, 1]]; r = np.r_[t[1:][::-1, 3], (TRUNK[2:-3][::-1, 1] - TRUNK[2:-3][::-1, 2]) / 2, NECK[2:, 2]]; o = np.argsort(k); return (z - np.interp(x, k[o], c[o])) / np.maximum(np.interp(x, k[o], r[o]), .03)


def skin(V, F, G, c):
    W, N = c['base'].astype(float), c['N'].astype(float); P, one = PAL, np.ones((len(V), 1)); A, NA = fold_y(W, N); x, y, z = A.T; u, v = skull_uv(A); Z = {k[2:]: c[k].astype(float) for k in c if k.startswith('z_')}; rnd = c['rnd']; bd = 1 - (1 - c['bd'].astype(float)) * (.10 + .30 * c['z_hd'] + .75 * c['z_sc'])      # smooth skin: no tile pattern except on the back of the flippers
    n1, n2, n3 = noise(W, .70, 61, 3), noise(W, .20, 62, 3), noise(W, .055, 63, 2); fl, hd = Z['fl'], Z['hd']; q = np.clip(height(x, z), -1.2, 1.2) * .7 + .35 * NA[:, 2]
    fing = np.cos(2 * np.pi * x / np.interp(x, [-2, 1, 3, 7], [.42, .62, .50, .30]) + 5.5 * n1 + 2.2 * n2) * (.45 + .75 * S(-.3, .4, noise(W, 1.1, 66, 2))) * np.interp(x, [1., 3., 7.], [1., .62, .5]); h = q + .20 * fing * S(-.6, .1, q) * S(.8, .3, q) + .22 * n1 + .13 * n2                                                     # dark fingers reaching down the sides
    C = mix(P['cream'] * one, P['sand'], .6 * S(-.55, -.20, h + .1 * n3)); C = mix(C, P['mist'], .85 * S(-.24, .02, h)); C = mix(C, P['slate'], .95 * S(-.02, .22, h)); C = mix(C, P['blue'], .90 * S(.18, .55, h + .08 * n3)); C = mix(C, P['deep'], .70 * S(.60, 1.0, q + .2 * n2))
    sp, s2 = noise(W, .115, 74, 2), noise(W, .048, 75, 2); C = mix(C, P['dapple'], .62 * S(.26, .44, sp) * S(.10, .35, h) * S(1.15, .75, q)); C = mix(C, P['deep'], .55 * S(.30, .46, s2) * S(-.25, .10, h) * S(.60, .35, h)); C = mix(C, P['ochre'], .22 * S(-.1, .5, n2) * S(-.30, -.05, h) * S(.25, .02, h))
    # flippers: deep above with a pale back edge, cream below smudged with slate
    up = .5 + .5 * NA[:, 2] + .08 * n2; Cf = mix(P['blue'] * one, P['deep'], S(-.2, .6, n1 + .5 * n2 + .8 * (Z['t'] - .4))); Cf = mix(Cf, P['dapple'], .50 * S(.28, .46, sp) * S(.75, .4, Z['t'])); Cf = mix(Cf, P['mist'], .60 * S(-.60, -.95, Z['c'] + .10 * n2) * S(.2, .4, Z['t'])); Cf = mix(Cf, P['mist'], .22 * (1 - S(.04, .35, bd)) * Z['sc'])
    Cb = mix(P['cream'] * one, P['slate'], np.clip(.75 * S(.35, .85, Z['t'] + .25 * n1) + .30 * S(.1, .5, n2), 0, 1)); Cf = mix(Cb, Cf, S(.32, .52, up)); C = mix(C, Cf, S(.02, -.004, np.minimum(G['fore'], G['hind'])) * S(.10, .28, Z['t'] + .06 * n2))
    tf = S(-2.15, -2.45, x); C = mix(C, P['deep'], .55 * tf * S(-.2, .5, n2 + .6 * np.abs(z - 2.02) / .13))
    # head: dark crown, a dark stripe from snout through the eye, cream jaws
    ey = np.interp(u, [0, 100, 214, 330, 480], [-14, 0, 14, 20, 10]); s = v - ey + 10 * n3 + 12 * n2; Hc = mix(P['cream'] * one, P['sand'], .6 * S(-70, -24, s)); Hc = mix(Hc, P['mist'], .7 * S(-26, -8, s)); Hc = mix(Hc, P['slate'], .95 * S(-10, 8, s)); Hc = mix(Hc, P['blue'], .85 * S(18, 50, s))
    Hc = mix(Hc, P['deep'], .80 * np.exp(-((s - 6) / 15) ** 2) * S(430, 300, u)); Hc = mix(Hc, P['dapple'], .40 * S(.30, .48, s2) * S(10, 40, s)); C = mix(C, Hc, hd * S(500, 400, u + 60 * n2))
    r = Z['r']; e = (y > .02) * hd; C = mix(C, P['dark'], .75 * e * S(1.75, 1.35, r + .12 * n3)); C = mix(C, P['dark'], .70 * S(18, 9, np.hypot(u - NOS[0], (v - NOS[1]) * 1.5) + 2 * n3) * hd)
    c = dict(c, rnd=.5 + (rnd - .5) * .25, bd=bd); C, wash = finish(V, F, C, c, 0 * x, .10, 1.); line = c['line']; M = mix(P['mouth'] * one, P['throat'], S(240, 360, u)); C = mix(C, M, line); C = mix(C, P['throat'] * .35, S(.002, -.003, G['nostril']) * hd)
    rough = .46 + .05 * n2 + .08 * wash + .05 * Z['sc']; return np.c_[np.clip(C, 0, 1), np.clip(rough * (1 - line) + .28 * line, .2, .95)]                                                                   # wet skin: smoother than a land animal's


if __name__ == '__main__':
    D = sys.argv[1]; s, g, c = np.load(f'{D}/skin.npz'), np.load(f'{D}/groups.npz'), dict(np.load(f'{D}/cells.npz')); d = dict(s); d['C'] = skin(s['V'].astype(float), s['F'], dict(zip(g['names'], g['G'].T)), c).astype('f4'); np.savez(f'{D}/skin.npz', **d)
    paint_parts(D, PAL, ER, ((120, 92, 40), (60, 44, 22), (168, 136, 70)), pupil=(.44, .44))
