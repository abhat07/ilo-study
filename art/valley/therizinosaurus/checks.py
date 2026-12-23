"""What the shared measuring scripts (measure.py, feel.py, bendshot.py) need to know about the Therizinosaurus. Points P are x forward, y up, z right."""
FEET = [lambda P, g=g: (P[:, 0] < 1.2) & (P[:, 0] > -.4) & (P[:, 1] < .7) & (P[:, 2] * g > 0) for g in (-1, 1)]
LEGS = [lambda P, g=g: (P[:, 1] < 1.1) & (P[:, 0] < 1.2) & (P[:, 0] > -.5) & (P[:, 2] * g > .02) for g in (-1, 1)]
SOLE, SPECK = .012, 2e-5                                                   # how close to the ground counts as touching; the smallest triangle worth measuring
_z = lambda a, b, lo, hi: lambda P: (P[..., 0] > a) & (P[..., 0] < b) & (P[..., 1] > lo) & (P[..., 1] < hi)
SKIN = dict(hip=_z(-1., .9, 1.2, 2.9), shoulder=_z(.9, 1.8, 1.9, 3.), neck=_z(1.6, 3.4, 2.9, 4.8))
TRAVEL = dict(hips='pelvis', chest='spine3', head='head', **{'tail tip': 'tail10'})
VIEWS = dict(side=((-.05, 0, 2.35), (0, 1, .04), 30, 85), rear=((0, 0, 2.3), (-1, 0, .06), 17, 85), front=((1, 0, 2.4), (1, 0, .04), 17, 85), rq=((-.2, 0, 2.2), (-1, .75, .14), 24, 85), fq=((.8, 0, 2.3), (1, .8, .12), 22, 85), top=((0, 0, 2.6), (0, .001, 1), 30, 85), low=((.6, 0, 1.5), (.7, 1, -.1), 12, 85),
             flank=((.6, 0, 2.2), (.35, 1, .02), 10, 85), arm=((1.4, .6, 1.8), (.5, 1, .1), 6.5, 85), armin=((1.5, 0, 1.7), (1, .15, .05), 8, 85), head=((3.75, 0, 4.55), (.6, 1, .05), 4, 85), feet=((.4, 0, .3), (.4, 1, .2), 6, 85), eye=((3.65, 0, 4.6), (.45, 1, .15), 1.7, 85), mouth=((3.95, 0, 4.45), (1, .7, -.15), 1.7, 85), nape=((3.0, 0, 4.5), (-.6, 1, .5), 5, 85), tail=((-3.2, 0, 1.5), (-.5, 1, .4), 9, 85), belly=((.5, 0, 1.4), (.2, 1, -.25), 8, 85))
