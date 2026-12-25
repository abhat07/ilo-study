"""Armour, scales and folds for the Sarcosuchus. Places are in the drawing's metres (x, z seen from the side); the finished heights are multiplied by K.
The back carries two rows of broad pitted plates in one unbroken band from behind the head to the middle of the tail, each lapping over the front of the next, with a low keel towards the side (Sereno and others 2001). Skin grew over them in life, so the steps are soft and there is no raised rim round the band. Scales elsewhere follow living crocodiles: loose oval lumps on the flanks, square tiles on the belly and tail."""
import numpy as np
from skin import *
from sdf import normals
from bits import fold_lines
from quad import fold_y, pack_scales
from head import *
from body import SP, K, along, around, band, row, HIP, KNEE, ANK, SHO, ELB, WRI

S = smoothstep
low = lambda G, k: np.minimum.reduce([G[q] for q in G if q.startswith(k)])
_r = np.random.default_rng(11); R1, R2, R3 = _r.uniform(-1, 1, 4000), _r.uniform(-1, 1, 4000), _r.uniform(0, 1, 4000)
pick = lambda R, *i: R[(sum(np.asarray(q).astype(int) * m for q, m in zip(i, (1, 97, 389)))) % 4000]


def zones(A, NA, G):
    L = A / K; x, y, z = L.T; u, v = skull_uv(A); t = along(L); s = around(x, y, z); fc = np.minimum.reduce([G[k] for k in SKULLISH]) / K; side = np.minimum(G['body'] + .03, 9)
    leg = S(.05, -.01, np.minimum(G['hind'], low(G, 'htoe'))) * S(.0, .06, G['body'] + .03); arm = S(.05, -.01, np.minimum(G['fore'], low(G, 'fin'))) * S(.0, .06, G['body'] + .03)
    r = np.hypot((u - EYE[0]) / 1.15, v - EYE[1]) * 1e-3 / ER; crest = S(.010, .0, G['crest'])
    n = row(x) + .05 * noise(L, .16, 90, 2) + .03 * pick(R1, np.floor(s / .02) * 0 + np.floor(row(x)), y * 0); k = np.floor(n); f = n - k; w = band(x) * (1 + .07 * pick(R1, k)) + .010 * noise(L, .09, 91, 2)
    on = (z > np.interp(x, SP[::-1, 0], SP[::-1, 1] * .5 + SP[::-1, 2] * .5)) * S(.96, 1.0, n) * S(-1.70, -1.64, x); sd = w - .030 * np.abs(2 * f - 1) ** 5 - s + (on - 1) * .5
    return dict(t=t, arc=s, leg=leg, arm=arm, r=r, crest=crest, n=n, f=f, sd=sd, plate=S(-.004, .008, sd), head=S(.05, .0, fc) * S(1760 * K, 1600 * K, u))


def grid(a, b):
    """Rows of tiles: how far from the nearest joint (0 on it, 1 well inside), and a number for each tile."""
    i = np.floor(b); a = a + .16 * pick(R1, i + 900); j = np.floor(a); e = lambda q: .5 - np.abs(q - np.floor(q) - .5); d = np.minimum(e(a), e(b)); return np.clip(d / .20, 0, 1), pick(R3, i + 900, j + 900)


def plates(L, Z):
    """Height of the bony plates, metres."""
    x = L[:, 0]; n, f, s, sd = Z['n'], Z['f'], Z['arc'], Z['sd']; k = np.floor(n); w = band(x); big = S(.10, .30, w); lap = f ** 1.4 * S(1.0, .86, f)
    h = Z['plate'] * (.006 + .011 * lap * (.4 + .6 * big) * (1 + .25 * pick(R2, k))) * (.45 + .55 * S(.0, .05, sd))
    h -= Z['plate'] * .0065 * S(.012, .002, s) * (.5 + .5 * big)                                                                # joint down the middle of the back
    keel = np.exp(-((s - w * (.60 + .03 * pick(R1, k, 0 * k + 3))) / (.020 + .012 * f)) ** 2) * S(-.9, -.3, x); h += Z['plate'] * keel * .010 * S(0, .60, f) * S(1., .66, f) * (.35 + .65 * big)
    pit = noise(L, .021, 92) ; h -= Z['plate'] * .0030 * S(.10, .45, pit) * S(.03, .12, f) * S(1, .92, f); h += Z['plate'] * .0025 * noise(L, .06, 93, 2)
    # loose oval lumps in lines beyond the edge of the band, smaller and rarer lower down
    c = (s - w - .010) / .068; i = np.floor(c); q = c - i - .5; m = n * 1.0 + .5 * (i % 2); j = np.floor(m); p = m - j - .5; there = (pick(R3, i, j) > .10 + .16 * i) * (i >= 0) * (i < 4) * S(2.95, 2.7, x) * S(-1.7, -1.4, x) * (1 - np.maximum(Z['leg'], Z['arm']))
    a = (.86 - .10 * i) * (1 + .15 * pick(R1, i, j)); e = np.hypot(q / .42, p / .40) / a; bump = there * np.clip(1 - e ** 2, 0, 1) ** .7; h += bump * (.013 - .0016 * i) * (.75 + .25 * np.exp(-(q / .10) ** 2)); Z['lump'] = bump; return h


def face(b):
    W = lambda *p: [tuple(sk2w(np.array((u, 0, v), float) * K * 1e-3)[0][[0, 2]]) for u, v in p]; J = lambda *p: [tuple(jw2w(np.array((s_, 0, h_), float) * K * 1e-3, GAPE)[0][[0, 2]]) for s_, h_ in p]; k = b.stroke
    k(W((250, 200), (330, 176), (450, 130), (560, 96)), .016, .0030, .4, (.4, .5)); k(W((1040, 60), (1160, 90), (1290, 130), (1420, 160)), .014, .0036, .4, (.4, .5)); k(W((1290, 170), (1400, 178), (1520, 176)), .012, .0030, .4, (.4, .5))
    k(W((1400, 26), (1490, 40), (1600, 44), (1700, 36)), .014, .0045, .5, (.2, .5)); k(J((760, -70), (560, -90), (360, -110), (180, -120)), .016, .0036, .4, (.4, .5)); k(W((1560, 190), (1610, 130), (1620, 60)), .016, .0040, .4, (.4, .5))


def fields(A, NA, G, Z):
    """Loose skin: throat, sides of the neck, behind the limbs, the bend of every joint. Sculpted size."""
    x, y, z = (A / K).T; u, v = skull_uv(A); t = Z['t']; fc = np.minimum.reduce([G[k] for k in SKULLISH]); limb = np.maximum(Z['leg'], Z['arm']); on = (1 - limb) * S(0, .05, fc) * (1 - Z['plate']) * (1 - Z['crest']); fl = lambda q, w, sd, **k: fold_lines(A, q * K, w * K, sd, **k)
    h = on * .0070 * S(2.35, 2.7, x) * S(.95, .70, t) * fl(x - .25 * z, .115, 21, warp=.6, rough=.7) + on * .0032 * S(2.6, 2.9, x) * S(.8, .5, t) * fl(x + .2 * z, .052, 23, warp=.8, rough=.8)
    h += on * .0062 * S(2.2, 2.0, x) * S(1.4, 1.8, x) * S(.85, .55, t) * fl(x - .25 * z, .120, 24, rough=.7) + on * .0065 * S(.20, .45, x) * S(.95, .7, x) * S(.9, .6, t) * fl(x + .25 * z, .110, 25, rough=.7) + on * .0055 * S(-.1, -.3, x) * S(-1.0, -.6, x) * S(.85, .5, t) * fl(x - .3 * z, .10, 27, rough=.7)
    h += on * .0040 * S(.62, .45, t) * S(.18, .32, t) * S(.4, .8, x) * S(2.2, 1.9, x) * fl(z + .1 * x, .085, 26, rough=.8) + on * .0070 * noise(A, .26, 28, 2) * S(-3.5, -2, x)
    for g, a, b, c, w, r_, k in (('hind', HIP, KNEE, ANK, .062, .23, .0052), ('fore', SHO, ELB, WRI, .050, .18, .0045)):
        L = A / K; n = (a - b) / np.linalg.norm(a - b) + (c - b) / np.linalg.norm(c - b); n = n / np.linalg.norm(n); q = L - b; ax = (c - a) / np.linalg.norm(c - a); o = S(.05, -.01, G[g]); h += k * o * S(r_, r_ * .35, np.linalg.norm(q, axis=1)) * (.30 + .70 * S(-.05, .08, q @ n)) * fl(q @ ax, w, 40 + int(w * 1e3), warp=.35, rough=.7)
        h += k * .7 * o * S(r_ * .8, r_ * .3, np.linalg.norm(L - c, axis=1)) * fl(z + .2 * x, w * .7, 60 + int(w * 1e3), warp=.35, rough=.7)
    toe = np.minimum(low(G, 'htoe'), low(G, 'fin')); h += .0022 * S(.012, -.004, toe) * S(-.2, .5, NA[:, 2]) * fl(x * .85 + y * .5, .027, 55, warp=.3, rough=.7); r = Z['r']; ey = y > .04
    h += .0014 * S(.03, 0, fc) * S(1.05, 1.3, r) * S(3., 1.7, r) * ey * fold_lines(A, r * ER + .004 * noise(A, .03, 33), .0095, 31, warp=.25, rough=.75); return h * (1 - S(1.45, 1.15, r) * ey)


def scale_size(A, G, Z):
    x, y, z = (A / K).T; u, v = (q / K for q in skull_uv(A)); s = np.interp(Z['t'], [0, .3, .6, 1], [.046, .038, .038, .042]) * np.interp(x, [-4.9, -3.6, -2, -.5, 2.2, 3.1], [.40, .62, .85, 1, 1, .72]); limb = np.maximum(Z['leg'], Z['arm'])
    s = s * (1 - limb) + limb * np.interp(z, [0, .10, .3, .8], [.018, .022, .029, .036]); hd = Z['head']; return K * (s * (1 - hd) + hd * np.interp(u, [40, 300, 900, 1300, 1700], [.024, .028, .030, .034, .042]) * np.interp(Z['r'], [1, 2.4], [.55, 1]))


def sculpt(V, F, m, out, amp):
    f0 = V.copy(); b = Brush(V, F); face(b); G = dict(zip(m.gn, m.groups_at(V).T)); V = b.apply(); N = normals(V, F); A, NA = fold_y(V, N); Z = zones(A, NA, G); V = V + N * fields(A, NA, G, Z)[:, None]
    if amp:
        N = normals(V, F); A, NA = fold_y(V, N); L = A / K; x, y, z = L.T; u, v = skull_uv(A); t = Z['t']; line = mouth_lining(A, NA); fc = np.minimum.reduce([G[k] for k in SKULLISH]); lid = 1 - S(1.40, 1.05, Z['r']) * (y > .04) * S(.05, 0, fc); limb = np.maximum(Z['leg'], Z['arm'])
        h, cell, bd, rnd = pack_scales(V, A, scale_size(A, G, Z), 0 * x, amp=1.5)
        # belly and tail: square tiles in rings round the body, in place of the packed scales
        off = (1 - limb) * S(.02, .08, fc) * (1 - Z['plate']) * (1 - Z['crest']); tail = S(-.75, -1.15, x + .32 * noise(L, .22, 95, 2)); q = np.maximum(S(.27, .17, t + .07 * noise(L, .16, 96, 2)), tail) * off; j = q > .5; Z['tile'] = j.astype(float)
        ring = np.interp(x, [-4.95, -1.2, 0, 3.2], [.048, .086, .090, .080]); wide = np.interp(x, [-4.95, -3, -1.2, 0, 3.2], [.036, .056, .078, .080, .070]); a = np.where(x < 0, np.cumsum(np.r_[0, np.full(599, 5 / 599)] / np.interp(-np.linspace(0, 5, 600), [-4.95, -1.2, 0], [.048, .086, .090]))[np.clip((-x / 5 * 599).astype(int), 0, 599)] + np.mod(-x, 5 / 599) / ring, -x / ring)
        bt, rt = grid(a + .20 * noise(L, .16, 97, 2), Z['arc'] / wide + .22 * noise(L, .16, 98, 2)); hj = K * .0050 * (bt ** .7 - .6) * np.interp(x, [-4.9, -3], [.45, 1]); h = np.where(j, hj, h); bd = np.where(j, bt, bd); rnd = np.where(j, rt, rnd)
        hd = Z['head']; h = h * (1 - .45 * hd) + hd * K * (.0022 * noise(A, .010, 99, 2) - .0028 * S(.15, .5, noise(A, .017, 100)) * S(.2, .8, Z['r'] / 3)); p = plates(L, Z)
        n = np.floor(Z['n']); bd = np.where(Z['plate'] > .5, np.clip(np.minimum.reduce([Z['f'] / .12, (1 - Z['f']) / .05, Z['arc'] / .02, Z['sd'] / .02]), 0, 1), bd); rnd = np.where(Z['plate'] > .5, pick(R3, n, 0 * n + 7), rnd)
        h = h * (1 - Z['plate']) * (1 - .8 * S(0, .3, Z['lump'])) * (1 - Z['crest']) + K * p * (1 - Z['crest']) + Z['crest'] * K * .0022 * fold_lines(A, x + .5 * z, .020, 101, warp=.4, rough=.6)
        bd = np.where(Z['lump'] > .05, np.clip(Z['lump'] * 2.5, 0, 1), bd); h = amp * h * (1 - line) * lid
        c = lambda q: np.asarray(q, 'f4'); np.savez(f'{out}/cells.npz', cell=cell.astype('i4'), bd=c(bd), rnd=c(rnd), line=c(line), base=c(f0), N=c(N), **{'z_' + k: c(q) for k, q in Z.items()}); V = V + N * (h + line * .0007 * np.sin(u / 2.) * S(-.2, -.8, NA[:, 2]))[:, None]
    return V
