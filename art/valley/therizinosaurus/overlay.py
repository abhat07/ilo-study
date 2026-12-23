"""Lay the side silhouette over the size drawing. python overlay.py BUILD DRAWING OUT.png  (1920 px wide, 160.3 px = 1 m; the yellow animal's hip joint at x 1200, ground at y 873)"""
import sys, numpy as np
from PIL import Image, ImageDraw
D, ref, out = sys.argv[1:4]; im = Image.open(ref).convert('RGB'); s = im.width / 1920; ov = Image.new('L', im.size, 0); d = ImageDraw.Draw(ov); k = 160.3 * s
for n in ('skin', 'claw', 'vane'):
    q = np.load(f'{D}/{n}.npz'); P = np.c_[1200 * s - q['V'][:, 0] * k, 873 * s - q['V'][:, 2] * k]
    if n == 'skin': [d.point(tuple(p), 255) for p in P[::3]]
    else: [d.polygon([tuple(p) for p in P[f]], 130) for f in q['F'][::5]]
a = np.asarray(im).astype(float); m = np.asarray(ov)[..., None] / 255.; Image.fromarray((a * (1 - .6 * m) + np.array([200, 30, 60]) * .6 * m).astype('u1')).resize((1600, int(1600 * im.height / im.width))).save(out)
