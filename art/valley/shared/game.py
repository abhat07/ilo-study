"""Run from the animal's own folder, which holds game_parts.py.
Blender: high sculpt -> light mesh with baked maps -> .glb.  blender -b -P game.py -- DIR HIGHDIR OUT.glb TRIS BODYPX HEADPX"""
import bpy, sys, os, subprocess, time, numpy as np
D, H, OUT, TRIS, BPX, HPX = sys.argv[sys.argv.index('--') + 1:]
TRIS, BPX, HPX = int(TRIS), int(BPX), int(HPX); PY = '/opt/anaconda3/bin/python3'
T0 = time.time(); say = lambda *a: print('>>', *a, round(time.time() - T0, 1), 's', flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; C = bpy.context


def mesh(name, V, F):
    me = bpy.data.meshes.new(name); me.vertices.add(len(V)); me.vertices.foreach_set('co', np.asarray(V, np.float32).ravel())
    me.loops.add(F.size); me.loops.foreach_set('vertex_index', np.asarray(F, np.int32).ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, 3, dtype=np.int32))
    me.update(calc_edges=True); me.shade_smooth(); o = bpy.data.objects.new(name, me); S.collection.objects.link(o); return o


def only(*obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    C.view_layer.objects.active = obs[-1]


# 1. light mesh
d = np.load(f'{D}/src/skin.npz'); V, F = d['V'], d['F']; lo = mesh(os.path.basename(os.getcwd()).capitalize(), V, F)
m = lo.modifiers.new('d', 'DECIMATE'); m.ratio = TRIS / len(F); m.use_collapse_triangulate = True
only(lo); bpy.ops.object.modifier_apply(modifier='d'); lo.vertex_groups.clear()
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=2e-4); bpy.ops.mesh.dissolve_degenerate(threshold=3e-4)
bpy.ops.mesh.quads_convert_to_tris(); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
me = lo.data; n = len(me.polygons); Vl = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', Vl); Fl = np.empty(n * 3, np.int32); me.loops.foreach_get('vertex_index', Fl)
np.savez(f'{D}/low.npz', V=Vl.reshape(-1, 3), F=Fl.reshape(-1, 3)); say('low', n)
if 'def unfold' in open('game_parts.py').read():                                 # an animal can ask for folded triangles to be repaired
    r = subprocess.run([PY, 'game_parts.py', 'unfold', D], capture_output=True, text=True); say(r.stdout[-300:], r.stderr[-800:]); q = np.load(f'{D}/low.npz'); nm_ = lo.name; bpy.data.objects.remove(lo); lo = mesh(nm_, q['V'], q['F']); lo.name = nm_
    me = lo.data; n = len(me.polygons); Vl = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', Vl); Fl = np.empty(n * 3, np.int32); me.loops.foreach_get('vertex_index', Fl); only(lo)
r = subprocess.run([PY, 'game_parts.py', 'labels', D], capture_output=True, text=True); say(r.stdout[-600:], r.stderr[-800:])

# 2. charts and unwrap
L = np.load(f'{D}/labels.npz'); chart, ishead = L['chart'], L['head']; SHELF = dict(L['shelf']); REACH = L['reach'] if 'reach' in L.files else (.010, .035); LEAST = int(L['least']) if 'least' in L.files else 12
imgs = {}
def img(n, px, col): i = bpy.data.images.new(n, px, px, alpha=False, float_buffer=False); i.colorspace_settings.name = 'sRGB' if col else 'Non-Color'; imgs[n] = i; return i
for nm in ('body', 'head'):
    mt = bpy.data.materials.new(nm); mt.use_nodes = True; me.materials.append(mt)
me.polygons.foreach_set('material_index', ishead.astype(np.int32))
pe = np.empty(n * 3, np.int32); me.loops.foreach_get('edge_index', pe); fe = np.repeat(np.arange(n), 3); o = np.argsort(pe, kind='stable'); s = np.zeros(len(me.edges), bool)
a, b = o[:-1], o[1:]; same = pe[a] == pe[b]; s[pe[a[same]]] = chart[fe[a[same]]] != chart[fe[b[same]]]
at = me.attributes.get('uv_seam') or me.attributes.new('uv_seam', 'BOOLEAN', 'EDGE'); at.data.foreach_set('value', s)
only(lo); me.uv_layers.new(name='UV'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.unwrap(method='MINIMUM_STRETCH', iterations=60, margin=.002); say('unwrapped')
# now and then this method squashes a chart to a point, or throws one corner of it far away: unwrap those again, and as a last resort lay them flat
def broken():
    bpy.ops.object.mode_set(mode='OBJECT'); uv = np.empty(n * 6, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 3, 2); T = Vl.reshape(-1, 3)[Fl.reshape(-1, 3)]
    a3 = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1) / 2; e, f = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]; a2 = np.abs(e[:, 0] * f[:, 1] - e[:, 1] * f[:, 0]) / 2; r = np.sqrt(a2 / (a3 + 1e-12)); K = range(chart.max() + 1)
    med = np.array([np.median(r[chart == c]) for c in K]); fill = np.array([a2[chart == c].sum() / (np.prod(np.ptp(uv[chart == c].reshape(-1, 2), axis=0)) + 1e-12) for c in K])
    def disc(c):                                                                    # left as the plain circle it started from: smeared texture
        p = uv[chart == c].reshape(-1, 2); p = p - (p.min(0) + p.max(0)) / 2; r_ = np.hypot(*p.T); w_ = ((np.arctan2(p[:, 1], p[:, 0]) / np.pi + 1) * 35.99).astype(int); q = np.zeros(72); np.maximum.at(q, w_, r_); return len(p) > 600 and q.min() > .97 * q.max()
    return np.where((med < .2 * np.median(med)) | (fill < .10) | np.array([disc(c) for c in K]))[0], uv, T
for how in ('ANGLE_BASED', 'CONFORMAL', 'FLAT'):
    bad, uv, T = broken()
    if not len(bad): break
    say('unwrapping again', how, bad.tolist())
    if how == 'FLAT':
        for c in bad:
            q = chart == c; X = T[q].reshape(-1, 3); X = X - X.mean(0); uv[q] = (X @ np.linalg.svd(X, full_matrices=False)[2][:2].T).reshape(-1, 3, 2) * .1
        me.uv_layers[0].data.foreach_set('uv', uv.astype(np.float32).ravel()); break
    q = np.isin(chart, bad); vs, es = np.zeros(len(me.vertices), bool), np.zeros(len(me.edges), bool); vs[Fl.reshape(-1, 3)[q].ravel()] = True; es[pe.reshape(-1, 3)[q].ravel()] = True
    me.polygons.foreach_set('select', q); me.edges.foreach_set('select', es); me.vertices.foreach_set('select', vs); C.tool_settings.mesh_select_mode = (False, False, True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.unwrap(method=how, margin=.002)
# faces left on their own (or stretched out of all proportion) would wreck the packing: park them on one spot
bpy.ops.object.mode_set(mode='OBJECT'); uv = np.empty(n * 6, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 3, 2); V3 = Vl.reshape(-1, 3)[Fl.reshape(-1, 3)]
A3 = np.linalg.norm(np.cross(V3[:, 1] - V3[:, 0], V3[:, 2] - V3[:, 0]), axis=1) / 2; e1, e2 = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]; A2 = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]) / 2
link = pe[a] == pe[b]; fa, fb = fe[a[link]], fe[b[link]]; ok_ = ~s[pe[a[link]]]; comp = np.arange(n)
for _ in range(400):
    m_ = np.minimum(comp[fa[ok_]], comp[fb[ok_]]); c0 = comp.copy(); np.minimum.at(comp, fa[ok_], m_); np.minimum.at(comp, fb[ok_], m_); comp = comp[comp]
    if (c0 == comp).all(): break
sz = np.bincount(comp, minlength=n); q_ = A2 / (A3 + 1e-12); big_ = q_ > 25 * np.median(q_); big_ &= (np.bincount(chart, big_) / np.bincount(chart))[chart] < .5; stray = (sz[comp] < LEAST) | big_; w_ = np.where(stray)[0][:12]; say('stretched', [(int(i), round(float(q_[i] / np.median(q_))), float(A3[i]), V3[i].mean(0).round(2).tolist()) for i in w_]); say('islands', int((sz > 0).sum()), 'parked faces', int(stray.sum()))
uv[stray] = uv[np.where(~stray)[0][0], 0]; me.uv_layers[0].data.foreach_set('uv', uv.ravel())
for k in (0, 1):
    bpy.ops.object.mode_set(mode='OBJECT'); q = (ishead == bool(k)) & ~stray
    vs, es = np.zeros(len(me.vertices), bool), np.zeros(len(me.edges), bool); vs[Fl.reshape(-1, 3)[q].ravel()] = True; es[pe.reshape(-1, 3)[q].ravel()] = True
    me.polygons.foreach_set('select', q); me.edges.foreach_set('select', es); me.vertices.foreach_set('select', vs)
    C.tool_settings.mesh_select_mode = (False, False, True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.select_all(action='SELECT')
    print('>>', bpy.ops.uv.average_islands_scale(), bpy.ops.uv.pack_islands(rotate=True, scale=True, margin=.004, shape_method='CONCAVE')); say('packed', k, int(q.sum()))
bpy.ops.object.mode_set(mode='OBJECT')
uv = np.empty(n * 6, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 3, 2)
# the head has a few long charts that Blender packs badly: lay them on shelves, outer skin larger than mouth lining
lab = L['lab']; isl = []
for l in np.unique(lab[ishead]):                                                  # a few faces parked or torn off far away would stretch the chart's box: keep them inside it
    f_ = np.where(lab == l)[0]; P2 = uv[f_].mean(1); r_ = np.linalg.norm(P2 - np.median(P2, 0), axis=1); far = stray[f_] | (r_ > 6 * np.median(r_))
    if far.any() and far.mean() < .05: say('kept inside chart', int(l), int(far.sum())); uv[f_[far]] = uv[f_[~far]][0, 0]
for c in np.unique(chart[ishead]):                                               # each connected piece on its own: two loose halves of one label would be laid out with the gap between them
    f_ = np.where(chart == c)[0]; l = lab[f_[0]]; P2 = uv[f_].reshape(-1, 2); c_ = P2.mean(0); best = None
    for t in np.radians(np.arange(0, 180, 3)):
        R = np.array([[np.cos(t), -np.sin(t)], [np.sin(t), np.cos(t)]]); Q = (P2 - c_) @ R.T; w = Q.max(0) - Q.min(0)
        if w[0] >= w[1] and (best is None or w[0] * w[1] < best[0]): best = (w[0] * w[1], Q - Q.min(0), w)
    k_ = SHELF.get(int(l) // 2, .62); isl.append([f_, best[1] * k_, best[2] * k_])
isl.sort(key=lambda i: -i[2][1]); g_ = .006
def shelves(sc):
    x = y = g_; h_ = 0; at_ = []
    for _, _, w in isl:
        w = w * sc
        if x + w[0] + g_ > 1: x = g_; y += h_ + g_; h_ = 0
        if x + w[0] + g_ > 1: return None
        at_.append((x, y)); x += w[0] + g_; h_ = max(h_, w[1])
    return at_ if y + h_ + g_ <= 1 else None
while shelves(12): isl = [[f_, Q * 2, w * 2] for f_, Q, w in isl]                    # charts that arrive tiny: start from a bigger size
while not shelves(.5): isl = [[f_, Q / 2, w / 2] for f_, Q, w in isl]                   # and ones that arrive huge: from a smaller
sc = max(x for x in np.linspace(.5, 12, 1200) if shelves(x)); 
for (f_, Q, w), p_ in zip(isl, shelves(sc)): uv[f_] = (Q * sc + p_).reshape(-1, 3, 2)
me.uv_layers[0].data.foreach_set('uv', uv.astype(np.float32).ravel()); ar = np.abs(np.cross(uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0])) / 2 if False else np.abs((uv[:, 1, 0] - uv[:, 0, 0]) * (uv[:, 2, 1] - uv[:, 0, 1]) - (uv[:, 1, 1] - uv[:, 0, 1]) * (uv[:, 2, 0] - uv[:, 0, 0])) / 2
say('texture filled: body', round(float(ar[~ishead].sum()), 2), 'head', round(float(ar[ishead].sum()), 2))

np.savez(f'{D}/uv.npz', uv=uv, head=ishead)
# 3. high mesh with its paint
d = np.load(f'{H}/skin.npz'); hi = mesh('high', d['V'], d['F']); hm = hi.data
c = hm.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); c.data.foreach_set('color', np.c_[d['C'][:, :3], np.ones(len(d['V']))].astype(np.float32).ravel())
c = hm.attributes.new('rough', 'FLOAT', 'POINT'); c.data.foreach_set('value', d['C'][:, 3].astype(np.float32))
mt = bpy.data.materials.new('src'); mt.use_nodes = True; nt = mt.node_tree; em = nt.nodes.new('ShaderNodeEmission'); out = [x for x in nt.nodes if x.type == 'OUTPUT_MATERIAL'][0]; hm.materials.append(mt)
va = nt.nodes.new('ShaderNodeVertexColor'); va.layer_name = 'Col'; ra = nt.nodes.new('ShaderNodeAttribute'); ra.attribute_name = 'rough'; bs = [x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED'][0]
say('high loaded')

# 4. bake
S.render.engine = 'CYCLES'; p = C.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
for x in p.devices: x.use = True
S.cycles.device = 'GPU'; b_ = S.render.bake; b_.use_selected_to_active = True; b_.cage_extrusion = float(REACH[0]); b_.max_ray_distance = float(REACH[1]); b_.margin = 12
def target(kind):
    for k, nm in enumerate(('body', 'head')):
        nt2 = me.materials[k].node_tree; i = imgs.get(f'{nm}_{kind}') or img(f'{nm}_{kind}', (BPX, HPX)[k], kind == 'col')
        t = nt2.nodes.new('ShaderNodeTexImage'); t.image = i; nt2.nodes.active = t; t.select = True
only(hi, lo)
def emit(src): nt.links.new(src, em.inputs['Color']); nt.links.new(em.outputs[0], out.inputs['Surface'])
S.cycles.samples = 1; target('col'); emit(va.outputs['Color']); bpy.ops.object.bake(type='EMIT'); say('colour')
target('rough'); emit(ra.outputs['Fac']); bpy.ops.object.bake(type='EMIT'); say('roughness')
nt.links.new(bs.outputs[0], out.inputs['Surface']); target('nor'); bpy.ops.object.bake(type='NORMAL'); say('normal')
S.cycles.samples = 24; target('ao'); bpy.ops.object.bake(type='AO'); say('shading')
for nm, i in imgs.items(): i.filepath_raw = f'{D}/{nm}.png'; i.file_format = 'PNG'; i.save()
px = lambda i: np.array(i.pixels[:], dtype=np.float32).reshape(i.size[1], i.size[0], 4) if False else (lambda a: (i.pixels.foreach_get(a), a.reshape(i.size[1], i.size[0], 4))[1])(np.empty(i.size[0] * i.size[1] * 4, np.float32))

# where the light surface caught the inside of a fold, the relief points into the body and shows as a black spot: lay it flat
for nm in ('body', 'head'):
    i = imgs[f'{nm}_nor']; a_ = px(i); bad = a_[..., 2] < .5
    for _ in range(2): bad = bad | np.roll(bad, 1, 0) | np.roll(bad, -1, 0) | np.roll(bad, 1, 1) | np.roll(bad, -1, 1)
    a_[bad, :3] = .5, .5, 1; i.pixels.foreach_set(a_.ravel()); i.save(); say(nm, 'relief laid flat', int(bad.sum()), 'pixels')

# 5. tidy materials and export
def finish(mt, col, orm, nor):
    nt = mt.node_tree; nt.nodes.clear(); o_ = nt.nodes.new('ShaderNodeOutputMaterial'); b = nt.nodes.new('ShaderNodeBsdfPrincipled'); nt.links.new(b.outputs[0], o_.inputs[0])
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = col; nt.links.new(t.outputs[0], b.inputs['Base Color'])
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = orm; sp = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(t.outputs[0], sp.inputs[0]); nt.links.new(sp.outputs[1], b.inputs['Roughness']); b.inputs['Metallic'].default_value = 0
    gr = bpy.data.node_groups.get('glTF Material Output') or bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
    if not gr.interface.items_tree: gr.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat'); gr.nodes.new('NodeGroupInput')
    gn = nt.nodes.new('ShaderNodeGroup'); gn.node_tree = gr; nt.links.new(sp.outputs[0], gn.inputs['Occlusion'])
    if nor:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = nor; nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(t.outputs[0], nm.inputs['Color']); nt.links.new(nm.outputs[0], b.inputs['Normal'])
for k, nm in enumerate(('body', 'head')):
    a_, r_ = px(imgs[f'{nm}_ao']), px(imgs[f'{nm}_rough']); o_ = np.ones_like(a_); o_[..., 0] = np.clip(a_[..., 0] * 1.05, 0, 1); o_[..., 1] = r_[..., 0]; o_[..., 2] = 0
    i = img(f'{nm}_orm', a_.shape[0], False); i.pixels.foreach_set(o_.ravel()); i.scale(a_.shape[0] // 2, a_.shape[0] // 2); i.filepath_raw = f'{D}/{nm}_orm.png'; i.file_format = 'PNG'; i.save()
    finish(me.materials[k], imgs[f'{nm}_col'], i, imgs[f'{nm}_nor'])
bpy.data.objects.remove(hi)
d = np.load(f'{D}/parts.npz'); pt = mesh('Parts', d['V'], d['F']); U = pt.data.uv_layers.new(name='UV'); U.data.foreach_set('uv', d['U'][d['F'].ravel()].astype(np.float32).ravel())
mt = bpy.data.materials.new('parts'); mt.use_nodes = True; pt.data.materials.append(mt); ci = bpy.data.images.load(f'{D}/parts_col.png'); oi = bpy.data.images.load(f'{D}/parts_orm.png'); oi.colorspace_settings.name = 'Non-Color'; finish(mt, ci, oi, None)
only(pt, lo); bpy.ops.object.join()
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=82, export_yup=True, export_tangents=False, export_materials='EXPORT', export_apply=False)
say('done', len(lo.data.polygons), 'triangles', os.path.getsize(OUT) / 1e6, 'MB')
