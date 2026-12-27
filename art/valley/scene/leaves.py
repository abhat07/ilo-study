"""One picture sheet of fronds and boughs, modelled leaf by leaf and photographed from straight above.
/Applications/Blender.app/Contents/MacOS/Blender -b -P leaves.py -- OUTDIR [size]     writes leaf-colour.png (with alpha) and leaf-normal.png"""
import bpy, sys, math, os, numpy as np
A = sys.argv[sys.argv.index('--') + 1:]; OUT = os.path.abspath(A[0]); PX = int(A[1]) if len(A) > 1 else 2048
R = np.random.default_rng(5); V, F, C = [], [], []; n = 0
def leaf(p, d, up, L, W, col, droop=.0, fold=.35, k=5, point=.6, tip=None):
    """A blade from p along d: L long, W wide, folded along its middle, bending down by droop."""
    global n
    d = d / np.linalg.norm(d); side = np.cross(up, d); side /= np.linalg.norm(side) + 1e-9; up2 = np.cross(d, side); t = np.linspace(0, 1, k)[:, None]
    mid = p + d * L * t - up2 * droop * L * t ** 2; w = W / 2 * np.sin(np.pi * np.clip(t * .93 + .07, 0, 1) ** point); w[-1] = W * .02
    v = np.concatenate([mid - side * w + up2 * w * fold, mid, mid + side * w + up2 * w * fold]); V.append(v)
    c = np.array(col) * (.82 + .36 * R.random()) * (.85 + .3 * t); c = np.repeat(c[None], 3, 0).reshape(-1, 3); c[k:2 * k] *= .8
    if tip is not None: m = np.tile(np.clip((t - .72) / .28, 0, 1), (3, 1)); c = c * (1 - m) + np.array(tip) * m
    C.append(c); i = np.arange(k - 1)[:, None]
    for a, b in ((0, k), (k, 2 * k)): F.append(n + np.concatenate([np.c_[a + i, a + i + 1, b + i + 1], np.c_[a + i, b + i + 1, b + i]]))
    n += 3 * k
def stem(pts, r0, r1, col, k=6):
    global n
    pts = np.array(pts, float); m = len(pts); T = np.gradient(pts, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; s = np.cross(T, [0, 0, 1.]); s /= np.linalg.norm(s, axis=1)[:, None] + 1e-9; u = np.cross(s, T)
    r = np.linspace(r0, r1, m)[:, None]; a = np.arange(k) / k * 2 * np.pi
    v = np.concatenate([pts + r * (np.cos(x) * s + np.sin(x) * u) for x in a]); V.append(v); C.append(np.array(col) * (.8 + .4 * R.random((len(v), 1))))
    for j in range(k):
        q = (j + 1) % k; i = np.arange(m - 1)[:, None]; F.append(n + np.concatenate([np.c_[j * m + i, j * m + i + 1, q * m + i + 1], np.c_[j * m + i, q * m + i + 1, q * m + i]]))
    n += len(v)
UP = np.array([0, 0, 1.]); v3 = lambda x, y, z=0.: np.array([x, y, z], float)
def fern(x0, y0, L, H, pairs, green, wide, brown=0):
    """Twice-divided frond: each side branch is itself a little feather."""
    stem([v3(x0 + L * t, y0 + .004 * math.sin(t * 5), .004) for t in np.linspace(.004, .985, 24)], .0032, .0008, (.20, .15, .055))
    for i in range(pairs):
        t = .1 + .885 * (i / (pairs - 1)) ** .94; prof = (math.sin(math.pi * min(1, (t - .035) ** wide)) ** .75) * (1 - .1 * t); half = H * .485 * max(.03, prof)
        for s in (-1, 1):
            a = math.radians(74 - 28 * t + R.normal(0, 2.4)); d = v3(math.cos(a), s * math.sin(a), -.05 + R.normal(0, .05)); l = half / math.sin(a) * R.uniform(.93, 1.02); base = v3(x0 + L * t, y0 + .004 * math.sin(t * 5), .004 + R.uniform(0, .004))
            m = max(4, int(l / .0052)); g = np.array(green) * R.uniform(.82, 1.15); g = g * (1 - brown * (R.random() < .3)) + np.array([.17, .10, .03]) * brown * (R.random() < .3)
            stem([base + d * l * q for q in (0, .35, .7, .97)], .0011, .0003, g * .8, 4)
            for j in range(m):
                q = (j + .6) / m; w = l * .165 * (1 - q) ** .55 * min(1, .55 + q * 4) + .0012
                for s2 in (-1, 1):
                    b = math.radians(62); e = v3(d[0] * math.cos(b) - s2 * d[1] * math.sin(b), d[1] * math.cos(b) + s2 * d[0] * math.sin(b), .10)
                    leaf(base + d * l * q, e, UP, w, .0056, g * (1 + .25 * q), .25, .3, 3, .5)
def bracken(x0, y0, L, H):
    """The fern on the ground: widest low down, tapering to a long tip, with side branches set apart so that light shows between them even from a distance."""
    global R; keep, R = R, np.random.default_rng(23); y = lambda t: y0 + .006 * math.sin(t * 4.2) * t
    stem([v3(x0 + L * t, y(t), .004) for t in np.linspace(.004, .985, 24)], .0034, .0008, (.115, .125, .042)); t, i = .12, 0
    while t < .975:
        u = (t - .12) / .86; half = H * .49 * max(.045, min(1, .74 + u * 2.2) * (1 - u) ** .80) * (1 + .06 * math.sin(i * 1.7))
        for s in (-1, 1):
            a = math.radians(70 - 24 * u + R.normal(0, 3)); l = half / math.sin(a) * R.uniform(.88, 1.04); base = v3(x0 + L * (t + s * .0035 * (1 - u)), y(t), .004 + R.uniform(0, .005)); sweep = R.uniform(.22, .42); q = [base]; m = max(5, int(l / .0066)); g = np.array((.066, .138, .028)) * R.uniform(.78, 1.18)
            for j in range(m): b = a - sweep * j / m; q.append(q[-1] + v3(math.cos(b), s * math.sin(b), -.05) * l / m)
            stem(q, .0013, .0003, g * .8, 4)
            for j in range(m):
                d = q[j + 1] - q[j]; d /= np.linalg.norm(d); k = (j + .5) / m; w = min(l * .25, .0215) * (1 - k) ** .6 * min(1, .5 + k * 4) + .0014
                for s2 in (-1, 1):
                    b = math.radians(58); leaf(q[j] + d * l / m * (.5 + .22 * s2), v3(d[0] * math.cos(b) - s2 * d[1] * math.sin(b), d[1] * math.cos(b) + s2 * d[0] * math.sin(b), .10), UP, w, .0062, g * (.88 + .42 * k), .25, .3, 3, .5)
        t += .0385 * (1 - .52 * u); i += 1
    R = keep
def cycad(x0, y0, L, H, pairs):
    stem([v3(x0 + L * t, y0, .006) for t in np.linspace(.004, .97, 20)], .0062, .0018, (.27, .25, .075))
    for i in range(pairs):
        t = .07 + .91 * i / (pairs - 1); l = H * .53 * min(1, .2 + (t - .03) * 5.5) * (1 - max(0, t - .7) ** 2 * 5.2)
        for s in (-1, 1):
            a = math.radians(70 - 34 * t ** 1.5 + R.normal(0, 1.6)); leaf(v3(x0 + L * (t + (.004 if s > 0 else 0)), y0 + s * .003, .008), v3(math.cos(a), s * math.sin(a), .16 + R.normal(0, .05)), UP, l * R.uniform(.92, 1.03), .0128, (.050, .115, .030), .22, .22, 7, .52, tip=(.17, .14, .04))
def rope(p, d, L, r, col, bend, gap):
    """A shoot wrapped in overlapping pointed scales, as in monkey puzzle trees."""
    q = [np.array(p, float)]; d = np.array(d, float); m = int(L / gap)
    for i in range(m): d = d + np.array(bend) / m; d /= np.linalg.norm(d); q.append(q[-1] + d * gap)
    q = np.array(q); stem(q[::3] if len(q) > 8 else q, r * .55, r * .3, (.10, .085, .045))
    for i in range(len(q) - 1):
        T = q[i + 1] - q[i]; T /= np.linalg.norm(T); s = np.cross(T, UP); s /= np.linalg.norm(s) + 1e-9; u = np.cross(s, T); taper = 1 - .45 * (i / len(q)) ** 3
        for k in range(5):
            a = i * 2.4 + k * 2 * math.pi / 5; o = math.cos(a) * s + math.sin(a) * u
            leaf(q[i] + o * r * .35, T * .95 + o * .62, o, r * 1.55 * taper, r * .72, np.array(col) * (.72 + .5 * max(0, o[2])) * (1 + .5 * (i / len(q)) ** 4), -.25, .25, 4, .42)
    return q
def monkey(x0, y0, L, H):
    q = rope((x0 + .004, y0, 0), (1, .02, 0), L * .90, .0098, (.046, .092, .030), (0, .12, 0), .0062)
    for i, t in enumerate(np.linspace(.17, .86, 11)):
        s = 1 if i % 2 else -1; b = q[int(t * (len(q) - 1))]; a = math.radians(R.uniform(42, 58)); l = H * .5 * (1.02 - .62 * t) / math.sin(a) * R.uniform(.82, .98)
        w = rope(b, (math.cos(a), s * math.sin(a), R.uniform(-.1, .12)), l, .0088, (.050, .100, .032), (.35, -s * .28, 0), .0062)
        if l > .09: c = w[len(w) // 2]; rope(c, (math.cos(a * .2), s * math.sin(a * .2), .05), l * .42, .0080, (.055, .110, .035), (.1, 0, 0), .0062)
def spray(x0, y0, L, H):
    """A conifer bough: a dark limb with separate feathery side sprays that sweep forward, and gaps between them."""
    global R; keep, R = R, np.random.default_rng(11) # its own chance, so the other plants stay as they are when it changes
    mid = lambda t: v3(x0 + L * t, y0 + .012 * math.sin(3.1 * t) - .004, -.006); stem([mid(t) for t in np.linspace(.005, .93, 30)], .0036, .0008, (.050, .034, .022))
    for s in (-1, 1):
        t = .05 if s > 0 else .085
        while t < .93:
            prof = min(1, .42 + t * 2.6) * (1 - .80 * max(0, t - .22) / .78) * R.choice([.62, .85, 1, 1.05], p=[.18, .27, .3, .25]); feather(mid(t), s, math.radians(R.uniform(50, 66) - 18 * t), max(.022, H * .68 * prof), R.uniform(-.004, .006)); t += R.uniform(.095, .150) * (1 - .35 * t)
    feather(mid(.90), 1, .02, L * .10, .003); R = keep
def feather(b, s, a, l, z):
    """One side spray: it bends towards the tip of the bough and carries short twigs, longest near its foot."""
    m = max(5, int(l / .0100)); bend = R.uniform(.35, .65); p, q = b.copy(), []
    for i in range(m + 1): u = i / m; w = a - bend * u; q.append(p.copy()); p = p + v3(math.cos(w), s * math.sin(w), 0) * l / m
    q = [k + v3(0, 0, z * min(1, i / 3)) for i, k in enumerate(q)]; stem(q, .0013, .0004, (.052, .040, .022), 4); g = np.array((.036, .080, .028)) * R.uniform(.78, 1.25)
    for i in range(m):
        d = q[i + 1] - q[i]; d /= np.linalg.norm(d); u = i / m; needles(q[i], d, l / m, g * (.75 + .7 * u), .0105 * (1 - .4 * u), z)
        side = 1 if i % 2 else -1; c = math.radians(R.uniform(38, 50)); e = v3(d[0] * math.cos(c) - side * d[1] * math.sin(c), d[1] * math.cos(c) + side * d[0] * math.sin(c), 0); k = l * .24 * (1 - u) ** .8 * R.uniform(.6, 1.1)
        if k > .008: stem([q[i], q[i] + e * k], .0008, .0003, (.050, .045, .022), 4); needles(q[i], e, k, g * (.85 + .7 * u), .0085, z + .002)
def needles(b, d, l, g, long, z):
    n = max(2, int(l / .0026))
    for j in range(n):
        for s in (-1, 1): a = math.radians(R.uniform(38, 58)); e = v3(d[0] * math.cos(a) - s * d[1] * math.sin(a), d[1] * math.cos(a) + s * d[0] * math.sin(a), R.uniform(-.05, .3)); leaf(b + d * l * (j + .5) / n + v3(0, 0, .002), e, UP, long * R.uniform(.75, 1.1), .0023, g * R.uniform(.8, 1.2) * (1 + .45 * j / n), .15, .2, 3, .5)
def horsetail(x0, y0, L, H):
    """Three pictures: bare jointed stems of uneven height, slim or they look like bamboo (above and below), and between them one feathery stem with a whorl of thin branches at each joint."""
    def bare(y, stems, r=.0021):
        for off, l, lean, cone in stems:
            at = lambda t: v3(x0 + L * l * t, y + off + lean * t ** 2, r); k = max(6, round(13 * l)); stem([at(t) for t in np.linspace(0, 1, 26)], r, r * .62, (.085, .155, .045), 10)
            for i in range(1, k): # each joint: a black-toothed sheath above a pale ring
                t = i / k; w = r * (1 - .38 * t); stem([at(t - .004), at(t + .012)], w * 1.12, w * 1.18, (.052, .056, .026), 10); stem([at(t - .012), at(t - .004)], w * 1.04, w * 1.08, (.135, .185, .070), 10)
            if not cone: stem([at(1 - .002), at(1 + .030 / l)], r * .62, .0003, (.10, .10, .045), 10) # a pointed bud
            if cone: stem([at(1 + q) for q in np.linspace(0, .080 / l, 7)], r * .6, r * .3, (.05, .04, .02), 10); [stem([at(1 + q), at(1 + q + .011 / l)], r * g, r * g * .9, (.135, .105, .050) if j % 2 else (.085, .068, .032), 10) for j, (q, g) in enumerate(zip(np.linspace(.01, .075, 6) / l, (.95, 1.25, 1.35, 1.25, .95, .55)))]
    bare(y0 + H * .27, ((-.0165, .70, -.0025, False), (-.0085, .93, -.002, False), (.0005, .88, .005, True), (.0085, .62, .004, False), (.0160, .78, .002, False))); bare(y0 - H * .27, ((-.0165, .50, -.003, False), (-.0080, .82, -.005, False), (.0, .72, -.003, False), (.0080, .90, .002, True), (.0165, .66, .0025, False)))
    l, k, y = .86, 12, y0; stem([v3(x0 + L * l * t, y, 0) for t in np.linspace(0, 1, 26)], .0026, .0010, (.10, .15, .05))
    for i in range(1, k + 1):
        x = x0 + L * l * i / k; stem([v3(x - .0012, y, 0), v3(x + .0012, y, 0)], .0032, .0030, (.045, .04, .025)) if i < k else None
        for s in (-1, 1):
            for w in range(4): a = math.radians(24 + w * 13 + R.normal(0, 3)); leaf(v3(x, y, .001 * w), v3(math.cos(a), s * math.sin(a), .1 * w), UP, H * .150 * min(1, .55 + i / 5) * (1.15 - .75 * i / k), .0021, (.075, .15, .042), -.35, .1, 5, .35)
# the sheet is 1 x 1; keep in step with SHEET in src/valley/flora.ts
bracken(.0, .875, 1, .235)
fern(.0, .610, 1, .265, 46, (.050, .118, .026), .80, .12)
cycad(.0, .3625, 1, .21, 62)
monkey(.0, .125, .5, .24); spray(.5, .125, .36, .24); horsetail(.88, .125, .115, .2)

bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.render.engine = 'CYCLES'
p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
for d in p.devices: d.use = True
S.cycles.device = 'GPU'; S.cycles.samples = 48; S.cycles.use_denoising = False; S.render.film_transparent = True; S.render.resolution_x = S.render.resolution_y = PX; S.cycles.filter_width = 1.1
S.view_settings.view_transform = 'Standard'; S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'; S.world = bpy.data.worlds.new('w')
V = np.concatenate(V).astype(np.float32); F = np.concatenate(F).astype(np.int32); C = np.concatenate(C).astype(np.float32)
me = bpy.data.meshes.new('leaves'); me.vertices.add(len(V)); me.vertices.foreach_set('co', V.ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, 3, dtype=np.int32)); me.update(calc_edges=True); me.shade_smooth()
a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[np.clip(C, 0, 1), np.ones(len(V))].astype(np.float32).ravel())
ob = bpy.data.objects.new('leaves', me); S.collection.objects.link(ob)
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 1; co = bpy.data.objects.new('c', cam); co.location = (.5, .5, 2); S.collection.objects.link(co); S.camera = co
m = bpy.data.materials.new('m'); m.use_nodes = True; me.materials.append(m); T = m.node_tree; T.nodes.clear(); N = lambda t: T.nodes.new(t); out, em = N('ShaderNodeOutputMaterial'), N('ShaderNodeEmission'); T.links.new(em.outputs[0], out.inputs[0])
col, ao, mul = N('ShaderNodeVertexColor'), N('ShaderNodeAmbientOcclusion'), N('ShaderNodeVectorMath'); col.layer_name = 'Col'; ao.inputs['Distance'].default_value = .012; ao.samples = 8; mul.operation = 'SCALE'
T.links.new(col.outputs[0], mul.inputs[0]); T.links.new(ao.outputs['AO'], mul.inputs['Scale']); T.links.new(mul.outputs[0], em.inputs[0])
print('>> triangles', len(F)); S.render.filepath = f'{OUT}/leaf-colour.png'; bpy.ops.render.render(write_still=True)
geo, half = N('ShaderNodeNewGeometry'), N('ShaderNodeVectorMath'); flip, back = N('ShaderNodeVectorMath'), N('ShaderNodeSeparateXYZ'); half.operation = 'MULTIPLY_ADD'; half.inputs[1].default_value = half.inputs[2].default_value = (.5, .5, .5)
T.links.new(geo.outputs['Normal'], half.inputs[0]); T.links.new(half.outputs[0], em.inputs[0]); S.view_settings.view_transform = 'Raw'; S.cycles.samples = 24; S.render.filepath = f'{OUT}/leaf-normal.png'; bpy.ops.render.render(write_still=True)
