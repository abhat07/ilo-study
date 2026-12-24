"""Colour by body region, computed from the shape, so it re-applies itself after any shape change.
Cold lead grey above (the valley's daylight warms it) with pale mottling and two pale sweeps over the shoulder, off-white below, like a great whale. Dark above and pale below is known from a later relative (Lindgren and others 2018); the greys, the mottling and the sweeps are guesses.
python paint.py BUILDDIR  -> writes colour + roughness ('C') into every piece in that folder."""
import sys, numpy as np
from scipy.spatial import cKDTree
from skin import noise, smoothstep as S
from bits import mix
from quad import finish, fold_y, lin, paint_parts
from head import EYE, ER, NOS, skull_uv
from body import X
from sculpt import height

PAL = dict(cream=lin(230, 228, 216), ash=lin(183, 186, 180), stone=lin(136, 145, 147), lead=lin(91, 102, 107), deep=lin(54, 64, 70), dark=lin(21, 24, 27), pale=lin(178, 189, 188),
           hoof=lin(70, 60, 48), hoof2=lin(150, 134, 104), tooth=lin(232, 222, 196), mouth=lin(168, 108, 102), throat=lin(56, 32, 36), tongue=lin(168, 112, 108))


def spots(W, gap, size, seed):
    """Soft round spots of mixed size scattered over the skin, a little longer than wide."""
    r = np.random.default_rng(seed); q = W * [.72, 1, 1]; pick = q[r.choice(len(q), 24000)]; key = np.floor(pick / gap).astype(int); C = pick[np.unique(key, axis=0, return_index=True)[1]]; C = C[r.random(len(C)) < .62]
    d, i = cKDTree(C).query(q, workers=-1); w = r.uniform(*size, len(C))[i]; return S(1.25, .55, d / w) * r.uniform(.45, 1, len(C))[i]


def skin(V, F, G, c):
    W, N = c['base'].astype(float), c['N'].astype(float); P, one = PAL, np.ones((len(V), 1)); A, NA = fold_y(W, N); x, y, z = A.T; u, v = skull_uv(A); Z = {k[2:]: c[k].astype(float) for k in c if k.startswith('z_')}
    n1, n2, n3 = noise(W, 1.4, 61, 3), noise(W, .40, 62, 3), noise(W, .11, 63, 2); hd = Z['hd']; fin = S(X(12000), X(12500), x); q = np.clip(height(x, z), -1.2, 1.2) * .75 + .32 * NA[:, 2]
    # edge of the dark back: dips behind the eye and over the shoulder, long and even along the flank, rising a little over the hips
    p_ = 5600 - x * 1500; edge = np.interp(p_, [2400, 3100, 4000, 5200, 6600, 8000, 9200, 10400, 11600, 12400], [.0, .02, -.16, -.04, -.12, -.10, .10, .0, -.14, -.25]); h = q - edge + .12 * n1 + .08 * n2
    C = mix(P['cream'] * one, P['ash'], .80 * S(-.58, -.24, h + .08 * n3)); C = mix(C, P['stone'], .92 * S(-.26, -.02, h + .06 * n3)); C = mix(C, P['lead'], .95 * S(-.04, .24, h + .05 * n3)); C = mix(C, P['deep'], .85 * S(.36, .88, q + .20 * n2))
    for p0, w, a in ((3560, 190, .72), (4400, 150, .52)): g = (p_ - p0 - 1250 * np.clip(q, -.3, 1) + 120 * n2) / w; C = mix(C, P['pale'], a * np.exp(-g ** 2) * S(-.24, .0, q) * S(.82, .45, q) * S(-.8, .1, n3 + n2))      # pale sweeps up and back over the shoulder
    streak = noise(W * [.22, 1, 1], .16, 71, 3); C = mix(C, P['pale'], .34 * S(.12, .50, streak) * S(-.10, .15, h) * S(.95, .55, q) * (1 - hd)); C = mix(C, P['deep'], .30 * S(.15, .55, -streak) * S(-.30, .0, h) * S(.8, .4, q) * (1 - hd))
    body = (1 - fin * .5) * (1 - hd * .6); blot, fine = noise(W * [.55, 1, 1], .20, 74, 3), noise(W * [.7, 1, 1], .070, 76, 3); C = mix(C, P['pale'], .52 * S(.14, .44, blot + .25 * fine) * S(-.12, .22, h) * S(1.05, .7, q) * body); C = mix(C, P['pale'], .30 * S(.10, .40, fine) * S(-.05, .25, h) * S(-.4, .3, n2) * body); C = mix(C, P['deep'], .34 * S(.12, .42, -blot + .2 * fine) * S(-.10, .2, h) * body)
    C = mix(C, P['ash'], .50 * spots(W, .30, (.008, .022), 77) * S(.0, .3, h) * body); C = mix(C, P['lead'], .34 * S(.18, .42, fine) * S(-.46, -.16, h) * S(.02, -.12, h))      # a few round scars above, faint freckles along the edge
    Cf = mix(P['lead'] * one, P['deep'], S(-.3, .5, n2 + 1.2 * np.abs(z - 2.28) - .4)); C = mix(C, Cf, fin * (.80 + .20 * S(X(12700), X(13200), x)))                                      # fluke
    # flippers: dark above, pale below, darker towards the tip
    top = .5 + .5 * NA[:, 2] + .08 * n2; Ct = mix(P['lead'] * one, P['deep'], S(-.1, .7, n2 + .9 * (Z['t'] - .45))); Ct = mix(Ct, P['pale'], .34 * S(.12, .44, fine + .4 * blot)); Cb = mix(P['ash'] * one, P['lead'], np.clip(.80 * S(.30, .95, Z['t'] + .2 * n2), 0, 1)); Cp = mix(Cb, Ct, S(.34, .56, top)); C = mix(C, Cp, S(.05, -.006, np.minimum(G['fore'], G['hind'])) * S(.08, .26, Z['t'] + .06 * n2))
    # head: dark roof and snout, pale jaw and throat, a dark stripe back from the eye
    s = v - np.interp(u, [0, 700, 1300, 1650, 1900, 2150], [8, 8, 30, 72, 104, 150]) + 14 * n3 + 30 * n2; Hc = mix(P['cream'] * one, P['ash'], .7 * S(-130, -50, s)); Hc = mix(Hc, P['stone'], .9 * S(-54, -10, s)); Hc = mix(Hc, P['lead'], .95 * S(-14, 36, s)); Hc = mix(Hc, P['deep'], .8 * S(80, 190, s + 34 * n1)); Hc = mix(Hc, P['stone'], .55 * S(260, 40, u + 30 * n2))
    Hc = mix(Hc, P['stone'], .75 * S(1150, 600, u + 60 * n2) * S(-80, -34, v)); Hc = mix(Hc, P['pale'], .38 * S(.10, .42, fine + .3 * n2) * S(-10, 40, s) * S(300, 700, u)); C = mix(C, Hc, hd * S(2115, 1835, u + 120 * n2)); r = Z['r']; e = (y > .06) * hd
    C = mix(C, P['dark'], .70 * e * S(1.70, 1.25, r + .10 * n3)); C = mix(C, P['deep'], .60 * np.exp(-((v - EYE[1] + .22 * (u - EYE[0])) / 40) ** 2) * S(EYE[0] + 40, EYE[0] + 110, u) * S(2060, 1840, u) * hd)
    C, wash = finish(V, F, C, c, 0 * x, .05, 2.); line = c['line']; M = mix(P['mouth'] * one, P['throat'], S(1000, 1600, u)); C = mix(C, M, line); C = mix(C, P['throat'] * .35, S(.004, -.006, G['nostril']) * hd)
    rough = .40 + .05 * n2 + .08 * wash; return np.c_[np.clip(C, 0, 1), np.clip(rough * (1 - line) + .28 * line, .2, .95)]


if __name__ == '__main__':
    D = sys.argv[1]; s, g, c = np.load(f'{D}/skin.npz'), np.load(f'{D}/groups.npz'), dict(np.load(f'{D}/cells.npz')); d = dict(s); d['C'] = skin(s['V'].astype(float), s['F'], dict(zip(g['names'], g['G'].T)), c).astype('f4'); np.savez(f'{D}/skin.npz', **d)
    paint_parts(D, PAL, ER, ((92, 78, 48), (34, 28, 20), (132, 116, 70)), pupil=(.46, .44))
