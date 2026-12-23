"""Lay the side silhouette over the skeletal, to check proportions. python overlay.py BUILD SKELETAL OUT.png  (skeletal: 1920 px wide, 964 px = 1 m, hip joint at x 815, ground at y 635)"""
import sys, numpy as np
from PIL import Image, ImageDraw
from body import LIFE
D, ref, out = sys.argv[1:4]; im = Image.open(ref).convert('RGB'); s = im.width / 1920; ov = Image.new('L', im.size, 0); d = ImageDraw.Draw(ov); k = 964 * LIFE * s
for n in ('skin', 'claw', 'vane'):
    q = np.load(f'{D}/{n}.npz'); P = np.c_[815 * s - q['V'][:, 0] * k, 635 * s - q['V'][:, 2] * k]
    if n == 'skin': [d.point(tuple(p), 255) for p in P]
    else: [d.polygon([tuple(p) for p in P[f]], 130) for f in q['F'][::3]]
a = np.asarray(im).astype(float); m = np.asarray(ov)[..., None] / 255.; Image.fromarray((a * (1 - .45 * m) + np.array([40, 120, 220]) * .45 * m).astype('u1')).resize((1600, int(1600 * im.height / im.width))).save(out)
