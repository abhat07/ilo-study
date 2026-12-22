"""Helper steps for the game version, run by game.sh.
python game_parts.py parts DIR HIGHDIR   light hooves, eyes, tongue with shared texture strips
python game_parts.py labels DIR          which texture chart each low-mesh face belongs to
python game_parts.py pose IN.npy OUT.npy pose plain points like the review stance"""
import sys, numpy as np
import head, body
from head import *
from build import model, GAPE
from skin import smoothstep as S
from charts import cone_uv, tidy
from sdf import normals


def parts(D, H):
    from PIL import Image
    from scipy.spatial import cKDTree
    import paint
    m = model(); out = {}
    P = [body.claw(*c, n=8, k=7) for c in m.claws]; V, F = body.join(P); V[:, 2] = np.maximum(V[:, 2] - .008, .001)
    uv = np.tile(cone_uv(8, 7, (.25, .5, .5, 1)), (len(P), 1)); out['claw'] = np.vstack([V, V * [1, -1, 1]]), np.vstack([F, F[:, ::-1] + len(V)]), np.vstack([uv, uv])
    # eyes: front hemisphere, planar map
    Vh = np.load(f'{H}/eye.npz')['V'].astype(float); n = len(Vh) // 2
    k_, n_ = 9, 16; ph = np.linspace(.0, np.pi * .62, k_); th = np.arange(n_) / n_ * 2 * np.pi
    q = np.stack([np.sin(ph)[:, None] * np.cos(th), np.repeat(np.cos(ph)[:, None], n_, 1), np.sin(ph)[:, None] * np.sin(th)], -1).reshape(-1, 3)
    b = np.clip((q[:, 1] - .80) / .20, 0, 1); V = q * (1 + .05 * b[:, None]) * ER + m.eye
    i = np.arange((k_ - 1) * n_); j = (i // n_) * n_ + (i + 1) % n_; F = np.vstack([np.c_[i, i + n_, j], np.c_[j, i + n_, j + n_]])[:, ::-1]
    uv = np.c_[.75 + q[:, 0] * .235, .75 + q[:, 2] * .235]; out['eye'] = np.vstack([V, V * [1, -1, 1]]), np.vstack([F, F[:, ::-1] + len(V)]), np.vstack([uv, uv])
    C, G = head.tongue(GAPE); lo, hi = C.min(0), C.max(0); out['tongue'] = C, G, np.c_[(C[:, 0] - lo[0]) / (hi[0] - lo[0]) * .48 + .01, (C[:, 1] - lo[1]) / (hi[1] - lo[1]) * .2 + .01]
    Vs, Fs, Us, o = [], [], [], 0
    for V, F, U in out.values(): Vs.append(V); Fs.append(F + o); Us.append(U); o += len(V)
    np.savez(f'{D}/parts.npz', V=np.vstack(Vs).astype('f4'), F=np.vstack(Fs).astype('i4'), U=np.vstack(Us).astype('f4')); print({k: len(v[1]) for k, v in out.items()})
    # texture 512: strips sampled from the paint rules
    Z = 512; yy, xx = np.mgrid[0:Z, 0:Z]; U = (xx + .5) / Z; Vv = 1 - (yy + .5) / Z; img = np.zeros((Z, Z, 3)); rough = np.full((Z, Z), .4); PAL = paint.PAL
    nz = paint.noise(np.stack([U * .5, Vv * .5, 0 * U], -1).reshape(-1, 3), .02, 5, 2)
    def fill(mask, C, r): img[mask] = C[mask.ravel()]; rough[mask] = r
    t = np.clip((Vv - .5) / .5, 0, 1).ravel(); fill((U < .5) & (Vv > .5), paint.mix(PAL['hoof'] * np.ones((Z * Z, 1)), PAL['hoof2'], np.clip(.75 * S(.5, 1, t) + .35 * S(0, .5, nz), 0, 1)), .45)
    q = np.stack([(U - .75) / .235, 0 * U, (Vv - .75) / .235], -1).reshape(-1, 3); q[:, 1] = np.sqrt(np.clip(1 - q[:, 0] ** 2 - q[:, 2] ** 2, 0, 1)); half = slice(n, None) if Vh[n:, 1].mean() > 0 else slice(0, n)
    r = Vh[half] - m.eye; r /= np.linalg.norm(r, axis=1)[:, None]; Ce = np.load(f'{H}/eye.npz')['C'][half]; dd, i = cKDTree(r).query(q, k=3); w = 1 / (dd + 1e-4)
    fill((U >= .5) & (Vv > .5), (Ce[i][..., :3] * w[..., None]).sum(1) / w.sum(1)[:, None], .10); fill(Vv <= .5, PAL['tongue'] * (1 + .3 * nz)[:, None], .28)
    Image.fromarray((np.clip(img, 0, 1) ** (1 / 2.2) * 255).astype('u1')).save(f'{D}/parts_col.png')
    o = np.zeros((Z, Z, 3)); o[..., 0] = 1; o[..., 1] = rough; Image.fromarray((o * 255).astype('u1')).save(f'{D}/parts_orm.png')


def labels(D):
    from sculpt import zones
    d = np.load(f'{D}/low.npz'); V, F = d['V'].astype(float), d['F']; m = model()
    P = V[F].mean(1); n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); n /= np.linalg.norm(n, axis=1)[:, None] + 1e-20
    sg = P[:, 1] >= 0; A = P * [1, 0, 1] + np.abs(P) * [0, 1, 0]; NA = n * np.where(sg[:, None], 1, [[1, -1, 1]])
    G = dict(zip(m.gn, m.groups_at(P).T)); x, y, z = A.T; u, v = skull_uv(A); Z = zones(A, NA, G); low = lambda k: np.minimum.reduce([G[q] for q in G if q.startswith(k)])
    L = np.zeros(len(F), int); L[x < -1.55] = 14                              # 0 trunk, 14 tail end
    for a, cut, fr, zc, yc in ((np.minimum(G['hind'], low('htoe')), 1.22, x < 1.25, [.1, .6, .9, 1.16, 1.3], [.42, .42, .433, .442, .436]), (np.minimum(G['fore'], low('fin')), 1.12, x >= 1.25, [.1, .36, .62, .9, 1.15], [.463, .47, .508, .545, .53])):
        k = (a < .03) & (z < cut) & fr; b = 1 if yc[0] < .45 else 5; L[k] = np.where(y[k] > np.interp(z[k], zc, yc), b, b + 1)
        L[k & (z < .10) & (NA[:, 2] < -.45)] = 4 if b == 1 else 15             # sole; the rest of the foot stays with the leg halves, so every chart can lie flat
    fc = np.minimum.reduce([G[k] for k in ('skull', 'jaw', 'cheek', 'nose', 'horn')]); hd = (fc < .02) & (u < 1330) & (x > 2.9); ln = mouth_lining(A, NA, GAPE) > .5; jaw = G['jaw'] < G['skull']
    L[hd] = np.where(jaw[hd] & (u[hd] < 900), 9, 8)
    f = (Z['frill'] > .5) & ((Z['q'] > .2) | (Z['front'] < .5)); L[f] = np.where(Z['front'][f] > .5, 16, 17); L[(L == 0) & (G['frill'] < .04) & (Z['front'] > .5) & (v > 60) & (x > 2.7)] = 16
    h = Z['horn'] > .5; L[h] = np.where(NA[h, 1] * .15 + (NA[h, 0] * SK[1, 0] + NA[h, 2] * SK[1, 1]) * .98 > -.20, 18, 19)   # both seams run underneath the horn
    L[ln & hd] = np.where(jaw[ln & hd], 11, 12)
    lab, cc, nc = tidy(V, F, L * 2 + sg)
    for l in (32, 33):                                                         # the frill front can come in two pieces: the smaller gets its own name, so each is packed by itself
        c = np.unique(cc[lab == l]); big = max(c, key=lambda i: (cc == i).sum()); lab[(lab == l) & (cc != big)] = l + 8
    np.savez(f'{D}/labels.npz', lab=lab, chart=cc, reach=(.015, .050), head=np.isin(lab // 2, (8, 9, 11, 12, 16, 17, 18, 19, 20)), shelf=[(8, 1.35), (9, 1.05), (16, .80), (20, .80), (17, .40), (18, .75), (19, .75), (11, .35), (12, .35)])   # texture size of each head chart
    print('charts', nc, [(int(l) // 2, int(l) % 2, int((lab == l).sum())) for l in np.unique(lab)])


def unfold(D):
    """Making the mesh light can fold a triangle over. Where one faces the wrong way, swap the edge it shares with a neighbour if both then sit better."""
    from scipy.spatial import cKDTree
    d = np.load(f'{D}/low.npz'); V, F = d['V'].astype(float), d['F'].copy(); s = np.load(f'{D}/src/skin.npz'); N = normals(s['V'].astype(float), s['F']); K = cKDTree(s['V'])
    def fit(f):
        T = V[f]; n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); n /= np.linalg.norm(n, axis=1)[:, None] + 1e-15; return (n * N[K.query(T.mean(1), k=6)[1]].mean(1)).sum(1)
    E = {}
    for i, f in enumerate(F):
        for k in range(3): E.setdefault(frozenset((f[k], f[(k + 1) % 3])), []).append(i)
    f0 = fit(F); done = set(); fixed = 0
    for i in np.where(f0 < .35)[0]:
        best = None
        for k in range(3):
            a, b, c = F[i][k], F[i][(k + 1) % 3], F[i][(k + 2) % 3]; o = [j for j in E[frozenset((a, b))] if j != i]
            if len(o) != 1 or i in done or o[0] in done: continue
            j = o[0]; e = [x for x in F[j] if x not in (a, b)][0]
            if frozenset((c, e)) in E: continue                                # that edge exists already
            new = np.array([[a, e, c], [e, b, c]]); g = fit(new).min()
            if g > max(.5, min(f0[i], f0[j]) + .3) and (best is None or g > best[0]): best = (g, j, new)
        if best:
            near = {i, best[1]}; done |= near; F[i], F[best[1]] = best[2]; fixed += 1; E[frozenset((best[2][0][1], best[2][0][2]))] = [i, best[1]]
            for q in near:                                                      # neighbours of a changed triangle wait for the next export
                for k in range(3): done |= set(E.get(frozenset((F[q][k], F[q][(k + 1) % 3])), []))
    np.savez(f'{D}/low.npz', V=V.astype('f4'), F=F); print('unfolded', fixed, 'of', int((f0 < .35).sum()))


def pose_pts(a, b):
    from pose import pose, weights
    P = np.load(a).astype(float); m = model(); w = weights(P, dict(zip(m.gn, m.groups_at(P).T)))
    lo = P[:, 2] < .3; w = np.where(lo & (P[:, 0] < 1.25), 1, w[0]), np.where(lo & (P[:, 0] >= 1.25), 1, w[1]), w[2]      # hooves stick out past the flesh
    np.save(b, pose(P, w).astype('f4'))


if __name__ == '__main__':
    {'parts': parts, 'labels': labels, 'unfold': unfold, 'pose': pose_pts}[sys.argv[1]](*sys.argv[2:])
