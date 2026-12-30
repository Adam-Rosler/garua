import * as THREE from 'three'
import { MeshoptDecoder } from 'meshoptimizer/decoder'
import type { GBin } from '../../core/gbin'

export type MeshBlock = { key: string; count: number; indices: number; scale?: number }

export function geometry(bin: GBin, block: MeshBlock, human: boolean) {
  const { count, key, indices } = block
  const scale = (block.scale ?? 1) / 8192
  const stride = human ? 24 : 16
  const data = new Uint8Array(stride * count)
  const signed = new Int16Array(data.buffer)
  const index = new Uint16Array(indices)
  MeshoptDecoder.decodeVertexBuffer(data, count, stride, bin.arr['v' + key])
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(index.buffer), indices, 2, bin.arr['i' + key])

  const positions = new Float32Array(count * 3)
  const normals = new Int8Array(count * 3)
  const uv = new Uint16Array(count * 2)
  const tags = new Uint8Array(count * 2)
  const values = new Uint8Array(count * (human ? 8 : 3))
  for (let i = 0, o = 0; i < count; ++i, o += stride) {
    for (let k = 0; k < 3; ++k) {
      positions[3*i+k] = signed[o/2+k] * scale
      normals[3*i+k] = data[o+6+k]
    }
    tags[2*i] = data[o+9]
    if (human) {
      for (let k = 0; k < 2; ++k) uv[i*2+k] = signed[o/2+5+k] * 2
      for (let k = 0; k < 8; ++k) values[i*8+k] = data[o+16+k]
    } else {
      tags[2*i+1] = data[o+13]
      for (let k = 0; k < 3; ++k) values[i*3+k] = data[o+10+k]
      for (let k = 0; k < 2; ++k) uv[i*2+k] = data[o+14+k] * 257
    }
  }
  const g = new THREE.BufferGeometry()
  g.setIndex(new THREE.BufferAttribute(index, 1))
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(normals, 3, true))
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true))
  g.setAttribute('tag', new THREE.BufferAttribute(tags, 2))
  if (human) {
    const skin = new THREE.InterleavedBuffer(values, 8)
    g.setAttribute('joints', new THREE.InterleavedBufferAttribute(skin, 4, 0))
    g.setAttribute('weights', new THREE.InterleavedBufferAttribute(skin, 4, 4, true))
    // Include the full knockdown pose and outstretched limbs in the culling bound.
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,.8,-.2), 1.93)
  } else {
    g.setAttribute('finish', new THREE.BufferAttribute(values, 3, true))
    g.computeBoundingSphere()
    g.boundingSphere!.radius += .1
  }
  return g
}
