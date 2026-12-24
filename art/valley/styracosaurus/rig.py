"""Add a skeleton and skin weights to the finished game file, and bring it down to life size.   python rig.py IN.glb OUT.glb"""
import copy, sys, tempfile, numpy as np, rigging
from rig4 import Rig
from rigging import load, top4, write
from shrink import shrink
from skin import smoothstep as S
from body import LIFE
from head import ER, GAPE, H_, PITCH, STIFF, SKULLISH
from build import model
from pose import HIND, FORE

FLANK = .20

# rig4 tells jaw from skull partly by height, for a jaw as shallow as the Triceratops's. The front of this one is deeper: measured from its own upper edge, its top stays with the jaw instead of being torn off by the skull
JAWED = copy.copy(H_); JAWED.sh = lambda u, v, g: (lambda s, h: (s, h - np.interp(s, [500, 650], [0, 95])))(*H_.sh(u, v, g))


def extra(r, V, w, ix, D, G):
    """The frill and its spikes stand over the neck but belong to the skull: they turn with the head alone, as one stiff piece."""
    g = np.minimum.reduce([G[k] for k in ('frill', 'bones', 'spike', 'nose')]); k = S(.022, .004, g) * S(.004, -.012, g - G['body']); w = w * (1 - k)[:, None]; w[:, ix['head']] += k
    x, y, z = V.T; f = S(.08, .30, x) * S(1.25, 1.0, x) * S(.80, .98, z) * S(1.95, 1.65, z) * S(.12, .30, np.abs(y)); W = np.maximum(D(w, FLANK), 0); W /= W.sum(1)[:, None]; w = w + (W - w) * f[:, None]      # a short trunk on long legs: the thigh hands over to the belly more gradually, or the flank pinches into a slit
    tip = np.minimum(G['spike'], G['nose']) < .004; print('stiff points', int(tip.sum()), 'least head weight on horn and spikes', w[tip, ix['head']].min().round(4), 'on the frill', w[(G['frill'] < .003) & (G['body'] > .05) & (G['skull'] > .03), ix['head']].min().round(4)); return w


R = Rig(model=model, H=JAWED, GAPE=GAPE, HIND=HIND, FORE=FORE, ER=ER, HEAD=STIFF, HIP=(0, 1.90), SPX=[(.42, 1.98), (.84, 1.96), (1.22, 1.84)], NKX=[(1.56, 1.69), (1.86, 1.62), (2.13, 1.615), (2.38, 1.635)], SKULL=(2.62, 1.70), NOSE=(3.30, 1.20),
        TLX=[(-.42, 1.63), (-.74, 1.55), (-1.04, 1.38), (-1.32, 1.17), (-1.60, .99), (-1.86, .86), (-2.12, .795), (-2.36, .745)], END=(-2.60, .678), HY=(.34, .385, .355, .353), FY=(.40, .470, .395, .390), HB=(.235, .055), FB=(1.695, .055), BLADE=(1.42, .40, 1.95),
        RIBS=(.80, 1.70), BELLY=(.68, 1.18), FLANK=(.84, .60, 1.25), THROAT=((2.32, 1.40), 'neck3', 1.82, 2.08, 2.46, 2.62, 1.50, 1.34), BZ=(1.55, 1.05), KH=.8, KJ=.72, BEAK=.66, DARK=tuple(H_.sk2w([.06, .05, .10])[0]), SOFT=.035, extra=extra)


def slate_lids(P, M, UV, J, er, tilt, make=rigging.eyelids):
    """The skin right above this eye is the ochre boss, so its lids are coloured from the slate skin below."""
    z = next(q[2] for n, _, q in J if n == 'eyeL'); return make(P, np.where((M == 1) & (P[:, 2] > z - er), 0, M), UV, J, er, tilt)


if __name__ == '__main__':
    rigging.eyelids = slate_lids
    P, _, F, M = load(sys.argv[1]); W, drop = R.weights(P, F, M); O, Q = top4(W); cut = drop.any(); caps = R.caps(P, F, W, M, drop) if cut else None
    with tempfile.TemporaryDirectory() as t: shrink(sys.argv[1], t + '/s.glb', LIFE); write(t + '/s.glb', sys.argv[2], [(n, p, tuple(v * LIFE for v in q)) for n, p, q in R.J], O, Q, M, 'Styracosaurus', ER * LIFE, PITCH, drop if cut else None, (caps[0] * LIFE, *caps[1:]) if cut else None)
    b = P[M < 2] * LIFE; print(f'life size: hip {1.90 * LIFE:.2f} m, beak or horn to tail {np.ptp(b[:, 0]):.2f} m, back {2.466 * LIFE:.2f} m, spike tips {b[:, 2].max():.2f} m, across {np.ptp(b[:, 1]):.2f} m')
