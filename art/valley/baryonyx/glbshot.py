"""Blender: load the exported .glb back in and render the review views from it.
blender -b -P glbshot.py -- FILE.glb job.json posed(0/1) scratch"""
import bpy, sys, json, subprocess, os, numpy as np
A = sys.argv[sys.argv.index('--') + 1:]; here = os.path.dirname(os.path.abspath(__file__)); J = json.load(open(A[1]))
src = open(f'{here}/render.py').read(); src = src.replace("J = json.load(open(sys.argv[sys.argv.index('--') + 1]))", "J = json.load(open(JOB))"); a, b = src.split("w = bpy.data.worlds.new('w')", 1)
head_, _ = a.split("C = {'clay'", 1); ns = dict(JOB=A[1], __name__='x'); exec(compile(head_, 'render', 'exec'), ns)
bpy.ops.import_scene.gltf(filepath=A[0]); o = [x for x in bpy.context.scene.objects if x.type == 'MESH'][0]
o.parent = None if o.parent is None else o.parent; M = np.array(o.matrix_world); me = o.data; n = len(me.vertices)
P = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
print('>> triangles', len(me.polygons), 'bounds', P.min(0).round(2), P.max(0).round(2))
if A[2] == '1':
    np.save(A[3] + '/p.npy', P); r = subprocess.run(['/opt/anaconda3/bin/python3', f'{here}/game_parts.py', 'pose', A[3] + '/p.npy', A[3] + '/q.npy'], capture_output=True, text=True, cwd=here); print(r.stderr[-500:]); P = np.load(A[3] + '/q.npy')
o.matrix_world = __import__('mathutils').Matrix.Identity(4); me.vertices.foreach_set('co', P.astype(np.float32).ravel()); 
if me.attributes.get('custom_normal'): me.attributes.remove(me.attributes['custom_normal'])
me.shade_smooth(); me.update()
exec(compile("w = bpy.data.worlds.new('w')" + b, 'render', 'exec'), ns)
