"""Small signed-distance toolkit: lofted volumes, muscle tubes, grouped smooth blends, sparse meshing.
Run with a Python that has numpy, scipy, numba and scikit-image. Units are metres."""
import numpy as np
from numba import njit, prange
from scipy.interpolate import PchipInterpolator, CubicSpline
from skimage.measure import marching_cubes

VOL, TUBE = 0, 1
B = 16  # cells per sparse block


@njit(parallel=True, cache=True, fastmath=True)
def _loft_grid(poly, ys, zs):
    """poly: (nx, m, 2) closed half-sections (w>=0). Exact signed 2D distance per slice, mirrored in w."""
    nx, m, _ = poly.shape
    out = np.empty((nx, len(ys), len(zs)), np.float32)
    for i in prange(nx):
        P = poly[i]
        for a in range(len(ys)):
            y = ys[a]
            for b in range(len(zs)):
                z = zs[b]
                best = 1e9
                inside = False
                for j in range(m - 1):
                    x0, z0, x1, z1 = P[j, 0], P[j, 1], P[j + 1, 0], P[j + 1, 1]
                    ex, ez, px, pz = x1 - x0, z1 - z0, y - x0, z - z0
                    L = ex * ex + ez * ez
                    t = 0.0 if L < 1e-16 else min(1.0, max(0.0, (px * ex + pz * ez) / L))
                    dx, dz = px - t * ex, pz - t * ez
                    d = dx * dx + dz * dz
                    if d < best:
                        best = d
                    if (z0 > z) != (z1 > z):
                        if y < x0 + (z - z0) / (z1 - z0) * ex:
                            inside = not inside
                d = np.sqrt(best)
                out[i, a, b] = -d if inside else d
    return out


def smooth_section(pts, n=140):
    """Closed curve through landmarks from top midline to bottom midline; symmetric tangents at both ends."""
    p = np.asarray(pts, float)
    # reflect both ends so the curve crosses the midline flat
    q = np.vstack([p[3:0:-1] * [-1, 1], p, p[-2:-5:-1] * [-1, 1]])
    s = np.r_[0, np.cumsum(np.maximum(np.hypot(*np.diff(q, axis=0).T), 1e-6) ** 0.6)]
    cs = CubicSpline(s, q)
    c = cs(np.linspace(s[3], s[3 + len(p) - 1], n))
    c[:, 0] = np.maximum(c[:, 0], 0)
    c[0, 0] = c[-1, 0] = 0
    return c


def ring_section(pts, n=160):
    """Closed curve through a ring of landmarks."""
    p = np.asarray(pts, float); p = np.vstack([p, p[:1]])
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T) ** 0.7)]
    c = CubicSpline(s, p, bc_type='periodic')(np.linspace(0, s[-1], n)); c[-1] = c[0]
    return c


def loft(st, sections, h, pad=0.06, ring=False):
    """st: station coordinates; sections: list of (k,2) landmark arrays, same k. Returns (vol, origin, h)."""
    st = np.asarray(st, float)
    S = np.asarray(sections, float)
    xs = np.arange(st[0] - pad, st[-1] + pad + h, h)
    xc = np.clip(xs, st[0], st[-1])
    L = PchipInterpolator(st, S, axis=0)(xc)
    poly = np.stack([(ring_section if ring else smooth_section)(l) for l in L])
    ys = np.arange(poly[..., 0].min() - pad if ring else 0, poly[..., 0].max() + pad + h, h)
    zs = np.arange(poly[..., 1].min() - pad, poly[..., 1].max() + pad + h, h)
    g = _loft_grid(poly, ys, zs)
    over = np.abs(xs - xc).astype(np.float32)[:, None, None]  # caps beyond the ends
    g = np.where(over > 0, np.sqrt(np.maximum(g, 0) ** 2 + over ** 2) + np.minimum(g, 0) * (over < 1e-6), g).astype(np.float32)
    gm = g if ring else np.concatenate([g[:, 2:0:-1], g], 1)
    gx, gy, gz = np.gradient(gm, h)
    n = np.sqrt(gx ** 2 + gy ** 2 + gz ** 2)[:, 0 if ring else 2:]
    g = g / np.clip(n, 0.6, 4)
    return g.astype(np.float32), np.array([xs[0], ys[0], zs[0]]), h


@njit(cache=True, fastmath=True)
def _vol(g, o0, o1, o2, h, x, y, z):
    if o1 == 0.0:
        y = abs(y)
    fx, fy, fz = (x - o0) / h, (y - o1) / h, (z - o2) / h
    nx, ny, nz = g.shape
    ex = max(0.0, -fx, fx - (nx - 1.001))
    ey = max(0.0, -fy, fy - (ny - 1.001))
    ez = max(0.0, -fz, fz - (nz - 1.001))
    fx = min(max(fx, 0.0), nx - 1.001)
    fy = min(max(fy, 0.0), ny - 1.001)
    fz = min(max(fz, 0.0), nz - 1.001)
    i, j, k = int(fx), int(fy), int(fz)
    a, b, c = fx - i, fy - j, fz - k
    v = ((g[i, j, k] * (1 - a) + g[i + 1, j, k] * a) * (1 - b) + (g[i, j + 1, k] * (1 - a) + g[i + 1, j + 1, k] * a) * b) * (1 - c) + \
        ((g[i, j, k + 1] * (1 - a) + g[i + 1, j, k + 1] * a) * (1 - b) + (g[i, j + 1, k + 1] * (1 - a) + g[i + 1, j + 1, k + 1] * a) * b) * c
    return v + h * np.sqrt(ex * ex + ey * ey + ez * ez)


@njit(cache=True, fastmath=True)
def _tube(T, n, x, y, z):
    """T rows: px,py,pz, ra, rb, ax,ay,az, bx,by,bz (a = width axis, b = thickness axis)."""
    best = 1e9
    for i in range(n - 1):
        p, q = T[i], T[i + 1]
        ex, ey, ez = q[0] - p[0], q[1] - p[1], q[2] - p[2]
        L = ex * ex + ey * ey + ez * ez
        wx, wy, wz = x - p[0], y - p[1], z - p[2]
        t = (wx * ex + wy * ey + wz * ez) / max(L, 1e-14)
        t = min(1.0, max(0.0, t))
        dx, dy, dz = wx - t * ex, wy - t * ey, wz - t * ez
        ra, rb = p[3] + t * (q[3] - p[3]), p[4] + t * (q[4] - p[4])
        a0 = dx * (p[5] + t * (q[5] - p[5])) + dy * (p[6] + t * (q[6] - p[6])) + dz * (p[7] + t * (q[7] - p[7]))
        b0 = dx * (p[8] + t * (q[8] - p[8])) + dy * (p[9] + t * (q[9] - p[9])) + dz * (p[10] + t * (q[10] - p[10]))
        d2 = dx * dx + dy * dy + dz * dz
        c2 = max(0.0, d2 - a0 * a0 - b0 * b0)
        rc = min(ra, rb)
        k0 = np.sqrt((a0 / ra) ** 2 + (b0 / rb) ** 2 + c2 / rc ** 2)
        k1 = np.sqrt((a0 / ra ** 2) ** 2 + (b0 / rb ** 2) ** 2 + c2 / rc ** 4)
        d = -rc if k1 < 1e-9 else k0 * (k0 - 1) / k1
        if d < best:
            best = d
    return best


@njit(cache=True, fastmath=True)
def _smin(a, b, k):
    if k <= 0:
        return min(a, b)
    h = max(k - abs(a - b), 0.0) / k
    return min(a, b) - h * h * h * k / 6.0


@njit(cache=True, fastmath=True)
def _point(x, y, z, kind, tid, box, grp, op, kk, vols, vorg, vrot, tubes, tn, gk, gop, marg, near, dgrp):
    ng = len(gk)
    for g in range(ng):
        dgrp[g] = 1e3
    for i in range(len(kind)):
        b = box[i]
        if x < b[0] - marg or x > b[3] + marg or y < b[1] - marg or y > b[4] + marg or z < b[2] - marg or z > b[5] + marg:
            continue
        if kind[i] == VOL:
            R = vrot[tid[i]]
            o = vorg[tid[i]]
            u = R[0, 0] * x + R[0, 1] * y + R[0, 2] * z + R[0, 3]
            v = R[1, 0] * x + R[1, 1] * y + R[1, 2] * z + R[1, 3]
            w = R[2, 0] * x + R[2, 1] * y + R[2, 2] * z + R[2, 3]
            d = _vol(vols[tid[i]], o[0], o[1], o[2], o[3], u, v, w)
        else:
            d = _tube(tubes[tid[i]], tn[tid[i]], x, y, z)
        g = grp[i]
        if op[i] == 0:
            dgrp[g] = _smin(dgrp[g], d, kk[i])
        else:
            dgrp[g] = -_smin(-dgrp[g], d, kk[i])
    f = 1e3
    for g in range(ng):
        if gop[g] == 0:
            f = _smin(f, dgrp[g], gk[g])
        elif gop[g] == 1:
            f = -_smin(-f, dgrp[g], gk[g])
    return f


@njit(parallel=True, cache=True)
def _points(P, args):
    out = np.empty(len(P), np.float32)
    ng = len(args[11])
    for c in prange(0, (len(P) + 4095) // 4096):
        dg = np.empty(ng)
        for i in range(c * 4096, min(len(P), (c + 1) * 4096)):
            out[i] = _point(P[i, 0], P[i, 1], P[i, 2], *args, 0.25, 0, dg)
    return out


@njit(parallel=True, cache=True)
def _groups(P, args):
    ng = len(args[11])
    out = np.empty((len(P), ng), np.float32)
    for c in prange(0, (len(P) + 4095) // 4096):
        dg = np.empty(ng)
        for i in range(c * 4096, min(len(P), (c + 1) * 4096)):
            _point(P[i, 0], P[i, 1], P[i, 2], *args, 0.25, 0, dg)
            for g in range(ng):
                out[i, g] = dg[g]
    return out


@njit(parallel=True, cache=True)
def _slab(X, Y, Z, args, slack):
    nx, ny, nz = len(X), len(Y), len(Z)
    out = np.empty((nx, ny, nz), np.float32)
    nby, nbz = (ny + B - 1) // B, (nz + B - 1) // B
    ng = len(args[11])
    for q in prange(nby * nbz):
        dg = np.empty(ng)
        j0, k0 = (q // nbz) * B, (q % nbz) * B
        j1, k1 = min(ny, j0 + B), min(nz, k0 + B)
        cx, cy, cz = (X[0] + X[-1]) / 2, (Y[j0] + Y[j1 - 1]) / 2, (Z[k0] + Z[k1 - 1]) / 2
        r = 0.5 * np.sqrt((X[-1] - X[0]) ** 2 + (Y[j1 - 1] - Y[j0]) ** 2 + (Z[k1 - 1] - Z[k0]) ** 2)
        c = _point(cx, cy, cz, *args, 0.25, 0, dg)
        if abs(c) > r * slack + 0.01:
            out[:, j0:j1, k0:k1] = c
            continue
        for i in range(nx):
            for j in range(j0, j1):
                for k in range(k0, k1):
                    out[i, j, k] = _point(X[i], Y[j], Z[k], *args, 0.25, 0, dg)
    return out


def bez(pts, n=24, sm=True):
    p = np.asarray(pts, float)
    if len(p) == 2 or not sm:
        s = np.linspace(0, 1, len(p)); t = np.linspace(0, 1, n)
        return np.stack([np.interp(t, s, p[:, i]) for i in range(p.shape[1])], 1)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p[:, :3], axis=0), axis=1))]
    return PchipInterpolator(s, p)(np.linspace(0, s[-1], n)) if len(p) == 2 else np.column_stack(
        [CubicSpline(s, p[:, :3])(np.linspace(0, s[-1], n)), PchipInterpolator(s, p[:, 3:])(np.linspace(0, s[-1], n))])


class Model:
    def __init__(self):
        self.pr, self.vols, self.vorg, self.vrot, self.tubes = [], [], [], [], []
        self.gn, self.gk, self.gop = [], [], []

    def group(self, name, k=0.0, op=0):
        self.gn.append(name); self.gk.append(float(k)); self.gop.append(op)

    def vol(self, g, v, k=0.0, op=0, rot=None):
        """rot: 2x3 affine taking world (x,z,1) to a mirrored loft's (u,v), or a full 3x4 for a free loft."""
        grid, o, h = v
        R = np.eye(3, 4) if rot is None else np.asarray(rot, float)
        if R.shape == (2, 3):
            R = np.array([[R[0, 0], 0, R[0, 1], R[0, 2]], [0, 1, 0, 0], [R[1, 0], 0, R[1, 1], R[1, 2]]])
        self.vols.append(grid); self.vorg.append([*o, h]); self.vrot.append(R)
        n = np.array(grid.shape) * h
        lo, hi = np.array(o, float), np.array(o) + n
        if o[1] == 0: lo[1] = -hi[1]
        c = np.array([[a, b, d, 1] for a in (lo[0], hi[0]) for b in (lo[1], hi[1]) for d in (lo[2], hi[2])])
        w = (np.linalg.inv(np.vstack([R, [0, 0, 0, 1]])) @ c.T)[:3].T
        self.pr.append((VOL, len(self.vols) - 1, [*w.min(0), *w.max(0)], self.gn.index(g), op, k))

    def tube(self, g, pts, k=0.0, op=0, wide=(1, 0, 0), n=40):
        """pts rows: x,y,z, r_wide[, r_thin]. wide: rough direction of the wide axis."""
        p = np.asarray(pts, float)
        if p.shape[1] == 4:
            p = np.c_[p, p[:, 3]]
        n = max(n, 130) if p[:, 3:].max() > .045 else n   # fat tubes need fine steps or they ripple
        c = bez(p, n)
        t = np.gradient(c[:, :3], axis=0); t /= np.linalg.norm(t, axis=1)[:, None] + 1e-12
        W = np.asarray(wide, float)
        W = np.broadcast_to(W, t.shape) if W.ndim == 1 else bez(np.c_[W, np.zeros(len(W))], n, False)[:, :3]
        a = W - (W * t).sum(1)[:, None] * t; a /= np.linalg.norm(a, axis=1)[:, None]
        b = np.cross(t, a)
        c[:, 3:] = np.maximum(c[:, 3:], 1e-4)
        self.tubes.append(np.c_[c, a, b])
        r = c[:, 3:].max()
        self.pr.append((TUBE, len(self.tubes) - 1, [*(c[:, :3].min(0) - r), *(c[:, :3].max(0) + r)], self.gn.index(g), op, k))

    def args(self):
        from numba.typed import List
        tn = np.array([len(t) for t in self.tubes] or [2])
        T = np.zeros((max(1, len(self.tubes)), tn.max(), 11))
        for i, t in enumerate(self.tubes):
            T[i, :len(t)] = t
        vols = List()
        for v in self.vols or [np.zeros((2, 2, 2), np.float32)]:
            vols.append(np.ascontiguousarray(v))
        k, i, b, g, o, kk = zip(*self.pr)
        return (np.array(k), np.array(i), np.array(b, float), np.array(g), np.array(o), np.array(kk, float), vols,
                np.array(self.vorg or [[0, 0, 0, 1]], float), np.array(self.vrot or [np.eye(3, 4)], float), T, tn, np.array(self.gk), np.array(self.gop))


    def at(self, P):
        return _points(np.abs(P) * [0., 1., 0.] + P * [1., 0., 1.], self.args())   # tubes exist on the +y side only

    def groups_at(self, P):
        return _groups(np.abs(P) * [0., 1., 0.] + P * [1., 0., 1.], self.args())

    def mesh(self, lo, hi, h, mirror=True, slack=2.0):
        a = self.args()
        X, Y, Z = (np.arange(l, u + h, h) for l, u in zip(lo, hi))
        if mirror:
            Y = np.arange(0, hi[1] + h, h)
        V, F, off = [], [], 0
        for i in range(0, len(X) - 1, B):
            xs = X[i:i + B + 1]
            g = _slab(xs, Y, Z, a, slack)
            if g.min() > 0 or g.max() < 0:
                continue
            v, f, _, _ = marching_cubes(g, 0.0, allow_degenerate=False)
            v = v * h + [xs[0], Y[0], Z[0]]
            V.append(v); F.append(f + off); off += len(v)
        V, F = np.vstack(V), np.vstack(F)
        V, F = weld(V, F, h * 1e-3)
        if mirror:
            V[np.abs(V[:, 1]) < h * 1e-3, 1] = 0
            m = V * [1, -1, 1]
            n = len(V)
            on = V[:, 1] == 0
            idx = np.where(on, np.arange(n), np.cumsum(~on) - 1 + n)
            F = np.vstack([F, idx[F][:, ::-1]])
            V = np.vstack([V, m[~on]])
        return V, F


def weld(V, F, tol):
    key = np.round(V / tol).astype(np.int64)
    _, i, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    F = inv.ravel()[F]
    ok = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])
    return V[i], F[ok]


def adjacency(n, F):
    from scipy.sparse import coo_matrix
    e = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    e = np.vstack([e, e[:, ::-1]])
    A = coo_matrix((np.ones(len(e), np.float32), (e[:, 0], e[:, 1])), (n, n)).tocsr()
    A.data[:] = 1
    return A


def smooth(V, F, it=4, lam=0.5, mu=-0.53, w=None):
    A = adjacency(len(V), F)
    d = np.asarray(A.sum(1)).ravel()[:, None]
    V = V.copy()
    for i in range(it):
        for l in (lam, mu):
            D = (A @ V) / d - V
            V += l * D if w is None else l * D * w[:, None]
    return V


def normals(V, F):
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    N = np.stack([np.bincount(F.ravel(), np.repeat(n[:, i], 3), len(V)) for i in range(3)], 1)
    return N / (np.linalg.norm(N, axis=1)[:, None] + 1e-20)


def largest(V, F):
    from scipy.sparse.csgraph import connected_components
    _, l = connected_components(adjacency(len(V), F), False)
    c = np.bincount(l)
    keep = l == c.argmax()
    m = np.cumsum(keep) - 1
    F = F[keep[F[:, 0]]]
    return V[keep], m[F], np.sort(c)[::-1][:6]


def refine(V, F, want, project=None, passes=3):
    """Split edges longer than 1.35x the wanted length, keeping the mesh closed. want(V) -> target edge length."""
    for _ in range(passes):
        e = np.sort(np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1).astype(np.int64)
        key = e[:, 0] * len(V) + e[:, 1]
        uk, first, inv = np.unique(key, return_index=True, return_inverse=True)
        a, b = V[e[first, 0]], V[e[first, 1]]
        t = want(V); t = np.minimum(t[e[first, 0]], t[e[first, 1]])
        cut = np.linalg.norm(a - b, axis=1) > 1.35 * t
        if not cut.any(): break
        # a triangle with any cut also cuts its longest edge, so slivers do not build up
        idx = np.full(len(uk), -1); idx[cut] = np.arange(cut.sum()) + len(V)
        M = (a[cut] + b[cut]) / 2
        V = np.vstack([V, M])
        n = len(F); m = idx[inv].reshape(3, n).T                # midpoint ids for edges 01, 12, 20
        c = (m >= 0).sum(1); out = [F[c == 0]]
        q = c == 3; f, g = F[q], m[q]
        out += [np.c_[f[:, 0], g[:, 0], g[:, 2]], np.c_[g[:, 0], f[:, 1], g[:, 1]], np.c_[g[:, 2], g[:, 1], f[:, 2]], g]
        for r in range(3):
            f, g = np.roll(F, -r, 1), np.roll(m, -r, 1)
            q = (c == 1) & (g[:, 0] >= 0)
            out += [np.c_[f[q, 0], g[q, 0], f[q, 2]], np.c_[g[q, 0], f[q, 1], f[q, 2]]]
            q = (c == 2) & (g[:, 0] >= 0) & (g[:, 1] >= 0)
            out += [np.c_[g[q, 0], f[q, 1], g[q, 1]], np.c_[f[q, 0], g[q, 0], g[q, 1]], np.c_[f[q, 0], g[q, 1], f[q, 2]]]
        F = np.vstack(out)
        if project is not None:
            V[-cut.sum():] = project(V[-cut.sum():])
    return V, F


def projector(m, eps=.0015):
    def f(P):
        for _ in range(2):
            d = m.at(P)
            g = np.stack([m.at(P + eps * np.eye(3)[i]) - m.at(P - eps * np.eye(3)[i]) for i in range(3)], 1) / (2 * eps)
            n2 = np.clip((g ** 2).sum(1), .25, None)
            P = P - np.clip(d / n2, -.004, .004)[:, None] * g
        return P
    return f
