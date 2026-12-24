"""Colour by body region, computed from the shape, so it re-applies itself after any shape change.
Where it was dark and where pale follows the Frankfurt fossil (Vinther and others 2016): dark back, the change to pale low on the side, pale belly and under the tail, chest darker than the belly, dark face, cheek horns, ankles and sitting pad, dark spots on the shoulder,
a net on the outside of the back leg and bars inside it. The exact browns are a guess.
python paint.py BUILDDIR  -> writes colour + roughness ('C') into every piece in that folder."""
import sys, numpy as np
from skin import noise, smoothstep as S
from bits import mix
from quad import finish, fold_y, lin, paint_parts
from body import SP, vanes
from head import EYE, ER, NOS, SKULLISH, near, skull_uv

PAL = dict(cream=lin(196, 180, 150), buff=lin(166, 142, 108), tawny=lin(120, 93, 69), umber=lin(76, 59, 47), dark=lin(43, 37, 33), ink=lin(36, 32, 31), ash=lin(118, 104, 90), sheath=lin(52, 47, 44), sheath2=lin(126, 114, 98), beak=lin(112, 98, 78), beak2=lin(168, 148, 114),
           hoof=lin(44, 40, 38), hoof2=lin(96, 86, 74), mouth=lin(150, 88, 80), throat=lin(78, 34, 34), tongue=lin(168, 98, 92), quill=lin(66, 54, 42), quill2=lin(150, 130, 98))


def tile(q):
    """Which of the eight painted bristles this one uses."""
    return int(q['order'] * 97) % 8


def feather(t, c, k):
    """Colour of one bristle: t along it, c across (-1..1). Dark at the root, horn-coloured towards the tip."""
    o = np.ones((len(t), 1)); n = noise(np.c_[t * .8, 0 * t, k * 7.3 + 0 * t], .2, 31, 2); return mix(PAL['quill'] * o, PAL['quill2'] * (.82 + .05 * k), S(.05, .75, t + .12 * n)) * (1 - .25 * np.abs(c))[:, None]


def skin(V, F, G, c):
    W, N = c['base'].astype(float), c['N'].astype(float); P, one = PAL, np.ones((len(V), 1)); A, NA = fold_y(W, N); x, y, z = A.T; u, v = skull_uv(A); Z = {k[2:]: c[k].astype(float) for k in c if k.startswith('z_')}; hz = near(A)      # the pattern differs slightly on each side; the shape does not
    n1, n2, n3 = noise(W, .55, 61, 3), noise(W, .17, 62, 3), noise(W, .05, 63, 2); low = lambda k: np.minimum.reduce([G[n] for n in G if n.startswith(k)]); top, bot = (np.interp(x, SP[::-1, 0], SP[::-1, k]) for k in (1, 2)); t = np.clip((z - bot) / (top - bot), 0, 1.1); rnd = c['rnd']
    leg = S(.10, -.04, np.minimum(G['hind'], low('toe'))) * S(1.75, 1.35, z); arm = S(.06, -.02, np.minimum(G['arm'], low('fin'))) * S(1.45, 1.20, z); limb = np.maximum(leg, arm)
    # trunk: pale belly, a quick change low on the side, tawny flank, dark back
    up = S(1.55, 1.95, x); ht = t * (1 - up) + S(1.10, 2.30, z - .45 * (x - 1.9)) * up; chest = S(1.20, 1.55, x) * S(1.75, 1.45, z); ht = np.maximum(ht, chest * .27); ht = np.maximum(ht, leg * (.44 + .10 * S(.0, .6, NA[:, 1])) * S(-.25, .15, NA[:, 1])); ht = np.maximum(ht, leg * np.interp(z, [.15, .42, .75, 1.2], [.40, .30, .17, .10])); ht = ht * (1 - arm) + arm * (.36 + .16 * S(-.2, .5, NA[:, 1]))
    ht = ht + .055 * n1 + .050 * n2 + .040 * n3 + .05 * (rnd - .5); C = mix(P['cream'] * one, P['buff'], S(.08, .20, ht)); C = mix(C, P['tawny'], .94 * S(.19, .36, ht)); C = mix(C, P['umber'], .92 * S(.36, .62, ht)); C = mix(C, P['dark'], .80 * S(.60, .94, ht + .06 * n1))
    # dense freckling: single scales and small groups darker than their neighbours, thicker towards the back, and a few paler ones
    fr = S(.10, .42, noise(W, .040, 66) + .55 * (rnd - .5) + .25 * n2) * S(.16, .40, ht); C = mix(C, P['dark'], .52 * fr); C = mix(C, P['buff'], .34 * S(.60, .92, rnd + .25 * n3) * S(-.05, .4, noise(W, .30, 67)) * S(.22, .36, ht) * S(.95, .7, ht))
    lat = 1 - np.clip(t, 0, 1); ph = x / np.interp(x, [-3.8, -1.6, 0, 1.6], [.24, .34, .44, .46]) + .60 * noise(W, .7, 64, 2) + .28 * noise(W, .30, 75, 2) + .35 * lat + .2 * np.sign(W[:, 1]) * S(.0, .1, y); C = mix(C, P['dark'], .34 * S(.15, .85, np.sin(2 * np.pi * ph) + .4 * n2) * S(.42, .72, t) * (1 - limb) * (1 - up))      # faint, broken shading over the back
    # legs: a net of dark lines outside, bars inside, dark ankles and feet
    q = np.c_[W[:, 0], W[:, 1] * .4, W[:, 2]]; net = np.minimum(np.abs(noise(q, .115, 81, 1)), np.abs(noise(q + 7.3, .115, 82, 1))); thigh = S(.05, -.03, G['hind']) * S(.55, .75, z) * S(1.85, 1.45, z) * S(.50, .20, x); C = mix(C, P['dark'], .66 * thigh * S(.1, .5, NA[:, 1]) * S(.085, .02, net))
    bars = np.sin(2 * np.pi * (z + .35 * x + .05 * n2) / .125); C = mix(C, P['umber'], .62 * leg * S(-.15, -.55, NA[:, 1]) * S(.25, .7, bars) * S(.52, .66, z)); an = leg * np.exp(-((z - .47) / .13) ** 2); C = mix(C, P['dark'], .70 * an * S(-.5, .1, n2 + .4)); C = mix(C, P['dark'], .62 * leg * S(.34, .12, z + .06 * n2)); C = mix(C, P['dark'], .55 * arm * S(.86, .62, z + .05 * n2) )
    C = mix(C, P['ash'], .22 * limb * S(.30, .10, z) * S(.6, .95, rnd)); pad = np.exp(-((x + .48) / .26) ** 2) * S(1.36, 1.25, z) * S(.26, .12, y); C = mix(C, P['ink'], .72 * pad); C = mix(C, P['ink'], .86 * Z['lump'] * S(-.6, .0, n3 + .3))
    # head: dark mask in front of the eye, over the cheek horn and along the lower jaw; tawny behind it, paler throat
    fc = np.where(hz, np.minimum.reduce([G[k] for k in SKULLISH]), 1.); um = u + 34 * n1 + 24 * n2 + 9 * n3; hd = S(.06, .0, fc) * S(830, 700, um); Hc = mix(P['tawny'] * one, P['umber'], S(210, 330, v + 30 * n2)); Hc = mix(Hc, P['buff'], .75 * S(-70, -160, v + 26 * n2) * S(250, 380, um)); Hc = mix(Hc, P['dark'], .45 * S(.05, .4, noise(W, .036, 71, 2) + .4 * (rnd - .5)))
    mask = np.maximum(S(400, 330, um) * S(-150, -60, v + 22 * n2), .92 * np.exp(-(((um - 520) / 130) ** 2 + ((v - 96) / 84) ** 2) ** 1.4)); Hc = mix(Hc, P['ink'], .80 * mask * S(-.9, -.1, n2 + .3 * n3)); jw = np.exp(-(((um - 330) / 150) ** 2 + ((v + 110) / 62) ** 2) ** 1.5) * Z['jaw']; Hc = mix(Hc, P['dark'], .62 * jw); C = mix(C, Hc, hd)
    r = np.hypot((u - EYE[0]) / 1.15, v - EYE[1]) * 1e-3 / ER; e = hz * (y > .08); C = mix(C, P['ink'], .80 * e * S(2.1, 1.4, r + .25 * n2)); C = mix(C, P['buff'], .30 * e * S(1.46, 1.20, r + .16 * n3) * S(.98, 1.06, r))
    # horn: sheath over the cheek horn, beak
    st = (1 + .24 * noise(A * [1, .3, 1], .016, 46, 2))[:, None]; C = mix(C, mix(P['sheath'] * one, P['sheath2'], .85 * S(.62, .98, Z['na'] + .05 * n2)) * st, Z['horn']); Be = mix(P['beak'] * one, P['beak2'], .75 * S(230, 20, v + 20 * n2) * S(-.8, .6, noise(A * [1, 1, .25], .017, 55, 2) + .4)); Be = mix(Be, P['dark'], .62 * S(150, 290, v + 26 * n2)); C = mix(C, Be * (1 + .16 * n3)[:, None], Z['beak']); hard = np.maximum(Z['horn'], Z['beak'])
    C, wash = finish(V, F, C, c, hard, 0., .85); line = c['line']; M = mix(mix(P['mouth'] * one, P['throat'], S(300, 500, u)), P['sheath'], S(230, 130, u)); C = mix(C, M, line); C = mix(C, P['ink'] * .4, S(.0030, -.004, G['nostril']) * (u < 260) * hz)
    rough = .70 + .05 * n2 - .08 * S(.5, 1, c['bd']) + .08 * wash - .26 * hard; return np.c_[np.clip(C, 0, 1), np.clip(rough * (1 - line) + .26 * line, .2, .95)]


if __name__ == '__main__':
    D = sys.argv[1]; s, g, c = np.load(f'{D}/skin.npz'), np.load(f'{D}/groups.npz'), dict(np.load(f'{D}/cells.npz')); d = dict(s); d['C'] = skin(s['V'].astype(float), s['F'], dict(zip(g['names'], g['G'].T)), c).astype('f4'); np.savez(f'{D}/skin.npz', **d)
    paint_parts(D, PAL, ER, ((190, 142, 62), (104, 62, 28), (222, 184, 104)), pupil=(.40, .42)); d = dict(np.load(f'{D}/vane.npz')); C = np.zeros((len(d['V']), 4)); K = np.array([tile(q) for q in vanes()])[d['K']]
    for k in range(8): m = K == k; C[m] = np.c_[feather(d['U'][m, 0].astype(float), d['U'][m, 1].astype(float), k), np.full(m.sum(), .68)] if m.any() else 0
    d['C'] = np.clip(C, 0, 1).astype('f4'); np.savez(f'{D}/vane.npz', **d)
