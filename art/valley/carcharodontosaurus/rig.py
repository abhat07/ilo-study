"""Add a skeleton and skin weights to the finished game file. Shape, normals, texture layout and pictures are copied through byte for byte.
Weights are worked out at the size it was sculpted (1/1.4 of life), then points and joints are enlarged together, once, and everything after this file is life size.
python rig.py IN.glb OUT.glb        Joints have no rest rotation. Tables are in model space: x forward, y left, z up."""
import os, sys, tempfile, numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.interpolate import CubicSpline
import rigging
from skin import smoothstep as S
from rigging import Diffuse, chain, hat, load, top4, write
from sculpt import NECK
from head import HIP, HINGE, SK, jaw_rot, sk2w, ER, teeth, GUMS
from build import model
from body import ELB, JL, LIFE, SHOL, SP, TOES, TOEX, WRI, arm, leg, unarm, unleg
from shrink import shrink
from sculpt import GAPE

HNG = sk2w([HINGE[0], 0, HINGE[1]])[0]
TAILX = [-.44, -.84, -1.26, -1.70, -2.14, -2.58, -3.02, -3.46, -3.90, -4.34]
_tz = lambda x: float(np.interp(HIP - x, SP[:, 0], SP[:, 1] * .55 + SP[:, 2] * .45))
SPX = [(.66, 2.30), (1.22, 2.28), (1.70, 2.24)]
NKX = [(1.94, 2.20), (2.18, 2.27), (2.40, 2.34), (2.58, 2.375), (2.72, 2.38)]
HEAD = (2.87, 2.37)


def joints():
    J = [('pelvis', None, (0, 0, 2.24))]; add = lambda n, p, q: J.append((n, p, tuple(float(v) for v in q)))
    p = 'pelvis'
    for i, (x, z) in enumerate(SPX): add(f'spine{i + 1}', p, (x, 0, z)); p = f'spine{i + 1}'
    add('ribs', 'spine2', (1.45, 0, 2.00)); add('belly', 'spine1', (.85, 0, 1.72))
    for i, (x, z) in enumerate(NKX): add(f'neck{i + 1}', p, (x, 0, z)); p = f'neck{i + 1}'
    add('head', p, (HEAD[0], 0, HEAD[1])); add('jaw', 'head', (HNG[0], 0, HNG[2])); add('throat', 'neck5', (2.72, 0, 2.15))
    p = 'pelvis'
    for i, x in enumerate(TAILX): add(f'tail{i + 1}', p, (x, 0, _tz(x))); p = f'tail{i + 1}'
    eye = model().eye
    for s, sg in (('L', 1), ('R', -1)):
        a = lambda n, par, q: add(n + s, par if par in ('pelvis', 'spine3', 'head') else par + s, (q[0], q[1] * sg, q[2]))
        a('eye', 'head', eye); a('lid', 'head', eye)
        H = (0, .175, JL['hip'][1]); a('hipA', 'pelvis', H); a('hipB', 'pelvis', H); a('thigh', 'pelvis', H)
        K = (JL['knee'][0], .255, JL['knee'][1]); a('kneeH', 'thigh', K); a('shin', 'thigh', K)
        A = (JL['ankle'][0], .275, JL['ankle'][1]); a('ankleH', 'shin', A); a('foot', 'shin', A)
        a('toes', 'foot', (JL['ball'][0], .283, JL['ball'][1]))
        for k, (y0, ang, L, *_) in ((int(n[3]), v) for n, v in TOES.items()):
            r = np.radians(ang); at = lambda t: (TOEX + np.cos(r) * L * t, y0 + np.sin(r) * L * t, .040)
            a(f'toe{k}a', 'toes', at(.30)); a(f'toe{k}b', f'toe{k}a', at(.62))
        a('arm', 'spine3', SHOL); E = arm(ELB, True)
        a('elbowH', 'arm', E); a('fore', 'arm', E); a('hand', 'fore', arm(WRI, True))
        a('fin1', 'hand', arm((1.545, .322, .955), True)); a('fin2', 'hand', arm((1.540, .322, .885), True)); a('fin3', 'hand', arm((1.490, .322, .895), True))
    return J


def weights(P, F, M):
    J = joints(); ix = {n: i for i, (n, _, _) in enumerate(J)}; W = np.zeros((len(P), len(J)))
    # one point per place, so the two sides of a texture seam always agree
    sk = M < 2; key = np.round(P[sk] / 2e-5).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    V = P[sk][first]; f = F[(M[F] < 2).all(1)]; g = inv[np.searchsorted(np.where(sk)[0], f)]; g = g[(g[:, 0] != g[:, 1]) & (g[:, 1] != g[:, 2]) & (g[:, 0] != g[:, 2])]
    D = Diffuse(V, g); m = model(); G = dict(zip(m.gn, m.groups_at(V).T)); x, y, z = V.T; ay = np.abs(y); xb, zb = unleg(x, z); xa, za = unarm(x, z); core = np.interp(HIP - x, SP[:, 0], SP[:, 1]); n = len(V); w = np.zeros((n, len(J)))
    # xb, zb and xa, za: the leg and arm rules below are written in the Baryonyx's coordinates
    # ---- trunk, neck and tail
    q = np.array([(.0, 2.24)] + SPX + NKX + [HEAD, (3.06, 2.33)]); t = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; tt = np.linspace(0, t[-1], 700); C = CubicSpline(t, q)(tt)
    d2 = (x[:, None] - C[None, :, 0]) ** 2 + (np.minimum(z, core)[:, None] - C[None, :, 1]) ** 2; e = np.exp(-(np.sqrt(d2) - np.sqrt(d2.min(1))[:, None]) / .03); s = (e * tt).sum(1) / e.sum(1)
    head = np.minimum(np.minimum(G['skull'], G['jaw']), G['cheek']); u, v = SK @ np.vstack([x, z, np.ones(n)])
    s = np.where(x < 1.35, np.minimum(s, x), s)
    nm = ['pelvis', 'spine1', 'spine2', 'spine3'] + [f'neck{i + 1}' for i in range(5)] + ['head']
    r = np.array([.34, .30, .28, .21, .20, .19, .16, .14, .085])
    a = chain(s, t[1:len(r) + 1], r)
    skull = S(1.080, .985, u + .10 * np.clip(v, -.2, .2)) * (x > 2.6)
    a = a * (1 - skull)[:, None]; a[:, -1] += skull
    b = chain(-x, [-q_ for q_ in TAILX], np.r_[.34, .27, np.full(8, .24)])
    back = x < 0
    ax = np.zeros((n, len(J))); ax[:, [ix[k] for k in nm]] = a * ~back[:, None]
    tn = ['pelvis'] + [f'tail{i + 1}' for i in range(len(TAILX))]; ax[:, [ix[k] for k in tn]] += b * back[:, None]
    ax = np.clip(D(ax, np.where(u < 1.02, .008, .035)), 0, 1)
    # ---- how far each point turns with the thigh bone (0..1)
    limb = np.minimum.reduce([G[k] for k in ('leg', 'toe1', 'toe2', 'toe3', 'toe4')]); foot = zb < .9
    hind = S(.22, -.10, xb)                                                              # back of the thigh: outer and inner skin must move together, or the outer edge arches off a pocket
    turn = S(2.10, 1.22, zb) * S(np.interp(xb, [.3, .6], [.18, .28]), .02, limb) * S(-1.0, -.12 + .34 * hind, xb + .15 * (1.5 - zb)) * S(-.10 * hind, .17, ay) * S(1.08, .58, xb)
    sure = S(1.10, .94, zb) * S(.05, .01, limb) * S(.05, .12, ay) * (x < .9)          # below the belly: all leg (the belly hangs level with the knee, so the blend above it is wide)
    turn = np.maximum(turn * (x < 1.0), sure)
    turn = np.clip(D(turn, np.interp(zb, [.85, 1.02, 1.30], [.013, .042, .125])), 0, 1); turn = turn + (1 - turn) * S(1.02, .88, zb) * (limb < .03) * (x < .9)
    lk = np.zeros((n, len(J)))
    # ---- knee, ankle, toes
    dx, dz = xb - .44, zb - 1.10; hw = .115 + .30 * np.clip(-dx, 0, .5); kn = S(1, -1, (dx * .10 + dz * .995) / hw)
    an = S(1, -1, ((xb + .03) * .20 + (zb - .52) * .98) / .115); hallux = G['toe1'] < .010
    ba = S(.055, -.045, (zb - .10) * .95 - (xb - .10) * .30); ba = np.where(hallux & (xb < .035), 0, ba)      # the first toe is carried clear of the ground, on the long foot
    gate = S(.40, .90, turn); kn, an, ba = (D(k_ * gate, sg) for k_, sg in ((kn, .040), (an, .020), (ba, .008))); kn, an, ba = (np.clip(k_, 0, 1) for k_ in (kn, an, ba))
    T = hat(turn, 3); Kn, An = hat(kn, 2), hat(an, 2)
    for sd, sg in (('L', 1), ('R', -1)):
        # the two legs share the skin between them
        on = np.where(zb > 1.0, S(-.060, .060, y * sg), y * sg > 0)[:, None]; I = lambda *k_: [ix[c + sd] for c in k_]
        lk[:, I('hipA', 'hipB')] += T[:, 1:3] * on
        th = T[:, 3:4] * on; lk[:, I('thigh', 'kneeH')] += th * Kn[:, :2]
        sh = th * Kn[:, 2:]; lk[:, I('shin', 'ankleH')] += sh * An[:, :2]
        ft = sh * An[:, 2:]; lk[:, I('foot')] += ft * (1 - ba)[:, None]; to = ft * ba[:, None]
        rest = np.ones((n, 1)); near = np.argmin([G['toe2'], G['toe3'], G['toe4']], 0)
        for k_, (y0, ang, L, *_) in enumerate(TOES.values()):
            r_ = np.radians(ang); l = ((x - TOEX) * np.cos(r_) + (ay - y0) * np.sin(r_)) / L; own = (near == k_) & ~hallux
            p1, p2 = S(.10, .46, l) * own, S(.46, .78, l) * own; c_ = I(f'toe{k_ + 2}a', f'toe{k_ + 2}b')
            lk[:, c_[0]] += (to[:, 0] * (p1 - p2)); lk[:, c_[1]] += to[:, 0] * p2; rest = rest - p1[:, None]
        lk[:, I('toes')] += to * rest
    w = ax * T[:, :1] + lk
    # ---- arms
    ad = np.minimum.reduce([G[k] for k in ('arm', 'fin1', 'fin2', 'fin3')]); fr = x > .95
    am = S(.10, -.02, ad) * S(1.86, 1.42, za) * S(.16, .28, ay) * fr; am = np.where(fr & (za < 1.12) & (ad < .02), 1, am); am = np.clip(D(am, np.where(za < 1.12, .01, .045)), 0, 1)
    el = np.clip(D(S(1, -1, ((xa - 1.335) * -.35 + (za - 1.31) * .94) / .085) * am, .018), 0, 1); wr = np.clip(D(S(.05, -.05, za - 1.02 - .35 * (xa - 1.475)) * am, .010), 0, 1); El = hat(el, 2)
    w *= (1 - am)[:, None]
    for sd, sg in (('L', 1), ('R', -1)):
        on = am * (y * sg > 0); w[:, ix['arm' + sd]] += on * El[:, 0]; w[:, ix['elbowH' + sd]] += on * El[:, 1]; w[:, ix['fore' + sd]] += on * El[:, 2] * (1 - wr); h = on * El[:, 2] * wr
        near = np.argmin([G['fin1'], G['fin2'], G['fin3']], 0)
        for k_, zp in enumerate((.955, .885, .895)):
            fi = S(.035, -.045, za - zp) * (near == k_); w[:, ix[f'fin{k_ + 1}{sd}']] += h * fi; h = h * (1 - fi)
        w[:, ix['hand' + sd]] += h
    # ---- jaw: rigid along the tooth rows, a web of skin at the mouth corner, fading into the throat
    s_, h_ = jaw_rot(GAPE) @ np.vstack([u, v, np.ones(n)]); jaw = np.where(G['jaw'] < G['skull'], 1., 0.) * S(-.09, .14, s_) * S(.075, .0, h_ - np.interp(s_, [.12, .36], [-.02, .06]))
    jaw = np.clip(D(jaw * (x > 2.55), np.interp(s_, [.05, .30], [.034, .004])), 0, 1); w *= (1 - jaw)[:, None]; w[:, ix['jaw']] += jaw
    # ---- soft parts ride on their parent and only add a little of their own
    def soft(name, par, k_): k_ = np.clip(D(k_, .05), 0, 1); got = sum(w[:, ix[p]] for p in par); mv = k_ * got; [w.__setitem__((slice(None), ix[p]), w[:, ix[p]] * (1 - k_)) for p in par]; w[:, ix[name]] += mv
    soft('ribs', ['spine2', 'spine3'], .85 * S(.65, 1.15, x) * S(2.0, 1.6, x) * S(2.30, 1.95, z - .15 * np.clip(x - 1.2, 0, 1)))
    soft('belly', ['pelvis', 'spine1', 'spine2'], .8 * S(.05, .45, x) * S(1.40, .95, x) * S(1.86, 1.56, z))
    soft('throat', ['neck4', 'neck5', 'head', 'jaw'], .8 * S(2.44, 2.62, x) * S(3.00, 2.84, x) * S(2.24, 2.12, z + .45 * np.clip(x - 2.76, 0, 1)))
    W[sk] = w[inv]
    # ---- teeth, claws, eyes, tongue: each piece stays rigid
    pt = np.where(~sk)[0]; f = np.searchsorted(pt, F[(M[F] == 2).all(1)]); Q = P[pt]; key = np.round(Q / 2e-5).astype(np.int64); _, fi, iv = np.unique(key, axis=0, return_index=True, return_inverse=True); f = iv.ravel()[f]
    nc, lab = connected_components(coo_matrix((np.ones(len(f) * 3), (f.ravel(), np.roll(f, 1, 1).ravel())), (len(fi),) * 2), False); lab = lab[iv.ravel()]; cnt = {}
    tips = [c[0] for c in m.claws[-3:]]; eye = m.eye; tv = teeth(GAPE)[0].reshape(-1, 108, 3); gum = np.array(GUMS); mid = tv.mean(1); half = len(tv) // 2
    low = np.arange(half) >= np.argmax(np.diff(gum[:, 0], prepend=gum[0, 0]) > .3); low = np.r_[low, low]     # uppers are listed first, then lowers from the front again
    for c in range(nc):
        i = np.where(lab == c)[0]; q_ = Q[i]; ce = q_.mean(0); sd = 'L' if ce[1] > 0 else 'R'; fd = np.abs(q_) * [0, 1, 0] + q_ * [1, 0, 1]
        if ce[0] > 2.6:
            if np.linalg.norm(fd - eye, axis=1).max() < ER * 1.3: k_ = 'eye' + sd
            elif len(i) > 60: k_ = 'jaw'                                     # tongue
            else: k_ = 'jaw' if low[np.argmin(np.linalg.norm(mid - ce, axis=1))] else 'head'
        elif ce[0] < .9:
            if ce[0] < .12: k_ = 'foot' + sd                                   # first toe
            else: a_ = np.degrees(np.arctan2(abs(ce[1]) - .283, ce[0] - TOEX)); k_ = 'toe%db' % (2 if a_ < -8 else 3 if a_ < 13 else 4) + sd
        else: k_ = 'fin%d' % (1 + int(np.argmin([np.linalg.norm(fd - r_, axis=1).min() for r_ in tips]))) + sd
        W[pt[i]] = 0; W[pt[i], ix[k_]] = 1; cnt[k_] = cnt.get(k_, 0) + 1
    print('pieces', cnt); return J, W


def dark_lids(P, M, UV, J, er, tilt, make=rigging.eyelids):
    """The skin right above this eye is the rust-coloured brow, so its lids are coloured from the dark skin below."""
    z = next(q[2] for n, _, q in J if n == 'eyeL'); return make(P, np.where((M == 1) & (P[:, 2] > z - er), 0, M), UV, J, er, tilt)


if __name__ == '__main__':
    rigging.eyelids = dark_lids
    P, N, F, M = load(sys.argv[1]); J, W = weights(P, F, M); O, Q = top4(W)
    with tempfile.TemporaryDirectory() as t: shrink(sys.argv[1], t + '/s.glb', LIFE); J = [(n, p, tuple(v * LIFE for v in q)) for n, p, q in J]; write(t + '/s.glb', sys.argv[2], J, O, Q, M, 'Carcharodontosaurus', ER * LIFE, 22)
    b = P[M < 2] * LIFE; print(f'life size: hip {J[0][2][2]:.2f} m, straight length {np.ptp(b[:, 0]):.2f} m, back top {b[:, 2].max():.2f} m')
