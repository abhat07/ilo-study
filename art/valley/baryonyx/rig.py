"""Add a skeleton and skin weights to the finished game file. Shape, normals, texture layout and pictures are copied through byte for byte.
python rig.py IN.glb OUT.glb        Joints have no rest rotation. Tables are in model space: x forward, y left, z up."""
import sys, json, struct, numpy as np
from scipy.sparse import coo_matrix, diags
from scipy.sparse.csgraph import connected_components
from scipy.sparse.linalg import splu
from scipy.interpolate import CubicSpline
from skin import smoothstep as S
from sculpt import NECK
from head import HIP, HINGE, SK, jaw_rot, sk2w, ER, teeth, GUMS
from build import model
from sculpt import GAPE

HNG = sk2w([HINGE[0], 0, HINGE[1]])[0]
TAILX = [-.45, -.88, -1.32, -1.78, -2.25, -2.72, -3.19, -3.65, -4.10, -4.53]
_tz = CubicSpline([-4.97, -4.6, -4.27, -3.67, -3.07, -2.47, -1.87, -1.27, -.67, -.27, .3], [1.25, 1.42, 1.54, 1.69, 1.755, 1.72, 1.70, 1.72, 1.73, 1.76, 1.78])
SPX = [(.55, 1.76), (1.02, 1.76), (1.45, 1.78)]
NKX = [(1.73, 1.82), (1.98, 2.02), (2.23, 2.24), (2.42, 2.385), (2.60, 2.42)]
TOE = {2: (.216, -17, .300), 3: (.270, 1, .410), 4: (.327, 21, .315)}     # side offset, angle, length, as in body.py


def joints():
    J = [('pelvis', None, (0, 0, 1.80))]; add = lambda n, p, q: J.append((n, p, tuple(float(v) for v in q)))
    p = 'pelvis'
    for i, (x, z) in enumerate(SPX): add(f'spine{i + 1}', p, (x, 0, z)); p = f'spine{i + 1}'
    add('ribs', 'spine2', (1.25, 0, 1.72)); add('belly', 'spine1', (.72, 0, 1.55))
    for i, (x, z) in enumerate(NKX): add(f'neck{i + 1}', p, (x, 0, z)); p = f'neck{i + 1}'
    add('head', p, (2.77, 0, 2.395)); add('jaw', 'head', (HNG[0], 0, HNG[2])); add('throat', 'neck5', (2.62, 0, 2.20))
    p = 'pelvis'
    for i, x in enumerate(TAILX): add(f'tail{i + 1}', p, (x, 0, _tz(x))); p = f'tail{i + 1}'
    eye = model().eye
    for s, sg in (('L', 1), ('R', -1)):
        a = lambda n, par, q: add(n + s, par if par in ('pelvis', 'spine3', 'head') else par + s, (q[0], q[1] * sg, q[2]))
        a('eye', 'head', eye); a('lid', 'head', eye)
        H = (0, .185, 1.78); a('hipA', 'pelvis', H); a('hipB', 'pelvis', H); a('thigh', 'pelvis', H)
        K = (.44, .285, 1.10); a('kneeH', 'thigh', K); a('shin', 'thigh', K)
        A = (-.03, .268, .52); a('ankleH', 'shin', A); a('foot', 'shin', A)
        a('toes', 'foot', (.10, .270, .085))
        for k, (y0, ang, L) in TOE.items():
            r = np.radians(ang); at = lambda t: (.105 + np.cos(r) * L * t, y0 + np.sin(r) * L * t, .050)
            a(f'toe{k}a', 'toes', at(.30)); a(f'toe{k}b', f'toe{k}a', at(.62))
        a('arm', 'spine3', (1.60, .25, 1.60)); E = (1.335, .345, 1.31)
        a('elbowH', 'arm', E); a('fore', 'arm', E); a('hand', 'fore', (1.475, .333, 1.02))
        a('fin1', 'hand', (1.545, .322, .955)); a('fin2', 'hand', (1.540, .322, .885)); a('fin3', 'hand', (1.490, .322, .895))
    return J


def read(path):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); return j, b[20 + n + 8:]


def acc(j, B, i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; dt = {5126: '<f4', 5123: '<u2', 5125: '<u4', 5121: 'u1'}[a['componentType']]
    c = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
    return np.frombuffer(B, dt, a['count'] * c, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, c) if c > 1 else np.frombuffer(B, dt, a['count'], v.get('byteOffset', 0) + a.get('byteOffset', 0))


def load(path):
    """Points in model space with one index list; prim says which of the three materials."""
    j, B = read(path); P, N, F, M, o = [], [], [], [], 0
    for k, p in enumerate(j['meshes'][0]['primitives']):
        v = acc(j, B, p['attributes']['POSITION']); P.append(v); N.append(acc(j, B, p['attributes']['NORMAL'])); F.append(acc(j, B, p['indices']).astype(int).reshape(-1, 3) + o); M.append(np.full(len(v), k)); o += len(v)
    f = lambda q: np.vstack(q).astype(float)[:, [0, 2, 1]] * [1, -1, 1]
    return f(P), f(N), np.vstack(F), np.concatenate(M)


class Diffuse:
    """Smooth a value over the skin surface (never through the air), sig metres."""
    def __init__(s, V, F):
        n = len(V); a, b, c = V[F].transpose(1, 0, 2); I, J, W = [], [], []
        for p, q, r, i, k in ((a, b, c, 0, 1), (b, c, a, 1, 2), (c, a, b, 2, 0)):
            u, v = p - r, q - r; w = (u * v).sum(1) / np.maximum(np.linalg.norm(np.cross(u, v), axis=1), 1e-9) / 2; w = np.clip(w, .02, 5)
            I += [F[:, i], F[:, k]]; J += [F[:, k], F[:, i]]; W += [w, w]
        A = coo_matrix((np.concatenate(W), (np.concatenate(I), np.concatenate(J))), (n, n)).tocsr()
        s.L = diags(np.asarray(A.sum(1)).ravel()) - A
        ar = np.linalg.norm(np.cross(b - a, c - a), axis=1) / 6; s.m = np.maximum(np.bincount(F.ravel(), np.repeat(ar, 3), n), 1e-9)
    def __call__(s, w, sig):
        sig = np.broadcast_to(sig, len(s.m)); g = diags(sig); M = diags(s.m)
        lu = splu((M + g @ s.L @ g).tocsc()); return lu.solve(s.m[:, None] * w if w.ndim > 1 else s.m * w)


def chain(s, piv, r):
    """Weights along a chain: joint i takes over at piv[i], fading across +-r[i]. Column 0 is whatever lies before the first joint."""
    T = np.stack([np.ones_like(s)] + [S(p - q, p + q, s) for p, q in zip(piv, r)], 1); T = np.minimum.accumulate(T, 1)
    return T - np.c_[T[:, 1:], np.zeros(len(s))]


def hat(f, n):
    """Split a 0..1 turn fraction between n+1 joints that turn 0, 1/n .. 1 of the way."""
    x = np.clip(f, 0, 1) * n; return np.stack([np.clip(1 - np.abs(x - i), 0, 1) for i in range(n + 1)], 1)


def weights(P, F, M):
    J = joints(); ix = {n: i for i, (n, _, _) in enumerate(J)}; W = np.zeros((len(P), len(J)))
    # one point per place, so the two sides of a texture seam always agree
    sk = M < 2; key = np.round(P[sk] / 2e-5).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    V = P[sk][first]; f = F[(M[F] < 2).all(1)]; g = inv[np.searchsorted(np.where(sk)[0], f)]; g = g[(g[:, 0] != g[:, 1]) & (g[:, 1] != g[:, 2]) & (g[:, 0] != g[:, 2])]
    D = Diffuse(V, g); m = model(); G = dict(zip(m.gn, m.groups_at(V).T)); x, y, z = V.T; ay = np.abs(y); n = len(V); w = np.zeros((n, len(J)))
    # ---- trunk, neck and tail
    q = np.array([(.0, 1.76)] + SPX + NKX + [(2.77, 2.395), (2.95, 2.36)]); t = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; tt = np.linspace(0, t[-1], 700); C = CubicSpline(t, q)(tt)
    d2 = (x[:, None] - C[None, :, 0]) ** 2 + (z[:, None] - C[None, :, 1]) ** 2; e = np.exp(-(np.sqrt(d2) - np.sqrt(d2.min(1))[:, None]) / .03); s = (e * tt).sum(1) / e.sum(1)
    head = np.minimum(np.minimum(G['skull'], G['jaw']), G['cheek']); u, v = SK @ np.vstack([x, z, np.ones(n)])
    s = np.where(x < 1.35, np.minimum(s, x), s)
    nm = ['pelvis', 'spine1', 'spine2', 'spine3'] + [f'neck{i + 1}' for i in range(5)] + ['head']
    r = np.array([.34, .30, .28, .21, .20, .19, .16, .14, .085])
    a = chain(s, t[1:len(r) + 1], r)
    skull = S(.985, .915, u + .10 * np.clip(v, -.2, .2)) * (x > 2.4)
    a = a * (1 - skull)[:, None]; a[:, -1] += skull
    b = chain(-x, [-q_ for q_ in TAILX], np.r_[.36, .30, np.full(8, .27)])
    back = x < 0
    ax = np.zeros((n, len(J))); ax[:, [ix[k] for k in nm]] = a * ~back[:, None]
    tn = ['pelvis'] + [f'tail{i + 1}' for i in range(len(TAILX))]; ax[:, [ix[k] for k in tn]] += b * back[:, None]
    ax = np.clip(D(ax, np.where(u < .98, .008, .035)), 0, 1)
    # ---- how far each point turns with the thigh bone (0..1)
    limb = np.minimum.reduce([G[k] for k in ('leg', 'toe1', 'toe2', 'toe3', 'toe4')]); foot = z < .9
    hind = S(.22, -.10, x)                                                              # back of the thigh: outer and inner skin must move together, or the outer edge arches off a pocket
    turn = S(2.12, 1.22, z) * S(np.interp(x, [.3, .6], [.22, .34]), .02, limb) * S(-1.0, -.12 + .34 * hind, x + .15 * (1.5 - z)) * S(-.10 * hind, .17, ay) * S(1.08, .58, x)
    sure = S(1.26, 1.02, z) * S(.05, .01, limb) * S(.07, .14, ay) * (x < .9)          # knee and below: all leg
    turn = np.maximum(turn * (x < 1.0), sure)
    turn = np.clip(D(turn, np.interp(z, [.85, 1.05, 1.35], [.015, .035, .085])), 0, 1); turn = turn + (1 - turn) * S(1.12, .92, z) * (limb < .03) * (x < .9)
    lk = np.zeros((n, len(J)))
    # ---- knee, ankle, toes
    dx, dz = x - .44, z - 1.10; hw = .115 + .30 * np.clip(-dx, 0, .5); kn = S(1, -1, (dx * .10 + dz * .995) / hw)
    an = S(1, -1, ((x + .03) * .20 + (z - .52) * .98) / .115); hallux = G['toe1'] < .012
    ba = S(.055, -.045, (z - .10) * .95 - (x - .10) * .30); ba = np.where(hallux & (x < .035), 0, ba)
    gate = S(.40, .90, turn); kn, an, ba = (D(k_ * gate, sg) for k_, sg in ((kn, .040), (an, .020), (ba, .010))); kn, an, ba = (np.clip(k_, 0, 1) for k_ in (kn, an, ba))
    T = hat(turn, 3); Kn, An = hat(kn, 2), hat(an, 2)
    for sd, sg in (('L', 1), ('R', -1)):
        # the two legs share the skin between them
        on = np.where(z > 1.0, S(-.075, .075, y * sg), y * sg > 0)[:, None]; I = lambda *k_: [ix[c + sd] for c in k_]
        lk[:, I('hipA', 'hipB')] += T[:, 1:3] * on
        th = T[:, 3:4] * on; lk[:, I('thigh', 'kneeH')] += th * Kn[:, :2]
        sh = th * Kn[:, 2:]; lk[:, I('shin', 'ankleH')] += sh * An[:, :2]
        ft = sh * An[:, 2:]; lk[:, I('foot')] += ft * (1 - ba)[:, None]; to = ft * ba[:, None]
        rest = np.ones((n, 1)); near = np.argmin([G['toe2'], G['toe3'], G['toe4']], 0)
        for k_, (y0, ang, L) in enumerate(TOE.values()):
            r_ = np.radians(ang); l = ((x - .105) * np.cos(r_) + (ay - y0) * np.sin(r_)) / L; own = (near == k_)
            p1, p2 = S(.10, .46, l) * own, S(.46, .78, l) * own; c_ = I(f'toe{k_ + 2}a', f'toe{k_ + 2}b')
            lk[:, c_[0]] += (to[:, 0] * (p1 - p2)); lk[:, c_[1]] += to[:, 0] * p2; rest = rest - p1[:, None]
        lk[:, I('toes')] += to * rest
    w = ax * T[:, :1] + lk
    # ---- arms
    ad = np.minimum.reduce([G[k] for k in ('arm', 'fin1', 'fin2', 'fin3')]); fr = x > .95
    am = S(.10, -.02, ad) * S(1.86, 1.42, z) * S(.12, .24, ay) * fr; am = np.where(fr & (z < 1.12) & (ad < .02), 1, am); am = np.clip(D(am, np.where(z < 1.12, .01, .045)), 0, 1)
    el = np.clip(D(S(1, -1, ((x - 1.335) * -.35 + (z - 1.31) * .94) / .085) * am, .018), 0, 1); wr = np.clip(D(S(.05, -.05, z - 1.02 - .35 * (x - 1.475)) * am, .010), 0, 1); El = hat(el, 2)
    w *= (1 - am)[:, None]
    for sd, sg in (('L', 1), ('R', -1)):
        on = am * (y * sg > 0); w[:, ix['arm' + sd]] += on * El[:, 0]; w[:, ix['elbowH' + sd]] += on * El[:, 1]; w[:, ix['fore' + sd]] += on * El[:, 2] * (1 - wr); h = on * El[:, 2] * wr
        near = np.argmin([G['fin1'], G['fin2'], G['fin3']], 0)
        for k_, zp in enumerate((.955, .885, .895)):
            fi = S(.035, -.045, z - zp) * (near == k_); w[:, ix[f'fin{k_ + 1}{sd}']] += h * fi; h = h * (1 - fi)
        w[:, ix['hand' + sd]] += h
    # ---- jaw: rigid along the tooth rows, a web of skin at the mouth corner, fading into the throat
    s_, h_ = jaw_rot(GAPE) @ np.vstack([u, v, np.ones(n)]); jaw = np.where(G['jaw'] < G['skull'], 1., 0.) * S(-.09, .14, s_) * S(.055, -.02, h_)
    jaw = np.clip(D(jaw * (x > 2.5), np.interp(s_, [.05, .30], [.034, .004])), 0, 1); w *= (1 - jaw)[:, None]; w[:, ix['jaw']] += jaw
    # ---- soft parts ride on their parent and only add a little of their own
    def soft(name, par, k_): k_ = np.clip(D(k_, .05), 0, 1); got = sum(w[:, ix[p]] for p in par); mv = k_ * got; [w.__setitem__((slice(None), ix[p]), w[:, ix[p]] * (1 - k_)) for p in par]; w[:, ix[name]] += mv
    soft('ribs', ['spine2', 'spine3'], .85 * S(.55, 1.0, x) * S(1.85, 1.45, x) * S(2.15, 1.75, z))
    soft('belly', ['pelvis', 'spine1', 'spine2'], .8 * S(.05, .45, x) * S(1.25, .85, x) * S(1.55, 1.15, z))
    soft('throat', ['neck4', 'neck5', 'head', 'jaw'], .8 * S(2.40, 2.56, x) * S(2.88, 2.72, x) * S(2.34, 2.24, z - .05 * (x - 2.6)))
    W[sk] = w[inv]
    # ---- teeth, claws, eyes, tongue: each piece stays rigid
    pt = np.where(~sk)[0]; f = np.searchsorted(pt, F[(M[F] == 2).all(1)]); Q = P[pt]; key = np.round(Q / 2e-5).astype(np.int64); _, fi, iv = np.unique(key, axis=0, return_index=True, return_inverse=True); f = iv.ravel()[f]
    nc, lab = connected_components(coo_matrix((np.ones(len(f) * 3), (f.ravel(), np.roll(f, 1, 1).ravel())), (len(fi),) * 2), False); lab = lab[iv.ravel()]; cnt = {}
    eye = m.eye; tv = teeth(GAPE)[0].reshape(-1, 108, 3); gum = np.array(GUMS); mid = tv.mean(1); half = len(tv) // 2
    low = np.arange(half) >= np.argmax(np.diff(gum[:, 0], prepend=gum[0, 0]) > .3); low = np.r_[low, low]     # uppers are listed first, then lowers from the front again
    for c in range(nc):
        i = np.where(lab == c)[0]; q_ = Q[i]; ce = q_.mean(0); sd = 'L' if ce[1] > 0 else 'R'; fd = np.abs(q_) * [0, 1, 0] + q_ * [1, 0, 1]
        if ce[0] > 2.4:
            if np.linalg.norm(fd - eye, axis=1).max() < ER * 1.3: k_ = 'eye' + sd
            elif len(i) > 60: k_ = 'jaw'                                     # tongue
            else: k_ = 'jaw' if low[np.argmin(np.linalg.norm(mid - ce, axis=1))] else 'head'
        elif ce[2] < .4 and ce[0] < .9:
            if ce[0] < .06: k_ = 'foot' + sd
            else: a_ = np.degrees(np.arctan2(abs(ce[1]) - .27, ce[0] - .105)); k_ = 'toe%db' % (2 if a_ < -8 else 3 if a_ < 13 else 4) + sd
        else: k_ = 'fin%d' % (1 + int(np.argmin([np.linalg.norm(fd - r_, axis=1).min() for r_ in ((1.622, .304, .800), (1.522, .290, .675), (1.452, .298, .722))]))) + sd
        W[pt[i]] = 0; W[pt[i], ix[k_]] = 1; cnt[k_] = cnt.get(k_, 0) + 1
    print('pieces', cnt); return J, W


def top4(W):
    W = np.where(W < .004, 0, W); o = np.argsort(-W, 1, kind='stable')[:, :4]; w = np.take_along_axis(W, o, 1); lost = 1 - w.sum(1) / W.sum(1); w /= w.sum(1)[:, None]
    q = np.floor(w * 255 + .5).astype(int); q[:, 0] += 255 - q.sum(1); o = np.where(q > 0, o, 0); print('dropped by the 4-joint limit: worst %.3f, over 5%%: %d points' % (lost.max(), (lost > .05).sum()))
    return o.astype('u1'), q.astype('u1')


def gl(p): return [round(float(p[0]), 6), round(float(p[2]), 6), round(float(-p[1]), 6)]


def eyelids(P, M, UV, J):
    """A slice of a ball just outside each eye, tucked up under the brow. Its joint swings it down for a blink. Coloured from the skin above the eye."""
    f = np.array([np.cos(np.radians(17)), 0, -np.sin(np.radians(17))]); up = np.array([-f[2], 0, f[0]]); R = ER * 1.075; na, ne = 11, 8
    eye = np.array([j[2] for j in J if j[0] == 'eyeL'][0]); hd = np.where(M == 1)[0]; near = hd[np.argmin(np.linalg.norm(P[hd] - (eye + up * ER * 1.75 + [0, .004, 0]), axis=1))]
    a, e = np.meshgrid(np.radians(np.linspace(-68, 68, na)), np.radians(np.linspace(46, 128, ne))); n = np.cos(a)[..., None] * (np.cos(e)[..., None] * [0, 1, 0] + np.sin(e)[..., None] * up) + np.sin(a)[..., None] * f
    n = n.reshape(-1, 3); uv = UV[near] + np.stack([a / 68, (e - e.mean()) / 40], -1).reshape(-1, 2) * .25; i = np.array([[q * na + c, q * na + c + 1, (q + 1) * na + c, (q + 1) * na + c + 1] for q in range(ne - 1) for c in range(na - 1)]); F = np.vstack([i[:, [0, 1, 2]], i[:, [1, 3, 2]]])
    if (np.cross(n[F[0, 1]] - n[F[0, 0]], n[F[0, 2]] - n[F[0, 0]]) @ n[F[0, 0]]) < 0: F = F[:, ::-1]
    m = np.array([1, -1, 1]); V = eye + n * R; return np.vstack([V, V * m]), np.vstack([n, n * m]), np.vstack([uv, uv]), np.vstack([F, F[:, ::-1] + len(V)]), len(V)


def write(src, dst, J, O, Q, M):
    j, B = read(src); pr = j['meshes'][0]['primitives']; out = bytearray(); views, accs = [], []; ix = {c[0]: i for i, c in enumerate(J)}
    def view(b, **k):
        while len(out) % 4: out.append(0)
        views.append(dict(buffer=0, byteOffset=len(out), byteLength=len(b), **k)); out.extend(b); return len(views) - 1
    def add(a, ct, ty, t=34962, **k): accs.append(dict(bufferView=view(a.tobytes(), **({'target': t} if t else {})), componentType=ct, count=len(a), type=ty, **k)); return len(accs) - 1
    P, _, _, _ = load(src); uv = np.vstack([acc(j, B, p['attributes']['TEXCOORD_0']) for p in pr]); lV, lN, lU, lF, half = eyelids(P, M, uv, J); fl = lambda v: (v[:, [0, 2, 1]] * [1, 1, -1]).astype('<f4')
    for k, p in enumerate(pr):
        a = [acc(j, B, p['attributes'][n]) for n in ('POSITION', 'NORMAL', 'TEXCOORD_0')]; f = acc(j, B, p['indices']); o, q = O[M == k], Q[M == k]
        if k == 1:
            n = len(a[0]); a = [np.vstack([a[0], fl(lV)]), np.vstack([a[1], fl(lN)]), np.vstack([a[2], lU.astype('<f4')])]; f = np.r_[f, (lF + n).ravel()].astype('<u2')
            lj = np.zeros((len(lV), 4), 'u1'); lj[:half, 0], lj[half:, 0] = ix['lidL'], ix['lidR']; lw = np.zeros_like(lj); lw[:, 0] = 255; o, q = np.vstack([o, lj]), np.vstack([q, lw])
        p['attributes'] = dict(POSITION=add(a[0], 5126, 'VEC3', min=a[0].min(0).tolist(), max=a[0].max(0).tolist()), NORMAL=add(a[1], 5126, 'VEC3'), TEXCOORD_0=add(a[2], 5126, 'VEC2'), JOINTS_0=add(o, 5121, 'VEC4'), WEIGHTS_0=add(q, 5121, 'VEC4', normalized=True)); p['indices'] = add(f, 5123, 'SCALAR', 34963)
    pics = []
    for im in j['images']: v = j['bufferViews'][im['bufferView']]; b = B[v['byteOffset']:v['byteOffset'] + v['byteLength']]; pics.append(b); im['bufferView'] = view(b)
    pos = {c[0]: np.array(c[2]) for c in J}; o = len(j['nodes'])
    for name, par, q in J: j['nodes'].append(dict(name=name, translation=gl(np.array(q) - (pos[par] if par else 0))))
    for name, par, q in J:
        if par: j['nodes'][o + ix[par]].setdefault('children', []).append(o + ix[name])
    ib = np.tile(np.eye(4, dtype='<f4'), (len(J), 1, 1)); ib[:, 3, :3] = [[-c for c in gl(q)] for _, _, q in J]
    j['skins'] = [dict(name='Baryonyx', joints=[o + i for i in range(len(J))], inverseBindMatrices=add(ib.astype('<f4'), 5126, 'MAT4', None), skeleton=o)]
    j['nodes'][0]['skin'] = 0; j['scenes'][0]['nodes'] = [0, o]; j['bufferViews'], j['accessors'] = views, accs
    while len(out) % 4: out.append(0)
    j['buffers'][0]['byteLength'] = len(out); t = json.dumps(j, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4)
    open(dst, 'wb').write(b'glTF' + struct.pack('<II', 2, 28 + len(t) + len(out)) + struct.pack('<I', len(t)) + b'JSON' + t + struct.pack('<I', len(out)) + b'BIN\0' + bytes(out))
    # nothing approved may change: same points, normals, texture layout, faces and picture bytes as the source
    j0, B0 = read(src); j2, B2 = read(dst)
    for p0, p2 in zip(j0['meshes'][0]['primitives'], j2['meshes'][0]['primitives']):
        for q0, q2 in [(p0['attributes'][n], p2['attributes'][n]) for n in p0['attributes']] + [(p0['indices'], p2['indices'])]: x, y = acc(j0, B0, q0), acc(j2, B2, q2); assert (x == y[:len(x)]).all(), 'model changed'
    for im, b in zip(j2['images'], pics): v = j2['bufferViews'][im['bufferView']]; assert B2[v['byteOffset']:v['byteOffset'] + v['byteLength']] == b, 'picture changed'
    json.dump([dict(name=n, parent=ix[p] if p else -1, pos=gl(q)) for n, p, q in J], open(dst[:-4] + '-joints.json', 'w'))     # for the walk test
    print('joints', len(J), 'size', round((28 + len(t) + len(out)) / 1e6, 2), 'MB; shape and pictures identical, plus', len(lF), 'eyelid triangles')


if __name__ == '__main__':
    P, N, F, M = load(sys.argv[1]); J, W = weights(P, F, M); O, Q = top4(W); write(sys.argv[1], sys.argv[2], J, O, Q, M)
