"""Small pieces every animal uses: horn cones and claws, eyeballs, fold patterns, paint mixing, bending along a line."""
import numpy as np
from scipy.interpolate import CubicSpline
from scipy.spatial import cKDTree
from sdf import adjacency
from skin import noise, smoothstep


def _interp(tab, x):
    from scipy.interpolate import PchipInterpolator
    k = sorted(tab)
    return PchipInterpolator(k, np.array([tab[i] for i in k], float))(np.clip(x, k[0], k[-1]))


def cone(root, tip, bend, r, n=12, k=9):
    """Slim curved cone tooth: root/tip world points, bend offset at mid length."""
    t = np.linspace(0, 1, k)[:, None]
    P = root * (1 - t) ** 2 + 2 * (root * .5 + tip * .5 + bend) * t * (1 - t) + tip * t ** 2
    T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]
    a = np.cross(T, [0.13, 1, .21]); a /= np.linalg.norm(a, axis=1)[:, None]; b = np.cross(T, a)
    rr = r * np.sqrt(np.clip(1 - t[:, 0] ** 1.7, 0.004, 1))
    th = np.arange(n) / n * 2 * np.pi
    V = (P[:, None] + rr[:, None, None] * (np.cos(th)[None, :, None] * a[:, None] + np.sin(th)[None, :, None] * b[:, None])).reshape(-1, 3)
    i = np.arange((k - 1) * n); j = (i // n) * n + (i + 1) % n
    F = np.vstack([np.c_[i, j, i + n], np.c_[j, j + n, i + n]])
    return V, F


def join(parts):
    V, F, o = [], [], 0
    for v, f in parts:
        V.append(v); F.append(f + o); o += len(v)
    return np.vstack(V), np.vstack(F)


def eyeball(ctr, r):
    k, n = 90, 120
    ph = np.linspace(.001, np.pi - .001, k); th = np.arange(n) / n * 2 * np.pi
    V = np.stack([(np.sin(ph)[:, None] * np.cos(th)), np.repeat(np.cos(ph)[:, None], n, 1), np.sin(ph)[:, None] * np.sin(th)], -1).reshape(-1, 3)
    i = np.arange((k - 1) * n); j = (i // n) * n + (i + 1) % n
    F = np.vstack([np.c_[i, i + n, j], np.c_[j, i + n, j + n]])
    # gentle corneal bulge
    b = np.clip((V[:, 1] - .80) / .20, 0, 1); V = V * (1 + .05 * b[:, None])
    A = V * r + ctr
    return join([(A, F[:, ::-1]), (A * [1, -1, 1], F)])


def claw(root, d0, d1, L, rh, rw, kind, n=20, k=26):
    """Horn sheath swept along a circular arc; tall oval section with a keel, blunt for toes."""
    d0, d1 = (np.array(d, float) / np.linalg.norm(d) for d in (d0, d1))
    w = np.arccos(np.clip(d0 @ d1, -1, 1)); t = np.linspace(0, 1, k)
    T = (np.sin((1 - t) * w)[:, None] * d0 + np.sin(t * w)[:, None] * d1) / np.sin(w)
    P = root + np.vstack([[0, 0, 0], np.cumsum((T[1:] + T[:-1]) / 2, axis=0) * L / (k - 1)])
    side = np.cross(d0, d1); side /= np.linalg.norm(side); up = np.cross(T, side)
    e = 1.5 if kind == 'toe' else 1.12
    if kind == 'hoof': e = 3.2
    rr = np.maximum(1 - t ** e, 0) ** ({'toe': .62, 'hoof': .55}.get(kind, .86)); rr = rr * (1 + .06 * np.sin(np.clip(t * 6, 0, np.pi))); rr = rr * np.interp(t, [0, .10], [.72, 1]); rr[-1] = .02
    th = np.arange(n) / n * 2 * np.pi
    a, b = np.cos(th), np.sin(th)
    sec = np.stack([a * (1 - .18 * (b > 0) * b), b * (1.0 + .06 * (b < 0))], 1)
    V = (P[:, None] + rr[:, None, None] * (sec[None, :, :1] * side * rw + sec[None, :, 1:] * up[:, None] * rh)).reshape(-1, 3)
    i = np.arange((k - 1) * n); j = (i // n) * n + (i + 1) % n
    F = np.vstack([np.c_[i, j, i + n], np.c_[j, j + n, i + n]])
    if np.cross(side, up[0]) @ T[0] < 0: F = F[:, ::-1]
    F = np.vstack([F, [[0, q + 1, q] for q in range(1, n - 1)]])
    return V, F


def fold_lines(P, s, wave, seed, warp=.55, sharp=.55, rough=.45):
    """Rounded skin rolls with narrow valleys, running along lines of constant s. Spacing wanders, lines merge and die out."""
    w = noise(P, wave * 4.5, seed, 2) * warp * 2.2 + noise(P, wave * 1.6, seed + 5) * warp * .35
    f = np.abs(np.sin(np.pi * (s / wave + w))) ** sharp - .72
    live = smoothstep(-.35, .30, noise(P * [1, 1, 1], wave * 3.2, seed + 9, 2))
    return f * (1 - rough + rough * live) * live


def axis_s(P, C):
    """Distance along a side-view centre line."""
    t = np.r_[0, np.cumsum(np.hypot(*np.diff(C, axis=0).T))]
    tt = np.linspace(0, t[-1], 600); Q = CubicSpline(t, C)(tt)
    T = np.gradient(Q, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]
    # smooth projection: weights fall off quickly so there is no jump on the inside of the bend
    d, k = cKDTree(Q).query(P[:, [0, 2]], k=1)
    q = P[:, [0, 2]] - Q[k]
    return tt[k], (q * np.stack([-T[k][:, 1], T[k][:, 0]], 1)).sum(1) * -1   # arc length, height above the axis (up is +)


def mix(a, b, t):
    return a * (1 - t)[:, None] + b * t[:, None]


def cavity(V, F, N, reach=(10, 60)):
    """Signed relief at two scales: + on ridges, - in creases (metres)."""
    A = adjacency(len(V), F); d = np.asarray(A.sum(1)).ravel()[:, None]
    P, out, k = V.copy(), [], 0
    for r in reach:
        while k < r: P = P + .9 * ((A @ P) / d - P); k += 1
        out.append(((V - P) * N).sum(1))
    return out


def by_t(n, ring, k, extra=0):
    """Position 0..1 along each cone of k rings of `ring` points."""
    i = np.arange(n) % (ring * k)
    return (i // ring) / (k - 1)


def rot(axis, deg):
    a = np.radians(np.atleast_1d(deg)); x, y, z = axis
    K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]], float)
    return np.eye(3) + np.sin(a)[:, None, None] * K + (1 - np.cos(a))[:, None, None] * (K @ K)


def bend(P, C, yaw, pitch, roll=0, rigid=.0, n=400, up=None):
    """Carry points along a side-view centre line C ((x, z) from the fixed end outwards) as it curves. yaw/pitch: total degrees, spread smoothly; up: (distance, degrees raised) table on top."""
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(C, axis=0).T))]; t = np.linspace(0, s[-1], n)
    Q = CubicSpline(s, C)(t); Q = np.c_[Q[:, 0], np.zeros(n), Q[:, 1]]
    L = s[-1] - rigid
    e = np.clip(t / L, 0, 1); e = e * e * (3 - 2 * e)
    R = rot((0, 0, 1), yaw * e) @ rot((0, 1, 0), pitch * e - (0 if up is None else np.interp(t, *np.array(up, float).T))) @ rot((1, 0, 0), roll * e ** 3)
    d = np.diff(Q, axis=0); N = np.vstack([Q[0], Q[0] + np.cumsum(np.einsum('nij,nj->ni', R[:-1], d), 0)])
    T = np.gradient(Q, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]
    out = P.copy()
    # soft choice of frame: average the few nearest samples so skin inside a bend stays smooth
    m = ((P - Q[0]) @ T[0] > -.25)
    p = P[m]; dd, i = cKDTree(Q[:, [0, 2]]).query(p[:, [0, 2]], k=48, workers=-1)
    w = np.exp(-((dd - dd[:, :1]) / .012)); w /= w.sum(1)[:, None]
    acc = np.zeros_like(p)
    for k in range(48):
        j = i[:, k]; acc += w[:, k:k + 1] * (np.einsum('nij,nj->ni', R[j], p - Q[j]) + N[j])
    out[m] = acc
    return out


def bez_rings(P, wide, k=11, n=10):
    """A few plain rings round a tapering line of (x, y, z, wide radius, thin radius): a light tongue."""
    P = np.asarray(P, float); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[:, :3], axis=0), axis=1))]
    Q = CubicSpline(s, P)(np.linspace(0, s[-1], k)); T = np.gradient(Q[:, :3], axis=0); T /= np.linalg.norm(T, axis=1)[:, None]
    a = np.asarray(wide, float) - T * (T @ np.asarray(wide, float))[:, None]; a /= np.linalg.norm(a, axis=1)[:, None]; b = np.cross(T, a)
    r = np.ones(k); r[0] = r[-1] = .02; th = np.arange(n) / n * 2 * np.pi
    V = (Q[:, None, :3] + (r[:, None] * Q[:, 3:4] * np.cos(th))[..., None] * a[:, None] + (r[:, None] * Q[:, 4:5] * np.sin(th))[..., None] * b[:, None]).reshape(-1, 3)
    i = np.arange((k - 1) * n); j = (i // n) * n + (i + 1) % n
    return V, np.vstack([np.c_[i, j, i + n], np.c_[j, j + n, i + n]])
