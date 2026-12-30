import { MeshoptEncoder } from 'meshoptimizer/encoder'

await MeshoptEncoder.ready
// All prims in a LOD share one draw. Positions are in eighth-millimetres,
// normals are signed bytes. The last 8 bytes describe clothing or car finish.
export function packer(arrays) {
  let serial = 0
  return function pack(verts, triangles, human, scale = 1) {
    const idx = new Uint32Array(triangles)
    const [remap, count] = MeshoptEncoder.reorderMesh(idx, true, true)
    if (count > 65535 || idx.some(n => n >= count)) throw Error('Invalid mobile indices')
    const stride = human ? 24 : 16
    const buf = new Uint8Array(count*stride)
    const signed = new Int16Array(buf.buffer)
    for (let i = 0; i < verts.length; i++) {
      const v = verts[i], j = remap[i]
      if (j >= count) continue
      const o = j * stride
      for (let k = 0; k < 3; k++) {
        if (!(Math.abs(v.xyz[k]) < 4*scale)) throw Error('Position exceeds mobile extent')
        signed[o/2+k] = Math.round(v.xyz[k]*8192/scale)
        buf[o+6+k] = v.normal[k]
      }
      buf[o+9] = v.part
      if (human) {
        signed.set(v.uv,o/2+5)
        buf.set(v.skin,o+16)
      } else {
        buf.set(v.paint,o+10)
        buf.set(v.uv,o+14)
      }
    }
    const key = String(serial++)
    const indices = Uint16Array.from(idx)
    arrays['v'+key] = MeshoptEncoder.encodeVertexBufferLevel(buf,count,stride,3)
    arrays['i'+key] = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(indices.buffer),idx.length,2)
    return { key, count, indices: idx.length, ...(scale===1 ? {} : {scale}) }
  }
}
