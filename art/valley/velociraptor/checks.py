"""What the shared measuring scripts (measure.py, feel.py, bendshot.py) need to know about the Velociraptor, at life size. Points P are x forward, y up, z right."""
FEET = [lambda P, g=g: (P[:, 0] < .23) & (P[:, 0] > -.1) & (P[:, 1] < .3) & (P[:, 2] * g > 0) for g in (-1, 1)]
LEGS = [lambda P, g=g: (P[:, 1] < .26) & (P[:, 0] < .23) & (P[:, 2] * g > .005) for g in (-1, 1)]
SOLE, SPECK = .004, 2e-6                                                   # how close to the ground counts as touching; the smallest triangle worth measuring
_z = lambda a, b, lo, hi: lambda P: (P[..., 0] > a) & (P[..., 0] < b) & (P[..., 1] > lo) & (P[..., 1] < hi)
SKIN = dict(hip=_z(-.3, .22, .24, .6), shoulder=_z(.14, .36, .28, .58), neck=_z(.3, .54, .4, .64))
TRAVEL = dict(hips='pelvis', chest='spine3', head='head', **{'tail tip': 'tail10'})
VIEWS = dict(side=((-.15, 0, .30), (0, 1, .04), 6.6, 85), rear=((0, 0, .32), (-1, 0, .06), 3.2, 85), front=((.4, 0, .36), (1, 0, .04), 3.2, 85), rq=((-.1, 0, .32), (-1, .75, .14), 3.8, 85), fq=((.15, 0, .34), (1, .8, .12), 3.8, 85), top=((-.15, 0, .4), (0, .001, 1), 6.6, 85), low=((.15, 0, .3), (.7, 1, -.25), 2.6, 85),
             flank=((.12, 0, .33), (.35, 1, .02), 1.8, 85), wing=((.2, 0, .3), (-.3, 1, .1), 1.6, 85), head=((.64, 0, .58), (.6, 1, .05), 1.2, 85), feet=((.03, 0, .08), (.3, 1, .15), 1.5, 85), eye=((.61, 0, .60), (.45, 1, .15), .62, 85), mouth=((.68, 0, .55), (1, .7, -.15), .62, 85), nape=((.45, 0, .55), (-.6, 1, .5), 1.2, 85), foot=((.05, -.06, .05), (.7, 1, .3), .7, 85), tail=((-.8, 0, .55), (-.5, 1, .4), 2.2, 85))
