"""What the shared bendshot.py needs to know about the Elasmosaurus. Points P are x forward, y up, z right; the middle of the trunk is at y = 0 once it swims."""
import numpy as np
FEET, SOLE, SPECK, SKIN, TRAVEL = [], .0, 8e-6, {}, dict(body='pelvis', head='head')
VIEWS = {k: ((a[0], a[1], a[2] + 4), *r) for k, (a, *r) in dict(side=((2.3, 0, 0), (0, 1, .10), 27, 85), top=((2.3, 0, 0), (0, .001, 1), 27, 85), rear=((-.5, 0, 0), (-1, 0, .2), 18, 85), front=((1, 0, 0), (1, 0, .15), 22, 85), fq=((2.2, 0, 0), (1, .9, .4), 26, 85), rq=((1, 0, 0), (-1, .9, .45), 22, 85), below=((1, 0, 0), (.3, .6, -1), 22, 85),
             head=((7.0, 0, .05), (.35, 1, .1), 2.2, 85), headq=((7.1, 0, .05), (1, .8, .3), 2.2, 85), pit=((.6, .7, -.2), (.5, 1, .5), 5, 85), pitb=((.4, .7, -.2), (-1, .9, .5), 5, 85), hipb=((-1.2, .6, -.2), (-1, .9, .5), 4.5, 85)).items()}
