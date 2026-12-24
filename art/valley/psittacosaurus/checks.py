"""What the shared measuring scripts (measure.py, feel.py, bendshot.py) need to know about the Psittacosaurus, at life size. Points P are x forward, y up, z right."""
FEET = [lambda P, g=g: (P[:, 0] < .26) & (P[:, 0] > -.04) & (P[:, 1] < .105) & (P[:, 2] * g > 0) for g in (-1, 1)]
LEGS = [lambda P, g=g: (P[:, 1] < .22) & (P[:, 0] < .26) & (P[:, 2] * g > .02) for g in (-1, 1)]
SOLE, SPECK = .003, 4e-7                                                   # how close to the ground counts as touching; the smallest triangle worth measuring
_z = lambda a, b, lo, hi: lambda P: (P[..., 0] > a) & (P[..., 0] < b) & (P[..., 1] > lo) & (P[..., 1] < hi)
SKIN = dict(hip=_z(-.20, .20, .22, .57), shoulder=_z(.27, .47, .22, .53), neck=_z(.42, .60, .28, .60))
TRAVEL = dict(hips='pelvis', chest='spine3', head='head', **{'tail tip': 'tail10'})
VIEWS = dict(side=((-.1, 0, .32), (0, 1, .04), 6.4, 85), rear=((0, 0, .32), (-1, 0, .06), 3.4, 85), front=((.2, 0, .32), (1, 0, .04), 3.4, 85), rq=((-.1, 0, .32), (-1, .75, .14), 4.4, 85), fq=((.15, 0, .32), (1, .8, .12), 4.4, 85), top=((-.1, 0, .4), (0, .001, 1), 6.4, 85), low=((.1, 0, .25), (.7, 1, -.1), 2.1, 85),
             flank=((.12, 0, .36), (.35, 1, .02), 1.9, 85), arm=((.38, .1, .28), (.5, 1, .1), 1.2, 85), armin=((.4, 0, .28), (1, .15, .05), 1.5, 85), head=((.65, 0, .52), (.6, 1, .05), 1.0, 85), feet=((.06, 0, .08), (.4, 1, .2), 1.1, 85), eye=((.65, 0, .55), (.45, 1, .15), .5, 85), mouth=((.72, 0, .50), (1, .7, -.15), .55, 85), nape=((.5, 0, .5), (-.6, 1, .5), 1.3, 85), tail=((-.5, 0, .46), (-.5, 1, .4), 1.8, 85), belly=((.1, 0, .28), (.2, 1, -.25), 1.7, 85))
