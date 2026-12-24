"""Colour by body region, computed from the shape. Real colours are unknown: the logic is that of big ground-hunting birds (storks, ground hornbills): a soft dark mantle over a pale neck and belly, bare blue-grey skin on the face, and the crest and cheek given the one strong colour.
python paint.py BUILDDIR  -> writes colour + roughness ('C') into every piece in that folder."""
import sys, numpy as np
from skin import noise, smoothstep as S
from bits import mix as _mix
from quad import finish, fold_y, lin, paint_parts
from head import CREST, EYE, ER, skull_uv
from sculpt import spot

mix = lambda a, b, t: _mix(a, b, np.broadcast_to(np.asarray(t, float), len(a)))
PAL = dict(cream=lin(228, 218, 196), buff=lin(196, 172, 134), ash=lin(150, 138, 122), umber=lin(94, 74, 58), soot=lin(52, 44, 40), dark=lin(26, 23, 23), horn=lin(206, 186, 142), hornd=lin(104, 90, 76), slate=lin(82, 100, 110), blue=lin(46, 92, 116), deep=lin(24, 48, 66), ochre=lin(214, 148, 52), web=lin(134, 102, 76), russet=lin(128, 78, 50),
           hoof=lin(44, 38, 34), hoof2=lin(96, 84, 70), tooth=lin(226, 214, 184), mouth=lin(170, 108, 94), throat=lin(66, 34, 34), tongue=lin(172, 110, 100))


def skin(V, F, G, c):
    W, N = c['base'].astype(float), c['N'].astype(float); P, one = PAL, np.ones((len(V), 1)); A, NA = fold_y(W, N); x, y, z = A.T; u, v = skull_uv(A); Z = {k[2:]: c[k].astype(float) for k in c if k.startswith('z_')}; rnd, bd = c['rnd'], c['bd'].astype(float); ft, fr, fid = c['ft'].astype(float), c['fr'].astype(float), c['fid']; fur = Z['fur']; t, up, _ = spot(A)
    n1, n2, n3 = noise(W, .45, 61, 3), noise(W, .15, 62, 3), noise(W, .05, 63, 2); q = up / np.interp(t, [0, .4, 1.4, 1.9, 2.6, 4.6], [.08, .20, .28, .22, .15, .11]); lt = (fr - .5) * (fid >= 0)      # -1 under .. 1 on top of the back or neck
    h = q + .28 * n1 + .22 * n2 + .55 * lt; body = mix(P['cream'] * one, P['buff'], .6 * S(-1.0, -.4, h)); body = mix(body, P['ash'], .8 * S(-.55, -.05, h)); body = mix(body, P['umber'], .92 * S(-.20, .32, h)); body = mix(body, P['soot'], .75 * S(.35, .95, h)); body = mix(body, P['cream'], .55 * S(.36, .5, fr) * S(.62, .5, fr) * S(.1, .4, q) * S(.0, .4, n2) * (fid >= 0))      # a dark mantle, a few pale locks in it, over a pale belly
    neck = mix(P['cream'] * one, P['buff'], .75 * S(-.5, .5, h)); neck = mix(neck, P['umber'], .85 * S(.42, .85, q + .25 * n2 + .5 * lt)); neck = mix(neck, P['ash'], .35 * S(-.3, -.9, q + .3 * n2)); C = mix(body, neck, S(1.65, 2.55, t + .25 * n1 - .35 * q + .5 * lt))      # pale neck with a dark line down the back of it
    limb = np.maximum(Z['leg'], Z['arm']); C = mix(C, mix(P['umber'] * one, P['soot'], S(-.4, .5, n2)), .75 * limb * S(2.2, 1.75, z + .15 * n1) * fur); C = mix(C, mix(P['ochre'] * one, P['buff'], .35), .55 * S(4.05, 4.45, t + .15 * n2) * S(.75, .1, q) * fur)      # a warm collar under the head
    C = C * (1 + .34 * lt)[:, None]; pale = S(1.8, 2.8, t); C = mix(C, C * .58, (.62 - .30 * pale) * fur * S(.42, .05, ft)); C = mix(C, np.clip(C * 1.40, 0, 1), .30 * fur * S(.60, 1., ft))      # locks: dark roots, light tips
    Cb = mix(P['web'] * one, P['umber'], .8 * S(-.3, .4, n2 + .5 * n3)); Cb = mix(Cb, P['soot'], .7 * S(.85, .15, z + .25 * n1)); Cb = mix(Cb, P['buff'], .30 * S(.1, .5, n3) * S(.2, .9, z)); C = mix(C, Cb, Z['bare'])
    # head: bare blue-grey skin, an ochre cheek, a horn-coloured beak darkening to its tip, a strong blue crest
    hd, cr, beak, r = Z['hd'], Z['cr'], Z['beak'], Z['r']; Hf = mix(P['slate'] * one, P['blue'], S(-.4, .5, n2)); Hf = mix(Hf, P['deep'], .6 * S(110, 210, v + 50 * n2)); Hf = mix(Hf, P['ochre'], .90 * S(60, -10, v - .10 * (u - 1700) + 60 * n2) * S(1560, 1650, u + 60 * n3)); C = mix(C, Hf, hd * (1 - fur))
    hu = u + 120 * n2; B = mix(P['horn'] * one, P['buff'], .6 * S(700, 1350, hu)); B = mix(B, P['hornd'], .85 * S(760, 120, hu)); B = mix(B, P['dark'], .70 * S(260, 10, hu)); B = mix(B, P['hornd'], .60 * S(.35, .85, NA[:, 2]) * (v > 20)); B = mix(B, B * .66, .65 * S(.1, .5, noise(A * [.15, 1, 1], .022, 71, 2))); B = mix(B, P['slate'], .55 * S(1180, 1500, hu) * S(30, 90, v)); C = mix(C, B, beak)
    k = np.clip((v - np.interp(u, CREST[:, 0], CREST[:, 1]) + 80) / 190, 0, 1); Cr = mix(P['blue'] * one, P['deep'], S(.45, .95, k + .30 * n2)); Cr = mix(Cr, P['ochre'], .55 * S(.30, .02, k + .3 * n2) * S(1960, 1700, u)); Cr = mix(Cr, Cr * 1.6, .35 * S(.2, .5, n3)); C = mix(C, Cr, cr)
    C = mix(C, P['dark'], .85 * hd * S(1.75, 1.25, r + .12 * n3) * (y > .03)); C, wash = finish(V, F, C, c, beak, .10 + .9 * fur * S(1.8, 2.8, t), .9); line = c['line']; M = mix(P['mouth'] * one, P['throat'], S(1000, 1620, u)); C = mix(C, M, line); C = mix(C, P['throat'] * .35, S(.0020, -.0025, G['nostril']) * hd)
    rough = .60 + .24 * fur - .16 * beak + .05 * n2 + .08 * wash; return np.c_[np.clip(C, 0, 1), np.clip(rough * (1 - line) + .32 * line, .2, .95)]


def sheet(U, V=None):
    """The thin parts. U: which (0 wing finger, 1 inner sheet, 2 front sheet), along, down or round, face."""
    k, a, b, f = U.T; P, one = PAL, np.ones((len(U), 1)); w = np.where(k == 0, 2.6, .7); an = 2 * np.pi * b; co = np.cos(an); q = np.where((k == 0)[:, None], np.c_[a * 2.6, co * .12, np.sin(an) * .12 + 5], np.c_[a * .7, b * .5, k * 7 + 0 * f]); n1, n2, n3 = noise(q, .30, 81, 3), noise(q, .07, 82, 3), noise(q * [.25, 1, 1], .02, 83, 2)
    F_ = mix(P['web'] * one, P['umber'], S(-.5, .4, n1 + .4 * n2)); F_ = mix(F_, P['russet'], .40 * S(.0, .5, n1)); F_ = mix(F_, P['soot'], .80 * S(-.35, -.75, co + .15 * n2)); F_ = mix(F_, P['soot'], .65 * S(.62, .95, a + .15 * n1)); F_ = mix(F_, F_ * .55, .7 * S(.2, -.5, np.cos(3 * np.pi * (co + 1))) * S(-.4, 0, co)); F_ = mix(F_, P['buff'], .35 * S(.80, .97, co) * S(.9, .6, a))      # dark along the bone, folds of tan skin behind it
    M = mix(P['web'] * one, P['buff'], .55 * S(-.3, .5, n1 + .4 * n2)); M = mix(M, P['umber'], .70 * S(.25, .0, b + .1 * n2) * (k == 2)); M = mix(M, P['umber'], .65 * S(.86, .98, b + .02 * n2)); fib = noise(np.c_[a * 2.2 + b * .9, b * .35, k * 5], .05, 84, 2); M = M * (1 + .30 * fib)[:, None];      # fibres
    fz = np.clip(np.maximum(S(.42, .10, b + .30 * n2 + .22 * fib), S(.80, .97, a + .15 * n2 + .12 * fib) * S(.95, .55, b)) * (k == 1) + S(.30, .05, b + .3 * n2 + .22 * fib) * (k == 2), 0, 1); Fz = mix(P['cream'] * one, P['ash'], S(-.5, .4, n2 + fib)) * (1 + .35 * fib)[:, None] * .80; M = mix(M, Fz, .92 * fz)      # the body's short fuzz thins out onto the skin, with no hard edge
    C = mix(M, F_, k == 0) * (1 + .20 * n3)[:, None]; return np.c_[np.clip(C, 0, 1), np.full(len(U), .62)]


if __name__ == '__main__':
    D = sys.argv[1]; s, g, c = np.load(f'{D}/skin.npz'), np.load(f'{D}/groups.npz'), dict(np.load(f'{D}/cells.npz')); d = dict(s); d['C'] = skin(s['V'].astype(float), s['F'], dict(zip(g['names'], g['G'].T)), c).astype('f4'); np.savez(f'{D}/skin.npz', **d)
    paint_parts(D, PAL, ER, ((226, 172, 58), (150, 84, 26), (246, 214, 120)), pupil=(.40, .40)); d = dict(np.load(f'{D}/vane.npz')); d['C'] = sheet(d['U'].astype(float)).astype('f4'); np.savez(f'{D}/vane.npz', **d)
