"""Helper steps for the game version, run by game.sh.
python game_parts.py parts DIR HIGHDIR   low teeth, claws, eyes, tongue with shared texture strips
python game_parts.py labels DIR          which texture chart each low-mesh face belongs to
python game_parts.py pose IN.npy OUT.npy pose plain points like the review pose"""
import sys, numpy as np
import head, body
from head import *
from sculpt import GAPE, skull_uv
from build import model
from skin import smoothstep as S
from sdf import normals


def cone_uv(n, k, box):
    u = np.tile(np.arange(n) / n, k); v = np.repeat(np.arange(k) / (k - 1), n)
    u = 1 - np.abs(2 * u - 1)                                     # fold round the back so there is no seam
    return np.c_[box[0] + (box[2] - box[0]) * (.05 + .9 * u), box[1] + (box[3] - box[1]) * (.04 + .92 * v)]


def parts(D, H):
    from PIL import Image
    import paint
    m = model(); out = {}
    c0 = head.cone; head.cone = lambda a, b, c, r, n=12, k=9: c0(a, b, c, r, 5, 4)
    V, F = head.teeth(GAPE); head.cone = c0
    out['teeth'] = V, F, np.tile(cone_uv(5, 4, (0, .5, .25, 1)), (len(V) // 20, 1))
    cl = body.claw
    P = [cl(*c, n=8, k=9) for c in m.claws]
    V, F = head.join(P); V[:, 2] = np.maximum(V[:, 2] - .010 * (V[:, 0] < .9), .001)
    uv = np.tile(cone_uv(8, 9, (.25, .5, .5, 1)), (len(P), 1))
    out['claw'] = np.vstack([V, V * [1, -1, 1]]), np.vstack([F, F[:, ::-1] + len(V)]), np.vstack([uv, uv])
    # eyes: front hemisphere, planar map
    d = np.load(f'{H}/eye.npz'); Vh = d['V'].astype(float); n = len(Vh) // 2
    k_, n_ = 9, 16; ph = np.linspace(.0, np.pi * .62, k_); th = np.arange(n_) / n_ * 2 * np.pi
    q = np.stack([np.sin(ph)[:, None] * np.cos(th), np.repeat(np.cos(ph)[:, None], n_, 1), np.sin(ph)[:, None] * np.sin(th)], -1).reshape(-1, 3)
    b = np.clip((q[:, 1] - .80) / .20, 0, 1); V = q * (1 + .05 * b[:, None]) * ER + m.eye
    i = np.arange((k_ - 1) * n_); j = (i // n_) * n_ + (i + 1) % n_; F = np.vstack([np.c_[i, i + n_, j], np.c_[j, i + n_, j + n_]])[:, ::-1]
    uv = np.c_[.5 + .25 + q[:, 0] * .235, .75 + q[:, 2] * .235]
    out['eye'] = np.vstack([V, V * [1, -1, 1]]), np.vstack([F, F[:, ::-1] + len(V)]), np.vstack([uv, uv])
    # tongue: simplified by vertex clustering of the high one
    d = np.load(f'{H}/tongue.npz'); V, F = d['V'].astype(float), d['F']
    key = np.round(V / [.030, .012, .010]).astype(int); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    C = np.stack([np.bincount(inv, V[:, i]) / np.bincount(inv) for i in range(3)], 1); G = inv[F]; G = G[(G[:, 0] != G[:, 1]) & (G[:, 1] != G[:, 2]) & (G[:, 0] != G[:, 2])]
    G = np.unique(np.sort(G, 1), axis=0) if False else G[np.unique(np.sort(G, 1), axis=0, return_index=True)[1]]
    lo, hi = C.min(0), C.max(0); out['tongue'] = C, G, np.c_[(C[:, 0] - lo[0]) / (hi[0] - lo[0]) * .48 + .01, (C[:, 1] - lo[1]) / (hi[1] - lo[1]) * .2 + .01]
    Vs, Fs, Us, o = [], [], [], 0
    for V, F, U in out.values(): Vs.append(V); Fs.append(F + o); Us.append(U); o += len(V)
    np.savez(f'{D}/parts.npz', V=np.vstack(Vs).astype('f4'), F=np.vstack(Fs).astype('i4'), U=np.vstack(Us).astype('f4'))
    print({k: len(v[1]) for k, v in out.items()})
    # texture 512: strips sampled from the paint rules
    Z = 512; yy, xx = np.mgrid[0:Z, 0:Z]; U = (xx + .5) / Z; Vv = 1 - (yy + .5) / Z
    img = np.zeros((Z, Z, 3)); rough = np.full((Z, Z), .4)
    P_ = np.stack([U * .5, Vv * .5, 0 * U], -1).reshape(-1, 3); nz = noise_ = paint.noise(P_, .012, 5, 2).reshape(Z, Z)
    def fill(mask, C, r): img[mask] = C[mask.ravel()]; rough[mask] = r
    t = np.clip((Vv - .5) / .5, 0, 1).ravel(); one = np.ones((Z * Z, 1)); PAL = paint.PAL
    fill((U < .25) & (Vv > .5), paint.mix(PAL['root'] * one, PAL['tooth'], S(.18, .55, t + .1 * nz.ravel())), .28)
    fill((U >= .25) & (U < .5) & (Vv > .5), paint.mix(PAL['horn'] * one, PAL['horntip'], np.clip(.95 * S(.62, 1, t) + .22 * S(.1, .5, nz.ravel()), 0, 1)), .38)
    from scipy.spatial import cKDTree
    q = np.stack([(U - .75) / .235, 0 * U, (Vv - .75) / .235], -1).reshape(-1, 3); q[:, 1] = np.sqrt(np.clip(1 - q[:, 0] ** 2 - q[:, 2] ** 2, 0, 1))
    he = Vh[n:] if Vh[n:, 1].mean() > 0 else Vh[:n]; Ce = d_ = np.load(f'{H}/eye.npz')['C'][:n]
    r = he - m.eye; r /= np.linalg.norm(r, axis=1)[:, None]; dd, i = cKDTree(r).query(q, k=3); w = 1 / (dd + 1e-4); C = (Ce[i][..., :3] * w[..., None]).sum(1) / w.sum(1)[:, None]
    fill((U >= .5) & (Vv > .5), C, .10); fill(Vv <= .5, PAL['tongue'] * (1 + .3 * nz.ravel())[:, None], .26)
    Image.fromarray((np.clip(img, 0, 1) ** (1 / 2.2) * 255).astype('u1')).save(f'{D}/parts_col.png')
    o = np.zeros((Z, Z, 3)); o[..., 0] = 1; o[..., 1] = rough; Image.fromarray((o * 255).astype('u1')).save(f'{D}/parts_orm.png')


def labels(D):
    d = np.load(f'{D}/low.npz'); V, F = d['V'].astype(float), d['F']; m = model()
    P = V[F].mean(1); n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); n /= np.linalg.norm(n, axis=1)[:, None] + 1e-20
    sg = P[:, 1] >= 0; A = P * [1, 0, 1] + np.abs(P) * [0, 1, 0]; NA = n * np.where(sg[:, None], 1, [[1, -1, 1]])
    G = dict(zip(m.gn, m.groups_at(P).T)); x, y, z = A.T; u, v = skull_uv(A)
    ln = mouth_lining(A, NA, GAPE) > .5; isj = G['jaw'] < G['skull']
    L = np.zeros(len(F), int)                                              # 0 trunk
    L[HIP - x > 4.95] = 14                                                 # tail end
    leg = np.minimum.reduce([G[k] for k in ('leg', 'toe1', 'toe2', 'toe3', 'toe4')]) < .02
    lm = leg & (z < 1.18) & (x < .9); yc = np.interp(z, [.1, .5, 1.2], [.27, .268, .262])
    L[lm] = np.where(y[lm] > yc[lm], 1, 2)
    foot = lm & (z < .24); L[foot] = np.where(NA[foot, 2] > -.25, 3, 4)
    arm = np.minimum.reduce([G[k] for k in ('arm', 'fin1', 'fin2', 'fin3')]) < .015; am = arm & (z < 1.40) & (x > .9)
    ya = np.interp(z, [.68, .80, .92, 1.03, 1.2, 1.4], [.275, .283, .298, .303, .317, .312]); L[am] = np.where(y[am] > ya[am], 5, 6)
    hd = (u < 1000) & (HIP - x < 1.15)
    L[hd] = np.where(ln[hd], np.where(isj[hd], 11, 12), np.where(isj[hd] & (u[hd] < 800), 9, 8))
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    lab = L * 2 + sg
    e = np.sort(np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1).astype(np.int64); f = np.tile(np.arange(len(F)), 3); k = e[:, 0] * len(V) + e[:, 1]
    o = np.argsort(k, kind='stable'); same = k[o][1:] == k[o][:-1]; a, b = f[o][:-1][same], f[o][1:][same]
    N = np.full((len(F), 3), -1); c = np.zeros(len(F), int)
    for p, q in zip(np.r_[a, b], np.r_[b, a]):
        if c[p] < 3: N[p, c[p]] = q; c[p] += 1
    for _ in range(12):                                                     # tidy ragged borders
        l3 = np.where(N >= 0, lab[N], -1); maj = np.where((l3[:, 0] == l3[:, 1]) | (l3[:, 0] == l3[:, 2]), l3[:, 0], np.where(l3[:, 1] == l3[:, 2], l3[:, 1], lab)); lab = np.where(maj >= 0, maj, lab)
    for _ in range(40):                                                     # dissolve islands too small to be worth a chart
        s = lab[a] == lab[b]; nc, cc = connected_components(coo_matrix((np.ones(s.sum()), (a[s], b[s])), (len(F),) * 2), False); sz = np.bincount(cc)
        small = sz[cc] < 60
        if not small.any(): break
        t = small[a] & ~small[b]; t2 = small[b] & ~small[a]
        if not (t.any() or t2.any()): break
        lab[a[t]] = lab[b[t]]; lab[b[t2]] = lab[a[t2]]
    np.savez(f'{D}/labels.npz', lab=lab, chart=cc, head=np.isin(lab // 2, (8, 9, 11, 12)))
    print('charts', nc, [(int(l) // 2, int(l) % 2, int((lab == l).sum())) for l in np.unique(lab)])
    print('raw', np.bincount(L))


def pose_pts(a, b):
    from pose import pose
    P = np.load(a).astype(float); m = model(head=True); G = dict(zip(m.gn, m.groups_at(P).T))
    limb = np.minimum.reduce([G[k] for k in ('leg', 'toe1', 'toe2', 'toe3', 'toe4')]); arm = np.minimum.reduce([G[k] for k in ('arm', 'fin1', 'fin2', 'fin3')])
    far = P[:, 0] > .9                                                      # claws stick out past the flesh, so take them by position
    wl = np.maximum(S(.24, -.02, limb) * S(-.85, -.30, P[:, 0]), (P[:, 2] < .3) * 1.) * ~far
    wa = np.maximum(S(.05, -.01, arm), (P[:, 2] < 1.0) * 1.) * far
    np.save(b, pose(P, wl, wa).astype('f4'))


if __name__ == '__main__':
    {'parts': parts, 'labels': labels, 'pose': pose_pts}[sys.argv[1]](*sys.argv[2:])
