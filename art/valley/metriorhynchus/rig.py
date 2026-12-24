"""Skeleton and skin weights for the Metriorhynchus: the long tail does the work, so its nine joints run evenly from just ahead of the hips to the fluke and the trunk stays stiff; paddles turn at the shoulder, the wrist and the fingers.
python rig.py IN.glb OUT.glb        Joints have no rest rotation. Tables are in model space: x forward, y left, z up."""
import sys, tempfile, numpy as np
from scipy.spatial import cKDTree
from skin import smoothstep as S
from rigging import Diffuse, chain, load, top4, write
from body import FORE, HIND, LIFE, SPINE, X, blade
from head import ER, GAPE, HINGE, H_, PITCH, sk2w, skull_uv
from build import model
from shrink import shrink, welded

HNG = sk2w([HINGE[0], 0, HINGE[1]])[0]
FRONT, HD, TAILX = [float(X(870)), float(X(740))], (float(X(615)), 2.06), [float(X(p)) for p in (1540, 1710, 1870, 2020, 2160, 2300, 2430, 2560, 2690)]
ARM = dict(fore=(FORE, ('arm', 'hand', 'fingers'), (0, 3, 5)), hind=(HIND, ('thigh', 'foot', 'toes'), (0, 3, 5)))
_s = np.linspace(SPINE[-1, 0], SPINE[0, 0], 600); LINE = np.c_[_s, np.interp(_s, SPINE[::-1, 0], SPINE[::-1, 1])]


def joints():
    J = [('pelvis', None, (0, 0, 2.0))]; add = lambda n, p, q: J.append((n, p, tuple(float(v) for v in q))); p = 'pelvis'; zs = lambda x: np.interp(x, LINE[:, 0], LINE[:, 1])
    for i, x in enumerate(FRONT): add(f'neck{i + 1}', p, (x, 0, zs(x) - .12)); p = f'neck{i + 1}'
    add('head', p, (HD[0], 0, HD[1])); add('jaw', 'head', (HNG[0], 0, HNG[2])); add('throat', p, (1.50, 0, 1.74)); p = 'pelvis'
    for i, x in enumerate(TAILX): add(f'tail{i + 1}', p, (x, 0, zs(x))); p = f'tail{i + 1}'
    eye = model().eye
    for s, sg in (('L', 1), ('R', -1)):
        a = lambda n, par, q: add(n + s, par if par in ('pelvis', 'head', 'tail1') else par + s, (q[0], q[1] * sg, q[2])); a('eye', 'head', eye); a('lid', 'head', eye)
        for B, nm, k in ARM.values():
            root = 'pelvis' if nm[0] == 'arm' else 'tail1'
            for i, n in enumerate(nm): a(n, nm[i - 1] if i else root, B[k[i], :3])
    return J


def weights(P, F, M):
    J = joints(); ix = {n: i for i, (n, _, _) in enumerate(J)}; W = np.zeros((len(P), len(J))); sk = M < 2; at = np.cumsum(sk) - 1; f = at[F[(M[F] < 2).all(1)]]; first, inv, _ = welded(P[sk], f); V = P[sk][first]; g = inv[f]; g = g[(g[:, 0] != g[:, 1]) & (g[:, 1] != g[:, 2]) & (g[:, 0] != g[:, 2])]; D = Diffuse(V, g)
    m = model(); G = dict(zip(m.gn, m.groups_at(V).T)); x, y, z = V.T; A = V * [1, 0, 1] + np.abs(V) * [0, 1, 0]; cl = lambda a: np.clip(a, 0, 1); w = np.zeros((len(V), len(J))); u, v = skull_uv(V)
    nk = ['pelvis', 'neck1', 'neck2', 'head']; a = chain(x, [*FRONT, HD[0]], [.34, .28, .22]); skull = S(1760, 1560, u); a *= (1 - skull)[:, None]; a[:, -1] += skull; fr = x > 0; w[:, [ix[k] for k in nk]] = a * fr[:, None]
    near = LINE[cKDTree(LINE).query(V[:, [0, 2]])[1], 0]; xe = x + (np.maximum(near, X(2760)) - x) * S(X(2600), X(2700), x)      # both lobes follow the bones at the root of the fluke, so it swings as one stiff blade
    b = chain(-xe, [-q for q in TAILX], [.38, .36, .34, .32, .31, .29, .28, .26, .22]); tn = ['pelvis'] + [f'tail{i + 1}' for i in range(9)]; w[:, [ix[k] for k in tn]] += b * ~fr[:, None]; w = cl(D(w, np.where(u < 1400, .008, .06)))
    for key, (B, nm, k3) in ARM.items():
        reg = x > -.5 if key == 'fore' else x <= -.5; t = blade(A, B)[0]; pv = [float(blade(B[None, i, :3], B)[0][0]) for i in k3]; pv[0] += .05; k = chain(t, pv, (.12, .12, .12)); near_ = reg * S(.17, .06, G[key]); on = cl(D((1 - k[:, 0]) * near_, .07)); k = k[:, 1:] / np.maximum(k[:, 1:].sum(1), 1e-6)[:, None]; k[t < pv[0] + .10] = [1, 0, 0]; w *= (1 - on)[:, None]
        for sd, sg in (('L', 1), ('R', -1)):
            o = on * (y * sg > 0)
            for i, n in enumerate(nm): w[:, ix[n + sd]] += o * k[:, i]
    s_, h_ = H_.sh(u, v, GAPE) / 1e3; jaw = np.where(G['jaw'] < G['skull'], 1., 0.) * S(-.12, .20, s_) * S(.10, .0, h_); jaw = cl(D(jaw * (x > 1.7), np.interp(s_, [.12, .42, .56, .70], [.045, .040, .018, .005]))); w *= (1 - jaw)[:, None]; w[:, ix['jaw']] += jaw
    k_ = cl(D(.7 * S(1.05, 1.3, x) * S(2.2, 1.95, x) * S(1.86, 1.70, z), .08)); par = ['neck1', 'neck2', 'head', 'jaw']; got = sum(w[:, ix[p]] for p in par)
    for p in par: w[:, ix[p]] *= 1 - k_
    w[:, ix['throat']] += k_ * got; W[sk] = w[inv]
    # loose pieces stay rigid: eyes, tongue, teeth, and the hidden speck
    ps = ~sk; at = np.cumsum(ps) - 1; Q = P[ps]; fp = at[F[(M[F] >= 2).all(1)]]; _, _, lab = welded(Q, fp); cnt = {}; idx = np.where(ps)[0]; mid = np.array([(np.array(t[0]) + t[1]) / 2 for t in m.teeth]); top = np.array([t[4] for t in m.teeth], bool)
    for c in range(lab.max() + 1):
        i = np.where(lab == c)[0]; q_ = Q[i]; ce = q_.mean(0); sd = 'L' if ce[1] > 0 else 'R'; fd = np.abs(q_) * [0, 1, 0] + q_ * [1, 0, 1]; d = np.linalg.norm(mid - np.abs(ce) * [0, 1, 0] - ce * [1, 0, 1], axis=1)
        k_ = 'eye' + sd if np.linalg.norm(fd - m.eye, axis=1).max() < ER * 1.3 else 'pelvis' if ce[0] < 1 else 'head' if d.min() < .03 and top[d.argmin()] else 'jaw'
        W[idx[i]] = 0; W[idx[i], ix[k_]] = 1; cnt[k_] = cnt.get(k_, 0) + 1
    print('pieces', cnt, 'teeth', top.sum() * 2, (~top).sum() * 2); assert cnt['eyeL'] == cnt['eyeR'] == 1 and cnt['head'] == 2 * top.sum() and cnt['jaw'] == 2 * (~top).sum() + 1; return J, W


if __name__ == '__main__':
    P, N, F, M = load(sys.argv[1]); J, W = weights(P, F, M); O, Q = top4(W)
    with tempfile.TemporaryDirectory() as t: shrink(sys.argv[1], t + '/s.glb', LIFE); J = [(n, p, tuple(v * LIFE for v in q)) for n, p, q in J]; write(t + '/s.glb', sys.argv[2], J, O, Q, M, 'Metriorhynchus', ER * LIFE, PITCH)
    b = P[M < 2] * LIFE; print(f'life size: {np.ptp(b[:, 0]):.2f} m long, {np.ptp(b[:, 1]):.2f} m across the paddles, fluke top {b[:, 2].max():.2f} m, middle {2 * LIFE:.3f} m')
