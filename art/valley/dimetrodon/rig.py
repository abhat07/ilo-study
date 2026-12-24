"""Skeleton and skin weights for the Dimetrodon. Weights are worked out at the size it was sculpted (two and a half times life), then points and joints are shrunk together, once, and everything after this file is life size.
The joints are those of shared/rig4.py, so walk4.ts can walk it; the weights are its own, because its legs are held out to the side and rig4 measures along upright ones. Knees and elbows point outwards here, and the walk keeps them so.
python rig.py IN.glb OUT.glb        Joints have no rest rotation. Tables are in model space: x forward, y left, z up."""
import sys, tempfile, numpy as np
from skin import smoothstep as S
from rigging import Diffuse, chain, hat, load, top4, write
from body import ANK, ELB, HIP, KNEE, LIFE, SHO, WRI, back, limb_side
from head import ER, GAPE, HINGE, H_, PITCH, sk2w, skull_uv
from build import model
from shrink import shrink, welded

HNG = sk2w([HINGE[0], 0, HINGE[1]])[0]
SPX, NKX, SKULL = [(.50, 1.10), (1.05, 1.13), (1.60, 1.12)], [(2.12, 1.08), (2.44, 1.10), (2.74, 1.14)], (3.02, 1.20)
TLX = [(-.40, 1.02), (-.80, .97), (-1.20, .89), (-1.58, .80), (-1.95, .71), (-2.30, .63), (-2.62, .58), (-2.90, .53)]
BALL_H, BALL_F = (.415, .635, .060), (2.110, .775, .052)


def joints():
    J = [('pelvis', None, (0, 0, HIP[2]))]; add = lambda n, p, q: J.append((n, p, tuple(float(v) for v in q))); p = 'pelvis'
    for i, (x, z) in enumerate(SPX): add(f'spine{i + 1}', p, (x, 0, z)); p = f'spine{i + 1}'
    add('ribs', 'spine2', (1.20, 0, 1.0)); add('belly', 'spine2', (.95, 0, .70))
    for i, (x, z) in enumerate(NKX): add(f'neck{i + 1}', p, (x, 0, z)); p = f'neck{i + 1}'
    add('head', p, (SKULL[0], 0, SKULL[1])); add('jaw', 'head', (HNG[0], 0, HNG[2])); add('throat', 'neck2', (2.72, 0, .86)); p = 'pelvis'
    for i, (x, z) in enumerate(TLX): add(f'tail{i + 1}', p, (x, 0, z)); p = f'tail{i + 1}'
    eye = model().eye
    for s, sg in (('L', 1), ('R', -1)):
        a = lambda n, par, q: add(n + s, par if par in ('pelvis', 'spine2', 'spine3', 'head') else par + s, (q[0], q[1] * sg, q[2]))
        a('eye', 'head', eye); a('lid', 'head', eye); a('hipA', 'pelvis', HIP); a('hipB', 'pelvis', HIP); a('thigh', 'pelvis', HIP); a('kneeH', 'thigh', KNEE); a('shin', 'thigh', KNEE); a('ankleH', 'shin', ANK); a('foot', 'shin', ANK); a('toes', 'foot', BALL_H)
        a('flank', 'spine2', (.75, .38, .85)); a('blade', 'spine3', (1.94, .24, 1.28)); a('armA', 'spine3', SHO); a('armB', 'spine3', SHO); a('arm', 'blade', SHO); a('elbowH', 'arm', ELB); a('fore', 'arm', ELB); a('wristH', 'fore', WRI); a('hand', 'fore', WRI); a('fingers', 'hand', BALL_F)
    return J


def weights(P, F, M):
    J = joints(); ix = {n: i for i, (n, _, _) in enumerate(J)}; W = np.zeros((len(P), len(J))); sk = M < 2; at = np.cumsum(sk) - 1; f = at[F[(M[F] < 2).all(1)]]; first, inv, _ = welded(P[sk], f); V = P[sk][first]; g = inv[f]; g = g[(g[:, 0] != g[:, 1]) & (g[:, 1] != g[:, 2]) & (g[:, 0] != g[:, 2])]; D = Diffuse(V, g)
    m = model(); G = dict(zip(m.gn, m.groups_at(V).T)); x, y, z = V.T; ay = np.abs(y); A = V * [1, 0, 1] + np.abs(V) * [0, 1, 0]; n = len(V); cl = lambda a: np.clip(a, 0, 1); low = lambda k: np.minimum.reduce([G[q] for q in G if q.startswith(k)])
    # ---- backbone by distance along the body only, the same from belly to the top of the sail, so nothing shears; the breast stays with the chest when the neck turns
    s = x - .28 * S(1.0, .70, z) * S(2.0, 2.35, x); w = np.zeros((n, len(J))); pv = [q[0] for q in SPX + NKX] + [SKULL[0]]; a = chain(s, pv, np.r_[.26, .27, .27, .20, .15, .14, .10])
    skull = np.minimum.reduce([G[k] for k in ('skull', 'jaw', 'cheek')]); u, v = skull_uv(V); u, v = u / 1e3, v / 1e3; hd = S(1.16, 1.00, u) * (x > 2.7) * S(.05, .02, skull); hd = np.maximum(hd, (u < 1.0) * (x > 2.9)); a *= (1 - hd)[:, None]; a[:, -1] += hd
    b = chain(-s, [-q[0] for q in TLX], np.r_[.22, .20, .20, .19, .18, .17, .15, .13]); rear = s < 0
    w[:, [ix[k] for k in ['pelvis', 'spine1', 'spine2', 'spine3', 'neck1', 'neck2', 'neck3', 'head']]] = a * ~rear[:, None]; w[:, [ix[k] for k in ['pelvis'] + [f'tail{i + 1}' for i in range(len(TLX))]]] += b * rear[:, None]
    fin = S(.0, .10, z - back(x)) * S(.03, .0, G['sail']); w = cl(D(w, np.where(u < .95, .006, .035) * (1 - .8 * fin)))
    body = w.copy(); w = body.copy(); lk = np.zeros((n, len(J)))
    # ---- limbs: measured along the bones. The ball of the hip and shoulder is buried in the body, so the skin takes over along the upper bone, a third of the turn at a time
    bl = S(.50, 1.10, z) * S(1.45, 1.25, z) * S(1.50, 1.85, x) * S(2.45, 2.20, x) * S(.12, .28, ay) * S(.16, .02, G['fore']); bl = cl(D(bl, .08)); keep = 1.
    for g_, bones, toe, ball, nm, lo, hi, r1, r2 in (('hind', (HIP, KNEE, ANK), 'htoe', BALL_H, ('hipA', 'hipB', 'thigh', 'kneeH', 'shin', 'ankleH', 'foot', 'toes'), .02, .72, .17, .075), ('fore', (SHO, ELB, WRI), 'fin', BALL_F, ('armA', 'armB', 'arm', 'elbowH', 'fore', 'wristH', 'hand', 'fingers'), .02, .66, .15, .062)):
        t1, t2, _ = limb_side(A, bones); L1, L2 = (np.linalg.norm(bones[i + 1] - bones[i]) for i in (0, 1)); G_ = np.minimum(G[g_], low(toe)); near = (np.abs(x - bones[1][0]) < .85) & (G_ < .13); bis = (bones[2] - bones[1]) / L2 - (bones[0] - bones[1]) / L1; bis /= np.linalg.norm(bis)
        far = (t2 > .06) & (t1 > .5); on = near * S(lo, hi, np.where(far, 1, t1)) * S(.12, .02, G_) * S(.10, .30, ay); on = np.where(near & ((t1 > .82) | far) & (ay > .42) & (G_ < .05), 1, on); on = cl(D(on, np.interp(z, [.35, .60, .9], [.015, .05, .10]))); on = np.maximum(on, (z < bones[1][2] - .16) & near & (G_ < .05) & (ay > .3))
        kn = cl(D(S(-r1, r1, (A - bones[1]) @ bis) * near, .025)); an = cl(D(S(r2, -r2, z - bones[2][2] - .015) * near, .014)); ba = cl(D(S(-.05, .05, (x - ball[0]) * .85 - (z - ball[2]) * .50) * (z < .17) * near, .010))
        T3, Kn, An = hat(on, 3), hat(kn, 2), hat(an, 2)
        for sd, sg in (('L', 1), ('R', -1)):
            o = (y * sg > 0).astype(float); put = lambda k, v_: lk.__setitem__((slice(None), ix[k + sd]), lk[:, ix[k + sd]] + o * v_)
            if g_ == 'fore': put('blade', bl * T3[:, 0])
            put(nm[0], T3[:, 1]); put(nm[1], T3[:, 2]); q = T3[:, 3]; put(nm[2], q * Kn[:, 0]); put(nm[3], q * Kn[:, 1]); q = q * Kn[:, 2]; put(nm[4], q * An[:, 0]); put(nm[5], q * An[:, 1]); q = q * An[:, 2]; put(nm[6], q * (1 - ba)); put(nm[7], q * ba)
        keep = keep * T3[:, 0] * ((1 - bl) if g_ == 'fore' else 1)
    w = body * np.asarray(keep)[:, None] + lk; w /= w.sum(1)[:, None]
    # ---- jaw: rigid along the tooth rows, a web of skin at the mouth corner, fading into the throat
    s_, h_ = H_.sh(u * 1e3, v * 1e3, GAPE) / 1e3; jaw = np.where(G['jaw'] < G['skull'], 1., 0.) * S(-.08, .20, s_) * S(.08, -.03, h_); jaw = cl(D(jaw * (x > 2.9), np.interp(s_, [.12, .40], [.040, .004]))); w *= (1 - jaw)[:, None]; w[:, ix['jaw']] += jaw
    def soft(name, par, k_, r=.05):
        k_ = cl(D(k_, r)); got = sum(w[:, ix[p]] for p in par)
        for p in par: w[:, ix[p]] *= 1 - k_
        w[:, ix[name]] += k_ * got
    skin = 1 - S(-.10, .02, z - back(x)); sp = ['spine1', 'spine2', 'spine3']          # breathing and the belly never reach the sail
    soft('ribs', sp, .85 * S(.35, .85, x) * S(2.0, 1.6, x) * S(1.42, 1.15, z) * skin); soft('belly', ['pelvis'] + sp + ['ribs'], .8 * S(.15, .55, x) * S(1.65, 1.25, x) * S(.88, .60, z)); soft('throat', ['neck1', 'neck2', 'neck3', 'head'], .7 * S(2.3, 2.55, x) * S(3.05, 2.85, x) * S(.98, .84, z))
    for sd, sg in (('L', 1), ('R', -1)): soft('flank' + sd, ['pelvis'] + sp + ['ribs', 'belly'], np.exp(-((x - .75) / .24) ** 2 - ((z - .85) / .22) ** 2) * S(.18, .36, y * sg))
    W[sk] = w[inv]
    # ---- loose pieces: each stays rigid
    ps = ~sk; at = np.cumsum(ps) - 1; Q = P[ps]; fp = at[F[(M[F] == 2).all(1)]]; _, _, lab = welded(Q, fp); cnt = {}; idx = np.where(ps)[0]; tm = np.array([(np.array(t[0]) + t[1]) / 2 for t in m.teeth]); tj = ['head' if t[4] else 'jaw' for t in m.teeth]
    for c in range(lab.max() + 1):
        i = np.where(lab == c)[0]; q_ = Q[i]; ce = q_.mean(0); sd = 'L' if ce[1] > 0 else 'R'; fd = np.abs(q_) * [0, 1, 0] + q_ * [1, 0, 1]
        if ce[2] < .3: k_ = ('toes' if ce[0] < 1.4 else 'fingers') + sd
        elif np.linalg.norm(fd - m.eye, axis=1).max() < ER * 1.3: k_ = 'eye' + sd
        elif len(i) > 60: k_ = 'jaw'                                                   # tongue
        else: k_ = tj[int(np.argmin(np.linalg.norm(tm - fd.mean(0), axis=1)))]
        W[idx[i]] = 0; W[idx[i], ix[k_]] = 1; cnt[k_] = cnt.get(k_, 0) + 1
    print('pieces', cnt, '| weights', W.sum(1).min().round(3), W.sum(1).max().round(3)); assert cnt['eyeL'] == cnt['eyeR'] == 1 and all(cnt[k + s] == 5 for k in ('toes', 'fingers') for s in 'LR'); return J, W



if __name__ == '__main__':
    P, N, F, M = load(sys.argv[1]); J, W = weights(P, F, M); O, Q = top4(W)
    with tempfile.TemporaryDirectory() as t: shrink(sys.argv[1], t + '/s.glb', LIFE); J = [(n, p, tuple(v * LIFE for v in q)) for n, p, q in J]; write(t + '/s.glb', sys.argv[2], J, O, Q, M, 'Dimetrodon', ER * LIFE, PITCH)
    b = P[M < 2] * LIFE; print(f'life size: hip {J[0][2][2]:.3f} m, {np.ptp(b[:, 0]):.2f} m long, {np.ptp(b[:, 1]):.2f} m across the feet, sail top {b[:, 2].max():.2f} m'); assert 2.8 < np.ptp(b[:, 0]) < 3.0
