"""Folds, wrinkles, scales and horn surfaces for the Psittacosaurus. Coordinates are world x, z seen from the side.
Skin follows the Frankfurt fossil (Vinther and others 2016): small, even scales over the body, dense square ones in rows under the belly and tail, larger ones round the ankle and on the sitting pad, clusters of raised ones on the shoulder."""
import numpy as np
from skin import *
from sdf import normals
from bits import fold_lines, axis_s
from quad import fold_y, joint_folds, pack_scales
from head import *
from body import SP, NECKLINE, TOES

S = smoothstep
NECK = np.vstack([[2.34, 2.12], NECKLINE[::-1][1:], [1.30, 1.66]])
LUMPS = np.array([(1.74, 1.66, .040), (1.62, 1.72, .036), (1.68, 1.55, .044), (1.80, 1.54, .032), (1.56, 1.60, .040), (1.61, 1.45, .042), (1.74, 1.43, .034), (1.52, 1.47, .034), (1.55, 1.32, .038), (1.66, 1.31, .030), (1.47, 1.35, .030), (1.49, 1.20, .034), (1.58, 1.20, .026), (1.44, 1.09, .026), (1.86, 1.64, .026)])      # clusters of raised dark scales: x, z, radius


def zones(A, NA, G):
    """Which material each point is: horny beak and cheek-horn sheath, and the raised shoulder scales."""
    u, v = skull_uv(A); y = A[:, 1] * 1e3; z = {}; wob = noise(A, .05, 91, 2); hd = near(A); jaw = G['jaw'] < G['skull']; s_, h_ = H_.sh(u, v, GAPE)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(HORN[:, :3], axis=0), axis=1))]; ss = np.linspace(0, s[-1], 200); L = np.stack([np.interp(ss, s, HORN[:, i]) for i in range(3)], 1); z['na'] = ss[cKDTree(L).query(np.c_[u, y, v])[1]] / s[-1]
    z['horn'] = hd * S(.03, .008, G['horn']) * S(.40, .47, z['na'] + .03 * wob); z['jaw'] = hd * jaw * S(800, 700, u)
    bu = S(8, -8, u - np.interp(v, [-20, 30, 90, 160, 230, 300], [196, 170, 132, 104, 84, 66]) + 10 * wob) * ~jaw; bl = S(-8, 8, s_ - np.interp(h_, [-190, -90, 30, 60], [545, 560, 580, 582]) + 10 * wob) * jaw
    z['beak'] = np.maximum(bu, bl) * (np.minimum(G['skull'], G['jaw']) < .06) * hd; k = np.min([np.hypot(A[:, 0] - a, A[:, 2] - b) / r for a, b, r in LUMPS], 0); z['lump'] = S(1.05, .55, k + .25 * wob) * (y > 150) * (NA[:, 1] > .1); return z


def strokes(b):
    r = np.random.default_rng(3); K = b.stroke
    for i in range(7):                                                                  # ribs, faint, high on the side
        x = 1.30 - i * .125 + r.uniform(-.015, .015); L = .55 + r.uniform(-.06, .06); top = 1.90 + r.uniform(-.04, .04)
        K([(x, top), (x - .04, top - L * .45), (x - .045, top - L * .8), (x - .02, top - L)], .046, -.0045 * r.uniform(.4, 1.1), taper=(.45, .5), shape='ridge')
    # flank fold in front of the thigh, thigh, rump and tail
    K([(.58, 1.86), (.68, 1.62), (.72, 1.40), (.68, 1.18)], .050, .0070, .4, (.5, .35)); K([(.72, 1.74), (.81, 1.52), (.84, 1.32), (.79, 1.12)], .040, .0040, .4, (.5, .4))
    K([(-.50, 1.76), (-.47, 1.60), (-.42, 1.46), (-.33, 1.32)], .042, .012, .4, (.55, .3)); K([(.12, 1.90), (.22, 1.68), (.29, 1.46), (.31, 1.28)], .044, .008, .4, (.45, .3)); K([(-.20, 1.80), (-.12, 1.58), (.00, 1.38), (.10, 1.20)], .044, .009, .4, (.45, .3))
    K([(-.50, 1.66), (-.90, 1.60), (-1.40, 1.60), (-1.9, 1.62)], .036, .005, .3, (.3, .5))
    # shoulder: blade edge, back of the upper arm, chest
    K([(1.30, 1.90), (1.36, 1.70), (1.40, 1.50), (1.34, 1.30)], .040, .009, .4, (.45, .25)); K([(1.86, 1.72), (1.90, 1.55), (1.84, 1.38), (1.72, 1.24)], .036, .006, .4, (.45, .35)); K([(1.41, 1.24), (1.33, 1.10), (1.28, .98)], .028, .006, .4, (.45, .4))
    K([(.30, 1.14), (.20, .92), (.10, .72), (.03, .56)], .032, .005, .2, (.4, .45), rag=.2)


def face(b):
    W = lambda *p: [tuple(sk2w(np.array((u, 0, v), float) * 1e-3)[0][[0, 2]]) for u, v in p]; J = lambda *p: [tuple(jw2w(np.array((s_, 0, h_), float) * 1e-3, GAPE)[0][[0, 2]]) for s_, h_ in p]; K = b.stroke
    K(W((215, 44), (270, 50), (340, 52), (430, 56)), .010, .0048, .6, (.05, .6)); K(W((290, 34), (370, 32), (460, 36), (540, 50)), .012, .0034, .6, (.4, .5)); K(W((250, 90), (330, 104), (410, 104)), .013, .0026, .5, (.4, .5))
    K(J((440, -30), (350, -40), (250, -48), (160, -44)), .015, .0038, .5, (.4, .5)); K(J((400, -100), (300, -106), (200, -106), (120, -96)), .015, .0036, .5, (.4, .5)); K(W((640, 210), (668, 130), (672, 40), (650, -50)), .022, .0058, .4, (.45, .4)); K(W((296, 330), (240, 300), (200, 250)), .014, .0030, .4, (.4, .5))


def fields(V, N, G, Z):
    """Slack skin over the whole animal."""
    A, NA = fold_y(V, N); x, y, z = A.T; h = np.zeros(len(V)); u, v = skull_uv(A); fc = np.where(near(A), np.minimum.reduce([G[k] for k in SKULLISH]), 1.); off = S(.0, .055, fc); low = lambda k: np.minimum.reduce([G[q] for q in G if q.startswith(k)])
    hard = np.maximum(Z['horn'], Z['beak']); fl = lambda s, w, sd, **k: fold_lines(A, s, w, sd, **k); limb = S(.0, .075, np.minimum(G['hind'], G['arm']) + .025); back = np.interp(x, SP[::-1, 0], SP[::-1, 2])
    s, up = axis_s(A, NECK); m = S(1.62, 1.88, x) * off * S(1.2, 1.4, z); h += .011 * m * S(.28, -.14, up) * fl(s + .30 * up, .092, 21, warp=.7, rough=.7) + .0050 * m * S(.34, .0, up) * fl(s - .15 * up, .045, 22, warp=.9, rough=.8)      # neck collars
    m = S(1.45, 1.70, x) * S(1.60, 1.30, z) * off * limb; h += .0055 * m * fl(z + .5 * x, .078, 23)
    m = S(1.42, 1.30, x) * S(.88, 1.08, x) * S(1.62, 1.35, z) * limb; h += .0070 * m * fl(x - .30 * z, .085, 24, rough=.6)                                                       # armpit
    m = S(1.12, .80, x) * S(.40, .60, x) * S(1.95, 1.60, z) * S(.95, 1.1, z) * limb; h += .0036 * m * fl(x + .16 * z, .110, 25, rough=.8)                                      # flank
    m = S(-.34, -.54, x) * S(-2.2, -1.1, x); h += .0075 * m * S(.36, -.08, (z - back) / .7) * fl(x - .35 * z, .080, 27, rough=.6)
    h += .0070 * noise(A, .23, 28, 2) * off * S(.35, .75, z) * S(-2.4, -1.3, x)
    m = S(.025, -.018, G['hind']) * S(.95, 1.2, z) * S(1.85, 1.55, z); h += .0062 * m * fl(x * .92 + z * .32, .098, 29, rough=.75)
    toe, fin = low('toe'), low('fin'); hl, fr = np.minimum(G['hind'], toe), np.minimum(G['arm'], fin); J = lambda *a: joint_folds(A, *a)
    h += J((.477, 1.263), (.0, -1), (1, .1), .145, .042, .0070, 51, hl) + J((.047, .454), (.2, -1), (1, .3), .105, .030, .0074, 52, hl) + J((.25, .13), (.6, -.8), (.6, .8), .09, .028, .0050, 58, hl) + J((1.300, .900), (.9, .3), (.3, .9), .115, .033, .0060, 53, fr) + J((1.790, .800), (.8, -.6), (.6, .8), .070, .023, .0044, 54, fr)
    h += .0036 * S(.017, -.0035, np.minimum(toe, fin)) * S(-.2, .5, N[:, 2]) * fl(np.where(fin < toe, z, x), .026, 55, warp=.3, rough=.7)
    # face: rings round the eye, wrinkles over the cheek and behind the nostril
    n_ = S(.03, .0, fc) * (1 - hard) * S(800, 720, u); r = np.hypot((u - EYE[0]) / 1.12, v - EYE[1]) * 1e-3 / ER; h += .0024 * n_ * S(1.05, 1.3, r) * S(3.0, 1.6, r) * (y > .08) * fl(r * ER + .005 * noise(A, .04, 33), .0145, 31, warp=.25, rough=.75)
    a, q = u - 215, v - 44; rr = np.hypot(a, q) + 1e-6; an = np.arctan2(q, a); h += .0038 * n_ * S(36, 80, rr) * S(470, 250, rr) * S(-1.2, -.7, an) * S(1.1, .6, an) * fl(rr * 1e-3 + .04 * an, .031, 32, warp=.45, rough=.65)
    r2 = np.hypot((u - NOS[0]) / 1.3, v - NOS[1]); h += .0016 * n_ * S(38, 50, r2) * S(130, 74, r2) * fl(r2 * 1e-3, .013, 36, warp=.3, rough=.8)
    bro = n_ * np.exp(-((u - 420) / 120) ** 2 - ((v - 340) / 48) ** 2) * (y > .06); h += bro * (.0050 * noise(A, .028, 60, 2) - .0046 * S(.12, .34, noise(A, .040, 61)))      # rough low bosses round the eye
    hz = S(.05, .012, G['horn']) * near(A) * (1 - Z['horn']); h += hz * .0044 * fl(Z['na'] * .30, .030, 62, warp=.5, rough=.6)                                                      # skin crowding up to the horn's sheath
    h *= 1 - hard; return h * (1 - S(1.45, 1.15, r) * (y > .08) * near(A)) + .0085 * Z['lump']


def scale_size(A, G, Z):
    x, y, z = A.T; u, v = skull_uv(A); low = lambda k: np.minimum.reduce([G[q] for q in G if q.startswith(k)]); top, bot = (np.interp(x, SP[::-1, 0], SP[::-1, k]) for k in (1, 2)); t = np.clip((z - bot) / (top - bot + 1e-6), 0, 1)
    s = np.interp(t, [0, .2, .5, .85, 1], [.024, .023, .025, .027, .027]) * np.interp(x, [-3.8, -2.6, -1.2, 0, 1.7, 2.2], [.50, .66, .88, 1, 1, .78]); leg = S(.042, -.008, np.minimum.reduce([G['hind'], G['arm'], low('toe'), low('fin')])) * S(1.45, .95, z)
    s = s * (1 - leg) + leg * np.interp(z, [0, .12, .30, .46, .62, .95], [.016, .018, .026, .032, .024, .023]); hand = S(.02, -.006, low('fin')); s = s * (1 - hand) + .016 * hand                      # largest round the ankle, finest on the toes and fingers
    s = np.where(np.abs(x + .48) < .34, np.maximum(s, .038 * S(1.38, 1.24, z) * S(.32, .16, y)), s); fc = np.minimum.reduce([G[k] for k in SKULLISH]); hd = S(.08, .0, fc) * S(900, 740, u) * near(A); r = np.hypot(u - EYE[0], v - EYE[1])
    return s * (1 - hd) + hd * np.interp(u, [60, 260, 520, 800], [.013, .017, .022, .027]) * np.interp(r, [44, 92, 190], [.50, .65, 1])


def sculpt(V, F, m, out, amp):
    f0 = V.copy(); b = Brush(V, F); strokes(b); face(b); G = dict(zip(m.gn, m.groups_at(V).T)); A, NA = fold_y(V, b.N); Z = zones(A, NA, G); b.h *= 1 - np.maximum(Z['horn'], Z['beak']); V = b.apply(); N = normals(V, F); V = V + N * fields(V, N, G, Z)[:, None]
    if amp:
        N = normals(V, F); A, NA = fold_y(V, N); x, y, z = A.T; u, v = skull_uv(A); hard = np.maximum(Z['horn'], Z['beak']); hd = near(A); line = mouth_lining(A, NA) * hd; fc = np.where(hd, np.minimum.reduce([G[k] for k in SKULLISH]), 1.)
        body = S(.04, .12, fc) * S(.95, 1.32, z) * S(-1.7, -1.0, x); h, cell, bd, rnd = pack_scales(V, A, scale_size(A, G, Z), body, (.13, .16), (1.35, 1.9)); na = Z['na']
        hs = Z['horn'] * (.0022 * fold_lines(A, na * .30 + .008 * noise(A, .05, 44), .022, 48, warp=.25, rough=.5) * S(.98, .6, na) + .0011 * noise(A * [1, .35, 1], .012, 49, 2) - .0034 * S(.040, .0, np.abs(na - .435 + .03 * noise(A, .05, 91, 2))))
        rim = np.where(G['jaw'] < G['skull'], np.interp(H_.sh(u, v, GAPE)[0], np.array(LO)[::-1, 0], np.array(LO)[::-1, 1]) - H_.sh(u, v, GAPE)[1], v - np.interp(u, np.array(UP)[:, 0], np.array(UP)[:, 2]))      # height from the beak's cutting edge, kept smooth: marks tear a thin edge
        hb = Z['beak'] * S(10, 52, rim) * (.0012 * fold_lines(A, np.hypot(u - 210, v - 60) * 1e-3, .020, 50, warp=.35, rough=.6) + .0008 * noise(A, .015, 56, 2)); r = np.hypot((u - EYE[0]) / 1.12, v - EYE[1]) * 1e-3 / ER; lid = 1 - S(1.45, 1.05, r) * (y > .08) * hd
        soft = (1 - hard) * (1 - line) * S(.08, .30, z) * S(.0, .05, fc); fine = soft * (.0024 * fold_lines(A, x * .95 + z * .25, .040, 41, warp=.7, rough=.6) + .0018 * fold_lines(A, x * .75 - z * .62, .034, 42, warp=.7, rough=.8) + .0012 * fold_lines(A, z + .2 * x, .038, 43, warp=.8, rough=.9))
        h = amp * h * (1 - .30 * soft * S(0, -.0017, fine)) * (1 - hard) * (1 - line) * lid + hs + hb + fine * lid + line * .0010 * np.sin(u / 2.4) * S(-.2, -.8, NA[:, 2]); c = lambda q: np.asarray(q, 'f4')
        np.savez(f'{out}/cells.npz', cell=cell.astype('i4'), bd=c(np.where(hard > .5, 1, bd)), rnd=c(rnd), line=c(line), base=c(f0), N=c(N), **{'z_' + k: c(q) for k, q in Z.items()}); V = V + N * h[:, None]
    return V
