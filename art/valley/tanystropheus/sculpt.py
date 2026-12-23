"""Folds, wrinkles and scales for the Tanystropheus. Its skin is known from one fossil: small scales, nearly rectangular, side by side and not overlapping (Renesto 2005), so there is no armour, frill or spine here."""
import numpy as np
from skin import *
from sdf import normals
from bits import fold_lines
from quad import fold_y, joint_folds, pack_scales
from head import *
from body import SP, along, HIP, KNEE, ANK, SHO, ELB, WRI, KNOTS

S = smoothstep
low = lambda G, k: np.minimum.reduce([G[q] for q in G if q.startswith(k)])


def zones(A, NA, G):
    u, v = skull_uv(A); s, t, d = along(A); leg = S(.05, -.01, np.minimum(G['hind'], low(G, 'htoe'))); arm = S(.05, -.01, np.minimum(G['fore'], low(G, 'fin')))
    leg, arm = (q * S(.0, .06, G['body'] + .03) for q in (leg, arm)); r = np.hypot((u - EYE[0]) / 1.15, v - EYE[1]) * 1e-3 / ER; return dict(s=s, t=t, leg=leg, arm=arm, r=r)


def face(b):
    W = lambda *p: [tuple(sk2w(np.array((u, 0, v), float) * 1e-3)[0][[0, 2]]) for u, v in p]; J = lambda *p: [tuple(jw2w(np.array((s_, 0, h_), float) * 1e-3, GAPE)[0][[0, 2]]) for s_, h_ in p]; K = b.stroke
    K(W((60, -14), (140, -20), (230, -22), (330, -22)), .011, .0032, .4, (.4, .5)); K(W((110, 24), (190, 30), (270, 34), (330, 44)), .013, .0028, .4, (.4, .5)); K(J((470, -36), (340, -40), (220, -46), (110, -52)), .013, .0030, .4, (.4, .5))
    K(W((620, 90), (634, 40), (624, -20), (600, -60)), .024, .0024, .4, (.45, .4)); K(W((690, 90), (704, 40), (694, -20), (670, -60)), .024, .0020, .4, (.45, .4))


def fields(A, NA, G, Z):
    """Loose skin: rings round the neck that gather at each bone joint, folds behind the limbs, creases at knee, elbow, wrist and ankle."""
    x, y, z = A.T; u, v = skull_uv(A); s, t = Z['s'], Z['t']; fc = np.minimum.reduce([G[k] for k in SKULLISH]); off = S(.0, .05, fc); limb = np.maximum(Z['leg'], Z['arm']); on = (1 - limb) * off; fl = lambda q, w, sd, **k: fold_lines(A, q, w, sd, **k); h = np.zeros(len(A))
    kn = np.max([np.exp(-((x - a) / .15) ** 2) for a, _ in KNOTS], axis=0); nk = S(2.6, 3.3, x); h += on * nk * (.0016 + .0030 * kn) * fl(s + .05 * t, .046, 21, warp=.30, rough=.35)
    h += on * .0042 * S(2.9, 2.5, x) * S(1.7, 2.1, x) * fl(s - .25 * t, .085, 22, rough=.7) + on * .0050 * S(1.7, 1.4, x) * S(.4, .8, x) * S(.75, .35, t) * fl(x - .22 * z, .105, 24, rough=.7)
    h += on * .0052 * S(.55, .30, x) * S(-1.6, -.4, x) * S(.9, .5, t) * fl(x + .30 * z, .085, 25, rough=.7) + on * .0026 * S(-1.0, -1.8, x) * S(-5.6, -4, x) * fl(s, .060, 27, warp=.5, rough=.7) + on * .0060 * noise(A, .26, 28, 2) * S(-4, -2, x) * S(4, 2.6, x)
    for g, a, b, c, w, r_, k in (('hind', HIP, KNEE, ANK, .060, .24, .0062), ('fore', SHO, ELB, WRI, .045, .17, .0050)):
        n = (a - b) / np.linalg.norm(a - b) + (c - b) / np.linalg.norm(c - b); n = n / np.linalg.norm(n); q = A - b; ax = (c - a) / np.linalg.norm(c - a); h += k * S(.05, -.01, G[g]) * S(r_, r_ * .35, np.linalg.norm(q, axis=1)) * (.35 + .65 * S(-.05, .08, q @ n)) * fl(q @ ax, w, 40 + int(w * 1e3), warp=.35, rough=.7)
        q = A - c; h += k * .7 * S(.05, -.01, G[g]) * S(r_ * .8, r_ * .3, np.linalg.norm(q, axis=1)) * fl(z + .2 * x, w * .7, 60 + int(w * 1e3), warp=.35, rough=.7)
        q = (A - a) @ (b - a) / np.linalg.norm(b - a); h += k * .55 * S(.05, -.01, G[g]) * S(.05, .25, q) * S(.95, .6, q / np.linalg.norm(b - a)) * fl(q + .3 * x, w * 1.5, 80 + int(w * 1e3), rough=.8)
    toe = np.minimum(low(G, 'htoe'), low(G, 'fin')); h += .0026 * S(.016, -.004, toe) * S(-.2, .5, NA[:, 2]) * fl(x * .85 + y * .5, .026, 55, warp=.3, rough=.7)
    n_ = S(.03, .0, fc) * S(700, 600, u); r = Z['r']; ey = y > .04; h += .0018 * n_ * S(1.05, 1.3, r) * S(3., 1.7, r) * ey * fl(r * ER + .005 * noise(A, .04, 33), .0125, 31, warp=.25, rough=.75) + .0018 * n_ * S(120, 200, u) * fl((u * .8 + v) * 1e-3, .032, 32, warp=.5, rough=.65)
    return h * (1 - S(1.45, 1.15, r) * ey)


def scale_size(A, G, Z):
    """Side by side and small: about 6 mm on the back of the living animal, 3 mm on the face."""
    x, y, z = A.T; u, v = skull_uv(A); s = np.interp(Z['t'], [0, .25, .6, 1], [.0230, .0215, .0240, .0275]) * np.interp(x, [-5.8, -4, -2, 0, 2, 3.5, 9], [.50, .66, .90, 1, 1, .84, .66])
    s = s * (1 - Z['leg']) + Z['leg'] * np.interp(z, [0, .12, .4, .9], [.0125, .0145, .0165, .0190]); s = s * (1 - Z['arm']) + Z['arm'] * np.interp(z, [0, .1, .3, .7], [.0110, .0125, .0145, .0175])
    hd = S(.06, .0, np.minimum.reduce([G[k] for k in SKULLISH])) * S(760, 640, u); return s * (1 - hd) + hd * np.interp(u, [30, 200, 420, 650], [.0095, .0115, .0135, .0145]) * np.interp(Z['r'], [1, 2], [.7, 1])


def sculpt(V, F, m, out, amp):
    f0 = V.copy(); b = Brush(V, F); face(b); G = dict(zip(m.gn, m.groups_at(V).T)); V = b.apply(); N = normals(V, F); A, NA = fold_y(V, N); Z = zones(A, NA, G); V = V + N * fields(A, NA, G, Z)[:, None]
    if amp:
        N = normals(V, F); A, NA = fold_y(V, N); x, y, z = A.T; u, v = skull_uv(A); line = mouth_lining(A, NA) * (x > 9); fc = np.minimum.reduce([G[k] for k in SKULLISH]); lid = 1 - S(1.40, 1.05, Z['r']) * (y > .04) * S(.05, 0, fc)
        h, cell, bd, rnd = pack_scales(V, A, scale_size(A, G, Z), 0 * x, amp=2.3); h = amp * h * (1 - line) * lid
        c = lambda q: np.asarray(q, 'f4'); np.savez(f'{out}/cells.npz', cell=cell.astype('i4'), bd=c(bd), rnd=c(rnd), line=c(line), base=c(f0), N=c(N), **{'z_' + k: c(q) for k, q in Z.items()}); V = V + N * (h + line * .0008 * np.sin(u / 2.4) * S(-.2, -.8, NA[:, 2]))[:, None]
    return V
