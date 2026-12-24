"""Skeleton and skin weights for the Quetzalcoatlus, standing with its wings folded. Shared method: rig4.py. Its own part: the long wing finger, one joint at the knuckle, and the skin between arm and leg.
python rig.py IN.glb OUT.glb        Joints have no rest rotation. Tables are in model space: x forward, y left, z up."""
import copy, sys, numpy as np
from types import SimpleNamespace
from scipy.spatial import cKDTree
from rig4 import Rig
from rigging import load, top4, write
from skin import smoothstep as S
from body import *
from body import _spl


class Folded(Rig):
    def joints(s):
        J = super().joints()
        for sd, sg in (('L', 1), ('R', -1)): J += [('wing' + sd, 'hand' + sd, tuple(WING[0] * [1, sg, 1])), ('wingtip' + sd, 'wing' + sd, tuple(WING[-1] * [1, sg, 1]))]
        return J


TABLE = dict(HIND=HINDJ, FORE=FOREJ, HIP=HIP, SPX=SPX, NKX=NKX, TLX=TLX, END=END, SKULL=SKULL, HY=HY, FY=FY, HB=HB, FB=FB, BLADE=BLADE, RIBS=(.50, 2.05), BELLY=(.40, 1.80), FLANK=(.40, .26, 1.95), THROAT=((1.9, 2.8), 'neck3', 1.4, 1.7, 2.1, 2.4, 3.0, 2.8), BZ=(2.2, 1.85))


def joints_only():
    """The skeleton without the shape, for trying the walk."""
    return Folded(model=lambda: SimpleNamespace(eye=(2.98, .10, 4.5)), H=SimpleNamespace(hinge=(0, 0), sk2w=lambda p: np.array([[2.9, 0, 4.3]])), **TABLE).J


def thin_weights(U, V, P, W, ix, k=6):
    """Weights for the thin parts of the left side. The finger turns as one piece at the knuckle and bends a little towards its tip. Each point of a sheet takes its share from the skin it is fixed to along the arm, the body and the leg."""
    w = np.zeros((len(V), W.shape[1])); f = U[:, 0] == 0; w[f, ix['wingL']] = 1; T = cKDTree(P)
    for i, n in ((1, 'inner'), (2, 'front')):
        q = np.where(U[:, 0] == i)[0]; u, v = U[q, 1], U[q, 2]; e = SHEETS[n]
        def at(edge, t): d, j = T.query(_spl(e[edge], t), k=k); r = 1 / (d + .02); return (W[j] * (r / r.sum(1)[:, None])[..., None]).sum(1)
        arm, leg, top = at('front', v), at('back', v), at('top', u); g = u[:, None]; h = np.clip(1.6 * v, 0, 1)[:, None]; h = h * h * (3 - 2 * h); w[q] = top * (1 - h) + (arm * (1 - g) + leg * g) * h
        for t, own in ((u, arm), (1 - u, leg)): c = S(.10, .0, t)[:, None]; w[q] = w[q] * (1 - c) + own * c      # right at the arm and the leg it moves exactly as they do
    return w / w.sum(1)[:, None]


def flank(r, V, w, ix, D, G):
    """A trunk barely as long as the thigh: what the leg, the arm and the backbone each ask of the flank is evened out, or the skin there crumples."""
    x, y, z = V.T; w = w.copy(); c = S(.02, .075, np.hypot(x - KNU[0], np.abs(y) - KNU[1])) * S(.13, .09, z)
    for q in 'LR': h = w[:, ix['hand' + q]] + w[:, ix['fingers' + q]]; w[:, ix['fingers' + q]] = h * c; w[:, ix['hand' + q]] = h * (1 - c)      # these fingers point sideways, not forwards
    W = w.copy(); mv = lambda a, *to: ([W.__setitem__((slice(None), ix[b]), W[:, ix[b]] + W[:, ix[a]] * t) for b, t in to], W.__setitem__((slice(None), ix[a]), 0)); mv('belly', ('ribs', 1)); mv('spine1', ('pelvis', .5), ('spine2', .5))
    for q in 'LR': mv('flank' + q, ('ribs', 1)); mv('hipA' + q, ('pelvis', .67), ('thigh' + q, .33)); mv('hipB' + q, ('pelvis', .33), ('thigh' + q, .67)); mv('blade' + q, ('spine3', .7), ('arm' + q, .3)); mv('armA' + q, ('spine3', .67), ('arm' + q, .33)); mv('armB' + q, ('spine3', .33), ('arm' + q, .67))
    W = np.maximum(D(W, .08), 0); W /= W.sum(1)[:, None]; k = S(.0, .14, x) * S(1.0, .80, x) * S(1.80, 1.90, z) * S(.02, .10, np.minimum(G['hind'], G['fore'])); return w + (W - w) * np.clip(D(k, .03), 0, 1)[:, None]


def chin(r, V, w, ix, D, G):
    """The back of the lower jaw hangs over the neck, and the shared method gives that part to the neck in one step. Here the jaw lets go of the throat gradually instead."""
    w = flank(r, V, w, ix, D, G); u, v = r.H.uv(V); s_, h_ = r.H.sh(u, v, r.GAPE); j = ix['jaw']; k = S(1690, 1440, u) * S(-5, -45, h_) * (V[:, 0] > 2.6) * (np.minimum(G['jaw'], G['skull']) < .02); t = np.maximum(w[:, j], k); rest = 1 - w[:, j]; w = w * np.where(rest > 1e-6, (1 - t) / np.maximum(rest, 1e-6), 0)[:, None]; w[:, j] = t; return w


def rig():
    from head import ER, GAPE, H_, SKULLISH
    from build import model
    J_ = copy.copy(H_); J_.sh = lambda u, v, g: (lambda s, h: (s, h - np.interp(s, [60, 260], [0, 75])))(*H_.sh(u, v, g))      # rig4 tells jaw from skull partly by height, for a jaw as shallow as the Triceratops's: measured from its own upper edge, this one's rim stays with the jaw
    return Folded(model=model, H=J_, GAPE=GAPE, ER=ER, HEAD=SKULLISH, NOSE=(4.0, 3.9), KH=.8, KJ=.8, BEAK=.42, extra=chin, **TABLE)


def all_weights(P, F, M):
    """The shared method for skin, claws, eyes and tongue; then the thin parts, found by their place, with their own."""
    R = rig(); V, _, U = thin(); near = cKDTree(V); fd = P * [1, 0, 1] + np.abs(P) * [0, 1, 0]; d, j = near.query(fd); own = (M == 2) & (d < 2e-4)
    q = np.where(~own)[0]; at = np.full(len(P), -1); at[q] = np.arange(len(q)); f = F[(~own[F]).all(1)]; w, dr = R.weights(P[q], at[f], M[q]); W = np.zeros((len(P), w.shape[1])); W[q] = w; drop = np.zeros(len(F), bool); drop[(~own[F]).all(1)] = dr
    left = (M < 2) & (P[:, 1] > .02); tw = thin_weights(U, V, P[left], W[left], R.ix); names = [n for n, _, _ in R.J]; swap = [R.ix[n[:-1] + {'L': 'R', 'R': 'L'}[n[-1]]] if n[-1] in 'LR' and n[:-1] + 'L' in R.ix else R.ix[n] for n in names]
    for sg in (1, -1): k = own & (P[:, 1] * sg > 0); W[k] = tw[j[k]] if sg > 0 else tw[j[k]][:, swap]
    W = np.maximum(W - np.sort(W, 1)[:, -5:-4], 0); W /= W.sum(1)[:, None]      # a point can follow four joints: letting the fifth fade out, not cutting it off, leaves no crease where the four change
    print('thin points', int(own.sum()), 'of', 2 * len(V)); return R, W, drop


if __name__ == '__main__':
    from head import ER, H_, PITCH
    P, _, F, M = load(sys.argv[1]); R, W, drop = all_weights(P, F, M); O, Q = top4(W); cut = drop.any(); R.DARK = tuple(H_.sk2w([.06, .05, .10])[0]); caps = R.caps(P, F, W, M, drop) if cut else None
    write(sys.argv[1], sys.argv[2], R.J, O, Q, M, 'Quetzalcoatlus', ER, PITCH, drop if cut else None, caps)
    b = P[M < 2]; print(f'life size: hip {HIP[1]:.2f} m, beak to tail {np.ptp(b[:, 0]):.2f} m, top of the crest {b[:, 2].max():.2f} m, triangles cut at the jaw {int(drop.sum())}')
