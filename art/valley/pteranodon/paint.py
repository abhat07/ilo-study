"""Colour by body region, computed from the shape. Real colours are unknown: sea-bird logic for a sea-going flier (dark above, pale below, dark wing tips), with the crest, a display organ far larger in males, given the one strong colour.
python paint.py BUILDDIR  -> writes colour + roughness ('C') into every piece in that folder."""
import sys, numpy as np
from skin import noise, smoothstep as S
from bits import mix as _mix
from quad import finish, fold_y, lin, paint_parts
from head import CREST, EYE, ER, NOS, skull_uv
from body import ARM

mix = lambda a, b, t: _mix(a, b, np.broadcast_to(np.asarray(t, float), len(a)))
PAL = dict(cream=lin(226, 218, 200), buff=lin(196, 178, 148), grey=lin(142, 134, 122), umber=lin(92, 78, 66), soot=lin(52, 46, 43), dark=lin(26, 23, 23), horn=lin(196, 172, 122), hornd=lin(112, 98, 82), rust=lin(168, 72, 34), ochre=lin(206, 132, 52), blood=lin(104, 38, 26),
           hoof=lin(44, 38, 34), hoof2=lin(96, 84, 70), tooth=lin(226, 214, 184), mouth=lin(168, 104, 92), throat=lin(66, 34, 34), tongue=lin(172, 110, 100), web=lin(120, 98, 78))


def skin(V, F, G, c):
    W, N = c['base'].astype(float), c['N'].astype(float); P, one = PAL, np.ones((len(V), 1)); A, NA = fold_y(W, N); x, y, z = A.T; u, v = skull_uv(A); Z = {k[2:]: c[k].astype(float) for k in c if k.startswith('z_')}; rnd, bd = c['rnd'], c['bd'].astype(float); ft, fr, fid = c['ft'].astype(float), c['fr'].astype(float), c['fid']; fur = Z['fur']
    n1, n2, n3 = noise(W, .30, 61, 3), noise(W, .09, 62, 3), noise(W, .03, 63, 2); mid = np.interp(x, [-.5, -.3, .1, .3, .43, .56, .68, .8, 1.], [1.02, 1.01, 1.0, 1.05, 1.085, 1.145, 1.215, 1.275, 1.31]); r_ = np.interp(x, [-.5, -.3, .1, .3, .43, .8], [.03, .08, .14, .09, .055, .045]); q = (z - mid) / r_ * .6 + .45 * NA[:, 2]
    h = q + .22 * n1 + .16 * n2; C = mix(P['cream'] * one, P['buff'], .45 * S(-.5, .0, h)); C = mix(C, P['grey'], .7 * S(-.12, .14, h)); C = mix(C, P['umber'], .92 * S(.08, .34, h)); C = mix(C, P['soot'], .62 * S(.35, .85, h + .3 * n2))      # a dark mantle over a pale belly
    nk = S(.34, .60, x); C = mix(C, mix(P['cream'] * one, P['buff'], .55 * S(-.1, .6, h)), .85 * nk); C = mix(C, P['umber'], .55 * nk * S(.62, .85, q + .1 * n2))      # pale neck with a thin dark line down the back of it
    C = C * (1 + .30 * (fr - .5) * (fid >= 0))[:, None]; C = mix(C, C * .55, .75 * fur * S(.42, .05, ft)); C = mix(C, np.clip(C * 1.45, 0, 1), .32 * fur * S(.65, 1., ft))      # locks: dark roots, light tips
    bare = np.maximum(Z['arm'] * S(.26, .40, y), Z['leg'] * S(-.36, -.44, x)); up = S(-.25, .25, NA[:, 2] + .2 * n2); Cb = mix(mix(P['buff'] * one, P['web'], .6), mix(P['umber'] * one, P['soot'], S(-.3, .5, n2)), up); Cb = mix(Cb, P['soot'], .7 * S(1.1, 1.36, y)); C = mix(C, Cb, bare)
    # head: bare skin round the eye, horn-coloured beak darkening to its tip, strong crest
    hd, cr, beak, r = Z['hd'], Z['cr'], Z['beak'], Z['r']; Hf = mix(P['buff'] * one, P['umber'], S(-10, 90, v + 26 * n2)); Hf = mix(Hf, P['rust'], .55 * S(70, 120, v + 14 * n2)); C = mix(C, Hf, hd * (1 - fur))
    hu = u + 60 * n2; B = mix(P['horn'] * one, P['ochre'], .55 * S(500, 850, hu)); B = mix(B, P['hornd'], .85 * S(330, 60, hu)); B = mix(B, P['dark'], .75 * S(120, 10, hu)); keel = S(.45, .85, NA[:, 2]) * (v > 20); B = mix(B, P['hornd'], .55 * keel); B = mix(B, B * .72, .6 * S(.1, .5, noise(A * [.15, 1, 1], .012, 71, 2))); C = mix(C, B, beak)
    k = np.clip((u - 1000) / 540, 0, 1); d = v - np.interp(u, CREST[:, 0], CREST[:, 1]); Cr = mix(P['rust'] * one, P['ochre'], S(.28, -.05, k + .25 * n2)); Cr = mix(Cr, P['blood'], .85 * S(.30, .75, k + .2 * n2)); Cr = mix(Cr, P['dark'], .85 * S(.80, .97, k + .06 * n2)); bandd = np.cos(k * 34 + 2.2 * n2); Cr = mix(Cr, P['dark'], .50 * S(.35, .8, bandd) * S(.12, .3, k) * S(.9, .7, k)); Cr = mix(Cr, P['cream'], .35 * S(-8, -26, d) * S(.6, .1, k)); C = mix(C, Cr, cr)
    C = mix(C, P['dark'], .85 * hd * S(1.75, 1.25, r + .12 * n3) * (y > .012)); C = mix(C, P['soot'], .55 * np.exp(-((v - 50 + .25 * (u - 940)) / 11) ** 2) * S(955, 930, u) * S(830, 890, u) * hd)
    C, wash = finish(V, F, C, c, 0 * x, .10, .5); line = c['line']; M = mix(P['mouth'] * one, P['throat'], S(560, 920, u)); C = mix(C, M, line); C = mix(C, P['throat'] * .35, S(.0010, -.0015, G['nostril']) * hd)
    rough = .60 + .22 * fur - .16 * beak + .05 * n2 + .08 * wash; return np.c_[np.clip(C, 0, 1), np.clip(rough * (1 - line) + .32 * line, .2, .95)]


def sheet(U, V):
    """The wing skin. U: place along (-1 body, 0 elbow, 1 wrist, 2 knuckle, 6 tip; below -1.99 the front sheet), place across 0 bone .. 1 back edge, face (1 upper)."""
    c, t, f = U.T; P, one = PAL, np.ones((len(U), 1)); q = np.c_[c * .42, t * .8, f * 9]; n1, n2 = noise(q, .5, 81, 3), noise(q, .10, 82, 3); fib = noise(np.c_[c * 7 + t * .8, t * .5, f * 9], .16, 83, 2)
    top = mix(P['umber'] * one, P['soot'], S(-.4, .5, n1 + .4 * n2)); top = mix(top, P['grey'], .55 * S(.85, .25, t + .2 * n1) * S(3., -.5, c + n1)); top = mix(top, P['dark'], .80 * S(3.4, 5.2, c + .5 * n1)); top = mix(top, P['dark'], .45 * S(.72, .98, t + .10 * n1))
    low = mix(P['cream'] * one, P['buff'], S(-.4, .5, n1 + .5 * n2)); low = mix(low, P['web'], .45 * S(.35, .95, t + .15 * n1)); low = mix(low, P['soot'], .85 * S(3.3, 5.0, c + .6 * n1)); low = mix(low, P['umber'], .75 * S(.80, .98, t + .06 * n1))
    C = mix(low, top, S(-.2, .2, f)); C = C * (1 + .22 * fib * S(.04, .14, t))[:, None]; ve = np.abs(noise(np.c_[c * 1.5, t * .35, f * 9], .30, 84, 1)); C = mix(C, C * [.72, .62, .58], .32 * S(.05, .0, ve) * S(.05, .2, t) * S(4.6, 3.6, c)); C = mix(C, mix(P['umber'] * one, P['soot'], S(1.5, 4, c)), .8 * S(.07, .02, t) * (c > 0))
    return np.c_[np.clip(C, 0, 1), np.full(len(U), .62)]


if __name__ == '__main__':
    D = sys.argv[1]; s, g, c = np.load(f'{D}/skin.npz'), np.load(f'{D}/groups.npz'), dict(np.load(f'{D}/cells.npz')); d = dict(s); d['C'] = skin(s['V'].astype(float), s['F'], dict(zip(g['names'], g['G'].T)), c).astype('f4'); np.savez(f'{D}/skin.npz', **d)
    paint_parts(D, PAL, ER, ((222, 176, 70), (150, 84, 26), (246, 214, 120)), pupil=(.40, .40)); d = dict(np.load(f'{D}/vane.npz')); d['C'] = sheet(d['U'].astype(float), d['V']).astype('f4'); np.savez(f'{D}/vane.npz', **d)
