"""What the shared measuring scripts (measure.py, feel.py, bendshot.py) need to know about the Gallimimus, at life size. Points P are x forward, y up, z right."""
FEET = [lambda P, g=g: (P[:, 0] < .60) & (P[:, 0] > -.15) & (P[:, 1] < .45) & (P[:, 2] * g > 0) for g in (-1, 1)]
LEGS = [lambda P, g=g: (P[:, 1] < .85) & (P[:, 0] < .60) & (P[:, 2] * g > .02) for g in (-1, 1)]
SOLE, SPECK = .007, 6e-6                                                   # how close to the ground counts as touching; the smallest triangle worth measuring
_z = lambda a, b, lo, hi: lambda P: (P[..., 0] > a) & (P[..., 0] < b) & (P[..., 1] > lo) & (P[..., 1] < hi)
SKIN = dict(hip=_z(-.6, .55, 1.0, 1.95), shoulder=_z(.62, 1.25, 1.1, 1.9), neck=_z(1.2, 2.3, 1.5, 2.6))
TRAVEL = dict(hips='pelvis', chest='spine3', head='head', **{'tail tip': 'tail10'})
VIEWS = dict(side=((-.2, 0, 1.3), (0, 1, .04), 21, 85), rear=((0, 0, 1.3), (-1, 0, .06), 11, 85), front=((1, 0, 1.4), (1, 0, .04), 11, 85), rq=((-.4, 0, 1.3), (-1, .75, .14), 14, 85), fq=((.6, 0, 1.4), (1, .8, .12), 14, 85), top=((-.2, 0, 1.6), (0, .001, 1), 21, 85), low=((.4, 0, 1.1), (.7, 1, -.1), 7, 85),
             flank=((.35, 0, 1.4), (.35, 1, .02), 5.5, 85), arm=((.95, .3, 1.1), (.5, 1, .1), 3.6, 85), armin=((1., 0, 1.1), (1, .15, .05), 4.6, 85), head=((2.40, 0, 2.40), (.6, 1, .05), 2.2, 85), feet=((.15, 0, .3), (.4, 1, .2), 3.6, 85), eye=((2.36, 0, 2.44), (.45, 1, .15), .9, 85), mouth=((2.5, 0, 2.36), (1, .7, -.15), .9, 85), nape=((2.05, 0, 2.2), (-.6, 1, .5), 3, 85), tail=((-2.4, 0, 1.5), (-.5, 1, .4), 5, 85), belly=((.3, 0, 1.2), (.2, 1, -.25), 4.5, 85))
