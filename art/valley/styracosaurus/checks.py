"""What the shared measuring scripts (measure.py, feel.py, bendshot.py) need to know about the Styracosaurus. Life-size metres; points P are x forward, y up, z right."""
_f = lambda g, front, top=9: lambda P: (P[:, 1] < top) & ((P[:, 0] > .72) == front) & (P[:, 0] < 1.55) & (P[:, 0] > -.42) & (P[:, 2] * g > 0)
FEET = [_f(g, front) for g in (-1, 1) for front in (False, True)]                  # left hind, left front, right hind, right front: the walker's order
LEGS = [_f(g, front, .56) for g in (-1, 1) for front in (False, True)]
_z = lambda a, b, lo, hi: lambda P: (P[..., 0] > a) & (P[..., 0] < b) & (P[..., 1] > lo) & (P[..., 1] < hi)
SKIN = dict(hip=_z(-.75, .66, .55, 1.65), shoulder=_z(.78, 1.55, .45, 1.55), neck=_z(1.4, 1.95, .85, 1.55))
TRAVEL = dict(hips='pelvis', chest='spine3', head='head', **{'tail tip': 'tail8'})
VIEWS = dict(side=((.5, 0, 1.15), (0, 1, .04), 16.5, 85), rear=((0, 0, 1.0), (-1, 0, .06), 7, 85), front=((1.2, 0, 1.2), (1, 0, .04), 9.5, 85), rq=((.2, 0, 1.1), (-1, .75, .14), 9, 85), fq=((1.1, 0, 1.2), (1, .8, .12), 10, 85), top=((.5, 0, 1.2), (0, .001, 1), 16.5, 85),
             low=((.5, 0, .8), (.7, 1, -.35), 7, 85), hips=((-.05, 0, 1.0), (-1, .35, .05), 5, 85), flank=((.4, 0, 1.0), (.35, 1, .02), 5, 85), shoulder=((1.25, 0, 1.0), (.45, 1, .05), 4.6, 85), frill=((1.7, 0, 1.7), (-1, .9, .5), 6, 85), neck=((1.7, 0, 1.25), (-.2, 1, -.1), 4.5, 85), head=((2.2, 0, 1.35), (.6, 1, .05), 5, 85), feet=((.7, 0, .3), (.3, 1, .15), 6, 85))
