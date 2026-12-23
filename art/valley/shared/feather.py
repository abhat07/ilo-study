"""Feathers, two ways and both solid. coat(): short body feathers, sculpted into the skin as lapped tufts and later baked. blades(): the long arm and tail feathers, each a thin closed leaf of its own, never see-through."""
import numpy as np
from numba import njit, prange
from scipy.spatial import cKDTree
from skin import noise, scale_seeds, smoothstep as S


@njit(parallel=True, fastmath=True, cache=True)
def _coat(P, I, R, T, B, L, W, LF, RN, hair):
    n, K = I.shape; h = np.zeros(n, np.float32); tt = np.zeros(n, np.float32); cc = np.ones(n, np.float32); own = np.full(n, -1, np.int64)
    for i in prange(n):
        best = -1e9
        for k in range(K):
            s = I[i, k]
            if s < 0: continue
            q0, q1, q2 = P[i, 0] - R[s, 0], P[i, 1] - R[s, 1], P[i, 2] - R[s, 2]; t = (q0 * T[s, 0] + q1 * T[s, 1] + q2 * T[s, 2]) / L[s]
            if t < 0 or t > 1.06: continue
            a = q0 * B[s, 0] + q1 * B[s, 1] + q2 * B[s, 2]; j = RN[s] * 6.283
            a += W[s] * .22 * np.sin(j + 2.2 * t)                                                       # no two lie quite straight
            if hair[s] > 0: w = W[s] * min(1., t / .10 + .35) * max(0., 1 - max(0., (t - .35) / .65) ** 1.4)      # a tapering lock
            else: w = W[s] * min(1., t / .16 + .30) * max(0., 1 - max(0., (t - .45) / .58) ** 2.1) ** .8      # a soft pointed leaf
            w *= 1 + .07 * np.sin(9 * t + 3 * j) + .04 * np.sin(23 * t + 5 * j)
            if w < 1e-6: continue
            c = a / w
            if abs(c) > 1: continue
            split = max(0., 1 - abs(abs(c) - (.30 + .4 * RN[s])) / .09) * max(0., (t - .45) / .55)      # barbs part near the tip
            H = LF[s] * (.20 + .80 * t ** .8) * (1 - .85 * abs(c) ** 3) * (1 - .45 * max(0., (t - .72) / .33) ** 2) - LF[s] * split * .45 + LF[s] * .55 * (RN[s] - .5)
            if H > best: best = H; h[i] = H; tt[i] = t; cc[i] = c; own[i] = s
    return h, tt, cc, own


def coat(A, NA, T, L, mask, lift, wide=.42, gap=.42, hair=0., seed=5, most=1500000):
    """A, NA: points and outward directions folded to +y. T: which way feathers lie. L: feather length, mask 0..1, lift: height of a tip as a share of L, all per point.
    Returns height, place along the feather 0..1, across -1..1, feather number (-1 = none) and a random number per feather."""
    rng = np.random.default_rng(seed); sure = np.linalg.norm(T, axis=1); T = T - NA * (T * NA).sum(1)[:, None]; sure = (np.linalg.norm(T, axis=1) > .45 * sure) | ~(np.max(hair) > 0)      # filaments only: none where 'along the body' points into the skin, or they wrap round it
    T /= np.linalg.norm(T, axis=1)[:, None] + 1e-9; hair = np.broadcast_to(hair, len(A))
    ok = np.where(mask > .15)[0]; pick = ok if len(ok) < most else rng.choice(ok, most, replace=False); s = pick[scale_seeds(A[pick], L[pick] * gap * rng.uniform(.85, 1.2, len(pick)), seed, cap=.6)]; s = s[sure[s]]
    R = A[s].copy(); t = T[s].copy(); mid = R[:, 1] < .16 * L[s]; R[mid, 1] = 0; t[mid, 1] = 0; t += .16 * rng.normal(size=t.shape) * ~mid[:, None]; t -= NA[s] * (t * NA[s]).sum(1)[:, None]; t /= np.linalg.norm(t, axis=1)[:, None] + 1e-9
    b = np.cross(NA[s], t); l = L[s] * rng.uniform(.82, 1.22, len(s)); rn = rng.random(len(s)); m = np.where(~mid)[0]; fl = np.array([1, -1, 1]); own = np.r_[np.arange(len(s)), m]; f8 = lambda q: q.astype(float)
    R, t, b = np.vstack([R, R[m] * fl]), np.vstack([t, t[m] * fl]), np.vstack([b, b[m] * fl]); l, rn, lf, hr = l[own], rn[own], (lift * L)[s][own], hair[s][own].astype(float); near = cKDTree(R + t * l[:, None] * .5)
    h = np.zeros(len(A), 'f4'); tt, cc = h.copy(), h + 1; o = np.full(len(A), -1)
    d, i = near.query(A[ok], k=26, workers=-1); q = _coat(f8(A[ok]), i, f8(R), f8(t), f8(b), l, l * wide * .5 * np.where(hr > 0, .8, 1.), lf, rn, hr)
    h[ok] = q[0] * S(.15, .6, mask[ok]); tt[ok], cc[ok] = q[1], q[2]; o[ok] = np.where(q[3] < 0, -1, own[q[3]]); r1 = rn[np.maximum(o, 0)]
    barb = noise(np.c_[tt * 4 - np.abs(cc) * 2.4, o * 3.17, 0 * h], .09, 3) * (o >= 0)                         # fine lines slanting off the shaft
    fine = np.sin(2 * np.pi * (tt - np.abs(cc) * .34) * np.maximum(L, .03) / .0125) * S(.06, .2, np.abs(cc))
    if np.max(hair) > 0:                                                                                      # filaments: strands run the length of a lock instead of slanting off a shaft
        st = noise(np.c_[tt * .55, cc * .62 + 1.3 * np.sin(3 * o + 2 * tt) * .08, o * 3.17], .30, 3); barb = np.where(hair > 0, 2.2 * st * (o >= 0), barb); fine = np.where(hair > 0, 0, fine)      # nothing narrower than the mesh can hold, or it beads; finer strands are painted
    return h * (1 + .16 * barb) + .045 * lift * L * fine * (o >= 0) * S(.15, .6, mask), tt, cc, o, r1


def leaf(t):
    return np.clip(t / .10, .16, 1) * np.sqrt(np.clip(1 - np.clip((t - .70) / .30, 0, 1) ** 2.6, 0, 1))


def lock(t):
    """Width of a loose lock of filaments: full near the root, drawn out to a point."""
    return np.clip(t / .15 + .45, 0, 1) * np.clip(1 - np.clip((t - .25) / .78, 0, 1) ** 1.5, .05, 1)


def blades(Q, k=5, m=3, detail=False):
    """Q: list of dicts root, dir, up (which way the top faces), L, w (half-width), droop and sweep (degrees over the length, down and towards +side), lead (share of the width on the +side), id. Both faces have their own points, so edges stay crisp.
    Returns points, faces, texture place (along, across -1..1) and which feather each point belongs to."""
    if not Q: return np.zeros((0, 3)), np.zeros((0, 3), int), np.zeros((0, 2)), np.zeros(0, int)
    V, F, U, K, o = [], [], [], [], 0; t = np.linspace(0, 1, k) if detail or Q[0].get('lock') else np.r_[np.linspace(0, .80, k - 1), .93, 1]; c = np.linspace(-1, 1, m); k = len(t)      # the light version has one more row, for a rounded tip
    for n, q in enumerate(Q):
        d = np.array(q['dir'], float); d /= np.linalg.norm(d); u = np.array(q['up'], float); u -= d * (u @ d); u /= np.linalg.norm(u); s = np.cross(u, d); r = np.random.default_rng(n + 11)
        a, b = np.radians(q.get('droop', 0)) * t, np.radians(q.get('sweep', 0)) * t; T = np.cos(a)[:, None] * (np.cos(b)[:, None] * d + np.sin(b)[:, None] * s) - np.sin(a)[:, None] * u
        P = np.array(q['root'], float) + np.vstack([[0, 0, 0], np.cumsum((T[1:] + T[:-1]) / 2 * np.diff(t)[:, None], 0)]) * q['L']; X = np.cross(u, T); X /= np.linalg.norm(X, axis=1)[:, None]; Nn = np.cross(T, X)
        ld = q.get('lead', .5); w = q['w'] * (lock(t) if q.get('lock') else leaf(t) if detail else np.r_[np.maximum(leaf(t[:-1]), .42), .12]); side = np.where(c > 0, 2 * ld, 2 * (1 - ld)); C = np.broadcast_to(c, (k, m)).copy(); E = np.ones((k, m))
        if detail:
            for _ in range(3): t0 = r.uniform(.35, .95); sd = r.choice([-1, 1]); E -= .30 * r.random() * np.exp(-((t[:, None] - .06 * np.abs(C) - t0) / .008) ** 2) * (C * sd > 0) * np.abs(C)         # places where the barbs have parted
        top = P[:, None] + X[:, None] * (C * E * w[:, None] * side)[..., None] - Nn[:, None] * (q['w'] * .30 * (np.abs(C) ** 1.7) * leaf(t)[:, None])[..., None]
        th = q['w'] * .11 * (1 - np.abs(C) ** 1.5) * np.clip(1.15 - t, .1, 1)[:, None]; shaft = q['w'] * .10 * np.exp(-(C / .09) ** 2) * (1 - .8 * t)[:, None] if detail else 0; gr = q['w'] * .022 * np.sin(2 * np.pi * (t[:, None] * q['L'] - np.abs(C) * q['w'] * 1.1) / .010) * (np.abs(C) > .1) if detail else 0
        for sg in (1, -1):
            v = top + Nn[:, None] * (sg * th + sg * shaft + (gr if sg > 0 else -gr))[..., None] if detail else top + Nn[:, None] * (sg * th)[..., None]; i = np.arange((k - 1) * m).reshape(k - 1, m)[:, :-1].ravel(); f = np.vstack([np.c_[i, i + m, i + 1], np.c_[i + 1, i + m, i + m + 1]])
            f = f if np.cross(T[1], X[1]) @ Nn[1] * sg > 0 else f[:, ::-1]
            V.append(v.reshape(-1, 3)); F.append(f + o); U.append(np.c_[np.repeat(t, m), C.ravel()]); K.append(np.full(k * m, n)); o += k * m
    return np.vstack(V), np.vstack(F), np.vstack(U), np.concatenate(K)


def pair(Q):
    """Both sides of the animal: the feathers given for the left, then the same mirrored."""
    f = np.array([1, -1, 1]); M = [{**q, 'root': np.array(q['root']) * f, 'dir': np.array(q['dir']) * f, 'up': np.array(q['up']) * f, 'sweep': -q.get('sweep', 0), 'lead': 1 - q.get('lead', .5)} for q in Q]; return list(Q) + M
