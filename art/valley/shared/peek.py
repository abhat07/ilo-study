"""Two-second grey preview without Blender, for shape work: python peek.py OUT.jpg BUILDDIR --set body [--only a,b] [--px 300]"""
import sys, argparse, numpy as np
from PIL import Image
from sdf import normals


def view(P, N, C, at, d, scale, W, H):
    d = np.asarray(d, float); d /= np.linalg.norm(d); r = np.cross([0, 0, 1.], d); r /= np.linalg.norm(r); u = np.cross(d, r)
    k = max(W, H) / scale; q = P - at; x, y, z = (q @ r) * k + W / 2, H / 2 - (q @ u) * k, q @ d
    f = (N @ d) > -.05; l = np.array([-.75, .62, .45]); n = np.stack([N @ r, N @ u, N @ d], 1)
    s = .16 + .80 * np.clip(n @ (l / np.linalg.norm(l)), 0, 1) + .14 * np.clip(n[:, 0], 0, 1) + .08 * n[:, 2]
    I = np.full(W * H, -1e9); O = np.full((W * H, 3), .72)
    for a in (0, 1):
        for b in (0, 1):
            i, j = np.floor(x + a * .5).astype(int), np.floor(y + b * .5).astype(int); ok = np.where(f & (i >= 0) & (i < W) & (j >= 0) & (j < H))[0]
            ok = ok[np.argsort(z[ok])]; g = j[ok] * W + i[ok]; last = np.unique(g[::-1], return_index=True); w = ok[::-1][last[1]]; t = z[w] > I[last[0]]
            I[last[0][t]] = z[w[t]]; O[last[0][t]] = (C[w[t]] * s[w[t], None])
    return Image.fromarray((np.clip(O, 0, 1).reshape(H, W, 3) ** .6 * 255).astype('u1'))


if __name__ == '__main__':
    from views import SETS
    a = argparse.ArgumentParser(); a.add_argument('out'); a.add_argument('dir'); a.add_argument('--set', default='body'); a.add_argument('--only', default=''); a.add_argument('--px', type=int, default=260); a = a.parse_args()
    P, N, C = [], [], []
    for n, c in (('skin', .62), ('eye', .12), ('claw', .45), ('tongue', .5)):
        m = np.load(f'{a.dir}/{n}.npz'); V, F = m['V'].astype(float), m['F']
        P.append(V); N.append(normals(V, F)); C.append(m['C'][:, :3] if 'C' in m.files else np.full((len(V), 3), c * .7))
        for w in ((1 / 3, 1 / 3, 1 / 3),):   # extra points close the gaps
            P.append(np.einsum('j,ijk->ik', w, V[F])); q = np.einsum('j,ijk->ik', w, N[0 if n == 'skin' else -1][F] if n == 'skin' else normals(V, F)[F]); N.append(q / (np.linalg.norm(q, axis=1)[:, None] + 1e-9)); C.append(np.einsum('j,ijk->ik', w, C[0][F]) if n == 'skin' else np.full((len(F), 3), c * .7))
    P, N, C = np.vstack(P), np.vstack(N), np.vstack(C)
    im = [view(P, N, C, *v[1:4], int(v[4][0] * a.px), int(v[4][1] * a.px)) for v in SETS[a.set] if not a.only or v[0] in a.only.split(',')]
    rows, cur, x = [], [], 0
    for i in im:
        if cur and x + i.width > a.px * 6: rows.append(cur); cur, x = [], 0
        cur.append(i); x += i.width
    rows.append(cur); S = Image.new('RGB', (max(sum(i.width for i in r) for r in rows), sum(max(i.height for i in r) for r in rows)), (60, 60, 60)); y = 0
    for r in rows:
        x = 0
        for i in r: S.paste(i, (x, y)); x += i.width
        y += max(i.height for i in r)
    S.save(a.out, quality=88)
