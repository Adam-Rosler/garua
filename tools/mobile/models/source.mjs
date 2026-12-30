import { unzipAsset } from '../../common/unzip-asset.mjs';
// Tool inputs are deliberately restricted to the published, sanitized build.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { writeGBin } from '../../common/gbin.mjs'

const root = new URL('../../../public/', import.meta.url)
export const out = new URL('../../../public/mobile/models/', import.meta.url)
mkdirSync(out, { recursive: true })

const arrayTypes = { f32: Float32Array, i8: Int8Array, u8: Uint8Array, i16: Int16Array, u16: Uint16Array, u32: Uint32Array }
export function source(path) {
  const url = new URL(path, root)
  if (!url.href.startsWith(root.href)) throw Error('Unexpected source path ' + path)
  let data = readFileSync(url)
  if (path.endsWith('.json')) return JSON.parse(data)
  if (data[0] === 31) data = unzipAsset(data)
  if (data.toString('utf8', 0, 4) !== 'GBIN') throw Error('Expected GBIN ' + path)
  const base = 16 + data.readUInt32LE(8)
  const { meta, arrays } = JSON.parse(data.toString('utf8', 16, base))
  const arr = {}
  for (const [name, d] of Object.entries(arrays)) {
    arr[name] = new arrayTypes[d.t](data.buffer, data.byteOffset + base + d.o, d.n)
  }
  return { meta, arr }
}

export function write(file, meta, arrays) {
  const path = fileURLToPath(new URL(file, out))
  writeGBin(path, meta, arrays)
  const data = gzipSync(readFileSync(path), { level: 9 })
  writeFileSync(path, data)
  console.log(file, data.length.toLocaleString('en-US'), 'bytes')
}
