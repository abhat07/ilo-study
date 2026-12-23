"""What the shared measuring scripts (measure.py, bendshot.py) need to know about the Tanystropheus, at life size. Points P are x forward, y up, z right."""
_f = lambda a, b, g: lambda P: (P[:, 0] > a) & (P[:, 0] < b) & (P[:, 1] < .10) & (P[:, 2] * g > .2)
FEET = [_f(-.05, .4, -1), _f(.7, 1., -1), _f(-.05, .4, 1), _f(.7, 1., 1)]
LEGS = [lambda P, g=g: (P[:, 1] < .2) & (P[:, 2] * g > .2) for g in (-1, 1)]
SOLE, SPECK = .004, 2e-6                                                   # how close to the ground counts as touching; the smallest triangle worth measuring
_z = lambda a, b, lo, hi: lambda P: (P[..., 0] > a) & (P[..., 0] < b) & (P[..., 1] > lo) & (P[..., 1] < hi)
SKIN = dict(hip=_z(-.2, .25, .2, .6), shoulder=_z(.6, .95, .15, .5), neck=_z(1., 3.1, .2, .9))
TRAVEL = dict(hips='pelvis', chest='spine3', head='head', **{'tail tip': 'tail10'})
VIEWS = dict(side=((.7, 0, .40), (0, 1, .04), 14, 85), top=((.7, 0, .3), (0, .001, 1), 14, 85), rear=((0, 0, .3), (-1, 0, .1), 6, 85), front=((.8, 0, .4), (1, 0, .1), 8, 85), fq=((.9, 0, .4), (1, .8, .2), 9, 85), rq=((.4, 0, .35), (-1, .8, .3), 6, 85), low=((.4, 0, .25), (.7, 1, -.1), 4, 85),
             head=((3.18, 0, .83), (.6, 1, .1), 1.0, 85), eye=((3.16, 0, .82), (.5, 1, .1), .85, 85), mouth=((3.2, 0, .80), (1, .9, -.12), .9, 85), nape=((2.9, 0, .85), (-.5, 1, .5), 1.2, 85), neck=((2., 0, .5), (.2, 1, .2), 2.2, 85), base=((1.1, .1, .35), (.4, 1, .4), 1.8, 85), foot=((.12, .42, .06), (.6, 1, .6), 1.1, 85), hand=((.8, .28, .06), (.6, 1, .6), .8, 85), hip=((.05, .2, .35), (-.3, 1, .4), 1.6, 85), tail=((-.9, 0, .25), (-.5, 1, .4), 2.4, 85))
