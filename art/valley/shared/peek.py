"""Two-second grey preview without Blender, for shape work: python peek.py OUT.jpg BUILDDIR --set body [--only a,b] [--px 300]"""
import os, argparse, numpy as np
from numba import njit
from PIL import Image
from sdf import normals


@njit(cache=True)
def raster(X, F, S, C, W, H):
    Z = np.full((H, W), -1e9); O = np.full((H, W, 3), .72)
    for f in range(len(F)):
        a, b, c = F[f]; ax, ay, bx, by, cx, cy = X[a, 0], X[a, 1], X[b, 0], X[b, 1], X[c, 0], X[c, 1]
        A = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
        if abs(A) < 1e-9: continue
        for j in range(max(0, int(np.ceil(min(ay, by, cy)))), min(H - 1, int(np.floor(max(ay, by, cy)))) + 1):
            for i in range(max(0, int(np.ceil(min(ax, bx, cx)))), min(W - 1, int(np.floor(max(ax, bx, cx)))) + 1):
                u = ((bx - i) * (cy - j) - (by - j) * (cx - i)) / A; v = ((cx - i) * (ay - j) - (cy - j) * (ax - i)) / A; w = 1 - u - v
                if u < -1e-9 or v < -1e-9 or w < -1e-9: continue
                z = u * X[a, 2] + v * X[b, 2] + w * X[c, 2]
                if z > Z[j, i]:
                    Z[j, i] = z; s = u * S[a] + v * S[b] + w * S[c]
                    for k in range(3): O[j, i, k] = (u * C[a, k] + v * C[b, k] + w * C[c, k]) * s
    return O


def view(P, N, C, F, at, d, scale, W, H):
    d = np.asarray(d, float); d /= np.linalg.norm(d); r = np.cross([0, 0, 1.], d); r /= np.linalg.norm(r); u = np.cross(d, r)
    k = 2 * max(W, H) / scale; q = P - at; X = np.stack([(q @ r) * k + W, H - (q @ u) * k, q @ d], 1)
    l = np.array([-.75, .62, .45]); n = np.stack([N @ r, N @ u, N @ d], 1)
    s = .10 + .86 * np.clip(n @ (l / np.linalg.norm(l)), 0, 1) + .14 * np.clip(n[:, 0], 0, 1) + .08 * np.clip(n[:, 2], 0, 1)
    O = raster(X, F[(N[F[:, 0]] @ d > -.3)], s, C, 2 * W, 2 * H)
    O = O.reshape(H, 2, W, 2, 3).mean((1, 3))
    return Image.fromarray((np.clip(O, 0, 1) ** .6 * 255).astype('u1'))


if __name__ == '__main__':
    from views import SETS
    a = argparse.ArgumentParser(); a.add_argument('out'); a.add_argument('dir'); a.add_argument('--set', default='body'); a.add_argument('--only', default=''); a.add_argument('--px', type=int, default=260); a = a.parse_args()
    P, N, C, T, n0 = [], [], [], [], 0
    for n, c in (('skin', .43), ('eye', .06), ('claw', .32), ('tongue', .35), ('tooth', .62), ('vane', .43)):
        if n in ('tooth', 'vane') and not os.path.exists(f'{a.dir}/{n}.npz'): continue
        m = np.load(f'{a.dir}/{n}.npz'); V, F = m['V'].astype(float), m['F'].astype(np.int64)
        P.append(V); N.append(normals(V, F)); T.append(F + n0); n0 += len(V); C.append(m['C'][:, :3].astype(float) if 'C' in m.files else np.full((len(V), 3), c))
    P, N, C, T = map(np.vstack, (P, N, C, T))
    im = [view(P, N, C, T, *v[1:4], int(v[4][0] * a.px), int(v[4][1] * a.px)) for v in SETS[a.set] if not a.only or v[0] in a.only.split(',')]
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
