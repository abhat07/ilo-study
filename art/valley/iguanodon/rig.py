"""Add a skeleton and skin weights to the finished game file.   python rig.py IN.glb OUT.glb"""
import copy, numpy as np
from rig4 import Rig
from head import ER, GAPE, H_, SKULLISH
from build import model
from pose import HIND, FORE
from body import NECKLINE, SP
from skin import smoothstep as S

mid = lambda x, f=.55: (x, float(np.interp(x, SP[::-1, 0], SP[::-1, 2]) * (1 - f) + np.interp(x, SP[::-1, 0], SP[::-1, 1]) * f))
neck = lambda x: (x, float(np.interp(x, NECKLINE[:, 0], NECKLINE[:, 1])))


def extra(r, V, w, ix, D, G):
    """The skin between thigh and elbow is short here, so its bend is spread wide or it would fold into a slit as the knee comes forward. The thumb spike and the free fifth finger stand on the palm, so they turn stiffly with the hand: by height alone the forearm would take their tops and the hooves their tips."""
    x, z = V[:, 0], V[:, 2]; c = np.clip(D(S(.40, .60, x) * S(1.30, 1.05, x) * S(.95, 1.12, z) * S(2.05, 1.70, z), .05), 0, 1)[:, None]; w = w * (1 - c) + np.clip(D(w, .11), 0, None) * c; w /= w.sum(1)[:, None]
    k = np.clip(D(.85 * np.exp(-((x - .92) / .20) ** 2) * S(1.75, 1.35, z), .08), 0, 1); lim = [i for n, i in ix.items() if n[:-1] in ('hipA', 'hipB', 'thigh', 'kneeH', 'shin', 'blade', 'armA', 'armB', 'arm', 'elbowH', 'fore')]; mv = w[:, lim].sum(1) * k; w[:, lim] *= (1 - k)[:, None]; w[:, ix['belly']] += .5 * mv; w[:, ix['spine2']] += .5 * mv
    q = np.minimum(G['fin1'], G['fin5']); k = q - np.minimum.reduce([G[n] for n in ('fore', 'fin2', 'fin3', 'fin4')]); on = (q < .035) & (V[:, 2] < .60); k = np.clip(D(np.where(on, np.clip(-k / .02, 0, 1), 0.), .008), 0, 1)
    k = np.where(on & (q < np.minimum(G['fore'], G['fin2']) - .02), 1, k); side = V[:, 1] > 0; w = w * (1 - k)[:, None]
    for sd, s in (('L', side), ('R', ~side)): w[:, ix['hand' + sd]] += k * s
    return w


# the lower beak stands about 7 cm above the line of the jaw: measured from that line its top would stay behind with the skull
JAWED = copy.copy(H_); JAWED.sh = lambda u, v, g: (lambda s, h: (s, h - np.interp(s, [600, 660], [0, 68])))(*H_.sh(u, v, g))

R = Rig(model=model, H=JAWED, GAPE=GAPE, HIND=HIND, FORE=FORE, ER=ER, HEAD=SKULLISH, HIP=(0, 2.10), SPX=[(.47, 2.14), (.95, 2.10), (1.40, 1.98)], NKX=[neck(x) for x in (1.80, 2.08, 2.36, 2.64)], SKULL=(2.90, 2.51), NOSE=(3.90, 2.36),
        TLX=[mid(x) for x in (-.50, -.98, -1.46, -1.94, -2.42, -2.88, -3.32, -3.74, -4.14)], END=mid(-4.82), HY=(.31, .37, .322, .326), FY=(.36, .352, .303, .292), HB=(.17, .06), FB=(1.50, .05), BLADE=(1.38, .40, 2.16),
        RIBS=(.92, 1.85), BELLY=(.80, 1.32), FLANK=(.82, .50, 1.42), THROAT=((2.62, 2.12), 'neck4', 2.25, 2.48, 2.76, 2.94, 2.24, 2.06), BZ=(1.65, 1.15), KH=.95, KJ=.85, BEAK=.66, DARK=tuple(H_.sk2w([.03, .06, .01])[0]), SOFT=.04, extra=extra)

if __name__ == '__main__': R.run('Iguanodon')
