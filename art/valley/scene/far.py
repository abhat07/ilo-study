"""Light copies of an animal for the distance: same joints, same weights, same pictures, fewer triangles. The approved file is only read.
python far.py ANIMAL-walk.glb OUT-far.glb [triangles]     (Blender only thins the mesh; it never sees the skeleton)"""
import json, struct, subprocess, sys, tempfile, os, numpy as np
from scipy.spatial import cKDTree
B = '/Applications/Blender.app/Contents/MacOS/Blender'; T = {5126: 'f4', 5123: 'u2', 5125: 'u4', 5121: 'u1'}; W = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
THIN = r'''
import bpy, sys, numpy as np
f, o, keep = sys.argv[-3], sys.argv[-2], float(sys.argv[-1]); d = np.load(f); P, U, F, M = d['P'], d['U'], d['F'], d['M']
bpy.ops.wm.read_factory_settings(use_empty=True); me = bpy.data.meshes.new('m'); me.vertices.add(len(P)); me.vertices.foreach_set('co', P.astype('f4').ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.astype('i4').ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, 3, dtype='i4'))
for i in range(3): me.materials.append(bpy.data.materials.new(str(i)))
me.update(calc_edges=True); me.polygons.foreach_set('material_index', M.astype('i4')); uv = me.uv_layers.new(name='u'); uv.data.foreach_set('uv', U[F.ravel()].astype('f4').ravel()); me.shade_smooth()
ob = bpy.data.objects.new('m', me); bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob
w = ob.modifiers.new('w', 'WELD'); w.merge_threshold = 1e-5; q = ob.modifiers.new('d', 'DECIMATE'); q.ratio = keep; q.use_collapse_triangulate = True
e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); n = len(e.loops); g = lambda c, a, k, t: (lambda b: (c.foreach_get(a, b), b)[1])(np.empty(len(c) * k, t)).reshape(-1, k)
np.savez(o, P=g(e.vertices, 'co', 3, 'f4'), L=g(e.loops, 'vertex_index', 1, 'i4').ravel(), U=g(e.uv_layers[0].data, 'uv', 2, 'f4'), M=g(e.polygons, 'material_index', 1, 'i4').ravel()); print('>> triangles', len(e.polygons))
'''
src, out, want = sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 7000
b = open(src, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20 + n]); D = b[28 + n:]
def read(i):
    a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; k = W[a['type']]; size = k * np.dtype(T[a['componentType']]).itemsize; assert v.get('byteStride', size) == size
    r = np.frombuffer(D, T[a['componentType']], a['count'] * k, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, k); return (r / np.iinfo(r.dtype).max).astype('f4') if a.get('normalized') else r
prims = J['meshes'][0]['primitives']; A = {k: [read(p['attributes'][k]) for p in prims] for k in ('POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0')}; I = [read(p['indices']).reshape(-1, 3).astype('i8') for p in prims]
assert all(a.dtype == np.float32 for k in A if k != 'JOINTS_0' for a in A[k])
off = np.cumsum([0] + [len(p) for p in A['POSITION']]); F = np.concatenate([i + o for i, o in zip(I, off)]); M = np.repeat(np.arange(len(I)), [len(i) for i in I]); P, N, U, Jn, Wt = (np.concatenate(A[k]) for k in A)
with tempfile.TemporaryDirectory() as t:
    np.savez(t + '/a.npz', P=P, U=U, F=F, M=M); open(t + '/thin.py', 'w').write(THIN); r = subprocess.run([B, '-b', '-P', t + '/thin.py', '--', t + '/a.npz', t + '/b.npz', str(want / len(F))], capture_output=True, text=True); print(*[l for l in r.stdout.split('\n') if '>>' in l or 'rror' in l]); d = dict(np.load(t + '/b.npz'))
buf = b''; views, acc, new = [], [], []
def add(a, kind, target):
    global buf
    a = np.ascontiguousarray(a); views.append(dict(buffer=0, byteOffset=len(buf), byteLength=a.nbytes, target=target)); q = dict(bufferView=len(views) - 1, componentType={'f4': 5126, 'u2': 5123, 'u4': 5125, 'u1': 5121}[a.dtype.str[1:]], count=len(a), type=kind)
    if kind == 'VEC3' and target == 34962: q.update(min=a.min(0).tolist(), max=a.max(0).tolist())
    acc.append(q); buf += a.tobytes(); buf += b'\0' * (-len(buf) % 4); return len(acc) - 1
for m in range(len(I)):
    own = np.arange(off[m], off[m + 1]); face = np.repeat(d['M'] == m, 3); key = np.c_[d['L'][face], np.round(d['U'][face] * 65535).astype('i8')]; u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    p = d['P'][d['L'][face]][first].astype('f4'); uv = d['U'][face][first].astype('f4'); dist, near = cKDTree(P[own]).query(p, k=4); near = own[near]; w = 1 / (dist + 1e-5); w /= w.sum(1, keepdims=True)
    nr = (N[near] * w[..., None]).sum(1); nr /= np.linalg.norm(nr, axis=1)[:, None]; full = np.zeros((len(p), Jn.max() + 1)); np.add.at(full, (np.repeat(np.arange(len(p)), 16), Jn[near].reshape(-1)), (Wt[near] * w[..., None]).reshape(-1)) # blend the four nearest vertices' weights, keep the best four joints
    top = np.argsort(-full, 1)[:, :4]; tw = np.take_along_axis(full, top, 1); tw /= tw.sum(1, keepdims=True)
    idx = inv.reshape(-1).astype('u2'); new.append(dict(attributes=dict(POSITION=add(p, 'VEC3', 34962), NORMAL=add(nr.astype('f4'), 'VEC3', 34962), TEXCOORD_0=add(uv, 'VEC2', 34962), JOINTS_0=add(top.astype('u1'), 'VEC4', 34962), WEIGHTS_0=add(tw.astype('f4'), 'VEC4', 34962)), indices=add(idx, 'SCALAR', 34963))); print(J['materials'][m]['name'], face.sum() // 3, 'triangles', len(p), 'vertices, moved at most %.1f cm' % (dist[:, 0].max() * 100))
js = json.dumps(dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=[0])], nodes=[dict(mesh=0)], meshes=[dict(primitives=new)], accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(buf))])).encode(); js += b' ' * (-len(js) % 4)
open(out, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(buf)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(buf), 0x004E4942) + buf); print(out, os.path.getsize(out) // 1024, 'KB')
