"""Compare our side outline with the skeletal's: python overlay.py SKIN.npz SILHOUETTE.npy OUT.png (silhouette is measured from the drawing and kept out of git)."""
import sys, numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ni
V = np.load(sys.argv[1]); F, V = V['F'], V['V']
sil = np.load(sys.argv[2]); S, G, X0, HIP = 333.5, 933, 44, 3.727
H, W = sil.shape
px = np.c_[(HIP - V[:, 0]) * S + X0, G - V[:, 2] * S]
im = Image.new('L', (W, H)); d = ImageDraw.Draw(im)
for t in px[F[::1]][:: max(1, len(F) // 900000)]: d.polygon([tuple(p) for p in t], fill=255)
m = ni.binary_closing(np.array(im) > 0, iterations=3)
e = lambda a: ni.binary_dilation(a ^ ni.binary_erosion(a, iterations=2))
o = np.full((H, W, 3), 255, np.uint8)
o[m] = (222, 219, 212); o[sil & ~m] = (246, 200, 190)
o[e(sil)] = (200, 60, 40); o[e(m)] = (40, 60, 90)
im = Image.fromarray(o); dr = ImageDraw.Draw(im)
dr.text((1500, 20), 'Red: outline measured from Hartman skeletal (mid-stride, jaws wide). Blue/grey: this model, neutral stance.', fill=(60, 60, 60), font_size=26)
im.resize((W * 2 // 3, H * 2 // 3), 3).save(sys.argv[3])
for d_ in (1.0, 1.3, 1.6, 2.0, 2.3, 2.7, 3.0, 3.5, 4.0, 4.5, 5, 5.5, 6, 7, 8):
    x = int(d_ * S + X0); q = lambda a: ((G - np.where(a[:, x])[0].min()) / S, (G - np.where(a[:, x])[0].max()) / S)
    a, b = q(sil), q(m); print(d_, 'top', round(b[0] - a[0], 3), 'bottom', round(b[1] - a[1], 3))
