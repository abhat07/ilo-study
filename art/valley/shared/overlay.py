"""Compare our side outline with the skeletal's: python overlay.py SKIN.npz SILHOUETTE.npy OUT.png (silhouette is measured from the drawing and kept out of git)."""
import sys, numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ni
V = np.load(sys.argv[1]); F, V = V['F'], V['V']
from views import OVERLAY
sil = np.load(sys.argv[2]); S, G, X0, AT = OVERLAY
H, W = sil.shape
px = np.c_[X0 - V[:, 0] * S, G - V[:, 2] * S]
im = Image.new('L', (W, H)); d = ImageDraw.Draw(im)
for t in px[F[::1]][:: max(1, len(F) // 900000)]: d.polygon([tuple(p) for p in t], fill=255)
m = ni.binary_closing(np.array(im) > 0, iterations=3)
e = lambda a: ni.binary_dilation(a ^ ni.binary_erosion(a, iterations=2))
o = np.full((H, W, 3), 255, np.uint8)
o[m] = (222, 219, 212); o[sil & ~m] = (246, 200, 190)
o[e(sil)] = (200, 60, 40); o[e(m)] = (40, 60, 90)
im = Image.fromarray(o); dr = ImageDraw.Draw(im)
dr.text((W - 1000, 20), getattr(__import__('views'), 'CREDIT', 'Red: outline measured from Hartman skeletal (mid-stride). Blue/grey: this model, neutral stance.'), fill=(60, 60, 60), font_size=26)
im.resize((W * 2 // 3, H * 2 // 3), 3).save(sys.argv[3])
for d_ in AT:
    x = int(X0 - d_ * S); q = lambda a: ((G - np.where(a[:, x])[0].min()) / S, (G - np.where(a[:, x])[0].max()) / S)
    a, b = q(sil), q(m); print(d_, 'top', round(b[0] - a[0], 3), 'bottom', round(b[1] - a[1], 3))
