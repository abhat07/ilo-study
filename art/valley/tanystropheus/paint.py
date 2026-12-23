"""Colour by body region, computed from the shape, so it re-applies itself after any shape change.
Slate-green above and pale below with a wavering ochre line between, like a water monitor: dark from above against the lagoon, bright from below against the sky, for an animal that fishes over water. Fine broken bands on the neck and tail. No colour is known for this animal; all of it is a guess.
python paint.py BUILDDIR  -> writes colour + roughness ('C') into every piece in that folder."""
import sys, numpy as np
from skin import noise, smoothstep as S
from bits import mix
from quad import finish, fold_y, lin, paint_parts
from head import EYE, ER, NOS, SKULLISH, skull_uv

PAL = dict(cream=lin(224, 214, 184), sand=lin(188, 178, 142), ochre=lin(180, 142, 86), olive=lin(118, 122, 92), slate=lin(82, 91, 80), deep=lin(49, 57, 53), dark=lin(30, 36, 38), pale=lin(178, 188, 164),
           beak=lin(70, 66, 58), beak2=lin(140, 130, 108), hoof=lin(58, 54, 48), hoof2=lin(140, 130, 108), tooth=lin(222, 210, 178), claw=lin(52, 48, 44), claw2=lin(130, 118, 98), mouth=lin(146, 92, 86), throat=lin(60, 34, 36), tongue=lin(158, 102, 98))


def skin(V, F, G, c):
    W, N = c['base'].astype(float), c['N'].astype(float); P, one = PAL, np.ones((len(V), 1)); A, NA = fold_y(W, N); x, y, z = A.T; u, v = skull_uv(A); Z = {k[2:]: c[k].astype(float) for k in c if k.startswith('z_')}; rnd, s, t = c['rnd'], Z['s'], Z['t']
    n1, n2, n3 = noise(W, .62, 61, 3), noise(W, .20, 62, 3), noise(W, .055, 63, 2); limb = np.maximum(Z['leg'], Z['arm']); lt = .52 + .34 * NA[:, 2] + .10 * S(-.2, .6, NA[:, 1])
    h = t * (1 - limb) + limb * lt + .050 * n1 + .045 * n2 + .022 * n3; edge = .47 + .035 * np.sin(2 * np.pi * (s + .12 * n1) / .62)                # where dark meets pale: a slow wave along the body
    C = mix(P['cream'] * one, P['sand'], .75 * S(.10, .40, h)); C = mix(C, P['olive'], .85 * S(edge - .05, edge + .05, h)); C = mix(C, P['slate'], .92 * S(edge + .03, edge + .16, h)); C = mix(C, P['deep'], .70 * S(.80, .97, h))
    C = mix(C, P['ochre'], .62 * S(.066, .012, np.abs(h - edge + .018 + .02 * n1)) * S(-4.6, -3, x) * (1 - .6 * limb) * S(-.55, .25, n1 + .8 * n2))
    # bands: close and broken on the neck and tail, only a hint on the trunk
    ph = s / .30 + .75 * noise(A, .9, 75, 2) + .22 * n2 + .05 * n3 - .30 * (h - .6); bar = S(.05, .80, np.cos(2 * np.pi * ph) + .55 * n2 + .22 * n3); on = np.clip(S(2.3, 3.3, x) + S(-.4, -1.4, x) + .30, 0, 1) * (1 - limb)
    C = mix(C, P['deep'], .72 * bar * on * S(edge - .02, edge + .12, h + .05 * n2)); C = mix(C, P['slate'], .50 * bar * on * S(.16, .34, h) * S(edge, edge - .06, h)); C = mix(C, P['pale'], .26 * (1 - bar) * on * S(edge + .06, edge + .16, h) * S(.93, .80, h))
    # single light and dark scales, pale spots along the flank
    C = mix(C, P['pale'], .20 * S(.88, .97, rnd) * S(edge, edge + .1, h)); C = mix(C, P['dark'], .34 * S(.12, .05, rnd) * S(.25, .5, h)); sp = noise(np.c_[A[:, 0], A[:, 1] * .7, A[:, 2]], .115, 74, 1); C = mix(C, P['pale'], .34 * S(.36, .60, sp) * S(edge + .04, edge + .10, h) * S(.90, .80, h) * S(3.0, 2.2, x) * S(-1.6, -.6, x) * (1 - .4 * limb))
    lb = S(.2, .75, np.cos(2 * np.pi * (z + .25 * x + .05 * n2) / .155)); C = mix(C, P['deep'], .50 * limb * lb * S(.45, .62, lt + .1 * n2)); ink = limb * S(.24, .08, z + .05 * n2); C = mix(C, P['dark'], .60 * ink * S(-.3, .4, NA[:, 2]))
    # head: dark cap, ochre stripe behind the eye, pale lips and throat
    fc = np.minimum.reduce([G[k] for k in SKULLISH]); hd = S(.05, .0, fc) * S(780, 640, u + 30 * n2); ey = np.interp(u, [0, 200, 400, 700], [22, 30, 46, 40]); q = v - ey + 9 * n2 + 4 * n3; Hc = mix(P['cream'] * one, P['sand'], .6 * S(-60, 0, q)); Hc = mix(Hc, P['olive'], .8 * S(-14, 8, q)); Hc = mix(Hc, P['slate'], .92 * S(2, 34, q)); Hc = mix(Hc, P['deep'], .6 * S(40, 90, q))
    Hc = mix(Hc, P['ochre'], .80 * S(17, 6, np.abs(q + 4)) * S(300, 480, u)); Hc = mix(Hc, P['pale'], .16 * S(.84, .96, rnd) * S(0, 30, q)); Hc = mix(Hc, P['dark'], .36 * S(.14, .05, rnd)); C = mix(C, Hc, hd)
    r = np.hypot((u - EYE[0]) / 1.2, v - EYE[1]) * 1e-3 / ER; e = y > .04; C = mix(C, P['dark'], .72 * e * hd * S(1.75, 1.25, r + .18 * n2)); C = mix(C, P['ochre'], .34 * e * hd * S(1.42, 1.24, r) * S(1.02, 1.12, r)); C = mix(C, P['dark'], .6 * e * hd * S(12, 3, np.abs(v - np.interp(u, [150, 350], [38, 62]) + 5 * n2)) * S(130, 190, u) * S(370, 330, u))
    C = mix(C, P['dark'], .7 * S(26, 12, np.hypot(u - NOS[0], (v - NOS[1]) * 1.4) + 3 * n2) * (fc < .02))
    C, wash = finish(V, F, C, c, 0 * x, .13, 1.3); line = c['line']; M = mix(P['mouth'] * one, P['throat'], S(300, 460, u)); C = mix(C, M, line); C = mix(C, P['throat'] * .35, S(.003, -.004, G['nostril']) * (u < 200))
    rough = .60 + .05 * n2 - .10 * S(.5, 1, c['bd']) + .10 * wash - .05 * hd; return np.c_[np.clip(C, 0, 1), np.clip(rough * (1 - line) + .26 * line, .2, .95)]


if __name__ == '__main__':
    D = sys.argv[1]; s, g, c = np.load(f'{D}/skin.npz'), np.load(f'{D}/groups.npz'), dict(np.load(f'{D}/cells.npz')); d = dict(s); d['C'] = skin(s['V'].astype(float), s['F'], dict(zip(g['names'], g['G'].T)), c).astype('f4'); np.savez(f'{D}/skin.npz', **d)
    paint_parts(D, PAL, ER, ((176, 132, 58), (92, 66, 30), (214, 176, 98)), pupil=(.46, .50))
