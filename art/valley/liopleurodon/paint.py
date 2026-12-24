"""Colour by body region, computed from the shape, so it re-applies itself after any shape change.
Deep red-brown above, warm ivory below, with a bold torn edge between them, pale tongues reaching up the flanks and an ivory patch behind the jaw. Dark above and pale below is usual in open water; no colour is known for this animal, so all of it is a guess, chosen to look unlike the other swimmers.
python paint.py BUILDDIR  -> writes colour + roughness ('C') into every piece in that folder."""
import sys, numpy as np
from scipy.spatial import cKDTree
from skin import noise, smoothstep as S
from bits import mix
from quad import finish, fold_y, lin, paint_parts
from head import EYE, ER, NOS, skull_uv
from body import height

PAL = dict(ivory=lin(232, 222, 200), sand=lin(202, 182, 152), rust=lin(150, 108, 78), brick=lin(108, 76, 60), brown=lin(78, 57, 48), choc=lin(54, 42, 38), dark=lin(28, 22, 21), pale=lin(212, 196, 168),
           hoof=lin(70, 60, 48), hoof2=lin(150, 134, 104), tooth=lin(230, 218, 186), mouth=lin(166, 100, 92), throat=lin(56, 30, 32), tongue=lin(168, 106, 98))


def spots(W, gap, size, seed):
    """Soft round spots of mixed size scattered over the skin."""
    r = np.random.default_rng(seed); pick = W[r.choice(len(W), 24000)]; C = pick[np.unique(np.floor(pick / gap).astype(int), axis=0, return_index=True)[1]]; C = C[r.random(len(C)) < .55]
    d, i = cKDTree(C).query(W, workers=-1); return S(1.25, .55, d / r.uniform(*size, len(C))[i]) * r.uniform(.4, 1, len(C))[i]


def skin(V, F, G, c):
    W, N = c['base'].astype(float), c['N'].astype(float); P, one = PAL, np.ones((len(V), 1)); A, NA = fold_y(W, N); x, y, z = A.T; u, v = skull_uv(A); Z = {k[2:]: c[k].astype(float) for k in c if k.startswith('z_')}; rnd = c['rnd']; bd = 1 - (1 - c['bd'].astype(float)) * (.12 + .25 * c['z_hd'] + .75 * c['z_sc'])      # smooth skin: no tile pattern except on the back of the flippers
    n1, n2, n3 = noise(W, .62, 61, 3), noise(W, .20, 62, 3), noise(W, .06, 63, 2); hd = Z['hd']; q = np.clip(height(x, z), -1.2, 1.2) * .72 + .32 * NA[:, 2]
    big = noise(W * [.62, 1, .8], .52, 71, 2); tongue = S(-.10, .55, big) * S(-1.9, -1.2, x); edge = np.interp(x, [-2.8, -1.6, -.7, .2, 1.0, 1.9, 2.4], [-.10, -.12, -.10, -.02, -.12, .02, .04]) + .46 * tongue; k = q - edge + .10 * n1 + .05 * n2 + .02 * n3
    C = mix(P['ivory'] * one, P['sand'], .55 * S(-.55, -.12, k + .1 * n2)); C = mix(C, P['rust'], .90 * S(-.085, -.015, k)); C = mix(C, P['brick'], .95 * S(-.01, .06, k)); C = mix(C, P['brown'], .92 * S(.05, .24, k + .05 * n3)); C = mix(C, P['choc'], .88 * S(.34, .92, q + .22 * n2))
    C = mix(C, P['choc'], .55 * S(.12, .42, n2 + .5 * n3) * S(.04, .16, k)); bar = np.cos(2 * np.pi * (x + .22 * np.abs(y)) / .74 + 3.6 * n1 + 1.4 * n2) * S(2.3, 1.8, x) * S(-2.7, -2.2, x)
    C = mix(C, P['rust'], .44 * S(.10, .95, bar + .55 * n2 + .5 * n1) * S(-.45, .10, noise(W, .33, 81, 2)) * S(.08, .22, k)); C = mix(C, P['dark'], .28 * S(-.35, -.90, bar + .4 * n2) * S(.08, .30, k))      # broken saddles across the back: it is mostly seen from above
    C = mix(C, P['pale'], .50 * spots(W, .150, (.006, .034), 74) * S(-.15, .35, noise(W, .42, 79, 2)) * S(.10, .22, k))      # pale flecks in loose clusters
    fr = noise(W, .055, 76, 2); C = mix(C, P['brown'], .75 * S(.30, .44, fr) * S(-.42, -.14, k) * S(.0, -.06, k))                                            # freckles where dark meets pale
    sc = noise(W * [.30, 1, 1], .040, 88, 2); C = mix(C, P['pale'], .34 * S(.50, .60, sc) * S(.05, .3, k) * S(-.1, .4, n1))                                      # a few old scratches
    # flippers: chocolate above with a pale back edge and tip, ivory below darkening outwards
    t, cc = Z['t'], Z['c']; up = .5 + .5 * NA[:, 2] + .08 * n2; Cf = mix(P['brown'] * one, P['choc'], S(-.2, .6, n2 + .8 * (t - .4))); Cf = mix(Cf, P['brick'], .5 * S(.45, .95, cc + .15 * n2)); Cf = mix(Cf, P['pale'], .80 * S(-.50, -.90, cc + .16 * n2) * S(.2, .4, t)); Cf = mix(Cf, P['pale'], .70 * S(.90, .97, t + .05 * n2)); Cf = mix(Cf, P['pale'], .40 * spots(W, .085, (.007, .018), 75) * S(.8, .5, t))
    Cb = mix(P['ivory'] * one, P['brick'], np.clip(.75 * S(.40, .95, t + .25 * n1) + .25 * S(.1, .5, n2), 0, 1)); Cf = mix(Cb, Cf, S(.32, .52, up)); C = mix(C, Cf, S(.022, -.004, np.minimum(G['fore'], G['hind'])) * S(.10, .28, t + .06 * n2))
    # head: dark roof and snout, a torn edge along the lips, ivory jaw with brown smudges, pale patch behind the corner of the mouth
    s = v - np.interp(u, [0, 200, 500, 800, 1000, 1300], [2, 14, 26, 30, 36, 60]) + 14 * n3 + 44 * n2; Hc = mix(P['ivory'] * one, P['sand'], .6 * S(-170, -70, s)); Hc = mix(Hc, P['rust'], .85 * S(-34, -10, s)); Hc = mix(Hc, P['brick'], .95 * S(-8, 16, s)); Hc = mix(Hc, P['brown'], .92 * S(22, 74, s)); Hc = mix(Hc, P['choc'], .85 * S(96, 190, s + 30 * n1))
    Hc = mix(Hc, P['brown'], .70 * S(.10, .40, n2 + .4 * n3) * S(-170, -80, s) * S(760, 420, u)); Hc = mix(Hc, P['choc'], .45 * S(120, 20, u)); C = mix(C, Hc, hd * S(1290, 1010, u + 120 * n2))
    r = Z['r']; e = (y > .03) * hd; C = mix(C, P['dark'], .78 * e * S(1.75, 1.3, r + .12 * n3)); C = mix(C, P['dark'], .60 * np.exp(-((v - EYE[1] + .10 * (u - EYE[0])) / 24) ** 2) * S(EYE[0] + 36, EYE[0] + 80, u) * S(1080, 940, u) * hd); C = mix(C, P['dark'], .70 * S(34, 18, np.hypot(u - NOS[0], (v - NOS[1]) * 1.6) + 4 * n3) * hd)
    c = dict(c, rnd=.5 + (rnd - .5) * .3, bd=bd); C, wash = finish(V, F, C, c, 0 * x, .08, 1.6); line = c['line']; M = mix(P['mouth'] * one, P['throat'], S(520, 880, u)); C = mix(C, M, line); C = mix(C, P['throat'] * .35, S(.003, -.004, G['nostril']) * hd)
    rough = .56 + .05 * n2 + .08 * wash + .05 * Z['sc']; return np.c_[np.clip(C, 0, 1), np.clip(rough * (1 - line) + .28 * line, .2, .95)]


if __name__ == '__main__':
    D = sys.argv[1]; s, g, c = np.load(f'{D}/skin.npz'), np.load(f'{D}/groups.npz'), dict(np.load(f'{D}/cells.npz')); d = dict(s); d['C'] = skin(s['V'].astype(float), s['F'], dict(zip(g['names'], g['G'].T)), c).astype('f4'); np.savez(f'{D}/skin.npz', **d)
    paint_parts(D, PAL, ER, ((186, 126, 44), (92, 50, 20), (222, 176, 84)), pupil=(.36, .34))
