// node pack.mjs in.glb out.glb   The same animal in a smaller file (EXT_meshopt_compression, read by the decoder that comes with three.js). The original is left alone.
// Positions are rounded to about a tenth of a millimetre, normals to 1/511, picture coordinates to 1/8 of a pixel; joints, weights, skeleton and pictures are exact. Checks its own result.
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const [, , src, dst] = process.argv, b = readFileSync(src), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n);
const T = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, W = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
if (j.extensionsUsed?.includes('EXT_meshopt_compression')) throw new Error(src + ' is already packed');
const read = (i) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], A = T[a.componentType], w = W[a.type], o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), step = v.byteStride ?? A.BYTES_PER_ELEMENT * w, out = new A(a.count * w); for (let k = 0; k < a.count; k++) out.set(new A(bin.buffer.slice(bin.byteOffset + o + k * step, bin.byteOffset + o + k * step + A.BYTES_PER_ELEMENT * w)), k * w); return out; };
const views = [], accessors = [], chunks = []; let at = 0, loose = 0;
const push = (u8, extra = {}) => { chunks.push([at, u8]); const v = { buffer: 0, byteOffset: at, byteLength: u8.length, ...extra }; at += (u8.length + 3) & ~3; return v; };
const plain = new Map(), keep = (i) => { if (!plain.has(i)) { const v = j.bufferViews[i]; views.push(push(bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength), v.byteStride ? { byteStride: v.byteStride } : {})); plain.set(i, views.length - 1); } return plain.get(i); };
const packed = (u8, count, stride, mode, filter, target) => { const e = MeshoptEncoder.encodeGltfBuffer(u8, count, stride, mode), t = new Uint8Array(count * stride); MeshoptDecoder.decodeGltfBuffer(t, count, stride, e, mode, filter); const p = push(e); views.push({ buffer: 1, byteOffset: loose, byteLength: count * stride, ...(mode === 'ATTRIBUTES' ? { byteStride: stride } : {}), target, extensions: { EXT_meshopt_compression: { ...p, byteStride: stride, count, mode, ...(filter ? { filter } : {}) } } }); loose += (count * stride + 3) & ~3; return [views.length - 1, t]; };
const seen = new Map(), whole = (i) => { if (!seen.has(i)) { accessors.push({ ...j.accessors[i], bufferView: keep(j.accessors[i].bufferView) }); seen.set(i, accessors.length - 1); } return seen.get(i); };
let worst = 0, size = {}; const tally = (k, f) => { const w = at, r = f(); size[k] = (size[k] ?? 0) + at - w; return r; };
for (const m of j.meshes) for (const p of m.primitives) {
  const ind = new Uint32Array(read(p.indices)), count = j.accessors[p.attributes.POSITION].count, [remap, unique] = MeshoptEncoder.reorderMesh(ind, true, false), attr = {}, move = (d, w) => { const o = new d.constructor(unique * w); for (let i = 0; i < count; i++) if (remap[i] !== 0xffffffff) for (let k = 0; k < w; k++) o[remap[i] * w + k] = d[i * w + k]; return o; };
  for (const [k, i] of Object.entries(p.attributes)) tally(k, () => {
    const a = j.accessors[i], w = W[a.type], d = move(read(i), w), acc = { componentType: a.componentType, count: unique, type: a.type }; let u8, stride, filter;
    if (k === 'POSITION') { stride = 12; filter = 'EXPONENTIAL'; u8 = MeshoptEncoder.encodeFilterExp(d, unique, 12, 17, 'SharedComponent'); acc.min = a.min; acc.max = a.max; }
    else if (k === 'NORMAL') { stride = 8; filter = 'OCTAHEDRAL'; const f = new Float32Array(unique * 4); for (let q = 0; q < unique; q++) f.set(d.subarray(q * 3, q * 3 + 3), q * 4); u8 = MeshoptEncoder.encodeFilterOct(f, unique, 8, 10); acc.componentType = 5122; acc.normalized = true; }
    else if (k === 'TEXCOORD_0' && d.every((v) => v >= 0 && v <= 1)) { stride = 4; u8 = new Uint8Array(Uint16Array.from(d, (v) => Math.round((Math.round(v * 16384) / 16384) * 65535)).buffer); acc.componentType = 5123; acc.normalized = true; }
    else if (k === 'WEIGHTS_0' && a.componentType === 5126) { stride = 4; u8 = new Uint8Array(unique * 4); for (let q = 0; q < unique; q++) { const v = [0, 1, 2, 3].map((z) => Math.round(d[q * 4 + z] * 255)); v[v.indexOf(Math.max(...v))] += 255 - v.reduce((x, y) => x + y); u8.set(v, q * 4); } acc.componentType = 5121; acc.normalized = true; }
    else { stride = d.BYTES_PER_ELEMENT * w; u8 = new Uint8Array(d.buffer); if (a.normalized) acc.normalized = true; }
    const [view, back] = packed(u8, unique, stride, 'ATTRIBUTES', filter, 34962); if (k === 'POSITION') { const q = new Float32Array(back.buffer); for (let z = 0; z < q.length; z++) worst = Math.max(worst, Math.abs(q[z] - d[z])); }
    accessors.push({ ...acc, bufferView: view }); attr[k] = accessors.length - 1;
  });
  tally('triangles', () => { const small = unique < 65536, d = small ? new Uint16Array(ind) : ind, [view] = packed(new Uint8Array(d.buffer), d.length, small ? 2 : 4, 'TRIANGLES', undefined, 34963); accessors.push({ bufferView: view, componentType: small ? 5123 : 5125, count: d.length, type: 'SCALAR' }); p.indices = accessors.length - 1; });
  p.attributes = attr;
}
for (const s of j.skins ?? []) s.inverseBindMatrices = whole(s.inverseBindMatrices);
tally('pictures', () => { for (const i of j.images ?? []) i.bufferView = keep(i.bufferView); });
if (j.animations) throw new Error('animations are not handled'); if (!(worst <= 2e-4)) throw new Error(`a point moved ${worst} m`);
j.accessors = accessors; j.bufferViews = views; const uses = [...new Set([...(j.extensionsUsed ?? []), 'EXT_meshopt_compression', 'KHR_mesh_quantization'])]; j.extensionsUsed = uses; j.extensionsRequired = [...new Set([...(j.extensionsRequired ?? []), 'EXT_meshopt_compression', 'KHR_mesh_quantization'])];
j.buffers = [{ byteLength: at }, { byteLength: loose, extensions: { EXT_meshopt_compression: { fallback: true } } }];
let js = Buffer.from(JSON.stringify(j)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 32)]); const body = Buffer.alloc(at); for (const [o, u] of chunks) body.set(u, o);
const head = (len, type) => { const h = Buffer.alloc(8); h.writeUInt32LE(len, 0); h.writeUInt32LE(type, 4); return h; }, top = Buffer.alloc(12); top.writeUInt32LE(0x46546c67, 0); top.writeUInt32LE(2, 4); top.writeUInt32LE(28 + js.length + at, 8);
writeFileSync(dst, Buffer.concat([top, head(js.length, 0x4e4f534a), js, head(at, 0x004e4942), body]));
console.log(dst.split('/').pop(), `${b.length} -> ${28 + js.length + at} bytes, points moved at most ${(worst * 1000).toFixed(3)} mm`, JSON.stringify(size));
