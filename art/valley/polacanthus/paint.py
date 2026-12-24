"""Colour by body region, computed from the shape, so it re-applies itself after any shape change.
python paint.py BUILDDIR  -> writes colour + roughness ('C') into every piece in that folder."""
import sys, numpy as np
from skin import noise, smoothstep as S
from bits import mix
from quad import finish, fold_y, lin, paint_parts
from body import ALL, K, SP
from head import EYE, ER, NOS, SKULLISH, skull_uv

PAL = dict(cream=lin(204, 192, 162), tan=lin(158, 144, 116), clay=lin(122, 108, 86), peat=lin(86, 78, 64), dark=lin(46, 44, 40), pale=lin(182, 174, 152), rust=lin(146, 88, 54), bone=lin(168, 160, 138), bone2=lin(116, 110, 96), seam=lin(58, 54, 46),
           horn=lin(204, 192, 158), hornbase=lin(98, 86, 68), horntip=lin(56, 50, 44), beak=lin(62, 58, 52), beak2=lin(118, 110, 94), foot=lin(74, 70, 62), foot2=lin(120, 114, 100), hoof=lin(82, 74, 62), hoof2=lin(162, 150, 124), mouth=lin(122, 76, 68), throat=lin(62, 32, 32), tongue=lin(142, 88, 82))


def skin(V, F, G, c):
    W, N = c['base'].astype(float), c['N'].astype(float); P, one = PAL, np.ones((len(V), 1)); A, NA = fold_y(W, N); x, y, z = (A / K).T; u, v = skull_uv(A); Z = {k[2:]: c[k].astype(float) for k in c if k.startswith('z_')}
    n1, n2, n3 = noise(W, .45, 61, 3), noise(W, .14, 62, 3), noise(W, .040, 63, 2); low = lambda k: np.minimum.reduce([G[n] for n in G if n.startswith(k)])
    top, bot = (np.interp(x, SP[::-1, 0], SP[::-1, k]) for k in (1, 2)); t = np.clip((z - bot) / (top - bot), 0, 1.1); limb = S(.08, -.025, np.minimum.reduce([G['hind'], G['fore'], low('htoe'), low('fin')]))
    # trunk: pale belly, tan flank, peat-brown back
    ht = np.maximum(t, limb * (.30 + .20 * S(-.2, .5, NA[:, 1]) + .25 * S(.45, .9, z))) + .10 * n1 + .07 * n2 + .04 * n3; hh = ht + .08 * S(0, .5, noise(W, .08, 73, 2)) - .08 * S(0, .5, noise(W, .11, 74, 2))
    C = mix(P['cream'] * one, P['tan'], S(.12, .32, hh)); C = mix(C, P['clay'], .85 * S(.32, .58, hh)); C = mix(C, P['peat'], .92 * S(.54, .82, hh + .08 * n1))
    # broken dark patches that run down the flank from the back, with a pale edge
    bl = noise(W * [1, 1, .55], .24, 64, 2) + .30 * n2 + .16 * n3; on = S(.30, .48, ht) * (1 - .55 * limb); C = mix(C, P['pale'], .34 * on * S(-.02, .10, bl) * S(.24, .14, bl) * S(.95, .75, ht)); C = mix(C, P['dark'], .80 * on * S(.16, .32, bl))
    ring = S(.0, .6, np.sin(2 * np.pi * (x / .27 + .5 * n1 + .25 * n2)) + .4 * n3) * S(-.7, -1.4, x); C = mix(C, P['dark'], .58 * ring * S(.30, .55, t + .1 * n2))
    C = mix(C, P['dark'], .45 * S(.34, .52, noise(W, .032, 66)) * S(0, .4, noise(W, .30, 67)) * S(.3, .45, ht)); C = mix(C, P['pale'], .24 * S(.65, .95, c['rnd'] + .3 * n3) * S(.35, .5, ht))
    # legs darken to grey feet
    legs = limb * S(.62, .44, z); zl = z + .07 * n1 + .04 * n2 + .025 * n3; ink = legs * S(.36, .15, zl); C = mix(C, P['peat'], .45 * legs * S(.50, .32, zl)); C = mix(C, mix(P['foot'] * one, P['foot2'], .70 * S(-.3, .5, n2 + .5 * n3)), .86 * ink); C = mix(C, P['pale'], .26 * ink * S(.35, .9, c['rnd'] + .4 * n3) * S(.2, .8, NA[:, 0])); C = mix(C, P['dark'], .40 * ink * S(.13, .02, z))
    # hip shield: the back's own colour and patches run straight across it; only the seams are darker and the lumps a little paler
    sh = Z['tile']; B = mix(C, P['clay'], .26 * sh); B = mix(P['seam'] * one, B, .35 + .65 * S(.05, .45, np.maximum(c['bd'], Z['boss']))); B = mix(B, P['bone'], .30 * S(.35, .9, Z['boss'])); C = mix(C, B, sh)
    # head: darker roof, pale cheek with a rust wash, dark round the eye
    fc = np.minimum.reduce([G[k] for k in SKULLISH]); hd = S(.035, .0, fc) * S(560, 440, u + 25 * n2); Hc = mix(P['clay'] * one, P['peat'], S(-.3, .4, n2 + .5 * n3)); lowr = S(70, 10, v + 16 * n2 - .02 * (u - 200)); Hc = mix(Hc, P['tan'], .72 * lowr); Hc = mix(Hc, P['cream'], .70 * S(.1, -.7, NA[:, 2]) * S(80, 140, u))
    Hc = mix(Hc, P['rust'], .62 * np.exp(-((v - 34 - 10 * n2) / 24) ** 2) * S(120, 220, u) * S(430, 350, u) * S(-.5, .2, n2 + n3)); Ro = mix(P['peat'] * one, P['bone2'], .8 * S(.2, .8, c['rnd'] + .3 * n2)); Ro = mix(P['seam'] * one, Ro, S(.05, .4, c['bd'])); Hc = mix(Hc, Ro, .85 * Z['roof']); C = mix(C, Hc, hd)
    r = np.hypot((u - EYE[0]) / 1.2, v - EYE[1]) * 1e-3 / ER; e = y > .03; C = mix(C, P['dark'], .85 * e * S(2.2, 1.4, r + .25 * n2)); C = mix(C, P['pale'], .30 * e * S(1.50, 1.20, r + .16 * n3) * S(.98, 1.06, r)); C = mix(C, P['dark'], .80 * S(24, 14, np.hypot((u - NOS[0]) / 1.4, v - NOS[1]) + 2 * n2) * (fc < .02))
    Be = mix(P['beak'] * one, P['beak2'], .45 * S(-.4, .7, noise(A * [1, 1, .25], .010, 55, 2) + .2 * n2)); C = mix(C, Be, Z['beak'])
    # spikes and plates: horn over bone, dark where they leave the skin and at the worn tip
    up = Z['up']; k = Z['kind']; tall = np.interp(ALL[Z['who'].astype(int), 2], [.03, .16], [0, 1]); So = mix(P['hornbase'] * one, P['horn'], S(.06, .42, up + .06 * n2 + .04 * n3) * (.55 + .45 * tall)); So = mix(So, P['horntip'], .80 * S(.74, .98, up + .03 * n2) * tall); So = So * (1 + .24 * c['streak'])[:, None]; So = np.where((k == 2)[:, None], mix(P['hornbase'] * one, P['bone'], S(-.75, .25, n2 + n3)), So)      # low scutes: plain weathered bone
    C = mix(C, So, Z['spike']); C = mix(C, P['dark'], .45 * S(.030, .0, G['spike']) * (1 - Z['spike']))
    ho = mix(P['hornbase'] * one, P['horn'], S(.05, .02, np.minimum(G['skull'], G['cheek']) * -1 + .06)); C = mix(C, ho, Z['horn'] * .9)
    hard = np.maximum.reduce([Z['spike'], Z['beak'], Z['horn']]); C, wash = finish(V, F, C, c, np.maximum(hard, .2 * sh), .3 * sh, .7); line = c['line']; M = mix(mix(P['mouth'] * one, P['throat'], S(150, 300, u)), P['horntip'] * .5, .9 * S(130, 80, u))
    C = mix(C, M, line); C = mix(C, P['throat'] * .35, S(.002, -.003, G['nostril']) * (u < 120))
    rough = .70 + .05 * n2 - .10 * S(.5, 1, c['bd']) + .10 * wash - .20 * hard; return np.c_[np.clip(C, 0, 1), np.clip(rough * (1 - line) + .26 * line, .2, .95)]


if __name__ == '__main__':
    D = sys.argv[1]; s, g, c = np.load(f'{D}/skin.npz'), np.load(f'{D}/groups.npz'), dict(np.load(f'{D}/cells.npz')); d = dict(s); d['C'] = skin(s['V'].astype(float), s['F'], dict(zip(g['names'], g['G'].T)), c).astype('f4'); np.savez(f'{D}/skin.npz', **d)
    paint_parts(D, PAL, ER, ((186, 128, 58), (96, 58, 28), (226, 188, 110)))
