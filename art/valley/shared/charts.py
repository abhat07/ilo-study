"""Texture-chart helpers for every animal's game_parts.py."""
import numpy as np


def cone_uv(n, k, box):
    u = np.tile(np.arange(n) / n, k); v = np.repeat(np.arange(k) / (k - 1), n)
    u = 1 - np.abs(2 * u - 1)                                     # fold round the back so there is no seam
    return np.c_[box[0] + (box[2] - box[0]) * (.05 + .9 * u), box[1] + (box[3] - box[1]) * (.04 + .92 * v)]


def tidy(V, F, lab, least=60):
    """Smooth ragged chart borders and dissolve specks smaller than `least` faces (one number, or a function of the labels). Returns labels, connected chart numbers and how many."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    e = np.sort(np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1).astype(np.int64); f = np.tile(np.arange(len(F)), 3); k = e[:, 0] * len(V) + e[:, 1]
    o = np.argsort(k, kind='stable'); same = k[o][1:] == k[o][:-1]; a, b = f[o][:-1][same], f[o][1:][same]
    N = np.full((len(F), 3), -1); c = np.zeros(len(F), int)
    for p, q in zip(np.r_[a, b], np.r_[b, a]):
        if c[p] < 3: N[p, c[p]] = q; c[p] += 1
    for _ in range(12):                                                     # tidy ragged borders
        l3 = np.where(N >= 0, lab[N], -1); maj = np.where((l3[:, 0] == l3[:, 1]) | (l3[:, 0] == l3[:, 2]), l3[:, 0], np.where(l3[:, 1] == l3[:, 2], l3[:, 1], lab)); lab = np.where(maj >= 0, maj, lab)
    for _ in range(40):                                                     # dissolve islands too small to be worth a chart
        s = lab[a] == lab[b]; nc, cc = connected_components(coo_matrix((np.ones(s.sum()), (a[s], b[s])), (len(F),) * 2), False); sz = np.bincount(cc)
        small = sz[cc] < (least(lab) if callable(least) else least)
        if not small.any(): break
        t = small[a] & ~small[b]; t2 = small[b] & ~small[a]
        if not (t.any() or t2.any()): break
        lab[a[t]] = lab[b[t]]; lab[b[t2]] = lab[a[t2]]
    return lab, cc, nc
