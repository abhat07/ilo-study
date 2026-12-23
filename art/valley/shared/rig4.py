"""Skeleton and skin weights for the four-legged animals after the Triceratops. Same method as triceratops/rig.py, with its distances worked out from the length of the legs (hip to knee, shoulder to elbow) and of the trunk (hip to shoulder).
Each animal's rig.py gives a Rig its joint positions. Model space: x forward, y left, z up. Joints have no rest rotation."""
import sys, numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.interpolate import CubicSpline
from skin import smoothstep as S
from rigging import Diffuse, chain, hat, load, top4, write

C01 = lambda a: np.clip(a, 0, 1)


class Rig:
    """model, H (quad.Head), GAPE, HIND, FORE: pose tables. HIP: pelvis (x, z). SPX, NKX, TLX: joints (x, z) of spine (three), neck and tail; SKULL: where the neck meets the skull; END, NOSE: how far the backbone line runs past the last joints.
    HY, FY: how far out hip, knee, ankle, ball (shoulder, elbow, wrist, ball) sit. HB, FB: toe hinges. BLADE: top of the shoulder blade. RIBS, BELLY: joints (x, z). FLANK: (x, y, z). THROAT: joint (x, z), its neck parent, then x from, full, full, to, and z top, full.
    BZ: heights over which belly skin joins in. HEAD: groups of the stiff skull. KH, KJ: size of skull and jaw against the Triceratops's. BEAK: metres ahead of the jaw hinge where upper and lower lip are cut apart. DARK: a point on dark skin that colours the inside of the lips.
    extra(rig, V, w, ix, D, G): last changes to the weights (plates, spikes, crest)."""
    extra = None; BEAK = None; KH = KJ = 1.; SOFT = .03

    def __init__(s, **k): s.__dict__.update(k); s.m = s.model(); s.J = s.joints(); s.ix = {n: i for i, (n, _, _) in enumerate(s.J)}

    def joints(s):
        J = [('pelvis', None, (s.HIP[0], 0, s.HIP[1]))]; add = lambda n, p, q: J.append((n, p, tuple(float(v) for v in q))); p = 'pelvis'
        for i, (x, z) in enumerate(s.SPX): add(f'spine{i + 1}', p, (x, 0, z)); p = f'spine{i + 1}'
        add('ribs', 'spine2', (s.RIBS[0], 0, s.RIBS[1])); add('belly', 'spine2', (s.BELLY[0], 0, s.BELLY[1]))
        for i, (x, z) in enumerate(s.NKX): add(f'neck{i + 1}', p, (x, 0, z)); p = f'neck{i + 1}'
        hn = s.H.sk2w([s.H.hinge[0], 0, s.H.hinge[1]])[0]; add('head', p, (s.SKULL[0], 0, s.SKULL[1])); add('jaw', 'head', (hn[0], 0, hn[2])); add('throat', s.THROAT[1], (s.THROAT[0][0], 0, s.THROAT[0][1])); p = 'pelvis'
        for i, (x, z) in enumerate(s.TLX): add(f'tail{i + 1}', p, (x, 0, z)); p = f'tail{i + 1}'
        for sd, sg in (('L', 1), ('R', -1)):
            a = lambda n, par, q: add(n + sd, par if par in ('pelvis', 'spine2', 'spine3', 'head') else par + sd, (q[0], q[1] * sg, q[2])); at = lambda T, k, y: (T[k][0], y, T[k][1])
            a('eye', 'head', s.m.eye); a('lid', 'head', s.m.eye); H, K, A = (at(s.HIND, k, y) for k, y in zip(('top', 'mid', 'low'), s.HY))
            a('hipA', 'pelvis', H); a('hipB', 'pelvis', H); a('thigh', 'pelvis', H); a('kneeH', 'thigh', K); a('shin', 'thigh', K); a('ankleH', 'shin', A); a('foot', 'shin', A); a('toes', 'foot', (s.HB[0], s.HY[3], s.HB[1]))
            a('flank', 'spine2', s.FLANK); a('blade', 'spine3', s.BLADE); H, K, A = (at(s.FORE, k, y) for k, y in zip(('top', 'mid', 'low'), s.FY))
            a('armA', 'spine3', H); a('armB', 'spine3', H); a('arm', 'blade', H); a('elbowH', 'arm', K); a('fore', 'arm', K); a('wristH', 'fore', A); a('hand', 'fore', A); a('fingers', 'hand', (s.FB[0], s.FY[3], s.FB[1]))
        return J

    def weights(s, P, F, M):
        J, ix, m = s.J, s.ix, s.m; W = np.zeros((len(P), len(J))); sk = M < 2; key = np.round(P[sk] / 2e-5).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
        V = P[sk][first]; f = F[(M[F] < 2).all(1)]; g = inv[np.searchsorted(np.where(sk)[0], f)]; g = g[(g[:, 0] != g[:, 1]) & (g[:, 1] != g[:, 2]) & (g[:, 0] != g[:, 2])]
        D = Diffuse(V, g); G = dict(zip(m.gn, m.groups_at(V).T)); x, y, z = V.T; ay = np.abs(y); n = len(V); ax = np.zeros((n, len(J))); low = lambda k: np.minimum.reduce([G[q] for q in G if q.startswith(k)])
        hind = np.minimum(G['hind'], low('htoe')); fore = np.minimum(G['fore'], low('fin')); skull = np.minimum.reduce([G[k] for k in s.HEAD])
        zh, zk, zs, ze, xs = s.HIND['top'][1], s.HIND['mid'][1], s.FORE['top'][1], s.FORE['mid'][1], s.FORE['top'][0]; T = xs - s.HIND['top'][0]; Lh, Lf = zh - zk, zs - ze; a, b, t_ = Lh / .82, Lf / .72, T / 1.96; xm = .62 * T
        # ---- trunk, neck and tail: distance along the backbone, measured from the hips
        q = np.array([s.END] + s.TLX[::-1] + [s.HIP] + s.SPX + s.NKX + [s.SKULL, s.NOSE]); t = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; k0 = len(s.TLX) + 1; t -= t[k0]; tt = np.linspace(t[0], t[-1], 1400); C = CubicSpline(t, q)(tt); sp = np.zeros(n)
        for i in range(0, n, 20000): d = np.hypot(x[i:i + 20000, None] - C[None, :, 0], z[i:i + 20000, None] - C[None, :, 1]); e = np.exp(-(d - d.min(1)[:, None]) / .04); sp[i:i + 20000] = (e * tt).sum(1) / e.sum(1)
        sp = np.where((x > -.15 * T) & (x < xs - .07 * T), x, sp) - .30 * t_ * S(zs + .04 * Lf, zs - .65 * Lf, z) * S(xs - .04 * T, xs + .16 * T, x)       # the breast stays with the chest when the neck turns
        gap = lambda p: .62 * (np.diff(p)[:-1] + np.diff(p)[1:]) / 2; u, v = chain(sp, t[k0 + 1:-1], gap(t[k0:])), chain(-sp, -t[k0 - 1:0:-1], gap(-t[k0::-1])); back = sp < 0
        ax[:, [ix[k] for k in ['pelvis', 'spine1', 'spine2', 'spine3'] + [f'neck{i + 1}' for i in range(len(s.NKX))] + ['head']]] = u * ~back[:, None]; ax[:, [ix[k] for k in ['pelvis'] + [f'tail{i + 1}' for i in range(len(s.TLX))]]] += v * back[:, None]; ax = C01(D(ax, s.SOFT))
        # ---- the skull is one stiff piece; the change to moving skin spreads down the neck
        solid = (skull < .014 * s.KH) & (sp > t[-2] - .02); hd = solid.astype(float)
        for r_ in (.10, .08, .06, .05, .04, .03): hd = np.where(solid, 1., C01(D(hd, r_ * s.KH)))
        ax *= (1 - hd)[:, None]; ax[:, ix['head']] += hd
        # ---- how far each point turns with the thigh bone, and with the upper arm (0..1); the shoulder blade carries more skin than the arm
        aft = S(.13 * T, -.05 * T, x); th = S(zh + .49 * Lh, zk + .17 * Lh, z) * S(np.interp(x, [.15 * T, .36 * T], [.24 * a, .52 * a]), .02, hind) * S(-1.05 * a, -.15 * a, x + .15 * (zh - .38 * a - z)) * S(-.12 * a * aft, .20 * a, ay) * S(.71 * T, .28 * T, x)
        sure = S(zk + .02 * Lh, zk - .22 * Lh, z) * S(.05, .01, hind) * S(.10 * a, .18 * a, ay) * (x < xm); th = np.maximum(th * (x < .74 * T), sure); th = C01(D(th, np.interp(z, [zk - .38 * Lh, zk - .07 * Lh, zk + .35 * Lh], [.015 * a, .06 * a, .125 * a]))); th += (1 - th) * S(zk - .17 * Lh, zk - .38 * Lh, z) * (hind < .03) * (x < xm)
        bl = S(zs + 1.25 * Lf, zs + .46 * Lf, z) * S(.70 * b, .06, fore) * S(xs - .60 * T, xs - .18 * T, x) * S(xs + .49 * T, xs + .14 * T, x) * S(.02, .40 * b, ay)
        ar = S(zs + .55 * Lf, ze + .39 * Lf, z) * S(.55 * b, .02, fore) * S(xs - .58 * T, xs - .16 * T, x) * S(xs + .44 * T, xs + .12 * T, x) * S(.02, .30 * b, ay)
        sure = S(ze + .19 * Lf, ze - .06 * Lf, z) * S(.05, .01, fore) * S(.20 * b, .30 * b, ay) * (x > xm) * (x < xs + .27 * T); ar = np.maximum(ar, sure); ar = C01(D(ar, np.interp(z, [ze - .28 * Lf, ze + .07 * Lf, ze + .55 * Lf], [.015 * b, .06 * b, .125 * b]))); ar += (1 - ar) * S(ze, ze - .22 * Lf, z) * (fore < .03) * (x > xm)
        bl = C01(D(bl, .11 * b)); lk = np.zeros((n, len(J)))
        # ---- knee, ankle, toes; elbow, wrist, fingers
        def bends(J3, ball, gate, c, hw, an_hw, sg):
            K, A = J3['mid'], J3['low']; out = J3['out']; dx, dz = x - K[0], z - K[1]; k = S(1, -1, (dz + out * dx * .10) / (hw * c + .28 * np.clip(-out * dx, 0, .5 * c)))
            a_ = S(1, -1, (dz + K[1] - A[1] + .2 * (x - A[0])) / (an_hw * min(c, A[1] / .40))); b_ = S(-1, 1, ((x - ball[0]) * .82 - (z - ball[1]) * .57) / (.05 * c + .35 * np.clip(z - ball[1], 0, .12 * c))) * (z < .3 * c)
            return [C01(D(v_ * gate, r * c)) for v_, r in zip((k, a_, b_), sg)]
        legs = ((th, bends(s.HIND, s.HB, S(.35, .85, th), a, .17, .15, (.040, .025, .012)), ('pelvis', 'hipA', 'hipB', 'thigh', 'kneeH', 'shin', 'ankleH', 'foot', 'toes')), (ar, bends(s.FORE, s.FB, S(.35, .85, ar), b, .15, .12, (.038, .022, .010)), ('blade', 'armA', 'armB', 'arm', 'elbowH', 'fore', 'wristH', 'hand', 'fingers')))
        for (T_, (kn, an, ba), nm), zc in zip(legs, (zk - .26 * Lh, ze - .07 * Lf)):
            T3, Kn, An = hat(T_, 3), hat(kn, 2), hat(an, 2)
            for sd, sg in (('L', 1), ('R', -1)):
                on = np.where(z > zc, S(-.09, .09, y * sg), y * sg > 0) * (hat(th, 3)[:, 0] if nm[0] == 'blade' else 1); put = lambda k, v_: lk.__setitem__((slice(None), ix[nm[k] + sd]), lk[:, ix[nm[k] + sd]] + v_)
                if nm[0] == 'blade': put(0, on * bl * T3[:, 0])
                put(1, on * T3[:, 1]); put(2, on * T3[:, 2]); u = on * T3[:, 3]; put(3, u * Kn[:, 0]); put(4, u * Kn[:, 1]); u = u * Kn[:, 2]; put(5, u * An[:, 0]); put(6, u * An[:, 1]); u = u * An[:, 2]; put(7, u * (1 - ba)); put(8, u * ba)
        w = ax * (hat(th, 3)[:, 0] * hat(ar, 3)[:, 0] * (1 - bl))[:, None] + lk
        # ---- jaw: stiff along the front, a web of skin at the mouth corner, fading into the throat
        k = s.KJ; uu, vv = s.H.uv(V); s_, h_ = (q_ * 1e-3 for q_ in s.H.sh(uu, vv, s.GAPE)); jaw = np.where(G['jaw'] < G['skull'], 1., 0.) * S(-.06 * k, .22 * k, s_) * S(.055 * k, -.02 * k, h_); jaw = C01(D(jaw * (sp > t[-2] - .05), np.interp(s_, [.10 * k, .45 * k], [.040 * k, .004 * k]))); drop = np.zeros(len(F), bool)
        if s.BEAK is not None:
            beak = s_ > s.BEAK; jaw = np.where(beak, np.round(jaw), jaw); at = np.full(len(P), -1); at[np.where(sk)[0]] = inv; at = at[f]; drop[np.where((M[F] < 2).all(1))[0][beak[at].all(1) & (np.ptp(jaw[at], axis=1) > .5)]] = True      # the few triangles that join the lips would stretch into strings
        w *= (1 - jaw)[:, None]; w[:, ix['jaw']] += jaw
        # ---- soft parts ride on their parent and only add a little of their own
        def soft(name, par, k_): k_ = C01(D(k_, .06 * t_)); got = sum(w[:, ix[p]] for p in par); mv = k_ * got; [w.__setitem__((slice(None), ix[p]), w[:, ix[p]] * (1 - k_)) for p in par]; w[:, ix[name]] += mv
        soft('ribs', ['spine1', 'spine2', 'spine3'], .85 * S(.18 * T, .43 * T, x) * S(.99 * T, .77 * T, x)); soft('belly', ['pelvis', 'spine1', 'spine2', 'spine3', 'ribs'], .8 * S(.18 * T, .43 * T, x) * S(.89 * T, .69 * T, x) * S(*s.BZ, z)); fx, fy, fz = s.FLANK
        for sd, sg in (('L', 1), ('R', -1)):                                          # flank: added on top, so the skin keeps what the leg gives it
            k_ = C01(D(np.exp(-((x - fx) / (.20 * t_)) ** 2 - ((z - fz) / (.26 * b)) ** 2) * S(.5 * fy, .92 * fy, y * sg), .05 * t_)); on = ('spine1', 'spine2', 'spine3', 'ribs', 'belly', 'pelvis'); w[:, ix['flank' + sd]] += k_ * w[:, [ix[p] for p in on]].sum(1)
            for p in on: w[:, ix[p]] *= 1 - k_
        _, _, a0, a1, a2, a3, zt, zb = s.THROAT; soft('throat', [f'neck{i + 1}' for i in range(len(s.NKX))], .7 * S(a0, a1, x) * S(a3, a2, x) * S(zt, zb, z))
        if s.extra: w = s.extra(s, V, w, ix, D, G)
        W[sk] = w[inv]
        # ---- hooves, eyes, tongue: each piece stays rigid
        pt = np.where(~sk)[0]; f = np.searchsorted(pt, F[(M[F] == 2).all(1)]); Q = P[pt]; key = np.round(Q / 2e-5).astype(np.int64); _, fi, iv = np.unique(key, axis=0, return_index=True, return_inverse=True); f = iv.ravel()[f]; nc, lab = connected_components(coo_matrix((np.ones(len(f) * 3), (f.ravel(), np.roll(f, 1, 1).ravel())), (len(fi),) * 2), False); lab = lab[iv.ravel()]; cnt = {}; eye = np.array(m.eye)
        for c in range(nc):
            i = np.where(lab == c)[0]; ce = Q[i].mean(0); sd = 'L' if ce[1] > 0 else 'R'; k_ = ('fingers' if ce[0] > xm else 'toes') + sd if ce[2] < .3 * a else 'eye' + sd if np.linalg.norm(ce * [1, sg_(ce[1]), 1] - eye) < 1.2 * s.ER else 'head' if s.upper(ce) else 'jaw'; W[pt[i]] = 0; W[pt[i], ix[k_]] = 1; cnt[k_] = cnt.get(k_, 0) + 1
        print('pieces', cnt, '| weights add up to', W.sum(1).min().round(4), '..', W.sum(1).max().round(4)); return W, drop

    def upper(s, c):
        """Is this piece a tooth of the upper row?"""
        T = getattr(s.m, 'teeth', None)
        if not T: return False
        d = [np.linalg.norm((t[0] + t[1]) / 2 - c * [1, sg_(c[1]), 1]) for t in T]; k = int(np.argmin(d)); return d[k] < .02 and T[k][4]

    def caps(s, P, F, W, M, drop):
        """Leaving out the triangles that join the lips opens a rim on each side: close each with the smallest surface that fits, in the colour of DARK."""
        _, a, inv = np.unique(np.round(P / 2e-5).astype(np.int64), axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); jaw = W[:, s.ix['jaw']][a] > .5; X = P[a]; V, N, own, T = [], [], [], []; hue = np.where(M == 1)[0]; hue = hue[np.argmin(np.linalg.norm(P[hue] - s.DARK, axis=1))]
        ed = lambda t: {(p, q) for r in inv[t] for p, q in zip(r, np.roll(r, -1)) if p != q}; cut, kept = ed(F[drop]), ed(F[~drop]); rim = [(q, p) for p, q in kept if (q, p) in cut and jaw[p] == jaw[q]]
        for half in (True, False):
            nxt = {}; [nxt.setdefault(p, []).append(q) for p, q in rim if jaw[p] == half]; runs = []; heads = set(nxt) - {q for v in nxt.values() for q in v}
            while nxt:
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
        return np.vstack(V), np.vstack(N), np.array(own), np.full(len(own), hue), np.array(T)

    def run(s, name):
        src, dst = sys.argv[1:3]; P, _, F, M = load(src); W, drop = s.weights(P, F, M); O, Q = top4(W); cut = drop.any(); write(src, dst, s.J, O, Q, M, name, s.ER, np.degrees(s.H.pitch), drop if cut else None, s.caps(P, F, W, M, drop) if cut else None)


sg_ = lambda v: 1 if v > 0 else -1
