"""Colour by body region, computed from the shape, so it re-applies itself after any shape change.
Bronze olive above, with a gold stripe from the cheek to the tail and gold flecks on the back, warm straw below with olive freckles along the edge, rust on the cheek and the flippers' front edges. Dark above and pale below is usual in open water; no colour is known for this animal, so all of it is a guess, chosen to look unlike the Elasmosaurus.
python paint.py BUILDDIR  -> writes colour + roughness ('C') into every piece in that folder."""
import sys, numpy as np
from scipy.spatial import cKDTree
from skin import noise, smoothstep as S
from bits import mix
from quad import finish, fold_y, lin, paint_parts
from head import EYE, ER, NOS, skull_uv
from body import NECK, TAIL, TRUNK

PAL = dict(straw=lin(236, 220, 176), honey=lin(206, 178, 122), olive=lin(134, 126, 78), bronze=lin(98, 92, 54), moss=lin(66, 66, 42), dark=lin(28, 28, 20), net=lin(202, 188, 132), rust=lin(168, 104, 56),
           hoof=lin(70, 60, 48), hoof2=lin(150, 134, 104), tooth=lin(230, 220, 192), mouth=lin(164, 104, 94), throat=lin(56, 32, 34), tongue=lin(166, 108, 100))


def height(x, z):
    """Place up the side at each point: -1 belly .. 1 back."""
    t = np.array(TAIL); k = np.r_[t[1:][::-1, 0], TRUNK[2:-3][::-1, 0], NECK[2:, 0]]; c = np.r_[t[1:][::-1, 2], TRUNK[2:-3][::-1, 1:3].mean(1), NECK[2:, 1]]; r = np.r_[t[1:][::-1, 3], (TRUNK[2:-3][::-1, 1] - TRUNK[2:-3][::-1, 2]) / 2, NECK[2:, 2]]; o = np.argsort(k); return (z - np.interp(x, k[o], c[o])) / np.maximum(np.interp(x, k[o], r[o]), .03)


def spots(W, gap, size, seed):
    """Soft round spots of mixed size scattered over the skin."""
    r = np.random.default_rng(seed); pick = W[r.choice(len(W), 24000)]; C = pick[np.unique(np.floor(pick / gap).astype(int), axis=0, return_index=True)[1]]; C = C[r.random(len(C)) < .55]
    d, i = cKDTree(C).query(W, workers=-1); return S(1.25, .55, d / r.uniform(*size, len(C))[i]) * r.uniform(.4, 1, len(C))[i]


def skin(V, F, G, c):
    W, N = c['base'].astype(float), c['N'].astype(float); P, one = PAL, np.ones((len(V), 1)); A, NA = fold_y(W, N); x, y, z = A.T; u, v = skull_uv(A); Z = {k[2:]: c[k].astype(float) for k in c if k.startswith('z_')}; rnd = c['rnd']; bd = 1 - (1 - c['bd'].astype(float)) * (.10 + .25 * c['z_hd'] + .75 * c['z_sc'])      # smooth skin: no tile pattern except on the back of the flippers
    n1, n2, n3 = noise(W, .80, 61, 3), noise(W, .24, 62, 3), noise(W, .07, 63, 2); hd = Z['hd']; q = np.clip(height(x, z), -1.2, 1.2) * .72 + .34 * NA[:, 2]
    edge = np.interp(x, [-3.5, -2, -.6, .8, 2.2, 5.2], [.0, -.02, -.16, .04, -.04, .02]); h = q - edge + .16 * n1 + .10 * n2
    C = mix(P['straw'] * one, P['honey'], .70 * S(-.52, -.20, h + .1 * n3)); C = mix(C, P['olive'], .92 * S(-.20, .04, h + .06 * n3)); C = mix(C, P['bronze'], .92 * S(.04, .36, h + .06 * n3)); C = mix(C, P['moss'], .80 * S(.45, .95, q + .2 * n2))
    k = q - edge + .05 * n1 + .035 * n2; br = .62 + .38 * S(-.55, .0, noise(W * [.6, 1, 1], .55, 77, 2)); lo, hi = np.interp(x, [-3.4, -2, 0, 1.5, 5.2], [.06, .10, .14, .12, .10]), np.interp(x, [-3.4, -2, 0, 1.5, 5.2], [.16, .26, .40, .36, .34])
    band = S(lo - .03, lo + .04, k) * S(hi + .05, hi - .04, k) * S(-3.3, -2.5, x) * br; C = mix(C, P['moss'], .55 * S(hi - .02, hi + .10, k)); C = mix(C, P['moss'], .62 * np.exp(-((k - lo + .09) / .07) ** 2) * S(-3.4, -2.6, x)); C = mix(C, P['net'], .72 * band)      # a gold stripe from cheek to tail, dark line under it
    C = mix(C, P['net'], .50 * spots(W, .115, (.010, .030), 74) * S(hi + .04, hi + .16, k) * S(1.15, .75, q)); bl = S(-.1, .4, n1 + n2)      # gold flecks on the back
    fr = noise(W, .085, 76, 2); C = mix(C, P['bronze'], .70 * S(.30, .46, fr) * S(-.52, -.22, h) * S(.02, -.10, h))                                                                                                         # freckles where dark meets pale
    # flippers: moss above with a rust front edge and pale back edge, straw below darkening to the tip
    t, cc = Z['t'], Z['c']; up = .5 + .5 * NA[:, 2] + .08 * n2; Cf = mix(P['bronze'] * one, P['moss'], S(-.2, .6, n2 + .8 * (t - .4))); Cf = mix(Cf, P['olive'], .55 * (1 - bl) * S(.9, .4, t)); Cf = mix(Cf, P['rust'], .45 * S(.45, .95, cc + .15 * n2)); Cf = mix(Cf, P['net'], .60 * S(-.62, -.95, cc + .10 * n2) * S(.2, .4, t)); Cf = mix(Cf, P['honey'], .22 * (1 - S(.04, .35, bd)) * Z['sc'])
    Cb = mix(P['straw'] * one, P['olive'], np.clip(.80 * S(.35, .90, t + .25 * n1) + .25 * S(.1, .5, n2), 0, 1)); Cf = mix(Cb, Cf, S(.32, .52, up)); C = mix(C, Cf, S(.03, -.004, np.minimum(G['fore'], G['hind'])) * S(.10, .28, t + .06 * n2))
    C = mix(C, P['moss'], .55 * S(-2.5, -2.9, x) * S(.02, .10, np.abs(z - 2.03) - .10 + .05 * n2))                                                                                                                          # tail fin darker than its root
    # head: olive crown, a dark line from nostril through eye to the back of the jaw, rust cheek, straw jaws
    s = v - np.interp(u, [0, 200, 338, 560, 800], [4, 30, 62, 40, 30]) + 12 * n3 + 16 * n2; Hc = mix(P['straw'] * one, P['honey'], .7 * S(-110, -46, s)); Hc = mix(Hc, P['rust'], .62 * np.exp(-((s + 22) / 26) ** 2) * S(120, 330, u)); Hc = mix(Hc, P['olive'], .92 * S(-20, 14, s)); Hc = mix(Hc, P['bronze'], .85 * S(26, 78, s)); Hc = mix(Hc, P['moss'], .75 * S(60, 105, s) * S(380, 600, u))
    Hc = mix(Hc, P['dark'], .72 * np.exp(-((v - np.interp(u, [150, 338, 700], [82, 88, 46]) + 8 * n2) / 17) ** 2) * S(170, 250, u) * S(780, 600, u)); C = mix(C, Hc, hd * S(860, 720, u + 80 * n2))
    r = Z['r']; e = (y > .03) * hd; C = mix(C, P['dark'], .72 * e * S(1.62, 1.25, r + .10 * n3)); C = mix(C, P['dark'], .70 * S(30, 15, np.hypot(u - NOS[0], (v - NOS[1]) * 1.5) + 3 * n3) * hd)
    c = dict(c, rnd=.5 + (rnd - .5) * .25, bd=bd); C, wash = finish(V, F, C, c, 0 * x, .08, 1.4); line = c['line']; M = mix(P['mouth'] * one, P['throat'], S(340, 540, u)); C = mix(C, M, line); C = mix(C, P['throat'] * .35, S(.003, -.004, G['nostril']) * hd)
    rough = .44 + .05 * n2 + .08 * wash + .05 * Z['sc']; return np.c_[np.clip(C, 0, 1), np.clip(rough * (1 - line) + .28 * line, .2, .95)]


if __name__ == '__main__':
    D = sys.argv[1]; s, g, c = np.load(f'{D}/skin.npz'), np.load(f'{D}/groups.npz'), dict(np.load(f'{D}/cells.npz')); d = dict(s); d['C'] = skin(s['V'].astype(float), s['F'], dict(zip(g['names'], g['G'].T)), c).astype('f4'); np.savez(f'{D}/skin.npz', **d)
    paint_parts(D, PAL, ER, ((150, 96, 34), (66, 40, 18), (192, 142, 66)), pupil=(.44, .44))
