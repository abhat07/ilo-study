"""Skeleton and skin weights for the Archelon. The shell is one stiff piece; each flipper bends at shoulder, elbow, wrist and half way along the hand.
python rig.py IN.glb OUT.glb        Joints have no rest rotation. Tables are in model space: x forward, y left, z up."""
import sys, numpy as np
from skin import smoothstep as S
from rigging import Diffuse, chain, load, top4, write
from body import ANK, ELB, FORE, HIND, HIP, KNE, NECK, SHO, WRI, blade
from head import ER, GAPE, HINGE, H_, PITCH, sk2w, skull_uv
from build import model
from shrink import welded

HNG = sk2w([HINGE[0], 0, HINGE[1]])[0]
NKX, HD, TAILX = [1.16, 1.36, 1.56], (1.76, .50), [-1.24, -1.48, -1.72]
FTIP, HTIP2 = np.array([.27, 1.93, .10]), np.array([-1.49, 1.09, .09])


def joints():
    J = [('pelvis', None, (0, 0, .35))]; add = lambda n, p, q: J.append((n, p, tuple(float(v) for v in q))); p = 'pelvis'
    for i, x in enumerate(NKX): add(f'neck{i + 1}', p, (x, 0, np.interp(x, NECK[:, 0], NECK[:, 1]))); p = f'neck{i + 1}'
    add('head', p, (HD[0], 0, HD[1])); add('jaw', 'head', (HNG[0], 0, HNG[2])); add('throat', p, (1.55, 0, .33)); p = 'pelvis'
    for i, x in enumerate(TAILX): add(f'tail{i + 1}', p, (x, 0, np.interp(x, [-1.94, -1.75, -1.5, -1.25], [.062, .10, .17, .265]))); p = f'tail{i + 1}'
    eye = model().eye
    for s, sg in (('L', 1), ('R', -1)):
        a = lambda n, par, q: add(n + s, par if par in ('pelvis', 'head') else par + s, (q[0], q[1] * sg, q[2]))
        a('eye', 'head', eye); a('lid', 'head', eye); a('arm', 'pelvis', SHO); a('fore', 'arm', ELB); a('hand', 'fore', WRI); a('fingers', 'hand', FTIP); a('thigh', 'pelvis', HIP); a('shin', 'thigh', KNE); a('foot', 'shin', ANK); a('toes', 'foot', HTIP2)
    return J


def weights(P, F, M):
    J = joints(); ix = {n: i for i, (n, _, _) in enumerate(J)}; W = np.zeros((len(P), len(J))); sk = M < 2; at = np.cumsum(sk) - 1; f = at[F[(M[F] < 2).all(1)]]; first, inv, _ = welded(P[sk], f); V = P[sk][first]; g = inv[f]; g = g[(g[:, 0] != g[:, 1]) & (g[:, 1] != g[:, 2]) & (g[:, 0] != g[:, 2])]; D = Diffuse(V, g)
    m = model(); G = dict(zip(m.gn, m.groups_at(V).T)); x, y, z = V.T; A = V * [1, 0, 1] + np.abs(V) * [0, 1, 0]; cl = lambda a: np.clip(a, 0, 1); w = np.zeros((len(V), len(J))); u, v = skull_uv(V)
    shell = S(.03, .012, G['shell']) * S(-.02, .02, np.minimum(G['fore'], G['hind'])); firm = shell > .5                                     # nothing bends the shell
    s = x; nk = ['pelvis', 'neck1', 'neck2', 'neck3', 'head']; a = chain(s, NKX + [HD[0]], [.13, .14, .14, .12]); skull = S(820, 700, u); a *= (1 - skull)[:, None]; a[:, -1] += skull; fr = x > 0; w[:, [ix[k] for k in nk]] = a * fr[:, None]
    b = chain(-x, [-q for q in TAILX], [.12, .13, .12]); w[:, [ix[k] for k in ('pelvis', 'tail1', 'tail2', 'tail3')]] += b * ~fr[:, None]; w = cl(D(w, np.where(u < 700, .008, .04)))
    for B, nm, piv, r, reg in ((FORE, ('arm', 'fore', 'hand', 'fingers'), (SHO, ELB, WRI, FTIP), (.10, .08, .09, .12), x > -.42), (HIND, ('thigh', 'shin', 'foot', 'toes'), (HIP, KNE, ANK, HTIP2), (.10, .09, .10, .12), x <= -.42)):
        t = blade(A, B)[0]; pv = [float(blade(q[None], B)[0][0]) for q in piv]; pv[0] = pv[0] + .05; k = chain(t, pv, r); near = reg * S(.10, .06, G['fore' if B is FORE else 'hind']); on = cl(D((1 - k[:, 0]) * near * (1 - shell), .04)); k = k[:, 1:] / np.maximum(k[:, 1:].sum(1), 1e-6)[:, None]; k[t < pv[0] + r[0]] = [1, 0, 0, 0]; w *= (1 - on)[:, None]
        for sd, sg in (('L', 1), ('R', -1)):
            o = on * (y * sg > 0)
            for i, n in enumerate(nm): w[:, ix[n + sd]] += o * k[:, i]
    w[firm] = 0; w[firm, 0] = 1
    s_, h_ = H_.sh(u, v, GAPE) / 1e3; jaw = np.where(G['jaw'] < G['skull'], 1., 0.) * S(-.08, .12, s_) * S(.06, -.02, h_); jaw = cl(D(jaw * (x > 1.6), np.interp(s_, [.05, .24], [.032, .004]))); w *= (1 - jaw)[:, None]; w[:, ix['jaw']] += jaw
    k_ = cl(D(.7 * S(1.25, 1.42, x) * S(1.80, 1.62, x) * S(.42, .33, z), .05)); par = ['neck1', 'neck2', 'neck3', 'head', 'jaw']; got = sum(w[:, ix[p]] for p in par)
    for p in par: w[:, ix[p]] *= 1 - k_
    w[:, ix['throat']] += k_ * got; W[sk] = w[inv]
    # loose pieces stay rigid: eyes, tongue, one claw on each flipper
    ps = ~sk; at = np.cumsum(ps) - 1; Q = P[ps]; fp = at[F[(M[F] == 2).all(1)]]; _, _, lab = welded(Q, fp); cnt = {}; idx = np.where(ps)[0]
    for c in range(lab.max() + 1):
        i = np.where(lab == c)[0]; q_ = Q[i]; ce = q_.mean(0); sd = 'L' if ce[1] > 0 else 'R'; fd = np.abs(q_) * [0, 1, 0] + q_ * [1, 0, 1]
        k_ = 'eye' + sd if np.linalg.norm(fd - m.eye, axis=1).max() < ER * 1.3 else 'jaw' if ce[0] > 1.4 else ('hand' if ce[0] > 0 else 'foot') + sd
        W[idx[i]] = 0; W[idx[i], ix[k_]] = 1; cnt[k_] = cnt.get(k_, 0) + 1
    print('pieces', cnt); assert cnt['eyeL'] == cnt['eyeR'] == cnt['handL'] == cnt['footR'] == cnt['jaw'] == 1; return J, W


if __name__ == '__main__':
    P, N, F, M = load(sys.argv[1]); J, W = weights(P, F, M); O, Q = top4(W); write(sys.argv[1], sys.argv[2], J, O, Q, M, 'Archelon', ER, PITCH)
    b = P[M < 2]; print(f'{np.ptp(b[:, 0]):.2f} m long, {np.ptp(b[:, 1]):.2f} m across the flippers, {b[:, 2].max():.2f} m tall')
