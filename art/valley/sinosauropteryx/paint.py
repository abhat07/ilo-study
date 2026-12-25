"""Colour by body region, computed from the shape, so it re-applies itself after any shape change.
Known better than for almost any dinosaur: chestnut bands on the tail from the pigment grains (Zhang and others 2010), and the mask, the pale throat and belly and the band widths from the pigment left in three fossils (Smithwick and others 2017, whose drawing gives every edge here). Skin, eye and the exact shade are guesses.
python paint.py BUILDDIR  -> writes colour + roughness ('C') into every piece in that folder."""
import sys, numpy as np
from skin import noise, smoothstep as S
from bits import mix
from quad import finish, fold_y, lin, paint_parts
from body import along, brown, vanes
from head import EYE, ER, H_, NOS, SKULLISH, near, skull_uv

PAL = dict(cream=lin(233, 226, 209), buff=lin(203, 187, 160), rust=lin(134, 90, 58), rust2=lin(88, 59, 42), gold=lin(172, 126, 84), dark=lin(50, 32, 24), leg=lin(128, 118, 98), leg2=lin(80, 74, 64), snout=lin(214, 200, 178), hoof=lin(66, 58, 52), hoof2=lin(168, 154, 130), mouth=lin(176, 112, 104), throat=lin(84, 46, 46), tongue=lin(182, 118, 112), tooth=lin(232, 222, 196))


def tile(q):
    """Which of the eight painted locks a loose lock uses: 0-3 chestnut, 4-7 white, by the band at its root."""
    r = np.array([q['root']]) * [1, 0, 1]; s, t, _ = along(r); arm = q['root'][2] < 1.6 and q['root'][0] > .9; return int(q['order'] * 3.999) + (0 if arm or brown(s, t)[0] else 4)


def feather(t, c, k):
    """Colour of one loose lock: t along it, c across (-1..1), k = which tile. Used for the full-detail locks and for the small picture the light version shares."""
    P, o = PAL, np.ones((len(t), 1)); st = noise(np.c_[t * .5, c * 1.6, k * 5.1 + 0 * t], .085, 32, 3); root, tip = ('rust2', 'rust') if k < 4 else ('buff', 'cream'); C = mix(P[root] * o, P[tip], S(.0, .45, t)); C = mix(C, P['gold' if k < 4 else 'cream'], .35 * S(.6, 1, t)); return C * (1 + .24 * st + .10 * (k % 4 / 3 - .5))[:, None] * (1 - .20 * S(.7, 1, np.abs(c)))[:, None]


def skin(V, F, G, c):
    W, N = c['base'].astype(float), c['N'].astype(float); P, one = PAL, np.ones((len(V), 1)); A, NA = fold_y(W, N); x, y, z = A.T; u, v = skull_uv(A); fe, ft, fc_, fr, fid, s, t = (c[k].astype(float) for k in ('fe', 'ft', 'fc', 'fr', 'fid', 's', 't')); bare = c['z_bare'].astype(float); fe = fe * (fid >= 0); hz = near(A); fc = np.minimum.reduce([G[k] for k in SKULLISH]); hdz = S(.05, .0, fc) * hz * S(900, 820, u)
    n1, n2, n3 = noise(W, .80, 61, 3), noise(W, .24, 62, 3), noise(W, .06, 63, 2); leg, arm = c['leg'].astype(float), c['arm'].astype(float); r = np.random.default_rng(4).random(int(fid.max()) + 2); jit = (r[fid.astype(int)] - .5) * fe
    # where the pigment is. Each lock takes the colour of the place it grows from, so every edge is as ragged as fur
    f = fid.astype(int); L = f >= 0; b = np.zeros(len(V)); m = f.max() + 1; key = np.where(L, ft, 9); o = np.lexsort((key, f)); o = o[L[o]]; first = np.unique(f[o], return_index=True)[1]; at = np.zeros(m, int); at[f[o][first]] = o[first]; R = np.where(L, at[np.maximum(f, 0)], np.arange(len(V)))      # the point nearest each lock's root
    sR = s[R] - .035 * L      # a lock's colour begins a little behind its root
    tR, uR, vR, zR = t[R], u[R], v[R], z[R]; b = brown(sR, tR + .05 * n2[R]).astype(float)
    haunch = leg[R] * S(-.60, -.25, NA[R, 1] + .20 * S(1.0, 1.4, zR)); b = np.maximum(b, haunch > .45); b = np.maximum(b, arm[R] > .22); b = b * (1 - .75 * leg[R] * (NA[R, 1] < -.45) * (zR > 1.0))
    # head: mask from in front of the eye over the crown and down behind it to the back of the jaw; a white stripe; then the nape
    e = vR - 132; mask = (uR > 330 + .55 * np.abs(e + 6)) & (vR > np.interp(uR, [330, 400, 500, 600, 680, 760], [118, 74, 52, 22, -26, -40])) & (uR < np.interp(vR, [-40, 20, 90, 170, 230], [742, 716, 670, 640, 640])); nape = (vR > np.interp(uR, [640, 700, 760, 860, 980], [250, 150, 96, 50, 20])) & (uR > np.interp(vR, [60, 120, 170, 240], [800, 750, 712, 690])); H = (mask | nape).astype(float); hh = hdz[R]; b = np.where(hh > .5, H, b)
    shade = np.clip(.45 + .8 * jit + .5 * n1 + .5 * n2 + .35 * S(.6, 1., t) * (1 - leg), 0, 1); B = mix(P['rust'] * one, P['rust2'], .62 * shade); B = mix(B, P['gold'], .30 * S(.5, 1.0, ft) * fe); wht = mix(P['cream'] * one, P['buff'], np.clip(.30 + .6 * jit + .5 * n2 + .35 * S(.25, .0, t), 0, 1) * .6); C = mix(wht, B, b)
    # the pale underside of the tail darkens towards the end
    C = mix(C, P['rust'], .55 * S(-2.6, -4.2, s) * S(.16, .02, t + .3 * jit) * (1 - b))
    # every lock: darker root, paler end, fine strands along it
    strand = noise(np.c_[ft * .8, fc_ * .9, fid * 1.71], .075, 5, 3) * fe; C = mix(C, C * .62, fe * .55 * S(.42, .08, ft)); C = C * (1 + .20 * jit + .34 * strand)[:, None]; C = mix(C, C * .66, fe * .45 * S(.72, 1., np.abs(fc_))); C = mix(C, C * .78, c['fe'].astype(float) * (fid < 0))
    # bare shanks, feet and hands; bare snout tip and lips
    low = mix(P['leg'] * one, P['leg2'], np.clip(.40 * S(.36, .04, z) + .45 * S(-.2, .5, n2) + .35 * S(.3, .9, c['rnd'].astype(float)), 0, 1)); C = mix(C, low, bare * ~hz)
    Hc = mix(P['snout'] * one, P['buff'], np.clip(.5 * S(-.3, .6, n2) + .3 * S(.4, 1, c['rnd'].astype(float)) + .3 * S(40, 90, v), 0, 1)); Hc = mix(Hc, P['rust2'], S(2.3, 1.7, np.hypot((u - EYE[0]) / 1.15, v - EYE[1]) * 1e-3 / ER)); C = mix(C, Hc, hdz * bare)
    rr = np.hypot((u - EYE[0]) / 1.15, v - EYE[1]) * 1e-3 / ER; C = mix(C, P['dark'], .93 * (y > .05) * hz * S(1.36, 1.06, rr + .10 * n2) * S(.05, 0, fc)); C = mix(C, P['dark'], .75 * S(30, 14, np.hypot((u - NOS[0]) * 1.1, (v - NOS[1]) * .9) + 2 * n2) * (fc < .02) * hz)
    q = dict(c); q['bd'] = np.where(fe > .3, .55 + .4 * ft, c['bd']); q['rnd'] = np.where(fe > .3, fr, c['rnd']); C, wash = finish(V, F, C, q, 0 * x, .1, 1.5); line = c['line'].astype(float)
    M = mix(P['mouth'] * one, P['throat'], S(380, 640, u)); C = mix(C, M, line); C = mix(C, P['throat'] * .35, S(.003, -.004, G['nostril']) * (u < 200) * hz)
    rough = np.where(fe > .3, .90, .64) + .05 * n2 + .06 * wash; return np.c_[np.clip(C, 0, 1), np.clip(rough * (1 - line) + .28 * line, .2, .95)]


if __name__ == '__main__':
    D = sys.argv[1]; s, g, c = np.load(f'{D}/skin.npz'), np.load(f'{D}/groups.npz'), dict(np.load(f'{D}/cells.npz')); d = dict(s); d['C'] = skin(s['V'].astype(float), s['F'], dict(zip(g['names'], g['G'].T)), c).astype('f4'); np.savez(f'{D}/skin.npz', **d)
    paint_parts(D, PAL, ER, ((84, 52, 28), (44, 26, 16), (112, 74, 38)), look=(.16, .97, -.04), pupil=(.40, .40)); d = dict(np.load(f'{D}/vane.npz')); C = np.zeros((len(d['V']), 4)); K = np.array([tile(q) for q in vanes()])[d['K']]
    for k in range(8): m = K == k; C[m] = np.c_[feather(d['U'][m, 0].astype(float), d['U'][m, 1].astype(float), k), np.full(m.sum(), .86)] if m.any() else 0
    d['C'] = np.clip(C, 0, 1).astype('f4'); np.savez(f'{D}/vane.npz', **d)
