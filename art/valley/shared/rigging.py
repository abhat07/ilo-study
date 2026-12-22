"""Shared by every animal's rig.py: reading the game file, spreading weights over the skin, eyelids, and writing the skeleton back in."""
import json, struct, numpy as np
from scipy.sparse import coo_matrix, diags
from scipy.sparse.linalg import splu
from skin import smoothstep as S


def read(path):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); return j, b[20 + n + 8:]


def acc(j, B, i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; dt = {5126: '<f4', 5123: '<u2', 5125: '<u4', 5121: 'u1'}[a['componentType']]
    c = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
    return np.frombuffer(B, dt, a['count'] * c, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, c) if c > 1 else np.frombuffer(B, dt, a['count'], v.get('byteOffset', 0) + a.get('byteOffset', 0))


def load(path):
    """Points in model space with one index list; prim says which of the three materials."""
    j, B = read(path); P, N, F, M, o = [], [], [], [], 0
    for k, p in enumerate(j['meshes'][0]['primitives']):
        v = acc(j, B, p['attributes']['POSITION']); P.append(v); N.append(acc(j, B, p['attributes']['NORMAL'])); F.append(acc(j, B, p['indices']).astype(int).reshape(-1, 3) + o); M.append(np.full(len(v), k)); o += len(v)
    f = lambda q: np.vstack(q).astype(float)[:, [0, 2, 1]] * [1, -1, 1]
    return f(P), f(N), np.vstack(F), np.concatenate(M)


class Diffuse:
    """Smooth a value over the skin surface (never through the air), sig metres."""
    def __init__(s, V, F):
        n = len(V); a, b, c = V[F].transpose(1, 0, 2); I, J, W = [], [], []
        for p, q, r, i, k in ((a, b, c, 0, 1), (b, c, a, 1, 2), (c, a, b, 2, 0)):
            u, v = p - r, q - r; w = (u * v).sum(1) / np.maximum(np.linalg.norm(np.cross(u, v), axis=1), 1e-9) / 2; w = np.clip(w, .02, 5)
            I += [F[:, i], F[:, k]]; J += [F[:, k], F[:, i]]; W += [w, w]
        A = coo_matrix((np.concatenate(W), (np.concatenate(I), np.concatenate(J))), (n, n)).tocsr()
        s.L = diags(np.asarray(A.sum(1)).ravel()) - A
        ar = np.linalg.norm(np.cross(b - a, c - a), axis=1) / 6; s.m = np.maximum(np.bincount(F.ravel(), np.repeat(ar, 3), n), 1e-9)
    def __call__(s, w, sig):
        sig = np.broadcast_to(sig, len(s.m)); g = diags(sig); M = diags(s.m)
        lu = splu((M + g @ s.L @ g).tocsc()); return lu.solve(s.m[:, None] * w if w.ndim > 1 else s.m * w)


def chain(s, piv, r):
    """Weights along a chain: joint i takes over at piv[i], fading across +-r[i]. Column 0 is whatever lies before the first joint."""
    T = np.stack([np.ones_like(s)] + [S(p - q, p + q, s) for p, q in zip(piv, r)], 1); T = np.minimum.accumulate(T, 1)
    return T - np.c_[T[:, 1:], np.zeros(len(s))]


def hat(f, n):
    """Split a 0..1 turn fraction between n+1 joints that turn 0, 1/n .. 1 of the way."""
    x = np.clip(f, 0, 1) * n; return np.stack([np.clip(1 - np.abs(x - i), 0, 1) for i in range(n + 1)], 1)


def top4(W):
    W = np.where(W < .004, 0, W); o = np.argsort(-W, 1, kind='stable')[:, :4]; w = np.take_along_axis(W, o, 1); lost = 1 - w.sum(1) / W.sum(1); w /= w.sum(1)[:, None]
    q = np.floor(w * 255 + .5).astype(int); q[:, 0] += 255 - q.sum(1); o = np.where(q > 0, o, 0); print('dropped by the 4-joint limit: worst %.3f, over 5%%: %d points' % (lost.max(), (lost > .05).sum()))
    return o.astype('u1'), q.astype('u1')


def gl(p): return [round(float(p[0]), 6), round(float(p[2]), 6), round(float(-p[1]), 6)]


def eyelids(P, M, UV, J, ER, tilt):
    """A slice of a ball just outside each eye, tucked up under the brow. Its joint swings it down for a blink. Coloured from the skin above the eye. ER = eye radius, tilt = how far the skull is tipped nose down, degrees."""
    f = np.array([np.cos(np.radians(tilt)), 0, -np.sin(np.radians(tilt))]); up = np.array([-f[2], 0, f[0]]); R = ER * 1.075; na, ne = 11, 8
    eye = np.array([j[2] for j in J if j[0] == 'eyeL'][0]); hd = np.where(M == 1)[0]; near = hd[np.argmin(np.linalg.norm(P[hd] - (eye + up * ER * 1.75 + [0, .004, 0]), axis=1))]
    a, e = np.meshgrid(np.radians(np.linspace(-68, 68, na)), np.radians(np.linspace(46, 128, ne))); n = np.cos(a)[..., None] * (np.cos(e)[..., None] * [0, 1, 0] + np.sin(e)[..., None] * up) + np.sin(a)[..., None] * f
    n = n.reshape(-1, 3); uv = UV[near] + np.stack([a / 68, (e - e.mean()) / 40], -1).reshape(-1, 2) * .25; i = np.array([[q * na + c, q * na + c + 1, (q + 1) * na + c, (q + 1) * na + c + 1] for q in range(ne - 1) for c in range(na - 1)]); F = np.vstack([i[:, [0, 1, 2]], i[:, [1, 3, 2]]])
    if (np.cross(n[F[0, 1]] - n[F[0, 0]], n[F[0, 2]] - n[F[0, 0]]) @ n[F[0, 0]]) < 0: F = F[:, ::-1]
    m = np.array([1, -1, 1]); V = eye + n * R; return np.vstack([V, V * m]), np.vstack([n, n * m]), np.vstack([uv, uv]), np.vstack([F, F[:, ::-1] + len(V)]), len(V)


def write(src, dst, J, O, Q, M, animal, ER, tilt, drop=None, caps=None):
    """drop: optional mask of triangles to leave out of the walking copy. caps: triangles that close the holes this leaves, as (points, normals, model point each one moves with, model point it takes its colour from, faces)."""
    j, B = read(src); pr = j['meshes'][0]['primitives']; out = bytearray(); views, accs = [], []; ix = {c[0]: i for i, c in enumerate(J)}
    def view(b, **k):
        while len(out) % 4: out.append(0)
        views.append(dict(buffer=0, byteOffset=len(out), byteLength=len(b), **k)); out.extend(b); return len(views) - 1
    def add(a, ct, ty, t=34962, **k): accs.append(dict(bufferView=view(a.tobytes(), **({'target': t} if t else {})), componentType=ct, count=len(a), type=ty, **k)); return len(accs) - 1
    P, _, _, _ = load(src); uv = np.vstack([acc(j, B, p['attributes']['TEXCOORD_0']) for p in pr]); lV, lN, lU, lF, half = eyelids(P, M, uv, J, ER, tilt); fl = lambda v: (v[:, [0, 2, 1]] * [1, 1, -1]).astype('<f4')
    ends = np.cumsum([j['accessors'][p['indices']]['count'] // 3 for p in pr]); keep = [np.ones(e, bool) if drop is None else ~q for e, q in zip(np.diff(ends, prepend=0), np.split(drop if drop is not None else np.zeros(ends[-1], bool), ends[:-1]))]
    for k, p in enumerate(pr):
        a = [acc(j, B, p['attributes'][n]) for n in ('POSITION', 'NORMAL', 'TEXCOORD_0')]; f = acc(j, B, p['indices']).reshape(-1, 3)[keep[k]].ravel(); o, q = O[M == k], Q[M == k]
        if k == 1:
            n = len(a[0]); a = [np.vstack([a[0], fl(lV)]), np.vstack([a[1], fl(lN)]), np.vstack([a[2], lU.astype('<f4')])]; f = np.r_[f, (lF + n).ravel()].astype('<u2')
            lj = np.zeros((len(lV), 4), 'u1'); lj[:half, 0], lj[half:, 0] = ix['lidL'], ix['lidR']; lw = np.zeros_like(lj); lw[:, 0] = 255; o, q = np.vstack([o, lj]), np.vstack([q, lw])
            if caps: cV, cN, cw, cc, cF = caps; n = len(a[0]); a = [np.vstack([a[0], fl(cV)]), np.vstack([a[1], fl(cN)]), np.vstack([a[2], uv[cc].astype('<f4')])]; f = np.r_[f, (cF + n).ravel()].astype('<u2'); o, q = np.vstack([o, O[cw]]), np.vstack([q, Q[cw]])
        p['attributes'] = dict(POSITION=add(a[0], 5126, 'VEC3', min=a[0].min(0).tolist(), max=a[0].max(0).tolist()), NORMAL=add(a[1], 5126, 'VEC3'), TEXCOORD_0=add(a[2], 5126, 'VEC2'), JOINTS_0=add(o, 5121, 'VEC4'), WEIGHTS_0=add(q, 5121, 'VEC4', normalized=True)); p['indices'] = add(f, 5123, 'SCALAR', 34963)
    pics = []
    for im in j['images']: v = j['bufferViews'][im['bufferView']]; b = B[v['byteOffset']:v['byteOffset'] + v['byteLength']]; pics.append(b); im['bufferView'] = view(b)
    pos = {c[0]: np.array(c[2]) for c in J}; o = len(j['nodes'])
    for name, par, q in J: j['nodes'].append(dict(name=name, translation=gl(np.array(q) - (pos[par] if par else 0))))
    for name, par, q in J:
        if par: j['nodes'][o + ix[par]].setdefault('children', []).append(o + ix[name])
    ib = np.tile(np.eye(4, dtype='<f4'), (len(J), 1, 1)); ib[:, 3, :3] = [[-c for c in gl(q)] for _, _, q in J]
    j['skins'] = [dict(name=animal, joints=[o + i for i in range(len(J))], inverseBindMatrices=add(ib.astype('<f4'), 5126, 'MAT4', None), skeleton=o)]
    j['nodes'][0]['skin'] = 0; j['scenes'][0]['nodes'] = [0, o]; j['bufferViews'], j['accessors'] = views, accs
    while len(out) % 4: out.append(0)
    j['buffers'][0]['byteLength'] = len(out); t = json.dumps(j, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4)
    open(dst, 'wb').write(b'glTF' + struct.pack('<II', 2, 28 + len(t) + len(out)) + struct.pack('<I', len(t)) + b'JSON' + t + struct.pack('<I', len(out)) + b'BIN\0' + bytes(out))
    # nothing approved may change: same points, normals, texture layout, faces and picture bytes as the source
    j0, B0 = read(src); j2, B2 = read(dst)
    for p0, p2, kp in zip(j0['meshes'][0]['primitives'], j2['meshes'][0]['primitives'], keep):
        for q0, q2 in [(p0['attributes'][n], p2['attributes'][n]) for n in p0['attributes']]: x, y = acc(j0, B0, q0), acc(j2, B2, q2); assert (x == y[:len(x)]).all(), 'model changed'
        x = acc(j0, B0, p0['indices']).reshape(-1, 3)[kp]; assert (x.ravel() == acc(j2, B2, p2['indices'])[:x.size]).all(), 'model changed'
    for im, b in zip(j2['images'], pics): v = j2['bufferViews'][im['bufferView']]; assert B2[v['byteOffset']:v['byteOffset'] + v['byteLength']] == b, 'picture changed'
    json.dump([dict(name=n, parent=ix[p] if p else -1, pos=gl(q)) for n, p, q in J], open(dst[:-4] + '-joints.json', 'w'))     # for the walk test
    print('joints', len(J), 'size', round((28 + len(t) + len(out)) / 1e6, 2), 'MB; shape and pictures identical, plus', len(lF), 'eyelid triangles', *([] if drop is None else ['and without', int(drop.sum())]))
