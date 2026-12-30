import assert from 'node:assert/strict'
import { LAYER } from '../../src/core/types'
import { pose } from '../../src/player/camera/pose'
import { VehicleCam } from '../../src/player/camera/vehicle'
import { specOf } from './rig'

function chase(id: string, fov: number, view: 'near' | 'far', wall = -Infinity, layer: number = LAYER.world) {
  const spec = specOf(id)
  const v = { spec, type: spec.type, pos: [0, 0, 0], quat: [0, 0, 0, 1], speed: 0, vel: [0, 0, 0] }
  const physics = {
    overlap: () => [],
    sphereCast(p: number[], dir: number[], length: number, radius: number, mask: number) {
      if (!(mask & layer) || dir[2] >= 0) return null
      const dist = (wall + radius - p[2]) / dir[2]
      return dist > 0 && dist < length
        ? { dist, normal: [0, 0, 1], entity: layer === LAYER.dynamic ? {kind:'door'} : null }
        : null
    },
  }
  const ctx = { physics, input: { lastDevice: 'keyboard' } }
  const P = { ctx, ride: { v, two: spec.bike, steer: 0 } }
  const cam = new VehicleCam({ P, ctx, t: 0, motion: false, baseFov: fov / 1.45 * Math.PI / 180 } as any)
  const o = pose()
  for (let i = 0; i < 120; i++) cam.update(1 / 60, o, view)
  const up = Math.cos(o.pitch), tilt = Math.sin(o.pitch), dz = -spec.dims[2] / 2 - o.p[2]
  const depth = dz * up - o.p[1] * tilt
  const bottom = (o.p[1] * up + dz * tilt) / (depth * Math.tan(o.fov / 2))
  return { bottom, z: o.p[2] }
}

export const tests = {
  'rear tyres and bumper stay in the chase view at rest'() {
    for (const id of ['taxi_puquio', 'suv_apu', 'moto_125', 'bus_costanero', 'truck_carguero']) {
      for (const fov of [45, 62, 85]) {
        const near = chase(id, fov, 'near'), far = chase(id, fov, 'far')
        assert(near.bottom > 0 && near.bottom < .9, `${id}, FOV ${fov}, bottom ${near.bottom}`)
        assert(far.bottom > 0 && far.bottom < near.bottom, `${id}, far framing`)
        assert(far.z < near.z, `${id}, far distance`)
      }
    }
  },
  'a wall still shortens the chase arm'() {
    const cam = chase('taxi_puquio', 62, 'near', -4)
    assert(cam.z > -4 && cam.z < -3, `camera z ${cam.z}`)
  },
  'a closed roll-up garage door screens the chase camera even when its body is kinematic'() {
    const open = chase('sedan_puquio', 62, 'near')
    const shutter = open.z + .21
    const closed = chase('sedan_puquio', 62, 'near', shutter, LAYER.dynamic)
    assert(closed.z >= shutter + .18, `lens at ${closed.z}, shutter at ${shutter}`)
  },
}
