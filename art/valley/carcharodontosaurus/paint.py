"""Colour by body region, computed from the shape, so it re-applies itself after any shape change.
python paint.py BUILDDIR  -> writes colour + roughness ('C') into every piece in that folder."""
import sys, numpy as np
from skin import noise, scale_seeds, smoothstep as S
from scipy.spatial import cKDTree
from bits import mix, cavity, by_t
from sdf import normals, adjacency
from body import HIP, SP, unarm, unleg
from sculpt import skull_uv, GAPE
from head import EYE, ER, RIM, UP, mouth_lining

lin = lambda *c: (np.array(c, float) / 255) ** 2.2
# a guess, after big spotted monitor lizards: dark back, straw spots, pale belly, rust along the rough horn of the brow
PAL = dict(back=lin(57, 49, 43), brown=lin(82, 66, 52), flank=lin(122, 99, 74), low=lin(172, 150, 116), belly=lin(216, 202, 172), spot=lin(168, 142, 102), ring=lin(38, 32, 30), slate=lin(60, 56, 54), slate2=lin(108, 100, 90),
           rust=lin(164, 102, 60), rust2=lin(108, 64, 44), blush=lin(134, 78, 56), pale=lin(198, 184, 154), mouth=lin(168, 78, 72), gum=lin(112, 58, 60), throat=lin(96, 28, 30),
           horn=lin(40, 35, 32), horntip=lin(134, 116, 92), tooth=lin(232, 220, 190), root=lin(158, 122, 78), tongue=lin(186, 92, 86))


def skin(V, F, G, c):
    base, N = c['base'].astype(float), c['N'].astype(float)
    A = base * [1, 0, 1] + np.abs(base) * [0, 1, 0]; NA = N * np.where(base[:, 1:2] < 0, [1, -1, 1], [1, 1, 1])
    x, y, z = A.T; d = HIP - x; u, v = skull_uv(A); xb, zb = unleg(x, z); za = unarm(x, z)[1]; P = PAL; one = np.ones(len(A))
    W = base + [0, 0, 0]                                            # the pattern differs on each side; the shape does not
    n1, n2, n3 = noise(W, .55, 61, 3), noise(W, .16, 62, 3), noise(W, .045, 63, 2)
    top = np.interp(d, SP[:, 0], SP[:, 1]); bot = np.interp(d, SP[:, 0], SP[:, 2]); t = (z - bot) / (top - bot)
    hd = S(1.22, .98, d) * S(1160, 1010, u); jaw = S(.012, -.004, G['jaw'] - np.minimum(G['skull'], 1)) * hd
    leg = S(.13, -.05, G['leg']); arm = S(.04, -.015, np.minimum.reduce([G[n] for n in ('arm', 'fin1', 'fin2', 'fin3')]))
    # height used for shading runs past the trunk onto the limbs, so there is no line where they join
    hb = S(-.02, 1.02, t); q = S(3.9, 5.4, d); ht = hb * (1 - q) + (np.clip(t, 0, 1) * .66 + .32) * q
    outer = S(-.25, .45, NA[:, 1])
    ht = np.maximum(ht, leg * (.18 + .56 * outer) * S(.55, 1.0, zb)); ht = np.maximum(ht, S(.03, -.02, G['arm']) * (.16 + .50 * outer * S(.16, .30, y)))
    lip_v = np.interp(u, UP[:, 0], UP[:, 2]); hv = np.clip((v - lip_v) / (np.interp(u, UP[:, 0], UP[:, 1]) - lip_v), -.3, 1.2)
    ht = ht * (1 - hd) + (.34 + .60 * hv) * hd
    hh = ht + .10 * n1 + .08 * n2 + .05 * n3
    C = mix(P['belly'] * one[:, None], P['low'], S(.10, .30, hh)); C = mix(C, P['flank'], S(.22, .42, hh)); C = mix(C, P['brown'], S(.36, .60, hh)); C = mix(C, P['back'], .94 * S(.54, .88, hh))
    # cloudy darker and lighter patches, so the dark back is never one flat tone
    C = mix(C, P['brown'], .55 * S(.05, .55, n1 + .5 * n2) * S(.6, .8, ht)); C = mix(C, P['back'], .45 * S(.12, .6, noise(W, .30, 64, 2) + .3 * n2) * S(.30, .5, ht))
    # straw spots of uneven size and outline, each inside a darker surround; closer and smaller on the neck, limbs and tail
    want = np.interp(d, [.9, 1.3, 2.0, 2.8, 4.2, 5.6, 7.0, 8.6], [.12, .15, .21, .26, .245, .18, .13, .10]); want = np.where(leg * S(1.35, 1.0, zb) > .4, .17, want); want = np.where(arm > .5, .12, want)
    rng = np.random.default_rng(8); pick = rng.choice(len(W), min(len(W), 260000), replace=False)
    sd = pick[scale_seeds(W[pick], want[pick] * rng.uniform(.84, 1.3, len(pick)), 6, cap=.5)]
    warp = np.c_[noise(W, .10, 65, 2), noise(W, .10, 66, 2), noise(W, .10, 67, 2)] * .055 + np.c_[noise(W, .035, 68), noise(W, .035, 69), noise(W, .035, 70)] * .012
    dd, i = cKDTree(W[sd] * [1, 1, .86]).query((W + warp * (want / .25)[:, None]) * [1, 1, .86]); r = dd / (want[sd][i] * rng.uniform(.22, .42, len(sd))[i])
    ok = (rng.random(len(sd)) > .10)[i] * S(.34, .52, ht[sd][i] + .06 * n2) * (1 - .92 * hd) * S(.42, .72, np.maximum(zb, 1 - leg))
    C = mix(C, P['ring'], .55 * ok * S(1.75, 1.15, r)); tone = rng.random(len(sd))[i]
    C = mix(C, mix(P['spot'] * one[:, None], P['low'], .7 * tone), ok * (.32 + .42 * tone) * S(1.12, .72, r + .12 * n3)); C = mix(C, P['brown'], .72 * ok * S(.3, .5, tone) * S(.62, .22, r + .25 * n3))
    # fine straw flecks between the big spots
    fl = S(.36, .50, noise(W, .040, 71)) * S(-.1, .4, noise(W, .4, 72)) * S(.42, .6, ht) * (1 - ok * S(1.8, 1.4, r)) * (1 - hd); C = mix(C, P['spot'], .50 * fl)
    # dark shins, feet, forearms and hands, scuffed paler over the front scutes
    zl = zb + .12 * n1 + .07 * n2 + .04 * n3; ink = S(1.16, .58, zl) * (d > 2.6)
    C = mix(C, mix(P['slate'] * one[:, None], P['slate2'], S(-.2, .6, n2 + .4 * n3) * .55), .88 * ink); C = mix(C, P['brown'], .40 * ink * S(-.1, .5, n1 + .6 * n2))
    C = mix(C, P['pale'], .30 * ink * S(.2, .8, NA[:, 0]) * S(.65, .4, zb) * S(.4, .9, c['rnd'] + .3 * n3)); C = mix(C, P['ring'], .45 * ink * S(.40, .06, zb))
    armd = arm * S(1.50, 1.18, za + .05 * n1 + .04 * n2); C = mix(C, mix(P['slate'] * one[:, None], P['slate2'], S(-.1, .6, n2) * .5), .85 * armd)
    C = mix(C, P['ring'], .35 * S(.03, .0, np.minimum.reduce([G[n] for n in ('fin1', 'fin2', 'fin3')])))
    # head: dark snout and crown, warm skin in the great hollow, pale lips and lower jaw, dark patch through the eye
    up = hd * (1 - jaw)
    C = mix(C, P['slate'], .55 * up * S(420, 60, u + 40 * n2) * S(.2, .5, hv))
    hol = np.exp(-(((u - 480 + .4 * (v - 70)) / 170) ** 2 + ((v - 78) / 62) ** 2)); C = mix(C, P['blush'], .62 * up * hol * S(-.7, .2, n2 + .6 * n3 + .3))
    C = mix(C, P['pale'], .62 * up * S(48, 12, v - lip_v + 14 * n2 + 6 * n3) * S(20, 140, u)); mot = S(.08, .36, noise(W, .034, 73, 2))
    C = mix(C, P['ring'], .40 * up * mot * S(.15, .4, hv)); C = mix(C, P['spot'], .42 * up * S(.16, .40, noise(W, .040, 74, 2)) * S(620, 800, u) * S(1.0, .7, hv))
    C = mix(C, P['pale'], .80 * jaw * S(1040, 640, u + 40 * n2)); C = mix(C, P['belly'], .7 * jaw * S(-.1, -.7, NA[:, 2])); C = mix(C, P['slate'], .60 * jaw * S(-.05, .5, n2 + .7 * n3) * S(-.75, -.1, NA[:, 2]))
    r = np.hypot((u - EYE[0] - 10) / 1.5, v - EYE[1] + 3); C = mix(C, P['ring'], .88 * hd * S(60, 28, r + 9 * n2) * (y > .04))
    rv, ry, rh = (np.interp(u, RIM[:, 0], RIM[:, k]) for k in (2, 1, 3)); rim = hd * S(95, 170, u) * S(925, 870, u) * S(1.75, 1.0, np.hypot((v - rv - .3 * rh) / rh, (y * 1e3 - ry) / 24) + .3 * n3)
    C = mix(C, mix(P['rust2'] * one[:, None], P['rust'], S(-.25, .45, n3 + .6 * n2)), .90 * rim); C = mix(C, P['rust2'], .55 * hd * (1 - rim) * S(130, 230, u) * S(780, 640, u) * S(.3, .8, NA[:, 2]) * (y < .06))
    # figurine finish: dark wash in grooves and folds, dry-brushed high points, scale-to-scale variation
    line = c['line']; sm, big = cavity(V, F, normals(V, F)); rnd, bd = c['rnd'], c['bd']
    C = C * (1 + (.24 * (rnd - .5)) * (1 - line))[:, None]
    wash = np.clip((.30 - .14 * S(.35, .1, ht)) * (1 - bd) ** 1.3 * (1 - line) + .55 * S(0, -.0030, big) + .25 * S(0, -.0012, sm), 0, .82)
    wash *= 1 - .80 * S(.92, 1.1, d) * S(2.5, 2.2, d) * S(.62, .40, t)      # the soft gutters down the throat stay pale
    C = mix(C, C * np.array([.30, .25, .25]), wash)
    dry = .34 * S(.0004, .0026, big) + .20 * S(.45, 1, bd) * S(.0, .0008, sm); C = mix(C, np.clip(C * 1.55 + .018, 0, 1), dry * (1 - line))
    # mouth
    M = mix(mix(P['gum'] * one[:, None], P['mouth'], S(.3, .8, np.abs(N[:, 2]))), P['throat'], S(620, 900, u)); M = mix(M, P['gum'] * .45, S(330, 170, u) * (1 - jaw))
    C = mix(C, M * (1 + .25 * n3)[:, None], line)
    rough = (.62 - .08 * hd + .06 * n2 - .10 * S(.5, 1, bd) + .12 * wash) * (1 - line) + .24 * line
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
