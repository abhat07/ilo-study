"""What the shared measuring scripts (measure.py, feel.py, bendshot.py) need to know about the Yutyrannus. Life size. Points P are x forward, y up, z right."""
FEET = [lambda P, g=g: (P[:, 0] < .75) & (P[:, 0] > -.25) & (P[:, 1] < .50) & (P[:, 2] * g > 0) for g in (-1, 1)]
LEGS = [lambda P, g=g: (P[:, 1] < .95) & (P[:, 0] < .75) & (P[:, 0] > -.4) & (P[:, 2] * g > .02) for g in (-1, 1)]
SOLE, SPECK = .010, 1e-5                                                   # how close to the ground counts as touching; the smallest triangle worth measuring
_z = lambda a, b, lo, hi: lambda P: (P[..., 0] > a) & (P[..., 0] < b) & (P[..., 1] > lo) & (P[..., 1] < hi)
SKIN = dict(hip=_z(-.8, .75, 1.0, 2.2), shoulder=_z(.95, 1.75, 1.1, 2.1), neck=_z(1.4, 2.3, 1.5, 2.6))
TRAVEL = dict(hips='pelvis', chest='spine3', head='head', **{'tail tip': 'tail10'})
VIEWS = dict(side=((-.6, 0, 1.3), (0, 1, .04), 23, 85), rear=((0, 0, 1.3), (-1, 0, .06), 11, 85), front=((1, 0, 1.4), (1, 0, .04), 11, 85), rq=((-.6, 0, 1.3), (-1, .75, .14), 17, 85), fq=((.6, 0, 1.4), (1, .8, .12), 15, 85), top=((-.6, 0, 1.6), (0, .001, 1), 23, 85), low=((.4, 0, 1.1), (.7, 1, -.1), 8, 85),
             flank=((.4, 0, 1.5), (.35, 1, .02), 7, 85), arm=((1.25, .4, 1.25), (.5, 1, .1), 4, 85), armin=((1.25, 0, 1.3), (1, .15, .05), 5.5, 85), head=((2.60, 0, 2.20), (.45, 1, .05), 3.6, 85), feet=((.2, 0, .3), (.4, 1, .2), 4.2, 85), feetr=((.1, 0, .4), (-1, .5, .3), 4.2, 85), eye=((2.42, .1, 2.42), (.35, 1, .15), 1.3, 85), nape=((2.0, 0, 2.2), (-.6, 1, .5), 4, 85), tail=((-2.6, 0, 1.6), (-.5, 1, .4), 8, 85), tailc=((-2.2, 0, 1.8), (-.3, .6, 1), 3.2, 85), tails=((-2.2, 0, 1.8), (0, 1, .1), 3.2, 85), belly=((.5, 0, 1.2), (.4, 1, -.25), 5.5, 85), groin=((.1, 0, 1.2), (-1, .45, -.12), 5, 85))
