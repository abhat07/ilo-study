"""What the shared measuring scripts (measure.py, feel.py, bendshot.py) need to know about the Quetzalcoatlus. Life-size metres; points P are x forward, y up, z right."""
_f = lambda g, front, top=9: lambda P: (P[:, 1] < top) & ((P[:, 0] > .62) == front) & (P[:, 0] < 1.5) & (P[:, 0] > -.3) & (P[:, 2] * g > 0)
FEET = [_f(g, front) for g in (-1, 1) for front in (False, True)]                  # left hind, left hand, right hind, right hand: the walker's order
LEGS = [_f(g, front, .9) for g in (-1, 1) for front in (False, True)]
_z = lambda a, b, lo, hi: lambda P: (P[..., 0] > a) & (P[..., 0] < b) & (P[..., 1] > lo) & (P[..., 1] < hi)
SKIN = dict(hip=_z(-.35, .40, 1.5, 2.3), shoulder=_z(.60, 1.20, 1.6, 2.6), neck=_z(1.2, 2.6, 2.3, 4.2))
TRAVEL = dict(hips='pelvis', chest='spine3', head='head', wing='wingtipL', **{'tail tip': 'tail2'})
VIEWS = dict(side=((1.95, 0, 2.3), (0, 1, .04), 17, 85), rear=((.3, 0, 2.3), (-1, 0, .06), 17, 85), front=((1.5, 0, 2.3), (1, 0, .04), 17, 85), rq=((1.5, 0, 2.3), (-1, .75, .14), 17, 85), fq=((1.75, 0, 2.35), (.8, 1, .10), 17, 85), top=((1.95, 0, 2), (0, .001, 1), 17, 85),
             low=((.6, 0, 1.4), (.7, 1, -.30), 9, 85), hips=((0, 0, 1.6), (-1, .45, .05), 7, 85), flank=((.45, 0, 1.9), (.25, 1, .02), 6, 85), shoulder=((.95, 0, 2.1), (.6, 1, .05), 6, 85), neck=((1.9, 0, 3.0), (.2, 1, .05), 9, 85), head=((3.5, 0, 4.1), (.5, 1, .05), 8.5, 85), face=((2.95, 0, 4.4), (.5, 1, .08), 4, 85), feet=((.6, 0, .4), (.4, 1, .15), 7, 85))
