"""Colour by body region, computed from the shape. Real colours are unknown: sea-bird logic for a small sea-going flier (dark above, pale below, dark wing tips and trailing edge), with the sail on the tail, which changed shape as the animals grew and so was probably looked at, given the one strong colour.
python paint.py BUILDDIR  -> writes colour + roughness ('C') into every piece in that folder."""
import sys, numpy as np
from skin import noise, smoothstep as S
from bits import mix as _mix
from quad import finish, fold_y, lin, paint_parts
from head import EYE, ER, skull_uv
from body import ARM

mix = lambda a, b, t: _mix(a, b, np.broadcast_to(np.asarray(t, float), len(a)))
PAL = dict(cream=lin(232, 224, 206), buff=lin(204, 184, 150), sand=lin(176, 150, 114), slate=lin(74, 78, 84), ink=lin(38, 41, 48), dark=lin(22, 22, 25), horn=lin(190, 168, 128), hornd=lin(72, 66, 62), orange=lin(222, 108, 30), amber=lin(238, 164, 62),
           hoof=lin(40, 37, 36), hoof2=lin(92, 82, 72), tooth=lin(232, 222, 196), mouth=lin(168, 104, 92), throat=lin(66, 34, 34), tongue=lin(172, 110, 100), web=lin(96, 88, 82))
_L = [-.72, -.5, -.3, .1, .3, .43, .56, .68, .8]


def skin(V, F, G, c):
    W, N = c['base'].astype(float), c['N'].astype(float); P, one = PAL, np.ones((len(V), 1)); A, NA = fold_y(W, N); x, y, z = A.T; u, v = skull_uv(A); Z = {k[2:]: c[k].astype(float) for k in c if k.startswith('z_')}; ft, fr, fid = c['ft'].astype(float), c['fr'].astype(float), c['fid']; fur = Z['fur']
    n1, n2, n3 = noise(W, .30, 61, 3), noise(W, .09, 62, 3), noise(W, .03, 63, 2); mid = np.interp(x, _L, [1.006, 1.01, 1.008, 1.01, 1.045, 1.075, 1.140, 1.160, 1.160]); r_ = np.interp(x, _L, [.028, .04, .06, .12, .085, .07, .065, .06, .05]); q = (z - mid) / r_ * .6 + .45 * NA[:, 2]
    h = q + .16 * n1 + .14 * n2; C = mix(P['cream'] * one, P['buff'], .40 * S(-.5, .0, h)); C = mix(C, P['sand'], .7 * S(-.05, .16, h)); C = mix(C, P['slate'], .95 * S(.08, .30, h)); C = mix(C, P['ink'], .75 * S(.30, .85, h + .3 * n2))      # a dark slate back over a pale belly
    nk = S(.30, .52, x) * (1 - .55 * Z['hd']); C = mix(C, mix(P['cream'] * one, P['buff'], .5 * S(-.2, .5, h)), .80 * nk * S(.60, .30, q + .1 * n2))      # pale neck, dark along the top
    C = C * (1 + .28 * (fr - .5) * (fid >= 0))[:, None]; C = mix(C, C * .58, .70 * fur * S(.42, .05, ft)); C = mix(C, np.clip(C * 1.40, 0, 1), .30 * fur * S(.65, 1., ft))      # locks: dark roots, light tips
    low = np.maximum(Z['arm'] * S(.20, .34, y), Z['leg'] * S(-.34, -.42, x)); up = S(-.25, .25, NA[:, 2] + .2 * n2); Cb = mix(mix(P['buff'] * one, P['web'], .5), mix(P['slate'] * one, P['ink'], S(-.3, .5, n2)), up); C = mix(C, Cb, low)
    tl = S(-.70, -1.0, x); up = S(-.35, .35, NA[:, 2] + .2 * n2); C = mix(C, mix(P['sand'] * one, P['slate'], up), tl); C = mix(C, P['ink'], .55 * tl * S(.1, .7, np.cos(x * 62 + 2 * n2)) * S(-1.0, -1.25, x)); C = mix(C, P['orange'], .85 * S(-1.80, -1.86, x))      # tail: faint dark rings, then the sail
    # head: a dark mask through the eye, pale lower jaw, horn-coloured beak darkening to its tip
    hd, beak, r = Z['hd'], Z['beak'], Z['r']; Hf = mix(P['cream'] * one, P['buff'], S(-40, 10, v + 22 * n2)); Hf = mix(Hf, P['slate'], .95 * S(12, 46, v + 20 * n2 - .10 * (u - 437) * (u > 437))); Hf = mix(Hf, P['ink'], .6 * S(60, 105, v + 16 * n2)); C = mix(C, Hf, hd * (1 - fur) * .95)
    hu = u + 40 * n2; B = mix(P['horn'] * one, P['slate'], .85 * S(4, 40, v + 10 * n2)); B = mix(B, P['amber'], .55 * S(300, 90, hu) * S(30, 6, v)); B = mix(B, P['ink'], .85 * S(74, 8, hu)); B = mix(B, B * .72, .6 * S(.1, .5, noise(A * [.15, 1, 1], .012, 71, 2))); C = mix(C, B, beak)
    C = mix(C, P['amber'], .62 * hd * S(1.95, 1.55, r + .10 * n3) * S(1.10, 1.30, r) * S(98, 84, v) * S(.80, .55, NA[:, 2]) * (y > .012)); C = mix(C, P['dark'], .9 * hd * S(1.42, 1.18, r + .08 * n3) * (y > .012))      # a thin bright ring of bare skin round the eye
    C, wash = finish(V, F, C, c, 0 * x, .10, .5); line = c['line']; M = mix(P['mouth'] * one, P['throat'], S(280, 420, u)); C = mix(C, M, line); C = mix(C, P['throat'] * .35, S(.0010, -.0015, G['nostril']) * hd)
    rough = .60 + .22 * fur - .16 * beak + .05 * n2 + .08 * wash; return np.c_[np.clip(C, 0, 1), np.clip(rough * (1 - line) + .32 * line, .2, .95)]


def sheet(U, V):
    """Wing skin and sail, painted by true distance along the wing (0.2 at the body, 1.6 at the knuckle, 6 at the tip). U: place along (-1 body, 0 elbow, 1 wrist, 2 knuckle, 6 tip; below -1.99 the front sheet; below -8.99 the tail's sail), place across 0 bone .. 1 back edge, face (1 upper)."""
    c, t, f = U.T; c = np.where(c < -1.5, c, 2.29 * np.interp(c, np.arange(-1, 7), [.10, *ARM[1:, 1]])); P, one = PAL, np.ones((len(U), 1)); q = np.c_[c * .42, t * .8, f * 9]; n1, n2 = noise(q, .5, 81, 3), noise(q, .10, 82, 3); fib = noise(np.c_[c * 7 + t * .8, t * .5, f * 9], .16, 83, 2)
    top = mix(P['web'] * one, P['slate'], S(-.5, .4, n1 + .4 * n2)); top = mix(top, P['sand'], .55 * S(.95, .30, t + .2 * n1) * S(3.6, .2, c + n1)); top = mix(top, P['ink'], .85 * S(3.6, 5.2, c + .5 * n1)); top = mix(top, P['ink'], .70 * S(.72, .96, t + .08 * n1))
    low = mix(P['cream'] * one, P['buff'], S(-.4, .5, n1 + .5 * n2)); low = mix(low, P['sand'], .55 * S(.30, .90, t + .15 * n1)); low = mix(low, P['ink'], .88 * S(3.7, 5.2, c + .6 * n1)); low = mix(low, P['slate'], .85 * S(.80, .96, t + .06 * n1))
    C = mix(low, top, S(-.2, .2, f)); C = C * (1 + .20 * fib * S(.04, .14, t))[:, None]; ve = np.abs(noise(np.c_[c * 1.5, t * .35, f * 9], .30, 84, 1)); C = mix(C, C * [.72, .60, .56], .30 * S(.05, .0, ve) * S(.05, .2, t) * S(4.6, 3.6, c)); C = mix(C, mix(P['slate'] * one, P['ink'], S(1.5, 4, c)), .85 * S(.07, .02, t) * (c > 0))
    s = -9 - c; sl = c < -8.98; e = np.abs(t); k = noise(np.c_[s * 1.2, t * .5, 0 * s], .16, 85, 2); D = mix(P['orange'] * one, P['amber'], .75 * S(.55, .05, e + .3 * k)); D = mix(D, P['ink'], .92 * S(.74, .82, s - .06 * e + .05 * k)); D = mix(D, P['ink'], .80 * S(.55, .75, np.cos((s - .06 * e - .47) * 21 + .8 * k)) * S(.02, .12, s) * S(.62, .56, s)); D = mix(D, P['ink'], .75 * S(.86, .97, e + .08 * k)); D = D * (1 + .16 * noise(np.c_[s * .6, t * 5, 0 * s], .10, 86, 2))[:, None]      # the sail: bright, with two dark bars and a dark edge
    return np.c_[np.clip(np.where(sl[:, None], D, C), 0, 1), np.full(len(U), .62)]


if __name__ == '__main__':
    D = sys.argv[1]; s, g, c = np.load(f'{D}/skin.npz'), np.load(f'{D}/groups.npz'), dict(np.load(f'{D}/cells.npz')); d = dict(s); d['C'] = skin(s['V'].astype(float), s['F'], dict(zip(g['names'], g['G'].T)), c).astype('f4'); np.savez(f'{D}/skin.npz', **d)
    paint_parts(D, PAL, ER, ((226, 168, 58), (150, 78, 24), (248, 212, 116)), pupil=(.42, .42)); d = dict(np.load(f'{D}/vane.npz')); d['C'] = sheet(d['U'].astype(float), d['V']).astype('f4'); np.savez(f'{D}/vane.npz', **d)
