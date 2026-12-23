"""Colour by body region, computed from the shape, so it re-applies itself after any shape change.
Rust and sand like the Djadokhta dunes, dark-barred wings and tail, a dark line through the eye. No colour is known for this animal; all of it is a guess.
python paint.py BUILDDIR  -> writes colour + roughness ('C') into every piece in that folder."""
import sys, numpy as np
from skin import noise, smoothstep as S
from bits import mix
from quad import finish, fold_y, lin, paint_parts
from body import SP, vanes
from head import EYE, ER, NOS, SKULLISH, skull_uv

PAL = dict(cream=lin(230, 212, 180), sand=lin(190, 160, 124), rust=lin(142, 98, 70), umber=lin(90, 66, 54), night=lin(50, 42, 42), dark=lin(38, 34, 35), pale=lin(214, 190, 152), skin=lin(120, 108, 98), skin2=lin(78, 70, 68), leg=lin(150, 124, 88), leg2=lin(92, 78, 64),
           hoof=lin(46, 42, 42), hoof2=lin(112, 100, 88), mouth=lin(132, 82, 78), throat=lin(60, 34, 36), tongue=lin(150, 94, 92), tooth=lin(222, 210, 182))
TILE = {(0, 0): 0, (0, 1): 1, (1, 0): 2, (1, 1): 2, (2, 0): 3, (2, 1): 4, (3, 0): 5, (3, 1): 5, (4, 0): 6, (4, 1): 6, (2, 2): 7}


def tile(q):
    """Which of the eight painted feathers a blade uses."""
    if q['kind'] == 2 and q['order'] > .80: return 7
    if q['kind'] == 0: return 0 if q['order'] < 1 else 1
    if q['kind'] == 2: return 3 if int(q['order'] * 29.01) % 2 else 4
    return TILE[(q['kind'], 0)]


def feather(t, c, k):
    """Colour of one long feather: t along it, c across (-1..1), k = which tile. Used for the full-detail blades and for the small picture the light version shares."""
    P, o = PAL, np.ones((len(t), 1)); a = np.abs(c); n = noise(np.c_[t * 3, c * .5, k * 7.3 + 0 * t], .16, 31, 2); fine = noise(np.c_[t * 9 - a * 3.2, np.sign(c) * 2 + k * 5.1, 0 * t], .06, 32, 2)
    if k in (0, 1, 3, 4, 7):
        base = mix(P['umber'] * o, P['night'], S(.15, .75, t + .1 * n)); ph = (t + .10 * a + .02 * n + (.06 if k in (1, 4) else 0)) / (.235 if k > 1 else .22); bar = S(.55, .92, np.cos(2 * np.pi * ph) + .25 * n) * S(.12, .22, t) * S(.95, .84, t); C = mix(base, P['pale'], (.72 if k > 1 else .58) * bar)
        if k == 7: C = mix(C, P['dark'], S(.52, .62, t + .04 * n))
        C = mix(C, P['cream'], .55 * S(.955, .985, t))
    elif k == 6: C = mix(P['rust'] * o, P['umber'], .6 * S(.2, .8, t))
    else: C = mix(P['umber'] * o, P['rust'], S(.1, .6, t)); C = mix(C, P['night'], .55 * S(.55, .8, t) * S(.95, .88, t)); C = mix(C, P['pale'], .55 * S(.90, .97, np.maximum(t, a * .94)))
    C = C * (1 + .20 * fine)[:, None]; C = mix(C, P['pale'], .30 * S(.09, .04, a) * S(1, .6, t)); return C * (1 - .24 * S(.80, 1, a) * S(.95, .8, t))[:, None]


def skin(V, F, G, c):
    W, N = c['base'].astype(float), c['N'].astype(float); P, one = PAL, np.ones((len(V), 1)); A, NA = fold_y(W, N); x, y, z = A.T; u, v = skull_uv(A); fe, ft, fc_, fr, fid = (c[k].astype(float) for k in ('fe', 'ft', 'fc', 'fr', 'fid')); bare = c['z_bare'].astype(float); rr = np.hypot((u - EYE[0]) / 1.15, v - EYE[1]) * 1e-3 / ER; fe = fe * (fid >= 0) * np.where((y > .04) & (z > 1.8), S(1.25, 1.65, rr), 1)      # no feather markings on the bare ring round the eye: one cell there tinted half of it
    n1, n2, n3 = noise(W, .62, 61, 3), noise(W, .20, 62, 3), noise(W, .055, 63, 2); leg, arm = c['leg'].astype(float), c['arm'].astype(float); r = np.random.default_rng(4).random(int(fid.max()) + 2); jit = (r[fid.astype(int)] - .5) * fe
    top, bot = (np.interp(x, SP[::-1, 0], SP[::-1, k]) for k in (1, 2)); t = np.clip((z - bot) / (top - bot), 0, 1.1); ht = t * (1 - leg) + leg * np.interp(z, [.6, 1.0, 1.6, 2.0], [.50, .52, .55, .75]) - .16 * leg * S(.2, -.5, NA[:, 1]); ht = ht * (1 - arm) + arm * np.interp(z, [1.40, 1.62], [.84, .60]) + .07 * n1 + .05 * n2 + .15 * jit
    C = mix(P['cream'] * one, P['sand'], S(.10, .34, ht)); C = mix(C, P['rust'], .92 * S(.34, .62, ht)); C = mix(C, P['umber'], .80 * S(.66, .94, ht)); C = mix(C, P['night'], .55 * S(.90, 1.06, ht))
    # soft dark bars over back and haunch, made of whole feathers
    ph = (x + .28 * (t - .5) + .10 * n2 + .05 * jit) / np.interp(x, [-4, -1, 1, 2.3], [.42, .46, .38, .26]); bar = S(.05, .85, np.cos(2 * np.pi * ph) + .7 * jit) * S(.42, .80, t + .10 * n2 + .2 * jit) * (1 - leg) * (1 - arm) * S(2.35, 1.9, x); C = mix(C, P['night'], .62 * bar)
    # every feather: darker root, paler tip and edge
    C = mix(C, C * .62, fe * .55 * S(.55, .15, ft)); tip = fe * S(.70, .95, np.maximum(ft, np.abs(fc_) * .93)); C = mix(C, (.45 * C + .55 * P['pale']), .48 * tip * S(1.05, .4, ht)); C = mix(C, C * .78, fe * .5 * S(.10, .05, np.abs(fc_)) * S(.9, .6, ft)); C = C * (1 + .30 * jit)[:, None]
    # scaled feet and hands
    low = mix(P['leg'] * one, P['leg2'], np.clip(.55 * S(.30, .03, z) + .5 * S(-.2, .5, n2) + .35 * S(.3, .9, c['rnd'].astype(float)), 0, 1)); limbb = bare * (z < 1.6); C = mix(C, low, limbb); C = mix(C, P['skin2'], .5 * limbb * (z > .8))
    # head: rust crown, cream throat, dark line through the eye, slate snout
    fc = np.minimum.reduce([G[k] for k in SKULLISH]); hd = S(.06, .0, fc) * S(960, 800, u + 40 * n2); jt = .2 * jit; Hc = mix(P['rust'] * one, P['umber'], .55 * S(120, 185, v + 20 * n2)); lowr = S(62, 5, v - .06 * (u - 400) + 22 * n2 + 60 * jt); Hc = mix(Hc, P['cream'], .92 * lowr)
    ey = np.interp(u, [200, 430, EYE[0], 720, 900], [50, 78, EYE[1] - 4, 92, 70]); st = S(1, .5, np.abs(v - ey + 10 * n2 + 24 * jt) / np.interp(u, [200, 430, 600, 800], [16, 26, 40, 44])); Hc = mix(Hc, P['night'], .90 * st * S(220, 380, u)); Hc = mix(Hc, (.5 * Hc + .5 * P['pale']), .40 * tip); Hc = mix(Hc, Hc * .7, fe * .5 * S(.5, .1, ft))
    sn = bare * S(490, 440, u) * (z > 1.8); Sn = mix(P['skin'] * one, P['skin2'], np.clip(.75 * S(20, 75, v + 14 * n2) + .4 * S(.5, 1, c['rnd'].astype(float)), 0, 1)); Sn = mix(Sn, P['cream'], .55 * S(10, -40, v + 10 * n2) + .35 * S(250, 420, u) * S(60, 0, v)); Hc = mix(Hc, Sn, sn); C = mix(C, Hc, hd)
    e = y > .04; C = mix(C, P['dark'], .80 * e * hd * S(1.36, 1.08, rr + .10 * n2)); C = mix(C, P['dark'], .7 * S(26, 14, np.hypot(u - NOS[0], (v - NOS[1]) * 1.6) + 2 * n2) * (fc < .02))
    q = dict(c); q['bd'] = np.where(fe > .3, .62 + .3 * ft, c['bd']); q['rnd'] = np.where(fe > .3, fr, c['rnd']); C, wash = finish(V, F, C, q, 0 * x, .1, 1.7); line = c['line'].astype(float)
    M = mix(mix(P['mouth'] * one, P['throat'], S(360, 600, u)), P['dark'], .7 * S(60, 20, u)); C = mix(C, M, line); C = mix(C, P['throat'] * .35, S(.003, -.004, G['nostril']) * (u < 200))
    rough = np.where(fe > .3, .84, .62) + .05 * n2 + .06 * wash; return np.c_[np.clip(C, 0, 1), np.clip(rough * (1 - line) + .28 * line, .2, .95)]


if __name__ == '__main__':
    D = sys.argv[1]; s, g, c = np.load(f'{D}/skin.npz'), np.load(f'{D}/groups.npz'), dict(np.load(f'{D}/cells.npz')); d = dict(s); d['C'] = skin(s['V'].astype(float), s['F'], dict(zip(g['names'], g['G'].T)), c).astype('f4'); np.savez(f'{D}/skin.npz', **d)
    paint_parts(D, PAL, ER, ((204, 138, 44), (122, 62, 22), (236, 188, 92)), pupil=(.40, .40)); d = dict(np.load(f'{D}/vane.npz')); C = np.zeros((len(d['V']), 4)); K = np.array([tile(q) for q in vanes()])[d['K']]
    for k in range(8): m = K == k; C[m] = np.c_[feather(d['U'][m, 0].astype(float), d['U'][m, 1].astype(float), k), np.full(m.sum(), .72)] if m.any() else 0
    d['C'] = np.clip(C, 0, 1).astype('f4'); np.savez(f'{D}/vane.npz', **d)
