"""Add a skeleton and skin weights to the finished game file.   python rig.py IN.glb OUT.glb"""
import numpy as np, plates
from rig4 import Rig
from skin import smoothstep as S
from head import ER, GAPE, H_, SKULLISH
from build import model
from pose import HIND, FORE


def extra(r, V, w, ix, D, G):
    """Spikes turn with the end of the tail. Every plate is one stiff piece that takes the average movement of the skin round its foot, fading into that skin across the collar."""
    k = S(.03, -.005, G['spike']) * S(-2.92, -3.00, V[:, 0]) * S(.055, .10, np.abs(V[:, 1]) + .4 * (V[:, 0] < -3.25)); w = w * (1 - k)[:, None]; w[:, ix[f'tail{len(r.TLX)}']] += k; d, who = plates.dist(V)
    for i in range(plates.N):
        q = (who == i) & (d < .03); h = V[:, 2] - plates.ROOT[i, 1]; foot = q & (np.abs(h) < .05); mean = w[foot].mean(0) if foot.sum() > 3 else w[q].mean(0); mean = np.where(mean < np.sort(mean)[-4], 0, mean); mean /= mean.sum(); f = (S(.0, .045, h + .01) * S(.03, .008, d) * q)[:, None]; w = w * (1 - f) + mean * f
    return w


R = Rig(model=model, H=H_, GAPE=GAPE, HIND=HIND, FORE=FORE, ER=ER, HEAD=SKULLISH, HIP=(0, 1.62), SPX=[(.40, 1.70), (.78, 1.68), (1.14, 1.58)], NKX=[(1.58, 1.37), (1.94, 1.29), (2.26, 1.29), (2.58, 1.335)], SKULL=(2.86, 1.325), NOSE=(3.2, 1.12),
        TLX=[(-.40, 1.61), (-.78, 1.58), (-1.16, 1.555), (-1.54, 1.50), (-1.90, 1.45), (-2.24, 1.42), (-2.56, 1.325), (-2.84, 1.17)], END=(-3.24, .79), HY=(.30, .345, .315, .318), FY=(.33, .375, .335, .332), HB=(.175, .045), FB=(1.345, .042), BLADE=(1.30, .32, 1.70),
        RIBS=(.80, 1.45), BELLY=(.68, 1.10), FLANK=(.93, .48, 1.05), THROAT=((2.55, 1.20), 'neck3', 2.05, 2.35, 2.80, 2.95, 1.30, 1.18), BZ=(1.35, .90), KH=.45, KJ=.32, BEAK=.275, DARK=(3.02, .07, 1.33), extra=staticmethod(extra).__func__)

if __name__ == '__main__': R.run('Stegosaurus')
