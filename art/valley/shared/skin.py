"""Surface sculpting on the finished mesh: brushed folds and ridges, wrinkle fields, packed scales. Everything is a displacement along the normal."""
import numpy as np
from numba import njit, prange
from scipy.spatial import cKDTree
from scipy.interpolate import CubicSpline
from sdf import normals

# ---------- noise
_rng = np.random.default_rng(7)
_PERM = np.concatenate([_rng.permutation(256)] * 2).astype(np.int64)
_G = _rng.normal(size=(256, 3)); _G /= np.linalg.norm(_G, axis=1)[:, None]


@njit(parallel=True, cache=True, fastmath=True)
def _noise(P, perm, G):
    out = np.empty(len(P), np.float32)
    for n in prange(len(P)):
        x, y, z = P[n, 0], P[n, 1], P[n, 2]
        i, j, k = int(np.floor(x)), int(np.floor(y)), int(np.floor(z))
        fx, fy, fz = x - i, y - j, z - k
        u, v, w = fx**3 * (fx * (fx * 6 - 15) + 10), fy**3 * (fy * (fy * 6 - 15) + 10), fz**3 * (fz * (fz * 6 - 15) + 10)
        s = 0.0
        for a in range(2):
            for b in range(2):
                for c in range(2):
                    g = G[perm[(perm[(perm[(i + a) & 255] + j + b) & 255] + k + c) & 255]]
                    d = g[0] * (fx - a) + g[1] * (fy - b) + g[2] * (fz - c)
                    s += d * (u if a else 1 - u) * (v if b else 1 - v) * (w if c else 1 - w)
        out[n] = s * 1.6
    return out


def noise(P, scale, seed=0, oct=1):
    r = 0; a = 1; t = 0
    P = np.asarray(P, float) / scale + seed * 17.31
    for o in range(oct):
        r = r + a * _noise(P * 2 ** o + o * 5.7, _PERM, _G); t += a; a *= .5
    return r / t


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ---------- brush strokes
class Brush:
    """Works on the +y half; the mirrored half gets the same displacement by symmetric lookup of |y|."""

    def __init__(self, V, F, sym=True):
        self.V, self.N = V, normals(V, F)
        self.A = V * [1, 0, 1] + np.abs(V) * [0, 1, 0]
        self.NA = self.N * np.where(V[:, 1:2] < 0, [1, -1, 1], [1, 1, 1])
        self.half = np.where(V[:, 1] >= 0)[0]
        self.t2 = cKDTree(self.V[self.half][:, [0, 2]])
        self.t3 = cKDTree(self.V[self.half])
        self.tA = cKDTree(self.A)
        self.h = np.zeros(len(V), np.float32)

    def snap(self, x, z, pick='out'):
        """Surface point seen from the side at (x, z)."""
        r = .01
        while True:
            i = self.t2.query_ball_point([x, z], r)
            if i: break
            r *= 1.6
        i = self.half[i]; y = self.V[i, 1]
        q = i[y > y.max() - .012] if pick == 'out' else i[y < y.min() + .012]
        return self.V[q].mean(0)

    def path(self, pts, pick='out', step=.004):
        P = np.array([p if len(p) == 3 else self.snap(*p, pick) for p in pts], float)
        s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
        n = max(4, int(s[-1] / step))
        Q = CubicSpline(s, P)(np.linspace(0, s[-1], n)) if len(P) > 2 else P[0] + (P[1] - P[0]) * np.linspace(0, 1, n)[:, None]
        _, i = self.t3.query(Q)
        from scipy.ndimage import gaussian_filter1d as gf
        for _ in range(2):                                # settle the line onto the skin without zigzags
            Q = gf(self.V[self.half[i]], min(4, n / 6), axis=0, mode='nearest')
            _, i = self.t3.query(Q)
        N = gf(self.N[self.half[i]], min(4, n / 6), axis=0, mode='nearest')
        return Q, N / np.linalg.norm(N, axis=1)[:, None], np.linspace(0, 1, n)

    def stroke(self, pts, w, depth, puff=0.0, taper=(.25, .25), pick='out', rag=0.0, shape='fold'):
        """depth>0 cuts a crease with soft raised lips (puff); depth<0 raises a ridge."""
        Q, NQ, t = self.path(pts, pick)
        R = 4.0 * w
        idx = np.unique(np.concatenate([np.asarray(a, int) for a in self.tA.query_ball_point(Q[::max(1, int(w / .006))], R * 1.05, workers=-1)] or [[]]).astype(int))
        if not len(idx): return
        d, j = cKDTree(Q).query(self.A[idx], workers=-1)
        ok = (self.NA[idx] * NQ[j]).sum(1)
        m = smoothstep(.0, .5, ok)
        e = smoothstep(0, taper[0] + 1e-6, t[j]) * smoothstep(0, taper[1] + 1e-6, 1 - t[j])
        ww = w * (.45 + .55 * e)
        q = d / ww
        if rag: q = q * (1 + rag * noise(self.A[idx], w * 3, 3))
        if shape == 'fold':
            f = -np.exp(-(q * 1.25) ** 2 * (1 + .4 / (q + .35))) + puff * np.exp(-((q - 1.75) / .85) ** 2)
        else:
            f = -np.exp(-q ** 2)
        self.h[idx] += (depth * f * e * m).astype(np.float32)

    def apply(self, k=1.0):
        return self.V + self.N * (self.h * k)[:, None]


# ---------- scales
@njit(cache=True)
def _poisson(P, R, order, cell, dims, lo, head, nxt):
    """Greedy variable-radius dart throwing over surface samples."""
    keep = np.zeros(len(P), np.bool_)
    for o in order:
        p, r = P[o], R[o]
        c0, c1, c2 = int((p[0] - lo[0]) / cell), int((p[1] - lo[1]) / cell), int((p[2] - lo[2]) / cell)
        n = int(np.ceil(r / cell)); ok = True
        for a in range(max(0, c0 - n), min(dims[0], c0 + n + 1)):
            for b in range(max(0, c1 - n), min(dims[1], c1 + n + 1)):
                for c in range(max(0, c2 - n), min(dims[2], c2 + n + 1)):
                    q = head[a * dims[1] * dims[2] + b * dims[2] + c]
                    while q >= 0:
                        d = (P[q, 0] - p[0])**2 + (P[q, 1] - p[1])**2 + (P[q, 2] - p[2])**2
                        m = .5 * (r + R[q])
                        if d < m * m:
                            ok = False; break
                        q = nxt[q]
                    if not ok: break
                if not ok: break
            if not ok: break
        if ok:
            keep[o] = True
            i = c0 * dims[1] * dims[2] + c1 * dims[2] + c2
            nxt[o] = head[i]; head[i] = o
    return keep


def scale_seeds(P, R, seed=1, first=None, cap=.2):
    rng = np.random.default_rng(seed)
    cell = max(float(np.percentile(R, 5)), .006); lo = P.min(0) - cell
    dims = np.ceil((P.max(0) - lo) / cell).astype(np.int64) + 2
    head = np.full(int(dims.prod()), -1, np.int64); nxt = np.full(len(P), -1, np.int64)
    o = rng.permutation(len(P))
    if first is not None: o = np.r_[o[first[o]], o[~first[o]]]
    k = _poisson(P.astype(float), np.minimum(R, cap).astype(float), o, cell, dims, lo, head, nxt)
    return np.where(k)[0]


def scales(A, size, seed=1):
    """A: points folded to +y. size: wanted scale width per vertex. Returns F1/size-like cell coordinate, border distance (0 at groove), cell id."""
    s = scale_seeds(A, size, seed)
    T = cKDTree(A[s]); d, i = T.query(A, k=3, workers=-1)
    S = size[s]
    # weighted border so big scales keep their size next to small ones
    b = (d[:, 1] ** 2 - d[:, 0] ** 2) / (2 * np.linalg.norm(A[s][i[:, 1]] - A[s][i[:, 0]], axis=1) + 1e-9)
    b2 = (d[:, 2] ** 2 - d[:, 0] ** 2) / (2 * np.linalg.norm(A[s][i[:, 2]] - A[s][i[:, 0]], axis=1) + 1e-9)
    b = np.minimum(b, b2)
    return d[:, 0], b, i[:, 0], s
