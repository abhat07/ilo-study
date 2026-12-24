"""Skeleton and skin weights for the Liopleurodon: three joints along the short neck, each flipper stiff but for the shoulder, the middle and the tip.
python rig.py IN.glb OUT.glb        Joints have no rest rotation. Tables are in model space: x forward, y left, z up."""
import sys, numpy as np
from skin import smoothstep as S
from rigging import Diffuse, chain, load, top4, write
from body import ANK, FORE, HIND, HIP, SHO, TRUNK, WRI, blade
from head import ER, GAPE, HINGE, H_, PITCH, sk2w, skull_uv
from build import model
from shrink import welded

HNG = sk2w([HINGE[0], 0, HINGE[1]])[0]
NKX, HD, TAILX = [1.05, 1.45, 1.85], (2.19, 2.04), [-1.30, -1.63, -1.95, -2.28]
FT, HT = FORE[5, :3], HIND[5, :3]
ARM = dict(fore=(FORE, ('arm', 'hand', 'fingers'), (SHO, WRI, FT)), hind=(HIND, ('thigh', 'foot', 'toes'), (HIP, ANK, HT)))


def joints():
    J = [('pelvis', None, (0, 0, 2.0))]; add = lambda n, p, q: J.append((n, p, tuple(float(v) for v in q))); p = 'pelvis'
    for i, x in enumerate(NKX): add(f'neck{i + 1}', p, (x, 0, np.interp(x, TRUNK[::-1, 0], TRUNK[::-1, 1:3].mean(1)))); p = f'neck{i + 1}'
    add('head', p, (HD[0], 0, HD[1])); add('jaw', 'head', (HNG[0], 0, HNG[2])); add('throat', p, (2.0, 0, 1.76)); p = 'pelvis'
    for i, x in enumerate(TAILX): add(f'tail{i + 1}', p, (x, 0, 2.0)); p = f'tail{i + 1}'
    eye = model().eye
    for s, sg in (('L', 1), ('R', -1)):
        a = lambda n, par, q: add(n + s, par if par in ('pelvis', 'head') else par + s, (q[0], q[1] * sg, q[2])); a('eye', 'head', eye); a('lid', 'head', eye)
        for _, nm, pt in ARM.values():
            for i, n in enumerate(nm): a(n, nm[i - 1] if i else 'pelvis', pt[i])
    return J


def weights(P, F, M):
    J = joints(); ix = {n: i for i, (n, _, _) in enumerate(J)}; W = np.zeros((len(P), len(J))); sk = M < 2; at = np.cumsum(sk) - 1; f = at[F[(M[F] < 2).all(1)]]; first, inv, _ = welded(P[sk], f); V = P[sk][first]; g = inv[f]; g = g[(g[:, 0] != g[:, 1]) & (g[:, 1] != g[:, 2]) & (g[:, 0] != g[:, 2])]; D = Diffuse(V, g)
    m = model(); G = dict(zip(m.gn, m.groups_at(V).T)); x, y, z = V.T; A = V * [1, 0, 1] + np.abs(V) * [0, 1, 0]; cl = lambda a: np.clip(a, 0, 1); w = np.zeros((len(V), len(J))); u, v = skull_uv(V)
    nk = ['pelvis'] + [f'neck{i + 1}' for i in range(3)] + ['head']; a = chain(x, [*NKX, HD[0]], [.34, .30, .28, .18]); skull = S(1260, 1080, u); a *= (1 - skull)[:, None]; a[:, -1] += skull; fr = x > 0; w[:, [ix[k] for k in nk]] = a * fr[:, None]
    b = chain(-x, [-q for q in TAILX], [.24, .20, .18, .16]); w[:, [ix[k] for k in ('pelvis', 'tail1', 'tail2', 'tail3', 'tail4')]] += b * ~fr[:, None]; w = cl(D(w, np.where(u < 1050, .005, .045)))
    for key, (B, nm, piv) in ARM.items():
        reg = x > 0 if key == 'fore' else x <= 0; t = blade(A, B)[0]; pv = [float(blade(q[None], B)[0][0]) for q in piv]; pv[0] += .03; k = chain(t, pv, (.10, .12, .10)); near = reg * S(.09, .03, G[key]); on = cl(D((1 - k[:, 0]) * near, .035)); k = k[:, 1:] / np.maximum(k[:, 1:].sum(1), 1e-6)[:, None]; k[t < pv[0] + .10] = [1, 0, 0]; w *= (1 - on)[:, None]
        for sd, sg in (('L', 1), ('R', -1)):
            o = on * (y * sg > 0)
            for i, n in enumerate(nm): w[:, ix[n + sd]] += o * k[:, i]
    s_, h_ = H_.sh(u, v, GAPE) / 1e3; jaw = np.where(G['jaw'] < G['skull'], 1., 0.) * S(-.12, .20, s_) * S(.24, .16, h_); jaw = cl(D(jaw * (x > 1.9), np.interp(s_, [.10, .40], [.040, .005]))); w *= (1 - jaw)[:, None]; w[:, ix['jaw']] += jaw
    k_ = cl(D(.7 * S(1.45, 1.70, x) * S(2.45, 2.20, x) * S(1.86, 1.74, z), .05)); par = ['neck2', 'neck3', 'head', 'jaw']; got = sum(w[:, ix[p]] for p in par)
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
    write(sys.argv[1], sys.argv[2], J, O, Q, M, 'Liopleurodon', ER, PITCH)
    b = P[M < 2]; print(f'{np.ptp(b[:, 0]):.2f} m long, {np.ptp(b[:, 1]):.2f} m across the flippers')
