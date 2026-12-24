"""Colour by body region, computed from the shape, so it re-applies itself after any shape change.
Soft near-black brown skin broken by straw blotches, pale scaled underside, and a sail that is dark at the foot and pales to straw at the edge with every spine drawn dark. No colour is known for this animal; all of it is a guess.
python paint.py BUILDDIR  -> writes colour + roughness ('C') into every piece in that folder."""
import sys, numpy as np
from skin import noise, smoothstep as S
from bits import mix
from quad import finish, fold_y, lin, paint_parts
from head import EYE, ER, NOS, SKULLISH, skull_uv

PAL = dict(cream=lin(214, 196, 160), sand=lin(176, 150, 112), straw=lin(200, 164, 100), tan=lin(146, 112, 74), umber=lin(88, 66, 48), bark=lin(56, 44, 37), dark=lin(34, 29, 28), clay=lin(158, 96, 62), pale=lin(212, 190, 146),
           beak=lin(70, 66, 58), beak2=lin(140, 130, 108), hoof=lin(56, 50, 44), hoof2=lin(134, 120, 98), tooth=lin(222, 210, 178), claw=lin(50, 44, 40), claw2=lin(128, 112, 90), mouth=lin(150, 92, 84), throat=lin(62, 34, 34), tongue=lin(162, 102, 96))


def skin(V, F, G, c):
    W, N = c['base'].astype(float), c['N'].astype(float); P, one = PAL, np.ones((len(V), 1)); A, NA = fold_y(W, N); x, y, z = A.T; u, v = skull_uv(A); Z = {k[2:]: c[k].astype(float) for k in c if k.startswith('z_')}; rnd, t = c['rnd'], Z['t']
    n1, n2, n3 = noise(W, .62, 61, 3), noise(W, .20, 62, 3), noise(W, .055, 63, 2); limb = np.maximum(Z['leg'], Z['arm']); lt = .50 + .30 * NA[:, 2] + .14 * S(-.2, .6, NA[:, 1]); h = t * (1 - limb) + limb * lt + .055 * n1 + .050 * n2 + .025 * n3
    C = mix(P['cream'] * one, P['sand'], .85 * S(.06, .26, h)); C = mix(C, P['tan'], .85 * S(.22, .40, h)); C = mix(C, P['umber'], .92 * S(.36, .56, h)); C = mix(C, P['bark'], .88 * S(.54, .86, h))
    # straw blotches with ragged edges, largest on the flank, joining into bars on the tail
    q = noise(W * [1, .8, 1], .235, 71, 2) + .42 * noise(W, .085, 72, 2) + .14 * n3; bl = S(.10, .24, q); on = S(.26, .42, h) * S(1.08, .84, h) * (1 - .45 * limb); C = mix(C, P['straw'], .74 * bl * on); C = mix(C, P['clay'], .34 * S(.02, .10, q) * S(.22, .12, q) * on); C = mix(C, P['dark'], .45 * S(-.02, -.22, q) * on)
    bar = S(.0, .7, np.cos(2 * np.pi * (x / .335 + .35 * n1 + .16 * n2)) + .35 * n3) * S(-.55, -1.2, x); C = mix(C, P['dark'], .72 * bar * S(.22, .48, t + .08 * n2)); C = mix(C, P['straw'], .30 * (1 - bar) * S(-.7, -1.3, x) * S(.35, .55, t) * S(1.0, .8, t))
    C = mix(C, P['dark'], .30 * S(.12, .05, rnd) * S(.25, .5, h)); C = mix(C, P['pale'], .16 * S(.88, .97, rnd) * S(.3, .5, h)); ink = limb * S(.30, .10, z + .06 * n2 + .02 * n3); C = mix(C, P['dark'], .74 * ink * S(-.4, .3, NA[:, 2]))
    # sail: carries the back's brown up, then opens to clay and straw between dark spines; a narrow dark rim, and soft dark clouds so the two faces are not flat
    f, n, sl = Z['f'], Z['n'], Z['sail']; g = f + .07 * n1 + .05 * n2 + .02 * n3; rib = np.cos(2 * np.pi * n); two = noise(np.c_[n * .20, z * .45, np.sign(V[:, 1]) * .8], .30, 81, 2)
    B = mix(P['bark'] * one, P['umber'], S(.02, .20, g)); B = mix(B, P['clay'], .80 * S(.20, .48, g)); B = mix(B, P['straw'], .90 * S(.44, .74, g)); B = mix(B, P['pale'], .55 * S(.74, .92, g))
    B = mix(B, P['umber'], .80 * S(.10, .75, rib + .25 * n3) * S(1.05, .55, g)); B = mix(B, P['bark'], .62 * S(.62, .97, rib) * S(.05, .3, f)); B = mix(B, P['dark'], .55 * S(.06, .40, two) * S(.10, .28, g) * S(.88, .66, g)); B = mix(B, P['bark'], .82 * S(.945, .985, f + .010 * n3))
    B = B * (1 + .12 * noise(np.c_[n * 1.3, z * .5, 0 * z], .12, 83, 2))[:, None]; C = mix(C, B, sl)
    # head: dark cap and mask through the eye, straw cheek and lip, pale throat
    fc = np.minimum.reduce([G[k] for k in SKULLISH]); hd = S(.05, .0, fc) * S(1160, 960, u + 40 * n2); ey = np.interp(u, [0, 300, 700, 1000], [96, 150, 236, 230]); q = v - ey + 26 * n2 + 10 * n3; Hc = mix(P['cream'] * one, P['sand'], .7 * S(-190, -60, q)); Hc = mix(Hc, P['tan'], .8 * S(-90, -10, q)); Hc = mix(Hc, P['umber'], .9 * S(-26, 34, q)); Hc = mix(Hc, P['bark'], .85 * S(30, 120, q))
    Hc = mix(Hc, P['straw'], .55 * S(.08, .26, noise(W, .15, 74, 2) + .3 * n3) * S(-70, 10, q) * S(150, 60, q)); Hc = mix(Hc, P['clay'], .40 * S(60, 15, np.abs(q + 40)) * S(120, 260, u)); Hc = mix(Hc, P['dark'], .34 * S(.14, .05, rnd)); Hc = mix(Hc, P['pale'], .14 * S(.86, .97, rnd)); C = mix(C, Hc, hd)
    r = np.hypot((u - EYE[0]) / 1.25, v - EYE[1]) * 1e-3 / ER; e = y > .05; C = mix(C, P['dark'], .78 * e * hd * S(1.95, 1.30, r + .22 * n2)); C = mix(C, P['straw'], .30 * e * hd * S(1.40, 1.24, r) * S(1.02, 1.12, r)); C = mix(C, P['dark'], .62 * e * hd * S(34, 10, np.abs(v - np.interp(u, [500, 792, 1000], [250, 350, 330]) + 12 * n2)) * S(480, 620, u) * S(1060, 960, u))
    C = mix(C, P['dark'], .7 * S(40, 18, np.hypot(u - NOS[0], v - NOS[1]) + 5 * n2) * (fc < .02))
    C, wash = finish(V, F, C, c, 0 * x, .10, 1.3); line = c['line']; M = mix(P['mouth'] * one, P['throat'], S(560, 800, u)); C = mix(C, M, line); C = mix(C, P['throat'] * .35, S(.003, -.004, G['nostril']) * (u < 200))
    rough = .58 + .05 * n2 - .08 * S(.5, 1, c['bd']) + .10 * wash + .06 * sl; return np.c_[np.clip(C, 0, 1), np.clip(rough * (1 - line) + .26 * line, .2, .95)]


if __name__ == '__main__':
    D = sys.argv[1]; s, g, c = np.load(f'{D}/skin.npz'), np.load(f'{D}/groups.npz'), dict(np.load(f'{D}/cells.npz')); d = dict(s); d['C'] = skin(s['V'].astype(float), s['F'], dict(zip(g['names'], g['G'].T)), c).astype('f4'); np.savez(f'{D}/skin.npz', **d)
    paint_parts(D, PAL, ER, ((188, 120, 44), (104, 58, 24), (222, 168, 84)), pupil=(.46, .50))
