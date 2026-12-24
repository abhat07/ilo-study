"""Skeleton and skin weights for the Rhamphorhynchus. The wing sheet hangs between the arm bones and a row of points along its back edge that can draw in, so it folds to a strip as the springy skin did.
python rig.py IN.glb OUT.glb        Joints have no rest rotation. Tables are in model space: x forward, y left, z up."""
import sys, tempfile, numpy as np
from scipy.spatial import cKDTree
from skin import smoothstep as S
from rigging import Diffuse, chain, load, top4, write
from body import ANK, ARM, HD, HIP, KNEE, LIFE, NECK, PTER, TAIL, TOE, bones, vane, wing
from head import ER, GAPE, HINGE, H_, PITCH, sk2w, skull_uv
from build import model
from shrink import shrink, welded

HNG = sk2w([HINGE[0], 0, HINGE[1]])[0]
def joints(): return bones(tuple(model().eye), tuple(HNG))


def place(A, P):
    """How far along a line of bones each point lies, in bones."""
    P = np.array(P); n = len(P) - 1; T = np.linspace(-.3, n + .3, 1500); i = np.clip(np.floor(T).astype(int), 0, n - 1); f = (T - i)[:, None]; return T[cKDTree(P[i] * (1 - f) + P[i + 1] * f).query(A)[1]]


def weights(P, F, M):
    J = joints(); ix = {n: i for i, (n, _, _) in enumerate(J)}; W = np.zeros((len(P), len(J))); sk = M < 2; at = np.cumsum(sk) - 1; f = at[F[(M[F] < 2).all(1)]]; first, inv, _ = welded(P[sk], f); V = P[sk][first]; g = inv[f]; g = g[(g[:, 0] != g[:, 1]) & (g[:, 1] != g[:, 2]) & (g[:, 0] != g[:, 2])]; D = Diffuse(V, g)
    m = model(); G = dict(zip(m.gn, m.groups_at(V).T)); x, y, z = V.T; ay = np.abs(y); A = np.c_[x, ay, z]; cl = lambda a: np.clip(a, 0, 1); w = np.zeros((len(V), len(J))); u, v = skull_uv(V); low = lambda *k: np.minimum.reduce([G[q] for q in G if q.startswith(k)])
    nk = ['pelvis'] + [f'neck{i + 1}' for i in range(4)] + ['head']; a = chain(x, [*[q[0] for q in NECK], HD[0]], [.055, .045, .040, .036, .030]); skull = S(585, 550, u) * (x > .55); a *= (1 - skull)[:, None]; a[:, -1] += skull; w[:, [ix[k] for k in nk]] = a
    b = chain(-x, [-q[0] for q in TAIL], [.07, .08, .09, .10, .10, .10]); w[:, [ix[f'tail{i + 1}'] for i in range(6)]] = b[:, 1:]; w[:, ix['pelvis']] *= b[:, 0]; w = cl(D(w, np.where(skull > .5, .002, .012)))
    ta, tl = place(A, ARM[:4]), place(A, [HIP, KNEE, ANK, TOE]); fin = low('fin') < .0035
    for near, t, nm, r, pv in ((np.minimum(G['arm'], low('fin')), ta, ('arm', 'fore', 'hand'), (.16, .16, .30), .02), (np.minimum(G['leg'], np.minimum(G['web'], low('toe'))), tl, ('thigh', 'shin', 'foot'), (.22, .13, .10), .10)):
        k = chain(t, [pv, 1, 2], r); on = cl(D(S(.030, .006, near) * S(*((.090, .165) if nm[0] == 'arm' else (.045, .095)), ay) * ((x > 0) if nm[0] == 'arm' else (x < -.2) & (G['tail'] > .02)), .010)); k = k[:, 1:] / np.maximum(k[:, 1:].sum(1), 1e-6)[:, None]; k[t < .5] = [1, 0, 0]; w *= (1 - on)[:, None]
        for sd, sg in (('L', 1), ('R', -1)):
            o = on * (y * sg > 0)
            for i, n in enumerate(nm): q = o * k[:, i]; h = q * fin if n == 'hand' else 0 * q; w[:, ix[n + sd]] += q - h; w[:, ix['claws' + sd]] += h
    B, C = np.array(ARM[2]), np.array(PTER); t = np.clip(((A - B) @ (C - B)) / ((C - B) @ (C - B)), 0, 1); rod = S(.015, .010, np.linalg.norm(A - B - t[:, None] * (C - B), axis=1)) * S(.12, .35, t)      # the wrist rod, which lies back along the forearm when the wing folds
    for sd, sg in (('L', 1), ('R', -1)): o = rod * (y * sg > 0); w *= (1 - o)[:, None]; w[:, ix['rod' + sd]] += o
    s_, h_ = H_.sh(u, v, GAPE) / 1e3; jaw = np.where(G['jaw'] < G['skull'], 1., 0.) * S(-.015, .025, s_) * S(.12, .06, h_ - np.interp(s_, [0, .12], [0, .03])); jaw = cl(D(jaw * (x > .6), np.interp(s_, [.05, .14], [.010, .0015]))); w *= (1 - jaw)[:, None]; w[:, ix['jaw']] += jaw; W[sk] = w[inv]
    # wings: straight from the table they were made with. Eyes, tongue and claws stay rigid.
    ps = ~sk; at = np.cumsum(ps) - 1; Q = P[ps]; _, _, lab = welded(Q, at[F[(M[F] >= 2).all(1)]]); idx = np.where(ps)[0]; cnt = {}; wV, _, _, wW = wing(); T = cKDTree(wV); e = np.array(m.eye); vT = cKDTree(vane()[0]); mid = np.array([(np.array(t[0]) + t[1]) / 2 for t in m.teeth]); top = np.array([t[4] for t in m.teeth], bool)
    for c in range(lab.max() + 1):
        i = np.where(lab == c)[0]; q = Q[i]; fd = np.c_[q[:, 0], np.abs(q[:, 1]), q[:, 2]]; ce = fd.mean(0); sd = 'L' if q[:, 1].mean() > 0 else 'R'; W[idx[i]] = 0; near_t = np.linalg.norm(mid - ce, axis=1)
        if ce[0] < -1.6: assert vT.query(q)[0].max() < 2e-4; W[idx[i], ix['tail6']] = 1; cnt['vane'] = cnt.get('vane', 0) + 1; continue
        if len(i) > 150 and np.ptp(q[:, 1]) > .2:
            d, near = T.query(fd); assert d.max() < 2e-4, d.max(); cnt['sheet'] = cnt.get('sheet', 0) + 1
            for a_, b_ in zip(idx[i], near):
                for n, r in wW[b_].items(): W[a_, ix[n if n == 'pelvis' else n + sd]] += r
            continue
        k_ = 'foot' + sd if ce[0] < -.6 else 'claws' + sd if ce[1] > .4 else 'eye' + sd if np.linalg.norm(fd - e, axis=1).max() < ER * 1.3 else 'head' if near_t.min() < .02 and top[near_t.argmin()] else 'jaw'; W[idx[i], ix[k_]] = 1; cnt[k_] = cnt.get(k_, 0) + 1
    print('pieces', cnt); assert cnt['eyeL'] == cnt['eyeR'] == cnt['vane'] == 1 and cnt['head'] == 20 and cnt['jaw'] == 15 and cnt['clawsL'] == cnt['clawsR'] == 3 and cnt['footL'] == cnt['footR'] == 4 and cnt['sheet'] == 2; return J, W


if __name__ == '__main__':
    P, N, F, M = load(sys.argv[1]); J, W = weights(P, F, M); O, Q = top4(W)
    with tempfile.TemporaryDirectory() as t: shrink(sys.argv[1], t + '/s.glb', LIFE); J = [(n, p, tuple(v * LIFE for v in q)) for n, p, q in J]; write(t + '/s.glb', sys.argv[2], J, O, Q, M, 'Rhamphorhynchus', ER * LIFE, PITCH)
    P = P * LIFE; print(f'life size: {np.ptp(P[:, 1]):.2f} m across the spread wings, {np.ptp(P[:, 0]):.2f} m beak to tail')
