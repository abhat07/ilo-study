"""Colour by body region, computed from the shape, so it re-applies itself after any shape change.
Dark olive-grey back, broken near-black bars over dull straw on the flanks and tail, cream belly, a paler mottled bulb. No colour is known for this animal: this is a guess after living crocodiles and gharials, kept greyer than either Nile or saltwater ones.
python paint.py BUILDDIR  -> writes colour + roughness ('C') into every piece in that folder."""
import sys, numpy as np
from skin import noise, smoothstep as S
from bits import mix
from quad import finish, fold_y, lin, paint_parts
from body import K
from head import EYE, ER, NOS, SKULLISH, skull_uv

PAL = dict(cream=lin(206, 198, 170), straw=lin(164, 152, 118), olive=lin(116, 111, 88), moss=lin(84, 83, 70), slate=lin(60, 61, 55), dark=lin(36, 37, 35), pale=lin(178, 170, 142), bone=lin(140, 134, 114), hoof=lin(48, 46, 42), hoof2=lin(122, 114, 98), tooth=lin(216, 206, 176), mouth=lin(168, 128, 112), throat=lin(120, 82, 74), tongue=lin(170, 126, 110))


def skin(V, F, G, c):
    W, N = c['base'].astype(float), c['N'].astype(float); P, one = PAL, np.ones((len(V), 1)); A, NA = fold_y(W, N); x, y, z = (A / K).T; u, v = (q / K for q in skull_uv(A)); Z = {k[2:]: c[k].astype(float) for k in c if k.startswith('z_')}; rnd, t = c['rnd'], Z['t']; Q = W / K
    n1, n2, n3 = noise(Q, .70, 61, 3), noise(Q, .22, 62, 3), noise(Q, .060, 63, 2); limb = np.maximum(Z['leg'], Z['arm']); lt = .50 + .26 * NA[:, 2] + .16 * S(-.2, .6, NA[:, 1]); h = t * (1 - limb) + limb * lt + .05 * n1 + .05 * n2 + .025 * n3 + .04 * (rnd - .5) * (1 - Z['plate']) * (1 - Z['tile'])
    C = mix(P['cream'] * one, P['straw'], .85 * S(.12, .32, h)); C = mix(C, P['olive'], .88 * S(.30, .52, h)); C = mix(C, P['moss'], .90 * S(.50, .74, h)); C = mix(C, P['slate'], .85 * S(.72, .98, h))
    # broken bars: wide on the trunk, narrower and firmer down the tail
    ph = np.interp(x, [-4.95, -1, 3.3], [11.5, 2.4, -4.2]) + .30 * n1 + .16 * n2; bar = S(.05, .75, np.cos(2 * np.pi * ph) + .45 * n3 + .35 * n2); tail = S(-.6, -1.3, x); on = S(.24, .44, h) * (1 - .6 * limb) * S(3.2, 2.8, x); C = mix(C, P['dark'], (.56 + .18 * tail) * bar * on * (1 - .45 * Z['plate'])); C = mix(C, P['pale'], .24 * (1 - bar) * on * S(.92, .7, h))
    bl = noise(Q * [1, .8, 1], .13, 71, 2) + .3 * n3; C = mix(C, P['dark'], .50 * S(.14, .30, bl) * S(.24, .40, h) * (1 - .5 * Z['plate'])); C = mix(C, P['dark'], .30 * S(.16, .04, rnd) * S(.3, .5, h) * (1 - .8 * Z['tile'])); C = mix(C, P['pale'], .12 * S(.84, .97, rnd) * S(.25, .4, h) * (1 - Z['plate'])); lb = S(.0, .6, np.sin(2 * np.pi * z / .17 + 3 * n2 + 1.5 * n3)) * limb; C = mix(C, P['dark'], .40 * lb * S(.35, .6, lt)); C = mix(C, P['slate'], .55 * limb * S(.20, .05, z + .04 * n2) * S(-.4, .3, NA[:, 2]))
    # plates keep the back's own colour: one a shade lighter, one darker, the keels and lapping edges rubbed paler, dirt in the joints
    p = Z['plate']; C = C * (1 + .22 * p * (rnd - .5))[:, None]; f = Z['f']; C = mix(C, P['bone'], .20 * p * S(.55, .90, f + .12 * n3) * S(1., .96, f)); C = mix(C, P['dark'], .55 * p * np.maximum(S(.09, .0, f), S(.012, .002, Z['arc'])))
    cr = Z['crest']; C = mix(C, mix(P['slate'] * one, P['dark'], S(-.2, .6, n2 + bar - .5)), .62 * cr)
    # head: dark roof, straw cheek freckled with dark, cream jaw, the bulb paler and mottled with a dark tip
    fc = np.minimum.reduce([G[k] for k in SKULLISH]); hd = S(.05, .0, fc) * S(1760, 1500, u + 60 * n2); up = NA[:, 2]; q = v - np.interp(u, [0, 200, 500, 1000, 1300], [170, 190, 90, 80, 130]) + 34 * n2 + 14 * n3
    Hc = mix(P['cream'] * one, P['straw'], .8 * S(-150, -60, q)); Hc = mix(Hc, P['olive'], .85 * S(-70, 10, q)); Hc = mix(Hc, P['moss'], .9 * S(0, 70, q)); Hc = mix(Hc, P['slate'], .7 * S(60, 130, q) * S(1000, 1300, u))
    bulb = S(420, 230, u + 40 * n2); Hc = mix(Hc, mix(P['straw'] * one, P['olive'], S(-.1, .4, n2 + .6 * n3)), .62 * bulb * S(-60, 20, q)); Hc = mix(Hc, P['dark'], .50 * S(.10, .26, noise(Q, .075, 74, 2) + .3 * n3) * S(-190, -40, q) * (1 - .3 * bulb)); Hc = mix(Hc, P['dark'], .55 * S(70, 10, u + 22 * n2) * S(30, 90, v)); Hc = mix(Hc, P['pale'], .05 * S(.86, .97, rnd)); C = mix(C, Hc, hd)
    r = np.hypot((u - EYE[0] / K) / 1.2, v - EYE[1] / K) * 1e-3 * K / ER; e = S(.090, .125, y); C = mix(C, P['dark'], .70 * e * hd * S(1.9, 1.25, r + .22 * n2)); C = mix(C, P['pale'], .12 * e * hd * S(1.42, 1.24, r) * S(1.02, 1.12, r))
    C, wash = finish(V, F, C, c, 0 * x, .05, 1.); line = c['line']; M = mix(P['mouth'] * one, P['throat'], S(1000, 1350, u)); C = mix(C, M, line); C = mix(C, P['dark'] * .4, S(.003, -.004, G['nostril']) * (u < 260))
    rough = .66 + .05 * n2 - .06 * S(.5, 1, c['bd']) + .10 * wash; return np.c_[np.clip(C, 0, 1), np.clip(rough * (1 - line) + .30 * line, .2, .95)]


if __name__ == '__main__':
    D = sys.argv[1]; s, g, c = np.load(f'{D}/skin.npz'), np.load(f'{D}/groups.npz'), dict(np.load(f'{D}/cells.npz')); d = dict(s); d['C'] = skin(s['V'].astype(float), s['F'], dict(zip(g['names'], g['G'].T)), c).astype('f4'); np.savez(f'{D}/skin.npz', **d)
    paint_parts(D, PAL, ER, ((186, 160, 66), (112, 88, 34), (222, 204, 120)), pupil=(.10, .62))
