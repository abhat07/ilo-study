"""What the shared measuring scripts (measure.py, feel.py, bendshot.py) need to know about the Stegosaurus. Points P are x forward, y up, z right."""
_f = lambda g, front, top=9: lambda P: (P[:, 1] < top) & ((P[:, 0] > .75) == front) & (P[:, 0] < 1.9) & (P[:, 0] > -.5) & (P[:, 2] * g > 0)
FEET = [_f(g, front) for g in (-1, 1) for front in (False, True)]                  # left hind, left front, right hind, right front: the walker's order
LEGS = [_f(g, front, .6) for g in (-1, 1) for front in (False, True)]
_z = lambda a, b, lo, hi: lambda P: (P[..., 0] > a) & (P[..., 0] < b) & (P[..., 1] > lo) & (P[..., 1] < hi)
SKIN = dict(hip=_z(-.8, .75, .6, 1.8), shoulder=_z(.8, 1.75, .5, 1.7), neck=_z(1.8, 2.9, 1.0, 1.55), tail=_z(-2.9, -.8, 1.0, 1.9))
TRAVEL = dict(hips='pelvis', chest='spine3', head='head', **{'tail tip': 'tail8'})
VIEWS = dict(side=((-.2, 0, 1.4), (0, 1, .04), 17, 85), rear=((0, 0, 1.4), (-1, 0, .06), 9, 85), front=((1.4, 0, 1.4), (1, 0, .04), 9, 85), rq=((-.6, 0, 1.4), (-1, .75, .14), 11, 85), fq=((.6, 0, 1.3), (1, .8, .12), 11, 85), top=((-.2, 0, 1.6), (0, .001, 1), 17, 85),
             low=((.6, 0, 1.0), (.7, 1, -.35), 7.5, 85), hips=((-.1, 0, 1.2), (-1, .35, .05), 6, 85), flank=((.4, 0, 1.2), (.35, 1, .02), 6, 85), shoulder=((1.4, 0, 1.1), (.45, 1, .05), 5, 85), plates=((.0, 0, 2.1), (-.4, 1, .5), 8, 85), tail=((-2.2, 0, 1.3), (-.5, 1, .3), 6, 85), neck=((2.2, 0, 1.4), (-.1, 1, .3), 5, 85), head=((2.95, 0, 1.25), (.6, 1, .05), 2.8, 85), feet=((.7, 0, .35), (.3, 1, .15), 6, 85))
