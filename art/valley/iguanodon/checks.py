"""What the shared measuring scripts (measure.py, feel.py, bendshot.py) need to know about the Iguanodon. Points P are x forward, y up, z right."""
_f = lambda g, front, top=9: lambda P: (P[:, 1] < top) & ((P[:, 0] > .95) == front) & (P[:, 0] < 2.4) & (P[:, 0] > -.6) & (P[:, 2] * g > 0)
FEET = [_f(g, front) for g in (-1, 1) for front in (False, True)]                  # left hind, left front, right hind, right front: the walker's order
LEGS = [_f(g, front, .7) for g in (-1, 1) for front in (False, True)]
_z = lambda a, b, lo, hi: lambda P: (P[..., 0] > a) & (P[..., 0] < b) & (P[..., 1] > lo) & (P[..., 1] < hi)
SKIN = dict(hip=_z(-.9, .9, .9, 2.4), shoulder=_z(.9, 2.0, .8, 2.3), neck=_z(2.0, 2.9, 1.4, 2.9), tail=_z(-4.5, -.9, 1.3, 2.6))
TRAVEL = dict(hips='pelvis', chest='spine3', head='head', **{'tail tip': 'tail9'})
VIEWS = dict(side=((-.5, 0, 1.6), (0, 1, .04), 23, 85), rear=((0, 0, 1.6), (-1, 0, .06), 13, 85), front=((1.8, 0, 1.7), (1, 0, .04), 13, 85), rq=((-.8, 0, 1.6), (-1, .75, .14), 15, 85), fq=((.8, 0, 1.6), (1, .8, .12), 15, 85), top=((-.5, 0, 1.8), (0, .001, 1), 23, 85),
             low=((.9, 0, 1.2), (.7, 1, -.35), 9, 85), hips=((-.1, 0, 1.5), (-1, .35, .05), 7.5, 85), flank=((.5, 0, 1.5), (.35, 1, .02), 7, 85), shoulder=((1.6, 0, 1.4), (.45, 1, .05), 6, 85), hands=((1.5, 0, .4), (.8, 1, .15), 4, 85), tail=((-2.8, 0, 2.2), (-.5, 1, .3), 9, 85), neck=((2.3, 0, 2.2), (-.1, 1, .3), 6, 85), head=((3.4, 0, 2.45), (.6, 1, .05), 4.5, 85), mouth=((3.75, 0, 2.35), (1, .35, .05), 3, 85), feet=((.9, 0, .4), (.3, 1, .15), 7, 85))
