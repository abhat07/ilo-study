"""Colour by body region, computed from the shape, so it re-applies itself after any shape change.
python paint.py BUILDDIR  -> writes colour + roughness ('C') into every piece in that folder."""
import sys, numpy as np
from skin import noise, smoothstep as S
from bits import mix
from quad import finish, fold_y, lin, paint_parts
from body import SP
from head import EYE, ER, NOS, SKULLISH, skull_uv

PAL = dict(cream=lin(222, 204, 166), sand=lin(182, 156, 116), sage=lin(136, 132, 98), moss=lin(92, 96, 72), bark=lin(62, 58, 46), dark=lin(42, 40, 36), char=lin(62, 60, 56), char2=lin(112, 108, 98), pale=lin(186, 176, 150),
           ochre=lin(190, 142, 78), rust=lin(142, 74, 44), wine=lin(78, 40, 36), edge=lin(44, 34, 32), horn=lin(206, 190, 154), hornbase=lin(112, 94, 72), horntip=lin(48, 42, 38), beak=lin(74, 68, 60), beak2=lin(136, 124, 104),
           hoof=lin(94, 82, 66), hoof2=lin(178, 162, 132), mouth=lin(122, 76, 68), throat=lin(62, 32, 32), tongue=lin(142, 88, 82))


def skin(V, F, G, c):
    W, N = c['base'].astype(float), c['N'].astype(float); P, one = PAL, np.ones((len(V), 1)); A, NA = fold_y(W, N); x, y, z = A.T; u, v = skull_uv(A); Z = {k[2:]: c[k].astype(float) for k in c if k.startswith('z_')}
    n1, n2, n3 = noise(W, .55, 61, 3), noise(W, .17, 62, 3), noise(W, .045, 63, 2); low = lambda k: np.minimum.reduce([G[n] for n in G if n.startswith(k)])
    top, bot = (np.interp(x, SP[::-1, 0], SP[::-1, k]) for k in (1, 2)); t = np.clip((z - bot) / (top - bot), 0, 1.1); limb = S(.11, -.035, np.minimum.reduce([G['hind'], G['fore'], low('htoe'), low('fin')]))
    # trunk: buff belly, sandy flank, then lichen green into a bark-dark saddle under the plates
    q = np.maximum(S(-.5, -1.2, x), S(1.7, 2.2, x)); ht = S(.72, 2.05, z) * (1 - q) + (.12 + .82 * t) * q; ht = np.maximum(ht, limb * (.24 + .20 * S(-.2, .5, NA[:, 1]))) + .10 * n1 + .07 * n2 + .04 * n3
    hh = ht + .11 * S(0, .5, noise(W, .10, 73, 2)) - .11 * S(0, .5, noise(W, .13, 74, 2))
    C = mix(P['cream'] * one, P['sand'], S(.08, .30, hh)); C = mix(C, P['sage'], .88 * S(.26, .50, hh)); C = mix(C, P['moss'], .90 * S(.46, .72, hh + .08 * n1)); C = mix(C, P['bark'], .88 * S(.68, .93, hh + .06 * n2))
    # pale net-like blotches along the flank, broken by the darker green: nothing like the Triceratops's bands
    net = np.abs(noise(W, .26, 75, 2) + .35 * noise(W, .09, 76, 2)); C = mix(C, P['pale'], .50 * S(.10, .02, net) * S(.30, .45, ht) * S(.95, .70, ht) * (1 - .6 * limb))
    blot = S(.16, .34, noise(W, .20, 64, 2) + .30 * n3); C = mix(C, P['bark'], .62 * blot * S(.42, .60, ht) * (1 - .5 * limb))
    ring = S(.1, .6, np.sin(2 * np.pi * (x / .33 + .55 * n1 + .25 * n2)) + .4 * n3) * S(-.9, -1.7, x); C = mix(C, P['dark'], .72 * ring * S(.18, .45, t + .1 * n2))      # tail ends in soft dark rings
    C = mix(C, P['bark'], .5 * S(.34, .52, noise(W, .036, 66)) * S(0, .4, noise(W, .35, 67)) * S(.3, .45, ht))
    # legs darken to stone-grey feet
    legs = limb * S(1.02, .75, z); zl = z + .11 * n1 + .06 * n2 + .035 * n3; ink = legs * S(.62, .28, zl); C = mix(C, P['bark'], .45 * legs * S(.82, .55, zl) * S(.05, .3, ht)); C = mix(C, mix(P['char'] * one, P['char2'], .75 * S(-.3, .5, n2 + .5 * n3)), .88 * ink)
    C = mix(C, P['pale'], .28 * ink * S(.35, .9, c['rnd'] + .4 * n3) * S(.2, .8, NA[:, 0])); C = mix(C, P['dark'], .40 * ink * S(.22, .03, z))
    # throat armour: pale lumps on darker skin
    th = c['throat'].astype(float); C = mix(C, mix(P['moss'] * one, P['cream'], S(.30, .75, c['bd'] + .3 * (c['rnd'] - .5))), .80 * th)
    # head: dark mask from the beak through the eye, pale cheek below
    fc = np.minimum.reduce([G[k] for k in SKULLISH]); hd = S(.035, .0, fc) * S(540, 440, u + 25 * n2); Hc = mix(P['bark'] * one, P['char'], S(-.3, .4, n2 + .5 * n3)); lowr = S(26, -6, v + 9 * n2 + .02 * (u - 200)); Hc = mix(Hc, P['sage'], .55 * S(260, 430, u) * S(-.3, .4, n1 + n2 + .2))
    Hc = mix(Hc, P['cream'], .78 * lowr * S(80, 140, u)); Hc = mix(Hc, P['ochre'], .40 * np.exp(-((v - 24 - 6 * n2) / 12) ** 2) * S(110, 190, u) * S(400, 330, u)); Hc = mix(Hc, P['pale'], .24 * S(.05, .5, noise(W, .022, 71, 2))); C = mix(C, Hc, hd)
    r = np.hypot((u - EYE[0]) / 1.2, v - EYE[1]) * 1e-3 / ER; e = y > .04; C = mix(C, P['dark'], .80 * e * S(2.3, 1.4, r + .25 * n2)); C = mix(C, P['pale'], .22 * e * S(1.50, 1.20, r + .16 * n3) * S(.98, 1.06, r))
    C = mix(C, P['dark'], .80 * S(19, 11, np.hypot((u - NOS[0]) / 1.4, v - NOS[1]) + 2 * n2) * (fc < .02))
    Be = mix(P['beak'] * one, P['beak2'], .45 * S(-.4, .7, noise(A * [1, 1, .25], .010, 55, 2) + .2 * n2)); C = mix(C, Be, Z['beak'])
    # plates: skin colour climbs a little way up, then rust and ochre, a wine-dark band inside a thin pale worn edge
    f, pt, pe, pa, pid = (Z[k] for k in ('plate', 'pt', 'pe', 'pa', 'pid')); big = np.interp(pid, range(19), __import__('plates').SIZE); q = pt + .10 * n2 + .05 * n3; ed = pe / (.11 + .10 * big) + .22 * n2 + .12 * n3
    Pc = mix(P['moss'] * one, P['ochre'], S(.10, .34, q)); Pc = mix(Pc, P['rust'], .85 * S(.30, .62, q + .10 * n1)); Pc = mix(Pc, P['wine'], .90 * S(1.0, .30, ed) * S(.12, .35, q)); Pc = mix(Pc, P['edge'], .85 * S(.42, .10, ed) * S(.10, .30, q))
    Pc = mix(Pc, P['ochre'], .55 * S(.12, .40, noise(np.c_[pa * .9, pid * 3.1, pt * .30], .075, 81, 2)) * S(.25, .45, q) * S(.35, .8, ed)); Pc = mix(Pc, P['edge'], .60 * S(.30, .06, c['ves']) * S(.02, .15, pt) * S(.012, .05, pe))
    Pc = Pc * (1 + .30 * c['st'])[:, None]; Pc = mix(Pc, P['horn'], .50 * S(.010, .002, pe + .005 * n3) * S(.2, .4, pt)); C = mix(C, Pc, f * S(.0, .14, pt + .05 * n2)); C = mix(C, P['bark'], .45 * S(.035, .0, G['plate']) * (1 - f))
    sa = Z['sa']; So = mix(P['hornbase'] * one, P['horn'], S(.18, .45, sa + .05 * n2)); So = mix(So, P['horntip'], .85 * S(.74, .97, sa + .03 * n2)); C = mix(C, So * (1 + .25 * noise(np.c_[A[:, 1] * .15, A[:, 2], A[:, 0] * .4], .012, 47, 2))[:, None], Z['spike'])
    hard = np.maximum.reduce([Z['spike'], Z['beak'], .75 * f]); C, wash = finish(V, F, C, c, np.maximum(Z['spike'], np.maximum(Z['beak'], f)), .4 * f, .7); line = c['line']
    M = mix(mix(P['mouth'] * one, P['throat'], S(150, 300, u)), P['horntip'] * .5, .9 * S(130, 80, u)); # dark at the front, where a red edge between the beaks reads as a tear
    C = mix(C, M, line); C = mix(C, P['throat'] * .35, S(.002, -.003, G['nostril']) * (u < 120))
    rough = .66 + .05 * n2 - .10 * S(.5, 1, c['bd']) + .10 * wash - .20 * hard; return np.c_[np.clip(C, 0, 1), np.clip(rough * (1 - line) + .26 * line, .2, .95)]


if __name__ == '__main__':
    D = sys.argv[1]; s, g, c = np.load(f'{D}/skin.npz'), np.load(f'{D}/groups.npz'), dict(np.load(f'{D}/cells.npz')); d = dict(s); d['C'] = skin(s['V'].astype(float), s['F'], dict(zip(g['names'], g['G'].T)), c).astype('f4'); np.savez(f'{D}/skin.npz', **d)
    paint_parts(D, PAL, ER, ((214, 176, 92), (120, 78, 34), (240, 220, 150)))
