"""Colour by body region, computed from the shape, so it re-applies itself after any shape change.
python paint.py BUILDDIR  -> writes colour + roughness ('C') into every piece in that folder."""
import sys, numpy as np
from skin import noise, smoothstep as S
from bits import mix
from quad import finish, fold_y, lin, paint_parts
from body import SP
from head import EYE, ER, NOS, SKULLISH, skull_uv

PAL = dict(cream=lin(222, 204, 172), tan=lin(186, 146, 108), chest=lin(136, 86, 58), mahog=lin(88, 54, 42), dark=lin(42, 33, 32), slate=lin(80, 91, 97), slate2=lin(122, 133, 134), ink=lin(37, 42, 48), butter=lin(214, 182, 112), pale=lin(206, 204, 188),
           horn=lin(218, 204, 172), hornbase=lin(128, 112, 92), horntip=lin(50, 45, 43), beak=lin(66, 66, 66), beak2=lin(128, 126, 116), hoof=lin(92, 82, 72), hoof2=lin(176, 162, 138), mouth=lin(150, 84, 80), throat=lin(80, 32, 34), tongue=lin(176, 98, 94))


def skin(V, F, G, c):
    W, N = c['base'].astype(float), c['N'].astype(float); P, one = PAL, np.ones((len(V), 1)); A, NA = fold_y(W, N); x, y, z = A.T; u, v = skull_uv(A); Z = {k[2:]: c[k].astype(float) for k in c if k.startswith('z_')}      # the pattern differs slightly on each side; the shape does not
    n1, n2, n3 = noise(W, .60, 61, 3), noise(W, .18, 62, 3), noise(W, .05, 63, 2); low = lambda k: np.minimum.reduce([G[n] for n in G if n.startswith(k)]); top, bot = (np.interp(x, SP[::-1, 0], SP[::-1, k]) for k in (1, 2)); t = np.clip((z - bot) / (top - bot), 0, 1.1)
    limb = S(.13, -.04, np.minimum.reduce([G['hind'], G['fore'], low('htoe'), low('fin')]))
    # trunk: cream belly, tan side, chestnut climbing into a mahogany back
    q = np.maximum(S(-.6, -1.3, x), S(1.7, 2.2, x)); ht = S(.82, 2.42, z) * (1 - q) + (.08 + .84 * t) * q; ht = np.maximum(ht, limb * (.30 + .18 * S(-.2, .5, NA[:, 1]))) + .09 * n1 + .06 * n2 + .04 * n3; hh = ht + .09 * S(0, .5, noise(W, .11, 73, 2)) - .09 * S(0, .5, noise(W, .15, 74, 2))
    C = mix(P['cream'] * one, P['tan'], S(.10, .30, hh)); C = mix(C, P['chest'], .92 * S(.28, .56, hh)); C = mix(C, P['mahog'], .92 * S(.54, .82, hh + .07 * n1))
    # wide saddles, dark at the edge and lighter within, reaching down from the back; rings on the tail
    lat = 1 - np.clip(t, 0, 1); ph = x / np.interp(x, [-2.6, -1.4, -.3, 1.2], [.20, .30, .50, .56]) + .62 * noise(W, .8, 64, 2) + .30 * noise(W, .34, 75, 2) + .10 * n2 + .30 * lat + .18 * np.sign(W[:, 1]) * S(.0, .10, y); w = np.sin(2 * np.pi * ph) + .45 * n2 + .28 * n3 - .30 * S(-.1, .5, noise(W, .5, 76, 2))
    lo = np.interp(x, [-2.6, -1.6, -.6, .4, 2.0], [-.1, .12, .42, .50, .58]) + .10 * noise(W, .40, 65, 2); on = S(lo - .08, lo + .14, t) * S(2.35, 2.0, x) * (1 - .8 * limb * S(1.7, 1.3, z)); C = mix(C, P['tan'], .30 * S(-.25, -.75, w) * S(.35, .5, ht) * S(-2.4, -1.4, x)); C = mix(C, P['dark'], .80 * on * S(-.05, .30, w)); C = mix(C, P['mahog'], .55 * on * S(.62, .95, w))
    C = mix(C, P['dark'], .5 * S(.34, .52, noise(W, .042, 66)) * S(0, .4, noise(W, .4, 67)) * S(.3, .45, ht)); C = mix(C, P['cream'], .20 * S(.62, .95, c['rnd'] + .3 * n3) * S(.30, .42, ht) * S(.70, .55, ht) * (1 - on))      # single pale scales down the flank
    # legs darken to slate feet
    legs = limb * S(1.30, .95, z); zl = z + .13 * n1 + .08 * n2 + .04 * n3; ink = legs * S(.74, .34, zl); C = mix(C, P['mahog'], .60 * legs * S(1.02, .66, zl) * S(.05, .3, ht)); C = mix(C, mix(P['ink'] * one, P['slate'], .55 * S(-.3, .5, n2 + .5 * n3)), .84 * ink); C = mix(C, P['slate2'], .30 * ink * S(.35, .9, c['rnd'] + .4 * n3) * S(.2, .8, NA[:, 0])); C = mix(C, P['dark'], .40 * ink * S(.28, .04, z))
    # head: slate blue, pale jaw and cheek, dark line through the eye; the neck behind it takes the blue in broken patches
    fc = np.minimum.reduce([G[k] for k in SKULLISH]); um = u + 45 * n1 + 26 * n2 + 10 * n3; f = Z['frill']; hd = np.maximum(S(.06, .0, fc) * S(1330, 1080, um), S(.050, .020, np.minimum(G['frill'], G['bones'])) * S(1360, 1200, u)); C = mix(C, P['slate'], .42 * S(1.98, 2.35, x) * S(-.1, .35, n1 + n2 + .15) * S(.2, .5, t) * (1 - hd))
    Hc = mix(P['slate'] * one, P['slate2'], .70 * S(-.35, .45, n2 + .6 * n3)); Hc = mix(Hc, P['ink'], .62 * S(300, 420, v + 36 * n2) * S(.0, .7, NA[:, 2]) * S(240, 420, u)); lowr = S(70, -70, v - .10 * (u - 500) + 44 * n2 + 14 * n3); Hc = mix(Hc, P['tan'], .60 * lowr * S(230, 380, um)); Hc = mix(Hc, P['cream'], .66 * S(.1, -.7, NA[:, 2]) * Z['jaw'] + .30 * lowr * S(230, 380, um) * S(-.2, .4, n2 + n3))
    str_ = np.exp(-((v - (412 - .20 * (um - 620))) / 34) ** 2) * S(430, 620, um) * S(1080, 960, um) * (y > .08); Hc = mix(Hc, P['ink'], .75 * str_ * S(-.5, .2, n2 + .5 * n3)); ch = np.exp(-((v - (128 - .62 * (um - 800))) / 40) ** 2) * S(640, 780, um) * (y > .1); Hc = mix(Hc, P['butter'], .52 * ch * S(-.35, .3, n2 + .5 * n3)); Hc = mix(Hc, P['pale'], .24 * S(.05, .5, noise(W, .036, 71, 2))); C = mix(C, Hc, hd)
    bro = np.exp(-((u - 850) / 110) ** 2 - ((v - 520) / 66) ** 2) * (y > .06) * (fc < .03); C = mix(C, P['butter'] * .8, .50 * bro * S(-.3, .3, n2 + n3))
    r = np.hypot((u - EYE[0]) / 1.2, v - EYE[1]) * 1e-3 / ER; e = y > .08; C = mix(C, P['ink'], .85 * e * S(2.4, 1.5, r + .25 * n2)); C = mix(C, P['pale'], .24 * e * S(1.50, 1.20, r + .16 * n3) * S(.98, 1.06, r)); C = mix(C, P['ink'], .85 * S(66, 42, np.hypot((u - NOS[0]) / 1.4, v - NOS[1]) + 7 * n2) * (G['nose'] > .02) * (fc < .03))
    # frill, show side: slate field, a butter-yellow patch ringed in ink over each opening, dark rays, ink rim. Back: plain brown
    fr, tt, q = Z['front'], Z['t'], Z['q']; qq = q + .05 * n2 + .03 * n3; Fc = mix(P['slate2'] * one, P['slate'], S(.15, .45, qq)); ho = np.exp(-(((tt - 3.05) / 1.75) ** 2 + ((q - .60) / .225) ** 2) ** 1.25) + .20 * n2 + .12 * n3
    Fc = mix(Fc, P['ink'], .88 * S(.16, .40, ho)); Fc = mix(Fc, P['butter'], .88 * S(.42, .66, ho)); Fc = mix(Fc, P['chest'], .70 * S(.62, .98, ho)); Fc = mix(Fc, P['mahog'], .45 * S(.45, .8, ho) * S(.25, .55, noise(W, .055, 82, 2) + .25)); ray = np.abs(np.sin(np.pi * (tt * 1.35 + .55 * noise(A, .18, 37, 2) + .5 * noise(A, .4, 38))))
    Fc = mix(Fc, P['ink'], .60 * S(.32, .06, ray) * S(.30, .5, q) * S(.5, .3, ho)); Fc = mix(Fc, P['ink'], .75 * S(.86, .95, qq)); mid = np.exp(-(tt / .55) ** 2) * S(.1, .3, q); Fc = mix(Fc, P['pale'], .35 * mid * S(-.2, .4, n2 + n3)); Fc = mix(Fc, P['horn'], .70 * Z['bone'])
    Bc = mix(P['mahog'] * one, P['slate'], S(-.3, .4, n1 + n2) * .5); Bc = mix(Bc, P['horn'], .50 * Z['bone']); C = mix(C, mix(Bc, Fc, fr), np.maximum(f * S(.10, .24, q + .05 * n2), S(.034, .012, G['frill']) * fr * (u > 960) * (y < .62) * S(230, 280, v) * (1 - Z['spike'])))
    # horn, spikes, beak
    st = (1 + .26 * noise(np.c_[A[:, 0] * .35, A[:, 1], A[:, 2] * .6], .018, 46, 2))[:, None]; sheath = lambda a, lo: mix(mix(P['hornbase'] * one, P['horn'], S(lo, lo + .16, a + .04 * n2)), P['horntip'], .90 * S(.72, .95, a + .03 * n2)) * st
    C = mix(C, sheath(Z['sa'], .37), Z['spike']); C = mix(C, sheath(Z['na'], .20), Z['nose']); Be = mix(P['beak'] * one, P['beak2'], .45 * S(-.4, .7, noise(A * [1, 1, .25], .017, 55, 2) + .2 * n2)); C = mix(C, Be, Z['beak']); hard = np.maximum.reduce([Z['spike'], Z['nose'], Z['beak']])
    C, wash = finish(V, F, C, c, hard, f * fr, .85); line = c['line']; M = mix(mix(P['mouth'] * one, P['throat'], S(420, 700, u)), P['horntip'] * .6, S(560, 380, u)); C = mix(C, M, line); C = mix(C, P['dark'] * .4, S(.0035, -.005, G['nostril']) * (u < 420))
    rough = .66 + .05 * n2 - .10 * S(.5, 1, c['bd']) + .10 * wash - .24 * hard; return np.c_[np.clip(C, 0, 1), np.clip(rough * (1 - line) + .26 * line, .2, .95)]


if __name__ == '__main__':
    D = sys.argv[1]; s, g, c = np.load(f'{D}/skin.npz'), np.load(f'{D}/groups.npz'), dict(np.load(f'{D}/cells.npz')); d = dict(s); d['C'] = skin(s['V'].astype(float), s['F'], dict(zip(g['names'], g['G'].T)), c).astype('f4'); np.savez(f'{D}/skin.npz', **d)
    paint_parts(D, PAL, ER, ((222, 150, 52), (132, 66, 26), (246, 208, 116)))
