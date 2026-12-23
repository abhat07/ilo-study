"""What the shared measuring scripts (measure.py, bendshot.py) need to know about the Archelon. Points P are x forward, y up, z right."""
import numpy as np
_f = lambda a, b, lo, g: lambda P: (P[:, 0] > a) & (P[:, 0] < b) & (P[:, 1] < .12) & (P[:, 2] * g > lo)
FEET = [_f(-1.62, -1.36, .85, -1), _f(.10, .42, 1.6, -1), _f(-1.62, -1.36, .85, 1), _f(.10, .42, 1.6, 1)]
SOLE, SPECK = .075, 8e-6
_z = lambda a, b, lo, hi: lambda P: (P[..., 0] > a) & (P[..., 0] < b) & (np.abs(P[..., 2]) > lo) & (np.abs(P[..., 2]) < hi)

SKIN = dict(shoulder=_z(.5, 1.2, .5, 1.05), hip=_z(-1.3, -.6, .35, .75), neck=_z(1.1, 1.9, -1, .5))
TRAVEL = dict(body='pelvis', head='head', fingers='fingersL')
VIEWS = dict(side=((.2, 0, .40), (0, 1, .10), 13, 85), top=((.2, 0, .3), (0, .001, 1), 13.5, 85), rear=((-.5, 0, .3), (-1, 0, .25), 11, 85), front=((.6, 0, .4), (1, 0, .2), 11, 85), fq=((.4, 0, .4), (1, .8, .45), 12, 85), rq=((0, 0, .35), (-1, .8, .45), 12, 85),
             head=((2.0, 0, .55), (.6, 1, .1), 2.6, 85), eye=((2.08, .1, .60), (.5, 1, .1), 1.1, 85), pit=((.75, .8, .35), (.5, 1, .5), 3.6, 85), pitb=((.75, .8, .35), (-1, .9, .5), 3.6, 85), hipb=((-1, .6, .3), (-1, .9, .5), 3.2, 85))
