"""Skeleton and skin weights for the Tanystropheus. Weights are worked out at the size it was sculpted (three times life), then points and joints are shrunk together, once, and everything after this file is life size.
It only stands, so its limbs are simple: thigh, shin, foot. The neck has one joint where each long neck bone meets the next, and stays straight between them.
python rig.py IN.glb OUT.glb        Joints have no rest rotation. Tables are in model space: x forward, y left, z up."""
import json, struct, sys, tempfile, numpy as np
from skin import smoothstep as S
from rigging import Diffuse, acc, chain, load, read, top4, write
from body import ANK, ELB, HIP, KNEE, KNOTS, LIFE, LINE, SHO, WRI, along, limb_side
from head import ER, GAPE, HINGE, H_, PITCH, sk2w, skull_uv
from build import model
from shrink import shrink, welded


HNG = sk2w([HINGE[0], 0, HINGE[1]])[0]
at_s = lambda s: tuple(np.interp(s, LINE[:, 3], LINE[:, k]) for k in (0, 1)); s_at = lambda x: float(np.interp(x, LINE[:, 0], LINE[:, 3]))
SPX, TAILX = [.75, 1.5, 2.15], [-.55, -1.05, -1.6, -2.15, -2.7, -3.25, -3.8, -4.35, -4.85, -5.35]
NKX = [2.52] + [k[0] for k in KNOTS]                                                # eleven joints, then the head
HD = (9.36, 2.52)
BALL_H, BALL_F = (.43, 1.31, .05), (2.485, .850, .035)


def joints():
    J = [('pelvis', None, (0, 0, 1.18))]; add = lambda n, p, q: J.append((n, p, tuple(float(v) for v in q))); p = 'pelvis'; m = lambda x: at_s(s_at(x))
    for i, x in enumerate(SPX): add(f'spine{i + 1}', p, (x, 0, m(x)[1])); p = f'spine{i + 1}'
    add('ribs', 'spine2', (1.55, 0, 1.05)); add('belly', 'spine1', (.9, 0, .80))
    for i, x in enumerate(NKX): add(f'neck{i + 1}', p, (x, 0, m(x)[1])); p = f'neck{i + 1}'
    add('head', p, (HD[0], 0, HD[1])); add('jaw', 'head', (HNG[0], 0, HNG[2])); add('throat', p, (9.15, 0, 2.44)); p = 'pelvis'
    for i, x in enumerate(TAILX): add(f'tail{i + 1}', p, (x, 0, m(x)[1])); p = f'tail{i + 1}'
    eye = model().eye
    for s, sg in (('L', 1), ('R', -1)):
        a = lambda n, par, q: add(n + s, par if par in ('pelvis', 'spine3', 'head') else par + s, (q[0], q[1] * sg, q[2]))
        a('eye', 'head', eye); a('lid', 'head', eye); a('thigh', 'pelvis', HIP); a('shin', 'thigh', KNEE); a('foot', 'shin', ANK); a('toes', 'foot', BALL_H); a('arm', 'spine3', SHO); a('fore', 'arm', ELB); a('hand', 'fore', WRI); a('fingers', 'hand', BALL_F)
    return J


def weights(P, F, M):
    J = joints(); ix = {n: i for i, (n, _, _) in enumerate(J)}; W = np.zeros((len(P), len(J))); sk = M < 2; at = np.cumsum(sk) - 1; f = at[F[(M[F] < 2).all(1)]]; first, inv, _ = welded(P[sk], f); V = P[sk][first]; g = inv[f]; g = g[(g[:, 0] != g[:, 1]) & (g[:, 1] != g[:, 2]) & (g[:, 0] != g[:, 2])]; D = Diffuse(V, g)
    m = model(); G = dict(zip(m.gn, m.groups_at(V).T)); x, y, z = V.T; ay = np.abs(y); A = V * [1, 0, 1] + np.abs(V) * [0, 1, 0]; n = len(V); cl = lambda a: np.clip(a, 0, 1); low = lambda k: np.minimum.reduce([G[q] for q in G if q.startswith(k)])
    # ---- one chain from the hips to the head, one to the tail tip
    s, _, _ = along(V); s = np.where(np.abs(x) < 2.3, x, s); u, v = skull_uv(V); u, v = u / 1e3, v / 1e3; nm = ['pelvis', 'spine1', 'spine2', 'spine3'] + [f'neck{i + 1}' for i in range(len(NKX))] + ['head']; piv = [s_at(q) for q in SPX + NKX + [HD[0]]]
    a = chain(s, piv, np.r_[.30, .30, .30, .26, .22, np.full(len(NKX) - 2, .17), .10]); skull = S(.74, .62, u) * (x > 9); a *= (1 - skull)[:, None]; a[:, -1] += skull; b = chain(-s, [-s_at(q) for q in TAILX], np.r_[.30, .26, np.full(8, .22)]); back = s < 0; w = np.zeros((n, len(J)))
    w[:, [ix[k] for k in nm]] = a * ~back[:, None]; w[:, [ix[k] for k in ['pelvis'] + [f'tail{i + 1}' for i in range(len(TAILX))]]] += b * back[:, None]; w = cl(D(w, np.where(u < .62, .006, .03)))
    # ---- limbs: the ball of the hip and shoulder is buried in the body, so the skin takes over along the upper bone
    for g_, bones, toe, nmz, lo, hi, r1, r2 in (('hind', (HIP, KNEE, ANK), 'htoe', ('thigh', 'shin', 'foot'), .12, .58, .16, .07), ('fore', (SHO, ELB, WRI), 'fin', ('arm', 'fore', 'hand'), .05, .55, .11, .05)):
        t1, t2, _ = limb_side(A, bones); L1, L2 = (np.linalg.norm(bones[i + 1] - bones[i]) for i in (0, 1)); near = (np.abs(x - bones[1][0]) < 1.0) & (np.minimum(G[g_], low(toe)) < .10); bis = (bones[2] - bones[1]) / L2 - (bones[0] - bones[1]) / L1; bis /= np.linalg.norm(bis)
        on = near * S(lo, hi, np.where(t2 > .1, 1, t1)) * S(.09, .02, np.minimum(G[g_], low(toe))); on = np.where(near & ((t1 > .75) | (t2 > .05)) & (ay > .55), 1, on); on = cl(D(on, .05)); kn = cl(D(S(-r1, r1, (A - bones[1]) @ bis) * near, .02)); an = cl(D(S(r2, -r2, (z - bones[2][2] - .03)) * near, .012)); w *= (1 - on)[:, None]
        for sd, sg in (('L', 1), ('R', -1)):
            o = on * (y * sg > 0)
            for k_, q in zip(nmz, (1 - kn, kn * (1 - an), kn * an)): w[:, ix[k_ + sd]] += o * q
    # ---- jaw: rigid along the tooth rows, a web of skin at the mouth corner, fading into the throat
    s_, h_ = H_.sh(u * 1e3, v * 1e3, GAPE) / 1e3; jaw = np.where(G['jaw'] < G['skull'], 1., 0.) * S(-.06, .10, s_) * S(.05, -.02, h_); jaw = cl(D(jaw * (x > 9.2), np.interp(s_, [.05, .22], [.026, .003]))); w *= (1 - jaw)[:, None]; w[:, ix['jaw']] += jaw
    def soft(name, par, k_):
        k_ = cl(D(k_, .05)); got = sum(w[:, ix[p]] for p in par)
        for p in par: w[:, ix[p]] *= 1 - k_
        w[:, ix[name]] += k_ * got
    soft('ribs', ['spine1', 'spine2', 'spine3'], .85 * S(.7, 1.2, x) * S(2.1, 1.7, x) * S(1.55, 1.2, z)); soft('belly', ['pelvis', 'spine1', 'spine2'], .8 * S(.2, .6, x) * S(1.5, 1.1, x) * S(1.0, .7, z)); soft('throat', [f'neck{len(NKX) - 1}', f'neck{len(NKX)}', 'head', 'jaw'], .7 * S(8.8, 9.05, x) * S(9.42, 9.22, x) * S(2.50, 2.42, z)); W[sk] = w[inv]
    # ---- loose pieces: each stays rigid
    ps = ~sk; at = np.cumsum(ps) - 1; Q = P[ps]; fp = at[F[(M[F] == 2).all(1)]]; _, _, lab = welded(Q, fp); cnt = {}; idx = np.where(ps)[0]; tm = np.array([(np.array(t[0]) + t[1]) / 2 for t in m.teeth]); tj = ['head' if t[4] else 'jaw' for t in m.teeth]
    for c in range(lab.max() + 1):
        i = np.where(lab == c)[0]; q_ = Q[i]; ce = q_.mean(0); sd = 'L' if ce[1] > 0 else 'R'; fd = np.abs(q_) * [0, 1, 0] + q_ * [1, 0, 1]
        if ce[0] < 5: k_ = ('foot' if ce[0] < 1.6 else 'hand') + sd
        elif np.linalg.norm(fd - m.eye, axis=1).max() < ER * 1.3: k_ = 'eye' + sd
        elif len(i) > 60: k_ = 'jaw'                                                   # tongue
        else: k_ = tj[int(np.argmin(np.linalg.norm(tm - fd.mean(0), axis=1)))]
        W[idx[i]] = 0; W[idx[i], ix[k_]] = 1; cnt[k_] = cnt.get(k_, 0) + 1
    print('pieces', cnt); assert cnt['eyeL'] == cnt['eyeR'] == 1 and all(cnt[k + s] == 5 for k in ('foot', 'hand') for s in 'LR'); return J, W


if __name__ == '__main__':
    P, N, F, M = load(sys.argv[1]); J, W = weights(P, F, M); O, Q = top4(W)
    with tempfile.TemporaryDirectory() as t: shrink(sys.argv[1], t + '/s.glb', LIFE); J = [(n, p, tuple(v * LIFE for v in q)) for n, p, q in J]; write(t + '/s.glb', sys.argv[2], J, O, Q, M, 'Tanystropheus', ER * LIFE, PITCH)
    body = P[M < 2] * LIFE; print(f'life size: hip {J[0][2][2]:.3f} m, {np.ptp(body[:, 0]):.2f} m long, {np.ptp(body[:, 1]):.2f} m across the feet, {body[:, 2].max():.2f} m tall'); assert 5.2 < np.ptp(body[:, 0]) < 5.35
