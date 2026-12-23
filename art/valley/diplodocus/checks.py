"""What the shared measuring scripts (measure.py, feel.py, bendshot.py) need to know about the Diplodocus. Points P are x forward, y up, z right."""
_f = lambda g, front, top=9: lambda P: (P[:, 1] < top) & ((P[:, 0] > 1.3) == front) & (P[:, 0] < 3.3) & (P[:, 0] > -.9) & (P[:, 2] * g > 0)
FEET = [_f(g, front) for g in (-1, 1) for front in (False, True)]                  # left hind, left front, right hind, right front: the walker's order
LEGS = [_f(g, front, .9) for g in (-1, 1) for front in (False, True)]
_z = lambda a, b, lo, hi: lambda P: (P[..., 0] > a) & (P[..., 0] < b) & (P[..., 1] > lo) & (P[..., 1] < hi)
SKIN = dict(hip=_z(-1.3, 1.3, 1.2, 3.4), shoulder=_z(1.4, 3.0, 1.1, 3.4), neck=_z(3.3, 8.2, 2.9, 5.4), tail=_z(-15, -1.5, 1.0, 3.6))
TRAVEL = dict(hips='pelvis', chest='spine3', head='head', **{'tail tip': 'tail14'})
VIEWS = dict(side=((-3.4, 0, 3.6), (0, 1, .04), 62, 85), rear=((0, 0, 3), (-1, 0, .06), 26, 85), front=((2.4, 0, 3.6), (1, 0, .04), 26, 85), rq=((-1.5, 0, 3), (-1, .75, .14), 34, 85), fq=((1.6, 0, 3.6), (1, .8, .12), 34, 85), top=((-3.4, 0, 3), (0, .001, 1), 62, 85),
             low=((1.2, 0, 1.9), (.7, 1, -.35), 14, 85), hips=((-.1, 0, 2.2), (-1, .35, .05), 11, 85), flank=((.8, 0, 2.3), (.35, 1, .02), 11, 85), shoulder=((2.5, 0, 2.2), (.45, 1, .05), 9, 85), tail=((-6, 0, 2.2), (-.5, 1, .3), 26, 85), neck=((5, 0, 5), (-.1, 1, .1), 17, 85), nape=((5, 0, 5.4), (-.8, .7, .7), 15, 85), head=((7.6, 0, 6.6), (.6, 1, .05), 6, 85), feet=((1.3, 0, .6), (.3, 1, .15), 11, 85))
