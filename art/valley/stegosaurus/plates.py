"""The nineteen plates: one row that steps left and right of the backbone, so no two match. They are the only part of the animal that is not mirrored.
Outlines (horn included) measured from Hartman's NHMUK PV R36730 at the model's size; order and number checked against the specimen photo in Maidment et al. 2015."""
import numpy as np
from numba import njit, prange
from scipy.interpolate import CubicSpline
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates
from sdf import Model, _slab, _points, marching_cubes, weld, B

# (x, z) round each plate from the front of the root over the tip to the back of the root. Counting from 1 at the head, even plates stand on the left (+y)
OUT = [
 [(2.775, 1.45), (2.795, 1.54), (2.783, 1.62), (2.748, 1.705), (2.717, 1.62), (2.707, 1.54), (2.720, 1.45)],
 [(2.595, 1.44), (2.622, 1.53), (2.608, 1.61), (2.550, 1.703), (2.522, 1.62), (2.520, 1.54), (2.540, 1.44)],
 [(2.415, 1.42), (2.440, 1.52), (2.425, 1.60), (2.365, 1.692), (2.330, 1.62), (2.335, 1.53), (2.350, 1.42)],
 [(2.240, 1.41), (2.266, 1.52), (2.248, 1.59), (2.190, 1.680), (2.160, 1.61), (2.160, 1.52), (2.175, 1.41)],
 [(2.080, 1.42), (2.126, 1.50), (2.098, 1.59), (2.005, 1.692), (1.930, 1.62), (1.905, 1.53), (1.960, 1.42)],
 [(1.880, 1.48), (1.918, 1.58), (1.952, 1.71), (1.930, 1.862), (1.800, 1.80), (1.712, 1.68), (1.705, 1.57), (1.770, 1.48)],
 [(1.690, 1.58), (1.785, 1.70), (1.832, 1.86), (1.760, 2.135), (1.600, 2.07), (1.500, 1.90), (1.500, 1.74), (1.560, 1.60)],
 [(1.500, 1.76), (1.610, 1.92), (1.672, 2.16), (1.640, 2.515), (1.420, 2.36), (1.215, 2.18), (1.205, 2.01), (1.290, 1.82)],
 [(1.130, 1.92), (1.240, 2.07), (1.320, 2.30), (1.185, 2.752), (1.010, 2.61), (.860, 2.38), (.865, 2.15), (.955, 1.95)],
 [(.760, 2.00), (.865, 2.14), (.880, 2.32), (.720, 2.54), (.435, 2.772), (.330, 2.52), (.325, 2.28), (.400, 2.12), (.460, 2.00)],
 [(.290, 1.99), (.355, 2.12), (.345, 2.33), (.300, 2.52), (.100, 2.715), (-.085, 2.820), (-.165, 2.74), (-.195, 2.50), (-.170, 2.27), (-.080, 2.08), (.040, 1.97)],
 [(-.150, 1.93), (-.075, 2.05), (-.050, 2.18), (-.200, 2.45), (-.400, 2.69), (-.560, 2.855), (-.680, 2.926), (-.745, 2.82), (-.765, 2.45), (-.735, 2.24), (-.620, 2.04), (-.490, 1.92)],
 [(-.700, 1.90), (-.655, 2.03), (-.685, 2.26), (-.780, 2.45), (-1.000, 2.560), (-1.300, 2.646), (-1.366, 2.56), (-1.350, 2.32), (-1.270, 2.12), (-1.180, 1.98), (-1.060, 1.86)],
 [(-1.230, 1.80), (-1.175, 1.92), (-1.230, 2.09), (-1.335, 2.240), (-1.600, 2.280), (-1.880, 2.286), (-1.915, 2.21), (-1.880, 2.08), (-1.790, 1.91), (-1.690, 1.76), (-1.560, 1.68)],
 [(-1.730, 1.63), (-1.690, 1.74), (-1.770, 1.90), (-1.970, 2.045), (-2.270, 2.116), (-2.312, 1.98), (-2.240, 1.80), (-2.160, 1.66), (-2.060, 1.57)],
 [(-2.200, 1.52), (-2.165, 1.62), (-2.250, 1.735), (-2.505, 1.876), (-2.553, 1.77), (-2.500, 1.61), (-2.400, 1.48)],
 [(-2.490, 1.43), (-2.465, 1.52), (-2.540, 1.61), (-2.740, 1.655), (-2.765, 1.57), (-2.705, 1.45), (-2.620, 1.38)],
 [(-2.700, 1.33), (-2.675, 1.41), (-2.745, 1.465), (-2.855, 1.482), (-2.883, 1.40), (-2.840, 1.30), (-2.790, 1.27)],
 [(-2.865, 1.22), (-2.855, 1.285), (-2.905, 1.32), (-2.970, 1.330), (-2.993, 1.26), (-2.960, 1.17), (-2.925, 1.15)]]
N = len(OUT); SIDE = np.array([-1 if i % 2 == 0 else 1 for i in range(N)])        # the first plate is on the right
ROOT = np.array([((p[0][0] + p[-1][0]) / 2, (p[0][1] + p[-1][1]) / 2) for p in OUT])       # middle of each root
TIP = np.array([max(p, key=lambda q: q[1]) for p in OUT])
SIZE = np.linalg.norm(TIP - ROOT, axis=1)
_r = np.random.default_rng(3); LEAN = np.radians(np.interp(ROOT[:, 0], [-2.9, -1, .5, 2, 2.8], [10, 13, 13, 9, 5]) + _r.uniform(-2, 2, N)); OFF = np.interp(SIZE, [.1, .3, .9], [.018, .030, .062])
CELL = .004


def _field(p):
    """Signed distance inside one outline (metres, + inside), on a small grid."""
    p = np.array(p); lo, hi = p.min(0) - .10, p.max(0) + .10; low = p[[0, -1]] - [[0, .06], [0, .06]]          # carry the root down inside the back
    q = np.vstack([low[:1], p, low[1:]]); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1) ** .6)]; c = CubicSpline(s, q)(np.linspace(0, s[-1], 500)); lo = np.minimum(lo, c.min(0) - .05)
    from PIL import Image, ImageDraw
    k = 4; n = np.ceil((hi - lo) / CELL).astype(int); im = Image.new('1', tuple(n * k)); ImageDraw.Draw(im).polygon([tuple(a) for a in (c - lo) / CELL * k], fill=1); m = np.array(im).T
    d = distance_transform_edt(m) - distance_transform_edt(~m); d = d[k // 2::k, k // 2::k] * CELL / k; w = np.ptp(p[:, 0]) * .13 / CELL
    return d.astype('f4'), lo + CELL / 2, gaussian_filter(np.clip(d, 0, None), w).astype('f4')          # the third is the same distance with its creases smoothed away, for the thickness


FIELD = [_field(p) for p in OUT]


def inside(i, x, z, soft=False):
    g, o = FIELD[i][2 if soft else 0], FIELD[i][1]; return map_coordinates(g, [(x - o[0]) / CELL, (z - o[1]) / CELL], order=1, mode='nearest')


def middle(i, z):
    """Sideways place of the plate's middle sheet at height z."""
    t = z - ROOT[i, 1]; return SIDE[i] * (OFF[i] + np.tan(LEAN[i]) * t - .10 * np.clip(t, 0, None) ** 2)


def half(i, d, z):
    s = min(1., SIZE[i] / .5); e = .0065 + .0025 * s
    return e + (.007 + .010 * s) * np.clip(d / (.13 * s + .02), 0, 1) ** .8 + .034 * s * np.clip(1 - (z - ROOT[i, 1]) / (.20 * s + .03), 0, 1.3) ** 1.6


def dist(P, each=False):
    """Signed distance to the nearest plate and which one it is. P is signed: left and right differ."""
    best, who = np.full(len(P), 1., 'f4'), np.full(len(P), -1); x, y, z = P.T
    for i in range(N):
        g, o = FIELD[i][:2]; w = np.array(g.shape) * CELL
        k = np.where((x > o[0] - .12) & (x < o[0] + w[0] + .12) & (z > o[1] - .05) & (z < o[1] + w[1] + .12) & (np.abs(y - middle(i, z)) < .22))[0]
        if not len(k): continue
        d = inside(i, x[k], z[k]); t = half(i, inside(i, x[k], z[k], True), z[k]); r = .0065; a, b = r - d, np.abs(y[k] - middle(i, z[k])) * np.cos(LEAN[i]) - (t - r)
        f = np.hypot(np.maximum(a, 0), np.maximum(b, 0)) + np.minimum(np.maximum(a, b), 0) - r
        s = f < best[k]; best[k[s]] = f[s]; who[k[s]] = i
    return best, who


BLEND = np.append(np.interp(SIZE, [.1, .3, .7], [.022, .045, .075]), .05)            # how wide the skin rises round each root


def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h ** 3 * k / 6


class Plated(Model):
    """A mirrored animal with the plates fused on afterwards."""
    def at(self, P):
        d, w = dist(P); return smin(super().at(P), d, BLEND[w])

    def groups_at(self, P): return np.c_[super().groups_at(P), dist(P)[0]]

    def seal(self): self.gn.append('plate')                                          # call once every group exists

    def mesh(self, lo, hi, h, mirror=True, slack=2.0):
        a = self.args(); X, Z = np.arange(lo[0], hi[0] + h, h), np.arange(lo[2], hi[2] + h, h); Y = np.arange(0, hi[1] + h, h); YY = np.r_[-Y[:0:-1], Y]; V, F, off = [], [], 0
        for i in range(0, len(X) - 1, B):
            xs = X[i:i + B + 1]; g = _slab(xs, Y, Z, a, slack); g = np.concatenate([g[:, :0:-1], g], 1)
            j = np.where(np.abs(YY) < .34)[0]; k = np.where(Z > 1.0)[0]
            if len(k):
                P = np.stack(np.meshgrid(xs, YY[j], Z[k], indexing='ij'), -1).reshape(-1, 3); d, w = dist(P); s = np.ix_(range(len(xs)), j, k); g[s] = smin(g[s].ravel(), d, BLEND[w]).reshape(g[s].shape)
            if g.min() > 0 or g.max() < 0: continue
            v, f, _, _ = marching_cubes(g, 0.0, allow_degenerate=False); V.append(v * h + [xs[0], YY[0], Z[0]]); F.append(f + off); off += len(v)
        V, F = weld(np.vstack(V), np.vstack(F), h * 1e-3); return V, F
