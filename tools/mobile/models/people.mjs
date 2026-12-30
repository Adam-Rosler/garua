import { spawnSync } from 'node:child_process'
import { statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { source, out } from './source.mjs'

const cast = [
  'maca',
  'm_adult_08', 'f_adult_17', 'm_adult_06', 'f_business_01',
  'm_business_06', 'f_adult_01', 'm_adult_03', 'f_adult_13',
  'm_sport_04', 'f_adult_02', 'm_adult_12', 'f_adult_05',
]

export function people(pack, room) {
  const catalog = source('chars/manifest.json')
  const layout = { size: [1536, room ? 1024 : 2304], tiles: [] }
  function tile(src, x, y, w, pad = 4) {
    const rect = [x+pad,y+pad,w-pad*2]
    layout.tiles.push({ src, pad, rect })
    return rect
  }
  function mesh({meta,arr:a}, materials, levels, human) {
    const model = meta.models[0]
    return levels.map(level => {
      const verts = [], ix = []
      for (const p of model.lods[level].prims) {
        const {rect: [u,v,w], part} = materials[p.mat]
        const base = verts.length
        for (let j = p.baseVertex; j < p.baseVertex+p.vertexCount; ++j) {
          const joints = Array.from(a.jnt.subarray(j*4, j*4+4))
          // The lead keeps finger animation. Unanimated facial joints follow the head.
          for (let k = 0; k < 4; k++) {
            if (joints[k] >= 54) joints[k] = 5
            else if (human && model.name !== 'maca' && joints[k] >= 26) joints[k] = joints[k] < 40 ? 9 : 13
          }
          const q = s => Math.round(s*32767)
          verts.push({
            xyz: a.pos.subarray(j*3,j*3+3),
            normal: a.nrm.subarray(j*4,j*4+3),
            uv: [q((u+a.uv[j*2]*w)/layout.size[0]), q((v+a.uv[j*2+1]*w)/layout.size[1])],
            skin: [...joints, ...a.wgt.subarray(j*4,j*4+4)],
            part,
          })
        }
        for (let j=p.firstIndex; j<p.firstIndex+p.indexCount; ++j) ix.push(base + a.idx[j])
      }
      return pack(verts,ix,true)
    })
  }
  const actors = (room ? ['teo'] : cast).map((name, i) => {
    const desc = catalog.avatars.find(x => x.name === name)
    if (!(desc?.years >= 21) || !(desc.skeletonClass === 'm' || desc.skeletonClass === 'f')) throw Error(name)
    const data = source(desc.files.model)
    const [x,y,w] = i ? [(i-1)%4 * 384, 1024 + ((i-1)>>2) * 256, 256] : [0,0,1024]
    const materials = data.meta.materials.map(m => {
      const hair = m.name === 'hair'
      if (!['body','head','hair'].includes(m.name)) throw Error(m.name)
      const main = m.name === 'body'
      const rect = tile(m.set,x + (main ? 0 : w),y + (hair ? w/2 : 0),main ? w : w/2,i ? 4 : 8)
      return { rect, part: Number(hair) }
    })
    const lods = mesh(data,materials,i || room ? [1,3] : [1],true)
    return { name, sex: desc.skeletonClass, lods }
  })

  const py = process.env.PYTHON || 'python3'
  const script = fileURLToPath(new URL('atlas.py',import.meta.url))
  if (room) {
    // Embed the optional lead's atlas. No extra request or change to the
    // base texture and its UVs in solo mode.
    const res = spawnSync(py,[script,'--stdout'], { input: JSON.stringify(layout), maxBuffer: 8*1024*1024 })
    if (res.status !== 0) throw Error(String(res.stderr || res.error))
    room.atlas = new Uint8Array(res.stdout)
    return {people: actors}
  }
  const animals = ['cat','dog_mestizo'].map((name,i) => {
    const desc = catalog.animals.find(x => x.name === name)
    const data = source(desc.model)
    const coat = desc.coats.find(c => c.name === (i ? 'caramelo' : 'milka'))
    const materials = data.meta.materials.map(m => {
      if (m.name === 'fur') return { rect: tile(coat.textures.fur,i*512,1792,512,6), part: 2 }
      // An unoccupied hair slot on the last row holds the cat's green eyes.
      if (m.name === 'eye') return { rect: tile(coat.textures.eye,1024,1664,128), part: 3 }
      if (m.name === 'whisker') return { rect: [0,0,0], part: 4 }
      throw Error(m.name)
    })
    return { name, lods: mesh(data,materials,[1,3],false) }
  })
  const [u,v,w] = tile('tex/vehicles/van_rutero_a.gtex',1024,1792,512,6)
  const livery = [u/layout.size[0],v/layout.size[1],w/layout.size[0],w/layout.size[1]]
  const res = spawnSync(py,[script], { input: JSON.stringify(layout), encoding: 'utf8' })
  if (res.status !== 0) throw Error(res.stderr || String(res.error))
  console.log('people.webp',statSync(new URL('people.webp',out)).size.toLocaleString('en-US'),'bytes')
  return {people:actors,animals,livery}
}
