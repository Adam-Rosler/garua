#!/usr/bin/env node
// batch simplifier + vertex-cache order. stdin: JSON {jobs:[{file, nv, na, ni, weights[na], ratios[], errs[], flags[] | flags[][], lock?:bool}]}
// file = raw little endian: pos f32 nv*3, attr f32 nv*na, idx u32 ni, [lock u8 nv]     -> writes file+'.lod<k>' raw u32 per ratio (indices into the input vertices)
import { MeshoptSimplifier as S, MeshoptEncoder as E } from 'meshoptimizer'; import fs from 'node:fs';
await S.ready; await E.ready; const { jobs } = JSON.parse(fs.readFileSync(0, 'utf8')); const res = [];
for (const j of jobs) { const b = fs.readFileSync(j.file); const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.length); let o = 0; const pos = new Float32Array(ab, o, j.nv * 3); o += j.nv * 12; const attr = new Float32Array(ab, o, j.nv * j.na); o += j.nv * j.na * 4; const idx = new Uint32Array(ab, o, j.ni); o += j.ni * 4; const lock = j.lock ? new Uint8Array(ab, o, j.nv) : null; const out = [];
  let prev = idx; j.ratios.forEach((r, k) => { let s = idx, err = 0; const fl = Array.isArray(j.flags?.[k]) ? j.flags[k] : (j.flags || []); if (r < 1) { const tgt = Math.min(prev.length, Math.max(12, Math.floor(j.ni * r / 3) * 3)); [s, err] = S.simplifyWithAttributes(prev, pos, 3, attr, j.na, j.weights, lock, tgt, j.errs[k], fl); if (j.sloppy && s.length > tgt * 1.35) { const q = S.simplifySloppy(s, pos, 3, lock, tgt, 1); if (q[0].length >= 12) [s, err] = q; } prev = s; }
    const c = new Uint32Array(s); const [remap] = E.reorderMesh(c, true, true); const inv = new Uint32Array(j.nv).fill(0xffffffff); remap.forEach((n, i) => { if (n !== 0xffffffff) inv[n] = i; }); const f = c.map(i => inv[i]);
    fs.writeFileSync(j.file + '.lod' + k, Buffer.from(f.buffer, f.byteOffset, f.byteLength)); out.push([f.length / 3, +err.toFixed(4)]); }); res.push(out); }
console.log(JSON.stringify(res));
