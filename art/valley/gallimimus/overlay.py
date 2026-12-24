"""Lay the side silhouette over the size drawing. python overlay.py BUILD DRAWING OUT.png  (1920 px wide; 255.5 px = 1 m of life, so 159.7 px a metre here; hip joint at x 1010, ground at y 845)"""
import sys, numpy as np
from PIL import Image, ImageDraw
D, ref, out = sys.argv[1:4]; im = Image.open(ref).convert('RGB'); s = im.width / 1920; ov = Image.new('L', im.size, 0); d = ImageDraw.Draw(ov); k = 159.7 * s
for n in ('skin', 'claw', 'vane'):
    q = np.load(f'{D}/{n}.npz'); P = np.c_[1010 * s - q['V'][:, 0] * k, 845 * s - q['V'][:, 2] * k]
    if n == 'skin': [d.point(tuple(p), 255) for p in P[::3]]
    else: [d.polygon([tuple(p) for p in P[f]], 130) for f in q['F'][::5]]
a = np.asarray(im).astype(float); m = np.asarray(ov)[..., None] / 255.; Image.fromarray((a * (1 - .6 * m) + np.array([200, 30, 60]) * .6 * m).astype('u1')).resize((1600, int(1600 * im.height / im.width))).save(out)
