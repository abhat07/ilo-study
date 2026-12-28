"""Ground tiles modelled for real (stones, needles, twigs, bits of frond, cracks) and photographed from above. They repeat without a seam: everything that crosses an edge is also placed on the other side.
Blender -b -P tiles.py -- OUTDIR mud|litter|gravel|rock|sand [size]     writes NAME-colour.png (hollows darkened) and NAME-normal.png. One tile is 2.6 m."""
import bpy, sys, math, os, numpy as np
A = sys.argv[sys.argv.index('--') + 1:]; OUT, NAME, PX = os.path.abspath(A[0]), A[1], int(A[2]) if len(A) > 2 else 1024; S0 = 2.6
R = np.random.default_rng({'mud': 3, 'litter': 4, 'gravel': 8, 'rock': 11, 'sand': 12}[NAME]); V, F, C = [], [], []; n = 0
def fbm(res, f0, oct=5, gain=.5, seed=0):
    """Tiling noise from random waves, -1 to 1."""
    r = np.random.default_rng(seed); k = np.fft.fftfreq(res, 1 / res); kx, ky = np.meshgrid(k, k); q = np.hypot(kx, ky); amp = np.where(q < f0 * .7, 0, (np.maximum(q, 1) / f0) ** (-1 - gain)) * (q < f0 * 2 ** oct); w = np.fft.ifft2(np.fft.fft2(r.normal(size=(res, res))) * amp).real; return w / (np.abs(w).max() + 1e-9)
def bed(z, col):
    global n
    m = len(z); g = np.linspace(-.1, S0 + .1, int(m * (S0 + .2) / S0)); i = np.round(g / S0 * m).astype(int) % m; X, Y = np.meshgrid(g, g); V.append(np.c_[X.ravel(), Y.ravel(), z[np.ix_(i, i)].ravel()]); C.append(col[np.ix_(i, i)].reshape(-1, 3)); k = len(g); a = (np.arange(k - 1)[:, None] * k + np.arange(k - 1)).ravel(); F.append(n + np.concatenate([np.c_[a, a + 1, a + k + 1], np.c_[a, a + k + 1, a + k]])); n += k * k
H = None
def ground(x, y): m = len(H); return H[int(y / S0 * m) % m, int(x / S0 * m) % m]
def put(v, f, c, reach):
    """Add a shape, and again across any edge it touches."""
    global n
    x, y = v[:, 0].mean(), v[:, 1].mean()
    for dx in (-S0, 0, S0):
        for dy in (-S0, 0, S0):
            if -reach < x + dx < S0 + reach and -reach < y + dy < S0 + reach: V.append(v + [dx, dy, 0]); F.append(f + n); C.append(c); n += len(v)
def ball():
    import itertools
    t = (1 + 5 ** .5) / 2; v = [(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)]; f = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    v = [np.array(p) / np.linalg.norm(p) for p in v]
    for _ in range(2):
        mid = {}; g = []
        def m(a, b):
            k = (min(a, b), max(a, b))
            if k not in mid: p = v[a] + v[b]; v.append(p / np.linalg.norm(p)); mid[k] = len(v) - 1
            return mid[k]
        for a, b, c in f: x, y, z = m(a, b), m(b, c), m(c, a); g += [(a, x, z), (b, y, x), (c, z, y), (x, y, z)]
        f = g
    return np.array(v), np.array(f)
BV, BF = ball()
def stone(r, tones, sink=.45):
    x, y = R.uniform(0, S0, 2); s = r * np.array([1, R.uniform(.62, .95), R.uniform(.38, .62)]); d = R.normal(size=(4, 3)); v = BV * (1 + sum(.055 * np.sin(BV @ (q * 2.2) + R.uniform(0, 6)) for q in d))[:, None] * s; a = R.uniform(0, 6.3); c, z = math.cos(a), math.sin(a); v = np.c_[v[:, 0] * c - v[:, 1] * z, v[:, 0] * z + v[:, 1] * c, v[:, 2]]
    t = np.array(tones[R.integers(len(tones))]) * R.uniform(.7, 1.3); col = np.tile(t, (len(v), 1)) * (1 + .22 * np.sin(BV @ R.normal(size=3) * 6)[:, None]); put(v + [x, y, ground(x, y) + s[2] * (1 - 2 * sink)], BF, col, r * 1.2)
def strip(pts, w, col, lift=0, round_=.5, taper=1.):
    """A twig, needle or leaf piece lying along points."""
    pts = np.array(pts, float); m = len(pts); d = np.gradient(pts, axis=0); d /= np.linalg.norm(d, axis=1)[:, None] + 1e-9; s = np.c_[-d[:, 1], d[:, 0], np.zeros(m)]; t = np.linspace(0, 1, m)[:, None]; k = w / 2 * (1 - taper * t ** 2); z = np.array([0, 0, 1.])
    v = np.concatenate([pts - s * k, pts + z * k * 2 * round_ + z * lift, pts + s * k]); i = np.arange(m - 1)[:, None]; f = np.concatenate([np.c_[a + i, a + i + 1, b + i + 1].tolist() + np.c_[a + i, b + i + 1, b + i].tolist() for a, b in ((m, 0), (2 * m, m))]); put(v, f, np.tile(np.array(col), (3 * m, 1)) * R.uniform(.75, 1.25), .25)
def lie(L, bend=.3, k=5, up=.0):
    x, y = R.uniform(0, S0, 2); a = R.uniform(0, 6.3); b = R.normal(0, bend); t = np.linspace(0, 1, k); X = x + np.cumsum(np.cos(a + b * t)) * L / k; Y = y + np.cumsum(np.sin(a + b * t)) * L / k; return [(p, q, ground(p, q) + up) for p, q in zip(X, Y)]
def dead_frond(L, col, up):
    K = max(16, int(L * 62)); p = np.array(lie(L, .5, K, up)); strip(p, .005, np.array(col) * .7, .002)
    for i in range(2, K):
        d = p[i] - p[i - 1]; d /= np.linalg.norm(d[:2]) + 1e-9
        for s in (-1, 1):
            if R.random() < .3: continue
            l = L * .21 * math.sin(math.pi * min(1, i / K * .9 + .12)); e = np.array([d[0] * .45 - s * d[1] * .9, d[1] * .45 + s * d[0] * .9, 0]); strip([p[i] + e * l * t + [0, 0, .004 * t + R.uniform(0, .006)] for t in (0, .3, .65, 1)], min(.014, l * .16), np.array(col) * R.uniform(.7, 1.3), .001, .22)
def cracks(res, cells, width):
    p = R.uniform(0, 1, (cells, 2)); g = (np.arange(res) + .5) / res; X, Y = np.meshgrid(g, g); w = fbm(res, 5, 4, .6, 21) * .035; X, Y = X + w, Y + np.roll(w, res // 3, 0); d1 = np.full((res, res), 9.); d2 = d1.copy()
    for a, b in p:
        dx = np.abs(X - a) % 1; dy = np.abs(Y - b) % 1; d = np.hypot(np.minimum(dx, 1 - dx), np.minimum(dy, 1 - dy)); near = d < d1; d2 = np.where(near, d1, np.minimum(d2, d)); d1 = np.where(near, d, d1)
    return np.clip((d2 - d1) / width, 0, 1)
def plates(res, cells, wobble, seed):
    """Dried plates: how far each point is from its plate's edge, in metres."""
    r = np.random.default_rng(seed); m = int(cells ** .5); a, b = np.meshgrid(np.arange(m), np.arange(m)); p = (np.c_[a.ravel(), b.ravel()] + .5 + r.uniform(-.48, .48, (m * m, 2))) / m; g = (np.arange(res) + .5) / res; X, Y = np.meshgrid(g, g); w = fbm(res, 6, 3, 1., seed) * wobble; X, Y = X + w, Y + np.roll(w, res // 3, 0)
    D = np.stack([np.stack([(X - q[0] + .5) % 1 - .5, (Y - q[1] + .5) % 1 - .5], -1) for q in p]).astype(np.float32); d = (D ** 2).sum(-1); near = d.argmin(0)[None]; N0 = np.take_along_axis(D, near[..., None], 0); gap = np.sqrt(((D - N0) ** 2).sum(-1)); e = (d - np.take_along_axis(d, near, 0)) / (2 * gap + 1e-9); e[gap < 1e-6] = 9; return e.min(0) * S0
N = 560; big, mid, fine = fbm(N, 2, 4, .7, 1), fbm(N, 7, 5, .4, 2), fbm(N, 40, 4, .1, 3); mixc = lambda a, b, t: np.array(a) * (1 - t[..., None]) + np.array(b) * t[..., None]; u = lambda q: np.clip(q * .9 + .5, 0, 1)
if NAME == 'mud':
    # dried in plates: wide cracks round big plates, hairlines across them, edges curled up a little. The app fades the cracks out in places, so they cover most of the tile
    e, e2 = plates(N, 110, .035, 5), plates(N, 480, .025, 9); k, k2 = np.clip(e / (.0085 * (1 + .5 * mid)), 0, 1), np.clip(e2 / .0055, 0, 1); open_ = np.clip(u(big) * 2.2 - .35, 0, 1); hair = open_ * np.clip(u(mid) * 2.4 - .8, 0, 1) * .6; edge = (1 - (1 - k) * open_) * (1 - (1 - k2) * hair); plate = np.clip(e / .045, 0, 1)
    H = .012 * big + .007 * mid + .0040 * fine + .021 * (edge ** .5 - 1) + .006 * open_ * (1 - plate) ** 2 * k
    bed(H, mixc((.172, .124, .080), (.262, .202, .138), u(mid * .7 + big * .4)) * (.25 + .75 * edge[..., None]) * (1 + .20 * fine[..., None]) * (1 + .16 * (open_ * (1 - plate) * k)[..., None])); G = [(.24, .21, .17), (.17, .15, .13), (.30, .25, .19), (.20, .13, .09)]
    for _ in range(420): stone(.003 + .013 * R.random() ** 4, G)
    for _ in range(5): stone(R.uniform(.018, .03), G, .55)
    for _ in range(240): strip(lie(R.uniform(.02, .06), .2, 3, .001), .0026, (.20, .12, .055))
    for _ in range(18): strip(lie(R.uniform(.08, .32), .5, 7, .001), R.uniform(.004, .009), (.15, .105, .065))
elif NAME == 'litter': # a thick bed of shed conifer sprays, rust-red when fresh and grey-brown when old, with dark gaps, twigs and cones
    H = .034 * big + .014 * mid + .004 * fine; bed(H, mixc((.030, .020, .013), (.085, .052, .030), u(mid)) * (1 + .3 * fine[..., None]))
    FRESH, OLD = [(.34, .125, .050), (.29, .100, .042), (.38, .165, .070), (.25, .090, .040)], [(.17, .095, .050), (.13, .075, .042), (.21, .135, .075), (.10, .060, .036)]
    def spray(L, col, up, tilt):
        """One shed spray: a bent stalk with flat needles down both sides, as one shape."""
        K = max(9, int(L * 125)); p = np.array(lie(L, .55, K, up)); p[:, 2] += np.linspace(-.5, .5, K) * tilt; d = np.gradient(p, axis=0); d /= np.linalg.norm(d[:, :2], axis=1)[:, None] + 1e-9; s = np.c_[-d[:, 1], d[:, 0], np.zeros(K)]; vs, fs, m = [], [], 0; g = np.array(col) * R.uniform(.7, 1.25)
        w = .0016; vs.append(np.concatenate([p - s * w, p + s * w + [0, 0, .002]])); i = np.arange(K - 1); fs.append(np.concatenate([np.c_[i, i + 1, K + i + 1], np.c_[i, K + i + 1, K + i]])); m = 2 * K; cs = [np.tile(g * .6, (2 * K, 1))]
        for q in (-1, 1):
            keep = R.random(K) > .14; k = keep.sum(); t = np.linspace(0, 1, K)[keep]; l = (.0125 * np.sin(np.pi * np.minimum(1, t * .86 + .12)) ** .6 * R.uniform(.75, 1.2, k))[:, None]; e = d[keep] * .62 + s[keep] * q * .82; e[:, 2] = R.uniform(-.25, .35, k); a = p[keep]; h = d[keep] * .0021
            vs.append(np.concatenate([a - h, a + h, a + e * l + h * .5 + [0, 0, .001], a + e * l - h * .2])); j = np.arange(k); fs.append(m + np.concatenate([np.c_[j, k + j, 2 * k + j], np.c_[j, 2 * k + j, 3 * k + j]])); cs.append(np.tile(g * R.uniform(.7, 1.3, k)[:, None], (4, 1))); m += 4 * k
        put(np.concatenate(vs), np.concatenate(fs), np.concatenate(cs), .3)
    for i in range(9000): strip(lie(R.uniform(.012, .04), .25, 3, .002 + .006 * R.random()), .0034, OLD[R.integers(4)], 0, .4) # single needles and crumbs below
    for i in range(5200):
        up = R.random(); spray(R.uniform(.06, .21), (FRESH if R.random() < .25 + .6 * up else OLD)[R.integers(4)], .004 + .022 * up, R.normal(0, .010))
    for i in range(5): dead_frond(R.uniform(.22, .36), OLD[R.integers(4)], .020)
    for i in range(95): strip(lie(R.uniform(.08, .5), .45, 9, .022), R.uniform(.005, .014), [(.13, .092, .06), (.20, .165, .125)][R.integers(2)], 0, .7)
    for i in range(260): strip(lie(R.uniform(.010, .03), .6, 4, .026), .007, (.075, .115, .026), 0, .4) # scraps still green
    for i in range(24): stone(R.uniform(.012, .021), [(.20, .115, .055), (.27, .17, .085)], .1) # cones
elif NAME == 'rock': # weathered sandstone: broken plates, pits, stained hollows
    g = np.arange(N) / N; warp = (.05 * big + .018 * mid); Y = (g[:, None] + warp) % 1; r1 = np.random.default_rng(5); prof = lambda m: np.interp(Y, np.linspace(0, 1, m + 1), (lambda q: np.append(q, q[0]))(r1.uniform(-1, 1, m))); lay = prof(9) * .6 + prof(23) * .4
    k = cracks(N, 5, .022); k = 1 - (1 - k) * np.clip(u(mid) * 1.9 - .5, 0, 1); H = .055 * lay + .035 * big + .020 * mid + .009 * fine + .035 * (k ** .5 - 1)
    bed(H, mixc((.225, .188, .145), (.375, .318, .245), u(lay * .55 + mid * .6)) * (.72 + .28 * k[..., None]) * (1 + .34 * fine[..., None])); G = [(.30, .26, .20), (.22, .19, .155), (.38, .32, .24)]
    for _ in range(160): stone(.006 + .018 * R.random() ** 3, G)
elif NAME == 'sand': # wind and water ripples, a few shells and bits of stone
    g = np.linspace(0, 2 * np.pi, N, endpoint=False); X, Y = np.meshgrid(g, g); w = np.sin(Y * 17 + 2.6 * big + 1.5 * mid + np.sin(X * 2) * .9); H = .0085 * w * np.clip(u(big) * 1.5 - .25, .12, 1) + .010 * big + .004 * mid + .0016 * fine
    bed(H, mixc((.395, .325, .225), (.500, .425, .310), u(w * .25 + mid * .5)) * (1 + .16 * fine[..., None])); G = [(.60, .55, .46), (.33, .28, .22), (.45, .36, .27), (.68, .62, .54)]
    for _ in range(420): stone(.003 + .009 * R.random() ** 4, G)
    for _ in range(40): strip(lie(R.uniform(.02, .10), .5, 4, .001), .004, (.23, .17, .11))
else:
    H = .012 * big + .006 * mid + .003 * fine; bed(H, mixc((.150, .118, .082), (.235, .190, .135), u(mid)) * (1 + .3 * fine[..., None])); G = [(.30, .27, .23), (.20, .185, .165), (.36, .29, .21), (.145, .135, .125), (.27, .19, .135), (.42, .38, .32)]
    for _ in range(5200): stone(.0045 + .010 * R.random() ** 2, G)
    for _ in range(620): stone(.013 + .022 * R.random() ** 2, G)
    for _ in range(46): stone(R.uniform(.035, .065), G, .5)
    for _ in range(14): strip(lie(R.uniform(.1, .35), .5, 7, .012), R.uniform(.005, .012), (.16, .115, .075))
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
for d in p.devices: d.use = True
S.cycles.device = 'GPU'; S.cycles.samples = 40; S.cycles.use_denoising = False; S.render.resolution_x = S.render.resolution_y = PX; S.view_settings.view_transform = 'Standard'; S.world = bpy.data.worlds.new('w'); S.render.image_settings.file_format = 'PNG'
V = np.concatenate(V).astype(np.float32); F = np.concatenate(F).astype(np.int32); C = np.concatenate(C).astype(np.float32); me = bpy.data.meshes.new('t'); me.vertices.add(len(V)); me.vertices.foreach_set('co', V.ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, 3, dtype=np.int32)); me.update(calc_edges=True); me.shade_smooth()
a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[np.clip(C, 0, 1), np.ones(len(V))].astype(np.float32).ravel()); ob = bpy.data.objects.new('t', me); S.collection.objects.link(ob)
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = S0; co = bpy.data.objects.new('c', cam); co.location = (S0 / 2, S0 / 2, 3); S.collection.objects.link(co); S.camera = co
m = bpy.data.materials.new('m'); m.use_nodes = True; me.materials.append(m); T = m.node_tree; T.nodes.clear(); Q = lambda t: T.nodes.new(t); out, em, col, ao, pw, mul = Q('ShaderNodeOutputMaterial'), Q('ShaderNodeEmission'), Q('ShaderNodeVertexColor'), Q('ShaderNodeAmbientOcclusion'), Q('ShaderNodeMath'), Q('ShaderNodeVectorMath')
T.links.new(em.outputs[0], out.inputs[0]); col.layer_name = 'Col'; ao.inputs['Distance'].default_value = .05; ao.samples = 12; pw.operation = 'POWER'; pw.inputs[1].default_value = 1.25; mul.operation = 'SCALE'; T.links.new(ao.outputs['AO'], pw.inputs[0]); T.links.new(col.outputs[0], mul.inputs[0]); T.links.new(pw.outputs[0], mul.inputs['Scale']); T.links.new(mul.outputs[0], em.inputs[0])
print('>> triangles', len(F)); S.render.filepath = f'{OUT}/{NAME}-colour.png'; bpy.ops.render.render(write_still=True)
geo, half = Q('ShaderNodeNewGeometry'), Q('ShaderNodeVectorMath'); half.operation = 'MULTIPLY_ADD'; half.inputs[1].default_value = half.inputs[2].default_value = (.5, .5, .5); T.links.new(geo.outputs['Normal'], half.inputs[0]); T.links.new(half.outputs[0], em.inputs[0]); S.view_settings.view_transform = 'Raw'; S.cycles.samples = 24; S.render.filepath = f'{OUT}/{NAME}-normal.png'; bpy.ops.render.render(write_still=True)
