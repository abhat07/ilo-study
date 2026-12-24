"""Folds, wrinkles, scales, hip shield and horn surfaces for the Polacanthus. Places are in metres at life size (x, z seen from the side); widths and heights of folds and scales are in sculpted size, K times larger.
The shield follows the plate in Hulke (1887): a sheet of small packed bony lumps, about 2 cm across, with four rows of larger low keeled ones on each side and nothing taller."""
import numpy as np
from skin import *
from sdf import normals
from bits import fold_lines, axis_s
from quad import fold_y, joint_folds, pack_scales
from head import *
from body import SP, K, KIND, around, on_piece, shield, bosses, skin_at

S = smoothstep
NECK = np.array([[2.22, .66], [2.05, .665], [1.85, .68], [1.65, .70], [1.45, .72], [1.2, .74]]) * K


def zones(V, N, G):
    """What each point is made of."""
    A, NA = fold_y(V, N); L = A / K; u, v = skull_uv(A); x, y, z = L.T; Z = {}; who, up, r = on_piece(L); kind = KIND[who]
    Z['who'], Z['up'], Z['kind'] = who.astype(float), up, kind.astype(float); Z['spike'] = S(.012, .0, G['spike']) * np.where(kind == 2, S(1.5, 1.2, r), S(-.02, .10, up + .03 * noise(A, .05, 91, 2)))
    top = z > np.interp(x, SP[::-1, 0], (SP[::-1, 1] * .4 + SP[::-1, 2] * .6)); d = np.where(top & (x > -.6) & (x < .9), shield(L), -.3) + .034 * noise(A, .34, 92, 2) + .012 * noise(A, .09, 93, 2)
    Z['sd'] = d; Z['shield'] = S(-.075, .055, d); s = around(x, y, z); Z['arc'] = s; b = np.zeros(len(L)); f = S(-.01, .03, d)
    rg = np.random.default_rng(8)
    for bx, bs in bosses():
        bx, bs, w = bx + rg.uniform(-.018, .018), bs + rg.uniform(-.010, .010), rg.uniform(.82, 1.15); a_, c_ = (x - bx) / (.050 * w), (s - bs) / (.034 * w); q = np.hypot(a_, c_); b = np.maximum(b, f * w * (S(1.0, .55, q) * .55 + .45 * np.clip(1 - np.abs(c_) * 1.3, 0, 1) * S(1.0, .3, q)))
    Z['boss'] = b; jaw = G['jaw'] < G['skull']; sj, hj = H_.sh(u, v, GAPE); wob = 12 * noise(A, .02, 92, 2)
    Z['beak'] = np.maximum(S(9, -9, u - np.interp(v, [-10, 20, 50, 75], [88, 66, 34, 16]) + wob) * ~jaw, S(-9, 9, sj - np.interp(hj, [-80, -30, 15], [318, 300, 282]) + wob) * jaw) * (np.minimum(G['skull'], G['jaw']) < .03)
    Z['horn'] = S(.010, .0, G['horn']) * S(.012, .030, np.minimum(G['skull'], G['cheek'])); Z['roof'] = S(.03, .0, np.minimum(G['skull'], G['horn'])) * S(70, 100, u) * S(480, 440, u) * S(.15, .55, NA[:, 0] * H_.SK[1, 0] + NA[:, 2] * H_.SK[1, 1]) * (v > 60); Z['jaw'] = jaw * S(480, 420, u); return Z


def strokes(b):
    r = np.random.default_rng(2); K_ = lambda pts, w, *a, **k: b.stroke([tuple(q * K for q in p) for p in pts], w, *a, **k)
    for i in range(6): x = .88 - i * .085 + r.uniform(-.01, .01); K_([(x, .84), (x - .02, .70), (x - .02, .58), (x, .47)], .036, -.0035 * r.uniform(.4, 1.1), taper=(.45, .5), shape='ridge')             # ribs, faint
    # flank before the thigh, thigh, rump
    K_([(.32, .90), (.375, .76), (.385, .62), (.355, .49)], .046, .007, .4, (.5, .35)); K_([(.42, .84), (.475, .74), (.485, .65), (.48, .58)], .030, .005, .4, (.5, .4)); K_([(-.24, .84), (-.225, .74), (-.19, .63), (-.14, .54)], .034, .010, .4, (.55, .3))
    K_([(.08, .92), (.14, .78), (.175, .65), (.19, .54)], .034, .007, .4, (.45, .3)); K_([(-.08, .86), (-.04, .73), (.01, .61), (.05, .51)], .034, .008, .4, (.45, .3)); K_([(-.36, .80), (-.7, .74), (-1.1, .68), (-1.6, .62)], .040, .003, .3, (.5, .5))
    # shoulder
    K_([(1.03, .84), (1.045, .73), (1.02, .61), (1.01, .50)], .032, .009, .4, (.45, .25)); K_([(.95, .72), (.965, .61), (.975, .52), (.99, .43)], .027, .008, .6, (.5, .25)); K_([(1.30, .82), (1.36, .72), (1.33, .60), (1.27, .49)], .034, .006, .4, (.45, .35)); K_([(1.50, .74), (1.56, .64), (1.53, .55), (1.45, .47)], .030, .007, .4, (.45, .4))
    K_([(1.32, .40), (1.285, .32), (1.27, .24), (1.275, .18)], .022, .004, .2, (.4, .45), rag=.2); K_([(.175, .41), (.12, .33), (.075, .25), (.04, .18)], .024, .004, .2, (.4, .45), rag=.2)


def face(b):
    W = lambda *p: [tuple(sk2w(np.array((u, 0, v), float) * 1e-3)[0][[0, 2]]) for u, v in p]; J = lambda *p: [tuple(jw2w(np.array((s_, 0, h_), float) * 1e-3, GAPE)[0][[0, 2]]) for s_, h_ in p]; k = b.stroke
    k(W((92, 4), (130, 6), (180, 6), (240, 6), (300, 10)), .0055, .0030, .6, (.05, .5)); k(W((120, 18), (170, 22), (230, 26), (290, 32)), .007, .0014, .5, (.4, .5)); k(J((250, -28), (190, -36), (130, -44), (70, -50)), .008, .0020, .5, (.4, .5)); k(W((224, 60), (262, 46), (304, 30), (322, 0)), .009, .0030, .5, (.4, .4))


def fields(V, N, G, Z):
    """Slack skin wherever there is no bone in it."""
    A, NA = fold_y(V, N); x, y, z = (A / K).T; h = np.zeros(len(V)); u, v = skull_uv(A); fc = np.minimum.reduce([G[k] for k in SKULLISH]); off = S(.0, .04, fc); low = lambda k: np.minimum.reduce([G[q] for q in G if q.startswith(k)])
    hard = np.maximum.reduce([Z[k] for k in ('shield', 'spike', 'beak', 'horn')]); fl = lambda s, w, sd, **k: fold_lines(A, s * K, w, sd, **k); limb = S(.0, .05, np.minimum(G['hind'], G['fore']) + .02)
    s, up = axis_s(A, NECK); m = S(1.32, 1.50, x) * off; h += .0085 * m * S(.20, -.10, up) * fold_lines(A, s + .30 * up, .080, 21, warp=.7, rough=.7) + .0040 * m * S(.28, .0, up) * fold_lines(A, s - .15 * up, .038, 22, warp=.9, rough=.8)      # neck collars
    m = S(1.02, .90, x) * S(.52, .66, x) * S(.82, .68, z) * limb; h += .0055 * m * fl(x - .30 * z, .075, 24, rough=.6); m = S(.66, .48, x) * S(.24, .36, x) * S(.95, .80, z) * S(.40, .50, z) * limb; h += .0065 * m * fl(x + .16 * z, .095, 25, rough=.8, sharp=.8)
    m = S(.62, .50, z) * S(.16, .32, x) * S(1.1, .95, x) * limb; h += .0040 * m * fl(z + .12 * x, .055, 26, rough=.8); m = S(-.26, -.40, x) * S(-1.7, -.9, x); h += .0055 * m * S(.20, -.04, z - np.interp(x, SP[::-1, 0], SP[::-1, 2]) - .10) * fl(x - .25 * z, .072, 27, rough=.6)
    h += .0055 * noise(A, .20, 28, 2) * off * S(.18, .4, z) * S(-1.9, -1.0, x); m = S(.02, -.015, G['hind']) * S(.46, .56, z) * S(.95, .80, z); h += .0050 * m * fl(x * .92 + z * .32, .080, 29, rough=.75); m = S(.02, -.015, G['fore']) * S(.44, .54, z) * S(.90, .76, z); h += .0050 * m * fl(x * .85 - z * .45, .072, 30, rough=.75)
    toe, fin = low('htoe'), low('fin'); hl, fr = np.minimum(G['hind'], toe), np.minimum(G['fore'], fin); J = lambda c, *a: joint_folds(A, tuple(q * K for q in c), *a)
    h += J((.12, .455), (.35, -.94), (1, .2), .100, .032, .0068, 51, hl) + J((.03, .155), (.05, -1), (1, .2), .080, .024, .0056, 52, hl) + J((.03, .29), (.3, -.95), (-1, 0), .11, .036, .0032, 58, hl)
    h += J((1.115, .37), (.1, -1), (1, .3), .090, .028, .0062, 53, fr) + J((1.21, .125), (0, -1), (1, 0), .070, .020, .0046, 54, fr) + J((1.19, .25), (.1, -1), (1, 0), .095, .031, .0030, 59, fr); h += .0026 * S(.014, -.003, np.minimum(toe, fin)) * S(-.2, .5, N[:, 2]) * fl(x, .022, 55, warp=.3, rough=.7)
    n_ = S(.02, .0, fc) * S(500, 450, u); r = np.hypot((u - EYE[0]) / 1.15, v - EYE[1]) * 1e-3 / ER; h += .0013 * n_ * S(1.05, 1.3, r) * S(2.8, 1.7, r) * (y > .04) * fold_lines(A, r * ER + .003 * noise(A, .025, 33), .0085, 31, warp=.25, rough=.75)
    h += .0018 * n_ * S(100, 160, u) * S(360, 300, u) * S(50, 10, v) * fold_lines(A, (u * .8 + v) * 1e-3, .019, 32, warp=.5, rough=.65); h *= 1 - hard; h *= 1 - S(1.45, 1.15, r) * (y > .04)
    # the shield swells gently out of the skin, with no lip, and carries its rows of low lumps
    return h + Z['shield'] * (.009 + .0040 * noise(A, .16, 35, 2)) + .024 * Z['boss'] * S(.0, .05, Z['sd'])


def scale_size(A, G, Z):
    x, y, z = (A / K).T; u, v = skull_uv(A); low = lambda k: np.minimum.reduce([G[q] for q in G if q.startswith(k)]); top, bot = (np.interp(x, SP[::-1, 0], SP[::-1, k]) for k in (1, 2)); t = np.clip((z - bot) / (top - bot + 1e-6), 0, 1)
    s = np.interp(t, [0, .2, .5, .85, 1], [.026, .029, .037, .043, .043]) * np.interp(x, [-2.5, -1.8, -.9, 0, .9, 1.5, 2.1], [.45, .58, .85, 1, 1, .80, .58]); leg = S(.035, -.007, np.minimum.reduce([G['hind'], G['fore'], low('htoe'), low('fin')])) * S(.65, .42, z); s = s * (1 - leg) + leg * np.interp(z, [0, .07, .18, .45], [.013, .018, .024, .030])
    s = s * (1 - Z['shield']) + Z['shield'] * .034; fc = np.minimum.reduce([G[k] for k in SKULLISH]); hd = S(.05, .0, fc) * S(540, 470, u); r = np.hypot(u - EYE[0], v - EYE[1]); f = np.interp(u, [60, 200, 400, 500], [.0085, .0110, .015, .018]) * np.interp(r, [20, 50, 110], [.55, .70, 1])
    return s * (1 - hd) + hd * (f * (1 - Z['roof']) + Z['roof'] * np.interp(u, [80, 200, 400], [.024, .034, .044]) * np.interp(r, [40, 80], [.6, 1]))


def sculpt(V, F, m, out, amp):
    f0 = V.copy(); b = Brush(V, F); strokes(b); face(b); G = dict(zip(m.gn, m.groups_at(V).T)); Z = zones(V, b.N, G); hard = np.maximum.reduce([Z[k] for k in ('shield', 'spike', 'beak', 'horn')])
    b.h *= 1 - np.maximum(hard, S(.03, .0, G['spike'])); V = b.apply(); N = normals(V, F); V = V + N * fields(V, N, G, Z)[:, None]
    if amp:
        N = normals(V, F); A, NA = fold_y(V, N); x, y, z = (A / K).T; u, v = skull_uv(A); size = scale_size(A, G, Z); line = mouth_lining(A, NA); fc = np.minimum.reduce([G[k] for k in SKULLISH]); sh = Z['shield']; soil = np.maximum.reduce([Z[k] for k in ('spike', 'beak', 'horn')])
        back = np.interp(x, SP[::-1, 0], SP[::-1, 1] * .55 + SP[::-1, 2] * .45); body = S(.03, .09, fc) * S(back - .10, back + .08, z) * S(-2.2, -1.6, x) * (G['spike'] > .02) * (Z['sd'] < -.02)      # loose round scutes among the scales of the back, thinning out down the flank
        h, cell, bd, rnd = pack_scales(V, A, size, body, (.085, .10), (1.5, 2.6)); c0 = size
        # each scale is either bone or skin: solid inside, broken up into separate scutes over the last few centimetres of the edge
        n = np.bincount(cell); at = np.bincount(cell, Z['sd']) / np.maximum(n, 1); Z['tile'] = sh_ = S(-.012, .012, at[cell] + .10 * (rnd - .62))
        h = h + sh_ * (1 - Z['boss']) * .0052 * (bd ** .7 - .55) * (.7 + .6 * rnd) + Z['roof'] * .0042 * (bd ** .6 - .5)                                                     # the shield's lumps and the head's tiles stand up as small domes
        # horn: streaks from root to tip, steps near the root
        up = Z['up']; who = Z['who']; L = A / K; from_ = np.c_[L[:, 0] - .35 * up, who * .31, up * .10]; hs = Z['spike'] * (.0016 * noise(from_, .012, 47, 2) * S(.05, .3, up) + .0011 * fold_lines(A, up * .35, .022, 45, warp=.3, rough=.5) * S(.65, .1, up) + .0012 * noise(A, .03, 40, 2))
        hb = np.maximum(Z['beak'], Z['horn']) * (.0007 * fold_lines(A, np.hypot(u - 130, v - 20) * 1e-3, .011, 50, warp=.35, rough=.6) + .0006 * noise(A, .009, 56, 2)); r = np.hypot((u - EYE[0]) / 1.15, v - EYE[1]) * 1e-3 / ER; lid = 1 - S(1.45, 1.05, r) * (y > .04)
        soft = (1 - hard) * (1 - line) * S(.05, .18, z) * S(.0, .035, fc); X, Zz = A[:, 0], A[:, 2]; fine = soft * (.0021 * fold_lines(A, X * .95 + Zz * .25, .034, 41, warp=.7, rough=.6) + .0016 * fold_lines(A, X * .75 - Zz * .62, .030, 42, warp=.7, rough=.8) + .0011 * fold_lines(A, Zz + .2 * X, .034, 43, warp=.8, rough=.9))
        h = amp * h * (1 - .30 * soft * S(0, -.0013, fine)) * (1 - soil) * (1 - line) * lid + hs + hb + fine * lid + line * .0006 * np.sin(u / 1.4) * S(-.2, -.8, NA[:, 2])
        c = lambda q: np.asarray(q, 'f4'); np.savez(f'{out}/cells.npz', cell=cell.astype('i4'), bd=c(np.where(soil > .5, 1, bd)), rnd=c(rnd), line=c(line), base=c(f0), N=c(N), streak=c(noise(from_, .010, 46, 2)), **{'z_' + k: c(q) for k, q in Z.items()}); V = V + N * h[:, None]
    return V
