"""For animals sculpted larger than life: weld seams for skin weights, and shrink a finished file."""
import json, struct, numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components


def welded(P, F):
    """One point per place, so the two sides of a texture seam always agree. Returns first index, inverse and connected piece of every point."""
    _, first, inv = np.unique(np.round(P / 2e-5).astype(np.int64), axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); f = inv[F]
    return first, inv, connected_components(coo_matrix((np.ones(f.size), (f.ravel(), np.roll(f, 1, 1).ravel())), (len(first),) * 2), False)[1][inv]


def shrink(src, dst, k):
    """The same file with every point k times as far from the origin; nothing else changes."""
    b = bytearray(open(src, 'rb').read()); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); o = 28 + n
    for p in j['meshes'][0]['primitives']:
        a = j['accessors'][p['attributes']['POSITION']]; v = j['bufferViews'][a['bufferView']]; s = o + v.get('byteOffset', 0) + a.get('byteOffset', 0); q = (np.frombuffer(bytes(b[s:s + a['count'] * 12]), '<f4') * k).astype('<f4'); b[s:s + a['count'] * 12] = q.tobytes(); q = q.reshape(-1, 3); a['min'], a['max'] = q.min(0).tolist(), q.max(0).tolist()
    t = json.dumps(j, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4); open(dst, 'wb').write(b'glTF' + struct.pack('<II', 2, 20 + len(t) + len(b) - 20 - n) + struct.pack('<I', len(t)) + b'JSON' + t + bytes(b[20 + n:]))
