"""Skeleton and skin weights for the Sarcosuchus, after the Dimetrodon's: legs held out to the side, knees and elbows pointing outwards. Everything here is in the drawing's metres; the finished file is brought to life size once, at the end.
The plates are bone and ride on the backbone alone: they follow it by distance along the body, so no leg, shoulder blade or breath ever stretches them.
python rig.py IN.glb OUT.glb        Joints have no rest rotation. Tables are in model space: x forward, y left, z up."""
import sys, tempfile, numpy as np
from skin import smoothstep as S
from rigging import Diffuse, chain, hat, load, top4, write
from body import ANK, ELB, HIP, K, KNEE, LIFE, SHO, SP, WRI, around, band, limb_side
from head import ER, GAPE, HINGE, H_, PITCH, sk2w, skull_uv
from build import model
from shrink import shrink, welded

HNG = sk2w([HINGE[0], 0, HINGE[1]])[0] / K
mid = lambda x: float(np.interp(x, SP[::-1, 0], SP[::-1, 1] * .55 + SP[::-1, 2] * .45))
SPX, NKX, SKULL = [(.60, .90), (1.20, .89), (1.85, .88)], [(2.44, .88), (2.70, .89), (2.94, .92)], (3.14, .96)
TLX = [(x, mid(x)) for x in (-.42, -.92, -1.42, -1.92, -2.42, -2.92, -3.42, -3.90, -4.36)]
BALL_H, BALL_F = (.335, .800, .046), (2.430, .782, .042)


def joints():
    J = [('pelvis', None, (0, 0, HIP[2]))]; add = lambda n, p, q: J.append((n, p, tuple(float(v) for v in q))); p = 'pelvis'
    for i, (x, z) in enumerate(SPX): add(f'spine{i + 1}', p, (x, 0, z)); p = f'spine{i + 1}'
    add('ribs', 'spine2', (1.50, 0, .80)); add('belly', 'spine2', (1.15, 0, .52))
    for i, (x, z) in enumerate(NKX): add(f'neck{i + 1}', p, (x, 0, z)); p = f'neck{i + 1}'
    add('head', p, (SKULL[0], 0, SKULL[1])); add('jaw', 'head', (HNG[0], 0, HNG[2])); add('throat', 'neck2', (2.86, 0, .64)); p = 'pelvis'
    for i, (x, z) in enumerate(TLX): add(f'tail{i + 1}', p, (x, 0, z)); p = f'tail{i + 1}'
    eye = model().eye / K
    for s, sg in (('L', 1), ('R', -1)):
        a = lambda n, par, q: add(n + s, par if par in ('pelvis', 'spine2', 'spine3', 'head') else par + s, (q[0], q[1] * sg, q[2]))
        a('eye', 'head', eye); a('lid', 'head', eye); a('hipA', 'pelvis', HIP); a('hipB', 'pelvis', HIP); a('thigh', 'pelvis', HIP); a('kneeH', 'thigh', KNEE); a('shin', 'thigh', KNEE); a('ankleH', 'shin', ANK); a('foot', 'shin', ANK); a('toes', 'foot', BALL_H)
        a('flank', 'spine2', (.95, .42, .74)); a('blade', 'spine3', (2.30, .30, .98)); a('armA', 'spine3', SHO); a('armB', 'spine3', SHO); a('arm', 'blade', SHO); a('elbowH', 'arm', ELB); a('fore', 'arm', ELB); a('wristH', 'fore', WRI); a('hand', 'fore', WRI); a('fingers', 'hand', BALL_F)
    return J


def weights(P, F, M):
    J = joints(); ix = {n: i for i, (n, _, _) in enumerate(J)}; W = np.zeros((len(P), len(J))); sk = M < 2; at = np.cumsum(sk) - 1; f = at[F[(M[F] < 2).all(1)]]; first, inv, _ = welded(P[sk], f); V = P[sk][first]; g = inv[f]; g = g[(g[:, 0] != g[:, 1]) & (g[:, 1] != g[:, 2]) & (g[:, 0] != g[:, 2])]; L = V / K; D = Diffuse(L, g)
    m = model(); G = {k: q / K for k, q in zip(m.gn, m.groups_at(V).T)}; x, y, z = L.T; ay = np.abs(y); A = L * [1, 0, 1] + np.abs(L) * [0, 1, 0]; n = len(V); cl = lambda a: np.clip(a, 0, 1); low = lambda k: np.minimum.reduce([G[q] for q in G if q.startswith(k)])
    top = z > np.interp(x, SP[::-1, 0], SP[::-1, 1] * .5 + SP[::-1, 2] * .5); bony = np.where(top & (x > -1.75) & (x < 3.12), S(.09, .015, around(x, ay, z) - band(x)), 0); free = 1 - bony
    # ---- backbone by distance along the body only; the breast stays with the chest when the neck turns
    s = x - .24 * S(.85, .58, z) * S(2.30, 2.60, x); w = np.zeros((n, len(J))); pv = [q[0] for q in SPX + NKX] + [SKULL[0]]; a = chain(s, pv, np.r_[.30, .32, .32, .26, .17, .15, .13])
    skull = np.minimum.reduce([G[k] for k in ('skull', 'jaw', 'cheek')]); u, v = (q / K / 1e3 for q in skull_uv(V)); hd = S(1.74, 1.50, u) * (x > 2.9) * S(.05, .02, skull); hd = np.maximum(hd, (u < 1.48) * (x > 3.0)); a *= (1 - hd)[:, None]; a[:, -1] += hd
    b = chain(-s, [-q[0] for q in TLX], np.r_[.26, .27, .27, .27, .27, .27, .26, .25, .23]); rear = s < 0
    w[:, [ix[k] for k in ['pelvis', 'spine1', 'spine2', 'spine3', 'neck1', 'neck2', 'neck3', 'head']]] = a * ~rear[:, None]; w[:, [ix[k] for k in ['pelvis'] + [f'tail{i + 1}' for i in range(len(TLX))]]] += b * rear[:, None]
    w = cl(D(w, np.where(u < 1.48, .006, .035))); body = w.copy(); lk = np.zeros((n, len(J)))
    # ---- limbs: measured along the bones. The ball of the hip and shoulder is buried in the body, so the skin takes over along the upper bone, a third of the turn at a time
    bl = S(.42, .80, z) * S(1.08, .96, z) * S(1.90, 2.15, x) * S(2.72, 2.52, x) * S(.14, .28, ay) * S(.13, .02, G['fore']) * free; bl = cl(D(bl, .07)) * free; keep = 1.
    for g_, bones, toe, ball, nm, lo, hi, r1, r2 in (('hind', (HIP, KNEE, ANK), 'htoe', BALL_H, ('hipA', 'hipB', 'thigh', 'kneeH', 'shin', 'ankleH', 'foot', 'toes'), .04, .74, .15, .062), ('fore', (SHO, ELB, WRI), 'fin', BALL_F, ('armA', 'armB', 'arm', 'elbowH', 'fore', 'wristH', 'hand', 'fingers'), .02, .66, .125, .052)):
        t1, t2, _ = limb_side(A, bones); L1, L2 = (np.linalg.norm(bones[i + 1] - bones[i]) for i in (0, 1)); G_ = np.minimum(G[g_], low(toe)); near = (np.abs(x - bones[1][0]) < .85) & (G_ < .13); bis = (bones[2] - bones[1]) / L2 - (bones[0] - bones[1]) / L1; bis /= np.linalg.norm(bis)
        far = (t2 > .06) & (t1 > .5); on = near * S(lo, hi, np.where(far, 1, t1)) * S(.12, .02, G_) * S(.12, .32, ay) * free; on = np.where(near & ((t1 > .82) | far) & (ay > .50) & (G_ < .05), 1, on); on = cl(D(on, np.interp(z, [.35, .60, .9], [.015, .05, .09]))) * free; on = np.maximum(on, (z < bones[1][2] - .16) & near & (G_ < .05) & (ay > .5))
        kn = cl(D(S(-r1, r1, (A - bones[1]) @ bis) * near, .022)); an = cl(D(S(r2, -r2, z - bones[2][2] - .010) * near, .012)); ba = cl(D(S(-.042, .042, (x - ball[0]) * .85 - (z - ball[2]) * .50) * (z < .14) * near, .009))
        T3, Kn, An = hat(on, 3), hat(kn, 2), hat(an, 2)
        for sd, sg in (('L', 1), ('R', -1)):
            o = (y * sg > 0).astype(float); put = lambda k, v_: lk.__setitem__((slice(None), ix[k + sd]), lk[:, ix[k + sd]] + o * v_)
            if g_ == 'fore': put('blade', bl * T3[:, 0])
            put(nm[0], T3[:, 1]); put(nm[1], T3[:, 2]); q = T3[:, 3]; put(nm[2], q * Kn[:, 0]); put(nm[3], q * Kn[:, 1]); q = q * Kn[:, 2]; put(nm[4], q * An[:, 0]); put(nm[5], q * An[:, 1]); q = q * An[:, 2]; put(nm[6], q * (1 - ba)); put(nm[7], q * ba)
        keep = keep * T3[:, 0] * ((1 - bl) if g_ == 'fore' else 1)
    w = body * np.asarray(keep)[:, None] + lk; w /= w.sum(1)[:, None]
    # ---- jaw: in front, whichever jaw is nearer, since the tooth line is curved; along the cheek, everything under the slit of the mouth; behind the corner a web of skin, fading into the throat
    s_, h_ = H_.sh(u * K * 1e3, v * K * 1e3, GAPE) / 1e3 / K; lower = (G['jaw'] < G['skull']).astype(float); jaw = np.where(u < .80, lower, np.where(u < 1.345, h_ < np.interp(u, [.8, 1.1, 1.26], [-.042, -.032, -.023]), S(.045, -.095, h_))) * S(-.16, .24, s_) * S(.06, .02, skull); jaw = cl(D(jaw * (x > 2.85), np.interp(s_, [.10, .28], [.050, .004]))); w *= (1 - jaw)[:, None]; w[:, ix['jaw']] += jaw
    def soft(name, par, k_, r=.05):
        k_ = cl(D(k_, r)) * free; got = sum(w[:, ix[p]] for p in par)
        for p in par: w[:, ix[p]] *= 1 - k_
        w[:, ix[name]] += k_ * got
    sp = ['spine1', 'spine2', 'spine3']; soft('ribs', sp, .85 * S(.50, 1.05, x) * S(2.35, 1.95, x) * S(1.08, .92, z)); soft('belly', ['pelvis'] + sp + ['ribs'], .8 * S(.25, .65, x) * S(2.0, 1.55, x) * S(.66, .46, z)); soft('throat', ['neck1', 'neck2', 'neck3', 'head'], .7 * S(2.4, 2.65, x) * S(3.2, 2.98, x) * S(.80, .66, z))
    for sd, sg in (('L', 1), ('R', -1)): soft('flank' + sd, ['pelvis'] + sp + ['ribs', 'belly'], np.exp(-((x - .95) / .30) ** 2 - ((z - .74) / .20) ** 2) * S(.18, .38, y * sg))
    W[sk] = w[inv]; legs = [ix[k] for k in ix if k[:-1] in ('hipA', 'hipB', 'thigh', 'blade', 'armA', 'armB', 'arm', 'flank')] + [ix['ribs'], ix['belly']]; print('plates: most weight on a leg, blade or breath', w[bony > .99][:, legs].sum(1).max().round(4))
    # ---- loose pieces: each stays rigid
    ps = ~sk; at = np.cumsum(ps) - 1; Q = P[ps] / K; fp = at[F[(M[F] == 2).all(1)]]; _, _, lab = welded(P[ps], fp); cnt = {}; idx = np.where(ps)[0]; tm = np.array([(np.array(t[0]) + t[1]) / 2 for t in m.teeth]) / K; tj = ['head' if t[4] else 'jaw' for t in m.teeth]
    for c in range(lab.max() + 1):
        i = np.where(lab == c)[0]; q_ = Q[i]; ce = q_.mean(0); sd = 'L' if ce[1] > 0 else 'R'; fd = np.abs(q_) * [0, 1, 0] + q_ * [1, 0, 1]
        if ce[2] < .3: k_ = ('toes' if ce[0] < 1.4 else 'fingers') + sd
        elif np.linalg.norm(fd - m.eye / K, axis=1).max() < ER / K * 1.3: k_ = 'eye' + sd
        elif len(i) > 60: k_ = 'jaw'                                                   # tongue
        else: k_ = tj[int(np.argmin(np.linalg.norm(tm - fd.mean(0), axis=1)))]
        W[idx[i]] = 0; W[idx[i], ix[k_]] = 1; cnt[k_] = cnt.get(k_, 0) + 1
    print('pieces', cnt, '| weights', W.sum(1).min().round(3), W.sum(1).max().round(3)); assert cnt['eyeL'] == cnt['eyeR'] == 1 and all(cnt[k + s] == 3 for k in ('toes', 'fingers') for s in 'LR')      # claws on the inner three toes only
    return J, W


if __name__ == '__main__':
    P, N, F, M = load(sys.argv[1]); J, W = weights(P, F, M); O, Q = top4(W); T = K * LIFE
    with tempfile.TemporaryDirectory() as t: shrink(sys.argv[1], t + '/s.glb', LIFE); J = [(n, p, tuple(v * T for v in q)) for n, p, q in J]; write(t + '/s.glb', sys.argv[2], J, O, Q, M, 'Sarcosuchus', ER * LIFE, PITCH)
    b = P[M < 2] * LIFE; print(f'life size: hip {J[0][2][2]:.3f} m, {np.ptp(b[:, 0]):.2f} m long, {b[:, 0].max():.2f} in front, {-b[:, 0].min():.2f} behind, {np.ptp(b[:, 1]):.2f} m across the feet, back {b[:, 2].max():.2f} m, tail tip {b[np.argmin(b[:, 0]), 2]:.2f} m up'); assert 9.3 < np.ptp(b[:, 0]) < 9.55
