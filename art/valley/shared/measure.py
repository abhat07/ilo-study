"""Skin the game file with poses from dump.mjs and measure it: foot slide, sinking, worst squeezed skin.   python measure.py rigged.glb poses.json ..."""
import sys, json, numpy as np
from rigging import read, acc


def qmat(q): x, y, z, w = np.moveaxis(np.asarray(q, float), -1, 0); return np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], -1).reshape(*x.shape, 3, 3)


class Skin:
    """glTF space: x forward, y up, z right. Same maths as the browser."""
    def __init__(s, path):
        j, B = read(path); pr = j['meshes'][0]['primitives']; g = lambda k: np.vstack([acc(j, B, p['attributes'][k]) for p in pr]).astype(float); o = np.r_[0, np.cumsum([j['accessors'][p['attributes']['POSITION']]['count'] for p in pr])]
        s.P, s.N, s.J, s.W = g('POSITION'), g('NORMAL'), g('JOINTS_0').astype(int), g('WEIGHTS_0') / 255; s.F = np.vstack([acc(j, B, p['indices']).astype(int).reshape(-1, 3) + o[k] for k, p in enumerate(pr)]); s.body = o[2]
        s.names = [j['nodes'][n]['name'] for n in j['skins'][0]['joints']]; s.rest = -acc(j, B, j['skins'][0]['inverseBindMatrices'])[:, 12:15].astype(float)
    def pose(s, fr, idx=None, normals=False):
        R = qmat(fr['q']); p = np.array(fr['p']); R_ = R * np.array(fr['s'])[:, None, :]; i = slice(None) if idx is None else idx; P, J, W = s.P[i], s.J[i], s.W[i]
        V = np.einsum('nk,nkij,nkj->ni', W, R_[J], P[:, None] - s.rest[J]) + np.einsum('nk,nki->ni', W, p[J])
        if not normals: return V
        n = np.einsum('nk,nkij,nj->ni', W, R[J], s.N[i]); return V, n / np.linalg.norm(n, axis=1)[:, None]


def world(fr, V): c, s = np.cos(fr['h']), np.sin(fr['h']); return np.c_[fr['x'] + V[:, 0] * c + V[:, 2] * s, V[:, 1], fr['z'] - V[:, 0] * s + V[:, 2] * c]


if __name__ == '__main__':
    from checks import FEET, SKIN
    import checks; SOLE, SPECK = getattr(checks, 'SOLE', .012), getattr(checks, 'SPECK', 2e-5)     # a small animal sets its own
    k = Skin(sys.argv[1]); near = [f(k.P) & (k.P[:, 1] < .6) for f in FEET]; foot = [np.where(f(k.P) & (k.P[:, 1] < SOLE))[0] for f in FEET]; low = np.where(np.any(near, 0))[0]; nf = len(foot)
    F = k.F[(k.F < k.body).all(1)]; ar = lambda V, f: np.linalg.norm(np.cross(V[f[:, 1]] - V[f[:, 0]], V[f[:, 2]] - V[f[:, 0]]), axis=1); zone = {}
    for n, t in SKIN.items(): z = F[t(k.P[F]).all(1)]; a0 = ar(k.P, z); ok = a0 > SPECK; zone[n] = z[ok], a0[ok]
    for path in sys.argv[2:]:
        fr = json.load(open(path))['frames']; tot = [[] for _ in foot]; sink = 0; last = [None] * nf; run = [0] * nf
        for f in fr:
            V = world(f, k.pose(f, low)); sink = min(sink, V[:, 1].min())
            for i in range(nf):
                Q = world(f, k.pose(f, foot[i])); on = Q[:, 1] < SOLE                    # sole points touching the ground now and in the last frame should not have moved
                if last[i] is not None and f['plant'][i]:
                    b = on & last[i][1]
                    if b.sum() > 3: run[i] += np.median(np.linalg.norm((Q - last[i][0])[b][:, [0, 2]], axis=1))
                if not f['plant'][i] and run[i]: tot[i].append(run[i]); run[i] = 0
                last[i] = (Q, on)
        for i in range(nf): tot[i] += [run[i]] if run[i] else []
        s = sum(tot, []); r_ = {n: [] for n in zone}; up = max(nf - sum(f['plant']) for f in fr)
        for f in fr[len(fr) // 3::max(1, len(fr) // 40)]:
            V = k.pose(f)
            for n, (z, a0) in zone.items(): r_[n].append(ar(V, z) / a0)
        skin = ' | '.join(f"{n} skin area x{np.percentile(r, .1):.2f}..x{np.percentile(r, 99.9):.2f} worst x{np.min(r):.2f}" for n, r in r_.items())
        print(path.split('/')[-1], f"slide per planted step: mean {np.mean(s)*1000:.1f} mm, worst {max(s)*1000:.1f} mm over {len(s)} (by foot {[float(round(max(t, default=0)*1000, 1)) for t in tot]}) | most feet up at once {up} | deepest sink {sink*1000:.0f} mm | over-reach {max(f['over'] for f in fr)*1000:.0f} mm | {skin} | speed end {fr[-1]['v']:.2f}")
