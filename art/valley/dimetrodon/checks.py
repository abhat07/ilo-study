"""What the shared measuring scripts (measure.py, feel.py, bendshot.py) need to know about the Dimetrodon, at life size. Points P are x forward, y up, z right."""
_f = lambda g, front, top=9: lambda P: (P[:, 1] < top) & ((P[:, 0] > .45) == front) & (P[:, 0] < 1.1) & (P[:, 0] > -.15) & (P[:, 2] * g > .10)
FEET = [_f(g, front, .12) for g in (-1, 1) for front in (False, True)]                  # left hind, left front, right hind, right front: the walker's order
LEGS = [_f(g, front, .22) for g in (-1, 1) for front in (False, True)]
SOLE, SPECK = .004, 2e-6                                                   # how close to the ground counts as touching; the smallest triangle worth measuring
_z = lambda a, b, lo, hi: lambda P: (P[..., 0] > a) & (P[..., 0] < b) & (P[..., 1] > lo) & (P[..., 1] < hi)
SKIN = dict(hip=_z(-.3, .3, .15, .58), shoulder=_z(.6, 1.05, .15, .62), sail=_z(-.4, 1.1, .7, 1.6), neck=_z(.95, 1.25, .2, .62), tail=_z(-1.2, -.25, .15, .5))
TRAVEL = dict(hips='pelvis', chest='spine3', head='head', **{'tail tip': 'tail8'})
VIEWS = dict(side=((.2, 0, .70), (0, 1, .04), 8, 85), rear=((0, 0, .45), (-1, 0, .10), 4.6, 85), front=((.9, 0, .45), (1, 0, .08), 4.6, 85), rq=((.0, 0, .55), (-1, .75, .2), 6, 85), fq=((.6, 0, .55), (1, .8, .18), 6, 85), top=((.2, 0, .4), (0, .001, 1), 8, 85), low=((.45, 0, .3), (.7, 1, -.2), 4, 85),
             hips=((0, 0, .38), (-1, .35, .05), 2.6, 85), flank=((.35, 0, .4), (.2, 1, .05), 3.2, 85), shoulder=((.85, 0, .38), (.5, 1, .1), 2.4, 85), arm=((.8, .2, .25), (1, .5, .05), 2.0, 85), head=((1.4, 0, .5), (.6, 1, .1), 1.7, 85), mouth=((1.45, 0, .46), (1, .9, -.12), 1.2, 85), eye=((1.32, .05, .58), (.4, 1, .15), .8, 85), nape=((1.1, 0, .6), (-.5, 1, .5), 2.2, 85), sail=((.4, 0, 1), (.5, 1, .3), 5, 85), tail=((-.8, 0, .35), (-.5, 1, .3), 3.6, 85), feet=((.45, 0, .1), (.3, 1, .25), 3.2, 85), hand=((.82, .3, .06), (.6, 1, .6), 1.1, 85), foot=((.15, .25, .06), (.6, 1, .6), 1.1, 85))
