"""Skeleton and skin weights for the Psittacosaurus. The tables are at four times life size like the sculpture; everything is shrunk once, at the end.
python rig.py IN.glb OUT.glb        Joints have no rest rotation. Tables are in model space: x forward, y left, z up."""
import json, struct, sys, tempfile, numpy as np
from scipy.interpolate import CubicSpline
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from skin import smoothstep as S
from rigging import Diffuse, acc, chain, hat, load, read, top4, write
from body import ELB, FIN, _d as HAND, LIFE, O_, SHO, SP, TOES, WRI, vanes
from head import ER, GAPE, HINGE, H_, PITCH, near, sk2w, skull_uv
from build import model

HNG = sk2w([HINGE[0], 0, HINGE[1]])[0]
TAILX = [-.46, -.84, -1.22, -1.58, -1.94, -2.30, -2.64, -2.96, -3.26, -3.54]
mid = lambda x: float(np.interp(x, SP[::-1, 0], (SP[::-1, 1] * .55 + SP[::-1, 2] * .45)))
SPX = [(.38, 1.90), (.78, 1.87), (1.18, 1.82)]
NKX = [(1.54, 1.82), (1.78, 1.88), (1.99, 1.97), (2.18, 2.08)]
HD = (2.34, 2.18)
HIP, KNEE, ANK, BALL = (0, .27, 1.92), (.477, .355, 1.263), (.047, .322, .454), (.285, .325, .095)


def joints():
    J = [('pelvis', None, (0, 0, 1.92))]; add = lambda n, p, q: J.append((n, p, tuple(float(v) for v in q))); p = 'pelvis'
    for i, (x, z) in enumerate(SPX): add(f'spine{i + 1}', p, (x, 0, z)); p = f'spine{i + 1}'
    add('ribs', 'spine2', (1.00, 0, 1.62)); add('belly', 'spine1', (.50, 0, 1.38))
    for i, (x, z) in enumerate(NKX): add(f'neck{i + 1}', p, (x, 0, z)); p = f'neck{i + 1}'
    add('head', p, (HD[0], 0, HD[1])); add('jaw', 'head', (HNG[0], 0, HNG[2])); add('throat', 'neck4', (2.26, 0, 1.90)); p = 'pelvis'
    for i, x in enumerate(TAILX): add(f'tail{i + 1}', p, (x, 0, mid(x))); p = f'tail{i + 1}'
    eye = model().eye
    for s, sg in (('L', 1), ('R', -1)):
        a = lambda n, par, q: add(n + s, par if par in ('pelvis', 'spine3', 'head') else par + s, (q[0], q[1] * sg, q[2]))
        a('eye', 'head', eye); a('lid', 'head', eye); a('hipA', 'pelvis', HIP); a('hipB', 'pelvis', HIP); a('thigh', 'pelvis', HIP); a('kneeH', 'thigh', KNEE); a('shin', 'thigh', KNEE); a('ankleH', 'shin', ANK); a('foot', 'shin', ANK); a('toes', 'foot', BALL)
        for k, (y0, ang, L, r) in TOES.items():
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
    q = np.array([(.0, 1.92)] + SPX + NKX + [HD, (2.62, 2.18)]); t = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; tt = np.linspace(0, t[-1], 700); C = CubicSpline(t, q)(tt)
    d2 = (x[:, None] - C[None, :, 0]) ** 2 + (z[:, None] - C[None, :, 1]) ** 2; e = np.exp(-(np.sqrt(d2) - np.sqrt(d2.min(1))[:, None]) / .05); s = (e * tt).sum(1) / e.sum(1); s = np.where(x < .9, np.minimum(s, x), s); u, v = skull_uv(V); u, v = u / 1e3, v / 1e3
    nm = ['pelvis', 'spine1', 'spine2', 'spine3'] + [f'neck{i + 1}' for i in range(4)] + ['head']; r = np.array([.28, .28, .28, .26, .22, .20, .18, .15]); a = chain(s, t[1:len(r) + 1], r); skull = S(.86, .76, u + .10 * np.clip(v, -.2, .2)) * near(V); a = a * (1 - skull)[:, None]; a[:, -1] += skull
    b = chain(-x, [-q_ for q_ in TAILX], np.r_[.30, .27, np.full(8, .22)]); back = x < 0; ax = np.zeros((n, len(J))); ax[:, [ix[k] for k in nm]] = a * ~back[:, None]; ax[:, [ix[k] for k in ['pelvis'] + [f'tail{i + 1}' for i in range(len(TAILX))]]] += b * back[:, None]; ax = cl(D(ax, np.where((u < .82) & near(V), .006, .038)))
    # ---- how far each point turns with the thigh bone
    limb = near0(['hind', 'toe1', 'toe2', 'toe3', 'toe4']); hind = S(.20, -.12, x)
    turn = S(2.14, 1.38, z) * S(np.interp(x, [.25, .60], [.18, .24]), .02, limb) * S(-.86, -.12 + .32 * hind, x + .15 * (1.6 - z)) * S(-.08 * hind, .22, ay) * S(.98, .64, x); sure = S(1.34, 1.14, z) * S(.05, .010, limb) * S(.08, .17, ay) * (x < .8); turn = np.maximum(turn * (x < .95), sure)
    turn = cl(D(turn, np.interp(z, [.90, 1.15, 1.55], [.015, .036, .085]))); turn = turn + (1 - turn) * S(1.06, .92, z) * (limb < .035) * (x < .8); lk = np.zeros((n, len(J)))
    dx, dz = x - KNEE[0], z - KNEE[2]; kn = S(1, -1, (dx * .12 + dz * .993) / (.12 + .26 * np.clip(-dx, 0, .5))); an = S(1, -1, ((x - ANK[0]) * .16 + (z - ANK[2]) * .987) / .085); ba = S(.050, -.034, (z - .095) * .95 - (x - .285) * .34); ba = np.where((G['toe1'] < .012) & (z > .09), 0, ba)
    gate = S(.40, .90, turn); kn, an, ba = (cl(D(k_ * gate, sg)) for k_, sg in ((kn, .042), (an, .020), (ba, .010))); T, Kn, An = hat(turn, 3), hat(kn, 2), hat(an, 2)
    for sd, sg in (('L', 1), ('R', -1)):
        on = np.where(z > 1.10, S(-.06, .06, y * sg), y * sg > 0)[:, None]; I = lambda *k_: [ix[c + sd] for c in k_]; lk[:, I('hipA', 'hipB')] += T[:, 1:3] * on; th = T[:, 3:4] * on; lk[:, I('thigh', 'kneeH')] += th * Kn[:, :2]; sh = th * Kn[:, 2:]; lk[:, I('shin', 'ankleH')] += sh * An[:, :2]
        ft = sh * An[:, 2:]; lk[:, I('foot')] += ft * (1 - ba)[:, None]; to = ft * ba[:, None]; rest = np.ones((n, 1)); nr = np.argmin([G[f'toe{k_}'] for k_ in TOES], 0)
        for i, (k_, (y0, ang, L, _)) in enumerate(TOES.items()):
            r_ = np.radians(ang); l = ((x - O_) * np.cos(r_) + (ay - y0) * np.sin(r_)) / L; own = nr == i; p1, p2 = S(.12, .46, l) * own, S(.50, .82, l) * own; c_ = I(f'toe{k_}a', f'toe{k_}b'); lk[:, c_[0]] += to[:, 0] * (p1 - p2); lk[:, c_[1]] += to[:, 0] * p2; rest = rest - p1[:, None]
        lk[:, I('toes')] += to * rest
    w = ax * T[:, :1] + lk
    # ---- arms: shoulder blade stays with the chest, elbow and wrist bend over a short stretch
    fk = ['fin1', 'fin2', 'fin3', 'fin4']; ad = near0(['arm'] + fk); al = ((V * [1, 0, 1] + np.abs(V) * [0, 1, 0]) - SHO) @ ((ELB - SHO) / np.linalg.norm(ELB - SHO) ** 2); fa = ((V * [1, 0, 1] + np.abs(V) * [0, 1, 0]) - ELB) @ ((WRI - ELB) / np.linalg.norm(WRI - ELB) ** 2)
    am = S(.07, -.03, ad) * S(1.78, 1.40, z) * S(-.02, .06, G['body'] - ad) * S(.22, .34, ay) * (x > 1.0) * (x < 2.1); am = np.where((ad < .03) & (G['body'] > .08) & (x > 1.1) & (z < 1.20), 1, am); am = cl(D(am, np.where((G['body'] > .08) & (z < 1.20), .010, .042))); el = cl(D(S(-.18, .18, fa - .9 * np.clip(1 - al, 0, 1)) * am, .020)); wr = cl(D(S(.88, 1.10, fa) * (ad < .04) * am, .010)); El = hat(el, 2); w *= (1 - am)[:, None]      # the fourth finger has no joint: it moves with the hand
    for sd, sg in (('L', 1), ('R', -1)):
        on = am * (y * sg > 0); w[:, ix['arm' + sd]] += on * El[:, 0]; w[:, ix['elbowH' + sd]] += on * El[:, 1]; w[:, ix['fore' + sd]] += on * El[:, 2] * (1 - wr); h = on * El[:, 2] * wr; nr = np.argmin([G[k] for k in fk], 0); P_ = V * [1, 0, 1] + np.abs(V) * [0, 1, 0]
        for i, k_ in enumerate((1, 2, 3)): fi = S(.024, -.028, (P_ - FIN[k_][0]) @ -HAND) * (nr == i); w[:, ix[f'fin{k_}{sd}']] += h * fi; h = h * (1 - fi)
        w[:, ix['hand' + sd]] += h
    # ---- jaw: rigid along the tooth rows, a web of skin at the mouth corner, fading into the throat
    s_, h_ = H_.sh(u * 1e3, v * 1e3, GAPE) / 1e3; jaw = np.where(G['jaw'] < G['skull'], 1., 0.) * S(-.06, .12, s_) * S(.105, .065, h_); jaw = cl(D(jaw * near(V), np.interp(s_, [.05, .30], [.026, .003]))); w *= (1 - jaw)[:, None]; w[:, ix['jaw']] += jaw
    def soft(name, par, k_):
        k_ = cl(D(k_, .06)); got = sum(w[:, ix[p]] for p in par)
        for p in par: w[:, ix[p]] *= 1 - k_
        w[:, ix[name]] += k_ * got
    soft('ribs', ['spine2', 'spine3'], .80 * S(.45, .85, x) * S(1.55, 1.20, x) * S(2.05, 1.65, z)); soft('belly', ['pelvis', 'spine1', 'spine2'], .8 * S(-.05, .28, x) * S(1.05, .68, x) * S(1.62, 1.25, z)); soft('throat', ['neck3', 'neck4', 'head', 'jaw'], .6 * S(2.06, 2.20, x) * S(2.52, 2.36, x) * S(2.00, 1.90, z)); W[sk] = w[inv]
    # ---- loose pieces: each stays rigid
    ps = ~sk; at = np.cumsum(ps) - 1; Q = P[ps]; fp = at[F[(M[F] == 2).all(1)]]; _, _, lab = welded(Q, fp); uvp = UV[ps]; cnt = {}; K = cKDTree(V); idx = np.where(ps)[0]; root = np.array([c[0] for c in m.claws]); cn = [f'toe{k}b' for k in TOES] + ['foot', 'fin1', 'fin2', 'fin3']; fin = {ix[f'fin{k}{s}']: ix['hand' + s] for k in (1, 2, 3) for s in 'LR'}
    for c in range(lab.max() + 1):
        i = np.where(lab == c)[0]; q_ = Q[i]; ce = q_.mean(0); sd = 'L' if ce[1] > 0 else 'R'; fd = np.abs(q_) * [0, 1, 0] + q_ * [1, 0, 1]
        if uvp[i, 1].min() > .5:                                                     # a long feather: all of it moves with the skin at its root
            o = q_[uvp[i, 1] > uvp[i, 1].max() - .01].mean(0); d, k_ = K.query(o, k=12); ww = (w[k_] / (d + .01)[:, None]).sum(0)
            for a_, b_ in fin.items(): ww[b_] += ww[a_]; ww[a_] = 0
            other = [ix[n_] for n_ in ix if n_.endswith('R' if ce[1] > 0 else 'L')]; ww[other] = 0; W[idx[i]] = ww / ww.sum(); cnt['feather'] = cnt.get('feather', 0) + 1; continue
        if ce[0] > 2.2:
            if np.linalg.norm(fd - m.eye, axis=1).max() < ER * 1.3: k_ = 'eye' + sd
            else: k_ = 'jaw'
        else: k_ = cn[int(np.argmin(np.linalg.norm(root[:, None] - fd[None], axis=2).min(1)))] + sd
        W[idx[i]] = 0; W[idx[i], ix[k_]] = 1; cnt[k_] = cnt.get(k_, 0) + 1
    print('pieces', cnt); assert cnt['feather'] == len(vanes()) and cnt['eyeL'] == cnt['eyeR'] == 1; return J, W


def shrink(src, dst, k):
    """The same file with every point k times as far from the origin; nothing else changes."""
    b = bytearray(open(src, 'rb').read()); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); o = 28 + n
    for p in j['meshes'][0]['primitives']:
        a = j['accessors'][p['attributes']['POSITION']]; v = j['bufferViews'][a['bufferView']]; s = o + v.get('byteOffset', 0) + a.get('byteOffset', 0); q = (np.frombuffer(bytes(b[s:s + a['count'] * 12]), '<f4') * k).astype('<f4'); b[s:s + a['count'] * 12] = q.tobytes(); q = q.reshape(-1, 3); a['min'], a['max'] = q.min(0).tolist(), q.max(0).tolist()
    t = json.dumps(j, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4); open(dst, 'wb').write(b'glTF' + struct.pack('<II', 2, 20 + len(t) + len(b) - 20 - n) + struct.pack('<I', len(t)) + b'JSON' + t + bytes(b[20 + n:]))


if __name__ == '__main__':
    P, N, F, M = load(sys.argv[1]); j, B = read(sys.argv[1]); UV = np.vstack([acc(j, B, p['attributes']['TEXCOORD_0']) for p in j['meshes'][0]['primitives']]); J, W = weights(P, F, M, UV); O, Q = top4(W)
    with tempfile.TemporaryDirectory() as t: shrink(sys.argv[1], t + '/s.glb', LIFE); J = [(n, p, tuple(v * LIFE for v in q)) for n, p, q in J]; write(t + '/s.glb', sys.argv[2], J, O, Q, M, 'Psittacosaurus', ER * LIFE, PITCH)
    P = P * LIFE; long_ = P[:, 0].max() - P[:, 0].min(); print(f'life size: hip {J[0][2][2]:.3f} m, back {P[(P[:, 0] < 1) & (P[:, 0] > -.5), 2].max():.2f} m, bristles {P[:, 2].max():.2f} m, beak to tail {long_:.2f} m'); assert abs(J[0][2][2] - .48) < .01 and 1.68 < long_ < 1.78
