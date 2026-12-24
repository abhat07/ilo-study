"""Lay the side silhouette over the skeletal. python overlay.py BUILD DRAWING OUT.png  (1920 px wide; 1 px = .004536 here; hip joint at x 912, y 735). The legs differ (the drawing is mid-stride), the tail is carried straighter, and the head is a grown animal's."""
import sys, numpy as np
from PIL import Image, ImageDraw
D, ref, out = sys.argv[1:4]; im = Image.open(ref).convert('RGB'); s = im.width / 1920; ov = Image.new('L', im.size, 0); d = ImageDraw.Draw(ov); k = s / .004536
for n in ('skin', 'claw', 'vane'):
    q = np.load(f'{D}/{n}.npz'); P = np.c_[912 * s - q['V'][:, 0] * k, 735 * s - (q['V'][:, 2] - 1.92) * k]
    if n == 'skin': [d.point(tuple(p), 255) for p in P[::3]]
    else: [d.polygon([tuple(p) for p in P[f]], 130) for f in q['F'][::5]]
a = np.asarray(im).astype(float); m = np.asarray(ov)[..., None] / 255.; Image.fromarray((a * (1 - .6 * m) + np.array([200, 30, 60]) * .6 * m).astype('u1')).resize((1600, int(1600 * im.height / im.width))).save(out)
