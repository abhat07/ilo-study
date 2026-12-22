"""Add a skeleton and skin weights to the finished game file. Shape, normals, texture layout and pictures are copied through byte for byte.
python rig.py IN.glb OUT.glb        Joints have no rest rotation. Tables are in model space: x forward, y left, z up."""
import io, sys, numpy as np
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.interpolate import CubicSpline
from skin import smoothstep as S
from rigging import Diffuse, acc, chain, hat, load, read, top4, write
from head import ER, HINGE, PITCH, SK, jaw_rot, sk2w
from build import GAPE, model
from pose import HEAD, HIND, FORE

HNG = sk2w([HINGE[0], 0, HINGE[1]])[0]
SPX = [(.50, 1.97), (1.00, 1.98), (1.50, 1.97)]
NKX = [(2.08, 2.00), (2.42, 2.05), (2.74, 2.09), (3.03, 2.10)]
SKULL = (3.32, 2.07)                                                                # where the neck meets the back of the skull
TLX = [(-.50, 1.99), (-.86, 1.86), (-1.18, 1.68), (-1.48, 1.45), (-1.78, 1.24), (-2.08, 1.085), (-2.36, 1.00), (-2.60, .955)]
HY, FY = (.36, .455, .42, .425), (.46, .545, .468, .468)                            # how far out hip, knee, ankle, ball (shoulder, elbow, wrist, ball) sit
HB, FB = (.285, .055), (2.045, .055)                                                # where toes (fingers) hinge when the heel lifts
BLADE = (1.80, .42, 2.42)                                                           # top of the shoulder blade: it swings about this point, which carries the shoulder back and forth


def joints():
    J = [('pelvis', None, (0, 0, 1.95))]; add = lambda n, p, q: J.append((n, p, tuple(float(v) for v in q)))
    p = 'pelvis'
    for i, (x, z) in enumerate(SPX): add(f'spine{i + 1}', p, (x, 0, z)); p = f'spine{i + 1}'
    add('ribs', 'spine2', (1.15, 0, 1.85)); add('belly', 'spine2', (.95, 0, 1.45))
    for i, (x, z) in enumerate(NKX): add(f'neck{i + 1}', p, (x, 0, z)); p = f'neck{i + 1}'
    add('head', p, (SKULL[0], 0, SKULL[1])); add('jaw', 'head', (HNG[0], 0, HNG[2])); add('throat', 'neck3', (2.80, 0, 1.75))
    p = 'pelvis'
    for i, (x, z) in enumerate(TLX): add(f'tail{i + 1}', p, (x, 0, z)); p = f'tail{i + 1}'
    eye = model().eye
    for s, sg in (('L', 1), ('R', -1)):
        a = lambda n, par, q: add(n + s, par if par in ('pelvis', 'spine2', 'spine3', 'head') else par + s, (q[0], q[1] * sg, q[2])); at = lambda T, k, y: (T[k][0], y, T[k][1])
        a('eye', 'head', eye); a('lid', 'head', eye)
        H, K, A = (at(HIND, k, y) for k, y in zip(('top', 'mid', 'low'), HY))
        a('hipA', 'pelvis', H); a('hipB', 'pelvis', H); a('thigh', 'pelvis', H); a('kneeH', 'thigh', K); a('shin', 'thigh', K); a('ankleH', 'shin', A); a('foot', 'shin', A); a('toes', 'foot', (HB[0], HY[3], HB[1]))
        a('flank', 'spine2', (1.32, .60, 1.25))                                       # pushes out when elbow and knee squeeze the skin between them
        a('blade', 'spine3', BLADE); H, K, A = (at(FORE, k, y) for k, y in zip(('top', 'mid', 'low'), FY))
        a('armA', 'spine3', H)                                                      # a third and two thirds of the whole shoulder movement, blade included
        a('armB', 'spine3', H); a('arm', 'blade', H); a('elbowH', 'arm', K); a('fore', 'arm', K); a('wristH', 'fore', A); a('hand', 'fore', A); a('fingers', 'hand', (FB[0], FY[3], FB[1]))
    return J


def weights(P, F, M):
    J = joints(); ix = {n: i for i, (n, _, _) in enumerate(J)}; W = np.zeros((len(P), len(J)))
    # one point per place, so the two sides of a texture seam always agree
    sk = M < 2; key = np.round(P[sk] / 2e-5).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    V = P[sk][first]; f = F[(M[F] < 2).all(1)]; g = inv[np.searchsorted(np.where(sk)[0], f)]; g = g[(g[:, 0] != g[:, 1]) & (g[:, 1] != g[:, 2]) & (g[:, 0] != g[:, 2])]
    D = Diffuse(V, g); m = model(); G = dict(zip(m.gn, m.groups_at(V).T)); x, y, z = V.T; ay = np.abs(y); n = len(V); C01 = lambda a: np.clip(a, 0, 1); ax = np.zeros((n, len(J)))
    low = lambda k: np.minimum.reduce([G[q] for q in G if q.startswith(k)]); hind = np.minimum(G['hind'], low('htoe')); fore = np.minimum(G['fore'], low('fin')); skull = np.minimum.reduce([G[k] for k in HEAD])
    # ---- trunk, neck and tail: distance along the backbone, measured from the hips
    q = np.array([(-2.80, .92)] + TLX[::-1] + [(0, 1.98)] + SPX + NKX + [SKULL, (3.6, 1.98)]); t = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; k0 = len(TLX) + 1; t -= t[k0]; tt = np.linspace(t[0], t[-1], 900); C = CubicSpline(t, q)(tt)
    d = np.hypot(x[:, None] - C[None, :, 0], z[:, None] - C[None, :, 1]); e = np.exp(-(d - d.min(1)[:, None]) / .04); s = (e * tt).sum(1) / e.sum(1)
    s = np.where((x > -.3) & (x < 1.9), x, s) - .30 * S(1.75, 1.25, z) * S(1.9, 2.3, x)       # the breast stays with the chest when the neck turns
    a = chain(s, t[k0 + 1:-1], [.32, .30, .30, .24, .21, .19, .17, .13]); b = chain(-s, -t[k0 - 1:0:-1], [.30, .22, .19, .17, .17, .16, .14, .12]); back = s < 0
    ax[:, [ix[k] for k in ['pelvis', 'spine1', 'spine2', 'spine3', 'neck1', 'neck2', 'neck3', 'neck4', 'head']]] = a * ~back[:, None]; ax[:, [ix[k] for k in ['pelvis'] + [f'tail{i + 1}' for i in range(len(TLX))]]] += b * back[:, None]
    ax = C01(D(ax, .03))
    # ---- skull, horns and frill are one stiff piece. The change to moving skin happens in the neck, spreading along the skin and never across the gap under the frill
    solid = (skull < .014) & (x > 2.30); hd = solid.astype(float)
    for r_ in (.12, .12, .12, .10, .08, .06, .05, .04, .03): hd = np.where(solid, 1., C01(D(hd, r_)))   # ends without a step at the edge
    ax *= (1 - hd)[:, None]; ax[:, ix['head']] += hd
    # ---- how far each point turns with the thigh bone, and with the upper arm (0..1); the shoulder blade carries more skin than the arm
    aft = S(.25, -.10, x)                                                              # back of the thigh: outer and inner skin move together, or the outer edge arches off a pocket
    th = S(2.38, 1.30, z) * S(np.interp(x, [.3, .7], [.24, .52]), .02, hind) * S(-1.05, -.15, x + .15 * (1.6 - z)) * S(-.12 * aft, .20, ay) * S(1.40, .55, x)
    sure = S(1.18, .98, z) * S(.05, .01, hind) * S(.10, .18, ay) * (x < 1.1)
    th = np.maximum(th * (x < 1.45), sure); th = C01(D(th, np.interp(z, [.85, 1.10, 1.45], [.015, .060, .125]))); th += (1 - th) * S(1.02, .85, z) * (hind < .03) * (x < 1.0)
    bl = S(2.62, 2.05, z) * S(.70, .06, fore) * S(.80, 1.62, x) * S(2.95, 2.25, x) * S(.02, .40, ay)
    ar = S(2.12, 1.28, z) * S(.55, .02, fore) * S(.85, 1.66, x) * S(2.85, 2.22, x) * S(.02, .30, ay)
    sure = S(1.14, .96, z) * S(.05, .01, fore) * S(.20, .30, ay) * (x > 1.4) * (x < 2.5)
    ar = np.maximum(ar, sure); ar = C01(D(ar, np.interp(z, [.80, 1.05, 1.40], [.015, .060, .125]))); ar += (1 - ar) * S(1.00, .84, z) * (fore < .03) * (x > 1.4)
    bl = C01(D(bl, .11)); lk = np.zeros((n, len(J)))
    # ---- knee, ankle, toes; elbow, wrist, fingers
    def bends(J3, ball, gate, hw, an_hw, sg):
        K, A = J3['mid'], J3['low']; out = J3['out']; dx, dz = x - K[0], z - K[1]
        k = S(1, -1, (dz + out * dx * .10) / (hw + .28 * np.clip(-out * dx, 0, .5)))         # wide on the inside of the bend, tight over the joint
        a_ = S(1, -1, (dz + K[1] - A[1] + .2 * (x - A[0])) / an_hw); b_ = S(-1, 1, ((x - ball[0]) * .82 - (z - ball[1]) * .57) / (.05 + .35 * np.clip(z - ball[1], 0, .12))) * (z < .3)
        return [C01(D(v * gate, r)) for v, r in zip((k, a_, b_), sg)]
    legs = (('hind', th, bends(HIND, HB, S(.35, .85, th), .17, .15, (.040, .025, .012)), ('pelvis', 'hipA', 'hipB', 'thigh', 'kneeH', 'shin', 'ankleH', 'foot', 'toes')),
            ('fore', ar, bends(FORE, FB, S(.35, .85, ar), .15, .12, (.038, .022, .010)), ('blade', 'armA', 'armB', 'arm', 'elbowH', 'fore', 'wristH', 'hand', 'fingers')))
    for _, T, (kn, an, ba), nm in legs:
        T3, Kn, An = hat(T, 3), hat(kn, 2), hat(an, 2)
        for sd, sg in (('L', 1), ('R', -1)):
            on = np.where(z > .95, S(-.09, .09, y * sg), y * sg > 0) * (hat(th, 3)[:, 0] if nm[0] == 'blade' else 1); put = lambda k, v: lk.__setitem__((slice(None), ix[nm[k] + sd]), lk[:, ix[nm[k] + sd]] + v)
            if nm[0] == 'blade': put(0, on * bl * T3[:, 0])
            put(1, on * T3[:, 1]); put(2, on * T3[:, 2]); u = on * T3[:, 3]
            put(3, u * Kn[:, 0]); put(4, u * Kn[:, 1]); u = u * Kn[:, 2]; put(5, u * An[:, 0]); put(6, u * An[:, 1]); u = u * An[:, 2]; put(7, u * (1 - ba)); put(8, u * ba)
    w = ax * (hat(th, 3)[:, 0] * hat(ar, 3)[:, 0] * (1 - bl))[:, None] + lk
    # ---- jaw: stiff along the beak, a web of skin at the mouth corner, fading into the throat
    u, v = SK @ np.vstack([x, z, np.ones(n)]); s_, h_ = jaw_rot(GAPE) @ np.vstack([u, v, np.ones(n)]); jaw = np.where(G['jaw'] < G['skull'], 1., 0.) * S(-.06, .22, s_) * S(.055, -.02, h_)
    jaw = C01(D(jaw * (x > 2.95), np.interp(s_, [.10, .45], [.040, .004]))) * (G['frill'] > .03); beak = s_ > .80; jaw = np.where(beak, np.round(jaw), jaw); w *= (1 - jaw)[:, None]; w[:, ix['jaw']] += jaw
    f_ = F[(M[F] < 2).all(1)]; at = np.full(len(P), -1); at[np.where(sk)[0]] = inv; at = at[f_]; cut = beak[at].all(1) & (np.ptp(jaw[at], axis=1) > .5)      # upper and lower beak are joined by a few triangles in the model: they would stretch into strings
    drop = np.zeros(len(F), bool); drop[np.where((M[F] < 2).all(1))[0][cut]] = True
    # ---- soft parts ride on their parent and only add a little of their own
    def soft(name, par, k_): k_ = C01(D(k_, .06)); got = sum(w[:, ix[p]] for p in par); mv = k_ * got; [w.__setitem__((slice(None), ix[p]), w[:, ix[p]] * (1 - k_)) for p in par]; w[:, ix[name]] += mv
    soft('ribs', ['spine1', 'spine2', 'spine3'], .85 * S(.35, .85, x) * S(1.95, 1.50, x) * S(2.75, 2.30, z))
    soft('belly', ['pelvis', 'spine1', 'spine2', 'spine3', 'ribs'], .8 * S(.35, .85, x) * S(1.75, 1.35, x) * S(1.70, 1.15, z))
    for sd, sg in (('L', 1), ('R', -1)):                                          # flank: added on top, so the skin keeps what the leg gives it
        k_ = C01(D(np.exp(-((x - 1.36) / .20) ** 2 - ((z - 1.24) / .26) ** 2) * S(.30, .55, y * sg), .05)); w[:, ix['flank' + sd]] += k_ * w[:, [ix[p] for p in ('spine1', 'spine2', 'spine3', 'ribs', 'belly', 'pelvis')]].sum(1)
        for p in ('spine1', 'spine2', 'spine3', 'ribs', 'belly', 'pelvis'): w[:, ix[p]] *= 1 - k_
    soft('throat', ['neck2', 'neck3', 'neck4'], .7 * S(2.45, 2.70, x) * S(3.15, 2.95, x) * S(1.95, 1.70, z))
    W[sk] = w[inv]
    # ---- hooves, eyes, tongue: each piece stays rigid
    pt = np.where(~sk)[0]; f = np.searchsorted(pt, F[(M[F] == 2).all(1)]); Q = P[pt]; key = np.round(Q / 2e-5).astype(np.int64); _, fi, iv = np.unique(key, axis=0, return_index=True, return_inverse=True); f = iv.ravel()[f]
    nc, lab = connected_components(coo_matrix((np.ones(len(f) * 3), (f.ravel(), np.roll(f, 1, 1).ravel())), (len(fi),) * 2), False); lab = lab[iv.ravel()]; cnt = {}
    for c in range(nc):
        i = np.where(lab == c)[0]; ce = Q[i].mean(0); sd = 'L' if ce[1] > 0 else 'R'; k_ = 'jaw' if ce[0] > 3 and abs(ce[1]) < .1 else ('eye' if ce[0] > 3 else 'fingers' if ce[0] > 1.25 else 'toes') + sd
        W[pt[i]] = 0; W[pt[i], ix[k_]] = 1; cnt[k_] = cnt.get(k_, 0) + 1
    print('pieces', cnt, '| weights add up to', W.sum(1).min().round(4), '..', W.sum(1).max().round(4)); return J, W, drop


def shaded(src, P, F, M):
    """Faces just inside the beak. The soft shadow was baked with the mouth shut, so they are pitch black when it opens; further back that is right."""
    j, B = read(src); pr = j['meshes'][0]['primitives']; uv = np.vstack([acc(j, B, p['attributes']['TEXCOORD_0']) for p in pr]); t = j['textures'][j['materials'][pr[1]['material']]['occlusionTexture']['index']]
    v = j['bufferViews'][j['images'][t['source'] if 'source' in t else t['extensions']['EXT_texture_webp']['source']]['bufferView']]; A = np.asarray(Image.open(io.BytesIO(B[v.get('byteOffset', 0):][:v['byteLength']])).convert('RGB'))[..., 0]
    px = lambda u: A[np.clip((u[:, 1] * len(A)).astype(int), 0, len(A) - 1), np.clip((u[:, 0] * len(A)).astype(int), 0, len(A) - 1)].astype(int); c = P[F].mean(1); lit = np.max([px((uv[F] * np.array(w)[None, :, None]).sum(1)) for w in ((1/3, 1/3, 1/3), (2/3, 1/6, 1/6), (1/6, 2/3, 1/6), (1/6, 1/6, 2/3))], axis=0)
    return (M[F] == 1).all(1) & (c[:, 0] > 3.70) & (c[:, 2] < 1.55) & (np.abs(c[:, 1]) < .13) & (lit < 40)


def caps(P, F, W, M, drop, nrm, dark):
    """Leaving out the triangles that join the two halves of the beak opens a rim on each: close each with the smallest surface that fits, coloured from the dark skin of the eye socket: light enough to see when open, dark enough to stay the thin dark line of the approved model when shut."""
    _, a, inv = np.unique(np.round(P / 2e-5).astype(np.int64), axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); jaw = W[:, [c[0] for c in joints()].index('jaw')][a] > .5; X = P[a]
    ed = lambda t: {(p, q) for r in inv[t] for p, q in zip(r, np.roll(r, -1)) if p != q}; cut, kept = ed(F[drop]), ed(F[~drop]); rim = [(q, p) for p, q in kept if (q, p) in cut and jaw[p] == jaw[q]]     # runs the way the missing faces did
    V, N, own, T = [], [], [], []; hue = np.where(M == 1)[0]; hue = hue[np.argmin(np.linalg.norm(P[hue] - [3.676, -.228, 2.11], axis=1))]
    for half in (True, False):
        nxt = {}; [nxt.setdefault(p, []).append(q) for p, q in rim if jaw[p] == half]; runs = []
        heads = set(nxt) - {q for v in nxt.values() for q in v}
        while nxt:                                                                 # follow the rim into runs, then join the runs' ends into one loop
            p = next((h for h in heads if h in nxt), next(iter(nxt))); r = [p]
            while r[-1] in nxt:
                v = nxt[r[-1]]; q = v.pop()
                if not v: del nxt[r[-1]]
                r.append(q)
            runs.append(r)
        opened = [r for r in runs if r[0] != r[-1]]; loops = [r[:-1] for r in runs if r[0] == r[-1]]
        while opened:
            r = opened.pop(0)
            while opened: k = min(range(len(opened)), key=lambda k: np.linalg.norm(X[opened[k][0]] - X[r[-1]])); r += opened.pop(k)
            loops.append(r)
        print('rim', 'jaw' if half else 'skull', 'loops', [len(r) for r in loops])
        for r in loops:
            m = len(r); Y = X[r]; best = np.zeros((m, m)); how = np.zeros((m, m), int); area = lambda i, j, k: np.linalg.norm(np.cross(Y[j] - Y[i], Y[k] - Y[i]))
            for w in range(2, m):
                for i in range(m - w): c = [best[i, k] + best[k, i + w] + area(i, k, i + w) for k in range(i + 1, i + w)]; best[i, i + w] = min(c); how[i, i + w] = i + 1 + int(np.argmin(c))
            todo = [(0, m - 1)]
            while todo:
                i, j = todo.pop()
                if j - i < 2: continue
                k = how[i, j]; todo += [(i, k), (k, j)]; t = Y[[i, k, j]]; nn = np.cross(t[1] - t[0], t[2] - t[0]); L = np.linalg.norm(nn)
                if L > 1e-9: T.append(np.arange(3) + 3 * len(T)); V.append(t); N.append(np.tile(nn / L, (3, 1))); own += [a[r[i]], a[r[k]], a[r[j]]]
    k = F[dark].ravel(); T = np.vstack([np.array(T), np.arange(len(k)).reshape(-1, 3) + 3 * len(T)]); own = np.r_[own, k].astype(int)
    return np.vstack(V + [P[k]]), np.vstack(N + [nrm[k]]), own, np.full(len(own), hue), T


if __name__ == '__main__':
    P, N, F, M = load(sys.argv[1]); J, W, drop = weights(P, F, M); O, Q = top4(W); dark = shaded(sys.argv[1], P, F, M) & ~drop; print('mouth faces recoloured', int(dark.sum())); write(sys.argv[1], sys.argv[2], J, O, Q, M, 'Triceratops', ER, np.degrees(PITCH), drop | dark, caps(P, F, W, M, drop, N, dark))
