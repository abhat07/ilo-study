"""Skeleton and skin weights for the Therizinosaurus, life size.
python rig.py IN.glb OUT.glb        Joints have no rest rotation. Tables are in model space: x forward, y left, z up."""
import sys, numpy as np
from scipy.interpolate import CubicSpline
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from skin import smoothstep as S
from rigging import Diffuse, acc, chain, hat, load, read, top4, write
from body import ELB, FIN, SHO, SP, TOES, WRI, vanes
from head import ER, GAPE, HINGE, H_, PITCH, sk2w, skull_uv
from build import model

HNG = sk2w([HINGE[0], 0, HINGE[1]])[0]
TAILX = [-.70, -1.15, -1.60, -2.00, -2.40, -2.75, -3.10, -3.45, -3.78, -4.02]
mid = lambda x: float(np.interp(x, SP[::-1, 0], (SP[::-1, 1] * .55 + SP[::-1, 2] * .45)))
SPX = [(.45, 2.50), (.85, 2.66), (1.20, 2.84)]
NKX = [(1.52, 3.05), (1.86, 3.28), (2.16, 3.62), (2.42, 4.06), (2.72, 4.42), (3.10, 4.60)]
HD = (3.52, 4.64)
HIP, KNEE, ANK, BALL = (0, .42, 2.35), (.60, .56, 1.42), (.165, .435, .60), (.42, .435, .11)
O_ = .425      # where the toes start


def joints():
    J = [('pelvis', None, (0, 0, 2.35))]; add = lambda n, p, q: J.append((n, p, tuple(float(v) for v in q))); p = 'pelvis'
    for i, (x, z) in enumerate(SPX): add(f'spine{i + 1}', p, (x, 0, z)); p = f'spine{i + 1}'
    add('ribs', 'spine2', (1.0, 0, 2.6)); add('belly', 'spine1', (.55, 0, 1.75))
    for i, (x, z) in enumerate(NKX): add(f'neck{i + 1}', p, (x, 0, z)); p = f'neck{i + 1}'
    add('head', p, (HD[0], 0, HD[1])); add('jaw', 'head', (HNG[0], 0, HNG[2])); add('throat', 'neck6', (3.30, 0, 4.46)); p = 'pelvis'
    for i, x in enumerate(TAILX): add(f'tail{i + 1}', p, (x, 0, mid(x))); p = f'tail{i + 1}'
    eye = model().eye
    for s, sg in (('L', 1), ('R', -1)):
        a = lambda n, par, q: add(n + s, par if par in ('pelvis', 'spine3', 'head') else par + s, (q[0], q[1] * sg, q[2]))
        a('eye', 'head', eye); a('lid', 'head', eye); a('hipA', 'pelvis', HIP); a('hipB', 'pelvis', HIP); a('thigh', 'pelvis', HIP); a('kneeH', 'thigh', KNEE); a('shin', 'thigh', KNEE); a('ankleH', 'shin', ANK); a('foot', 'shin', ANK); a('toes', 'foot', BALL)
        for k, (y0, ang, L, r) in TOES.items():
            r_ = np.radians(ang); at = lambda t: (O_ + np.cos(r_) * L * t, y0 + np.sin(r_) * L * t, .070); a(f'toe{k}a', 'toes', at(.30)); a(f'toe{k}b', f'toe{k}a', at(.66))
        a('arm', 'spine3', SHO); a('elbowH', 'arm', ELB); a('fore', 'arm', ELB); a('hand', 'fore', WRI)
        for k in (1, 2, 3): a(f'fin{k}', 'hand', FIN[k][0])
    return J


def welded(P, F):
    """One point per place, so the two sides of a texture seam always agree. Returns first index, inverse and connected piece of every point."""
    _, first, inv = np.unique(np.round(P / 2e-5).astype(np.int64), axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); f = inv[F]
    return first, inv, connected_components(coo_matrix((np.ones(f.size), (f.ravel(), np.roll(f, 1, 1).ravel())), (len(first),) * 2), False)[1][inv]


def weights(P, F, M, UV):
    J = joints(); ix = {n: i for i, (n, _, _) in enumerate(J)}; W = np.zeros((len(P), len(J))); sk = M < 2; at = np.cumsum(sk) - 1; f = at[F[(M[F] < 2).all(1)]]; first, inv, _ = welded(P[sk], f)
    V = P[sk][first]; g = inv[f]; g = g[(g[:, 0] != g[:, 1]) & (g[:, 1] != g[:, 2]) & (g[:, 0] != g[:, 2])]; D = Diffuse(V, g); m = model(); G = dict(zip(m.gn, m.groups_at(V).T)); x, y, z = V.T; ay = np.abs(y); n = len(V); w = np.zeros((n, len(J))); cl = lambda a: np.clip(a, 0, 1); near0 = lambda ks: np.minimum.reduce([G[k] for k in ks])
    # ---- trunk, neck and tail
    q = np.array([(.0, 2.35)] + SPX + NKX + [HD, (3.90, 4.62)]); t = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; tt = np.linspace(0, t[-1], 700); C = CubicSpline(t, q)(tt)
    d2 = (x[:, None] - C[None, :, 0]) ** 2 + (z[:, None] - C[None, :, 1]) ** 2; e = np.exp(-(np.sqrt(d2) - np.sqrt(d2.min(1))[:, None]) / .06); s = (e * tt).sum(1) / e.sum(1); s = np.where(x < .6, np.minimum(s, x), s); u, v = skull_uv(V); u, v = u / 1e3, v / 1e3
    nm = ['pelvis', 'spine1', 'spine2', 'spine3'] + [f'neck{i + 1}' for i in range(6)] + ['head']; r = np.array([.38, .32, .30, .30, .28, .28, .28, .24, .20, .12]); a = chain(s, t[1:len(r) + 1], r); skull = S(.68, .60, u + .10 * np.clip(v, -.2, .2)) * (x > 3.2); a = a * (1 - skull)[:, None]; a[:, -1] += skull
    b = chain(-x, [-q_ for q_ in TAILX], np.r_[.45, .38, np.full(8, .26)]); back = x < 0; ax = np.zeros((n, len(J))); ax[:, [ix[k] for k in nm]] = a * ~back[:, None]; ax[:, [ix[k] for k in ['pelvis'] + [f'tail{i + 1}' for i in range(len(TAILX))]]] += b * back[:, None]; ax = cl(D(ax, np.where((u < .66) & (z > 3.5), .006, .05)))
    # ---- how far each point turns with the thigh bone
    limb = near0(['hind', 'toe1', 'toe2', 'toe3', 'toe4']); hind = S(.26, -.15, x)
    turn = S(2.70, 1.55, z) * S(np.interp(x, [.35, .85], [.26, .36]), .03, limb) * S(-1.15, -.15 + .45 * hind, x + .15 * (1.8 - z)) * S(-.15 * hind, .30, ay) * S(1.45, .85, x); sure = S(1.52, 1.30, z) * S(.07, .015, limb) * S(.12, .24, ay) * (x < 1.3); turn = np.maximum(turn * (x < 1.3), sure)
    turn = cl(D(turn, np.interp(z, [1.0, 1.3, 1.8], [.02, .05, .12]))); turn = turn + (1 - turn) * S(1.20, 1.0, z) * (limb < .05) * (x < 1.3); lk = np.zeros((n, len(J)))
    dx, dz = x - KNEE[0], z - KNEE[2]; kn = S(1, -1, (dx * .12 + dz * .993) / (.17 + .28 * np.clip(-dx, 0, .6))); an = S(1, -1, ((x - ANK[0]) * .20 + (z - ANK[2]) * .98) / .125); ba = S(.075, -.036, (z - .11) * .95 - (x - .42) * .34)
    gate = S(.40, .90, turn); kn, an, ba = (cl(D(k_ * gate, sg)) for k_, sg in ((kn, .055), (an, .030), (ba, .014))); T, Kn, An = hat(turn, 3), hat(kn, 2), hat(an, 2)
    for sd, sg in (('L', 1), ('R', -1)):
        on = np.where(z > 1.22, S(-.10, .10, y * sg), y * sg > 0)[:, None]; I = lambda *k_: [ix[c + sd] for c in k_]; lk[:, I('hipA', 'hipB')] += T[:, 1:3] * on; th = T[:, 3:4] * on; lk[:, I('thigh', 'kneeH')] += th * Kn[:, :2]; sh = th * Kn[:, 2:]; lk[:, I('shin', 'ankleH')] += sh * An[:, :2]
        ft = sh * An[:, 2:]; lk[:, I('foot')] += ft * (1 - ba)[:, None]; to = ft * ba[:, None]; rest = np.ones((n, 1)); near = np.argmin([G[f'toe{k_}'] for k_ in TOES], 0)
        for i, (k_, (y0, ang, L, _)) in enumerate(TOES.items()):
            r_ = np.radians(ang); l = ((x - O_) * np.cos(r_) + (ay - y0) * np.sin(r_)) / L; own = near == i; p1, p2 = S(.12, .46, l) * own, S(.50, .82, l) * own; c_ = I(f'toe{k_}a', f'toe{k_}b'); lk[:, c_[0]] += to[:, 0] * (p1 - p2); lk[:, c_[1]] += to[:, 0] * p2; rest = rest - p1[:, None]
        lk[:, I('toes')] += to * rest
    w = ax * T[:, :1] + lk
    # ---- arms: shoulder blade stays with the chest, elbow and wrist bend over a short stretch
    fk = ['fin1', 'fin2', 'fin3']; ad = near0(['arm'] + fk); al = ((V * [1, 0, 1] + np.abs(V) * [0, 1, 0]) - SHO) @ ((ELB - SHO) / np.linalg.norm(ELB - SHO) ** 2); fa = ((V * [1, 0, 1] + np.abs(V) * [0, 1, 0]) - ELB) @ ((WRI - ELB) / np.linalg.norm(WRI - ELB) ** 2)
    am = S(.10, -.04, ad) * S(2.78, 2.34, z) * S(.46, .66, ay) * (x > .95) * (x < 2.4); am = np.where((ad < .04) & (ay > .80) & (x > 1.02) & (z < 2.12), 1, am); am = cl(D(am, np.where((ay > .84) & (z < 2.1), .012, .060))); el = cl(D(S(-.22, .22, fa - .9 * np.clip(1 - al, 0, 1)) * am, .026)); wr = cl(D(S(.88, 1.10, fa) * (ad < .05) * am, .014)); El = hat(el, 2); w *= (1 - am)[:, None]
    for sd, sg in (('L', 1), ('R', -1)):
        on = am * (y * sg > 0); w[:, ix['arm' + sd]] += on * El[:, 0]; w[:, ix['elbowH' + sd]] += on * El[:, 1]; w[:, ix['fore' + sd]] += on * El[:, 2] * (1 - wr); h = on * El[:, 2] * wr; near = np.argmin([G[k] for k in fk], 0)
        for i, k_ in enumerate((1, 2, 3)): fi = S(.05, -.06, z - FIN[k_][0][2]) * (near == i); w[:, ix[f'fin{k_}{sd}']] += h * fi; h = h * (1 - fi)
        w[:, ix['hand' + sd]] += h
    # ---- jaw: rigid along the tooth rows, a web of skin at the mouth corner, fading into the throat
    s_, h_ = H_.sh(u * 1e3, v * 1e3, GAPE) / 1e3; jaw = np.where(G['jaw'] < G['skull'], 1., 0.) * S(-.07, .12, s_) * S(.05, -.02, h_); jaw = cl(D(jaw * (x > 3.3), np.interp(s_, [.05, .34], [.030, .003]))); w *= (1 - jaw)[:, None]; w[:, ix['jaw']] += jaw
    def soft(name, par, k_):
        k_ = cl(D(k_, .08)); got = sum(w[:, ix[p]] for p in par)
        for p in par: w[:, ix[p]] *= 1 - k_
        w[:, ix[name]] += k_ * got
    soft('ribs', ['spine2', 'spine3'], .85 * S(.45, 1.0, x) * S(1.75, 1.35, x) * S(3.4, 2.8, z)); soft('belly', ['pelvis', 'spine1', 'spine2'], .8 * S(-.2, .3, x) * S(1.45, .95, x) * S(2.1, 1.55, z)); soft('throat', ['neck5', 'neck6', 'head', 'jaw'], .6 * S(2.95, 3.2, x) * S(3.65, 3.45, x) * S(4.55, 4.45, z)); W[sk] = w[inv]
    # ---- loose pieces: each stays rigid
    ps = ~sk; at = np.cumsum(ps) - 1; Q = P[ps]; fp = at[F[(M[F] == 2).all(1)]]; _, _, lab = welded(Q, fp); uvp = UV[ps]; cnt = {}; K = cKDTree(V); idx = np.where(ps)[0]; root = np.array([c[0] for c in m.claws]); cn = [f'toe{k}b' for k in TOES] + ['fin1', 'fin2', 'fin3']; fin = {ix[f'fin{k}{s}']: ix['hand' + s] for k in (1, 2, 3) for s in 'LR'}
    for c in range(lab.max() + 1):
        i = np.where(lab == c)[0]; q_ = Q[i]; ce = q_.mean(0); sd = 'L' if ce[1] > 0 else 'R'; fd = np.abs(q_) * [0, 1, 0] + q_ * [1, 0, 1]
        if uvp[i, 1].min() > .5:                                                     # a long feather: all of it moves with the skin at its root
            o = q_[uvp[i, 1] > uvp[i, 1].max() - .01].mean(0); d, k_ = K.query(o, k=12); ww = (w[k_] / (d + .01)[:, None]).sum(0)
            for a_, b_ in fin.items(): ww[b_] += ww[a_]; ww[a_] = 0
            other = [ix[n_] for n_ in ix if n_.endswith('R' if ce[1] > 0 else 'L')]; ww[other] = 0; W[idx[i]] = ww / ww.sum(); cnt['feather'] = cnt.get('feather', 0) + 1; continue
        if ce[0] > 3.3:
            if np.linalg.norm(fd - m.eye, axis=1).max() < ER * 1.3: k_ = 'eye' + sd
            else: k_ = 'jaw'
        else: k_ = cn[int(np.argmin(np.linalg.norm(root[:, None] - fd[None], axis=2).min(1)))] + sd
        W[idx[i]] = 0; W[idx[i], ix[k_]] = 1; cnt[k_] = cnt.get(k_, 0) + 1
    print('pieces', cnt); assert cnt['feather'] == len(vanes()) and cnt['eyeL'] == cnt['eyeR'] == 1; return J, W


if __name__ == '__main__':
    P, N, F, M = load(sys.argv[1]); j, B = read(sys.argv[1]); UV = np.vstack([acc(j, B, p['attributes']['TEXCOORD_0']) for p in j['meshes'][0]['primitives']]); J, W = weights(P, F, M, UV); O, Q = top4(W); write(sys.argv[1], sys.argv[2], J, O, Q, M, 'Therizinosaurus', ER, PITCH)
    print(f'length {P[:, 0].max() - P[:, 0].min():.2f} m, height {P[:, 2].max():.2f} m, hip {J[0][2][2]:.2f} m')
