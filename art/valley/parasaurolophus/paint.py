"""Colour by body region, computed from the shape, so it re-applies itself after any shape change.
Fawn body with a cocoa saddle that breaks into tapering bars down the flank and tail (hiding a plant-eater at the forest edge), and a dusky blue crest: the crest was for being seen and heard. No colour is known for this animal; all of it is a guess.
python paint.py BUILDDIR  -> writes colour + roughness ('C') into every piece in that folder."""
import sys, numpy as np
from skin import noise, smoothstep as S
from bits import mix
from quad import finish, fold_y, lin, paint_parts
from body import SP
from head import EYE, ER, NOS, SKULLISH, skull_uv

PAL = dict(cream=lin(232, 214, 182), fawn=lin(192, 164, 130), clay=lin(158, 122, 94), cocoa=lin(92, 70, 60), night=lin(62, 50, 48), dark=lin(42, 37, 38), pale=lin(216, 200, 172), char=lin(60, 54, 52), char2=lin(112, 100, 90),
           blue=lin(104, 128, 134), deep=lin(62, 76, 86), mist=lin(160, 172, 168), beak=lin(78, 70, 64), beak2=lin(150, 136, 114), hoof=lin(82, 72, 62), hoof2=lin(168, 152, 126), mouth=lin(128, 80, 76), throat=lin(60, 34, 36), tongue=lin(148, 94, 92))


def skin(V, F, G, c):
    W, N = c['base'].astype(float), c['N'].astype(float); P, one = PAL, np.ones((len(V), 1)); A, NA = fold_y(W, N); x, y, z = A.T; u, v = skull_uv(A); Z = {k[2:]: c[k].astype(float) for k in c if k.startswith('z_')}; rnd = c['rnd']
    n1, n2, n3 = noise(W, .62, 61, 3), noise(W, .20, 62, 3), noise(W, .055, 63, 2); low = lambda k: np.minimum.reduce([G[n] for n in G if n.startswith(k)])
    top, bot = (np.interp(x, SP[::-1, 0], SP[::-1, k]) for k in (1, 2)); t = np.clip((z - bot) / (top - bot), 0, 1.1); limb = S(.14, -.04, np.minimum.reduce([G['hind'], G['fore'], low('htoe'), low('fin')]))
    ht = np.maximum(t, limb * (.30 + .16 * S(-.2, .5, NA[:, 1]))) + .07 * n1 + .06 * n2 + .03 * n3
    C = mix(P['cream'] * one, P['fawn'], .92 * S(.12, .32, ht)); C = mix(C, P['clay'], .70 * S(.36, .66, ht + .05 * n1))
    # saddle and bars: a dark back whose lower edge runs down in tapering bars, broken up by noise
    s = np.where(x < 0, x * 1.0, x * .92) + .30 * (t - .6) * S(-.6, .8, x) - .24 * (1 - t) * S(0, -1, x); wob = .17 * noise(A, .60, 71, 2) + .045 * n2 + .02 * n3; ph = (s + wob) / np.interp(x, [-4.8, -2, 0, 2.4], [.30, .40, .44, .36]); bar = np.cos(2 * np.pi * ph); reach = .41 + .24 * noise(np.c_[np.round(ph) * 3.7, 0 * x, 0 * x], 1., 72, 1) + .10 * S(.8, -1, x)
    w = np.clip((t - reach) / (.92 - reach), 0, 1); m = S(-.34, .34, bar - 1 + 1.75 * w ** .8 + .26 * n3 + .20 * n2) * S(3.15, 2.5, x) * S(.0, .16, t - reach + .06 * n2); m = np.maximum(m, S(.84, .96, t + .05 * n2) * S(3.2, 2.7, x)); m *= 1 - .75 * limb * S(2.0, 1.6, z)
    C = mix(C, mix(P['cocoa'] * one, P['night'], .75 * S(.62, .98, t + .10 * n2)), (.80 - .16 * S(-.1, .5, n1 + .5 * n2)) * m); edge = S(.0, .10, m) * S(.75, .2, m); C = mix(C, P['pale'], .22 * edge * S(.4, .6, t))
    C = mix(C, P['pale'], .15 * S(.80, .95, rnd) * S(.35, .85, c['bd'] + .25 * n3) * S(.35, .6, ht) * (1 - .65 * m)); C = mix(C, P['dark'], .40 * S(.11, .05, rnd) * S(.25, .5, ht)); C = mix(C, P['night'], .8 * S(-4.35, -4.7, x + .06 * n1))
    # legs: two or three soft bars, then stone-dark feet
    legs = limb * S(1.45, 1.05, z); zl = z + .10 * n1 + .06 * n2 + .04 * n3; lb = S(.25, .75, np.cos(2 * np.pi * (z + .16 * (x - np.where(x > .9, 1.7, .1)) + .05 * n2) / .30)) * S(1.35, 1.1, z) * S(.45, .65, z); C = mix(C, P['cocoa'], .50 * legs * lb * S(-.2, .5, NA[:, 1] + .3 * n2))
    ink = legs * S(.62, .22, zl); C = mix(C, mix(P['char'] * one, P['char2'], .55 * S(-.5, .7, n2 + .3 * n3)), .84 * ink); C = mix(C, P['pale'], .13 * ink * S(.35, .9, rnd + .4 * n3) * S(.2, .8, NA[:, 0])); C = mix(C, P['dark'], .38 * ink * S(.25, .03, z))
    # head: fawn face, cream throat and cheek, dark line from bill through the eye to the nape
    fc = np.minimum.reduce([G[k] for k in SKULLISH]); hd = S(.06, .0, fc) * S(880, 720, u + 40 * n2); Hc = mix(P['fawn'] * one, P['clay'], .65 * S(120, 260, v + 40 * n2)); lowr = S(120, 30, v - .10 * (u - 300) + 26 * n2); Hc = mix(Hc, P['cream'], .85 * lowr)
    ey = np.interp(u, [100, 300, EYE[0], 740, 900], [60, 190, EYE[1] - 6, 250, 190]); st = S(1, .45, np.abs(v - ey + 14 * n2) / np.interp(u, [100, 400, 560, 900], [22, 34, 52, 60])); Hc = mix(Hc, P['cocoa'], .80 * st); Hc = mix(Hc, P['dark'], .40 * S(.12, .05, rnd) * S(150, 260, u)); C = mix(C, Hc, hd)
    k, q = Z['cr'], Z['ct'] + .012 * n2 + .008 * n3; B = mix(P['blue'] * one, P['mist'], .45 * S(-.1, .5, n2 + .5 * n3) + .20 * S(.8, .95, rnd)); B = mix(B, P['deep'], .85 * S(.0, .8, NA[:, 2] + .3 * n2) * S(.2, .4, q)); band = S(.45, .8, np.cos(2 * np.pi * (q - .30) / .175)) * S(.30, .40, q); B = mix(B, P['deep'], .72 * band)
    B = mix(B, P['cream'], .80 * S(.030, .012, np.abs(q - .845))); B = mix(B, P['deep'], .9 * S(.865, .885, q)); C = mix(C, B, k * S(.16, .36, q)); C = mix(C, P['blue'], .35 * S(.05, .0, G['crest']) * (1 - k) * S(100, 200, u))
    r = np.hypot((u - EYE[0]) / 1.2, v - EYE[1]) * 1e-3 / ER; e = y > .05; C = mix(C, P['dark'], .85 * e * S(2.1, 1.35, r + .25 * n2)); cr = np.hypot((u - EYE[0]) / 1.5, v - EYE[1] + 46) * 1e-3 / ER; C = mix(C, P['cream'], .55 * e * S(1.9, 1.55, cr + .2 * n2) * S(1.45, 1.8, r) * (v < EYE[1])); C = mix(C, P['mist'], .30 * e * S(1.50, 1.20, r + .16 * n3) * S(.98, 1.06, r))
    C = mix(C, P['dark'], .7 * S(40, 24, np.hypot((u - NOS[0]) * .85 + (v - NOS[1]) * .5, ((v - NOS[1]) * .85 - (u - NOS[0]) * .5) / 1.5) + 3 * n2) * (fc < .02))
    k = Z['bill']; Bk = mix(P['beak'] * one, P['beak2'], .7 * S(-.3, .6, noise(np.c_[A[:, 0], A[:, 1] * 2, A[:, 2] * .3], .03, 48, 2)) * S(30, -40, v)); C = mix(C, Bk, k)
    C, wash = finish(V, F, C, c, k, .15, 1.7); line = c['line']; M = mix(mix(P['mouth'] * one, P['throat'], S(200, 420, u)), P['dark'], .85 * S(140, 90, u)); C = mix(C, M, line); C = mix(C, P['throat'] * .35, S(.003, -.004, G['nostril']) * (u < 260))
    rough = .68 + .05 * n2 - .10 * S(.5, 1, c['bd']) + .10 * wash - .22 * k - .06 * Z['cr']; return np.c_[np.clip(C, 0, 1), np.clip(rough * (1 - line) + .26 * line, .2, .95)]


if __name__ == '__main__':
    D = sys.argv[1]; s, g, c = np.load(f'{D}/skin.npz'), np.load(f'{D}/groups.npz'), dict(np.load(f'{D}/cells.npz')); d = dict(s); d['C'] = skin(s['V'].astype(float), s['F'], dict(zip(g['names'], g['G'].T)), c).astype('f4'); np.savez(f'{D}/skin.npz', **d)
    paint_parts(D, PAL, ER, ((168, 112, 48), (84, 50, 24), (206, 158, 88)), pupil=(.50, .42))
