"""Colour by body region, computed from the shape, so it re-applies itself after any shape change.
Slate-blue back, dove-grey flank, warm cream below. The clustered dark and pale speckles follow the pigment traces in young Diplodocus scales (Gallagher and others 2025: more than one kind of pigment body, in patches); the colours themselves are a guess.
python paint.py BUILDDIR  -> writes colour + roughness ('C') into every piece in that folder."""
import sys, numpy as np
from skin import noise, smoothstep as S
from bits import mix
from quad import finish, fold_y, lin, paint_parts
from body import SP
from head import EYE, ER, NOS, SKULLISH, skull_uv

PAL = dict(cream=lin(226, 208, 176), rose=lin(196, 170, 148), dove=lin(152, 146, 138), slate=lin(116, 118, 118), night=lin(78, 80, 84), dark=lin(46, 45, 46), pale=lin(208, 202, 188), char=lin(66, 64, 64), char2=lin(116, 112, 106),
           horn=lin(200, 186, 156), hornbase=lin(70, 66, 64), hoof=lin(84, 76, 66), hoof2=lin(170, 156, 130), mouth=lin(126, 82, 78), throat=lin(60, 34, 36), tongue=lin(146, 94, 92), tooth=lin(206, 190, 150))


def skin(V, F, G, c):
    W, N = c['base'].astype(float), c['N'].astype(float); P, one = PAL, np.ones((len(V), 1)); A, NA = fold_y(W, N); x, y, z = A.T; u, v = skull_uv(A); Z = {k[2:]: c[k].astype(float) for k in c if k.startswith('z_')}; rnd = c['rnd']
    n1, n2, n3 = noise(W, 1.0, 61, 3), noise(W, .32, 62, 3), noise(W, .085, 63, 2); low = lambda k: np.minimum.reduce([G[n] for n in G if n.startswith(k)])
    top, bot = (np.interp(x, SP[::-1, 0], SP[::-1, k]) for k in (1, 2)); t = np.clip((z - bot) / (top - bot), 0, 1.1); limb = S(.20, -.06, np.minimum.reduce([G['hind'], G['fore'], low('htoe'), low('fin')]))
    ht = np.maximum(t, limb * (.34 + .16 * S(-.2, .5, NA[:, 1]))) + .09 * n1 + .07 * n2 + .04 * n3; hh = ht + .09 * S(0, .5, noise(W, .19, 73, 2)) - .09 * S(0, .5, noise(W, .24, 74, 2))
    C = mix(P['cream'] * one, P['rose'], .8 * S(.14, .30, hh)); C = mix(C, P['dove'], .92 * S(.24, .42, hh)); C = mix(C, P['slate'], .92 * S(.44, .68, hh + .06 * n1)); C = mix(C, P['night'], .85 * S(.70, .95, hh + .07 * n2))
    # dappling: soft dark cloud shapes over the upper flank, tall ones on the neck
    s = np.where(x > 3, (x - 3) * .85, x); cl = noise(np.c_[s, A[:, 1], z * np.where(x > 3.2, .55, .8)], .42, 75, 2) + .30 * n2 + .12 * n3; C = mix(C, P['night'], .66 * S(.10, .32, cl) * S(.38, .58, ht) * (1 - .6 * limb)); C = mix(C, P['pale'], .34 * S(-.16, -.40, cl) * S(.36, .52, ht) * S(1.0, .75, ht))
    # speckles, scale by scale, gathered in patches
    pt = noise(W, .55, 67, 2) + .3 * n2; C = mix(C, P['pale'], (.18 + .30 * S(-.1, .4, n3)) * S(.80, .92, rnd) * S(.45, .85, c['bd'] + .25 * n3) * S(.02, .32, pt) * S(.40, .56, ht)); C = mix(C, P['dark'], .62 * S(.17, .09, rnd) * S(.06, -.26, pt) * S(.22, .40, ht))
    tail = S(-5.5, -9.5, x); C = mix(C, P['slate'], .5 * tail * S(.2, .5, ht)); ring = S(-.2, .8, np.sin(2 * np.pi * (-(np.abs(x) ** 1.12) / 1.25 + .7 * n1 + .15 * n2)) + .4 * n3) * S(-6.5, -9, x); C = mix(C, P['dark'], .66 * ring * S(.15, .6, t + .15 * n2)); C = mix(C, P['pale'], .26 * (1 - ring) * S(-8, -10, x)); C = mix(C, P['dark'], .85 * S(-13.6, -14.3, x + .2 * n1))
    # legs darken to stone-grey feet
    legs = limb * S(1.9, 1.35, z); zl = z + .2 * n1 + .11 * n2 + .06 * n3; ink = legs * S(1.15, .45, zl); C = mix(C, P['slate'], .55 * legs * S(1.6, 1.0, zl) * S(.05, .3, ht)); C = mix(C, mix(P['char'] * one, P['char2'], .55 * S(-.5, .7, n2 + .3 * n3)), .82 * ink)
    C = mix(C, P['pale'], .13 * ink * S(.35, .9, rnd + .4 * n3) * S(.2, .8, NA[:, 0])); C = mix(C, P['dark'], .40 * ink * S(.40, .05, z)); C = mix(C, P['rose'], .10 * S(.4, .1, z) * S(.35, .7, rnd))
    # head: slate crown and mask, pale lips and jaw, a cream crescent under the eye
    fc = np.minimum.reduce([G[k] for k in SKULLISH]); hd = S(.06, .0, fc) * S(720, 560, u + 40 * n2); Hc = mix(P['slate'] * one, P['night'], .75 * S(-.2, .4, n2 + .5 * n3 + .004 * (v - 120))); lowr = S(64, 6, v - .08 * (u - 200) + 16 * n2)
    Hc = mix(Hc, P['cream'], .84 * lowr); Hc = mix(Hc, P['rose'], .60 * S(105, 20, u + 14 * n2) * (1 - .5 * lowr)); Hc = mix(Hc, P['pale'], .24 * S(.76, .90, rnd) * S(.4, .85, c['bd']) * S(120, 240, u) * (1 - lowr)); Hc = mix(Hc, P['dark'], .45 * S(.16, .08, rnd) * lowr * S(60, 160, u)); C = mix(C, Hc, hd)
    r = np.hypot((u - EYE[0]) / 1.2, v - EYE[1]) * 1e-3 / ER; e = y > .06; C = mix(C, P['dark'], .82 * e * S(2.3, 1.4, r + .25 * n2)); cr = np.hypot((u - EYE[0]) / 1.5, v - EYE[1] + 36) * 1e-3 / ER; C = mix(C, P['cream'], .55 * e * S(2.1, 1.75, cr + .2 * n2) * S(1.45, 1.8, r) * (v < EYE[1])); C = mix(C, P['pale'], .24 * e * S(1.50, 1.20, r + .16 * n3) * S(.98, 1.06, r))
    C = mix(C, P['dark'], .75 * S(36, 20, np.hypot((u - NOS[0]) / 1.4, v - NOS[1]) + 3 * n2) * (fc < .02)); C = mix(C, P['char'], .5 * S(8, -4, np.abs(v - np.interp(u, [0, 200, 400], [0, 8, 30]))) * hd * S(330, 280, u))
    su, k = Z['su'], Z['spine']; Sp = mix(P['hornbase'] * one, P['horn'], S(.05, .13, su + .01 * n3)); C = mix(C, Sp * (1 + .25 * noise(np.c_[A[:, 0], A[:, 1], A[:, 2] * .2], .014, 47, 2))[:, None], k); C = mix(C, P['night'], .5 * S(.05, .0, G['spine']) * (1 - k))
    C, wash = finish(V, F, C, c, k, .15, 1.7); line = c['line']; M = mix(P['mouth'] * one, P['throat'], S(150, 340, u)); C = mix(C, M, line); C = mix(C, P['throat'] * .35, S(.003, -.004, G['nostril']) * (u < 180))
    rough = .68 + .05 * n2 - .10 * S(.5, 1, c['bd']) + .10 * wash - .22 * k; return np.c_[np.clip(C, 0, 1), np.clip(rough * (1 - line) + .26 * line, .2, .95)]


if __name__ == '__main__':
    D = sys.argv[1]; s, g, c = np.load(f'{D}/skin.npz'), np.load(f'{D}/groups.npz'), dict(np.load(f'{D}/cells.npz')); d = dict(s); d['C'] = skin(s['V'].astype(float), s['F'], dict(zip(g['names'], g['G'].T)), c).astype('f4'); np.savez(f'{D}/skin.npz', **d)
    paint_parts(D, PAL, ER, ((150, 104, 54), (74, 44, 24), (196, 150, 90)), pupil=(.42, .36))
