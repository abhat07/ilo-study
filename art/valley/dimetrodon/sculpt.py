"""Folds, wrinkles, scales and sail for the Dimetrodon. Its own skin is unknown. Tracks of a close relative show small scales on the belly, legs and under the tail (Marchetti and others 2025); the finer, softer skin on the back, flanks and sail is a guess."""
import numpy as np
from skin import *
from sdf import normals
from bits import fold_lines
from quad import fold_y, joint_folds, pack_scales
from head import *
from body import along, back, edge, on_sail, HIP, KNEE, ANK, SHO, ELB, WRI

S = smoothstep
low = lambda G, k: np.minimum.reduce([G[q] for q in G if q.startswith(k)])


def zones(A, NA, G):
    u, v = skull_uv(A); s, t, d = along(A); leg = S(.05, -.01, np.minimum(G['hind'], low(G, 'htoe'))); arm = S(.05, -.01, np.minimum(G['fore'], low(G, 'fin')))
    leg, arm = (q * S(.0, .06, G['body'] + .03) for q in (leg, arm)); r = np.hypot((u - EYE[0]) / 1.15, v - EYE[1]) * 1e-3 / ER; x, z = A[:, 0], A[:, 2]
    b = back(x); H = np.maximum(edge(x) - b, .05); f = np.clip((z - b) / H, 0, 1.05); sail = S(.035, .0, G['sail']) * S(-.02, .07, z - b)              # f: 0 where the sail leaves the back, 1 at its edge
    n = 0 * x; j = sail > 0; n[j], f[j] = on_sail(x[j], z[j]); f *= S(-.02, .34, z - back(x))
    return dict(s=s, t=t, leg=leg, arm=arm, r=r, sail=sail, f=f, n=n)


def face(b):
    W = lambda *p: [tuple(sk2w(np.array((u, 0, v), float) * 1e-3)[0][[0, 2]]) for u, v in p]; J = lambda *p: [tuple(jw2w(np.array((s_, 0, h_), float) * 1e-3, GAPE)[0][[0, 2]]) for s_, h_ in p]; K = b.stroke
    K(W((390, -18), (480, -20), (580, -16), (680, -4)), .018, .0040, .4, (.4, .5)); K(W((150, 60), (230, 70), (330, 52), (450, 50)), .020, .0036, .4, (.4, .5)); K(W((160, 190), (290, 230), (430, 262), (590, 296)), .024, .0030, .4, (.4, .5))
    K(J((840, -44), (640, -48), (440, -66), (260, -90)), .020, .0040, .4, (.4, .5)); K(W((930, 380), (948, 250), (930, 110), (890, 10)), .030, .0040, .4, (.45, .4)); K(W((1010, 360), (1030, 240), (1014, 100), (980, -20)), .032, .0040, .4, (.45, .4))


def fields(A, NA, G, Z):
    """Loose skin: rings round the neck that gather at each bone joint, folds behind the limbs, creases at knee, elbow, wrist and ankle."""
    x, y, z = A.T; u, v = skull_uv(A); s, t = Z['s'], Z['t']; fc = np.minimum.reduce([G[k] for k in SKULLISH]); off = S(.0, .05, fc); limb = np.maximum(Z['leg'], Z['arm']); on = (1 - limb) * off; fl = lambda q, w, sd, **k: fold_lines(A, q, w, sd, **k); h = np.zeros(len(A))
    on = on * (1 - Z['sail'])
    h += on * .0062 * S(2.1, 2.5, x) * fl(s - .16 * t, .080, 21, warp=.6, rough=.7) + on * .0030 * S(2.4, 2.8, x) * fl(s + .12 * t, .038, 23, warp=.8, rough=.8)
    h += on * .0050 * S(2.6, 2.3, x) * S(1.5, 1.9, x) * fl(s - .25 * t, .085, 22, rough=.7) + on * .0050 * S(1.75, 1.45, x) * S(.4, .7, x) * S(.75, .35, t) * fl(x - .22 * z, .105, 24, rough=.7)
    h += on * .0052 * S(.55, .30, x) * S(-1.6, -.4, x) * S(.9, .5, t) * fl(x + .30 * z, .085, 25, rough=.7) + on * .0026 * S(-.8, -1.4, x) * S(-3.1, -2.4, x) * fl(s, .060, 27, warp=.5, rough=.7) + on * .0060 * noise(A, .26, 28, 2) * S(-3, -1.6, x) * S(3.2, 2.7, x)
    for g, a, b, c, w, r_, k in (('hind', HIP, KNEE, ANK, .060, .24, .0062), ('fore', SHO, ELB, WRI, .045, .17, .0050)):
        n = (a - b) / np.linalg.norm(a - b) + (c - b) / np.linalg.norm(c - b); n = n / np.linalg.norm(n); q = A - b; ax = (c - a) / np.linalg.norm(c - a); h += k * S(.05, -.01, G[g]) * S(r_, r_ * .35, np.linalg.norm(q, axis=1)) * (.35 + .65 * S(-.05, .08, q @ n)) * fl(q @ ax, w, 40 + int(w * 1e3), warp=.35, rough=.7)
        q = A - c; h += k * .7 * S(.05, -.01, G[g]) * S(r_ * .8, r_ * .3, np.linalg.norm(q, axis=1)) * fl(z + .2 * x, w * .7, 60 + int(w * 1e3), warp=.35, rough=.7)
        q = (A - a) @ (b - a) / np.linalg.norm(b - a); h += k * .55 * S(.05, -.01, G[g]) * S(.05, .25, q) * S(.95, .6, q / np.linalg.norm(b - a)) * fl(q + .3 * x, w * 1.5, 80 + int(w * 1e3), rough=.8)
    toe = np.minimum(low(G, 'htoe'), low(G, 'fin')); h += .0026 * S(.016, -.004, toe) * S(-.2, .5, NA[:, 2]) * fl(x * .85 + y * .5, .026, 55, warp=.3, rough=.7)
    n_ = S(.03, .0, fc) * S(1080, 960, u); r = Z['r']; ey = y > .04; h += .0018 * n_ * S(1.05, 1.3, r) * S(3., 1.7, r) * ey * fl(r * ER + .005 * noise(A, .04, 33), .0125, 31, warp=.25, rough=.75) + .0018 * n_ * S(120, 200, u) * fl((u * .8 + v) * 1e-3, .032, 32, warp=.5, rough=.65)
    return h * (1 - S(1.45, 1.15, r) * ey)


def scale_size(A, G, Z):
    """Side by side and small: about 6 mm on the back of the living animal, 3 mm on the face."""
    x, y, z = A.T; u, v = skull_uv(A); s = np.interp(Z['t'], [0, .25, .6, 1], [.0230, .0215, .0240, .0275]) * np.interp(x, [-3.1, -2.2, -1.2, 0, 1.6, 2.6, 3.4], [.50, .66, .88, 1, 1, .84, .72])
    s = s * (1 - .30 * Z['sail'] * S(0, .15, Z['f'])); s = s * (1 - Z['leg']) + Z['leg'] * np.interp(z, [0, .12, .4, .9], [.0125, .0145, .0165, .0190]); s = s * (1 - Z['arm']) + Z['arm'] * np.interp(z, [0, .1, .3, .7], [.0110, .0125, .0145, .0175])
    hd = S(.06, .0, np.minimum.reduce([G[k] for k in SKULLISH])) * S(1160, 1040, u); return s * (1 - hd) + hd * np.interp(u, [30, 300, 700, 1000], [.0105, .0130, .0150, .0170]) * np.interp(Z['r'], [1, 2], [.7, 1])


def sculpt(V, F, m, out, amp):
    f0 = V.copy(); b = Brush(V, F); face(b); G = dict(zip(m.gn, m.groups_at(V).T)); V = b.apply(); N = normals(V, F); A, NA = fold_y(V, N); Z = zones(A, NA, G); V = V + N * fields(A, NA, G, Z)[:, None]
    if amp:
        N = normals(V, F); A, NA = fold_y(V, N); x, y, z = A.T; u, v = skull_uv(A); line = mouth_lining(A, NA) ; fc = np.minimum.reduce([G[k] for k in SKULLISH]); lid = 1 - S(1.40, 1.05, Z['r']) * (y > .04) * S(.05, 0, fc)
        h, cell, bd, rnd = pack_scales(V, A, scale_size(A, G, Z), 0 * x, amp=1.9); f, n, sail = Z['f'], Z['n'], Z['sail']; rib = np.cos(2 * np.pi * n); own = .75 + .45 * noise(np.c_[np.round(n), 0 * n, 0 * n] * 1.7, 1.1, 92)
        sk = sail * (.0085 * own * (np.maximum(rib, -.15) ** 3) * (.35 + .65 * S(.02, .25, f)) * S(1.06, .80, f) + .0022 * fold_lines(A, z + .30 * np.sin(n * 2.1) * .05, .052, 93, warp=.9, rough=.8) * S(.4, -.5, rib) * S(.05, .3, f) + .0030 * noise(np.c_[n * .16, A[:, 1] * 0, z * .35], .16, 94, 2))
        soft = S(.30, .62, Z['t']) * (1 - np.maximum(Z['leg'], Z['arm'])) * S(0, .06, fc)                         # finer, leathery skin above; scales below and on the legs
        h = amp * h * (1 - line) * lid * (1 - .45 * sail) * (1 - .45 * soft) + sk
        c = lambda q: np.asarray(q, 'f4'); np.savez(f'{out}/cells.npz', cell=cell.astype('i4'), bd=c(bd), rnd=c(rnd), line=c(line), base=c(f0), N=c(N), **{'z_' + k: c(q) for k, q in Z.items()}); V = V + N * (h + line * .0008 * np.sin(u / 2.4) * S(-.2, -.8, NA[:, 2]))[:, None]
    return V
