import fs from 'node:fs';
import path from 'node:path';

export function writeGBin(file, meta, arrays) { const T = { Float32Array: 'f32', Int8Array: 'i8', Uint8Array: 'u8', Int16Array: 'i16', Uint16Array: 'u16', Int32Array: 'i32', Uint32Array: 'u32' };
  const d = {}; let off = 0; const parts = []; for (const [k, a] of Object.entries(arrays)) { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength); d[k] = { t: T[a.constructor.name], o: off, n: a.length }; const p = (16 - b.length % 16) % 16; parts.push(b, Buffer.alloc(p)); off += b.length + p; }
  let j = Buffer.from(JSON.stringify({ meta, arrays: d })); j = Buffer.concat([j, Buffer.alloc((16 - (16 + j.length) % 16) % 16, 32)]); const h = Buffer.alloc(16); h.write('GBIN', 0); h.writeUInt32LE(1, 4); h.writeUInt32LE(j.length, 8);
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true }); fs.writeFileSync(file, Buffer.concat([h, j, ...parts])); return 16 + j.length + off; }
