"""Render the rigged game file in chosen poses, skinned with the same maths as the browser.
python bendshot.py rigged.glb out.png 'poses.json:frame,frame;poses2.json:frame' view,view [--clay] [--px 420]      rows are views, columns are poses"""
import sys, os
if 'bpy' not in sys.modules and not any(a.endswith('bendshot.py') and sys.argv[i - 1] == '-P' for i, a in enumerate(sys.argv)):
    import json, subprocess, tempfile, argparse, numpy as np
    from PIL import Image, ImageDraw
    from measure import Skin
    VIEWS = dict(rear=((-.3, 0, 1.2), (-1, 0, .06), 7, 85), rq=((-.3, 0, 1.2), (-1, .75, .14), 7.5, 85), rq2=((-.3, 0, 1.2), (-1, -.75, .14), 7.5, 85), side=((0, 0, 1.15), (0, 1, .03), 8.5, 85), low=((-.1, 0, 1.2), (-.8, .55, -.35), 6, 85), front=((.5, 0, 1.3), (1, 0, .03), 9, 85), fq=((.6, 0, 1.4), (1, .8, .1), 9, 85),
                 whole=((-.6, 0, 1.3), (0, 1, .04), 20, 75), top=((-.6, 0, 1.3), (0, .001, 1), 20, 75), head=((2.95, 0, 2.15), (.45, 1, .05), 3.6, 85), headf=((2.95, 0, 2.15), (1, .35, .0), 3.4, 85), neck=((2.0, 0, 2.0), (-.3, 1, .25), 7, 85), feet=((.1, 0, .35), (.3, 1, .2), 4.6, 85), feetr=((.1, 0, .35), (-1, .5, .3), 4.6, 85), belly=((.6, 0, 1.2), (.7, 1, -.35), 7, 85), flank=((.45, 0, 1.25), (.55, 1, .02), 4.6, 85), flankr=((.45, 0, 1.25), (.55, -1, .02), 4.6, 85), eye=((2.93, .1, 2.29), (.25, 1, .12), 1.5, 85), groin=((.1, 0, 1.15), (-1, .45, -.12), 4.2, 85), arm=((1.45, 0, 1.3), (.5, 1, .1), 5, 85))
    a = argparse.ArgumentParser(); a.add_argument('glb'); a.add_argument('out'); a.add_argument('poses'); a.add_argument('views'); a.add_argument('--clay', action='store_true'); a.add_argument('--px', type=int, default=420); a.add_argument('--samples', type=int, default=12); a = a.parse_args()
    k = Skin(a.glb); Vs, Ns, lab = [], [], []; b = lambda v: v[:, [0, 2, 1]] * [1, -1, 1]
    for g in a.poses.split(';'):
        if g == 'rest': Vs.append(b(k.P)); Ns.append(b(k.N)); lab.append('rest'); continue
        f, i = g.rsplit(':', 1); fr = json.load(open(f))['frames']
        for q in i.split(','): V, N = k.pose(fr[int(q)], normals=True); Vs.append(b(V)); Ns.append(b(N)); lab.append(os.path.basename(f)[:-5] + ' ' + q)
    t = tempfile.mkdtemp(); vw = [VIEWS[v] for v in a.views.split(',')]; np.savez(t + '/p.npz', V=np.array(Vs, 'f4'), N=np.array(Ns, 'f4'), rest=b(k.P).astype('f4')); json.dump(dict(glb=os.path.abspath(a.glb), views=vw, clay=a.clay, px=a.px, samples=a.samples), open(t + '/j.json', 'w'))
    r = subprocess.run(['/Applications/Blender.app/Contents/MacOS/Blender', '-b', '-P', os.path.abspath(__file__), '--', t], capture_output=True, text=True)
    if not os.path.exists(f'{t}/{len(Vs)-1}_{len(vw)-1}.png'): print(r.stdout[-2500:], r.stderr[-1500:]); sys.exit(1)
    P = a.px; sh = Image.new('RGB', (P * len(Vs), P * len(vw)))
    for c in range(len(Vs)):
        for r_ in range(len(vw)): sh.paste(Image.open(f'{t}/{c}_{r_}.png').convert('RGB'), (c * P, r_ * P))
        ImageDraw.Draw(sh).text((c * P + 6, 4), lab[c], fill=(255, 255, 255))
    sh.save(a.out, quality=90)
else:
    import bpy, json, math, numpy as np
    from mathutils import Vector
    T = sys.argv[sys.argv.index('--') + 1]; J = json.load(open(T + '/j.json')); d = np.load(T + '/p.npz')
    bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
    for x in p.devices: x.use = True
    S.cycles.device = 'GPU'; S.cycles.samples = J['samples']; S.cycles.use_denoising = True; S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.render.resolution_x = S.render.resolution_y = J['px']
    bpy.ops.import_scene.gltf(filepath=J['glb']); o = max((x for x in S.objects if x.type == 'MESH'), key=lambda x: len(x.data.vertices)); o.parent = None; o.modifiers.clear(); o.matrix_world.identity(); me = o.data; n = len(me.vertices)
    for x in list(S.objects):
        if x is not o: bpy.data.objects.remove(x)
    q = np.empty(n * 3, 'f4'); me.vertices.foreach_get('co', q); assert n == len(d['rest']) and np.abs(q.reshape(-1, 3) - d['rest']).max() < 1e-3, 'point order differs'
    def flat(name, c, r): m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = r; return m
    if J['clay']:
        c = flat('clay', (.42, .41, .40), .5)
        for i in range(len(me.materials)): me.materials[i] = c
    bpy.ops.mesh.primitive_plane_add(size=300); floor = bpy.context.object; floor.data.materials.append(flat('floor', (.30, .30, .30), .95))
    w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.60, .63, .68, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .35
    sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); S.collection.objects.link(sun); sun.data.angle = .12; sun.data.energy = 3.6
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); S.collection.objects.link(cam); S.camera = cam
    for c in range(len(d['V'])):
        me.vertices.foreach_set('co', d['V'][c].ravel()); me.update(); me.normals_split_custom_set_from_vertices(d['N'][c].tolist())
        for r, (at, dr, dist, lens) in enumerate(J['views']):
            t = Vector(at); u = Vector(dr).normalized(); cam.location = t + u * dist; h = (-u).to_track_quat('-Z', 'Y'); cam.rotation_euler = h.to_euler(); cam.data.lens = lens; right = h @ Vector((1, 0, 0))
            k = (u * .25 - right * .9 + Vector((0, 0, .75))).normalized(); floor.hide_render = u.z < 0; sun.rotation_euler = (-k).to_track_quat('-Z', 'Y').to_euler(); S.render.filepath = f'{T}/{c}_{r}.png'; bpy.ops.render.render(write_still=True)
