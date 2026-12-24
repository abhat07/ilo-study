"""Skeleton and skin weights for the Yutyrannus, life size.
python rig.py IN.glb OUT.glb        Joints have no rest rotation. Tables are in model space: x forward, y left, z up."""
import sys, numpy as np
from scipy.interpolate import CubicSpline
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from skin import smoothstep as S
from rigging import Diffuse, acc, chain, hat, load, read, top4, write
from body import ELB, FIN, SHO, SP, TOES, WRI, vanes
from head import ER, GAPE, HINGE, H_, PITCH, near, sk2w, skull_uv
from build import model

HNG = sk2w([HINGE[0], 0, HINGE[1]])[0]
TAILX = [-.55, -1.0, -1.45, -1.90, -2.35, -2.78, -3.20, -3.60, -3.98, -4.30]
mid = lambda x: float(np.interp(x, SP[::-1, 0], (SP[::-1, 1] * .55 + SP[::-1, 2] * .45)))
SPX = [(.38, 1.80), (.76, 1.79), (1.12, 1.81)]
NKX = [(1.42, 1.90), (1.62, 2.03), (1.80, 2.14), (1.96, 2.22), (2.09, 2.28)]
HD = (2.22, 2.33)
HIP, KNEE, ANK, BALL = (0, .205, 1.80), (.44, .288, 1.10), (-.03, .268, .52), (.115, .268, .085)
O_ = .105      # where the toes start


def joints():
    J = [('pelvis', None, (0, 0, 1.80))]; add = lambda n, p, q: J.append((n, p, tuple(float(v) for v in q))); p = 'pelvis'
    for i, (x, z) in enumerate(SPX): add(f'spine{i + 1}', p, (x, 0, z)); p = f'spine{i + 1}'
    add('ribs', 'spine2', (.95, 0, 1.66)); add('belly', 'spine1', (.48, 0, 1.48))
    for i, (x, z) in enumerate(NKX): add(f'neck{i + 1}', p, (x, 0, z)); p = f'neck{i + 1}'
    add('head', p, (HD[0], 0, HD[1])); add('jaw', 'head', (HNG[0], 0, HNG[2])); add('throat', 'neck5', (2.16, 0, 2.12)); p = 'pelvis'
    for i, x in enumerate(TAILX): add(f'tail{i + 1}', p, (x, 0, mid(x))); p = f'tail{i + 1}'
    eye = model().eye
    for s, sg in (('L', 1), ('R', -1)):
        a = lambda n, par, q: add(n + s, par if par in ('pelvis', 'spine3', 'head') else par + s, (q[0], q[1] * sg, q[2]))
        a('eye', 'head', eye); a('lid', 'head', eye); a('hipA', 'pelvis', HIP); a('hipB', 'pelvis', HIP); a('thigh', 'pelvis', HIP); a('kneeH', 'thigh', KNEE); a('shin', 'thigh', KNEE); a('ankleH', 'shin', ANK); a('foot', 'shin', ANK); a('toes', 'foot', BALL)
        for k, (y0, ang, L, r, _) in TOES.items():
            r_ = np.radians(ang); at = lambda t: (O_ + np.cos(r_) * L * t, y0 + np.sin(r_) * L * t, .050); a(f'toe{k}a', 'toes', at(.30)); a(f'toe{k}b', f'toe{k}a', at(.66))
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
    q = np.array([(.0, 1.80)] + SPX + NKX + [HD, (2.50, 2.32)]); t = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; tt = np.linspace(0, t[-1], 700); C = CubicSpline(t, q)(tt)
    d2 = (x[:, None] - C[None, :, 0]) ** 2 + (z[:, None] - C[None, :, 1]) ** 2; e = np.exp(-(np.sqrt(d2) - np.sqrt(d2.min(1))[:, None]) / .05); s = (e * tt).sum(1) / e.sum(1); s = np.where(x < .8, np.minimum(s, x), s); u, v = skull_uv(V); u, v = u / 1e3, v / 1e3
    nm = ['pelvis', 'spine1', 'spine2', 'spine3'] + [f'neck{i + 1}' for i in range(5)] + ['head']; r = np.array([.32, .32, .30, .27, .23, .20, .17, .14, .10]); a = chain(s, t[1:len(r) + 1], r); skull = S(.88, .78, u + .10 * np.clip(v, -.2, .2)) * near(V); a = a * (1 - skull)[:, None]; a[:, -1] += skull
    b = chain(-x, [-q_ for q_ in TAILX], np.r_[.40, .36, np.full(8, .30)]); back = x < 0; ax = np.zeros((n, len(J))); ax[:, [ix[k] for k in nm]] = a * ~back[:, None]; ax[:, [ix[k] for k in ['pelvis'] + [f'tail{i + 1}' for i in range(len(TAILX))]]] += b * back[:, None]; ax = cl(D(ax, np.where((u < .84) & near(V), .006, .040)))
    # ---- how far each point turns with the thigh bone
    limb = near0(['hind', 'toe1', 'toe2', 'toe3', 'toe4']); hind = S(.18, -.10, x)
    turn = S(2.05, 1.25, z) * S(np.interp(x, [.25, .60], [.18, .24]), .02, limb) * S(-.86, -.12 + .30 * hind, x + .15 * (1.5 - z)) * S(-.10 * hind, .17, ay) * S(1.00, .60, x); sure = S(1.20, 1.02, z) * S(.05, .01, limb) * S(.07, .13, ay) * (x < .8); turn = np.maximum(turn * (x < .92), sure)
    turn = cl(D(turn, np.interp(z, [.85, 1.05, 1.45], [.015, .035, .085]))); turn = turn + (1 - turn) * S(1.05, .88, z) * (limb < .035) * (x < .8); lk = np.zeros((n, len(J)))
    dx, dz = x - KNEE[0], z - KNEE[2]; kn = S(1, -1, (dx * .10 + dz * .995) / (.12 + .26 * np.clip(-dx, 0, .5))); an = S(1, -1, ((x - ANK[0]) * .20 + (z - ANK[2]) * .98) / .085); ba = np.where((G['toe1'] < .010) & (z > .10), 0, S(.045, -.040, (z - .085) * .95 - (x - .115) * .30))
    gate = S(.40, .90, turn); kn, an, ba = (cl(D(k_ * gate, sg)) for k_, sg in ((kn, .036), (an, .018), (ba, .008))); T, Kn, An = hat(turn, 3), hat(kn, 2), hat(an, 2)
    for sd, sg in (('L', 1), ('R', -1)):
        on = np.where(z > 1.06, S(-.06, .06, y * sg), y * sg > 0)[:, None]; I = lambda *k_: [ix[c + sd] for c in k_]; lk[:, I('hipA', 'hipB')] += T[:, 1:3] * on; th = T[:, 3:4] * on; lk[:, I('thigh', 'kneeH')] += th * Kn[:, :2]; sh = th * Kn[:, 2:]; lk[:, I('shin', 'ankleH')] += sh * An[:, :2]
        ft = sh * An[:, 2:]; lk[:, I('foot')] += ft * (1 - ba)[:, None]; to = ft * ba[:, None]; rest = np.ones((n, 1)); nr = np.argmin([G[f'toe{k_}'] for k_ in TOES], 0)
        for i, (k_, (y0, ang, L, _, _)) in enumerate(TOES.items()):
            r_ = np.radians(ang); l = ((x - O_) * np.cos(r_) + (ay - y0) * np.sin(r_)) / L; own = nr == i; p1, p2 = S(.12, .46, l) * own, S(.50, .82, l) * own; c_ = I(f'toe{k_}a', f'toe{k_}b'); lk[:, c_[0]] += to[:, 0] * (p1 - p2); lk[:, c_[1]] += to[:, 0] * p2; rest = rest - p1[:, None]
        lk[:, I('toes')] += to * rest
    w = ax * T[:, :1] + lk
    # ---- arms: shoulder blade stays with the chest, elbow and wrist bend over a short stretch
    fk = ['fin1', 'fin2', 'fin3']; ad = near0(['arm'] + fk); al = ((V * [1, 0, 1] + np.abs(V) * [0, 1, 0]) - SHO) @ ((ELB - SHO) / np.linalg.norm(ELB - SHO) ** 2); fa = ((V * [1, 0, 1] + np.abs(V) * [0, 1, 0]) - ELB) @ ((WRI - ELB) / np.linalg.norm(WRI - ELB) ** 2)
    am = S(.07, -.03, ad) * S(1.94, 1.60, z) * S(-.02, .06, G['body'] - ad) * (x > .80) * (x < 1.75); am = np.where((ad < .03) & (G['body'] > .08) & (x > .85) & (z < 1.52), 1, am); am = cl(D(am, np.where((G['body'] > .07) & (z < 1.54), .010, .042))); el = cl(D(S(-.18, .18, fa - .9 * np.clip(1 - al, 0, 1)) * am, .020)); wr = cl(D(S(.88, 1.10, fa) * (ad < .04) * am, .010)); El = hat(el, 2); w *= (1 - am)[:, None]
    for sd, sg in (('L', 1), ('R', -1)):
        on = am * (y * sg > 0); w[:, ix['arm' + sd]] += on * El[:, 0]; w[:, ix['elbowH' + sd]] += on * El[:, 1]; w[:, ix['fore' + sd]] += on * El[:, 2] * (1 - wr); h = on * El[:, 2] * wr; nr = np.argmin([G[k] for k in fk], 0)
        for i, k_ in enumerate((1, 2, 3)): fi = S(.030, -.035, z - FIN[k_][0][2]) * (nr == i); w[:, ix[f'fin{k_}{sd}']] += h * fi; h = h * (1 - fi)
        w[:, ix['hand' + sd]] += h
    # ---- jaw: rigid along the tooth rows, a web of skin at the mouth corner, fading into the throat
    s_, h_ = H_.sh(u * 1e3, v * 1e3, GAPE) / 1e3; jaw = np.where(G['jaw'] < G['skull'], 1., 0.) * S(-.06, .12, s_) * S(.080, .050, h_); jaw = cl(D(jaw * near(V), np.interp(s_, [.05, .26], [.032, .003]))); w *= (1 - jaw)[:, None]; w[:, ix['jaw']] += jaw
    def soft(name, par, k_):
        k_ = cl(D(k_, .08)); got = sum(w[:, ix[p]] for p in par)
        for p in par: w[:, ix[p]] *= 1 - k_
        w[:, ix[name]] += k_ * got
    soft('ribs', ['spine2', 'spine3'], .85 * S(.45, .85, x) * S(1.52, 1.22, x) * S(2.10, 1.72, z)); soft('belly', ['pelvis', 'spine1', 'spine2'], .8 * S(-.05, .25, x) * S(.98, .64, x) * S(1.68, 1.35, z)); soft('throat', ['neck4', 'neck5', 'head', 'jaw'], .7 * S(1.86, 2.02, x) * S(2.42, 2.26, x) * S(2.14, 2.04, z - .3 * (x - 2.1))); W[sk] = w[inv]
    # ---- loose pieces: each stays rigid
    ps = ~sk; at = np.cumsum(ps) - 1; Q = P[ps]; fp = at[F[(M[F] == 2).all(1)]]; _, _, lab = welded(Q, fp); uvp = UV[ps]; cnt = {}; K = cKDTree(V); idx = np.where(ps)[0]; root = np.array([c[0] for c in m.claws]); cn = [f'toe{k}b' for k in TOES] + ['foot', 'fin1', 'fin2', 'fin3']; tm = np.array([(np.array(t[0]) + t[1]) / 2 for t in m.teeth]); tj = ['head' if t[4] else 'jaw' for t in m.teeth]; fin = {ix[f'fin{k}{s}']: ix['hand' + s] for k in (1, 2, 3) for s in 'LR'}
    for c in range(lab.max() + 1):
        i = np.where(lab == c)[0]; q_ = Q[i]; ce = q_.mean(0); sd = 'L' if ce[1] > 0 else 'R'; fd = np.abs(q_) * [0, 1, 0] + q_ * [1, 0, 1]
        if uvp[i, 1].min() > .5:                                                     # a long feather: all of it moves with the skin at its root
            o = q_[uvp[i, 1] > uvp[i, 1].max() - .01].mean(0); d, k_ = K.query(o, k=12); ww = (w[k_] / (d + .01)[:, None]).sum(0)
            for a_, b_ in fin.items(): ww[b_] += ww[a_]; ww[a_] = 0
            other = [ix[n_] for n_ in ix if n_.endswith('R' if ce[1] > 0 else 'L')]; ww[other] = 0; W[idx[i]] = ww / ww.sum(); cnt['feather'] = cnt.get('feather', 0) + 1; continue
        if ce[0] > 2.15:
            if np.linalg.norm(fd - m.eye, axis=1).max() < ER * 1.3: k_ = 'eye' + sd
            elif len(i) > 60: k_ = 'jaw'
            else: k_ = tj[int(np.argmin(np.linalg.norm(tm - fd.mean(0), axis=1)))]
        else: k_ = cn[int(np.argmin(np.linalg.norm(root[:, None] - fd[None], axis=2).min(1)))] + sd
        W[idx[i]] = 0; W[idx[i], ix[k_]] = 1; cnt[k_] = cnt.get(k_, 0) + 1
    print('pieces', cnt); assert 0 <= len(vanes()) - cnt['feather'] <= 1 and cnt['eyeL'] == cnt['eyeR'] == 1; return J, W      # one lock under the tail touches its mirror twin and counts as one piece with it


if __name__ == '__main__':
    P, N, F, M = load(sys.argv[1]); j, B = read(sys.argv[1]); UV = np.vstack([acc(j, B, p['attributes']['TEXCOORD_0']) for p in j['meshes'][0]['primitives']]); J, W = weights(P, F, M, UV); O, Q = top4(W); write(sys.argv[1], sys.argv[2], J, O, Q, M, 'Yutyrannus', ER, PITCH)
    long_ = P[:, 0].max() - P[:, 0].min(); print(f'hip {J[0][2][2]:.3f} m, back {P[(P[:, 0] < 1) & (P[:, 0] > -.5), 2].max():.2f} m, head {P[:, 2].max():.2f} m, snout to plume {long_:.2f} m'); assert 7.6 < long_ < 8.2
