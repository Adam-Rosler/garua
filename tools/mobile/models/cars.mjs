import * as T from 'three'
import { source } from './source.mjs'
import { part } from '../../../src/mobile/models/parts.ts'

const vehicles = [
  ['taxi_puquio',1], ['city_wawa',9], ['suv_apu',2], ['sports_relampago',0],
  ['pickup_runa',0], ['sedan_puquio',5], ['old_sedan',0], ['van_rutero',2], ['police_puquio',0],
]
const roomVehicles = [
  ['bus_costanero',0], ['truck_carguero',2], ['moto_400',1], ['rowboat_motor',0],
]

function finish(node, mat, x, y, far) {
  if (mat === 'paint') return part.paint
  if (mat.startsWith('glass') || (mat === 'plastic_gloss' && (node.startsWith('glass') || far && y>.88))) return part.glass
  if (mat === 'plate') return part.plate
  if (/^(alu|steel|chrome|mirror|rim|disc)/.test(mat)) return part.alloy
  if (/^em_(head|high|drl|fog)/.test(mat) || mat === 'lens_clear') return part.head
  if (/^em_(tail|brake)/.test(mat) || mat === 'lens_red') return part.tail
  if (mat === 'em_rev') return part.reverse
  if (mat === 'em_ind' || mat === 'lens_amber') return x > 0 ? part.left : part.right
  if (mat === 'em_taxi') return part.sign
  if (mat === 'em_red') return part.red
  if (mat === 'em_blue' || mat === 'lens_blue') return part.blue
  if (/^plastic_gloss|^livery/.test(mat)) return part.gloss
  return part.trim
}

export function cars(pack, room=false) {
  return (room ? roomVehicles : vehicles).map(([id, color]) => {
    const bike = id === 'moto_400', boat = id === 'rowboat_motor'
    const spec = source('models/vehicles/'+id+'.json')
    const { meta, arr: a } = source('models/vehicles/'+id+'.gmdl')
    const model = meta.models[0]
    const {min,max} = spec.bounds
    const centerZ = (min[2] + max[2]) / 2
    const worlds = []
    function world(i) {
      if (worlds[i]) return worlds[i]
      const node = model.nodes[i]
      const m = new T.Matrix4().compose(new T.Vector3(...node.t),new T.Quaternion(...node.r),new T.Vector3(...node.s))
      return worlds[i] = node.parent < 0 ? m : m.premultiply(world(node.parent))
    }
    const wheelNames = bike ? ['wheel_f','wheel_f','wheel_r','wheel_r'] : ['wheel_fl','wheel_fr','wheel_rl','wheel_rr']
    const wheels = wheelNames.map(name => {
      if (boat) return [0,1,0] // No wheel vertices. Keep the shared shader's four uniform slots.
      const i = model.nodes.findIndex(n=>n.name===name)
      const v = new T.Vector3().setFromMatrixPosition(world(i))
      return [v.x,v.y,v.z - centerZ]
    })
    // The secondary fleet keeps the complete 7–10k triangle street mesh.
    const levels = /^(old_sedan|van_rutero|police_puquio|truck_carguero|bus_costanero)$/.test(id) ? [2,3] : [1,2,3]
    const lods = levels.map(level => {
      const verts = [], ix = []
      const pos = new T.Vector3(), norm = new T.Vector3()
      for (const p of model.lods[level].prims) {
        const m = meta.materials[p.mat], node = model.nodes[p.node].name
        // Tinted glazing replaces the cabin on mobile. Preserve the real panel
        // shapes, door seams, badges, taxi checks, light housings and alloys.
        if (!bike && !boat && /^(interior|seat_|steering|light_cabin)/.test(node)) continue
        if (m.name === 'lens_clear' && id !== 'van_rutero' || m.name === 'rust') continue
        const matrix = world(p.node)
        const wheel = wheelNames.indexOf(room ? node.replace(/_2$/, '') : node)+1
        const base = verts.length
        for (let j=p.baseVertex; j<p.baseVertex+p.vertexCount; ++j) {
          pos.fromArray(a.pos,j*3).applyMatrix4(matrix)
          pos.z -= centerZ
          norm.fromArray(a.nrm16 ?? a.nrm,j*4).transformDirection(matrix)
          const kind = m.name === 'paint' && id === 'van_rutero' ? part.livery : finish(node,m.name,pos.x,pos.y,level===3)
          const ao = (a.col?.[j*4] ?? 255)/255
          const shade = kind===part.livery ? .89 + .11*ao : .4 + .6 * ao*ao
          const rgb = m.name==='tyre' ? [.024,.024,.025] : kind===part.paint || kind===part.livery ? [1,1,1] : kind===part.glass ? [.015,.032,.045] : m.baseColor.slice(0,3)
          const paint = rgb.map(c => Math.round(255 * Math.sqrt(Math.min(1,c*shade))))
          const uv = kind===part.plate || kind===part.livery ? Array.from(a.uv.subarray(j*2,j*2+2),v=>Math.round(Math.max(0,Math.min(1,v))*255)) : [0,0]
          verts.push({
            xyz: pos.toArray(), normal: norm.toArray().map(k=>Math.round(k*127)),
            part: kind, paint: [...paint,wheel], uv,
          })
        }
        for (let j = p.firstIndex; j < p.firstIndex+p.indexCount; ++j) ix.push(base + a.idx[j])
      }
      return pack(verts,ix,false,id==='bus_costanero'?2:1)
    })
    return {
      id, width: spec.dims[0], length: spec.dims[2], height: spec.dims[1], wheels, lods,
      ...(boat || bike ? {seat: [spec.seats[0].pos[0],spec.seats[0].pos[1]-.5,spec.seats[0].pos[2]-centerZ]} : {}),
      limit: spec.steerMax * Math.PI / 180, color, paints: spec.paints.map(p=>p.rgb),
    }
  })
}
