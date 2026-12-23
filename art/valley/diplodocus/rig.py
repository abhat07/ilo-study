"""Add a skeleton and skin weights to the finished game file.   python rig.py IN.glb OUT.glb"""
import numpy as np
from rig4 import Rig
from head import ER, GAPE, H_, SKULLISH
from build import model
from pose import HIND, FORE, TAIL
from body import NECKLINE, SP

mid = lambda x, f=.5: (x, float(np.interp(x, SP[::-1, 0], SP[::-1, 2]) * (1 - f) + np.interp(x, SP[::-1, 0], SP[::-1, 1]) * f))
neck = lambda x: (x, float(np.interp(x, NECKLINE[:, 0], NECKLINE[:, 1])))
R = Rig(model=model, H=H_, GAPE=GAPE, HIND=HIND, FORE=FORE, ER=ER, HEAD=SKULLISH, HIP=(0, 2.95), SPX=[(.80, 3.12), (1.55, 3.15), (2.30, 3.15)], NKX=[(3.05, 3.62)] + [neck(x) for x in (3.80, 4.52, 5.20, 5.84, 6.44, 7.00, 7.50, 7.95)], SKULL=(8.36, 4.88), NOSE=(8.72, 4.50),
        TLX=[mid(x) for x in (-.70, -1.50, -2.35, -3.25, -4.20, -5.20, -6.25, -7.35, -8.50, -9.65, -10.80, -11.95, -13.05, -14.10)], END=mid(-15.55), HY=(.42, .46, .45, .46), FY=(.42, .48, .40, .395), HB=(.18, .07), FB=(2.70, .06), BLADE=(2.25, .42, 3.35),
        RIBS=(1.60, 2.75), BELLY=(1.35, 2.05), FLANK=(1.55, .62, 2.15), THROAT=((7.95, 4.62), 'neck9', 7.7, 7.95, 8.2, 8.4, 4.74, 4.60), BZ=(2.55, 1.85), KH=.85, KJ=.62, BEAK=.42, DARK=tuple(H_.sk2w([.075, .09, .02])[0]), SOFT=.06)

if __name__ == '__main__': R.run('Diplodocus')
