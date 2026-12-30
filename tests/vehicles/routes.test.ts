import assert from 'node:assert/strict'
import { Sim } from '../../src/ai/traffic/sim'
import { Mode, Why } from '../../src/ai/traffic/agent'
import { Task, Tasks } from '../../src/ai/traffic/tasks'
import { Behave } from '../../src/ai/traffic/behave'

// The car has just reached the pickup on lane 0. The destination street is
// closed. A wider search can find an open street alongside it on lane 2.
function pickup(hasRoads = true) {
  const sim = {
    time: 12,
    g: {
      road: [0, 1, 2], r0: [0, 1, 2], rn: [1, 1, 1], kind: [0, 0, 0], len: [120, 40, 80],
      across: (_lane: number, s: number) => s,
    },
    replan() {},
  }
  const a: any = {
    veh: { speed: 0 }, kind: { role: 'taxi' }, mode: Mode.drive, T: { push: .5, vf: 1, acc: 1, brk: 1 },
    pos: [0, 0, 0], x: 0, z: 0, v: 0, S: 10, lane: 0, route: [], segs: [{ l: 0, o: 0 }],
    cur: 0, claims: [], stopAt: 10, stopWhy: 'task', pull: 0, still: 0, L: 4,
  }
  const nav = {
    ends(_p: number[], _yaw: number, width: number) {
      if (!hasRoads) return []
      return width > 4 ? [{ l: 1, s: 32 }, { l: 2, s: 40 }] : [{ l: 1, s: 32 }]
    },
    router: {
      find(_l: number, _s: number, goals: { l: number }[]) {
        return goals.some(g => g.l === 2) ? { lanes: [0, 2], s1: 40 } : null
      },
    },
  }
  const tasks = new Tasks({ sim, nav, halt() { a.halted = true } } as any)
  const k = new Task(tasks, a, { target: [0, 0, 0] }, false)
  k.R = [0]; k.D = [10.5]; k.crewT = 0; k.end('arrived')
  a.task = k
  tasks.list.push(k)
  const tick = () => { sim.time += .25; tasks.update(.25) }
  return { k, a, tick }
}

export const tests = {
  'a delivery truck can move away from a hatchback still reserving its lane'() {
    // Avenida Petit Thouars. The hatchback's projected front was 40 cm
    // beyond the truck's rear, but off to the left in the adjacent lane.
    const truck: any = { lane:1, S:17.4, L:7.4, hl:3.7, cur:0, segs:[{o:0}], hold:9, stopAt:17.4,
      cx:0, cz:0, tx:0, tz:1, lat:0, home:.03, kind:{rmin:7.2}, stopWhy:'deliver', shift(){} }
    const car = { lane:0, side:{l:1}, S:10.4, cx:1.91, cz:-5.17, v:0, still:12,
      T:{polite:.05}, mode:Mode.drive, why:Why.body, block:{a:truck} }
    const sim = { time:16, occ:[[],[{a:car,o:0}]], blocker:Sim.prototype.blocker }
    const drivers = new Behave({sim} as any)
    truck.home = -.4
    assert(!drivers.leaveKerb(truck), 'must not turn across the car')
    truck.home = .03
    car.cz = -2.1
    assert(!drivers.leaveKerb(truck), 'the car is still alongside')
    car.cz = -5.17
    car.v = 1.6
    assert(!drivers.leaveKerb(truck), 'the car is passing')
    car.v = 0
    assert(drivers.leaveKerb(truck), 'the car is stopped behind and to the side')
    assert.equal(truck.stopAt, Infinity)
  },
  'a delivery driver can leave in front of a stopped queue without cutting anyone off'() {
    const van: any = { lane:0, S:17.4, L:7.4, cur:0, segs:[{o:0}], hold:9, stopAt:17.4,
      lat:.4, home:0, kind:{rmin:7.2}, stopWhy:'deliver', shift(){} }
    const car: any = { S:9, v:0, still:12, T:{polite:.05}, mode:Mode.drive,
      why:Why.body, block:{a:van} }
    const sim = { time:12, occ:[[{a:car,o:0}]], blocker:Sim.prototype.blocker }
    const drivers = new Behave({ sim } as any)
    assert.equal(drivers.leaveKerb(van), false, 'check for a gap first')
    sim.time = 16
    car.v = 1.8
    assert.equal(drivers.leaveKerb(van), false, 'let a moving car pass')
    car.v = 0
    car.S = 10.2
    assert.equal(drivers.leaveKerb(van), false, 'the car has pulled alongside')
    car.S = 9
    car.block = {a:{}}
    assert.equal(drivers.leaveKerb(van), false, 'the car is waiting on another driver')
    car.block = {a:van}
    assert.equal(drivers.leaveKerb(van), true)
    assert.equal(van.stopWhy, '')
    assert.equal(van.stopAt, Infinity)
  },
  'dispatch and pickup prefer the passenger’s kerb over a distant bridge'() {
    const { k, a } = pickup()
    const tasks: any = k.M
    tasks.T.nav.ends = () => [0, 1, 2].map(l => ({ l, s: 18 }))
    tasks.g.project = (l: number) => ({ d: [15.3, 2.7, 3.2][l] })
    const p = [300, 0, -247]
    const lanes = (goals: {l:number}[]) => goals.map(q => q.l)
    assert.deepEqual(lanes(tasks.kerbGoals(p)), [1, 2])
    a.ride = { state: 'coming' }
    assert.deepEqual(lanes(tasks.goals(k, p)), [1, 2])
    k.fail = 1
    assert.deepEqual(lanes(tasks.goals(k, p)), [0, 1, 2], 'retry can find an open street')
    k.fail = 0
    a.ride.state = 'riding'
    assert.deepEqual(lanes(tasks.goals(k, p)), [0, 1, 2], 'ordinary destination routing stays available')
  },
  'a minibus waiting for the taxi tail does not lock the next junction'() {
    const taxi: any = { S:15, v:0, kind:{sc:1}, still:8 }
    const bus: any = { S:21, v:0, kind:{sc:3}, still:6, why:Why.body, block:{a:taxi} }
    const q = { a:taxi, j:0, c:1, in:0, out:12, go:Infinity, hs:[], q2:930 }
    const k = { a:bus, j:0, c:2, in:0, out:17, go:Infinity, hs:[], q2:480 }
    taxi.claims = [q]
    const sim = Object.assign(Object.create(Sim.prototype), {
      cl:[[q,k]], Z:{get:()=>({a0:-6.5,a1:18,b0:-2,b1:28.4,merge:false,split:false})}
    })
    assert.equal(sim.waitsAt(taxi,0), false)
    taxi.S = 11
    assert.equal(sim.waitsAt(taxi,0), true, 'wait while entering the old junction')
    taxi.S = 15
    bus.block = {a:{}}
    assert.equal(sim.waitsAt(taxi,0), true, 'another blocker retains the existing order')
    bus.block = {a:taxi}; bus.why = Why.signal
    assert.equal(sim.waitsAt(taxi,0), true, 'a signal must still be observed')
  },
  'a fleeing driver plans along the open street after a forced approach'() {
    const { k, a, tick } = pickup(false)
    k.set({flee:[0, 0, 35]})
    Object.assign(a, {tx:0, tz:1, y:0, dist:20, v:12})
    a.veh.speed = a.v
    k.planT = 12
    k.R = [0]; k.D = [400]
    const goals: number[][] = []
    k.M.T.nav.ends = (p: any) => { goals.push(p); return [] }
    tick()
    assert(k.evading)
    assert.equal(goals.length, 0)
    // The first legal turn is east. Backtracking south would require
    // another turn and bring the driver back towards the threat.
    Object.assign(a, {tx:1, tz:0, x:25, z:35, pos:[25,0,35]})
    for (let i = 0; i < 6; i++) tick()
    assert(goals[0][0] > 100 && Math.abs(goals[0][2] - 35) < .01)
    assert(!k.evading)
    k.evading = true
    k.set({target:[0, 0, 10]})
    assert(!k.evading)
  },
  'patrols start a direct pursuit early only on a clear aligned road'() {
    function pursues(x:number, z:number, y:number, speed:number, blocked=false) {
      const { k, a, tick } = pickup(false)
      const T: any = k.M.T
      T.ctx = {physics:{raycast:()=>blocked ? {} : null}}
      T.sim.unlane = () => {}
      T.drivers = {take() {}}
      T.free = {hunt:() => a.hunt ??= {goal:{}}}
      Object.assign(a, {tx:0, tz:1, y:0, dist:50, v:15, cx:0, cz:0})
      k.set({chase:{pos:[x,y,z], vel:[0,0,speed], spec:{}} as any, tactic:'box'})
      tick()
      return !!a.free
    }
    assert(pursues(3,90,0,14))
    assert(!pursues(3,90,0,14,true), 'a building blocks the view')
    assert(!pursues(3,90,10,14), 'the target is on an overpass')
    assert(!pursues(16,90,0,14), 'a parallel street needs a road route')
    assert(!pursues(3,90,0,-14), 'oncoming traffic needs a road route')
    assert(!pursues(3,90,0,0), 'a stopped car does not need an early intercept')
  },
  async 'a driver uses the clear kerb just beyond the map pin without circling the block'() {
    const { k, a, tick } = pickup()
    k.set({ target:[0, 0, 30] })
    k.gx = 0; k.gz = 30; k.R = [0]; k.D = [30]
    a.S = 31; a.v = 3; a.stopWhy = 'task'; a.stopAt = 35; a.pull = 1
    tick()
    assert.equal(a.stopAt, 35, 'keep the booked kerb')
    assert(!k.done)
    assert.equal(k.dist, 4)
    a.S = 34.9; a.v = 0
    tick()
    assert(k.done)
    assert.equal(await k.finished, 'arrived')
  },
  'a closed drop-off never completes at the pickup'() {
    for (const style of ['normal', 'code3'] as const) {
      const { k, a, tick } = pickup()
      k.set({ target: [130, 0, 0], style })
      tick()
      assert(!k.done && !k.over && k.dist > 100)
      assert.equal(a.stopAt, Infinity)
      for (let i = 0; i < 4; i++) tick()
      assert.deepEqual(k.R, [0, 2])
      assert.equal(k.dist, 150)
      assert(!k.done && !k.over)
    }
  },
  async 'a destination without roads eventually releases the driver'() {
    const { k, a, tick } = pickup(false)
    k.set({ target: [800, 0, 0] })
    for (let i = 0; i < 80; i++) tick()
    assert(k.over && !k.done && a.halted)
    assert.equal(await k.finished, 'lost')
  },
  'a new order drops the old off-road arrival flag'() {
    const { k, a } = pickup()
    a.free = true
    a.hunt = { there: true, dist: 1 }
    k.set({ target: [90, 0, 0], offroad: true })
    assert.equal(a.hunt, null)
    assert.equal(k.done, false)
  },
}
