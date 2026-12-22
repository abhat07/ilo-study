"""Colour by body region, computed from the shape, so it re-applies itself after any shape change.
python paint.py BUILDDIR  -> writes colour + roughness ('C') into every piece in that folder."""
import sys, numpy as np
from skin import noise, smoothstep as S
from bits import mix, cavity, by_t
from sdf import normals
from body import SP
from head import EYE, ER, NOS, skull_uv

lin = lambda *c: (np.array(c, float) / 255) ** 2.2
PAL = dict(cream=lin(226, 210, 172), sand=lin(196, 168, 122), stone=lin(160, 134, 94), olive=lin(112, 104, 70), umber=lin(76, 70, 50), dark=lin(44, 42, 36),
           char=lin(58, 56, 54), char2=lin(104, 101, 94), pale=lin(178, 170, 150), ochre=lin(176, 146, 88), brick=lin(106, 48, 40), mark=lin(48, 34, 32),
           horn=lin(214, 196, 158), hornbase=lin(136, 112, 82), horntip=lin(52, 45, 40), beak=lin(88, 80, 70), beak2=lin(148, 134, 110), hoof=lin(104, 90, 72), hoof2=lin(186, 170, 138),
           mouth=lin(164, 82, 76), throat=lin(88, 30, 32), tongue=lin(184, 96, 90))


def skin(V, F, G, c):
    base, N = c['base'].astype(float), c['N'].astype(float); P, one = PAL, np.ones((len(V), 1))
    A = base * [1, 0, 1] + np.abs(base) * [0, 1, 0]; NA = N * np.where(base[:, 1:2] < 0, [1, -1, 1], [1, 1, 1]); x, y, z = A.T; u, v = skull_uv(A)
    Z = {k[2:]: c[k].astype(float) for k in c if k.startswith('z_')}; W = base                 # the pattern differs slightly on each side; the shape does not
    n1, n2, n3 = noise(W, .70, 61, 3), noise(W, .21, 62, 3), noise(W, .06, 63, 2)
    top, bot = (np.interp(x, SP[::-1, 0], SP[::-1, k]) for k in (1, 2)); t = np.clip((z - bot) / (top - bot), 0, 1.1)
    low = lambda k: np.minimum.reduce([G[n] for n in G if n.startswith(k)])
    limb = S(.16, -.05, np.minimum.reduce([G['hind'], G['fore'], low('htoe'), low('fin')]))
    # trunk: cream belly, sandstone side, olive-umber back in long soft steps with dapples pushed across them
    q = S(-.7, -1.5, x); ht = S(1.0, 2.95, z) * (1 - q) + (.12 + .80 * t) * q
    ht = np.maximum(ht, limb * (.22 + .22 * S(-.2, .5, NA[:, 1]))) + .10 * n1 + .07 * n2 + .04 * n3
    hh = ht + .10 * S(0, .5, noise(W, .13, 73, 2)) - .10 * S(0, .5, noise(W, .17, 74, 2))
    C = mix(P['cream'] * one, P['sand'], S(.10, .32, hh)); C = mix(C, P['stone'], .85 * S(.30, .56, hh)); C = mix(C, P['olive'], .90 * S(.46, .74, hh + .08 * n1)); C = mix(C, P['umber'], .85 * S(.70, .96, hh + .06 * n2))
    C = mix(C, P['sand'], .45 * S(.12, .6, n1 + .5 * n2) * S(.34, .5, ht) * S(.9, .7, ht))
    # broken dark bands, faint at the shoulder, firm on the tail
    lat = 1 - np.clip(t, 0, 1); ph = x / np.interp(x, [-2.8, -1.6, -.4, 1, 2.4], [.17, .25, .38, .46, .44]) + .75 * noise(W, 1.0, 64, 2) + .55 * noise(W, .42, 75, 2) * S(-2.3, -1.2, x) + .14 * n2 + .55 * lat + .22 * np.sign(base[:, 1]) * S(.0, .10, y) * S(-2.4, -1.4, x)
    wid = .06 + 1.0 * noise(np.c_[np.round(ph) * 3.7, 0 * x, 0 * x], 3.3, 69); b = S(wid - .06, wid + .40, np.sin(2 * np.pi * ph) + .45 * n2 + .28 * n3)
    b *= np.interp(x, [-2.8, -1.4, -.4, 1, 2.2, 2.8], [.86, .76, .62, .50, .36, 0]) * S(-.44, .08, noise(W, .32, 65, 2) + np.interp(x, [-2.4, -1, .5], [.42, .10, -.02]))
    lo = np.interp(x, [-2.8, -1.6, -.6, .4, 2.4], [-.1, .15, .36, .50, .56]); b *= S(lo - .10, lo + .16, t + .14 * n2 + .05 * n3) * (1 - .6 * limb * S(1.9, 1.5, z))
    C = mix(C, P['dark'], b)
    # small dark flecks on the upper side; the large raised scales catch a little light
    C = mix(C, P['umber'], .5 * S(.34, .52, noise(W, .050, 66)) * S(0, .4, noise(W, .5, 67)) * S(.3, .45, ht))
    # thigh and arm bars, then charcoal shins and feet
    bar = S(.15, .65, np.sin(2 * np.pi * (z / .27 + .3 * x + .45 * n1)) + .5 * n2) * limb * S(1.0, 1.2, z) * S(2.1, 1.7, z) * S(-.1, .3, NA[:, 1]); C = mix(C, P['umber'], .45 * bar)
    legs = limb * S(1.5, 1.1, z); zl = z + .16 * n1 + .09 * n2 + .05 * n3; ink = legs * S(1.02, .52, zl)
    C = mix(C, P['umber'], .60 * legs * S(1.20, .85, zl) * S(.05, .3, ht)); C = mix(C, mix(P['char'] * one, P['char2'], .75 * S(-.3, .5, n2 + .5 * n3)), .90 * ink)
    C = mix(C, P['pale'], .30 * ink * S(.35, .9, c['rnd'] + .4 * n3) * S(.2, .8, NA[:, 0])); C = mix(C, P['dark'], .40 * ink * S(.34, .05, z))
    # neck darkens towards the head; throat stays pale
    fc = np.minimum.reduce([G[k] for k in ('skull', 'jaw', 'cheek', 'nose', 'horn')]); um = u + 60 * n1 + 30 * n2 + 12 * n3; hd = S(.06, .0, fc) * S(1650, 1350, um) * (1 - .9 * Z['frill'])
    lowj = S(.1, -.7, NA[:, 2]) * Z['jaw']
    Hc = mix(P['char'] * one, P['char2'], .80 * S(-.35, .45, n2 + .6 * n3)); Hc = mix(Hc, P['stone'], .55 * S(720, 1250, um) * S(-.3, .5, n1 + n2 + .3)); Hc = mix(Hc, P['sand'], .42 * S(-60, -260, v - .35 * (u - 700) + 60 * n2) * S(300, 500, u))
    Hc = mix(Hc, P['dark'], .55 * S(330, 480, v + 40 * n2) * S(.0, .7, NA[:, 2]) * S(300, 500, u))                        # dark blaze along the top of the snout
    Hc = mix(Hc, P['pale'], .26 * S(.05, .50, noise(W, .045, 71, 2)))
    cheek = np.exp(-((v - (120 - .55 * (um - 760))) / 46) ** 2) * S(560, 720, um) * S(1150, 1040, um) * (y > .1); Hc = mix(Hc, P['ochre'], .34 * cheek * S(-.3, .4, n2 + .5 * n3))   # one ochre stroke along the cheek bone
    Hc = mix(Hc, P['cream'], .65 * lowj); C = mix(C, Hc, hd)
    # round the eye: dark patch, then a pale lid so the eye still reads
    r = np.hypot((u - EYE[0]) / 1.2, v - EYE[1]) * 1e-3 / ER; e = y > .1
    C = mix(C, P['dark'], .85 * e * S(2.5, 1.5, r + .25 * n2)); C = mix(C, P['pale'], .14 * e * S(1.50, 1.20, r + .16 * n3 + .1 * n2) * S(.98, 1.06, r))
    C = mix(C, P['dark'], .85 * S(74, 46, np.hypot((u - NOS[0]) / 1.4, v - NOS[1]) + 8 * n2) * (G['nose'] > .02))
    # frill. Show side: ochre field, brick ring inside a dark scalloped edge, dark rays along the vessels. Back: plain and dull
    f, q, tt = Z['frill'], Z['q'], Z['t']; fr = Z['front']; qq = q + .05 * n2 + .03 * n3
    Fc = mix(P['stone'] * one, P['ochre'], S(.22, .50, qq)); Fc = mix(Fc, P['brick'], .88 * S(.56, .74, qq)); Fc = mix(Fc, P['ochre'], .50 * S(.82, .89, qq) * S(.97, .90, qq))
    eye_ = np.exp(-(((tt - 3.4) / .85) ** 2 + ((q - .62) / .135) ** 2) ** 2 * 1.2)                                          # one large eye-spot each side
    Fc = mix(Fc, P['ochre'], .6 * S(.02, .22, eye_ + .12 * n2)); Fc = mix(Fc, P['mark'], .94 * S(.30, .58, eye_ + .20 * n2 + .10 * n3))
    ray = np.abs(np.sin(np.pi * (tt * 1.35 + .55 * noise(A, .22, 37, 2) + .5 * noise(A, .5, 38)))); Fc = mix(Fc, P['mark'], .55 * S(.30, .06, ray) * S(.28, .48, q) * S(.92, .80, q) * (1 - S(.2, .5, eye_)))
    Fc = mix(Fc, P['mark'], .75 * S(.93, .97, qq) * S(1.0, .97, q) * .8); Fc = mix(Fc, P['horn'], .70 * Z['bone'])
    Bc = mix(P['stone'] * one, P['umber'], S(-.3, .4, n1 + n2)); Bc = mix(Bc, P['horn'], .55 * Z['bone'])
    C = mix(C, mix(Bc, Fc, fr), f * S(.12, .26, q + .05 * n2))
    # horn, beak
    ha = Z['ha']; Ho = mix(P['hornbase'] * one, P['horn'], S(.18, .38, ha + .04 * n2)); Ho = mix(Ho, P['horntip'], .92 * S(.66, .93, ha + .035 * n2))
    st = noise((A - (A @ np.array([.96, 0, .26]))[:, None] * np.array([.96, 0, .26])), .020, 46, 2); Ho = Ho * (1 + .30 * st)[:, None]; C = mix(C, Ho, Z['horn'])
    No = mix(P['hornbase'] * one, P['horn'], S(500, 590, v)); No = mix(No, P['horntip'], .8 * S(585, 650, v)); C = mix(C, No, Z['nose'])
    Be = mix(P['beak'] * one, P['beak2'], .45 * S(-.4, .7, noise(A * [1, 1, .25], .020, 55, 2) + .2 * n2)); Be = mix(Be, P['horntip'], .6 * S(-80, -230, v) * (1 - Z['jaw'])); C = mix(C, Be, Z['beak'])
    # figurine finish: dark wash in grooves and folds, dry-brushed high points, scale-to-scale variation
    line, rnd, bd = c['line'], c['rnd'], c['bd']; sm, big = cavity(V, F, normals(V, F), (6, 34)); hard = np.maximum.reduce([Z['horn'], Z['nose'], Z['beak']]); show = f * fr
    C = C * (1 + .26 * (rnd - .5) * (1 - line) * (1 - hard))[:, None]
    wash = np.clip((.26 - .06 * show) * (1 - bd) ** 1.3 * (1 - line) + .52 * S(0, -.0045, big) + .22 * S(0, -.0018, sm), 0, .82); C = mix(C, C * np.array([.28, .25, .23]), wash)
    C = mix(C, np.clip(C * 1.5 + .016, 0, 1), (.32 * S(.0006, .0040, big) + .18 * S(.45, 1, bd) * S(0, .0012, sm)) * (1 - line))
    M = mix(P['mouth'] * one, P['throat'], S(450, 850, u)); M = mix(M, P['horntip'], S(620, 420, u)); C = mix(C, M, line)
    C = mix(C, P['throat'] * .35, S(.004, -.006, G['nostril']) * (u < 420))
    rough = .66 + .05 * n2 - .10 * S(.5, 1, bd) + .10 * wash - .24 * hard; rough = rough * (1 - line) + .26 * line
    return np.c_[np.clip(C, 0, 1), np.clip(rough, .2, .95)]


if __name__ == '__main__':
    D = sys.argv[1]
    def put(n, C):
        d = dict(np.load(f'{D}/{n}.npz')); d['C'] = C.astype('f4'); np.savez(f'{D}/{n}.npz', **d)
    s, g, c = np.load(f'{D}/skin.npz'), np.load(f'{D}/groups.npz'), dict(np.load(f'{D}/cells.npz'))
    put('skin', skin(s['V'].astype(float), s['F'], dict(zip(g['names'], g['G'].T)), c))
    V = np.load(f'{D}/claw.npz')['V']; t = by_t(len(V), 20, 26); m = noise(V * [1, 1, .3], .03, 5, 2)
    put('claw', np.c_[mix(PAL['hoof'] * np.ones((len(V), 1)), PAL['hoof2'], np.clip(.75 * S(.5, 1, t) + .35 * S(0, .5, m), 0, 1)), .45 + .1 * m])
    V = np.load(f'{D}/tongue.npz')['V']; put('tongue', np.c_[PAL['tongue'] * (1 + .3 * noise(V, .05, 9, 2))[:, None], np.full(len(V), .28)])
    # eye: amber with a level oval pupil, as in grazing animals
    V = np.load(f'{D}/eye.npz')['V'].astype(float); V = np.abs(V) * [0, 1, 0] + V * [1, 0, 1]; o = (V.min(0) + V.max(0)) / 2; o[1] = V[:, 1].min() + ER
    q = (V - o) / ER; f = np.array([.16, .97, -.20]); f /= np.linalg.norm(f); fx = np.array([.97, -.16, 0]); fx = fx - f * (fx @ f); fx /= np.linalg.norm(fx); fz = np.cross(f, fx)
    a, b = q @ fx, q @ fz; r = np.hypot(a, b); th = np.arctan2(b, a)
    iris = mix(lin(232, 158, 40) * np.ones((len(V), 1)), lin(146, 66, 20), S(.62, .94, r)); iris = mix(iris, lin(250, 212, 104), .6 * S(.34, .18, r)) * (1 + .2 * np.sin(th * 23 + 3 * np.sin(th * 7)))[:, None]
    C = mix(iris, lin(24, 16, 12), S(.94, 1.02, r)); C = mix(C, lin(4, 3, 3), S(1.1, .92, np.hypot(a / .26, b / .19))); C[(q @ f) < 0] = lin(24, 16, 12); put('eye', np.c_[C, np.full(len(V), .10)])
