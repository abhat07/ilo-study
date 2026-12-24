"""What the shared measuring scripts (measure.py, feel.py, bendshot.py) need to know about the Polacanthus. Life-size metres; points P are x forward, y up, z right."""
_f = lambda g, front, top=9: lambda P: (P[:, 1] < top) & ((P[:, 0] > .62) == front) & (P[:, 0] < 1.55) & (P[:, 0] > -.35) & (P[:, 2] * g > 0)
FEET = [_f(g, front) for g in (-1, 1) for front in (False, True)]                  # left hind, left front, right hind, right front: the walker's order
LEGS = [_f(g, front, .33) for g in (-1, 1) for front in (False, True)]
_z = lambda a, b, lo, hi: lambda P: (P[..., 0] > a) & (P[..., 0] < b) & (P[..., 1] > lo) & (P[..., 1] < hi)
SKIN = dict(hip=_z(-.5, .62, .33, 1.0), shoulder=_z(.70, 1.5, .28, .95), neck=_z(1.5, 2.15, .45, .95), tail=_z(-2.4, -.45, .5, 1.0))
TRAVEL = dict(hips='pelvis', chest='spine3', head='head', **{'tail tip': 'tail8'})
VIEWS = dict(side=((-.05, 0, .72), (0, 1, .04), 13.5, 85), rear=((0, 0, .75), (-1, 0, .06), 6, 85), front=((1.2, 0, .75), (1, 0, .04), 6, 85), rq=((-.3, 0, .7), (-1, .75, .18), 9, 85), fq=((.6, 0, .7), (1, .8, .15), 8.5, 85), top=((-.05, 0, .8), (0, .001, 1), 13.5, 85),
             low=((.5, 0, .5), (.7, 1, -.30), 5, 85), hips=((-.05, 0, .75), (-1, .35, .10), 4, 85), flank=((.5, 0, .6), (.35, 1, .02), 3.6, 85), shoulder=((1.25, 0, .65), (.45, 1, .05), 3.3, 85), shield=((.15, 0, 1.0), (-.5, 1, .5), 3.6, 85), tail=((-1.4, 0, .7), (-.5, 1, .4), 4.2, 85), neck=((1.75, 0, .75), (-.1, 1, .3), 3, 85), head=((2.22, 0, .60), (.6, 1, .05), 1.7, 85), face=((2.22, 0, .60), (1, .05, .05), 1.7, 85), feet=((.6, 0, .2), (.3, 1, .15), 4.2, 85))
