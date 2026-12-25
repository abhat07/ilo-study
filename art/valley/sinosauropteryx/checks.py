"""What the shared measuring scripts (measure.py, feel.py, bendshot.py) need to know about the Sinosauropteryx, at life size. Points P are x forward, y up, z right."""
FEET = [lambda P, g=g: (P[:, 0] < .10) & (P[:, 0] > -.04) & (P[:, 1] < .060) & (P[:, 2] * g > 0) for g in (-1, 1)]
LEGS = [lambda P, g=g: (P[:, 1] < .125) & (P[:, 0] < .10) & (P[:, 0] > -.05) & (P[:, 2] * g > .003) for g in (-1, 1)]
SOLE, SPECK = .0015, 1e-7                                                  # how close to the ground counts as touching; the smallest triangle worth measuring
_z = lambda a, b, lo, hi: lambda P: (P[..., 0] > a) & (P[..., 0] < b) & (P[..., 1] > lo) & (P[..., 1] < hi)
SKIN = dict(hip=_z(-.10, .095, .13, .28), shoulder=_z(.12, .21, .14, .27), neck=_z(.18, .29, .19, .33))
TRAVEL = dict(hips='pelvis', chest='spine3', head='head', **{'tail tip': 'tail10'})
_v = dict(side=((-.8, 0, 1.3), (0, 1, .04), 24), rear=((0, 0, 1.3), (-1, 0, .06), 11), front=((1, 0, 1.4), (1, 0, .04), 11), rq=((-.6, 0, 1.3), (-1, .75, .14), 17), fq=((.6, 0, 1.4), (1, .8, .12), 15), top=((-.8, 0, 1.6), (0, .001, 1), 24), low=((.4, 0, 1.1), (.7, 1, -.1), 8),
          flank=((.4, 0, 1.6), (.35, 1, .02), 7), arm=((1.25, .3, 1.25), (.5, 1, .1), 3.6), armin=((1.25, 0, 1.3), (1, .15, .05), 5), head=((2.55, 0, 2.18), (.6, 1, .05), 3.4), feet=((.2, 0, .3), (.4, 1, .2), 4.2), eye=((2.42, .1, 2.3), (.45, 1, .15), 1.5), mouth=((2.7, 0, 2.1), (1, .35, .0), 2.2), nape=((2.0, 0, 2.2), (-.6, 1, .5), 4), tail=((-3, 0, 1.7), (-.5, 1, .4), 8), belly=((.5, 0, 1.2), (.4, 1, -.25), 5.5), groin=((.1, 0, 1.2), (-1, .45, -.12), 5))
VIEWS = {k: (tuple(.127 * q for q in at), way, .127 * far, 85) for k, (at, way, far) in _v.items()}      # written at the size of the sculpture
