"""Colour by body region, computed from the shape, so it re-applies itself after any shape change.
Bark and dead leaves for a forest animal: dark umber back, warm grey belly, buff throat, bare slate face with a dull ochre cheek. No colour is known; all of it is a guess.
python paint.py BUILDDIR  -> writes colour + roughness ('C') into every piece in that folder."""
import sys, numpy as np
from skin import noise, smoothstep as S
from bits import mix
from quad import finish, fold_y, lin, paint_parts
from body import vanes
from head import EYE, ER, NOS, SKULLISH, skull_uv

PAL = dict(buff=lin(204, 182, 146), ash=lin(150, 136, 118), moss=lin(118, 100, 74), umber=lin(84, 66, 50), night=lin(46, 39, 36), dark=lin(38, 35, 36), pale=lin(196, 176, 142), skin=lin(116, 112, 110), skin2=lin(70, 70, 74), ochre=lin(170, 112, 62), horn=lin(120, 106, 86), horn2=lin(58, 50, 46), leg=lin(104, 98, 92), leg2=lin(64, 60, 60),
           hoof=lin(54, 47, 43), hoof2=lin(138, 122, 98), mouth=lin(132, 82, 78), throat=lin(60, 34, 36), tongue=lin(150, 94, 92), tooth=lin(222, 210, 182))


def tile(q):
    """Which of the eight painted locks a loose lock uses: four for the arm, four for the tail."""
    return (0 if q['kind'] == 0 else 4) + int(q['order'] * 3.999)


def feather(t, c, k):
    """Colour of one loose lock: t along it, c across (-1..1), k = which tile. Used for the full-detail blades and for the small picture the light version shares."""
    P, o = PAL, np.ones((len(t), 1)); n = noise(np.c_[t * .7, c * .9, k * 7.3 + 0 * t], .16, 31, 2); st = noise(np.c_[t * .5, c * 1.6, k * 5.1 + 0 * t], .085, 32, 3)
    root, mid_, tip = (('umber', 'moss', 'pale') if k < 4 else ('night', 'umber', 'ash')); C = mix(P[root] * o, P[mid_], S(.05, .5, t + .12 * n)); C = mix(C, P[tip], (.45 + .12 * (k % 4)) * S(.55, .95, t + .12 * n)); C = C * (1 + .34 * st + .06 * (k % 4 - 1.5))[:, None]; return C * (1 - .28 * S(.7, 1, np.abs(c)))[:, None]


def skin(V, F, G, c):
    W, N = c['base'].astype(float), c['N'].astype(float); P, one = PAL, np.ones((len(V), 1)); A, NA = fold_y(W, N); x, y, z = A.T; u, v = skull_uv(A); fe, ft, fc_, fr, fid, s, t = (c[k].astype(float) for k in ('fe', 'ft', 'fc', 'fr', 'fid', 's', 't')); bare = c['z_bare'].astype(float); fe = fe * (fid >= 0)
    n1, n2, n3 = noise(W, .80, 61, 3), noise(W, .26, 62, 3), noise(W, .07, 63, 2); leg, arm = c['leg'].astype(float), c['arm'].astype(float); r = np.random.default_rng(4).random(int(fid.max()) + 2); jit = (r[fid.astype(int)] - .5) * fe
    ht = t * (1 - leg) + leg * np.interp(z, [.9, 1.5, 2.0, 2.5], [.42, .40, .44, .55]) - .10 * leg * S(.2, -.5, NA[:, 1]); ht = ht * (1 - arm) + arm * np.interp(z, [1.5, 1.9, 2.4], [.66, .58, .50]) + .08 * n1 + .07 * n2 + .20 * jit
    C = mix(P['ash'] * one, P['moss'], S(.08, .38, ht)); C = mix(C, P['umber'], .92 * S(.36, .70, ht)); C = mix(C, P['night'], .70 * S(.74, 1.02, ht))
    # neck: buff throat fading up into the dark back of the neck; a few pale smudges over flank and haunch
    nk = S(1.7, 2.7, s) * (1 - arm); C = mix(C, P['buff'], .82 * nk * S(.62, .22, t + .07 * n2 + .12 * jit)); C = mix(C, P['umber'], .45 * nk * S(.55, .85, t + .1 * n2))
    sm = S(.18, .60, n2 + .5 * n1 + .7 * jit) * S(.22, .42, t) * S(.90, .66, t) * S(-2.4, -1.0, s) * S(2.0, 1.2, s) * (1 - arm) * (1 - leg * .5); C = mix(C, P['pale'], .34 * sm)
    band = S(.35, .8, np.cos(2 * np.pi * (s + .10 * n2 + .08 * jit) / .62)) * S(-1.5, -2.3, s) * S(.25, .5, t); C = mix(C, P['night'], .55 * band); C = mix(C, P['night'], .55 * S(-3.3, -3.9, s))
    # every lock: dark root, paler end, fine strands along it
    strand = noise(np.c_[ft * .8, fc_ * .9, fid * 1.71], .075, 5, 3) * fe; C = mix(C, C * .50, fe * .62 * S(.50, .10, ft)); C = mix(C, .50 * C + .50 * P['pale'], .50 * fe * S(.60, 1.0, ft) * S(1.1, .5, ht)); C = C * (1 + .34 * jit + .42 * strand)[:, None]; C = mix(C, C * .55, fe * .5 * S(.72, 1., np.abs(fc_)))
    C = mix(C, C * .55, c['fe'].astype(float) * (fid < 0))                                                                     # undercoat, where no lock lies
    # bare lower legs and hands
    low = mix(P['leg'] * one, P['leg2'], np.clip(.55 * S(.40, .04, z) + .5 * S(-.2, .5, n2) + .4 * S(.3, .9, c['rnd'].astype(float)), 0, 1)); C = mix(C, low, bare * (z < 2.2))
    # bare face: slate, darker on top, dull ochre behind the eye and along the cheek, horn beak
    fc = np.minimum.reduce([G[k] for k in SKULLISH]); hz = z > 3.5; hd = S(.06, .0, fc) * hz * bare; Hc = mix(P['skin'] * one, P['skin2'], np.clip(.75 * S(40, 130, v + 20 * n2) + .35 * S(.5, 1, c['rnd'].astype(float)) + .2 * n2, 0, 1)); Hc = mix(Hc, P['ochre'], .62 * S(1, .35, np.hypot((u - 470) / 130, (v - 34 - .12 * (u - 470)) / 46) + .5 * n3) ); Hc = mix(Hc, P['buff'], .40 * S(-20, -90, v + 14 * n2))
    bk = c['z_beak'].astype(float); Bk = mix(P['horn'] * one, P['horn2'], np.clip(S(-10, 70, v) + .35 * n3, 0, 1)); Hc = mix(Hc, Bk, bk); C = mix(C, Hc, hd)
    rr = np.hypot((u - EYE[0]) / 1.15, v - EYE[1]) * 1e-3 / ER; C = mix(C, P['dark'], .55 * (y > .04) * hz * S(1.30, 1.02, rr + .10 * n2) * S(.06, 0, fc)); C = mix(C, P['dark'], .7 * S(30, 14, np.hypot((u - NOS[0]) * .7, (v - NOS[1]) * 1.6) + 2 * n2) * (fc < .02) * hz)
    q = dict(c); q['bd'] = np.where(fe > .3, .55 + .4 * ft, c['bd']); q['rnd'] = np.where(fe > .3, fr, c['rnd']); C, wash = finish(V, F, C, q, 0 * x, .1, 1.7); line = c['line'].astype(float)
    M = mix(P['mouth'] * one, P['throat'], S(180, 330, u)); C = mix(C, M, line * S(60, 130, u + 30 * n3)); C = mix(C, P['throat'] * .35, S(.003, -.004, G['nostril']) * (u < 200) * hz)
    rough = np.where(fe > .3, .88, .64) + .05 * n2 + .06 * wash - .22 * bk * hd; return np.c_[np.clip(C, 0, 1), np.clip(rough * (1 - line) + .28 * line, .2, .95)]


if __name__ == '__main__':
    D = sys.argv[1]; s, g, c = np.load(f'{D}/skin.npz'), np.load(f'{D}/groups.npz'), dict(np.load(f'{D}/cells.npz')); d = dict(s); d['C'] = skin(s['V'].astype(float), s['F'], dict(zip(g['names'], g['G'].T)), c).astype('f4'); np.savez(f'{D}/skin.npz', **d)
    paint_parts(D, PAL, ER, ((150, 92, 40), (92, 52, 24), (186, 132, 66)), pupil=(.46, .46)); d = dict(np.load(f'{D}/vane.npz')); C = np.zeros((len(d['V']), 4)); K = np.array([tile(q) for q in vanes()])[d['K']]
    for k in range(8): m = K == k; C[m] = np.c_[feather(d['U'][m, 0].astype(float), d['U'][m, 1].astype(float), k), np.full(m.sum(), .84)] if m.any() else 0
    d['C'] = np.clip(C, 0, 1).astype('f4'); np.savez(f'{D}/vane.npz', **d)
