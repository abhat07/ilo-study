"""Two small tiles made from noise alone: bark (furrows running up the trunk) and water ripples.   python bark.py"""
import os, numpy as np
from PIL import Image
H = os.path.dirname(os.path.abspath(__file__))
def fbm(h, w, fx, fy, oct, gain, seed):
    r = np.random.default_rng(seed); kx, ky = np.meshgrid(np.fft.fftfreq(w, 1 / w) / fx, np.fft.fftfreq(h, 1 / h) / fy); q = np.hypot(kx, ky); n = np.fft.ifft2(np.fft.fft2(r.normal(size=(h, w))) * np.where(q < .7, 0, np.maximum(q, .7) ** (-1 - gain)) * (q < 2 ** oct)).real; return n / n.std()
def normal(z, k): dx = (np.roll(z, -1, 1) - np.roll(z, 1, 1)) * k; dy = (np.roll(z, -1, 0) - np.roll(z, 1, 0)) * k; n = np.dstack([-dx, dy, np.ones_like(z)]); return ((n / np.linalg.norm(n, axis=2, keepdims=True) * .5 + .5) * 255).astype('u1')
def save(a, n, q): Image.fromarray(a).save(f'{H}/{n}.webp', quality=q, method=6); print(n, os.path.getsize(f'{H}/{n}.webp') // 1024, 'KB')
h, w = 1024, 512; a, b, c = fbm(h, w, 7, 1.6, 4, .5, 1), fbm(h, w, 16, 5, 4, .3, 2), fbm(h, w, 60, 40, 3, .1, 3)
ridge = np.clip(1 - np.abs(a + .25 * b) * 1.05, 0, 1) ** 2.2; z = -ridge * 1.0 + .16 * b + .07 * c; t = np.clip(.5 + .3 * b + .12 * c, 0, 1)[..., None]
col = (np.array([.155, .105, .072]) * (1 - t) + np.array([.33, .255, .195]) * t) * (1 - .78 * ridge[..., None]); moss = np.clip(fbm(h, w, 3, 2, 4, .6, 9) - 1.1, 0, 1)[..., None] * .5; col = col * (1 - moss) + np.array([.10, .125, .045]) * moss
save((np.clip(col, 0, 1) ** (1 / 2.2) * 255).astype('u1'), 'bark-colour', 80); save(normal(z, 1.5), 'bark-normal', 80)
r = fbm(512, 512, 7, 7, 4, .55, 5); save(normal(r, 1.6), 'ripple-normal', 86)
