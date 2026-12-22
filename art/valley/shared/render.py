"""Blender: render views of meshes. blender -b -P render.py -- job.json"""
import bpy, json, sys, math, numpy as np
from mathutils import Vector
J = json.load(open(sys.argv[sys.argv.index('--') + 1]))
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
S.render.engine = 'CYCLES'
p = bpy.context.preferences.addons['cycles'].preferences
p.compute_device_type = 'METAL'; p.get_devices()
for d in p.devices: d.use = True
S.cycles.device = 'GPU'; S.cycles.samples = J.get('samples', 24); S.cycles.use_denoising = True
S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'
S.render.use_persistent_data = True

def mat(name, col, rough=.6, sss=0, coat=0, attr=False):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough
    b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .05
    if attr:
        a = m.node_tree.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'
        m.node_tree.links.new(a.outputs['Color'], b.inputs['Base Color'])
        r = m.node_tree.nodes.new('ShaderNodeAttribute'); r.attribute_name = 'rough'
        m.node_tree.links.new(r.outputs['Fac'], b.inputs['Roughness'])
    return m

C = {'clay': ((.40, .395, .385), .52, 0), 'tooth': ((.62, .60, .56), .35, 0), 'eye': ((.10, .10, .10), .12, 1), 'claw': ((.30, .29, .28), .4, 0), 'tongue': ((.36, .34, .34), .45, 0)}
for i, o in enumerate(J['meshes']):
    d = np.load(o['npz']); V, F = d['V'].astype(np.float32), d['F'].astype(np.int32)
    me = bpy.data.meshes.new(f'm{i}')
    me.vertices.add(len(V)); me.vertices.foreach_set('co', V.ravel())
    me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel())
    me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, 3, dtype=np.int32))
    me.update(calc_edges=True); me.shade_smooth()
    col = 'C' in d.files and J.get('color', False)
    if col:
        a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[d['C'][:, :3], np.ones(len(V))].astype(np.float32).ravel())
        a = me.attributes.new('rough', 'FLOAT', 'POINT'); a.data.foreach_set('value', d['C'][:, 3].astype(np.float32))
    c, r, k = C[o.get('mat', 'clay')]
    me.materials.append(mat(f'mat{i}', c, r, 0, 1 if o.get('mat') == 'eye' else 0, attr=col))
    S.collection.objects.link(bpy.data.objects.new(f'o{i}', me))

w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True
bg = J.get('bg', [.60, .62, .66]); w.node_tree.nodes['Background'].inputs[0].default_value = (*bg, 1); w.node_tree.nodes['Background'].inputs[1].default_value = J.get('fill', .16 if J.get('studio') else .42)
if J.get('floor', False):
    bpy.ops.mesh.primitive_plane_add(size=200); f = bpy.context.object; f.data.materials.append(mat('floor', (.45, .45, .46), .9))
if J.get('studio'):
    # seamless paper sweep and soft boxes, like a product photo of a figurine
    n = 40; prof = [(-30, 0)] + [(6 + 6 * math.sin(a), 6 - 6 * math.cos(a)) for a in np.linspace(0, math.pi / 2, n)] + [(12, 40)]
    me = bpy.data.meshes.new('sweep'); vs = [(x, y, z) for x, z in prof for y in (-60, 60)]
    me.from_pydata(vs, [], [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(prof) - 1)]); me.shade_smooth()
    me.materials.append(mat('paper', tuple(J.get('paper', (.50, .50, .50))), .95)); sweep = bpy.data.objects.new('sweep', me); S.collection.objects.link(sweep)
    boxes = []
    for nm, e, sz in (('key', 1250, 2.6), ('fillbox', 90, 7.0), ('rimbox', 420, 3.0)):
        l = bpy.data.lights.new(nm, 'AREA'); l.energy = e * J.get('light', 1); l.size = sz; b_ = bpy.data.objects.new(nm, l); S.collection.objects.link(b_); b_['e'] = l.energy; boxes.append(b_)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); S.collection.objects.link(cam); S.camera = cam
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); S.collection.objects.link(sun); sun.data.angle = .25
rim = bpy.data.objects.new('rim', bpy.data.lights.new('rim', 'SUN')); S.collection.objects.link(rim); rim.data.angle = .4
S.render.film_transparent = False

for v in J['views']:
    t = Vector(v['at']); d = Vector(v['dir']).normalized()  # dir: from target to camera
    cam.location = t + d * v.get('dist', 30)
    q = (-d).to_track_quat('-Z', 'Y'); cam.rotation_euler = q.to_euler()
    if v.get('persp'):
        cam.data.type = 'PERSP'; cam.data.lens = v['persp']
    else:
        cam.data.type = 'ORTHO'; cam.data.ortho_scale = v['scale']
    cam.data.clip_end = 500; cam.data.clip_start = .01
    right = q @ Vector((1, 0, 0)); upv = q @ Vector((0, 1, 0))
    kd = (d * .30 + right * v.get('key', -1) * .75 + upv * 1.0).normalized()
    sun.rotation_euler = (-kd).to_track_quat('-Z', 'Y').to_euler(); sun.data.energy = J.get('key', 4.2)
    rd = (-d * .5 + right * -v.get('key', -1) * .9 + upv * .5).normalized()
    rim.rotation_euler = (-rd).to_track_quat('-Z', 'Y').to_euler(); rim.data.energy = J.get('rim', 1.0)
    if J.get('studio') and v.get('persp'):
        sweep.hide_render = False
        sun.data.energy = rim.data.energy = 0
        f = Vector((d.x, d.y, 0)).normalized(); sweep.rotation_euler = (0, 0, math.atan2(-f.y, -f.x)); sweep.location = (t.x, t.y, 0)
        k = v.get('key', -1); r2 = Vector((right.x, right.y, 0)).normalized()
        for b_, p_ in zip(boxes, (t + r2 * k * 5.5 + f * 4 + Vector((0, 0, 6)), t - r2 * k * 7 + f * 5 + Vector((0, 0, 2.5)), t - r2 * k * 4 - f * 5 + Vector((0, 0, 5)))):
            b_.data.energy = b_['e'] * v.get('light', 1); b_.location = p_; b_.rotation_euler = (t - p_).to_track_quat('-Z', 'Y').to_euler()
    elif J.get('studio'):          # straight down: no paper, sun light
        sweep.hide_render = True
        for b_ in boxes: b_.location = (0, 0, -90)
    S.render.resolution_x, S.render.resolution_y = v['res']; S.render.resolution_percentage = 100
    S.render.filepath = v['out']; bpy.ops.render.render(write_still=True)
