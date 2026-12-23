"""Colour by body region, computed from the shape, so it re-applies itself after any shape change.
python paint.py BUILDDIR  -> writes colour + roughness ('C') into every piece in that folder."""
import sys, numpy as np
from skin import noise, smoothstep as S
from bits import mix, cavity, by_t
from sdf import normals, adjacency
from body import HIP, SAIL, SP, unarm, unleg
from sculpt import SPINES, skull_uv, GAPE
from head import EYE, ER, UP, mouth_lining

lin = lambda *c: (np.array(c, float) / 255) ** 2.2
PAL = dict(tan=lin(184, 152, 106), umber=lin(82, 68, 56), rust=lin(146, 112, 74), amber=lin(186, 150, 100), brick=lin(104, 82, 62), back=lin(66, 56, 50), band=lin(36, 32, 33), cream=lin(232, 214, 176), peach=lin(208, 178, 134),
           slate=lin(70, 68, 68), slate2=lin(124, 116, 104), pale=lin(192, 180, 154), crest=lin(190, 118, 58), crest2=lin(136, 54, 36), oxide=lin(146, 64, 42), oxide2=lin(104, 48, 36), gold=lin(206, 152, 92), mouth=lin(168, 78, 72), gum=lin(112, 58, 60), throat=lin(96, 28, 30),
           horn=lin(40, 35, 32), horntip=lin(134, 116, 92), tooth=lin(232, 220, 190), root=lin(158, 122, 78), tongue=lin(186, 92, 86))


def skin(V, F, G, c):
    base, N = c['base'].astype(float), c['N'].astype(float)
    A = base * [1, 0, 1] + np.abs(base) * [0, 1, 0]; NA = N * np.where(base[:, 1:2] < 0, [1, -1, 1], [1, 1, 1])
    x, y, z = A.T; d = HIP - x; u, v = skull_uv(A); xb, zb = unleg(x, z); za = unarm(x, z)[1]; P = PAL; one = np.ones(len(A))
    # the pattern differs slightly on each side; the shape does not
    W = base + [0, 0, 0]
    n1, n2, n3 = noise(W, .55, 61, 3), noise(W, .16, 62, 3), noise(W, .045, 63, 2)
    top = np.interp(d, SP[:, 0], SP[:, 1]); bot = np.interp(d, SP[:, 0], SP[:, 2]); t = (z - bot) / (top - bot)
    leg = S(.13, -.05, G['leg']); arm = S(.04, -.015, np.minimum.reduce([G[n] for n in ('arm', 'fin1', 'fin2', 'fin3')]))
    # height used for shading runs past the trunk onto the limbs, so there is no line where they join
    hb = S(-.02, 1.02, t); q = S(3.9, 5.2, d)
    ht = hb * (1 - q) + (np.clip(t, 0, 1) * .62 + .33) * q
    outer = S(-.25, .45, NA[:, 1])
    ht = np.maximum(ht, leg * (.18 + .50 * outer) * S(.55, 1.0, zb)); ht = np.maximum(ht, S(.03, -.02, G['arm']) * (.14 + .48 * outer))
    ht = ht + .10 * n1 + .07 * n2 + .05 * n3
    # cream belly, golden lower flank, rust above, dark saddle: long soft steps with dapples pushed across them
    dap = .10 * S(.0, .5, noise(W, .085, 73, 2)) - .09 * S(.0, .5, noise(W, .11, 74, 2))
    hh = ht + dap * S(.1, .3, ht)
    C = mix(P['cream'] * one[:, None], P['peach'], S(.12, .30, hh)); C = mix(C, P['amber'], S(.24, .44, hh)); C = mix(C, P['rust'], S(.40, .62, hh + .10 * n1))
    C = mix(C, P['brick'], .85 * S(.56, .86, hh + .14 * n2)); C = mix(C, P['back'], .92 * S(.76, 1.0, hh + .05 * n2))
    C = mix(C, P['amber'], .55 * S(.10, .6, n1 + .5 * n2) * S(.35, .5, ht) * S(.85, .65, ht))
    ochre = S(4.4, 6.6, d) * S(.98, .70, ht)                      # the tail loses its red towards the tip
    C = mix(C, P['tan'], .45 * ochre)
    C = mix(C, P['peach'], .7 * S(.30, .05, t + .12 * n2) * S(4.4, 5.0, d) * S(8.4, 7, d))
    # broken bands: faint blotches on the flank, firm rings down the tail
    lat = np.clip(1 - np.clip(t, 0, 1), 0, 1)
    ph = d / np.interp(d, [1, 3, 5, 7, 8.5], [.40, .46, .54, .52, .40]) + 1.05 * noise(W, .8, 64, 2) + .16 * n2 - .45 * lat * (d < 4.8) + .28 * lat * noise(W * [1, 1, .2], .22, 68)
    wid = .10 + .62 * noise(np.c_[np.round(ph) * 3.7, 0 * d, 0 * d], 3.3, 69) + .35 * lat * S(5, 6, d)      # each band has its own width
    b = S(wid - .10, wid + .42, np.sin(2 * np.pi * ph) + .50 * n2 + .30 * n3)
    low = np.interp(d, [1, 2, 3.4, 4.6, 5.6, 8.7], [.60, .56, .54, .40, .26, -.1])
    k = np.interp(d, [.9, 1.3, 2.2, 3.4, 4.6, 5.8, 8.7], [0, .50, .52, .60, .74, .84, .90])
    broken = S(-.42, .10, noise(W, .24, 65, 2) + np.interp(d, [2, 5.5, 8], [.02, .26, .5]))
    b = b * k * broken * S(low - .10, low + .14, np.clip(t, 0, 1.2) + .16 * n2 + .05 * n3) * (1 - .55 * leg * S(1.9, 1.5, zb)) * (1 - .8 * arm)
    C = mix(C, P['band'], b)
    # small dark flecks scattered through the rust
    fl = S(.34, .52, noise(W, .036, 66)) * S(.0, .4, noise(W, .4, 67)) * S(.3, .45, ht)
    C = mix(C, P['back'], .55 * fl * (d > 1.0))
    # thigh bars, then slate shins, feet, forearms and hands
    bar = S(.15, .6, np.sin(2 * np.pi * (zb / .23 + .35 * xb + .4 * n1)) + .5 * n2) * leg * S(.72, .82, zb) * S(1.06, .94, zb) * S(-.1, .3, NA[:, 1])
    C = mix(C, P['back'], .55 * bar)
    zl = zb + .12 * n1 + .07 * n2 + .04 * n3
    ink = S(1.22, .62, zl) * (d > 2.6)
    C = mix(C, P['umber'], .80 * S(1.66, 1.02, zl + .10 * n2) * S(.10, -.04, G['leg'] - .06 * n1) * (d > 2.6) * S(.1, .4, ht))
    C = mix(C, mix(P['slate'] * one[:, None], P['slate2'], S(-.2, .6, n2 + .4 * n3) * .6), .92 * ink)
    C = mix(C, P['umber'], .40 * ink * S(-.1, .5, n1 + .6 * n2))
    C = mix(C, P['pale'], .32 * ink * S(.2, .8, NA[:, 0]) * S(.65, .4, zb) * S(.4, .9, c['rnd'] + .3 * n3))
    C = mix(C, P['band'], .45 * ink * S(.40, .06, zb) + .25 * ink * S(.2, .6, n1 + n2))
    armd = arm * S(1.52, 1.20, za + .05 * n1 + .04 * n2)
    C = mix(C, P['umber'], .70 * arm * S(1.66, 1.34, za + .05 * n1) * S(.1, .4, ht))
    C = mix(C, mix(P['slate'] * one[:, None], P['slate2'], S(-.1, .6, n2) * .5), .88 * armd)
    C = mix(C, P['back'], .30 * armd * S(-.1, .5, n1 + .6 * n2))
    fin = S(.03, .0, np.minimum.reduce([G[n] for n in ('fin1', 'fin2', 'fin3')])); C = mix(C, P['band'], .35 * fin)
    # sail: dark at the foot, deep oxide red, then a broken ochre belt under a near-black rim; dark patches sit between the spines. The tail's fin carries wide pale bars
    b0 = np.interp(d, SP[:, 0], SP[:, 1]); up = np.clip(z - b0, 0, 2); tall = np.interp(d, SAIL[:, 0], SAIL[:, 1]) - b0; sl = S(.030, .0, G['sail']) * S(-.03, .05, z - b0); f = up / np.maximum(tall, .05)
    bq = d - up * np.interp(d, [2.2, 2.9, 3.6, 4.0, 4.4, 8.4], [-.14, -.02, .10, .26, .55, .75]); k = np.interp(bq, *SPINES); big = S(.55, .85, tall) * sl; kn = noise(np.c_[np.round(k), 0 * k, 0 * k] * 2.3, 2.1, 75)      # kn: each strip of skin between spines has its own character
    fw = f + .16 * n1 + .10 * n2 + .05 * n3 + .10 * kn
    R = mix(P['back'] * one[:, None], P['oxide2'], S(.10, .34, fw)); R = mix(R, P['oxide'], S(.26, .52, fw)); belt = S(.56, .70, fw) * S(.93, .84, fw + .04 * n2); R = mix(R, P['gold'], .88 * belt * S(-.75, .05, kn + .9 * n2))
    eye = S(.30, .55, np.cos(2 * np.pi * (k / 2 + .1 * n1)) + .5 * n2) * S(.30, .42, fw) * S(.74, .62, fw); R = mix(R, P['band'], .80 * eye * S(-.55, -.1, n1 + kn))
    R = mix(R, P['band'], .92 * S(.87, .955, f + .035 * n2 + .02 * n3)); R = R * (1 + .16 * np.cos(2 * np.pi * k))[:, None]
    C = mix(C, R, big)
    ph2 = d / np.interp(d, [4.4, 6, 8.4], [.66, .60, .42]) - .4 * f + 1.0 * noise(W, .9, 76, 2) + .3 * n2; wd = .75 * noise(np.c_[np.round(ph2) * 2.9, 0 * d, 0 * d], 2.7, 77); bars = S(wd - .15, wd + .50, np.sin(2 * np.pi * ph2) + .45 * n2)
    R = mix(P['back'] * one[:, None], P['oxide2'], .5 * S(.1, .7, fw)); R = mix(R, P['gold'] * .92, .80 * bars * S(.10, .40, fw)); R = mix(R, P['band'], .75 * S(.84, .97, f + .04 * n2)); C = mix(C, R, .92 * (sl - big) * S(4.0, 4.5, d))
    # head: slate snout easing into rust behind the eye, pale lips and jaw, dark eye patch, bright crest
    hd = S(1.25, 1.0, d); um = u + 60 * n1 + 26 * n2 + 10 * n3
    J = S(.012, -.004, G['jaw'] - np.minimum(G['skull'], 1)) * hd
    face = hd * S(940, 700, um + .55 * (v < 0) * -v)
    C = mix(C, P['umber'], .6 * hd * S(1010, 860, um) * S(.25, .45, ht))
    C = mix(C, mix(P['slate'] * one[:, None], P['slate2'], .55 * S(-.2, .5, n2 + .5 * n3)), .95 * face)
    C = mix(C, P['band'], .42 * hd * S(35, 100, v + 14 * n2) * S(900, 760, um) * S(.2, .8, NA[:, 2]))
    C = mix(C, P['band'], .28 * hd * S(150, 30, u + 25 * n2) * S(-60, 20, v))
    mot = S(.10, .40, noise(W, .030, 71, 2)) ; C = mix(C, P['slate2'] * 1.15, .45 * mot * face); C = mix(C, P['back'], .40 * S(.12, .42, noise(W, .042, 72, 2)) * face)
    streak = np.exp(-((v - (-22 + .05 * (u - 600)) - 8 * n2) / 17) ** 2) * S(420, 600, um) * S(960, 840, um) * hd * (1 - J)
    C = mix(C, P['pale'], .72 * streak)
    lip = hd * (1 - J) * S(26, 8, v - np.interp(u, UP[:, 0], UP[:, 2]) + 5 * n2) * S(20, 140, u)
    C = mix(C, P['pale'], .55 * lip)
    C = mix(C, P['pale'], .82 * J * S(1000, 700, u + 40 * n2)); C = mix(C, P['cream'], .75 * J * S(-.1, -.7, NA[:, 2])); C = mix(C, P['slate'], .55 * J * S(-.3, .5, n2 + .7 * n3) * S(-.75, -.1, NA[:, 2]))
    r = np.hypot((u - EYE[0] - 6) / 1.45, v - EYE[1] + 3)
    C = mix(C, P['band'], .85 * hd * S(56, 27, r + 9 * n2) * (y > .04))
    cr = hd * S(18, 9, y * 1e3) * S(598, 640, u) * S(850, 805, u) * S(-3, 9, v - np.interp(u, UP[:, 0], UP[:, 1]))
    C = mix(C, mix(P['crest'] * one[:, None], P['crest2'], S(140, 162, v)), cr)
    spot = hd * np.exp(-(((u - 752) / 24) ** 2 + ((v - 92) / 11) ** 2)) * (y > .05); C = mix(C, P['crest'], .8 * spot)
    # figurine finish: dark wash in grooves and folds, dry-brushed high points, scale-to-scale variation
    line = c['line']; sm, big = cavity(V, F, normals(V, F))
    rnd, bd = c['rnd'], c['bd']
    C = C * (1 + (.24 * (rnd - .5)) * (1 - line))[:, None]
    wash = np.clip((.30 - .14 * S(.35, .1, ht)) * (1 - bd) ** 1.3 * (1 - line) + .55 * S(0, -.0030, big) + .25 * S(0, -.0012, sm), 0, .82)
    C = mix(C, C * np.array([.30, .25, .25]), wash)
    dry = .34 * S(.0004, .0026, big) + .20 * S(.45, 1, bd) * S(.0, .0008, sm)
    C = mix(C, np.clip(C * 1.55 + .018, 0, 1), dry * (1 - line))
    # mouth
    M = mix(mix(P['gum'] * one[:, None], P['mouth'], S(.3, .8, np.abs(N[:, 2]))), P['throat'], S(560, 860, u))
    M = mix(M, P['gum'] * .45, S(330, 170, u) * (1 - J))      # front of the palate stays dark, so the notch does not read as a wound
    C = mix(C, M * (1 + .25 * n3)[:, None], line)
    ho = S(.0, -.004, G['nostril'] - .0) * 0
    rough = .60 - .10 * face + .06 * n2 - .10 * S(.5, 1, bd) + .12 * wash
    rough = rough * (1 - line) + .24 * line
    return np.c_[np.clip(C, 0, 1), np.clip(rough, .2, .95)]


if __name__ == '__main__':
    D = sys.argv[1]
    def put(n, C):
        d = dict(np.load(f'{D}/{n}.npz')); d['C'] = C.astype('f4'); np.savez(f'{D}/{n}.npz', **d)
    s, g, c = np.load(f'{D}/skin.npz'), np.load(f'{D}/groups.npz'), np.load(f'{D}/cells.npz')
    put('skin', skin(s['V'].astype(float), s['F'], dict(zip(g['names'], g['G'].T)), c))
    V = np.load(f'{D}/teeth.npz')['V']; t = by_t(len(V), 12, 9); m = noise(V, .02, 5)
    put('teeth', np.c_[mix(PAL['root'] * np.ones((len(V), 1)), PAL['tooth'], S(.18, .55, t + .1 * m)), .28 + 0 * t])
    V = np.load(f'{D}/claw.npz')['V']; t = by_t(len(V), 20, 26); m = noise(V * [1, 1, .25], .012, 5, 2)
    put('claw', np.c_[mix(PAL['horn'] * np.ones((len(V), 1)), PAL['horntip'], np.clip(.95 * S(.62, 1, t) + .22 * S(.1, .5, m), 0, 1)), .38 + .1 * m])
    V = np.load(f'{D}/tongue.npz')['V']; put('tongue', np.c_[PAL['tongue'] * (1 + .3 * noise(V, .03, 9, 2))[:, None], np.full(len(V), .26)])
    V = np.load(f'{D}/eye.npz')['V'].astype(float); V = np.abs(V) * [0, 1, 0] + V * [1, 0, 1]; o = (V.min(0) + V.max(0)) / 2; o[1] = V[:, 1].min() + ER
    q = (V - o) / ER; f = np.array([.30, .93, .06]); f /= np.linalg.norm(f); fx = np.array([.95, -.30, 0]); fx = fx - f * (fx @ f); fx /= np.linalg.norm(fx); fz = np.cross(f, fx)
    a, b = q @ fx, q @ fz; b = np.abs(b) * np.sign(b); r = np.hypot(a, b); front = (q @ f) > 0
    slit = np.hypot(a / .125, b / .46); th = np.arctan2(b, a)
    iris = lin(224, 150, 34) * np.ones((len(V), 1)); iris = mix(iris, lin(150, 62, 18), S(.40, .62, r)); iris = mix(iris, lin(246, 204, 92), .6 * S(.30, .16, r)); iris = iris * (1 + .22 * np.sin(th * 23 + 3 * np.sin(th * 7)))[:, None]
    C = mix(iris, lin(26, 16, 12), S(.60, .68, r)); C = mix(C, lin(4, 3, 3), S(1.12, .92, slit)); C[~front] = lin(26, 16, 12)
    put('eye', np.c_[C, np.full(len(V), .10)])
