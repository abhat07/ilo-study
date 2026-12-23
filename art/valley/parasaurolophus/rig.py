"""Add a skeleton and skin weights to the finished game file.   python rig.py IN.glb OUT.glb"""
import numpy as np
from rig4 import Rig
from head import ER, GAPE, H_, SKULLISH
from build import model
from pose import HIND, FORE
from body import NECKLINE, SP

mid = lambda x, f=.55: (x, float(np.interp(x, SP[::-1, 0], SP[::-1, 2]) * (1 - f) + np.interp(x, SP[::-1, 0], SP[::-1, 1]) * f))
neck = lambda x: (x, float(np.interp(x, NECKLINE[:, 0], NECKLINE[:, 1])))


def extra(r, V, w, ix, D, G):
    """The crest hangs over the neck and shoulders but is part of the skull: every point above the neck line that is nearer the crest than the neck turns with the head alone."""
    k = (G['crest'] < .02) & (G['crest'] < G['body']); w[k] = 0; w[k, ix['head']] = 1; return w


R = Rig(model=model, H=H_, GAPE=GAPE, HIND=HIND, FORE=FORE, ER=ER, HEAD=SKULLISH, HIP=(0, 2.10), SPX=[(.55, 2.20), (1.10, 2.16), (1.60, 2.02)], NKX=[neck(x) for x in (2.02, 2.32, 2.60, 2.84)], SKULL=(3.06, 2.22), NOSE=(3.70, 2.02),
        TLX=[mid(x) for x in (-.50, -.98, -1.46, -1.94, -2.42, -2.88, -3.32, -3.74, -4.14)], END=mid(-4.82), HY=(.30, .36, .315, .32), FY=(.33, .345, .28, .265), HB=(.17, .06), FB=(1.90, .05), BLADE=(1.62, .36, 2.18),
        RIBS=(1.05, 1.90), BELLY=(.90, 1.40), FLANK=(.98, .46, 1.45), THROAT=((2.84, 1.98), 'neck4', 2.45, 2.70, 2.95, 3.10, 2.02, 1.88), BZ=(1.75, 1.25), KH=.9, KJ=.75, BEAK=.50, DARK=tuple(H_.sk2w([.075, .09, .0])[0]), SOFT=.04, extra=extra)

if __name__ == '__main__': R.run('Parasaurolophus')
