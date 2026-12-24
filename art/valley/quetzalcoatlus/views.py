"""Camera sets for the Quetzalcoatlus, and where its skeletal drawing sits for overlay.py."""
from head import sk2w, H_, EYE
import numpy as np
_f, _u, _y = np.array([H_.c, 0, -H_.s]), np.array([H_.s, 0, H_.c]), np.array([0, 1., 0])
D = lambda f, y, u: (_f * f + _y * y + _u * u).tolist()                    # direction in the head's own frame: forwards, sideways, up
H = lambda u, y, v: sk2w([u, y, v])[0].tolist()
HC, HE, HR = H(1.05, 0, .12), H(EYE[0] * .001, .1, EYE[1] * .001), H(1.70, 0, .12)
P = lambda dist, lens=85, **k: dict(persp=lens, dist=dist, **k)
SETS = {
 'head': [('side', HC, D(0, 1, 0), 2.5, (3, 1.5)), ('q', HC, D(1, .9, .35), 2.2, (3, 2)), ('front', HR, D(1, 0, .15), 1.1, (2, 2)), ('top', HC, D(-.001, 0, 1), 2.4, (2, 2)), ('eye', HR, D(.25, 1, .1), .95, (3, 2))],
 'body': [('side', [2.0, 0, 2.35], (0, 1, 0), 5.4, (4, 4)), ('q', [1.7, 0, 2.35], (1, .9, .22), 5.4, (3, 4)), ('front', [1, 0, 2.35], (1, 0, .05), 5.2, (2, 4)), ('rq', [1.0, 0, 2.3], (-1, .8, .25), 5.2, (3, 4)), ('rear', [0, 0, 2.3], (-1, 0, .06), 5.2, (2, 4)), ('top', [2, 0, 2], (0, .0001, 1), 5.4, (4, 1.6))],
 'legs': [('arm', [.9, .4, 1.4], (.3, 1, .1), 3.0, (2, 3)), ('armin', [.6, .2, 1.4], (.6, -1, .1), 3.0, (2, 3)), ('hand', [1.08, .45, .12], (.6, 1, .5), .8, (2, 2)), ('foot', [.16, .18, .12], (.8, 1, .5), .8, (2, 2)), ('chest', [.8, 0, 2.0], (1, .5, -.2), 1.6, (2, 2)), ('rump', [0, 0, 1.8], (-1, .6, .2), 1.6, (2, 2))],
}
SETS['review'] = [('q', [1.75, 0, 2.45], (.75, 1, .10), 1, (4, 4), P(15.5, 85)), ('face', H(1.45, 0, .10), D(.55, 1, .12), 1, (4, 2), P(5.2)), ('fuzz', [1.2, 0, 2.55], (.5, 1, .2), 1, (3, 2), P(4)), ('low', [.6, 0, 1.0], (.5, 1, .12), 1, (3, 3), P(6))]
SETS['headx'] = SETS['head']
