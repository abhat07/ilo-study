"""Turn rendered PNG sheets into the small webp files the page loads.   python pack.py leaf DIR | tile DIR NAME
Leaves: colour spreads outwards under the clear parts first, or every leaf gets a dark rim at a distance."""
import sys, os, numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt
H = os.path.dirname(os.path.abspath(__file__)); D = sys.argv[2]
def save(a, name, q): Image.fromarray(a).save(f'{H}/{name}.webp', quality=q, method=6, exact=True); print(name, os.path.getsize(f'{H}/{name}.webp') // 1024, 'KB')
if sys.argv[1] == 'leaf':
    c, n = (np.array(Image.open(f'{D}/leaf-{k}.png')) for k in ('colour', 'normal')); i = distance_transform_edt(c[..., 3] < 200, return_distances=False, return_indices=True)
    save(np.dstack([c[..., :3][tuple(i)], c[..., 3]]), 'leaf-colour', 84); save(n[..., :3][tuple(i)], 'leaf-normal', 80)
else:
    for k, q in (('colour', 82), ('normal', 84)): save(np.array(Image.open(f'{D}/{sys.argv[3]}-{k}.png').convert('RGB')), f'{sys.argv[3]}-{k}', q)
