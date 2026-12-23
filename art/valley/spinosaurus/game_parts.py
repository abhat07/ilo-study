"""Helper steps for the game version, run by game.sh.
python game_parts.py parts DIR HIGHDIR   low teeth, claws, eyes, tongue with shared texture strips
python game_parts.py labels DIR          which texture chart each low-mesh face belongs to
python game_parts.py pose IN.npy OUT.npy pose plain points like the review pose"""
import sys, numpy as np
import head, body
from head import *
from sculpt import GAPE, skull_uv
from build import model
from body import SP, unleg, unarm
from skin import smoothstep as S
from sdf import normals
from charts import cone_uv, tidy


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
    # tongue: plain rings
    C, G = head.tongue(GAPE, low=True)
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
    G = dict(zip(m.gn, m.groups_at(P).T)); x, y, z = A.T; u, v = skull_uv(A); xb, zb = unleg(x, z); xa, za = unarm(x, z); d = HIP - x
    ln = mouth_lining(A, NA, GAPE) > .5; isj = G['jaw'] < G['skull']
    L = np.zeros(len(F), int)                                              # 0 trunk
    L[d > 4.95] = 14                                                       # tail end
    L[(d < 4.95) & (z > np.interp(d, SP[:, 0], SP[:, 1]) + .035) & (G['sail'] < .02)] = 15      # sail
    leg = np.minimum.reduce([G[k] for k in ('leg', 'toe1', 'toe2', 'toe3', 'toe4')]) < .02
    lm = leg & (zb < 1.18) & (x < .9); yc = .86 * np.interp(zb, [.1, .5, 1.2], [.27, .268, .262])
    L[lm] = np.where(y[lm] > yc[lm], 1, 2)
    foot = lm & (zb < .24); L[foot] = np.where(NA[foot, 2] > -.25, 3, 4)
    arm = np.minimum.reduce([G[k] for k in ('arm', 'fin1', 'fin2', 'fin3')]) < .015; am = arm & (za < 1.40) & (x > .9)
    ya = .014 + .98 * np.interp(za, [.68, .80, .92, 1.03, 1.2, 1.4], [.275, .283, .298, .303, .317, .312]); L[am] = np.where(y[am] > ya[am], 5, 6)
    hd = (u < 1000) & (HIP - x < 1.15)
    L[hd] = np.where(ln[hd], np.where(isj[hd], 11, 12), np.where(isj[hd] & (u[hd] < 800), 9, 8))
    lab, cc, nc = tidy(V, F, L * 2 + sg)
    np.savez(f'{D}/labels.npz', lab=lab, chart=cc, head=np.isin(lab // 2, (8, 9, 11, 12)), shelf=[(8, 1.25), (9, 1.0)])   # shelf: texture size of each head chart
    print('charts', nc, [(int(l) // 2, int(l) % 2, int((lab == l).sum())) for l in np.unique(lab)])
    print('raw', np.bincount(L))


def pose_pts(a, b):
    from pose import pose
    P = np.load(a).astype(float); m = model(head=True); G = dict(zip(m.gn, m.groups_at(P).T))
    limb = np.minimum.reduce([G[k] for k in ('leg', 'toe1', 'toe2', 'toe3', 'toe4')]); arm = np.minimum.reduce([G[k] for k in ('arm', 'fin1', 'fin2', 'fin3')])
    far = P[:, 0] > .9                                                      # claws stick out past the flesh, so take them by position
    wl = np.maximum(S(.24, -.02, limb) * S(-.70, -.25, P[:, 0]), (P[:, 2] < .3) * 1.) * ~far
    wa = np.maximum(S(.05, -.01, arm), (P[:, 2] < .85) * 1.) * far
    np.save(b, pose(P, wl, wa).astype('f4'))


if __name__ == '__main__':
    {'parts': parts, 'labels': labels, 'pose': pose_pts}[sys.argv[1]](*sys.argv[2:])
