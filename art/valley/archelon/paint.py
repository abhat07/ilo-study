"""Colour by body region, computed from the shape, so it re-applies itself after any shape change.
Dark leathery shell with pale flecks that gather along the ridges, dark plates with cream seams on the head and flippers, cream underneath: dark from above and pale from below, as living sea turtles are. No colour is known for this animal; all of it is a guess.
python paint.py BUILDDIR  -> writes colour + roughness ('C') into every piece in that folder."""
import sys, numpy as np
from skin import noise, smoothstep as S
from bits import mix
from quad import finish, fold_y, lin, paint_parts
from head import EYE, ER, NOS, SKULLISH, skull_uv

PAL = dict(cream=lin(226, 212, 176), sand=lin(196, 178, 134), tan=lin(158, 132, 88), umber=lin(94, 80, 60), slate=lin(74, 76, 70), deep=lin(44, 48, 48), dark=lin(28, 30, 32), bark=lin(48, 43, 37), fleck=lin(176, 176, 156), horn=lin(120, 98, 66), horn2=lin(64, 52, 40),
           hoof=lin(70, 60, 48), hoof2=lin(150, 134, 104), tooth=lin(222, 210, 178), mouth=lin(150, 98, 88), throat=lin(60, 34, 36), tongue=lin(160, 106, 98))


def skin(V, F, G, c):
    W, N = c['base'].astype(float), c['N'].astype(float); P, one = PAL, np.ones((len(V), 1)); A, NA = fold_y(W, N); x, y, z = A.T; u, v = skull_uv(A); Z = {k[2:]: c[k].astype(float) for k in c if k.startswith('z_')}; rnd, bd = c['rnd'], c['bd']
    n1, n2, n3 = noise(W, .55, 61, 3), noise(W, .17, 62, 3), noise(W, .045, 63, 2); sh, fl, a = Z['sh'], Z['fl'], Z['across']; seam = (1 - S(.04, .42, bd)) * (.55 + .45 * S(-.3, .3, n2 + .5 * n3))
    # soft skin of neck, shoulders, tail and belly
    h = z / .55 + .30 * NA[:, 2] + .10 * n1 + .08 * n2; C = mix(P['cream'] * one, P['sand'], .7 * S(.10, .45, h)); C = mix(C, P['tan'], .8 * S(.45, .72, h)); C = mix(C, P['umber'], .85 * S(.62, .95, h)); C = mix(C, P['slate'], .75 * S(.85, 1.25, h))
    C = mix(C, P['slate'], .55 * S(.84, .96, rnd) * S(.3, .7, h)); C = mix(C, P['cream'], .30 * S(.12, .04, rnd))
    # flippers: dark plates, cream seams, pale trailing edge, pale below
    q = .5 + .5 * NA[:, 2] + .10 * n2; Cf = mix(P['slate'] * one, P['deep'], S(-.3, .5, n1 + .6 * n2)); Cf = mix(Cf, P['umber'], .55 * S(.55, .85, rnd)); Cf = mix(Cf, P['cream'], .68 * seam * S(.35, .7, q) * (1 - .35 * S(.6, .9, Z['t']))); Cf = mix(Cf, P['sand'], .62 * S(-.70, -.98, Z['c'] + .08 * n2) * S(.2, .4, Z['t']))
    Cb = mix(P['cream'] * one, P['slate'], .60 * S(.35, .75, Z['t'] + .25 * n1) + .25 * S(.75, .95, rnd)); Cf = mix(Cb, Cf, S(.30, .50, q)); C = mix(C, Cf, fl * S(.05, .22, Z['t'] + .06 * n2))
    # shell: umber and slate leather, flecks along the ridges and a paler worn edge
    Cs = mix(P['umber'] * one, P['slate'], S(-.35, .45, n1 + .5 * n2)); Cs = mix(Cs, P['bark'], .75 * S(.05, .75, n2 + .5 * n1)); rg = np.maximum.reduce([np.exp(-(a / .075) ** 2), .8 * np.exp(-((a - .36) / .055) ** 2), .7 * np.exp(-((a - .69) / .05) ** 2)])
    sp = noise(np.c_[A[:, 0], A[:, 1], A[:, 2]], .070, 74, 2); Cs = mix(Cs, P['fleck'], np.clip(.62 * S(.18, .50, sp + .30 * rg - .12) * (.30 + .70 * rg), 0, .8)); Cs = mix(Cs, P['tan'], .40 * rg * S(-.2, .6, n3 + n2)); ray = np.cos((np.arctan2(y, np.abs(x) + .3) * 26) + 3 * n1); Cs = mix(Cs, P['dark'], .22 * S(.3, 1, ray))
    Cs = mix(Cs, P['sand'], .50 * S(.90, 1.0, a + .03 * n2) * S(.5, .1, np.abs(NA[:, 2]))); C = mix(C, Cs, sh)
    # head: dark crown plates with cream seams, cream cheeks breaking up between them, yellow-brown horn
    hd = Z['hd']; ey = np.interp(u, [0, 150, 300, 520, 800], [30, 20, 10, 40, 60]); q = v - ey + 16 * n2 + 7 * n3; Hc = mix(P['cream'] * one, P['sand'], .6 * S(-90, -10, q)); Hc = mix(Hc, P['umber'], .85 * S(-10, 45, q + 34 * (rnd - .5))); Hc = mix(Hc, P['slate'], .80 * S(35, 95, q + 30 * (rnd - .5)))
    Hc = mix(Hc, P['deep'], .5 * S(.70, .95, rnd) * S(-60, 20, q)); Hc = mix(Hc, P['umber'], .55 * S(.60, .85, rnd) * S(-20, -70, q)); Hc = mix(Hc, P['cream'], .62 * seam * S(-40, 40, q)); C = mix(C, Hc, hd)
    bk = c['beak'].astype(float); st = .5 + .5 * np.sin(u * .9 + 6 * n2 + 3 * n3); Bk = mix(P['horn'] * one, P['horn2'], np.clip(.30 + .5 * S(20, 110, v + 20 * n2) + .30 * st * S(60, -60, v), 0, 1)); Bk = mix(Bk, P['sand'], .55 * S(-60, -105, v)); C = mix(C, Bk, bk)
    r = Z['r']; e = (y > .06) * hd; C = mix(C, P['dark'], .62 * e * S(2.05, 1.65, r + .15 * n2)); C = mix(C, P['dark'], .75 * S(24, 12, np.hypot(u - NOS[0], (v - NOS[1]) * 1.4) + 3 * n2) * hd)
    c = dict(c, rnd=.5 + (rnd - .5) * (1 - .6 * sh)); C, wash = finish(V, F, C, c, bk, .13, 1.); line = c['line']; M = mix(P['mouth'] * one, P['throat'], S(330, 500, u)); C = mix(C, M, line); C = mix(C, P['throat'] * .35, S(.003, -.004, G['nostril']) * (u < 200))
    rough = .60 + .05 * n2 - .08 * S(.5, 1, bd) + .10 * wash - .10 * sh - .16 * bk; return np.c_[np.clip(C, 0, 1), np.clip(rough * (1 - line) + .28 * line, .2, .95)]


if __name__ == '__main__':
    D = sys.argv[1]; s, g, c = np.load(f'{D}/skin.npz'), np.load(f'{D}/groups.npz'), dict(np.load(f'{D}/cells.npz')); d = dict(s); d['C'] = skin(s['V'].astype(float), s['F'], dict(zip(g['names'], g['G'].T)), c).astype('f4'); np.savez(f'{D}/skin.npz', **d)
    paint_parts(D, PAL, ER, ((96, 66, 36), (48, 32, 20), (140, 104, 60)), pupil=(.42, .44))
